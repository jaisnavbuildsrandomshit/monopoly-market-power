"""What tailors add to a garment: collars, rolled cuffs, straps, piping, buttons, pockets. All in the seated pose."""
import numpy as np

import cloth as K
from parts import Part, grid, lathe, tube
from sew import Garment, normals, smooth_closed, smooth_open

soft = K.soft


def unit(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)


def sheet(name, mat, P, w, names, close=False, uv=None, calm=0, scale=1.0, flip=None):
    """A garment from an (m, n, 3) grid of points: m along, n across (closed across when it has two sides)."""
    m, n = P.shape[:2]
    v, f, _ = grid(P, close_u=close)
    if flip is None:
        N = normals(v, f)
        mid = P.mean(1)
        flip = (np.einsum('ij,ij->i', N, v - np.repeat(mid, n, 0)).sum() < 0) if close else False
    if flip:
        f = [x[::-1] for x in f]
    g = Garment(name, mat, v, f, np.repeat(w, n, 0) if len(w) == m else w, names, calm=calm, scale=scale)
    g.form = v.copy() if not calm else None
    # Flat: as long as it is, as wide as it is.
    along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2).mean(1))]
    Q = np.concatenate([P, P[:, :1]], 1) if close else P
    across = np.concatenate([np.zeros((m, 1)), np.cumsum(np.linalg.norm(np.diff(Q, axis=1), axis=2), 1)], 1)
    nn = Q.shape[1]
    U = np.stack([np.repeat(along[:, None], nn, 1), -across], -1).reshape(-1, 2)
    fuv = []
    for i in range(m - 1):
        for j in range(nn - 1):
            c = (i * nn + j, i * nn + j + 1, (i + 1) * nn + j + 1, (i + 1) * nn + j)
            fuv.append(c[::-1] if flip else c)
    g.uv, g.fuv = U, fuv
    g.simple = [fewer_rows(m, n if close else n - 1, step, flip, f) for step in (2, 4)]
    return g


def fewer_rows(m, cols, step, flip, f, keep=3):
    """A simpler version of a grid (see Garment.simple): every so-many-th row, but all of the first and last few, where it is
    rounded off."""
    rows = sorted({*range(0, m, step), *range(min(keep, m)), *range(max(0, m - keep), m)})
    out = []
    for a, b in zip(rows, rows[1:]):
        for j in range(cols):
            x, y = a * cols + j, (b - 1) * cols + j  # the first and the last small face of the span
            at = [(y, 0), (y, 1), (x, 2), (x, 3)] if flip else [(x, 0), (x, 1), (y, 2), (y, 3)]
            out.append((tuple(f[c][k] for c, k in at), at))
    return out


def resample(P, n, closed=False):
    Q = np.concatenate([P, P[:1]]) if closed else P
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q[:, :3], axis=0), axis=1))]
    s = np.linspace(0, L[-1], n, endpoint=not closed)
    return np.stack([np.interp(s, L, Q[:, k]) for k in range(Q.shape[1])], 1)


def lay(P, trees, gap):
    """Keeps points at least `gap` in front of every surface (each surface's normals point out of the body)."""
    P = P.copy()
    flat = P.reshape(-1, 3)
    g = np.broadcast_to(gap, P.shape[:-1]).ravel()
    for i, p in enumerate(flat):
        for t in trees:
            hit, n, _, d = t.find_nearest(tuple(p))
            if hit is None or d > 6:
                continue
            hit, n = np.array(hit), np.array(n)
            h = (p - hit) @ n
            if h < g[i]:
                p = p + n * (g[i] - h)
        flat[i] = p
    return flat.reshape(P.shape)


