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
        # Three groups, longest at the outer corner; within a group the lashes lean together at their tips.
        L = r * (0.10 + 0.42 * look['length'])
        for g, (t0, t1, m, size) in enumerate(((0.02, 0.24, 3, 0.62), (0.36, 0.58, 3, 0.86), (0.70, 0.97, 4, 1.0))):
            for i in range(m if look['length'] > 0.15 else 0):
                u = i / (m - 1)
                tt = t0 + (t1 - t0) * u
                q0 = _lid_point(head, s, np.array([tt]), True, lift, off)[0]
                o = (q0 - centre) / np.linalg.norm(q0 - centre)
                fan = s * (0.10 + 0.85 * soft(-0.4, 1.0, tt)) + s * (0.5 - u) * 0.75
                d = np.array([fan, 0.55, 0.0]) + o * 0.55
                d /= np.linalg.norm(d)
                k = np.linspace(0, 1, 6)[:, None]
                ln = L * size * (0.82 + 0.30 * np.sin(np.pi * (0.15 + 0.7 * u))) * rng.uniform(0.94, 1.06)
                pts = q0 + d * ln * k + np.array([0, 1.0, 0]) * ln * 0.38 * k ** 2 + np.array([0, 0, -1.0]) * ln * 0.10 * k ** 2
                wide = r * (0.026 + 0.030 * look['length'])
                v, f, uv = tube(pts, wide * np.array([1.0, 0.95, 0.78, 0.55, 0.30, 0.03]), 4, squash=0.6)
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


def brows(body, rng):
    """Hairs: short tapering strokes in rows that lie over one another, up and out by the nose, along the brow past the arch."""
    spec, head = body.spec['brow'], body.design
    mid, half = brow_shape(spec)
    sh = FS.Shapes(head)
    items, cols, roots = [], [], []
    n, rows = spec.get('hairs', 32), spec.get('rows', 5)
    raise_ = spec.get('raise', 0.006)
    for s in (1, -1):
        for j in range(rows):
            o = -0.80 + 1.45 * j / (rows - 1)  # from the lower edge to the upper
            for i in range(n):
                t = np.clip((i + 0.5 * (j % 2) + rng.uniform(-0.25, 0.25)) / n + (0.05 * abs(o) + rng.uniform(0, 0.035)) * (i < 4), 0.0, 0.985)
                if spec.get('gap') and s > 0 and spec['gap'][0] < t < spec['gap'][1]:
                    continue
                e_ = 1e-3
                tan = mid(min(t + e_, 1)) - mid(max(t - e_, 0))
                tan /= np.linalg.norm(tan)
                nor = np.array([-tan[1], tan[0]])
                h = float(half(t))
                c = mid(t) + nor * o * h
                # Which way it lies: standing at the front, combed along further on; the two edges lean into the shape.
                stand = 0.80 * (1 - soft(0.0, 0.45, t)) + 0.14
                lean = stand - o * 0.42 * soft(0.1, 0.5, t) - 0.10 * soft(0.5, 1.0, t)
                d = tan * np.cos(lean) + nor * np.sin(lean)
                ln = spec['width'] * spec.get('long', 2.3) * (0.62 + 0.50 * np.sin(np.pi * np.clip(t * 0.9 + 0.08, 0, 1))) * rng.uniform(0.85, 1.12)
                k = np.linspace(0, 1, 4)
                bend = nor * -o * 0.12
                xy = c + (d[None] * k[:, None] + bend * k[:, None] ** 2) * ln
                xy = xy * [s, 1]
                z = FS.depth(head, xy[:, 0], xy[:, 1])
                lift = raise_ * (0.35 + 1.0 * np.sin(np.pi * (0.10 + 0.75 * k))) * (0.9 + 0.35 * (j % 2))
                P = np.stack([xy[:, 0], xy[:, 1], z + lift], 1)
                wide = spec['width'] * spec.get('thick', 0.115) * np.array([0.80, 1.0, 0.72, 0.06]) * rng.uniform(0.85, 1.1)
                side = np.cross(np.gradient(P, axis=0), [0, 0, 1.0])
                side /= np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-9)
                top = np.array([0, 0, 1.0]) * (wide * 0.7)[:, None]
                g = np.stack([P - side * wide[:, None], P + top, P + side * wide[:, None]], 1)
                v, f, uv = grid(g)
                a, b_, c_ = (v[f[0][q]] for q in range(3))
                if np.cross(b_ - a, c_ - a)[2] < 0:
                    f = [x[::-1] for x in f]
                uv = np.stack([uv[:, 0], uv[:, 1]], 1)
                items.append((v, f, uv))
                roots.append(np.repeat(np.array([[c[0] * s, c[1], z[0]]]), len(v), 0))
                cols.append(np.stack([np.full(len(v), rng.uniform(0.82, 1.0)), np.full(len(v), rng.integers(1, 255) / 255), np.full(len(v), 4 / 64)], 1))
    v, f, uv = _join(items)
    root = np.concatenate(roots)
    names = ('browUpL', 'browUpR', 'browDown', 'browSad', 'wide', 'squint', 'blinkL', 'blinkR')
    d = sh.all(root, np.zeros(len(root)), np.ones(len(root)), names)
    # Each hair keeps its shape and goes with its root, and with what its tip lies on.
    e_ = sh.all(np.concatenate([v[:, :2], root[:, 2:]], 1), np.zeros(len(root)), np.ones(len(root)), names)
    p = _part(body, 'brows', v, f, 'brow', uv, {k: 0.5 * d[k] + 0.5 * e_[k] for k in names})
    p.color = np.concatenate(cols)
    return p


