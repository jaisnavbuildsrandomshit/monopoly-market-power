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


def quarter(g):
    """Turns a sheet's flat pattern by a right angle: the cloth's threads then run along it, not across."""
    g.uv = np.stack([g.uv[:, 1], -g.uv[:, 0]], 1)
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


def collar(line, w, names, axis, stand, fall, trees, mat='second', name='collar', lean=0.25, roll=0.30, thick=0.22, points=None, gap=0.18, across=9, spring=0.35, spread=None):
    """A turned-down collar on a neckline. `line`: points from one front end round the back to the other. `stand`, `fall`: heights by
    place (0 … 1 along it). `axis`: the way the neck goes up. `points(u)`: how far the free edge runs forward along the line,
    `spread(u)`: how far it opens to the side."""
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
    side = np.sign(line[:, :1] - mid[0]) * np.array([1.0, 0, 0]) * np.array([spread(x) if spread else 0.0 for x in u])[:, None]
    top = line + up * hs[:, None] + O * (lean * hs)[:, None]
    # Middle line of the cloth: up the stand, over the roll, down the fall.
    rows = [line, line * 0.5 + top * 0.5 + O * 0.02, top]
    for a in (0.35, 0.7, 1.0):
        rows.append(top + up * (roll * np.sin(a * np.pi / 2 * 1.1))[None] * 0.8 * (hf > 0.05)[:, None] + O * (roll * (1 - np.cos(a * np.pi)) * 0.9 * (hf > 0.05))[:, None])
    start = rows[-1]
    for a in np.linspace(0, 1, across)[1:]:
        drop = -up * (hf * a * 0.93)[:, None] + O * (hf * a * spring)[:, None] + T * (pt * a ** 1.3)[:, None] + side * a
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
        p.bones, p.girth = names, 2 * np.pi * float(np.max(r))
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


def trace(at, ok, pts, k=4):
    """Where a drawn line lies among points: `at` are the points' own two coordinates, `ok` which of them count. Returns the
    neighbours of every step and their shares, for needle.braid."""
    from scipy.spatial import cKDTree
    ids = np.flatnonzero(ok)
    d, i = cKDTree(at[ids]).query(pts, k=k)
    w = 1 / np.maximum(d, 1e-4) ** 1.6
    return ids[i], w / w.sum(1, keepdims=True)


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


def run(c, on, n=None):
    """The longest stretch of a cloth's edge whose points satisfy on(neutral points): positions, normals, neutral points, weights."""
    N = c.normals()
    best = []
    for L in c.loops():
        L = np.array(L)
        ok = np.asarray(on(c.n[L]), bool)
        if ok.all():
            here = [L]
        else:
            L, ok = np.roll(L, -int(np.argmin(ok))), np.roll(ok, -int(np.argmin(ok)))
            cut = np.flatnonzero(np.diff(np.r_[0, ok.astype(int), 0]))
            here = [L[a:b] for a, b in zip(cut[::2], cut[1::2])]
        best = max([best, *here], key=len)
    A = np.concatenate([c.v[best], N[best], c.n[best], c.w[best]], 1)
    if n:
        A = resample(A, n)
    return A[:, :3], unit(A[:, 3:6]), A[:, 6:9], A[:, 9:]


def revers(P, N, w, names, axis, stand, width, tree, mat, name='lapel', thick=0.25, roll=0.35, gap=0.15, across=10, point=None):
    """Cloth turned back over an edge: it comes up from inside, rolls over and lies on the garment (`tree`). `stand(u)`: how far it
    first goes up (at the neck), `width(u)`: how far it reaches across the garment, `point(u)`: how far its free edge runs on
    along the edge. Works for lapels, for a fur collar and for a facing that runs all the way round."""
    m = len(P)
    u = np.linspace(0, 1, m)
    T = unit(smooth_open(np.gradient(P, axis=0), 4))
    N = unit(smooth_open(N, 6))
    out = unit(np.cross(T, N))
    k = m // 2
    near = [np.linalg.norm(np.array(tree.find_nearest(tuple(P[k] + out[k] * s))[0]) - P[k] - out[k] * s) for s in (1.2, -1.2)]
    if near[1] < near[0]:
        out = -out  # over the cloth, not into the opening
    up = unit(np.asarray(axis, float))
    hs, ws = np.array([stand(x) for x in u]), np.array([width(x) for x in u])
    pt = np.array([point(x) if point else 0.0 for x in u])
    high = soft(0.0, 0.8, hs)[:, None]
    rise = unit(up * high + N * (1 - high) * 0.5 - out * 0.1 * high)
    rows = [P - N * 0.30 + out * 0.10, P - N * 0.06 - out * 0.10, P + rise * (hs * 0.5)[:, None] - out * 0.10]
    top = P + rise * hs[:, None]
    r = roll * soft(0.0, 0.8, ws)
    for a in (0.25, 0.55, 0.85):
        rows.append(top + (N * (1 - high) + rise * high) * (r * np.sin(a * np.pi / 2) * 1.1)[:, None] + out * (r * (1 - np.cos(a * np.pi / 2)) * 1.2)[:, None])
    start = rows[-1]
    for a in np.linspace(0, 1, across)[1:]:
        rows.append(start + out * (ws * a)[:, None] - up * (hs * np.minimum(1, a * 1.6) * 0.9)[:, None] + T * (pt * a ** 1.5)[:, None])
    M = np.stack(rows, 1)
    q = 6
    for _ in range(4):
        M[:, q:] = lay(M[:, q:], [tree], gap + thick / 2)
        M[:, 2:-1] = M[:, 2:-1] * 0.6 + (M[:, 3:] + M[:, 1:-2]) * 0.2
        M[1:-1, 2:] = M[1:-1, 2:] * 0.6 + (M[2:, 2:] + M[:-2, 2:]) * 0.2
    M[:, q:] = lay(M[:, q:], [tree], gap + thick / 2)
    return _two_sided(name, mat, M, w, names, thick)


