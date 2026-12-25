"""What is set into a designed head (headform.py): eyeballs, lashes, brows, teeth and tongue. Everything is laid out in the
design's own space, moved by the same formulas as the skin (faceshapes.py), and only then taken to the seated body.
"""
import numpy as np

import faceshapes as FS
import headform as HF
import human as H
from parts import Part, grid, merge, spline, tube

soft = HF.soft
PUPIL, IRIS = 0.205, 0.470  # radians from the axis of the ball


def _part(body, name, v, f, mat, uv, moves=None, **kw):
    """A piece given in design space → one in game space."""
    p = Part(name, body.to_game(v), f, mat, uv, bone='head', **kw)
    p.morphs = {k: body.to_game(d, True) for k, d in (moves or {}).items() if np.abs(d).max() > 1e-4}
    return p


def _join(items):
    """[(v, f, uv), …] → one."""
    v, f, uv, off = [], [], [], 0
    for a, b, c in items:
        v.append(a), uv.append(c)
        f += [tuple(i + off for i in x) for x in b]
        off += len(a)
    return np.concatenate(v), f, np.concatenate(uv)


def _gather(moves):
    return {k: np.concatenate([m.get(k, np.zeros((n, 3))) for m, n in moves]) for k in {k for m, _ in moves for k in m}}


# ---------------------------------------------------------------------------
# Eyes
# ---------------------------------------------------------------------------

def eyes(body):
    """Balls with the bulge of a cornea. The iris is painted flat on them; the shader sets it back behind the dome."""
    head = body.design
    e = head.f['eye']
    iris = e.get('iris', IRIS)
    pupil = iris * PUPIL / IRIS
    th = np.concatenate([[0.0], np.linspace(0.04, pupil, 4), np.linspace(pupil + 0.045, iris, 7), np.linspace(iris + 0.04, 1.45, 10), [1.8, 2.3, 2.8, np.pi]])
    n = 40
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    out = []
    for s in (1, -1):
        c = np.array([s * e['x'], e['y'], e['z']])

        def shell(t, tex):
            rr = e['r'] * (1 + 0.050 * np.clip(1 - (t / (iris * 1.10)) ** 2, 0, 1) ** 0.9)
            P = np.stack([np.sin(t)[:, None] * np.cos(a) * rr[:, None], np.sin(t)[:, None] * np.sin(a) * rr[:, None], np.cos(t)[:, None] * np.ones(n) * rr[:, None]], -1)
            v, f, _ = grid(P, close_u=True)
            rho = np.sqrt(tex / np.pi) * 0.5
            # In the game the face looks along −z: right and left change places there.
            uv = np.stack([0.5 - rho[:, None] * np.cos(a), 0.5 + rho[:, None] * np.sin(a)], -1).reshape(-1, 2)
            return v, f, uv

        v, f, uv = shell(th, th * IRIS / iris)
        t2 = np.where(th <= pupil, th * 0.45, np.where(th < iris, pupil * 0.45 + (th - pupil) * (iris - pupil * 0.45) / (iris - pupil), th))
        small = shell(t2, th)[0] - v
        # The lids' shade on the ball: from above, and in the corners.
        l = head.eye_local((v + c) * [s, 1, 1]).astype(float)
        x = np.clip(l[:, 0], -e['half'], e['half'])
        gap = np.minimum((head.lid_up(x) - l[:, 1]) / (0.40 * e['r']), (l[:, 1] - head.lid_low(x)) / (0.12 * e['r']))
        side = (e['half'] - np.abs(l[:, 0])) / (0.30 * e['half'])
        shade = (0.45 + 0.55 * soft(-0.15, 1.0, gap)) * (0.55 + 0.45 * soft(-0.25, 1.0, side))
        p = Part('eye', body.to_game(v + c), f, 'eye', uv, bone='head')
        out.append((p, body.to_game(small, True), np.clip(shade, 0.12, 1)))
    ps = [p.copy(bone=None, w=np.stack([np.full(len(p.v), float(k == 0)), np.full(len(p.v), float(k == 1))], 1), morphs={'pupil': d}) for k, (p, d, _) in enumerate(out)]
    m = merge('eyes', ps)
    m.color = np.concatenate([c for _, _, c in out])
    m.bones = ['eye_l', 'eye_r']
    return m