# ---------------------------------------------------------------------------
# Teeth and tongue
# ---------------------------------------------------------------------------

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
    wide = m['half'] * 0.62 * np.sqrt(np.clip(1 - (np.clip(w - 0.55, 0, 1) / 0.46) ** 2, 0, 1)) + 0.004
    P = np.stack([u * wide, m['y'] - 0.095 + 0.055 * np.cos(u * np.pi / 2) - 0.018 * np.exp(-(u / 0.16) ** 2) + 0.03 * np.sin(np.pi * w), front - 0.06 - (1 - w) * 0.42], -1)
    v, f, uv = grid(P)
    a_, b_, c_ = (v[f[len(f) // 2][z]] for z in range(3))
    if np.cross(b_ - a_, c_ - a_)[1] < 0:
        f = [x[::-1] for x in f]
    out.append((v, f, 'tongue', False))
    parts = []
    for v, f, mat, upper in out:
        # Shut lips keep the light out while the shade is baked: here it is set by depth instead.
        shade = 1.0 - 0.80 * np.clip((front - v[:, 2]) / (deep * 1.1), 0, 1) ** 0.8
        moves = {} if upper else {'open': sh.swing(v, np.full(len(v), 1.0 if mat != 'tongue' else 0.86))}
        p = _part(body, mat, v, f, mat, np.zeros((len(v), 2)), moves)
        p.shade = shade * (1.0 if upper else 0.85)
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
    pool = np.clip(0.5 - 0.62 * np.sin(ph), 0, 1) * soft(0.0, 0.25, t) * soft(1.0, 0.55, t)
    mix = np.clip(0.20 + 0.80 * soft(0.25, 0.95, t) - 0.62 * pool, 0, 1)[..., None]
    col = inner * (1 - mix) + outer * mix
    ray = 0.5 + 0.28 * np.sin(ph * 38 + 2.4 * np.sin(ph * 7 + 1.0) + 3 * t) + 0.22 * np.sin(ph * 71 + 1.9 * np.sin(ph * 11))
    ring = np.exp(-((t - 0.20 - 0.05 * np.sin(ph * 23)) / 0.10) ** 2)
    col = col * (0.80 + 0.36 * ray * soft(0.02, 0.30, t) * soft(1.0, 0.75, t) + 0.30 * ring)[..., None]
    col = col * (1 - 0.82 * soft(0.70, 1.0, t))[..., None]
    white = K.lin(K.hexrgb('#ece6e1')) * (1 - 0.30 * soft(0.75, 1.5, th))[..., None]
    white = white * (1 - soft(0.85, 1.5, th)[..., None] * np.array([0.02, 0.13, 0.14], np.float32))
    out = soft(IRIS * 0.955, IRIS * 1.055, th)[..., None]
    col = col * (1 - out) + white * out
    pup = soft(PUPIL + 0.020, PUPIL - 0.012, th)[..., None]
    col = col * (1 - pup) + np.array([0.003, 0.0025, 0.003], np.float32) * pup
    Image.fromarray((np.clip(K.srgb(col), 0, 1)[::-1] * 255 + 0.5).astype(np.uint8)).save(path)
    return path
