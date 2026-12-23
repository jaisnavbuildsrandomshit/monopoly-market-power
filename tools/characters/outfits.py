"""Evening wear for the six high rollers, cut and draped with cloth.py. Returns parts and which skin to keep."""
import numpy as np

import cloth as K
import face as F
from parts import Part, ellipsoid, frames, grid, lathe, merge, spline, tube

soft = K.soft


# ---------------------------------------------------------------------------
# Cuts on the neutral mesh (decimetres). The table hides everything below about y = 2.8.
# ---------------------------------------------------------------------------

def neck(c, y=5.55, slope=0.9, x0=0.5, back=0.0):
    return y + back * soft(0.3, -0.2, c.n[:, 2]) - c.n[:, 1] + slope * np.maximum(0, np.abs(c.n[:, 0]) - x0)


def vee(c, bottom, top, x_top, x_bottom=0.0, power=1.0):
    """Opens the front in a V from (x_bottom, bottom) to (x_top, top)."""
    t = np.clip((c.n[:, 1] - bottom) / (top - bottom), 0, 1.5)
    open_ = np.where(c.n[:, 1] >= bottom, x_bottom + (x_top - x_bottom) * t ** power, -0.4 * np.clip((bottom - c.n[:, 1]) / 0.3, 0, 1) + x_bottom)
    return np.abs(c.n[:, 0]) - open_ + 6 * soft(0.55, 0.0, c.n[:, 2])


def sleeve(c, end):
    return end - np.where(c.armw() > 0.35, c.arm()[0], 0)


def top_region(low=0.0):
    return lambda n: (n[:, 1] > low - 0.6) | (np.abs(n[:, 0]) > 2.6)


def hem(c, low):
    return c.n[:, 1] - low + 99 * (c.armw() > 0.5)


def tailor(body, cut, gap=0.5, relax=5, res=1, pads=0.0, layer='helper-tights', region=None):
    c = K.Cloth.of(body, region or top_region(), layer).clip(cut)
    if res:
        c = c.subdivide(res)
    c.push(gap)
    if pads:
        d = np.linalg.norm((np.abs(c.n) - [1.42, 5.62, 0.1]) / [0.75, 0.5, 0.8], axis=1)
        c.v[:, 1] += pads * soft(1, 0, d)
        c.v[:, 0] += np.sign(c.n[:, 0]) * pads * 0.5 * soft(1, 0, d)
    c.relax(relax, 0.5)
    c.outside(body.surface, gap * 0.85)
    return c


def smooth_front(c, amount=1.0):
    """Cloth spans the chest in one clean curve instead of clinging to it."""
    d = np.linalg.norm((np.stack([np.abs(c.n[:, 0]), c.n[:, 1], c.n[:, 2]], 1) - [0.62, 3.85, 1.35]) / [1.15, 1.0, 1.1], axis=1)
    m = soft(1.0, 0.45, d) * (c.armw() < 0.4)
    before = c.v.copy()
    c.relax(int(26 * amount), 0.7, m)
    lost = np.linalg.norm(c.v - before, axis=1)
    c.v += c.normals() * (m * min(0.5, np.quantile(lost[m > 0.3], 0.8) if (m > 0.3).any() else 0))[:, None]
    return c


def panel(c):
    """The part of a shirt that can be seen between the edges of an open jacket."""
    return (c.n[:, 2] > 0.35) & (np.abs(c.n[:, 0]) < 1.25) & (c.n[:, 1] < 5.25) & (c.n[:, 1] > 2.4) & (c.armw() < 0.3)


def settle(c, body, growth=0.05, cuff=None, obstacles=(), frames_=22, hold=(4.7, 5.4), bend=2.5):
    s, _ = c.arm()
    a = c.armw()
    pin = soft(hold[0], hold[1], c.n[:, 1]) * (1 - a)
    if cuff:
        pin = np.maximum(pin, soft(cuff - 0.08, cuff, s) * (a > 0.5) * 0.7)
    return K.drape(c, body, frames=frames_, growth=growth, pin=pin, obstacles=obstacles, bend=bend)


def pressed(c, body, clean, keep=0.22, slim=0.5, gap=0.34):
    """Tailored sleeves: a simulated sleeve bunches and folds into itself, so arms and shoulder caps go back
    to the clean cut and keep only a trace of the drape as creases. Above the elbow the skin underneath is
    left out, so the sleeve may be slimmer than the arm; from the elbow down it stays outside."""
    a = c.armw()
    s, _ = c.arm()
    m = soft(0.06, 0.45, a)
    upper = soft(0.92, 0.55, s)
    c.v += (clean - c.v) * (m * (1 - keep))[:, None]
    c.push(-slim * m * upper * soft(-0.35, 0.35, s) - 0.1 * m * (1 - upper))
    c.relax(10, 0.5, m)
    c.outside(body.surface, gap - (gap + slim * 0.8) * upper, a > 0.06)
    c.relax(3, 0.5, m)
    c.outside(body.surface, gap - (gap + slim) * upper, (a > 0.06) & (s > 0.6))
    # Below the button the front lies flat too.
    front = soft(2.75, 2.2, c.n[:, 1]) * (1 - a) * (c.n[:, 2] > -0.2)
    c.v += (clean - c.v) * (front * 0.8)[:, None]
    c.relax(14, 0.5, front)
    c.outside(body.surface, 0.42, front > 0.3)
    fold = np.exp(-((s - 1.0) / 0.16) ** 2) * np.cos((s - 1.0) * 34)  # cloth gathers at the elbow
    c.push(0.06 * np.maximum(fold, 0) * m)
    return c


def tuck(c, field, depth=0.15, over=0.30):
    """Eases an edge that another garment covers back toward the body, so it never shows through."""
    c.push(-depth * soft(over, 0.0, np.asarray(field(c), float)))
    return c


def seen(width, low, flare=(5.0, 5.3)):
    """The panel of a shirt that shows inside an open jacket, and all of it up at the collar."""
    return lambda c: np.minimum.reduce([width - np.abs(c.n[:, 0]) + 0.35 * soft(*flare, c.n[:, 1]), c.n[:, 1] - low, 0.75 - c.armw(), soft(0.0, 0.25, c.n[:, 2]) + 2 * soft(5.15, 5.4, c.n[:, 1]) - 0.5])


# ---------------------------------------------------------------------------
# Collars and lapels: one band that runs up a front edge, round the neck and down the other.
# ---------------------------------------------------------------------------

def opening(c, bottom, n=110):
    """The front edge as an ordered line from the wearer's left button, round the neck, to the right button."""
    best = None
    for loop in c.loops():
        q = c.n[loop]
        ok = (q[:, 1] > bottom) & (np.abs(q[:, 0]) < 2.2) & (c.w[loop][:, [i for i, k in enumerate(c.names) if k.startswith(('lowerarm', 'hand', 'foretw'))]].sum(1) < 0.2)
        if ok.sum() > 8 and (best is None or ok.sum() > best[1].sum()):
            best = (np.array(loop), ok)
    loop, ok = best
    if not ok.all():  # start the loop in the part we drop
        k = int(np.nonzero(~ok)[0][0])
        loop, ok = np.roll(loop, -k), np.roll(ok, -k)
        i = np.nonzero(ok)[0]
        loop = loop[i[0]:i[-1] + 1]
    else:  # a closed neckline: start at the front
        k = int(np.argmax(c.n[loop][:, 2] - np.abs(c.n[loop][:, 0])))
        loop = np.roll(loop, -k)
        loop = np.concatenate([loop, loop[:1]])
    if c.n[loop[len(loop) // 4]][0] < 0:
        loop = loop[::-1]
    N = c.normals()
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c.v[loop], axis=0), axis=1))])
    s = np.linspace(0, L[-1], n)
    pick = lambda A: np.stack([np.interp(s, L, A[loop][:, k]) for k in range(A.shape[1])], 1)
    v, nn, nt, w = pick(c.v), pick(N), pick(c.n), pick(c.w)
    nn /= np.linalg.norm(nn, axis=1, keepdims=True)
    k = np.array([1, 4, 6, 4, 1]) / 16
    for _ in range(3):  # iron out the steps left by the cut
        p = np.pad(v, ((2, 2), (0, 0)), 'reflect', reflect_type='odd')
        v = sum(k[j] * p[j:j + n] for j in range(5))
    return v, nn, nt, w