def collar(line, w, names, axis, stand, fall, trees, mat='second', name='collar', lean=0.25, roll=0.30, thick=0.22, points=None, gap=0.18, across=9, spring=0.35, open_=0.0):
    """A turned-down collar on a neckline. `line`: points from one front end round the back to the other. `stand`, `fall`: heights by
    place (0 … 1 along it). `axis`: the way the neck goes up. `points(u)`: how far the free edge runs forward along the line."""
    n = len(line)
    u = np.linspace(0, 1, n)
    T = unit(np.gradient(line, axis=0))
    mid = line.mean(0)
    up = unit(np.asarray(axis, float))
    O = line - mid
    O = unit(O - np.outer(O @ up, up))
    O = unit(smooth_open(O, 6))
    hs, hf = np.array([stand(x) for x in u]), np.array([fall(x) for x in u])
    pt = np.array([points(x) if points else 0.0 for x in u])
    top = line + up * hs[:, None] + O * (lean * hs)[:, None]
    # Middle line of the cloth: up the stand, over the roll, down the fall.
    rows = [line, line * 0.5 + top * 0.5 + O * 0.02, top]
    for a in (0.35, 0.7, 1.0):
        rows.append(top + up * (roll * np.sin(a * np.pi / 2 * 1.1))[None] * 0.8 * (hf > 0.05)[:, None] + O * (roll * (1 - np.cos(a * np.pi)) * 0.9 * (hf > 0.05))[:, None])
    start = rows[-1]
    for a in np.linspace(0, 1, across)[1:]:
        drop = -up * (hf * a * 0.93)[:, None] + O * (hf * a * spring)[:, None] + T * (pt * a ** 1.3)[:, None]
        rows.append(start + drop)
    M = np.stack(rows, 1)
    k = 6
    M[:, k:] = lay(M[:, k:], trees, gap)
    for _ in range(3):
        M[:, 1:-1] = M[:, 1:-1] * 0.6 + (M[:, 2:] + M[:, :-2]) * 0.2
        M[1:-1, k:] = M[1:-1, k:] * 0.6 + (M[2:, k:] + M[:-2, k:]) * 0.2
        M[:, k:] = lay(M[:, k:], trees, gap)
    return _two_sided(name, mat, M, w, names, thick)


def _two_sided(name, mat, M, w, names, thick, edge=0.6):
    """Gives a sheet of middle points two faces and rounded edges all round."""
    m, n = M.shape[:2]
    v, f, _ = grid(M)
    N = normals(v, f).reshape(m, n, 3)
    A, B_ = unit(np.gradient(M, axis=1)), None
    h = thick / 2
    rim_a, rim_b = M[:, -1] + A[:, -1] * h * edge, M[:, 0] - A[:, 0] * h * edge
    top, bot = M + N * h, M - N * h
    ring = np.concatenate([top, rim_a[:, None], bot[:, ::-1], rim_b[:, None]], 1)
    # The two short ends close to a line, a little beyond the last row.
    E = unit(np.gradient(M, axis=0))
    mids = np.concatenate([M, rim_a[:, None], M[:, ::-1], rim_b[:, None]], 1)
    first = mids[0] * 0.75 + ring[0] * 0.25 - np.concatenate([E[0], E[0, -1:], E[0, ::-1], E[0, :1]]) * h * edge
    last = mids[-1] * 0.75 + ring[-1] * 0.25 + np.concatenate([E[-1], E[-1, -1:], E[-1, ::-1], E[-1, :1]]) * h * edge
    P = np.concatenate([first[None], ring, last[None]])
    ww = np.concatenate([w[:1], w, w[-1:]])
    g = sheet(name, mat, P, ww, names, close=True)
    k = P.shape[1]
    g.marks.append(('edge', [i * k + n - 1 for i in range(1, m + 1)], False))
    g.marks.append(('edge', [k * 1 + j for j in range(n)], False))
    g.marks.append(('edge', [k * m + j for j in range(n)], False))
    return g


