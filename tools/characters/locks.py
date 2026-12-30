"""Hair, from big to small: one clear form (an envelope or a sheet drawn through a few guide lines), a solid inner side so that
no gap ever shows, hundreds of tapering locks laid along its flow, and a few loose hairs.

Everything is made in the design's own space (headform.py: decimetres, y up, facing +z) and taken to the seated body at the
end. Texture coordinates run across a lock and from root to tip; the vertex colour holds shade, a number of the lock's own,
and how many strands wide it is (over 64), which the shader turns into fine hair (game/src/three/characters/materials.ts).
Locks are made many at a time: P (n, m, 3) are the middles of n locks at m places from root to tip.
"""
import numpy as np
from scipy.interpolate import CubicSpline

import headform as HF
from parts import Part, spline

soft = HF.soft


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def along(P):
    """Which way each lock runs."""
    return unit(np.gradient(P, axis=1))


class Tress:
    """Collects locks and forms, and hands them over as one piece of a character."""

    def __init__(self):
        self.v, self.f, self.uv, self.col, self.n, self.moves, self.count = [], [], [], [], [], [], 0

    def add(self, v, f, uv, shade, seed, strands, n, moves=None):
        k = len(v)
        self.v.append(v)
        self.f.append(np.asarray(f) + self.count)
        self.uv.append(uv)
        self.col.append(np.stack([np.broadcast_to(shade, (k,)), np.broadcast_to(seed, (k,)), np.clip(np.broadcast_to(strands, (k,)), 2, 63) / 64], 1))
        self.n.append(n)
        self.moves.append((moves or {}, k))
        self.count += k

    def locks(self, P, N, W, rng, arch=0.35, cross=5, tuck=0.25, shade=1.0, strands=8, form=None, moves=None, twist=0.0):
        """Ribbons with a curved cross-section, open underneath: N says which way is up, W is half their breadth. `form`: the normal of
        the big shape they lie on (else N). `twist`: turns of the strands round the lock, from root to tip."""
        P, N = np.asarray(P, float), np.asarray(N, float)
        n, m = P.shape[:2]
        T = along(P)
        N = unit(N - (N * T).sum(-1, keepdims=True) * T)
        S = np.cross(T, N)
        W = np.broadcast_to(np.asarray(W, float), (n, m))
        c = np.linspace(-1, 1, cross)
        X = P[:, :, None] + S[:, :, None] * (c * W[..., None])[..., None] + N[:, :, None] * (W[..., None] * arch * ((1 - c ** 2) - tuck * np.abs(c) ** 3))[..., None]
        l, i, j = np.meshgrid(np.arange(n), np.arange(m - 1), np.arange(cross - 1), indexing='ij')
        a = ((l * m + i) * cross + j).ravel()
        f = np.stack([a, a + 1, a + cross + 1, a + cross], 1)
        t = np.linspace(0, 1, m)
        uv = np.stack(np.broadcast_arrays((c + 1) / 2 + twist * t[:, None], t[:, None]), -1)
        uv = np.broadcast_to(uv, (n, m, cross, 2)).reshape(-1, 2)
        shade = np.repeat(np.broadcast_to(shade, (n, m)).ravel(), cross)
        seed = np.repeat(rng.integers(1, 255, n) / 255, m * cross)
        F = np.repeat((N if form is None else np.broadcast_to(form, N.shape)).reshape(-1, 3), cross, 0)
        self.add(X.reshape(-1, 3), f, uv, shade, seed, np.repeat(np.broadcast_to(strands, (n,)), m * cross), F, moves(np.repeat(np.arange(n), m * cross), X.reshape(-1, 3)) if moves else None)

    def skin(self, P, N, shade, strands, seed=0.3, inside=None, moves=None, close=False, reach=1.0):
        """A continuous surface (rows from root to tip × columns across), with an inner side when `inside` gives its points.
        `reach`: how far toward the tips of the hair it goes (roots and tips may be dyed)."""
        m, n = P.shape[:2]
        G, S = P, np.broadcast_to(shade, (m, n))
        t = np.linspace(0, 1, m)
        NN = N
        if inside is not None:
            back = np.r_[np.arange(m - 1, m // 2, -1), np.arange(m // 2, -1, -2)]
            G, t = np.concatenate([P, inside[back]]), np.r_[t, t[back]]
            S, NN = np.concatenate([S, np.full((len(back), n), 0.22)]), np.concatenate([N, N[back]])
        r = len(G)
        i, j = np.meshgrid(np.arange(r - 1), np.arange(n if close else n - 1), indexing='ij')
        a, b = (i * n + j).ravel(), (i * n + (j + 1) % n).ravel()
        f = np.stack([a, b, b + n, a + n], 1)
        v = G.reshape(-1, 3)
        q = f[(m // 3) * (n if close else n - 1) + n // 2]
        if np.cross(v[q[1]] - v[q[0]], v[q[3]] - v[q[0]]) @ N[m // 3, n // 2] < 0:
            f = f[:, ::-1]
        uv = np.stack(np.broadcast_arrays(np.linspace(0, 1, n)[None], t[:, None] * reach), -1).reshape(-1, 2)
        self.add(v, f, uv, S.ravel(), seed, strands, NN.reshape(-1, 3), moves(v) if moves else None)

    def part(self, body, name, mat='hair', bone='head'):
        v = np.concatenate(self.v)
        assert np.isfinite(v).all(), f'{name}: a lock went astray'
        p = Part(name, body.to_game(v), [tuple(x) for x in np.concatenate(self.f).tolist()], mat, np.concatenate(self.uv), bone=bone, color=np.concatenate(self.col))
        p.lay = unit(body.to_game(np.concatenate(self.n), True))  # the big form's own normals (export.combed)
        names = {k for m, _ in self.moves for k in m}
        p.morphs = {k: body.to_game(np.concatenate([m.get(k, np.zeros((n, 3))) for m, n in self.moves]), True) for k in sorted(names)}
        return p


# ---------------------------------------------------------------------------
# Forms.
# ---------------------------------------------------------------------------

def slope(f, p, h=0.012):
    """Which way is out of a distance field."""
    e = np.eye(3, dtype=np.float32) * h
    return unit(np.stack([f(p + e[k]) - f(p - e[k]) for k in range(3)], -1).astype(float))


def onto(f, p, level=0.0, rounds=8):
    """Points moved straight onto a level of a distance field, and which way is out there."""
    shape = np.shape(p)
    p = np.asarray(p, np.float32).reshape(-1, 3).copy()
    for _ in range(rounds):
        n = slope(f, p)
        p -= (n * np.clip(f(p) - np.ravel(np.broadcast_to(level, shape[:-1])), -0.2, 0.2)[:, None] * 0.9).astype(np.float32)
    return p.astype(float).reshape(shape), slope(f, p).reshape(shape)


def trail(f, start, flow, length, steps, level=0.0):
    """Lines over a surface, each following `flow(points, normals, step)`: points and normals (n, steps + 1, 3)."""
    p, n = onto(f, start, level, 14)
    P, N = [p], [n]
    for k in range(steps):
        d = flow(P[-1], N[-1], k / steps)
        d = unit(d - n * (d * n).sum(-1, keepdims=True))
        p, n = onto(f, P[-1] + d * (np.reshape(length, (-1, 1)) / steps), level, 3)
        P.append(p)
        N.append(n)
    return np.stack(P, 1), np.stack(N, 1)


class Envelope:
    """The outer shape of a head of hair, addressed by direction round the crown (0 front, + toward the character's left) and
    by distance from it: s from 0 (crown) to 1 (level with `y0`), then on down in decimetres."""

    def __init__(self, sdf, y0, z0, tilt=0.0):
        self.f, self.y0, self.z0, self.tilt = sdf, y0, z0, tilt

    def at(self, phi, s, lift=0.0):
        phi, s = np.broadcast_arrays(np.asarray(phi, float), np.asarray(s, float))
        a = np.clip(s, 0, 1) * np.pi / 2
        o = np.stack([np.zeros_like(phi), self.y0 - np.maximum(s - 1, 0), np.full_like(phi, self.z0)], -1)
        d = np.stack([np.sin(a) * np.sin(phi), np.cos(a), np.sin(a) * np.cos(phi)], -1)
        if self.tilt:  # the crown lies further back than the middle of the head
            back = np.clip(1 - s, 0, 1)[..., None] * self.tilt
            d = unit(d + back * np.array([0, 0, -1.0]))
        shape = phi.shape
        o, d = o.reshape(-1, 3).astype(np.float32), d.reshape(-1, 3).astype(np.float32)
        t = np.full(len(o), 2.4, np.float32)
        for _ in range(40):
            t -= np.clip(self.f(o + d * t[:, None]), -0.05, 0.4) * 0.85
        p = o + d * t[:, None]
        n = slope(self.f, p, 0.01)
        p = p.astype(float) + n * np.broadcast_to(lift, shape).reshape(-1, 1)
        return p.reshape(*shape, 3), n.reshape(*shape, 3)

    def s_of(self, y):
        return 1 + (self.y0 - np.asarray(y, float))


class Sheet:
    """A form drawn through guide lines (each from root to tip), addressed by u across (0 … 1) and t along. `out`: a point inside
    the head, so that the sheet knows which side is up."""

    def __init__(self, guides, inside=(0, 7.45, 0.45), m=48, at=None, flip=False):
        A = np.stack([spline(np.asarray(g, float), m) for g in guides])
        u = np.linspace(0, 1, len(guides)) if at is None else np.asarray(at, float)
        self.m, self.across = m, CubicSpline(u, A, axis=0, bc_type='natural')
        self.inside = np.asarray(inside, float)
        self.flip = flip

    def _p(self, u, t):
        row = self.across(np.clip(u, 0, 1))  # (…, m, 3)
        x = np.clip(t, 0, 1) * (self.m - 1)
        i = np.minimum(x.astype(int), self.m - 2)
        k = (x - i)[..., None]
        a = np.take_along_axis(row, i[..., None, None].repeat(3, -1), -2)[..., 0, :]
        b = np.take_along_axis(row, i[..., None, None].repeat(3, -1) + 1, -2)[..., 0, :]
        return a * (1 - k) + b * k

    def at(self, u, t, lift=0.0):
        u, t = np.broadcast_arrays(np.asarray(u, float), np.asarray(t, float))
        e = 0.012
        p = self._p(u, t)
        n = np.cross(self._p(np.minimum(u + e, 1), t) - self._p(np.maximum(u - e, 0), t), self._p(u, np.minimum(t + e, 1)) - self._p(u, np.maximum(t - e, 0)))
        n = unit(n)
        if not hasattr(self, 'sign'):
            mid = self._p(np.array([0.5]), np.array([0.4]))[0]
            uu, tt = np.array([0.5]), np.array([0.4])
            k = unit(np.cross(self._p(uu + e, tt) - self._p(uu - e, tt), self._p(uu, tt + e) - self._p(uu, tt - e)))[0]
            self.sign = (1.0 if k @ (mid - self.inside) > 0 else -1.0) * (-1 if self.flip else 1)
        n = n * self.sign
        return p + n * np.broadcast_to(lift, u.shape)[..., None], n


def spread(n, rng, lo=0.0, hi=1.0, jitter=0.35):
    """n places from lo to hi, evenly but not exactly so."""
    return lo + (hi - lo) * np.clip((np.arange(n) + 0.5 + rng.uniform(-jitter, jitter, n)) / n, 0, 1)


def taper(t, root=0.10, tip=0.55, low=0.06, start=0.55):
    """How the breadth of a lock changes from root to tip."""
    t = np.asarray(t, float)
    return (start + (1 - start) * soft(0.0, root, t)) * (1 - (1 - low) * soft(tip, 1.0, t) ** 1.2)


# ---------------------------------------------------------------------------
# A form with everything on it.
# ---------------------------------------------------------------------------

def dress(tress, field, rng, grade, half, broad=24, medium=40, fine=30, stray=6, steps=16, lift=0.0, thick=0.05, shade=(0.62, 1.0), ends=0.10, starts=0.0, arch=0.30, rows=14, columns=18, body=True, tip=0.55, wander=0.02, moves=None, open_=False, dark=0.0, rooted=True):
    """One form of a hairstyle: a solid surface, broad locks on it, then finer ones that end where they like, then loose hairs.

    `field(q, t, lift)` gives points and normals for places across (q, 0 … 1) and along (t, 0 root … 1 tip) the form. `half`: half
    the breadth of a broad lock, in decimetres (a number, or a function of t). `ends`: how far the tips stray from the end of
    the form, `starts` how far the roots do. `wander`: how much a lock leaves its own q on the way. `rooted`: it grows out of the
    skin, so that its roots lie under it."""
    H = half if callable(half) else (lambda t: np.full(np.shape(t), half))
    sink = (lambda t: 0.035 * (1 - soft(0.0, 0.10, t))) if rooted else (lambda t: 0.0)
    fewer = min(1.0, grade)
    big = min(2.0, fewer ** -0.5)
    if body:
        q, t = np.linspace(0, 1, max(5, int(columns * fewer ** 0.7))), np.linspace(0, 1, max(5, int(rows * fewer ** 0.6)))
        Q, T = np.meshgrid(q, t)
        thin = thick * (0.25 + 0.75 * soft(0, 0.25, T)) * (1 - 0.75 * soft(0.75, 1.0, T))
        P, N = field(Q, T * (1 - 0.6 * ends), lift - 0.010 * (1 + 2 * soft(0.85, 1.0, T)) - sink(T))
        I = P - N * thin[..., None] * 2 if not open_ else None
        tress.skin(P, N, shade[0] * (0.80 - 0.25 * dark) + (shade[1] - shade[0]) * 0.55 * soft(0.0, 0.8, T), 40, rng.random(), inside=I, moves=moves)

    def layer(n, size, up, cross, strands, m, stray_, low, tone, a=arch, own=0.0):
        n = int(np.ceil(n * fewer)) if n else 0
        if n < 1:
            return
        q = spread(n, rng, 0.0, 1.0, 0.45 if n > 6 else 0.2)
        t = np.linspace(0, 1, m)
        t0 = rng.uniform(0, 1, (n, 1)) * (starts if own == 0 else max(starts, own))
        t1 = 1 - rng.uniform(0, 1, (n, 1)) * stray_
        tt = t0 + (t1 - t0) * t ** 0.95
        drift = rng.normal(0, wander, (n, 1)) * t + rng.normal(0, wander * 0.5, (n, 1)) * np.sin(np.pi * 2 * t + rng.uniform(0, 6, (n, 1)))
        P, N = field(np.clip(q[:, None] + drift, -0.02, 1.02), tt, lift + (up + rng.uniform(-0.3, 0.6, (n, 1)) * up) * (soft(0.0, 0.16, tt) if rooted else 1.0) - sink(tt))
        w = H(tt) * size * big * rng.uniform(0.75, 1.2, (n, 1)) * (taper(t, 0.20, tip, low, 0.35) if own == 0 else taper(t, 0.32, tip, low, 0.05))  # one that begins on the way begins as a point
        c = (shade[0] + (shade[1] - shade[0]) * soft(0.0, 0.7, tt)) * tone * rng.uniform(0.84, 1.0, (n, 1))
        tress.locks(P, N, w, rng, a, cross, shade=c, strands=strands, moves=moves)

    fineness = grade > 0.6
    layer(broad, 1.0, 0.010, 4 if fineness else 3, 10, steps if fineness else max(7, steps // 2), ends, 0.12, 0.92)
    if grade > 0.2:
        layer(medium, 0.52, 0.020, 3, 6, steps - 2 if fineness else max(6, steps // 2), ends * 1.8, 0.05, 1.0, own=0.25)
    if fineness:
        layer(fine, 0.24, 0.028, 3, 4, steps - 3, ends * 2.4, 0.04, 1.0, own=0.35)
        if stray:
            t = np.linspace(0, 1, 9)
            q = rng.uniform(0, 1, stray)
            a = rng.uniform(0.05, 0.5, (stray, 1))
            tt = a + (rng.uniform(0.75, 1.0, (stray, 1)) - a) * t
            out = 0.02 + rng.uniform(0.02, 0.06, (stray, 1)) * np.sin(np.pi * t * 0.8)
            P, N = field(np.clip(q[:, None] + rng.normal(0, 0.05, (stray, 1)) * t, 0, 1), tt, lift + out)
            tress.locks(P, N, 0.0045 * (1 - 0.85 * t), rng, 0.5, 3, strands=2, shade=shade[1] * 0.97, moves=moves)


def ropes(tress, P, N, r, rng, turns=5.0, sides=6, shade=1.0, strands=2, moves=None):
    """Twisted locks: round, soft at both ends, their strands winding from root to tip (the winding is in the texture coordinates;
    the shader cuts it in). P (n, m, 3), r (n, m)."""
    n, m = P.shape[:2]
    T = along(P)
    N = unit(N - (N * T).sum(-1, keepdims=True) * T)
    S = np.cross(T, N)
    a = np.linspace(0, 2 * np.pi, sides + 1)
    ring = np.cos(a)[None, None, :, None] * S[:, :, None] + np.sin(a)[None, None, :, None] * N[:, :, None]
    X = P[:, :, None] + ring * np.broadcast_to(r, (n, m))[..., None, None]
    l, i, j = np.meshgrid(np.arange(n), np.arange(m - 1), np.arange(sides), indexing='ij')
    c = sides + 1
    k = ((l * m + i) * c + j).ravel()
    f = np.stack([k, k + c, k + c + 1, k + 1], 1)
    t = np.linspace(0, 1, m)
    L = np.linalg.norm(np.diff(P, axis=1), axis=-1).sum(1)
    way = rng.choice([-1.0, 1.0], n)
    u = a[None, None] / (2 * np.pi) + (way * turns * L)[:, None, None] * t[None, :, None]
    uv = np.stack(np.broadcast_arrays(u, t[None, :, None]), -1).reshape(-1, 2)
    seed = np.repeat(rng.integers(1, 255, n) / 255, m * c)
    sh = np.repeat(np.broadcast_to(shade, (n, m)).ravel(), c)
    tress.add(X.reshape(-1, 3), f, uv, sh, seed, strands, ring.reshape(-1, 3), moves(np.repeat(np.arange(n), m * c), X.reshape(-1, 3)) if moves else None)


def tuft(C, r, flat=0.75, lean=(0, 0, 1.0), wind=0.35):
    """A bundle of hair round a middle line C (m, 3) with radius r(t): a field for `dress`, closed round (q is the angle)."""
    C = np.asarray(C, float)
    m = len(C)
    T = unit(np.gradient(C, axis=0))
    U = np.empty_like(C)
    u = np.cross(T[0], lean)
    for i in range(m):  # carried along without sudden turns
        u = u - T[i] * (u @ T[i])
        u = u / max(np.linalg.norm(u), 1e-9)
        U[i] = u
    V = np.cross(T, U)
    tt = np.linspace(0, 1, m)

    def field(q, t, lift):
        q, t, lift = np.broadcast_arrays(np.asarray(q, float), np.asarray(t, float), np.asarray(lift, float))
        at = lambda A: np.stack([np.interp(t, tt, A[:, k]) for k in range(3)], -1)
        a = 2 * np.pi * (q + wind * t)
        O = unit(at(U)) * np.cos(a)[..., None] + unit(at(V)) * (np.sin(a) * flat)[..., None]
        return at(C) + O * (r(t) + lift * soft(1.05, 0.7, t))[..., None], unit(O)
    return field