def band(c, line, width, stand=None, lift=0.22, thick=0.16, mat='lapel', name='lapel', sweep=None, tree=None):
    """A folded band along `line`: width(u), stand(u) and sweep(u) (slides the free edge along the line)."""
    v, N, nt, w = line
    n = len(v)
    u = np.linspace(0, 1, n)
    W = np.array([width(x) for x in u])
    St = np.array([stand(x) if stand else 0.0 for x in u])
    Sw = np.array([sweep(x) if sweep else 0.0 for x in u])
    T = np.gradient(v, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    O = np.cross(N, T)
    mid = v.mean(0)
    if np.sum((v + O - mid)[:, [0, 2]] ** 2) < np.sum((v - O - mid)[:, [0, 2]] ** 2):
        O = -O
    tree = tree or c.tree()
    up = np.array([0, 1.0, 0])

    def lay(p, h):
        out = np.empty_like(p)
        for i, x in enumerate(p):
            hit, nn, _, d = tree.find_nearest(tuple(x))
            hit, nn = np.array(hit), np.array(nn)
            if nn @ N[i] < 0:
                nn = -nn
            s = (x - hit) @ nn
            out[i] = hit + nn * h if s < h or not St[i] else x
        return out

    top = v + up * St[:, None] + N * 0.10
    rings = [v - N * 0.12 - O * 0.05, top - O * 0.10, top + N * lift * 1.1]
    for k in (0.3, 0.62, 0.9, 1.0):
        p = v + O * (W * k)[:, None] + T * (Sw * k ** 1.5)[:, None] + up * (St * (1 - k) ** 1.2)[:, None]
        rings.append(lay(p + N * lift, lift + thick * (0.6 if k < 0.95 else 0.2)))
    p = v + O * (W * 0.97)[:, None] + T * (Sw * 0.95)[:, None]
    rings.append(lay(p, 0.05))
    P = np.stack(rings, 1)  # along the line × across it
    vv, f, uv = grid(P, uv_scale=(1.0, 12.0))
    side = np.einsum('ij,ij->i', np.cross(P[:, 4] - P[:, 3], np.roll(P[:, 3], -1, 0) - P[:, 3])[:-1], N[:-1]).sum()
    if side < 0:
        f = [x[::-1] for x in f]
    ww = np.repeat(w, P.shape[1], 0)
    return Part(name, vv, f, mat, uv, w=ww)


def lapels(kind, wide):
    """(width, stand, sweep) for a tailored front; u = 0 and 1 at the button, 0.5 behind the neck."""
    a, b = 0.30, 0.345  # where the lapel meets the collar

    def width(u):
        x = min(u, 1 - u)
        if kind == 'shawl':
            return wide * (np.interp(x, [0, 0.04, 0.16, 0.28, 0.40, 0.5], [0.10, 0.42, 0.95, 1.0, 0.72, 0.62]))
        if x < a:
            return wide * np.interp(x, [0, 0.03, 0.14, a - 0.03, a], [0.10, 0.35, 0.80, 1.05, 1.18 if kind == 'peak' else 0.98])
        if x < b:
            return wide * np.interp(x, [a, a + 0.012, b - 0.012, b], [1.18 if kind == 'peak' else 0.98, 0.38, 0.38, 0.78])
        return wide * np.interp(x, [b, 0.42, 0.5], [0.80, 0.66, 0.62])

    def stand(u):
        x = min(u, 1 - u)
        return np.interp(x, [0, 0.27, 0.36, 0.5], [0, 0, 0.75, 0.95])

    def sweep(u):
        x = min(u, 1 - u)
        s = 1 if u < 0.5 else -1
        if kind == 'peak' and x < a + 0.006:
            return s * wide * 0.55 * soft(a - 0.10, a, x)
        return 0.0

    return width, stand, sweep


def shirt_collar(points=1.6, wide=1.7, stand=1.0, spread=0.7):
    def width(u):
        x = min(u, 1 - u)
        return wide * np.interp(x, [0, 0.05, 0.16, 0.5], [1.25, 1.08, 0.88, 0.80])

    def st(u):
        return stand

    def sweep(u):
        x = min(u, 1 - u)
        s = -1 if u < 0.5 else 1
        return s * points * spread * soft(0.13, 0.0, x)

    return width, st, sweep


# ---------------------------------------------------------------------------
# Small things.
# ---------------------------------------------------------------------------

def on(c, x, y, front=True, tree=None):
    """The point, normal and weights of a garment nearest a neutral position."""
    q = np.stack([c.n[:, 0], c.n[:, 1]], 1)
    ok = (c.n[:, 2] > 0.35) if front else (c.n[:, 2] < 0.2)
    ok &= c.armw() < 0.5
    ids = np.nonzero(ok)[0]
    d = np.linalg.norm(q[ids] - [x, y], axis=1)
    k = ids[np.argsort(d)[:4]]
    ww = 1 / np.maximum(np.sort(d)[:4], 1e-3)
    ww /= ww.sum()
    N = c.normals()
    n = ww @ N[k]
    return ww @ c.v[k], n / np.linalg.norm(n), ww @ c.w[k]


def basis(n, up=(0, 1, 0)):
    x = np.cross(up, n)
    x /= np.linalg.norm(x)
    y = np.cross(n, x)
    return np.stack([x, y, n], 1)


def place(v, p, n, spin=0.0):
    B_ = basis(n)
    c, s = np.cos(spin), np.sin(spin)
    R = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
    return p + v @ R.T @ B_.T


def button(c, x, y, r=0.42, mat='button', lift=0.12):
    p, n, w = on(c, x, y)
    v, f, uv = lathe([(0.001, 0.20), (0.35, 0.18), (0.62, 0.14), (0.80, 0.20), (0.95, 0.20), (1.0, 0.10), (0.96, 0.0), (0.001, -0.02)], 20)
    v = np.stack([v[:, 0], v[:, 2], v[:, 1]], 1) * r
    return Part('button', place(v, p + n * lift, n), [q[::-1] for q in f], mat, uv, w=np.repeat(w[None], len(v), 0))


def pocket_square(c, x=0.98, y=4.35, mat='second', size=1.0):
    p, n, w = on(c, x, y)
    out = []
    for k, (dx, h, a) in enumerate([(-0.55, 1.15, 0.30), (0.0, 1.55, 0.0), (0.55, 1.2, -0.30)]):
        t = np.linspace(0, 1, 7)
        s = np.linspace(-1, 1, 7)
        P = np.stack([np.outer(1 - t ** 1.4, s) * 0.62 + dx + np.outer(t, np.ones(7)) * a, np.outer(t, np.ones(7)) * h - 0.1, 0.16 + 0.05 * k + 0.12 * np.outer(np.ones(7), 1 - s**2) * (1 - t[:, None])], -1) * size
        v, f, uv = grid(P)
        out.append(Part('square', place(v, p, n), f, mat, uv, w=np.repeat(w[None], len(v), 0)))
    # The pocket welt.
    P = np.stack([np.stack([np.linspace(-1.35, 1.35, 9), np.full(9, yy) + np.linspace(-0.10, 0.10, 9), np.full(9, zz)], 1) for yy, zz in [(-0.28, 0.05), (-0.26, 0.30), (0.06, 0.34), (0.10, 0.14)]]) * size
    v, f, uv = grid(P)
    out.append(Part('welt', place(v, p, n), f, 'main', uv, w=np.repeat(w[None], len(v), 0)))
    return out


def hoop(path_v, w, radius, mat, name='trim', sides=8, closed=False):
    """A tube along a line that already carries weights."""
    v, f, uv = tube(path_v, radius, sides, cap=not closed)
    ww = np.repeat(w, sides, 0)
    if not closed:
        ww = np.concatenate([ww, w[:1], w[-1:]])
    return Part(name, v, f, mat, uv * [1, 30], w=ww)


def neck_path(body, drop_front, drop_back=0.25, rx=0.62, n=72, gap=0.18, surfaces=None, y0=5.45):
    """A necklace line: a ring round the neck base, hanging lower in front, resting on the skin or cloth."""
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    nb = body.neutral
    P = []
    # Work in game space around the neck joint.
    J = body.seat.P['neck_01']
    s = float(np.mean(np.asarray(body.spec['scale']))) * 5
    for t in a:
        front = (1 + np.cos(t)) / 2
        r = rx * (1 + 0.55 * front * drop_front)
        P.append([J[0] + np.sin(t) * r * s * (1 - 0.30 * front * min(1, drop_front)), J[1] - 0.25 * s + (-(drop_front * front**1.5) - drop_back * (1 - front)) * s * 0.55, J[2] - 0.35 * s * front + (0.15 - np.cos(t) * r * 0.9) * s])
    P = np.array(P)
    trees = surfaces or [body.surface]
    W = []
    for i, p in enumerate(P):
        best = None
        for tr in trees:
            hit, nn, fi, d = tr.find_nearest(tuple(p))
            hit, nn = np.array(hit), np.array(nn)
            h = (p - hit) @ nn
            if best is None or h < best[0]:
                best = (h, hit, nn)
        P[i] = best[1] + best[2] * gap
    for _ in range(4):
        P = P * 0.5 + (np.roll(P, 1, 0) + np.roll(P, -1, 0)) * 0.25
    ids, ws = body.nearest(P)
    return P, body.skin_weights(ids, ws)


def beads(P, w, r, mat, every=1.0, name='beads', shape='bead', seed=1, front=None):
    """Spheres or links set along a closed line."""
    Q = np.concatenate([P, P[:1]])
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))])
    n = max(6, int(L[-1] / (2 * r * every)))
    s = (np.arange(n) + 0.5) / n * L[-1]
    c = np.stack([np.interp(s, L, Q[:, k]) for k in range(3)], 1)
    ww = np.repeat(w, 1, 0)
    W = np.concatenate([ww, ww[:1]])
    cw = np.stack([np.interp(s, L, W[:, k]) for k in range(W.shape[1])], 1)
    t = np.gradient(c, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    v, f, uv, wo, off = [], [], [], [], 0
    depth = (c[:, 2] - c[:, 2].min()) / np.ptp(c[:, 2])
    for i in range(n):
        if front is not None and depth[i] > front:  # the rest is under a collar
            continue
        if shape == 'bead':
            a, b, u = ellipsoid((0, 0, 0), (r, r, r), 12, 8)
        else:
            th = np.linspace(0, 2 * np.pi, 14, endpoint=False)
            ring = np.stack([np.cos(th) * r * 1.25, np.sin(th) * r * 0.80, 0 * th], 1)
            rings = []
            for q in np.linspace(0, 2 * np.pi, 6, endpoint=False):
                nrm = np.stack([np.cos(th), np.sin(th), 0 * th], 1)
                rings.append(ring + nrm * np.cos(q) * r * 0.30 + np.array([0, 0, 1]) * np.sin(q) * r * 0.30)
            G = np.array(rings)
            G = np.concatenate([G, G[:1]])
            a, b, u = grid(G, close_u=True)
            x = t[i]
            up = np.array([0, 1, 0]) if abs(x[1]) < 0.8 else np.array([0, 0, 1.0])
            y = np.cross(up, x)
            y /= np.linalg.norm(y)
            z = np.cross(x, y)
            an = (np.pi / 2 if i % 2 else 0) + 0.5
            y, z = y * np.cos(an) + z * np.sin(an), z * np.cos(an) - y * np.sin(an)
            a = a @ np.stack([x, y, z])
        v.append(a + c[i]); uv.append(u)
        f += [tuple(k + off for k in q) for q in b]
        wo.append(np.repeat(cw[i][None], len(a), 0))
        off += len(a)
    return Part(name, np.concatenate(v), f, mat, np.concatenate(uv), w=np.concatenate(wo))


def rings_on(body, picks, mat='gold'):
    """Finger rings: (side, finger, stone colour material or None)."""
    out = []
    for s, finger, stone in picks:
        a, b = body.seat.P[f'{finger}_01_{s}'], body.seat.P[f'{finger}_02_{s}']
        d = (b - a) / np.linalg.norm(b - a)
        c = a + (b - a) * 0.52
        # Radius from the skin round the finger.
        ids = body.vg['body']
        q = body.v[ids]
        t = (q - c) @ d
        near = q[(np.abs(t) < 0.35) & (np.linalg.norm(q - c, axis=1) < 2.2)]
        r = np.quantile(np.linalg.norm((near - c) - ((near - c) @ d)[:, None] * d, axis=1), 0.55) if len(near) else 0.8
        ctr = c + ((near - c) - ((near - c) @ d)[:, None] * d).mean(0) if len(near) else c
        up = np.array([0, 1, 0]) - d * d[1]
        up /= np.linalg.norm(up)
        sd = np.cross(up, d)
        th = np.linspace(0, 2 * np.pi, 28, endpoint=False)
        prof = [(-0.26, 0.02), (-0.24, 0.16), (0.0, 0.22), (0.24, 0.16), (0.26, 0.02)]
        R = np.array([[ctr + d * x + (up * np.cos(k) + sd * np.sin(k)) * (r * 1.02 + h) for k in th] for x, h in prof])
        v, f, uv = grid(R, close_u=True)
        out.append(Part('ring', v, f, mat, uv, bone=f'{finger}_01_{s}'))
        if stone:
            v, f, uv = ellipsoid((0, 0, 0), (0.62, 0.34, 0.50), 10, 5)
            out.append(Part('stone', ctr + up * (r + 0.42) + v[:, :1] * sd + v[:, 1:2] * up + v[:, 2:] * d, f, stone, uv, bone=f'{finger}_01_{s}', smooth=False))
    return out


def watch(body, s='l', mat='gold', dial='enamel'):
    a, b = body.seat.P[f'lowerarm_{s}'], body.seat.P[f'hand_{s}']
    d = (b - a) / np.linalg.norm(b - a)
    c = b - d * 1.7
    q = body.v[body.vg['body']]
    t = (q - c) @ d
    near = q[(np.abs(t) < 0.5) & (np.linalg.norm(q - c, axis=1) < 4)]
    up = np.array([0, 1, 0]) - d * d[1]
    up /= np.linalg.norm(up)
    sd = np.cross(up, d)
    y, x = (near - c) @ up, (near - c) @ sd
    ry, rx, cy, cx = np.ptp(y) / 2 + 0.12, np.ptp(x) / 2 + 0.12, (y.max() + y.min()) / 2, (x.max() + x.min()) / 2
    ctr = c + up * cy + sd * cx
    th = np.linspace(0, 2 * np.pi, 40, endpoint=False)
    prof = [(-0.75, 0.0), (-0.72, 0.18), (-0.3, 0.26), (0.3, 0.26), (0.72, 0.18), (0.75, 0.0)]
    R = np.array([[ctr + d * x_ + up * np.cos(k) * (ry + h) + sd * np.sin(k) * (rx + h) for k in th] for x_, h in prof])
    v, f, uv = grid(R, close_u=True)
    bone = f'foretw2_{s}'
    out = [Part('strap', v, f, mat, uv * [30, 1], bone=bone)]
    v, f, uv = lathe([(0.001, 0.42), (0.92, 0.42), (0.98, 0.50), (1.12, 0.48), (1.16, 0.2), (1.1, 0.0)], 32)
    M = lambda v: ctr + up * ry + v[:, :1] * sd * 1.25 + v[:, 1:2] * up * 1.25 + v[:, 2:] * d * 1.25
    n_in = 32 * 1
    out.append(Part('case', M(v), [q[::-1] for q in f], mat, uv, bone=bone))
    v, f, uv = lathe([(0.001, 0.46), (0.90, 0.44)], 32)
    out.append(Part('dial', M(v), [q[::-1] for q in f], dial, uv, bone=bone))
    return out


def earrings(body, style='drop', stone='gem', L=3.0):
    """Hang from the lobes on their own little springs."""
    out = []
    n = body.neutral
    ids = np.array(body.vg['body'])
    for s, k in (('l', 1), ('r', -1)):
        lobe = ids[np.argsort(np.linalg.norm(n[ids] - [k * 0.80, 6.93, 0.36], axis=1))[:5]]
        p = body.v[lobe].mean(0) + np.array([-k * 0.25, -0.15, -0.2])
        bone = f'ear_{s}'
        body.springs[bone] = dict(parent='head', points=[p, p - [0, L, 0]], stiff=60, damp=5)
        items = []
        v, f, uv = ellipsoid(p, (0.30, 0.30, 0.30), 10, 6)
        items.append(Part('stud', v, f, stone, uv, bone=bone, smooth=False))
        if style == 'drop':
            v, f, uv = tube(np.array([p, p - [0, L * 0.42, 0]]), 0.055, 6)
            items.append(Part('wire', v, f, 'gold', uv, bone=bone))
            for q, r in ((0.42, 0.34), (0.60, 0.26)):
                v, f, uv = ellipsoid(p - [0, L * q, 0], (r, r * 1.3, r), 8, 5)
                items.append(Part('g', v, f, stone, uv, bone=bone, smooth=False))
            v, f, uv = lathe([(0.001, 0.0), (0.42, -0.5), (0.52, -0.95), (0.36, -1.35), (0.001, -1.55)], 9)
            items.append(Part('g', v * [1, 0.9, 0.8] + p - [0, L * 0.66, 0], [q[::-1] for q in f], stone, uv, bone=bone, smooth=False))
        elif style == 'hoop':
            t = np.linspace(0, 2 * np.pi, 33)
            r = L * 0.42
            ring = np.stack([0 * t, np.cos(t) * r - r, np.sin(t) * r], 1) + p
            v, f, uv = tube(ring, 0.11, 8, cap=False)
            items.append(Part('hoop', v, f, 'gold', uv, bone=bone))
        elif style == 'pearl':
            v, f, uv = ellipsoid(p - [0, 0.85, 0], (0.52, 0.58, 0.52), 14, 9)
            items.append(Part('pearl', v, f, 'pearl', uv, bone=bone))
        out += items
    return out


def fur(path, radius, weights, length=1.25, layers=16, sides=30, droop=0.45, comb=0.35, mat='fur'):
    """A plush stole: nested shells round a tube. The game cuts strands out of them (see `fur` in materials.ts);
    the vertex colour carries shade, height (0 at the root, 1 at the tip) and 1."""
    P = np.asarray(path, float)
    rad = np.broadcast_to(np.asarray(radius, float), (len(P),))
    t, S, U = frames(P)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    a = np.linspace(0, 2 * np.pi, sides + 1)
    o = np.cos(a)[None, :, None] * S[:, None] + np.sin(a)[None, :, None] * U[:, None]
    shrink = rad / rad.max()
    v, col = [], []
    for h in np.linspace(0, 1, layers) ** 0.9:
        ends = np.clip(shrink * 1.4, 0, 1)
        r = np.maximum(rad - length * 0.55, 0.05) + length * h * ends
        q = P[:, None] + o * r[:, None, None] + (np.array([0, -1.0, 0]) * droop * h**1.6 + t[:, None] * comb * h**1.4) * (length * ends)[:, None, None]
        v.append(q.reshape(-1, 3))
        col.append(np.tile([0.62 + 0.38 * h, h, 1.0], (q.shape[0] * q.shape[1], 1)))
    n = len(P) * (sides + 1)
    one = [(i * (sides + 1) + j, i * (sides + 1) + j + 1, (i + 1) * (sides + 1) + j + 1, (i + 1) * (sides + 1) + j) for i in range(len(P) - 1) for j in range(sides)]
    x = np.cross(v[-1][one[0][1]] - v[-1][one[0][0]], v[-1][one[0][3]] - v[-1][one[0][0]])
    if x @ (v[-1][one[0][0]] - P[0]) < 0:
        one = [q[::-1] for q in one]
    f = [tuple(i + n * k for i in q) for k in range(layers) for q in one]
    uv = np.stack([np.tile(a / (2 * np.pi), len(P)), np.repeat(L / (2 * np.pi * rad.max()), sides + 1)], 1)
    out = Part('fur', np.concatenate(v), f, mat, np.tile(uv, (layers, 1)), w=np.tile(np.repeat(weights, sides + 1, 0), (layers, 1)), color=np.concatenate(col))
    out.shells = (layers, one)  # shade is measured on the outermost shell only
    return [out]


# ---------------------------------------------------------------------------
# Legs and shoes: simple, since the table hides them.
# ---------------------------------------------------------------------------

def trousers(body, mat='main', gap=0.45, shoe='shoe', sole='sole'):
    c = K.Cloth.of(body, lambda n: (n[:, 1] < 1.2) & (np.abs(n[:, 0]) < 2.7) & (n[:, 1] > -7.6)).clip(lambda c: c.n[:, 1] + 7.1)
    c.push(gap).relax(6, 0.5)
    c.outside(body.surface, gap * 0.8)
    c = c.subdivide(1)
    q = np.abs(c.n[:, 1] + 3.7)
    c.push(0.18 * np.sin(c.n[:, 1] * 9 + np.sin(c.n[:, 0] * 5)) * np.exp(-(q / 0.7) ** 2))
    return [c.part('trousers', mat), *shoes(body, shoe, sole)]


def shoes(body, mat='shoe', sole='sole', heel=0.0):
    c = K.Cloth.of(body, lambda n: (n[:, 1] < -7.15) & (np.abs(n[:, 0]) < 3.2), 'body')
    c.push(0.28).relax(10, 0.6)
    c.v[:, 1] = np.maximum(c.v[:, 1], 0.12)
    return [c.part('shoes', mat)]


def gown_skirt(body, mat='main', hemline=1.0):
    """A long skirt over the lap, falling from the knees."""
    P = body.seat.P
    hip, knee, foot = P['pelvis'], (P['calf_l'] + P['calf_r']) / 2, (P['foot_l'] + P['foot_r']) / 2
    kx = abs(P['calf_l'][0])
    path = spline([hip + [0, 5.0, 0.6], hip + [0, 1.5, -1.0], hip + [0, 1.0, -6.0], knee + [0, 0.6, 3.5], knee + [0, -1.5, -2.6], knee + [0, -9, -2.2], [0, hemline, foot[2] - 2.0]], 30)
    wx = np.interp(np.linspace(0, 1, 30), [0, 0.12, 0.3, 0.5, 0.65, 1], [5.6, 7.6, kx + 4.6, kx + 4.3, kx + 4.4, kx + 5.6])
    wz = np.interp(np.linspace(0, 1, 30), [0, 0.12, 0.3, 0.5, 0.65, 1], [4.6, 5.4, 4.6, 4.0, 4.2, 5.2])
    t = np.gradient(path, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    X = np.array([1.0, 0, 0])
    a = np.linspace(0, 2 * np.pi, 64, endpoint=False)
    rings = []
    for i in range(30):
        up = np.cross(t[i], X)
        k = i / 29
        fold = 1 + 0.05 * k**1.5 * np.sin(a * 9 + 2 * np.sin(a * 2)) * np.clip(k * 2 - 0.6, 0, 1)
        sq = lambda c_, p: np.sign(c_) * np.abs(c_) ** p
        rings.append(path[i] + np.outer(sq(np.cos(a), 0.85) * wx[i] * fold, X) + np.outer(sq(np.sin(a), 0.85) * wz[i] * fold, up))
    v, f, uv = grid(np.array(rings), close_u=True, uv_scale=(8, 8))
    ids, ws = body.nearest(v)
    w = body.skin_weights(ids, ws)
    # The lap follows both thighs evenly, so the skirt never tears between the knees.
    nm = body.names
    for k in ('thigh', 'calf', 'foot', 'ball'):
        L_, R_ = nm.index(f'{k}_l'), nm.index(f'{k}_r')
        s = w[:, L_] + w[:, R_]
        m = soft(-5, 5, v[:, 0])
        w[:, R_], w[:, L_] = s * m, s * (1 - m)
    return Part('skirt', v, f, mat, uv, w=w)


# ---------------------------------------------------------------------------
# The six outfits.
# ---------------------------------------------------------------------------

def _finish(c, name, mat, rim=True, sub=1, depth=0.35, roll=0.13, **kw):
    if sub:
        c = c.subdivide(sub)
    if rim:
        c = c.rim(depth, roll)
    return c.part(name, mat, **kw)


def suit(body, bottom=3.05, gap=0.55, pads=0.55, cuff=1.90, kind='peak', wide=2.6, growth=0.055, shirt_mat='second', lapel_mat='lapel', shirt_v=None, open_neck=4.75, x_top=0.62, collar=None, relax=6, main='main', flare=(5.0, 5.3), collar_lift=0.75):
    """A shirt with an open collar under a tailored jacket. Returns (parts, jacket, shirt)."""
    parts = []
    sh = tailor(body, lambda c: np.minimum.reduce([neck(c, 5.62, 0.9, 0.45), vee(c, open_neck, 5.6, 0.36, 0.0, 0.8), hem(c, 1.2), sleeve(c, 0.9)]), 0.22, 3)
    # The collar follows the whole shirt's neckline; after that only the panel that shows is kept.
    whole = sh.subdivide(1)
    ln = opening(whole, open_neck + 0.02)
    show = seen(0.98, 2.75, flare)
    sh_f = tuck(whole.clip(show), show)
    parts.append(sh_f.part('shirt', shirt_mat))
    w, st, sw = shirt_collar(*(collar or (1.5, 1.9, 0.9)))
    j = tailor(body, lambda c: np.minimum.reduce([neck(c, 5.60, 0.85, 0.50), vee(c, bottom, 5.55, x_top, 0.02, 0.85), hem(c, 0.2), sleeve(c, cuff)]), gap, relax, pads=pads)
    clean = j.v.copy()
    j = pressed(settle(j, body, growth, cuff), body, clean)
    j.outside(body.surface, 0.44, (j.armw() > 0.5) & (j.arm()[0] > 1.55))  # room for the shirt cuff
    j.outside(sh_f.tree(), 0.22, panel(j))
    jf = j.subdivide(1)
    parts.append(jf.rim(0.4, 0.14).part('jacket', main))
    line = opening(jf, bottom + 0.02)
    lw, ls, lsw = lapels(kind, wide)
    parts.append(band(jf, line, lw, ls, sweep=lsw, mat=lapel_mat, lift=0.24))
    # The shirt collar sits over the lapels at the neck.
    parts.append(band(sh_f, ln, w, st, sweep=sw, mat=shirt_mat, name='collar', lift=collar_lift, tree=jf.tree() if collar and len(collar) > 4 else None))
    for y in (bottom - 0.10, bottom - 0.75):
        parts.append(button(jf, -0.10, y, 0.46))
    return parts, jf, sh_f


def cuffs(body, end=2.04, mat='second', link='gold'):
    out = []
    c = K.Cloth.of(body, lambda n: np.abs(n[:, 0]) > 3.0).clip(lambda c: np.minimum(c.arm()[0] - 1.80, end - c.arm()[0]))
    c = c.subdivide(1)
    c.push(0.46).relax(8, 0.5)
    c.outside(body.surface, 0.42)
    tuck(c, lambda c: c.arm()[0] - 1.80, 0.26, 0.06)
    out.append(c.rim(0.2, 0.09).part('cuffs', mat))
    return out


def lou(body, rng):
    parts, j, sh = suit(body, bottom=3.0, gap=0.55, pads=0.62, kind='peak', wide=3.1, growth=0.06, open_neck=4.55, x_top=0.70, collar=(1.9, 2.2, 0.9), flare=(4.55, 4.95), collar_lift=1.25)
    parts += pocket_square(j, 1.05, 4.32, 'accent', 1.55) + cuffs(body) + trousers(body)
    P, w = neck_path(body, 1.05, gap=0.24, rx=0.74, surfaces=[body.surface, sh.tree()])
    parts.append(beads(P, w, 0.40, 'gold', 0.92, 'chain', 'link'))
    parts += rings_on(body, [('r', 'pinky', 'ruby'), ('r', 'middle', None), ('l', 'ring', None)]) + watch(body, 'l')
    keep = lambda n, q: (n[1] > 5.3 and abs(n[0]) < 1.0) or (n[1] > 4.2 and abs(n[0]) < 0.75 and n[2] > 0.4) or abs(n[0]) > 3.95
    return parts, keep


def jet(body, rng):
    parts = []
    tee = tailor(body, lambda c: np.minimum.reduce([neck(c, 5.42, 0.9, 0.55, 0.15), hem(c, 1.0), sleeve(c, 0.55)]), 0.22, 3)
    whole = tee.subdivide(1)
    ln = opening(whole, 4.6)
    show = seen(1.04, 2.34)
    tf = tuck(whole.clip(show), show)
    parts.append(tf.part('tee', 'second'))
    parts.append(hoop(ln[0] + ln[1] * 0.10, ln[3], 0.24, 'second', 'neckrib'))
    j = tailor(body, lambda c: np.minimum.reduce([neck(c, 5.58, 0.85, 0.52), vee(c, 2.25, 5.5, 0.80, 0.12, 0.8), hem(c, 0.2), sleeve(c, 1.50)]), 0.5, 6, pads=0.25)
    clean = j.v.copy()
    j = pressed(settle(j, body, 0.075, 1.50), body, clean, 0.3, 0.42)
    j.outside(tf.tree(), 0.25, panel(j))
    jf = j.subdivide(1)
    parts.append(jf.rim(0.4, 0.14).part('jacket', 'main'))
    lw, ls, lsw = lapels('notch', 2.1)
    parts.append(band(jf, opening(jf, 2.27), lw, ls, sweep=lsw, mat='lapel'))
    parts += pocket_square(jf, 1.02, 4.32, 'accent', 1.35) + trousers(body)
    P, w = neck_path(body, 1.25, gap=0.45, rx=0.72, surfaces=[whole.tree()])
    parts.append(beads(P, w, 0.30, 'gold', 0.92, 'chain', 'link', front=0.42))
    k = int(np.argmin(P[:, 1]))
    v, f, uv = lathe([(0.001, 1.5), (0.35, 1.05), (0.55, 0.3), (0.55, -0.7), (0.38, -1.0), (0.001, -1.0)], 14)
    parts.append(Part('rocket', v * 0.9 + P[k] + [0, -1.35, -0.35], [q[::-1] for q in f], 'gold', uv, w=np.repeat(w[k][None], len(v), 0)))
    parts += rings_on(body, [('r', 'index', None), ('l', 'middle', 'gem')]) + watch(body, 'l')
    keep = lambda n, q: (n[1] > 5.0 and abs(n[0]) < 1.1) or abs(n[0]) > 3.45
    return parts, keep


def cravat(sh, top=5.42, bottom=3.0, mat='accent'):
    """A silk cravat: puffed at the throat, pleated, running down inside the lapels; pinned with a ruby."""
    T, A = np.linspace(0, 1, 30), np.linspace(-1, 1, 33)
    half = np.interp(T, [0, 0.08, 0.17, 0.27, 0.36, 0.6, 1], [0.34, 0.31, 0.29, 0.22, 0.27, 0.33, 0.24])
    puff = np.interp(T, [0, 0.06, 0.16, 0.26, 0.33, 0.45, 1], [0.20, 0.80, 1.75, 1.30, 0.95, 1.05, 0.40])
    P, N, W = [], [], []
    for t, h in zip(T, half):
        row = [on(sh, a * h, top + (bottom - top) * t) for a in A]
        P.append([r[0] for r in row]); N.append([r[1] for r in row]); W.append([r[2] for r in row])
    P, N, W = np.array(P), np.array(N), np.array(W)
    for _ in range(6):  # the shirt's own creases must not show in the silk
        for X in (P, N):
            Q = np.pad(X, ((1, 1), (1, 1), (0, 0)), 'reflect', reflect_type='odd')
            X[:] = 0.4 * X + 0.15 * (Q[2:, 1:-1] + Q[:-2, 1:-1] + Q[1:-1, 2:] + Q[1:-1, :-2])
    N /= np.linalg.norm(N, axis=-1, keepdims=True)
    dome = np.clip(1 - np.abs(A) ** 2.6, 0, 1) ** 0.7
    pleat = 0.24 * np.cos(A[None] * 11.5 + 0.9 * np.sin(T * 4)[:, None]) * np.interp(T, [0, 0.10, 0.26, 1], [0.1, 0.45, 1.0, 0.9])[:, None]
    H = 0.12 + (puff[:, None] + pleat) * dome[None]
    v, f, uv = grid(P + N * H[..., None], uv_scale=(2, 3))
    q = v[np.array(f)]
    if np.einsum('ij,ij->i', np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), N.reshape(-1, 3)[np.array(f)[:, 0]]).sum() < 0:
        f = [x[::-1] for x in f]
    out = [Part('cravat', v, f, mat, uv, w=W.reshape(-1, W.shape[-1]))]
    k, m = 8, 16  # at the pinch
    v, f, uv = ellipsoid((0, 0, 0), (0.44, 0.44, 0.30), 10, 6)
    out.append(Part('pin', place(v, P[k, m] + N[k, m] * (H[k, m] + 0.12), N[k, m]), f, 'ruby', uv, w=np.repeat(W[k, m][None], len(v), 0), smooth=False))
    v, f, uv = lathe([(0.001, 0.05), (0.62, 0.05), (0.66, 0.0), (0.62, -0.08), (0.001, -0.08)], 20)
    out.append(Part('pin', place(np.stack([v[:, 0], v[:, 2], v[:, 1]], 1), P[k, m] + N[k, m] * (H[k, m] + 0.06), N[k, m]), f, 'gold', uv, w=np.repeat(W[k, m][None], len(v), 0)))
    return out


def percival(body, rng):
    parts, j, sh = suit(body, bottom=2.95, gap=0.5, pads=0.5, kind='shawl', wide=2.7, growth=0.05, open_neck=4.95, x_top=0.66, collar=(1.2, 1.8, 1.0))
    parts += pocket_square(j, 1.02, 4.34, 'accent', 1.4) + cuffs(body) + trousers(body, 'trousers')
    parts += cravat(sh)
    parts += rings_on(body, [('r', 'ring', 'ruby'), ('l', 'pinky', None)])
    keep = lambda n, q: (n[1] > 5.2 and abs(n[0]) < 1.0) or abs(n[0]) > 3.95
    return parts, keep


def _bodice(body, cut, mat='main', gap=0.16, relax=4, sub=2):
    c = tailor(body, cut, gap, relax, 1)
    smooth_front(c, 2.2)
    f = c.subdivide(sub - 1)
    f.outside(body.surface, gap * 0.9, f.n[:, 1] > 4.0)
    return f


def vivienne(body, rng):
    """A fitted emerald sequin gown, long satin gloves and diamonds."""
    cut = lambda c: np.minimum.reduce([vee(c, 4.20, 5.75, 0.92, 0.0, 0.62), 1.62 - np.abs(c.n[:, 0]) + 0.02 * c.n[:, 1], sleeve(c, 0.02) + 2 * (np.abs(c.n[:, 0]) < 1.45), hem(c, 0.4), 4.95 - c.n[:, 1] + 6 * soft(0.62, 0.40, np.abs(np.abs(c.n[:, 0]) - 1.16) * 1.4) + 0 * c.n[:, 2]])
    f = _bodice(body, cut)
    parts = [f.rim(0.2, 0.08).part('gown', 'main', 0.2), gown_skirt(body)]
    for loop in f.loops():
        if c_mean(f, loop) > 3.0:
            q = np.array(loop)
            v = f.v[q] + f.normals()[q] * 0.10
            v, w = smooth_loop(v, f.w[q])
            parts.append(hoop(v, w, 0.13, 'trim', 'edge', 7, True))
    g = K.Cloth.of(body, lambda n: np.abs(n[:, 0]) > 2.0, 'body').clip(lambda c: c.arm()[0] - 0.42).subdivide(1)
    g.push(0.13)
    g.relax(3, 0.5, c_arm_top(g))
    g.outside(body.surface, 0.10)
    gl = g.part('gloves', 'glove')
    parts.append(gl)
    for loop in g.loops():
        q = np.array(loop)
        if len(q) > 20:
            v, w = smooth_loop(g.v[q] + g.normals()[q] * 0.10, g.w[q])
            parts.append(hoop(v, w, 0.14, 'glove', 'edge', 7, True))
    P, w = neck_path(body, 0.12, drop_back=0.0, gap=0.22, rx=0.52)
    parts.append(beads(P + [0, 1.3, 0], w, 0.27, 'gem', 0.98, 'choker'))
    parts.append(beads(P + [0, 0.75, 0], w, 0.19, 'gem', 1.0, 'choker2'))
    k = int(np.argmin(P[:, 2]))
    v, f_, uv = lathe([(0.001, 0.25), (0.62, 0.0), (0.72, -0.6), (0.4, -1.25), (0.001, -1.55)], 10)
    parts.append(Part('drop', v * [1, 1, 0.6] + P[k] + [0, 0.35, -0.25], [q[::-1] for q in f_], 'emerald', uv, w=np.repeat(w[k][None], len(v), 0), smooth=False))
    parts += earrings(body, 'drop', 'gem', 3.4) + rings_on(body, [('r', 'ring', 'emerald')])
    parts += shoes(body, 'glove')
    keep = lambda n, q: n[1] > 4.12 and abs(n[0]) < 3.05
    return parts, keep


def c_arm_top(g):
    """Where a long glove ends: its hem is kept even."""
    return soft(0.75, 0.45, g.arm()[0])


def c_mean(c, loop):
    return float(c.n[loop][:, 1].mean())


def smooth_loop(v, w, times=6):
    for _ in range(times):
        v = v * 0.5 + (np.roll(v, 1, 0) + np.roll(v, -1, 0)) * 0.25
    return np.concatenate([v, v[:1]]), np.concatenate([w, w[:1]])


def agatha(body, rng):
    """A plum velvet evening dress with a satin portrait neckline, pearls and a white fur stole."""
    def cut(c):
        x = np.abs(c.n[:, 0])
        arm = soft(1.25, 1.75, x)  # the line runs level over the bust and round the upper arms
        chest = 4.62 + 0.10 * np.exp(-((x - 0.7) / 0.45) ** 2) - c.n[:, 1] + 0.30 * soft(0.4, -0.2, c.n[:, 2])
        off = (c.arm()[0] - 0.24) * 2.0
        return np.minimum.reduce([chest * (1 - arm) + off * arm, hem(c, 0.4), sleeve(c, 1.92)])

    f = _bodice(body, cut, gap=0.18)
    parts = [f.rim(0.2, 0.08).part('dress', 'main', 0.2), gown_skirt(body)]
    for loop in f.loops():
        if c_mean(f, loop) > 4.0:
            q = np.array(loop)
            v, w = smooth_loop(f.v[q] + f.normals()[q] * 0.30, f.w[q], 30)
            for k, (dy, r) in enumerate(((0.10, 0.50), (-0.55, 0.56), (-1.20, 0.46))):  # three soft pleats
                parts.append(hoop(v + [0, dy, 0], w, r, 'lapel', 'neckband', 10, True))
    for dy, r, g in ((1.25, 0.34, 0.30), (0.55, 0.34, 0.30), (-0.2, 0.36, 0.30)):
        P, w = neck_path(body, 0.18 + max(0, 0.4 - dy) * 0.6, drop_back=0.0, gap=g, rx=0.52 + max(0, 0.8 - dy) * 0.12)
        parts.append(beads(P + [0, max(dy, 0), 0], w, r, 'pearl', 1.0, 'pearls'))
    parts += earrings(body, 'pearl') + rings_on(body, [('r', 'ring', 'amethyst'), ('l', 'index', None)])
    # The stole: off the shoulders, across the back and down over the arms.
    J = body.seat.P
    sR, eR = J['upperarm_r'], J['lowerarm_r']
    sL, eL = J['upperarm_l'], J['lowerarm_l']
    back = J['spine_03'] * 0.35 + J['neck_01'] * 0.65
    out = lambda e, s, k: e + (e - s) * 0 + np.array([k * 2.4, 0.3, 0.8])
    path = spline([eR + [1.2, -2.6, -2.0], eR * 0.75 + sR * 0.25 + [2.7, 0.2, -0.2], sR * 0.72 + eR * 0.28 + [2.8, 0.7, 1.6], sR + [0.2, -0.2, 4.6], back + [0, -2.4, 6.4], sL + [-0.2, -0.2, 4.6], sL * 0.72 + eL * 0.28 + [-2.8, 0.7, 1.6], eL * 0.75 + sL * 0.25 + [-2.7, 0.2, -0.2], eL + [-1.2, -2.6, -2.0]], 60)
    path, w = settle_path(body, path, 1.7)
    rad = 2.0 * np.interp(np.linspace(0, 1, 60), [0, 0.06, 0.5, 0.94, 1], [0.35, 1, 1.05, 1, 0.35])
    parts += fur(path, rad, w)
    parts += shoes(body, 'glove')
    keep = lambda n, q: (n[1] > 4.2 and abs(n[0]) < 2.3) or abs(n[0]) > 3.9
    return parts, keep


def settle_path(body, path, gap):
    P = np.array(path)
    for i, p in enumerate(P):
        hit, n, _, _ = body.surface.find_nearest(tuple(p))
        hit, n = np.array(hit), np.array(n)
        if (p - hit) @ n < gap:
            P[i] = hit + n * gap
    for _ in range(3):
        P[1:-1] = P[1:-1] * 0.5 + (P[2:] + P[:-2]) * 0.25
    ids, ws = body.nearest(P)
    return P, body.skin_weights(ids, ws)


def ida(body, rng):
    """A crisp shirt with rolled sleeves under a fitted leather waistcoat with brass buckles."""
    parts = []
    sh = tailor(body, lambda c: np.minimum.reduce([neck(c, 5.62, 0.9, 0.45), vee(c, 4.62, 5.6, 0.34, 0.0, 0.8), hem(c, 1.0), sleeve(c, 1.10)]), 0.42, 5)
    sh = settle(sh, body, 0.085, 1.10)
    full = sh.tree()
    hole = lambda c: np.interp(c.n[:, 1], [3.50, 3.85, 4.20, 4.70, 5.20, 5.60], [1.95, 1.44, 1.24, 1.15, 1.24, 1.30]) - np.abs(c.n[:, 0])  # inside the armholes of the waistcoat
    show = lambda c: np.maximum.reduce([np.minimum(0.24 - hole(c), c.n[:, 1] - 3.30 + 9 * (c.armw() > 0.5)), np.minimum.reduce([0.98 - np.abs(c.n[:, 0]), c.n[:, 1] - 3.40, c.n[:, 2] - 0.2]), np.minimum(c.n[:, 1] - 5.12, 0.95 - np.abs(c.n[:, 0]))])
    whole = sh.subdivide(1)
    line = opening(whole, 4.64)
    sf = tuck(whole.clip(show), show, 0.22, 0.18)
    parts.append(sf.part('shirt', 'second'))
    w, st, sw = shirt_collar(1.5, 1.8, 0.9)
    parts.append(band(whole, line, w, st, sweep=sw, mat='second', name='collar', lift=0.35))
    for loop in sf.loops():  # rolled cuffs
        q = np.array(loop)
        if (sf.armw()[q] > 0.5).all() and sf.arm()[0][q].mean() > 0.8:
            for k, (r, o) in enumerate(((0.42, 0.18), (0.46, 0.30), (0.40, 0.16))):
                v, ww = smooth_loop(sf.v[q] + sf.normals()[q] * o, sf.w[q], 8)
                ax = v[:-1].mean(0) - body.seat.P['lowerarm_' + ('r' if v[:, 0].mean() > 0 else 'l')]
                d = body.seat.arms['r' if v[:, 0].mean() > 0 else 'l']['axis']
                parts.append(hoop(v - d * (k - 0.6) * 0.62, ww, r, 'second', 'roll', 9, True))
    vest = tailor(body, lambda c: np.minimum.reduce([neck(c, 5.45, 0.55, 0.62), vee(c, 3.55, 5.45, 0.86, 0.02, 0.72), hem(c, 0.3), hole(c)]), 0.62, 6)
    smooth_front(vest, 0.7)
    vest.outside(sf.tree(), 0.2, panel(vest) | (hole(vest) < 0.35))
    vf = vest.subdivide(1)
    parts.append(vf.rim(0.3, 0.13).part('vest', 'main'))
    ln = opening(vf, 3.57)
    parts.append(hoop(ln[0] + ln[1] * 0.12, ln[3], 0.17, 'trim', 'piping'))
    for y in (3.42, 2.95, 2.48):
        parts.append(button(vf, -0.12, y, 0.40, 'brass'))
    p, n, ww = on(vf, 0.95, 4.05)
    for dx, m, L in ((-0.55, 'brass', 3.2), (0.10, 'pencil', 3.7), (0.7, 'enamel', 3.0)):
        v, f, uv = lathe([(0.001, L * 0.5), (0.16, L * 0.5 - 0.35), (0.24, L * 0.5 - 0.5), (0.24, -L * 0.5), (0.001, -L * 0.5)], 10)
        parts.append(Part('pen', place(np.stack([v[:, 0] + dx, v[:, 1] + 0.7, v[:, 2] + 0.28], 1), p, n), [q[::-1] for q in f], m, uv, w=np.repeat(ww[None], len(v), 0)))
    P_ = np.stack([np.stack([np.linspace(-1.25, 1.25, 9), np.full(9, yy), np.full(9, zz)], 1) for yy, zz in [(-1.7, 0.04), (-1.65, 0.55), (0.15, 0.62), (0.22, 0.35), (0.18, 0.05)]])
    v, f, uv = grid(P_)
    parts.append(Part('pocket', place(v, p, n), f, 'main', uv, w=np.repeat(ww[None], len(v), 0)))
    parts += goggles(body)
    parts += trousers(body, 'trousers') + earrings(body, 'hoop', 'gold', 2.6) + rings_on(body, [('l', 'middle', None)], 'brass') + watch(body, 'r', 'brass')
    P, w = neck_path(body, 0.75, gap=0.20, rx=0.60)
    parts.append(beads(P, w, 0.13, 'gold', 1.0, 'necklace'))
    keep = lambda n, q: (n[1] > 5.2 and abs(n[0]) < 1.0) or (n[1] > 4.3 and abs(n[0]) < 0.6 and n[2] > 0.4) or abs(n[0]) > 2.95
    return parts, keep


def goggles(body):
    """Brass goggles pushed up into the hair."""
    import hair as HR
    hd = HR.Head(body, np.random.default_rng(2))
    R, out = hd.r, []
    fwd = np.array([0, 0.60, -0.80])
    for s in (1, -1):
        c = hd.c + R * np.array([s * 0.47, 1.06, -1.22])
        d = fwd + np.array([s * 0.22, 0, 0])
        d /= np.linalg.norm(d)
        B_ = basis(d)
        for prof, m in (([(0.40, -0.10), (0.42, 0.02), (0.43, 0.20), (0.40, 0.25), (0.34, 0.25), (0.32, 0.18)], 'brass'), ([(0.44, 0.05), (0.47, 0.07), (0.47, 0.13), (0.44, 0.15)], 'brass'), ([(0.40, -0.16), (0.45, -0.10), (0.42, -0.02)], 'main'), ([(0.001, 0.21), (0.20, 0.20), (0.335, 0.165)], 'lens')):
            v, f, uv = lathe(prof, 30)
            v = np.stack([v[:, 0], v[:, 2], v[:, 1]], 1) * R
            out.append(Part('goggles', c + v @ B_.T, [q[::-1] for q in f], m, uv, bone='head'))
        for k in range(8):  # rivets
            a = k * np.pi / 4
            v, f, uv = ellipsoid((np.cos(a) * 0.455 * R, np.sin(a) * 0.455 * R, 0.13 * R), (0.035 * R,) * 3, 6, 4)
            out.append(Part('goggles', c + v @ B_.T, f, 'brass', uv, bone='head'))
    v, f, uv = tube(hd.c + R * np.array([[-0.10, 1.08, -1.34], [0, 1.11, -1.37], [0.10, 1.08, -1.34]]), 0.06 * R, 8)
    out.append(Part('goggles', v, f, 'brass', uv, bone='head'))
    t = np.linspace(0, 1, 40)
    a = (0.62 + t * (2 * np.pi - 1.24))
    strap = np.stack([np.sin(a) * 1.36, 0.92 - 0.40 * (1 - np.cos(a)) / 2, -np.cos(a) * 1.38 + 0.05], 1)
    P = hd.c + strap * R
    o = strap * [1, 0, 1]
    o /= np.linalg.norm(o, axis=1, keepdims=True)
    G = np.stack([P + [0, h * R, 0] + o * k * R for h, k in ((-0.10, 0.0), (-0.10, 0.045), (0.10, 0.045), (0.10, 0.0))], 1)
    v, f, uv = grid(G)
    out.append(Part('goggles', v, f, 'main', uv, bone='head'))
    return out


OUTFITS = dict(vivienne=vivienne, jet=jet, lou=lou, ida=ida, agatha=agatha, percival=percival)

# Colourways: main, second, lapel, accent, trim, trousers. The first is the character's own.
WAYS = {
    'vivienne': [('#0d6b4c', '#0b0b0d', '#0b0b0d', '#d9b45a', '#e8c76a', '#0b0b0d'), ('#9c1230', '#0b0b0d', '#0b0b0d', '#e6c37a', '#e8c76a', '#0b0b0d'), ('#1b1b22', '#8c1130', '#0b0b0d', '#d9d9e6', '#d9dde8', '#0b0b0d'), ('#c9a24a', '#f3ece0', '#0b0b0d', '#ffffff', '#fff2d0', '#0b0b0d')],
    'jet': [('#ece9e2', '#ff4a26', '#17171c', '#ff4a26', '#e8c76a', '#1a1b22'), ('#17171c', '#29e0c0', '#29e0c0', '#29e0c0', '#e8c76a', '#17171c'), ('#5b2bd6', '#f2f2f2', '#17171c', '#ffcf3a', '#e8c76a', '#17171c'), ('#d9a514', '#17171c', '#17171c', '#17171c', '#e8c76a', '#17171c')],
    'lou': [('#1d2745', '#7c1626', '#1d2745', '#d9b45a', '#e8c76a', '#1d2745'), ('#2b2b2e', '#c9a24a', '#2b2b2e', '#c9a24a', '#e8c76a', '#2b2b2e'), ('#6b1420', '#0f0f12', '#0f0f12', '#e8d9b0', '#e8c76a', '#6b1420'), ('#e6ded0', '#1f4d3a', '#e6ded0', '#1f4d3a', '#e8c76a', '#e6ded0')],
    'ida': [('#5a2f1a', '#f0e8da', '#5a2f1a', '#c98a3a', '#c98a3a', '#3a3226'), ('#1f3a3a', '#f0e8da', '#1f3a3a', '#c98a3a', '#c98a3a', '#22262a'), ('#16161a', '#b6323c', '#16161a', '#c98a3a', '#c98a3a', '#16161a'), ('#40506e', '#fff3dc', '#40506e', '#c98a3a', '#c98a3a', '#2a2f3c')],
    'agatha': [('#4b1a4f', '#f4eee6', '#7d3f86', '#e6d6f0', '#e8c76a', '#4b1a4f'), ('#12203f', '#f4eee6', '#33508c', '#d5e0f5', '#e8c76a', '#12203f'), ('#7a0f28', '#1a1416', '#b03a52', '#f0d5da', '#e8c76a', '#7a0f28'), ('#0f0f12', '#e9d9b8', '#3a3a40', '#ffffff', '#e8c76a', '#0f0f12')],
    'percival': [('#6b1026', '#f3ece0', '#100c0e', '#c9a24a', '#e8c76a', '#15151a'), ('#143a34', '#f3ece0', '#0c100e', '#c9a24a', '#e8c76a', '#15151a'), ('#1c1c3c', '#f3ece0', '#0c0c14', '#b8c4e6', '#d9dde8', '#15151a'), ('#7a5a1c', '#17171c', '#17171c', '#6b1026', '#e8c76a', '#17171c')],
}


def build(name, body, rng):
    body.springs = getattr(body, 'springs', {})
    return OUTFITS[name](body, rng)


def materials(name, way=0):
    import blend as B
    main, second, lapel, accent, trim, trousers_ = WAYS[name][way]
    m = {
        'main': B.principled('main', main, 0.75, **{'Sheen Weight': 0.25}),
        'second': B.principled('second', second, 0.55), 'lapel': B.principled('lapel', lapel, 0.35), 'accent': B.principled('accent', accent, 0.4),
        'trim': B.principled('trim', trim, 0.25, 1.0), 'trousers': B.principled('trousers', trousers_, 0.8), 'shoe': B.principled('shoe', '#0d0a0a', 0.2), 'sole': B.principled('sole', '#1a1512', 0.8),
        'button': B.principled('button', '#17120f', 0.25), 'gold': B.principled('gold', '#f0bf4a', 0.18, 1.0), 'brass': B.principled('brass', '#c9923c', 0.28, 1.0), 'enamel': B.principled('enamel', '#0c0d12', 0.1),
        'gem': B.principled('gem', '#eaf4ff', 0.05, 0.6), 'ruby': B.principled('ruby', '#b00d2a', 0.05, 0.3), 'emerald': B.principled('emerald', '#0d8a58', 0.05, 0.3), 'amethyst': B.principled('amethyst', '#7a3fb8', 0.05, 0.3),
        'pearl': B.principled('pearl', '#f6efe4', 0.18, **{'Coat Weight': 1.0}), 'glove': B.principled('glove', second if name == 'vivienne' else '#121014', 0.28), 'pencil': B.principled('pencil', '#e0a020', 0.4), 'lens': B.principled('lens', '#3a6a5a', 0.05, 0.4),
    }
    f = B.principled('fur', '#f6f1ea', 0.8, **{'Sheen Weight': 0.6})
    from rigged import ao_multiply
    m['fur'] = ao_multiply(f)
    if name == 'vivienne':
        m['main'] = B.principled('main', main, 0.28, 0.75)
    if name in ('percival', 'agatha'):
        m['main'] = B.principled('main', main, 0.85, **{'Sheen Weight': 1.0, 'Sheen Roughness': 0.35})
    if name == 'ida':
        m['main'] = B.principled('main', main, 0.42)
    return m