def rolled_cuff(loop, w, names, axis, up=2.7, down=0.35, layers=(0.25, 0.62), wave=0.10, mat='second', name='cuff', seed=3, m=72):
    """A sleeve turned up on itself: `loop` is where the sleeve ends, `axis` the way the arm goes. Thick, a little uneven, two folds showing."""
    P = resample(np.concatenate([loop, w], 1), m, True)
    W, P = P[:, 3:], P[:, :3]
    P = smooth_closed(P, 10)
    d = unit(np.asarray(axis, float))
    c = P.mean(0)
    # The end of the sleeve is brought square to the arm.
    P = P - np.outer((P - c) @ d, d) * 0.7
    O = unit(P - c - np.outer((P - c) @ d, d))
    a = np.linspace(0, 2 * np.pi, m, endpoint=False)
    r = np.random.default_rng(seed)
    ph = r.uniform(0, 6.28, 8)
    noise = lambda k, p: np.sin(a * k + p)
    lo = 0.10 * noise(2, ph[0]) + 0.06 * noise(5, ph[1])
    hi = 0.22 * noise(1, ph[2]) + 0.10 * noise(3, ph[3])
    # (how far down the arm, how far out), from inside the sleeve round the fold and up the outside.
    prof = [(-1.2, -0.10), (-0.4, -0.08), (down * 0.7, 0.02), (down * 1.1, 0.22), (down * 0.75, 0.44), (0.0, layers[0] + 0.30), (-0.25, layers[0] + 0.26), (-0.18, layers[1] + 0.05), (-0.42, layers[1] + 0.26), (-0.9, layers[1] + 0.30)]
    prof += [(-0.9 - (up - 1.15) * t, layers[1] + 0.30 + 0.10 * np.sin(np.pi * t)) for t in (0.25, 0.5, 0.75, 1.0)]
    prof += [(-up - 0.05, layers[1] + 0.20), (-up - 0.08, layers[1] + 0.02), (-up + 0.15, layers[1] - 0.16), (-up + 0.9, layers[1] - 0.24)]
    rows = []
    for i, (x, y) in enumerate(prof):
        t = i / (len(prof) - 1)
        crease = wave * (noise(9, ph[4] + x * 1.1) * 0.6 + noise(14, ph[5] - x * 1.7) * 0.4) * soft(0.2, 0.5, t) * soft(1.0, 0.75, t)
        along = x + lo * soft(0.7, 0.3, t) + hi * soft(0.4, 0.8, t)
        rows.append(P + np.outer(along, d) + O * (y + crease)[:, None])
    Q = np.stack(rows, 0)  # across the cuff × round the arm
    v, f, _ = grid(Q, close_u=True)
    N = normals(v, f)
    if np.einsum('ij,ij->i', N.reshape(Q.shape)[9], O).sum() < 0:
        f = [x[::-1] for x in f]
    g = Garment(name, mat, v, f, np.tile(W, (len(prof), 1)), names, calm=2)
    k = len(prof)
    rad = np.linalg.norm(P - c, axis=1).mean()
    h = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=2).mean(1))]
    U = np.stack([np.tile(np.linspace(0, 2 * np.pi * (rad + 0.6), m + 1), k), -np.repeat(h, m + 1)], 1)
    fuv = [(i * (m + 1) + j, i * (m + 1) + j + 1, (i + 1) * (m + 1) + j + 1, (i + 1) * (m + 1) + j) for i in range(k - 1) for j in range(m)]
    if f[0][0] != 0 or f[0][1] != 1:
        fuv = [x[::-1] for x in fuv]
    g.uv, g.fuv = U, fuv
    for step in (2, 4):  # simpler: fewer columns round the arm, but every fold across it stays
        spans = [[(i * m + j, 0), (i * m + j + step - 1, 1), (i * m + j + step - 1, 2), (i * m + j, 3)] for i in range(k - 1) for j in range(0, m, step)]
        g.simple.append([(tuple(f[c][z] for c, z in at), at) for at in spans])
    g.marks.append(('edge', [14 * m + j for j in range(m)], True))
    g.marks.append(('edge', [3 * m + j for j in range(m)], True))
    return g