# ---------------------------------------------------------------------------
# Lashes
# ---------------------------------------------------------------------------

def _lid_point(head, s, t, upper, lift, h=0.0):
    """A point on a lid's edge: t from −1 (nose) to 1 (temple); lift is how far in front of the ball, h how far off the edge."""
    e = head.f['eye']
    x = np.clip(np.asarray(t, float), -1, 1) * e['half'] * 0.995
    y = (head.lid_up if upper else head.lid_low)(x).astype(float) + (h if upper else -h)
    z = np.sqrt(np.maximum((e['r'] + lift) ** 2 - x ** 2 - y ** 2, 1e-5))
    c, k = np.cos(e['tilt']), np.sin(e['tilt'])
    return np.stack([x * c - y * k, x * k + y * c, z], -1) * [s, 1, 1] + [s * e['x'], e['y'], e['z']]


def lashes(body, rng):
    """A clean dark line along the upper lid that swells outward (with a flick for those who draw one), three groups of
    tapering lashes grown out of it, and a few short ones below."""
    head = body.design
    e, look = head.f['eye'], dict(dict(line=0.5, flick=0.0, length=0.5, lower=0.4), **body.spec.get('lash', {}))
    sh = FS.Shapes(head)
    r, items, moves = e['r'], [], []
    KEEP = ('blinkL', 'blinkR', 'wide', 'squint')

    def ride(v, root, lid, s, turn):
        """Moves with the edge of the lid it stands on; upper lashes also dip as the lid comes down."""
        d = sh.all(root, None, np.full(len(root), lid), KEEP)
        k = 'blinkL' if s > 0 else 'blinkR'
        if turn:
            q = v - root
            a = -turn
            d[k] = d[k] + np.stack([np.zeros(len(q)), q[:, 1] * (np.cos(a) - 1) - q[:, 2] * np.sin(a), q[:, 1] * np.sin(a) + q[:, 2] * (np.cos(a) - 1)], 1)
        return d

    for s in (1, -1):
        centre = np.array([s * e['x'], e['y'], e['z']])
        lift, off = e['thick'] * 1.02, 0.005
        # The line: a rounded bead lying on the edge.
        n = 40
        t = np.linspace(-0.94, 1.0, n)
        root = _lid_point(head, s, t, True, lift, off)
        out = root - centre
        out /= np.linalg.norm(out, axis=1, keepdims=True)
        up = np.array([0, 1.0, 0]) - out * out[:, 1:2]
        up /= np.linalg.norm(up, axis=1, keepdims=True)
        w = r * (0.042 + 0.088 * look['line'] * soft(-0.9, 0.9, t)) * soft(-1.0, -0.6, t)
        tip = root.copy()
        if look['flick']:  # drawn on past the corner, up and out
            k = soft(0.72, 1.0, t)[:, None] ** 2
            tip = root + k * look['flick'] * r * np.array([s * 0.36, 0.17, -0.12])
        rows = [tip - out * r * 0.03 - up * w[:, None] * 0.28, tip + (out * w[:, None] * 0.75 + up * w[:, None] * 0.20) * (1 - 0.95 * soft(0.84, 1.0, t))[:, None], tip + up * w[:, None] * (1 - 0.96 * soft(0.84, 1.0, t))[:, None] + out * r * 0.004]
        v, f, uv = grid(np.stack(rows, 0))
        items.append((v, f if s > 0 else [x[::-1] for x in f], uv))
        moves.append((ride(v, np.tile(root, (3, 1)), 1, s, 0.0), len(v)))
        # Lashes in pairs that lean together at their tips, short and upright by the nose, long and swept out at the temple.
        L = r * (0.10 + 0.46 * look['length'])
        pairs = 6 if look['length'] > 0.4 else 5
        for g in range(pairs if look['length'] > 0.15 else 0):
            a = g / (pairs - 1)
            size = 0.42 + 0.58 * soft(0.0, 0.85, a) - 0.10 * soft(0.92, 1.0, a)
            for i in (0, 1):
                tt = -0.34 + 1.27 * a ** 0.92 + (i - 0.5) * 0.105
                q0 = _lid_point(head, s, np.array([tt]), True, lift, off)[0]
                o = (q0 - centre) / np.linalg.norm(q0 - centre)
                sweep = 0.10 + 1.15 * soft(-0.45, 1.05, tt) - (i - 0.5) * 0.34
                d = np.array([s * np.sin(sweep), 0.80 * np.cos(sweep) + 0.10, 0.0]) + o * 0.55
                d /= np.linalg.norm(d)
                k = np.linspace(0, 1, 7)[:, None]
                ln = L * size * (1.0 if i else 0.86) * rng.uniform(0.96, 1.04)
                pts = q0 + d * ln * k + np.array([-s * 0.10, 1.0, -0.12]) * ln * 0.34 * k ** 2
                wide = r * (0.030 + 0.036 * look['length'])
                v, f, uv = tube(pts, wide * np.array([1.15, 1.0, 0.84, 0.66, 0.45, 0.23, 0.02]), 4, squash=0.55)
                items.append((v, f, uv))
                moves.append((ride(v, np.repeat(q0[None], len(v), 0), 1, s, 0.75), len(v)))
        if look['lower']:
            t = np.linspace(-0.25, 0.99, 30)
            root = _lid_point(head, s, t, False, lift * 0.55, 0.003)
            out = root - centre
            out /= np.linalg.norm(out, axis=1, keepdims=True)
            w = r * 0.026 * look['lower'] * np.sin(np.pi * np.clip((t + 0.25) / 1.35, 0, 1)) ** 0.7
            rows = [root + out * r * 0.004 + np.array([0, 0.3, 0]) * w[:, None], root + out * w[:, None] * 0.6, root + out * r * 0.004 - np.array([0, 1.0, 0]) * w[:, None]]
            v, f, uv = grid(np.stack(rows, 0))
            items.append((v, f if s > 0 else [x[::-1] for x in f], uv))
            moves.append((ride(v, np.tile(root, (3, 1)), -1, s, 0.0), len(v)))
    v, f, uv = _join(items)
    return _part(body, 'lashes', v, f, 'lash', uv * 0, _gather(moves))