def lumpy(g, amount, size, seed=1):
    """Fleece: the surface of a garment swells into round tufts, so that its outline is soft and uneven too."""
    from scipy.spatial import cKDTree
    n = normals(g.v, g.f)
    r = np.random.default_rng(seed)
    pick = r.permutation(len(g.v))
    tufts = []
    for i in pick:  # their middles, no two too close
        if all(np.sum((g.v[i] - g.v[j]) ** 2) > (size * 0.8) ** 2 for j in tufts):
            tufts.append(i)
    d, k = cKDTree(g.v[tufts]).query(g.v, k=2)
    f = np.clip(d[:, 0] / np.maximum(d.mean(1), 1e-6), 0, 1)
    g.v = g.v + n * (amount * (np.sqrt(np.clip(1 - f ** 2, 0, 1)) * r.uniform(0.7, 1.3, len(tufts))[k[:, 0]] - 0.45))[:, None]
    g.form = g.v.copy()
    return g


def zipper(P, N, w, names, half=0.20, pull=0.5, step=0.42):
    """A zip along a line: a narrow dark tape with metal teeth on it, a slider and its puller at `pull` (0 … 1)."""
    out = [strap(P, N, w, names, half, 0.05, 'accent', 'tape', False, 0.04, 0.0, 3).part()]
    along = np.linalg.norm(np.diff(P, axis=0), axis=1).sum()

    def teeth(step, big):
        n = max(3, int(along / step))
        Q = resample(np.concatenate([P, N, w], 1), n * 2 + 1)[1::2]
        T = unit(np.gradient(Q[:, :3], axis=0))
        n_ = unit(Q[:, 3:6])
        S = np.cross(n_, T)
        box = np.array([[x, y, z] for z in (0.06, 0.17) for y in (-1, 1) for x in (-1, 1)], float)
        side = np.where(np.arange(len(Q)) % 2, 1, -1)[:, None]
        v = Q[:, None, :3] + S[:, None] * (box[:, 1] * half * 0.55 * big + side * 0.05)[..., None] + T[:, None] * (box[:, 0] * step * 0.32)[None, :, None] + n_[:, None] * box[:, 2][None, :, None]
        f = [(4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]
        fs = [tuple(i * 8 + k for k in x) for i in range(len(Q)) for x in f]
        p = Part('teeth', v.reshape(-1, 3), fs, 'gold', np.zeros((len(Q) * 8, 2)), w=np.repeat(Q[:, 6:], 8, 0), smooth=False)
        p.bones = names
        return p

    p = teeth(step, 1.0)
    p.lod = {'.lite': teeth(step * 2.6, 1.1), '.mini': teeth(step * 9, 1.2)}
    out.append(p)
    i = int(pull * (len(P) - 1))
    t = unit(np.gradient(P, axis=0))[i]
    down = t if t[1] < 0 else -t
    q = P[i] + N[i] * 0.22
    out.append(cord(np.stack([q - t * 0.30, q + t * 0.30]), np.repeat(w[i:i + 1], 2, 0), 0.20, 'gold', 'slider', 6, False, names))
    tab = np.stack([q + N[i] * 0.12 + down * x for x in (0.1, 0.5, 1.0, 1.35)])
    out.append(cord(tab, np.repeat(w[i:i + 1], 4, 0), 0.11, 'gold', 'puller', 5, False, names))
    return out


def patch(c, field, mat, name='patch', lift=0.07, edge=0.05):
    """A piece sewn on: the part of a garment where field(cloth) > 0, lifted off it a little."""
    q = c.clip(field)
    q.tag[:] = 0
    q.push(lift)
    true_edges(q, 4, 2)
    return Garment.of(q, name, mat, edge, 0.10, calm=4)


def pearls(P, w, r, mat, names, closed=True, name='pearls', gap=1.0):
    """A string of beads, and simpler ones for simpler bodies."""
    from parts import ellipsoid
    along = np.linalg.norm(np.diff(np.concatenate([P, P[:1]]) if closed else P, axis=0), axis=1).sum()

    def make(seg, rings, wide):
        n = max(3, int(along / (2 * r * gap * wide)))
        Q = resample(np.concatenate([P, w], 1), n if closed else n + 1, closed)
        b, f, uv = ellipsoid((0, 0, 0), (r * wide,) * 3, seg, rings)
        k = len(b)
        p = Part(name, (Q[:, None, :3] + b[None]).reshape(-1, 3), [tuple(i * k + j for j in x) for i in range(len(Q)) for x in f], mat, np.tile(uv, (len(Q), 1)), w=np.repeat(Q[:, 3:], k, 0))
        p.bones = names
        return p

    p = make(9, 6, 1.0)
    p.lod = {'.lite': make(5, 4, 1.35), '.mini': make(4, 2, 3.0)}
    return p