def strap(P, N, w, names, half, thick=0.16, mat='lapel', name='strap', closed=False, lift=0.05, dome=0.04, cross=5, over=None):
    """A flat band along a line, lying on a surface with normals N. `over`: surfaces that may not come through it: it spans their folds."""
    if closed:
        P, N, w = (np.concatenate([x, x[:1]]) for x in (P, N, w))
    T = unit(np.gradient(P, axis=0))
    if closed:
        T[0] = T[-1] = unit((T[0] + T[-1])[None])[0]
    S = unit(np.cross(N, T))
    t = np.linspace(-1, 1, cross)
    top = P[:, None] + S[:, None] * (t * half)[None, :, None] + N[:, None] * (lift + thick + dome * (1 - t ** 2))[None, :, None]
    if over:
        for _ in range(5):
            top = lay(top, over, lift + thick * 0.8)
            high = np.einsum('ijk,ik->ij', top - P[:, None], N).max(1)
            i = np.arange(len(P))
            high = np.maximum.reduce([high[(i + k) % (len(P) - 1)] if closed else high[np.clip(i + k, 0, len(P) - 1)] for k in (-2, -1, 0, 1, 2)])
            for _ in range(3):
                high = np.r_[high[:1], high[1:-1] * 0.5 + (high[2:] + high[:-2]) * 0.25, high[-1:]]
            P = P + N * np.maximum(high - lift - thick - dome, 0)[:, None] * 0.6
            P = np.concatenate([P[:1], P[1:-1] * 0.5 + (P[2:] + P[:-2]) * 0.25, P[-1:]])
            top = P[:, None] + S[:, None] * (t * half)[None, :, None] + N[:, None] * (lift + thick + dome * (1 - t ** 2))[None, :, None]
        if closed:
            P[-1] = P[0]
            top[-1] = top[0]
    side_a, side_b = P + S * (half + thick * 0.35) + N * (lift + thick * 0.5), P - S * (half + thick * 0.35) + N * (lift + thick * 0.5)
    under = P[:, None] + S[:, None] * (np.array([0.9, -0.9]) * half)[None, :, None] + N[:, None] * (lift - 0.12)
    G = np.concatenate([top, side_a[:, None], under, side_b[:, None]], 1)
    g = sheet(name, mat, G, w, names, close=True)
    k = G.shape[1]
    for j in (0, cross - 1):
        g.marks.append(('edge', [i * k + j for i in range(len(P))], False))
    return g


def cord(P, w, r, mat='trim', name='piping', sides=8, closed=False, names=None, step=0.5):
    """A round cord: piping, braid. It has a point about every `step` units, and simpler versions of itself (`lod`)."""
    along = np.linalg.norm(np.diff(np.concatenate([P, P[:1]]) if closed else P, axis=0), axis=1).sum()

    def make(step, sides):
        n = max(8 if closed else 4, int(np.ceil(along / step)) + 1)
        Q = resample(np.concatenate([P, w], 1), n, closed)
        if closed:
            Q = np.concatenate([Q, Q[:1]])
        v, f, uv = tube(Q[:, :3], r, sides, cap=not closed)
        ww = np.repeat(Q[:, 3:], sides, 0)
        if not closed:
            ww = np.concatenate([ww, Q[:1, 3:], Q[-1:, 3:]])
        p = Part(name, v, f, mat, uv * [1, along], w=ww)
        p.bones = names
        return p

    p = make(min(step, max(0.12, r * 3.6)), min(sides, 6))
    p.lod = {'.lite': make(max(0.7, step * 2.2), 4), '.mini': make(2.5, 3)}
    return p


def turned(profile, p, n, w, mat, name, sides=20, names=None, up=(0, 1, 0)):
    """Something round standing on a surface: a button, a stud. Profile: (radius, height)."""
    v, f, uv = lathe(profile, sides)
    v = np.stack([v[:, 0], v[:, 2], v[:, 1]], 1)
    x = unit(np.cross(up, n)[None])[0]
    R = np.stack([x, np.cross(n, x), n], 1)
    q = Part(name, p + v @ R.T, [z[::-1] for z in f], mat, uv, w=np.repeat(w[None], len(v), 0))
    q.bones = names
    return q