# ---------------------------------------------------------------------------
# Brows
# ---------------------------------------------------------------------------

def brow_shape(spec):
    """The brow's middle line and half width as functions of t (0 nose … 1 temple), in design space."""
    path = spline(spec['path'], 60)
    T = np.linspace(0, 1, 60)
    mid = lambda t: np.stack([np.interp(t, T, path[:, 0]), np.interp(t, T, path[:, 1])], -1)
    prof = HF.curve([0, 0.10, 0.32, 0.66, 1.0], np.array(spec.get('profile', (0.55, 0.85, 1.0, 0.74, 0.04))) * spec['width'])
    return mid, lambda t: prof(np.asarray(t, float)).astype(float)


def brows(body, rng, grade=1.0):
    """One clear shape: a thin raised form that follows the brow, and over it rows of short tapering hairs, thick at the root,
    that stand up and out by the nose and lie down along the brow past its arch. Their tips feather its edges."""
    from locks import Tress, taper
    spec, head = body.spec['brow'], body.design
    mid, half = brow_shape(spec)
    sh = FS.Shapes(head)
    names = ('browUpL', 'browUpR', 'browDown', 'browSad', 'wide', 'squint', 'blinkL', 'blinkR')
    w0, high, wild = spec['width'], spec.get('raise', 0.010), spec.get('wild', 0.0)
    out = Tress()

    def on_skin(xy, lift):
        z = FS.depth(head, xy[..., 0].ravel(), xy[..., 1].ravel()).reshape(xy.shape[:-1])
        return np.concatenate([xy, (z + lift)[..., None]], -1)

    def ride(X, root=None):
        """Each hair keeps its shape and goes with its root, and with what its tip lies on."""
        n = len(X)
        d = sh.all(X, np.zeros(n), np.ones(n), names)
        if root is None:
            return d
        e = sh.all(root, np.zeros(n), np.ones(n), names)
        return {k: 0.5 * d[k] + 0.5 * e[k] for k in names}

    def frame(t):
        e = 2e-3
        tan = mid(np.minimum(t + e, 1)) - mid(np.maximum(t - e, 0))
        tan = tan / np.linalg.norm(tan, axis=-1, keepdims=True)
        return tan, np.stack([-tan[..., 1], tan[..., 0]], -1)

    for s in (1, -1):
        cut = spec.get('gap') if s > 0 else None
        pieces = [(0.02, 0.985)] if not cut else [(0.02, cut[0]), (cut[1], 0.985)]
        for t0, t1 in pieces:
            t = np.linspace(t0, t1, int((22 if t1 - t0 > 0.5 else 8) * (1 if grade > 0.6 else 0.5)))
            c = np.linspace(-1, 1, 5 if grade > 0.6 else 3)
            _, nor = frame(t)
            blunt = soft(t0 - 0.001, t0 + 0.09, t) * (soft(t1 + 0.001, t1 - 0.03, t) if cut and t1 == cut[0] else 1)
            xy = mid(t)[:, None] + nor[:, None] * (c * (half(t) * (0.35 + 0.50 * blunt))[:, None])[..., None]
            P = on_skin(xy * [s, 1], high * 0.55 * (1 - c ** 2) * blunt[:, None] - 0.003 * c ** 2 - 0.004 * (1 - blunt)[:, None])
            N = np.broadcast_to([0, 0, 1.0], P.shape)
            out.skin(P, N, 0.72, 9, 0.4, moves=ride)
        # Hairs in rows, the lowest first.
        n, rows = (26, 4) if grade > 0.6 else (15, 3)
        big = 1.0 if grade > 0.6 else 1.6
        for j in range(rows if grade > 0.2 else 0):
            o = -0.86 + 1.42 * j / (rows - 1)  # from the lower edge to the upper
            t = np.clip((np.arange(n) + 0.5 * (j % 2) + rng.uniform(-0.30, 0.30, n)) / n, 0.0, 0.975)
            t = np.where(t < 0.12, t + 0.045 * abs(o) + rng.uniform(0, 0.03, n), t)
            if cut:
                t = t[(t < cut[0] - 0.02) | (t > cut[1])]
            k = len(t)
            tan, nor = frame(t)
            h = half(t)
            root = mid(t) + nor * (o * h)[:, None]
            stand = 0.95 * (1 - soft(0.0, 0.42, t)) + 0.13
            lean = stand - o * 0.46 * soft(0.08, 0.5, t) - 0.10 * soft(0.5, 1.0, t) + rng.normal(0, 0.05 + 0.25 * wild, k)
            d = tan * np.cos(lean)[:, None] + nor * np.sin(lean)[:, None]
            long = (0.35 * w0 + h * 1.25) * spec.get('long', 1.7) * rng.uniform(0.80, 1.15, k)
            q = np.linspace(0, 1, 4)
            xy = root[:, None] + (d[:, None] * q[:, None] - nor[:, None] * o * 0.16 * q[:, None] ** 2) * long[:, None, None]
            P = on_skin(xy * [s, 1], high * (0.30 + 0.90 * np.sin(np.pi * (0.12 + 0.72 * q))) * (0.75 + 0.35 * j / (rows - 1)) + wild * 0.02 * q ** 2 * rng.uniform(0, 1, (k, 1)))
            W = big * (0.0018 + w0 * spec.get('thick', 0.145)) * taper(q, 0.25, 0.30, 0.03, 0.55) * rng.uniform(0.8, 1.2, (k, 1)) * (0.70 + 0.30 * soft(0.0, 0.8, h / w0))[:, None]
            roots = P[:, 0]
            out.locks(P, np.broadcast_to([0, 0, 1.0], P.shape), W, rng, 0.55, 3, shade=(0.78 + 0.22 * q) * rng.uniform(0.80, 1.0, (k, 1)), strands=3, moves=lambda i, X: ride(X, roots[i]))
    return out.part(body, 'brows', 'brow')


# ---------------------------------------------------------------------------
# Teeth and tongue
# ---------------------------------------------------------------------------

def within(head, v, deep=0.040):
    """Points moved to lie at least so far under the skin: nothing of a mouth may look out under a slender jaw."""
    p = np.asarray(v, np.float32).copy()
    for _ in range(8):
        g = head.grad(p)
        g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-6)
        p -= g * np.clip(head(p) + deep, 0, 0.2)[:, None]
    return p.astype(float)


def teeth(body, gold=()):
    """One clean row above, its edge a gentle curve that follows the smile, a lower one behind the lip, gums and a tongue."""
    head = body.design
    m = head.f['mouth']
    sh = FS.Shapes(head)
    half = m['half'] * 0.90
    front = float(FS.depth(head, np.array([0.0]), np.array([m['y']]))[0]) - 0.075
    deep = 0.62 * half * 1.7
    out = []

    def place(a, y, back):
        """A point on the arch: a is the angle from the middle, back how far behind the front of the row."""
        return np.stack([np.sin(a) * (half - back), y, front - (1 - np.cos(a)) * deep - back], -1)

    for upper in (True, False):
        widths = np.array([1.0, 0.78, 0.86, 0.82, 0.86, 0.9]) if upper else np.array([0.62, 0.66, 0.78, 0.82, 0.86, 0.9])
        edges = np.concatenate([[0], np.cumsum(widths)]) / widths.sum() * 1.42
        tall = m['half'] * (0.40 if upper else 0.32)
        line = m['y'] + (-0.012 if upper else -0.036)
        for k in range(6):
            for s in (1, -1):
                nu, nv = 7, 6
                a = np.linspace(edges[k], edges[k + 1], nu)
                u = np.linspace(-1, 1, nu)
                q = np.linspace(0, 1, nv)  # from the biting edge to the gum
                bulge = 0.016 * (1 - u ** 4) * 1.0
                dip = 0.010 * k * 0.35 * (1 if upper else 0.6)  # the row curves up toward the back
                rows = []
                for w in q:
                    y = (line + dip + tall * w * (1 - 0.05 * u ** 2)) if upper else (line - dip - tall * w * (1 - 0.05 * u ** 2))
                    if w == 0:  # rounded corners
                        y = y + (0.010 if upper else -0.008) * np.abs(u) ** 6
                    y = y + (0.005 if upper else -0.004) * (k == 2) * (1 - np.abs(u)) * (w == 0) * -1
                    rows.append(place(s * a, y, 0.022 - bulge * (0.55 + 0.45 * np.sin(np.pi * np.clip(w * 0.85 + 0.12, 0, 1)))))
                g = np.stack(rows, 0)
                back = g[0] + [0, 0, -0.040]
                g = np.concatenate([back[None], g], 0)
                v, f, uv = grid(g)
                a_, b_, c_ = (v[f[nu + 1][z]] for z in range(3))
                if np.cross(b_ - a_, c_ - a_)[2] < 0:
                    f = [x[::-1] for x in f]
                mat = 'gold' if upper and (k, s) in gold else 'teeth'
                out.append((v, f, mat, upper))
        a = np.linspace(-1.42, 1.42, 30)
        y = np.full(30, line + (tall * 0.98 if upper else -tall * 0.98))
        v, f, uv = tube(place(a, y, 0.030), 0.040, 8)
        out.append((v, f, 'gum', upper))
    # The tongue: a soft cushion with a shallow furrow.
    u, w = np.meshgrid(np.linspace(-1, 1, 13), np.linspace(0, 1, 12))
    wide = m['half'] * 0.72 * np.sqrt(np.clip(1 - (np.clip(w - 0.55, 0, 1) / 0.46) ** 2, 0, 1)) + 0.004
    high = 0.052 * np.cos(u * np.pi / 2) ** 0.8 - 0.010 * np.exp(-(u / 0.20) ** 2)
    P = np.stack([u * wide, m['y'] - 0.098 + high * (0.55 + 0.45 * np.sin(np.pi * w)) - 0.10 * (1 - soft(0.0, 0.30, w)), front - 0.062 - (1 - w) * 0.36], -1)
    v, f, uv = grid(P)
    a_, b_, c_ = (v[f[len(f) // 2][z]] for z in range(3))
    if np.cross(b_ - a_, c_ - a_)[1] < 0:
        f = [x[::-1] for x in f]
    out.append((v, f, 'tongue', False))
    # Behind it all the hollow of the mouth: a cup that begins inside the lips, wide enough for the broadest grin, and ends in the dark.
    a, s = np.linspace(0, 2 * np.pi, 33), np.linspace(0, 1, 8)
    X, up = 1.42 * m['half'] * np.cos(a), np.sin(a)
    Y = np.where(up > 0, 0.118, 0.150) * up
    rim = FS.depth(head, X, m['y'] + Y) - 0.058
    r = np.sqrt(np.clip(1 - s[:, None] ** 2.4, 0, 1))
    cup = np.stack([X * r, m['y'] + Y * r, rim + (front - 0.46 - rim) * s[:, None]], -1)
    v, f, uv = grid(cup)
    a_, b_, c_ = (v[f[3 * 32 + 8][z]] for z in range(3))
    if np.cross(b_ - a_, c_ - a_) @ (v[f[3 * 32 + 8][0]] - [0, m['y'], front - 0.1]) > 0:
        f = [x[::-1] for x in f]
    parts = []
    v = within(head, v)
    p = _part(body, 'hollow', v, f, 'gum', np.zeros((len(v), 2)), {'open': sh.swing(v, soft(0.030, -0.045, v[:, 1] - m['y']))})
    p.shade, p.hollow = np.repeat(0.66 * (1 - s) ** 1.25 + 0.05, 33), True
    parts.append(p)
    for v, f, mat, upper in out:
        v = within(head, v)
        # Shut lips keep the light out while the shade is baked: here it is set by depth instead.
        shade = 1.0 - 0.80 * np.clip((front - v[:, 2]) / (deep * 1.1), 0, 1) ** 0.8
        moves = {} if upper else {'open': sh.swing(v, np.full(len(v), 1.0 if mat != 'tongue' else 0.86))}
        p = _part(body, mat, v, f, mat, np.zeros((len(v), 2)), moves)
        p.shade = np.clip(1.0 - 2.4 * (front - 0.062 - v[:, 2]), 0.12, 1) if mat == 'tongue' else shade * (1.0 if upper else 0.85)
        parts.append(p)
    return parts


# ---------------------------------------------------------------------------
# The painted eye
# ---------------------------------------------------------------------------

def eye_texture(eye, path, n=512):
    """A calm white, and an iris with a soft dark rim, light pooling in its lower half, fibres and a paler ring at the pupil."""
    from PIL import Image

    import skin as K
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    dx, dy = (x + 0.5) / n - 0.5, (y + 0.5) / n - 0.5
    th = np.clip(np.hypot(dx, dy) * 2, 0, 1) ** 2 * np.pi
    ph = np.arctan2(dy, dx)
    outer, inner = K.lin(K.hexrgb(eye['iris'])), K.lin(K.hexrgb(eye['inner']))
    t = np.clip((th - PUPIL) / (IRIS - PUPIL), 0, 1)
    down = -np.sin(ph) * th / IRIS  # −1 at the top of the iris, 1 at the bottom
    ray = 0.5 + 0.28 * np.sin(ph * 38 + 2.4 * np.sin(ph * 7 + 1.0) + 3 * t) + 0.22 * np.sin(ph * 71 + 1.9 * np.sin(ph * 11))
    # Deep above, where the lid keeps the light off; below, the light that came in through the dome gathers in a crescent.
    pool = soft(-0.45, 0.85, down + 0.10 * (ray - 0.5)) * soft(0.0, 0.40, t) * soft(1.02, 0.70, t)
    col = outer * (0.95 + 0.35 * t)[..., None] * (1 - pool[..., None]) + inner * 1.05 * pool[..., None]
    ring = np.exp(-((t - 0.16 - 0.04 * np.sin(ph * 23)) / 0.09) ** 2)
    col = col + inner * (0.20 * ring * soft(-0.9, 0.4, down))[..., None]
    col = col * (0.78 + 0.40 * ray * soft(0.02, 0.25, t))[..., None]
    col = col * (1 - 0.60 * soft(0.15, -0.95, down))[..., None]
    col = col * (1 - 0.90 * soft(0.72, 1.0, t))[..., None]
    white = K.lin(K.hexrgb('#ece6e1')) * (1 - 0.30 * soft(0.75, 1.5, th))[..., None]
    white = white * (1 - soft(0.85, 1.5, th)[..., None] * np.array([0.02, 0.13, 0.14], np.float32))
    out = soft(IRIS * 0.955, IRIS * 1.055, th)[..., None]
    col = col * (1 - out) + white * out
    pup = soft(PUPIL + 0.020, PUPIL - 0.012, th)[..., None]
    col = col * (1 - pup) + np.array([0.003, 0.0025, 0.003], np.float32) * pup
    Image.fromarray((np.clip(K.srgb(col), 0, 1)[::-1] * 255 + 0.5).astype(np.uint8)).save(path)
    return path