def ring_of(c, field, at, names=None, n=72, side=None):
    """A closed line round a sleeve where field(cloth) = at: points, normals, weights."""
    import scipy.spatial as sp
    F = np.asarray(field, float)
    E, *_ = c.edges()
    a, b = F[E[:, 0]] - at, F[E[:, 1]] - at
    ok = a * b < 0
    if side is not None:
        ok &= (np.sign(c.v[E[:, 0], 0]) == side)
    E, a, b = E[ok], a[ok], b[ok]
    t = (a / (a - b))[:, None]
    N = c.normals()
    P = c.v[E[:, 0]] * (1 - t) + c.v[E[:, 1]] * t
    Q = np.concatenate([P, N[E[:, 0]] * (1 - t) + N[E[:, 1]] * t, c.w[E[:, 0]] * (1 - t) + c.w[E[:, 1]] * t], 1)
    mid = P.mean(0)
    _, _, Vt = np.linalg.svd(P - mid, full_matrices=False)
    ang = np.arctan2((P - mid) @ Vt[1], (P - mid) @ Vt[0])
    Q = Q[np.argsort(ang)]
    Q = resample(Q, n, True)
    return smooth_closed(Q[:, :3], 3), unit(smooth_closed(Q[:, 3:6], 6)), Q[:, 6:]


def follow(c, pts, n=60, smooth=8, front=True):
    """A line drawn on a garment through neutral (x, y) points: positions, normals, weights."""
    from parts import spline
    path = spline(np.concatenate([np.asarray(pts, float), np.zeros((len(pts), 1))], 1), n)[:, :2]
    ok = np.nonzero(((c.n[:, 2] > 0.2) if front else (c.n[:, 2] < 0.3)) & (c.armw() < 0.4))[0]
    N = c.normals()
    q = c.n[ok][:, :2]
    P, NN, W = [], [], []
    for p in path:
        d = np.linalg.norm(q - p, axis=1)
        k = np.argsort(d)[:5]
        ww = 1 / np.maximum(d[k], 1e-3) ** 1.5
        ww /= ww.sum()
        i = ok[k]
        P.append(ww @ c.v[i]); NN.append(ww @ N[i]); W.append(ww @ c.w[i])
    return smooth_open(np.array(P), smooth), unit(smooth_open(np.array(NN), smooth)), np.array(W)


def true_edges(c, times=14, reach=6):
    """Cut edges run in one clean line; the cloth beside them follows."""
    fixed = np.zeros(len(c.v))
    v = c.v.copy()
    for L in c.loops():
        v[L] = smooth_closed(v[L], times)
        fixed[L] = 1
    d = v - c.v
    M = c.lap(pin_edges=False)
    move, m = d.copy(), fixed[:, None]
    for _ in range(reach):
        move = np.where(m > 0, d, M @ move)
    c.v = c.v + move
    return c


def press(c, tree, amount, gap):
    """Lays cloth down on another surface where `amount` is 1: this far above it, no more and no less."""
    gap = np.broadcast_to(gap, (len(c.v),))
    for i in np.nonzero(amount > 0.01)[0]:
        hit, n, _, _ = tree.find_nearest(tuple(c.v[i]))
        hit, n = np.array(hit), np.array(n)
        h = (c.v[i] - hit) @ n
        want = gap[i] if h < gap[i] else h + (gap[i] - h) * amount[i]
        c.v[i] = c.v[i] + n * (want - h)
    return c


def button(P, N, w, r=0.42, mat='gold', names=None):
    """A domed metal button on its shank."""
    prof = [(0.001, 0.36), (0.30, 0.345), (0.55, 0.30), (0.70, 0.235), (0.78, 0.25), (0.90, 0.25), (0.99, 0.19), (0.99, 0.12), (0.88, 0.06), (0.55, 0.03), (0.40, -0.10), (0.001, -0.12)]
    return turned([(a * r, b * r * 1.3) for a, b in prof], P + N * 0.10, N, w, mat, 'button', 22, names)
