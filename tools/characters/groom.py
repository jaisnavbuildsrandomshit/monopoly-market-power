"""Hair for designed heads (headform.py), from big to small: an envelope that gives the whole head of hair one clear shape, a solid
inner form in that shape so that no gap ever shows, hundreds of tapering locks laid along its flow, and a few loose hairs.

Everything is made in the design's own space (decimetres, y up, facing +z) and taken to the seated body at the end. Texture
coordinates run across a lock and from root to tip; the vertex colour holds shade, a number of the lock's own, and how many
strands wide it is (over 64), which the shader turns into fine hair (game/src/three/characters/materials.ts).
"""
import numpy as np

import headform as HF
from parts import Part, spline

soft = HF.soft


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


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
        n = np.stack([self.f(p + np.eye(3, dtype=np.float32)[k] * 0.01) - self.f(p - np.eye(3, dtype=np.float32)[k] * 0.01) for k in range(3)], -1)
        n = unit(n.astype(float))
        p = p.astype(float) + n * np.broadcast_to(lift, shape).reshape(-1, 1)
        return p.reshape(*shape, 3), n.reshape(*shape, 3)

    def s_of(self, y):
        return 1 + (self.y0 - y)


def tangent(P):
    return unit(np.gradient(P, axis=0))


def ribbon(P, N, width, arch=0.35, cross=5, tuck=0.25):
    """A lock with a curved cross-section, open underneath: P its middle, N which way is up, width half its breadth along it."""
    m = len(P)
    T = tangent(P)
    N = unit(N - (N * T).sum(1, keepdims=True) * T)
    S = np.cross(T, N)
    c = np.linspace(-1, 1, cross)
    w = np.broadcast_to(np.asarray(width, float), (m,))
    pts = P[:, None] + S[:, None] * (c * w[:, None])[..., None] + N[:, None] * (w[:, None] * (arch * (1 - c ** 2) - tuck * arch * np.abs(c) ** 3))[..., None]
    v = pts.reshape(-1, 3)
    i, j = np.meshgrid(np.arange(m - 1), np.arange(cross - 1), indexing='ij')
    a = (i * cross + j).ravel()
    f = np.stack([a, a + 1, a + cross + 1, a + cross], 1)
    q = v[f[0]]
    if np.cross(q[1] - q[0], q[3] - q[0]) @ N[0] < 0:
        f = f[:, ::-1]
    uv = np.stack([np.tile((c + 1) / 2, m), np.repeat(np.linspace(0, 1, m), cross)], 1)
    return v, [tuple(x) for x in f], uv


def coloured(v, f, uv, shade, seed, strands):
    n = len(v)
    return v, f, uv, np.stack([np.broadcast_to(shade, (n,)), np.full(n, seed), np.full(n, np.clip(strands, 2, 63) / 64)], 1)


def piece(body, name, items, mat='hair', bone='head', morphs=None):
    v, f, uv, col, off = [], [], [], [], 0
    for a, b, c, d in items:
        v.append(a), uv.append(c), col.append(d)
        f += [tuple(int(i) + off for i in x) for x in b]
        off += len(a)
    v = np.concatenate(v)
    p = Part(name, body.to_game(v), f, mat, np.concatenate(uv), bone=bone, color=np.concatenate(col))
    if morphs:
        p.morphs = {k: body.to_game(d, True) for k, d in morphs.items()}
    return p


def shell(env, phis, s0, s_end, relief, thick, shade, sectors, strands, bevel, rows=22, start_lift=0.0):
    """One continuous surface over a range of directions, its lower edge at s_end(phi), rolled under by `bevel`, with an inner side."""
    phi = np.asarray(phis, float)
    e = np.asarray(s_end, float)
    t = np.concatenate([np.linspace(0, 0.82, rows - 7, endpoint=False), np.linspace(0.82, 1, 7)])
    Sg = s0 + (e[None] - s0) * t[:, None]
    Ph = np.broadcast_to(phi, Sg.shape)
    fall = np.maximum(Sg[-1] - Sg, 0)  # how far from the end, in decimetres (below the widest place)
    roll = bevel * np.exp(-(fall / 0.075) ** 1.3)
    lift = relief(Ph, Sg, t[:, None]) * soft(0.0, 0.25, t)[:, None] - roll + start_lift
    P, N = env.at(Ph, Sg, lift)
    inner, _ = env.at(Ph, np.minimum(Sg, Sg[-1] - 0.012), lift - thick * (0.35 + 0.65 * soft(0.1, 0.5, t))[:, None])
    m, n = Sg.shape
    items = []
    cut = np.linspace(0, n - 1, sectors + 1).astype(int)
    for k in range(sectors):
        a, b = cut[k], cut[k + 1] + 1
        w = b - a
        back = np.r_[np.arange(m - 1, m // 2, -1), np.arange(m // 2, -1, -4)]  # the inner side needs fewer
        g = np.concatenate([P[:, a:b], inner[back, a:b]], 0)
        rows_ = len(g)
        i, j = np.meshgrid(np.arange(rows_ - 1), np.arange(w - 1), indexing='ij')
        q = (i * w + j).ravel()
        f = np.stack([q, q + 1, q + w + 1, q + w], 1)
        v = g.reshape(-1, 3)
        x = v[f[len(f) // 4]]
        if np.cross(x[1] - x[0], x[3] - x[0]) @ N[m // 4, (a + b) // 2] < 0:
            f = f[:, ::-1]
        uv = np.stack([np.tile(np.linspace(0, 1, w), rows_), np.repeat(np.concatenate([t, t[back]]), w)], 1)
        sh = np.concatenate([shade(Ph[:, a:b], t[:, None]).ravel(), np.full(len(back) * w, 0.22)])
        items.append(coloured(v, [tuple(x) for x in f], uv, sh, (17 + 37 * k) % 255 / 255, strands))
    return items


def clumps(phi, edges, depth, rng):
    """How far the ends of the hair stop short of the line, clump by clump: each clump comes to a soft point."""
    out = np.zeros_like(phi)
    for a, b in zip(edges[:-1], edges[1:]):
        m = (phi >= a) & (phi <= b)
        x = (phi[m] - a) / (b - a)
        lean = rng.uniform(0.36, 0.64)
        u = np.where(x < lean, x / lean, (1 - x) / (1 - lean))
        out[m] = depth * rng.uniform(0.5, 1.2) * (1 - np.clip(u, 0, 1) ** 0.55) + depth * rng.uniform(-0.25, 0.25)
    return out


# ---------------------------------------------------------------------------
# Ruby: a bob like a polished helmet, cut on one clean diagonal, longer toward the chin.
# ---------------------------------------------------------------------------

def bob_env(p):
    d = HF.ell(p, (0, 7.625, 0.445), (0.850, 0.985, 1.075))
    d = HF.smin(d, HF.ell(p, (0, 7.05, 0.30), (0.900, 1.02, 0.900)), 0.34)
    return HF.smin(d, HF.ell(p, (0, 6.72, 0.24), (0.840, 0.90, 0.780)), 0.30)


def ruby(body, rng):
    head = body.design
    env = Envelope(bob_env, 7.45, 0.36, tilt=0.12)
    d2r = np.radians
    # Where the ends are, by direction: a fringe a little higher in the middle, a quick sweep beside the eyes, then a line
    # that rises from the chin to the nape.
    line = HF.curve([0, 16, 32, 41, 47, 52, 57, 64, 90, 130, 180], [7.655, 7.640, 7.585, 7.50, 7.28, 6.86, 6.50, 6.360, 6.440, 6.560, 6.640])
    ends = lambda phi: line(np.abs(np.degrees(phi)))
    phis = d2r(np.unique(np.concatenate([np.linspace(-180, 180, 97), np.linspace(-62, -38, 15), np.linspace(38, 62, 15), np.linspace(-36, 36, 49)])))
    cut = d2r(np.sort(np.concatenate([[-180, 180], np.linspace(-36, 36, 15) + rng.uniform(-1.4, 1.4, 15), np.linspace(52, 172, 13) + rng.uniform(-2.5, 2.5, 13), -np.linspace(52, 172, 13) + rng.uniform(-2.5, 2.5, 13)])))
    short = clumps(phis, cut, 1.0, rng) * np.where(np.abs(phis) < d2r(40), 0.011, 0.010)
    s_end = np.array([float(env.s_of(y)) for y in ends(phis) + short])
    waves = [(rng.uniform(0, 6.28), k, a) for k, a in ((23, 0.0075), (41, 0.0050), (67, 0.0030))]

    def relief(phi, s, t):
        # Broad soft locks that run together toward the crown.
        out = 0
        for ph, k, a in waves:
            out = out + a * np.sin(k * phi + ph + 0.9 * np.sin(2.3 * t + ph))
        return out

    grey = lambda phi, t: (0.72 + 0.28 * soft(0.05, 0.55, t)) * np.ones_like(phi)
    main = shell(env, phis, 0.03, s_end, relief, 0.055, grey, 14, 26, 0.055)
    # Locks over it: broad ones first, then finer ones that let their tips stray from the line.
    streak = []
    for layer, (n, w0, w1, up, stray) in enumerate(((58, 0.060, 0.085, 0.005, 0.010), (112, 0.014, 0.030, 0.010, 0.034))):
        for i in range(n):
            phi = -np.pi + 2 * np.pi * (i + rng.uniform(0.1, 0.9)) / n
            fr = abs(np.degrees(phi))
            if 40 < fr < 50:
                continue
            y1 = float(ends(phi)) + rng.uniform(-0.6, 1.0) * stray * (1 if fr > 40 else 0.45)
            s1 = float(env.s_of(y1))
            s0 = rng.uniform(0.05, 0.30) if layer else rng.uniform(0.04, 0.12)
            m = (14 if fr > 40 else 11) - 2 * layer
            t = np.linspace(0, 1, m) ** 0.92
            s = s0 + (s1 - s0) * t
            drift = rng.normal(0, 0.030) * (1 - t) ** 1.5 + 0.018 * np.sin(2.6 * t + rng.uniform(0, 6)) * t * (1 - t)
            fall = np.maximum(s[-1] - s, 0)
            lift = up + 0.010 * np.sin(np.pi * np.clip(t * 1.1, 0, 1)) - (0.055 + 0.01 * layer) * np.exp(-(fall / 0.075) ** 1.3)
            P, N = env.at(phi + drift, s, lift)
            r = np.linalg.norm(P[:, [0, 2]] - [0, 0.36], axis=1)
            half = rng.uniform(w0, w1) * np.clip(r / 0.9, 0.18, 1.0)
            tip = 1 - 0.80 * soft(0.62, 1.0, t) if layer else 1 - 0.45 * soft(0.80, 1.0, t)
            v, f, uv = ribbon(P, N, half * tip, 0.20, 3 if layer else 5)
            sh = np.repeat((0.80 + 0.20 * soft(0.0, 0.5, t)) * rng.uniform(0.92, 1.0), 3 if layer else 5)
            item = coloured(v, f, uv, sh, rng.integers(1, 255) / 255, 5 if layer else 9)
            (streak if 0 and layer else main).append(item)
    # One dark red strand, from the parting down beside the left eye to the chin.
    for k, (deg, w, up) in enumerate(((58.5, 0.050, 0.022), (62.5, 0.040, 0.026), (55.5, 0.028, 0.024))):
        phi = d2r(deg)
        t = np.linspace(0, 1, 20)
        s = 0.10 + (float(env.s_of(float(ends(phi)) + 0.01 * k)) - 0.10) * t
        P, N = env.at(phi - 0.10 * (1 - t) ** 2, s, up - 0.050 * np.exp(-(np.maximum(s[-1] - s, 0) / 0.075) ** 1.3))
        r = np.linalg.norm(P[:, [0, 2]] - [0, 0.36], axis=1)
        v, f, uv = ribbon(P, N, w * np.clip(r / 0.9, 0.18, 1) * (1 - 0.4 * soft(0.85, 1, t)), 0.24, 5)
        streak.append(coloured(v, f, uv, np.repeat(0.82 + 0.18 * t, 5), 0.2 + 0.2 * k, 7))
    for _ in range(22):  # loose hairs
        phi = rng.uniform(-np.pi, np.pi)
        if 38 < abs(np.degrees(phi)) < 52:
            continue
        t = np.linspace(0, 1, 9)
        a, b = rng.uniform(0.2, 0.7), float(env.s_of(float(ends(phi)) + rng.uniform(-0.06, 0.05)))
        P, N = env.at(phi + rng.normal(0, 0.05) * t, a + (b - a) * t, 0.012 + rng.uniform(0.012, 0.045) * np.sin(np.pi * t * 0.8) + 0.0 * t)
        v, f, uv = ribbon(P, N, 0.0048 * (1 - 0.8 * t), 0.5, 3)
        main.append(coloured(v, f, uv, 0.95, rng.integers(1, 255) / 255, 2))
    return [piece(body, 'hair', main), piece(body, 'hair_streak', streak, 'hair2')]


STYLES = {'ruby': ruby}


# ---------------------------------------------------------------------------
# Brick: a copper beard, full and combed in waves, gathered in one gold bead; a moustache with its tips turned up.
# ---------------------------------------------------------------------------

def beard_env(p):
    q = p.copy()
    q[..., 0] = np.abs(q[..., 0])
    d = HF.ell(q, (0, 6.42, 0.98), (0.725, 0.48, 0.590))
    d = HF.smin(d, HF.ell(q, (0.17, 6.05, 1.08), (0.400, 0.50, 0.430)), 0.30)
    d = HF.smin(d, HF.ell(q, (0.655, 6.83, 0.670), (0.115, 0.42, 0.230)), 0.24)
    return d


def beard_line(head):
    """Where a full beard starts, from under the lower lip along the cheek up to the ear: how far along, x, y, z."""
    y = head.f['mouth']['y']
    return np.array([[0, 0.16, 0.32, 0.48, 0.64, 0.80, 0.92, 1.0], [0.0, 0.18, 0.33, 0.48, 0.60, 0.69, 0.73, 0.74], [y - 0.100, y - 0.075, y + 0.040, y + 0.120, y + 0.215, y + 0.340, y + 0.450, y + 0.520], [1.55, 1.48, 1.32, 1.14, 0.96, 0.78, 0.66, 0.60]])


def beard_edge(head, P):
    """Above zero where it grows: how far inside that line a point lies."""
    _, x, y, z = beard_line(head)
    turn = np.degrees(np.arctan2(np.abs(P[:, 0]), P[:, 2] - 0.40))
    at = np.degrees(np.arctan2(x, z - 0.40))
    near = 0.05 - beard_env(np.asarray(P, np.float32))
    return np.minimum(np.minimum(np.interp(turn, at, y) - P[:, 1], (P[:, 2] - 0.52) * 0.8), near)


def surface(f, p, level=0.0, rounds=8):
    """Points moved straight onto a level of a distance field, and which way is out there."""
    p = np.asarray(p, np.float32).copy()
    for _ in range(rounds):
        n = _grad(f, p)
        p -= n * np.clip(f(p) - level, -0.2, 0.2)[:, None] * 0.9
    return p.astype(float), _grad(f, p).astype(float)


def _grad(f, p, h=0.012):
    e = np.eye(3, dtype=np.float32) * h
    return unit(np.stack([f(p + e[k]) - f(p - e[k]) for k in range(3)], -1))


def brick(body, rng):
    from faceshapes import Shapes
    from parts import ellipsoid
    head = body.design
    m = head.f['mouth']
    sh = Shapes(head)
    whole = lambda p: HF.smin(head.masses(np.concatenate([np.abs(p[..., :1]), p[..., 1:]], -1)), beard_env(p), 0.10)
    skin = lambda p: head(p)
    names = ('open', 'smile', 'smirk', 'frown', 'pucker', 'grin')
    items, moves = [], []

    def ride(v, root, loose=1.0):
        """A lock goes where the skin at its root goes, and swings with the jaw."""
        root = np.asarray(root, float)[None]
        d = sh.all(root, None, None, names)
        w = sh.jaw(root, sh.lower(root))
        out = {k: np.repeat(d[k] * loose, len(v), 0) for k in names if k != 'open'}
        out['open'] = sh.swing(v, np.full(len(v), float(w[0]))) + (d['open'] - sh.swing(root, w))
        return out

    edge = beard_line(head)

    def flow(p, n, phase):
        """Down, in toward the tip, and in long waves that neighbours share."""
        x, y = p[0], p[1]
        low = soft(6.55, 5.75, y)
        d = np.array([-x * (0.30 + 1.25 * low), -1.0, 0.16 * soft(6.4, 5.9, y)])
        d[0] += 0.62 * np.cos((y * 2 * np.pi / 0.46) + 2.2 * abs(x) + phase) * np.clip(x / 0.16, -1, 1)
        d -= n * (d @ n)
        return d / np.linalg.norm(d)

    # A solid form underneath.
    C = np.array([0, 6.50, 0.72])
    a = np.linspace(-1.95, 1.95, 45)
    b = np.linspace(0.62, -1.50, 27)
    A, B_ = np.meshgrid(a, b)
    dirs = np.stack([np.sin(A) * np.cos(B_), np.sin(B_), np.cos(A) * np.cos(B_)], -1).reshape(-1, 3)
    t = np.full(len(dirs), 1.6, np.float32)
    for _ in range(40):
        t -= np.clip(whole((C + dirs * t[:, None]).astype(np.float32)) + 0.050, -0.05, 0.3) * 0.8
    v = C + dirs * t[:, None]
    over = np.clip(-beard_edge(head, v) + 0.02, 0, None)
    v = v - dirs * np.clip(over * 1.5, 0, 0.35)[:, None]  # above its edge it dives under the skin
    k, l = A.shape
    i, j = np.meshgrid(np.arange(k - 1), np.arange(l - 1), indexing='ij')
    q = (i * l + j).ravel()
    f = np.stack([q, q + l, q + l + 1, q + 1], 1)
    f = f[(over[f] < 0.16).any(1)]
    x = v[f[len(f) // 2]]
    if np.cross(x[1] - x[0], x[3] - x[0]) @ (x.mean(0) - C) < 0:
        f = f[:, ::-1]
    uv = np.stack([A.ravel() / 3.9 + 0.5, (B_.ravel() - 0.62) / -2.12], 1)
    items.append(coloured(v, [tuple(z) for z in f], uv, 0.50, 0.31, 40))
    near, _ = surface(skin, v, 0.0)
    w = sh.jaw(near, sh.lower(near))
    moves.append(({'open': sh.swing(v, w)}, len(v)))

    # Locks in rows, the lowest first, each row lapping over the one below.
    rows = 10
    for r in range(rows):
        u = r / (rows - 1)  # 0 lowest … 1 along the edge
        n_ = int(round(np.interp(u, [0, 0.5, 1], [17, 36, 46])))
        for i in range(n_):
            c = -1 + 2 * (i + 0.5 * (r % 2) + rng.uniform(0.15, 0.85)) / n_
            if abs(c) > 1:
                continue
            along = abs(c) * np.interp(u, [0, 0.45, 1], [0.50, 0.88, 1.0])
            x0, top, z0 = (float(np.interp(along, edge[0], edge[k_])) for k_ in (1, 2, 3))
            y0 = top - 0.010 - (1 - u) * np.interp(along, [0, 0.5, 1], [0.80, 0.80, 0.62]) + rng.uniform(-0.02, 0.02)
            p, nn = surface(whole, np.array([[np.sign(c) * (x0 + 0.10 * soft(0.1, 0.4, along)), y0, z0 + 0.12]]), 0.0, 16)
            p, nn = p[0], nn[0]
            root = p.copy()
            ln = np.interp(u, [0, 0.4, 1], [0.42, 0.62, 0.70]) * rng.uniform(0.85, 1.12)
            seg = 10
            phase = rng.normal(0, 0.28)
            P, N = [p], [nn]
            for g in range(seg):
                d = flow(P[-1], N[-1], phase)
                z = P[-1] + d * ln / seg
                z, nz = surface(whole, z[None], 0.0, 3)
                P.append(z[0]), N.append(nz[0])
            P, N = np.array(P), np.array(N)
            t = np.linspace(0, 1, seg + 1)
            lift = -0.030 + 0.052 * soft(0.0, 0.35, t) + 0.012 * u - 0.014 * soft(0.75, 1.0, t)
            if u > 0.95:  # along the edge short hairs lie on the skin
                lift = lift * 0.75
            P = P + N * lift[:, None]
            half = np.interp(u, [0, 0.5, 1], [0.042, 0.042, 0.028]) * rng.uniform(0.70, 1.20)
            wide = half * (0.55 + 0.45 * soft(0.0, 0.25, t)) * (1 - 0.94 * soft(0.45, 1.0, t))
            v, f, uv = ribbon(P, N, wide, 0.60, 4)
            shd = np.repeat((0.56 + 0.44 * soft(0.05, 0.60, t)) * rng.uniform(0.80, 1.0), 4)
            items.append(coloured(v, f, uv, shd, rng.integers(1, 255) / 255, 7))
            moves.append((ride(v, root), len(v)))
    # The tuft under the bead.
    tip, _ = surface(whole, np.array([[0.0, 5.45, 1.12]]), 0.0, 14)
    tip = tip[0] + [0, 0.045, 0.0]
    chin = np.array([0, head.f['chin'][0][1], head.f['chin'][0][2] + 0.15])
    for i in range(9):
        an = 2 * np.pi * i / 9
        o = np.array([np.cos(an), 0, np.sin(an)])
        t = np.linspace(0, 1, 7)
        P = tip + o * (0.035 + 0.030 * np.sin(np.pi * t * 0.9))[:, None] + np.array([0, -1.0, 0.10]) * (0.02 + 0.21 * t)[:, None]
        v, f, uv = ribbon(P, np.tile(o, (7, 1)), 0.034 * (1 - 0.92 * soft(0.3, 1, t)), 0.6, 4)
        items.append(coloured(v, f, uv, np.repeat(0.7 + 0.3 * t, 4), rng.integers(1, 255) / 255, 6))
        moves.append((ride(v, chin), len(v)))
    # The moustache: a full curve from under the nose, out and down, its tip turned up in a curl.
    def whiskers(s):
        path = np.array([(0.006, 6.845), (0.10, 6.838), (0.21, 6.795), (0.33, 6.735), (0.45, 6.712), (0.555, 6.748), (0.612, 6.832), (0.590, 6.912), (0.528, 6.918), (0.512, 6.866)])
        g = spline(np.concatenate([path, np.zeros((len(path), 1))], 1), 30)[:, :2]
        base = np.stack([g[:, 0] * s, g[:, 1], np.full(30, 1.9)], 1)
        for _ in range(60):
            base[:, 2] -= np.clip(np.minimum(skin(base.astype(np.float32)), beard_env(base.astype(np.float32)) + 0.03), -0.03, 0.2) * 0.8
        t = np.linspace(0, 1, 30)
        rad = np.interp(t, [0, 0.10, 0.30, 0.52, 0.72, 0.88, 1.0], [0.044, 0.060, 0.074, 0.062, 0.036, 0.020, 0.006])
        z = base[:, 2] + 0.55 * rad + 0.020
        z = np.maximum(z, np.interp(t, [0, 0.45, 0.7, 1], [0, 0, z[17] - 0.06, z[17] - 0.10]))
        mid = np.stack([base[:, 0], base[:, 1], z], 1)
        T = tangent(mid)
        fwd = np.array([0, 0, 1.0])
        U = unit(np.cross(np.cross(T, fwd), T))  # toward the viewer
        V = np.cross(T, U)
        lip = lambda x: np.array([np.clip(x, -m['half'] * 1.05, m['half'] * 1.05), m['y'] + m['up'] + 0.03, 1.5])

        def lay(P, N, wide, shade_, strands, cross=4, arch=0.6):
            v, f, uv = ribbon(P, N, wide, arch, cross)
            items.append(coloured(v, f, uv, np.repeat(shade_, cross), rng.integers(1, 255) / 255, strands))
            r_ = np.stack([lip(x) for x in np.repeat(P[:, 0], cross)])
            d = sh.all(r_, np.zeros(len(r_)), None, names)
            moves.append(({k_: d[k_] * 0.9 for k_ in names}, len(v)))

        for ring, (count, depth) in enumerate(((8, 0.62), (15, 0.96))):
            for i in range(count):
                an = np.pi * (-0.62 + 1.24 * (i + 0.5) / count)  # over the top, the front and the underside
                t0, t1 = (0.0, 1.0) if ring == 0 else sorted((rng.uniform(0, 0.42) if i % 3 else 0.0, rng.uniform(0.62, 1.0)))
                k_ = np.linspace(t0, t1, 15)
                tw = an + 0.55 * k_ + 0.10 * np.sin(5 * k_ + i)
                at = lambda q: np.stack([np.interp(k_, t, q[:, c_]) for c_ in range(3)], 1)
                M, Uu, Vv = at(mid), unit(at(U)), unit(at(V))
                R = np.interp(k_, t, rad) * depth
                o = Uu * np.cos(tw)[:, None] + Vv * np.sin(tw)[:, None]
                P = M + o * R[:, None] * [1, 1, 0.85]
                q = (k_ - t0) / (t1 - t0)
                wide = np.interp(k_, t, rad) * (0.62 if ring == 0 else 0.36) * (0.5 + 0.5 * soft(0, 0.15, q)) * (1 - 0.92 * soft(0.55, 1.0, q)) + 0.002
                lay(P, o, wide, (0.52 if ring == 0 else 0.78 + 0.22 * soft(0, 0.4, q)) * np.ones(15), 6)

    for s in (1, -1):
        whiskers(s)
    for _ in range(26):  # a few hairs of their own mind
        x0 = rng.uniform(-0.55, 0.55)
        y0 = rng.uniform(5.75, 6.45)
        p, nn = surface(whole, np.array([[x0, y0, 1.7]]), 0.0, 14)
        P, N = [p[0]], [nn[0]]
        phase = rng.normal(0, 1.0)
        for g in range(7):
            z, nz = surface(whole, (P[-1] + flow(P[-1], N[-1], phase) * 0.055)[None], 0.0, 3)
            P.append(z[0]), N.append(nz[0])
        t = np.linspace(0, 1, 8)
        P = np.array(P) + np.array(N) * (0.012 + rng.uniform(0.02, 0.07) * t ** 1.5)[:, None]
        v, f, uv = ribbon(P, np.array(N), 0.0055 * (1 - 0.85 * t), 0.5, 3)
        items.append(coloured(v, f, uv, 1.0, rng.integers(1, 255) / 255, 2))
        moves.append((ride(v, p[0]), len(v)))
    morphs = {k_: np.concatenate([d.get(k_, np.zeros((n, 3))) for d, n in moves]) for k_ in names}
    beard = piece(body, 'beard', items, morphs=morphs)
    # The bead: a turned gold ring with a rounded waist.
    prof = [(0.050, 0.060), (0.070, 0.058), (0.086, 0.030), (0.080, 0.0), (0.086, -0.030), (0.070, -0.058), (0.050, -0.060)]
    an = np.linspace(0, 2 * np.pi, 24, endpoint=False)
    G = np.stack([np.stack([r * np.cos(an), np.full(24, y), r * np.sin(an)], 1) for r, y in prof]) + tip
    from parts import grid
    v, f, uv = grid(G, close_u=True)
    ring = Part('bead', body.to_game(v), f, 'gold', uv, bone='beard')
    ring.morphs = {'open': body.to_game(sh.swing(v, np.ones(len(v))), True)}
    return [beard, ring]


STYLES['brick'] = brick


# ---------------------------------------------------------------------------
# The shade a head of hair keeps on the skin beside it (complexion.py paints it in).
# ---------------------------------------------------------------------------

def _under_bob(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    line = HF.curve([0, 16, 32, 41, 47, 52, 57, 64, 90, 130, 180], [7.655, 7.640, 7.585, 7.50, 7.28, 6.86, 6.50, 6.360, 6.440, 6.560, 6.640])
    phi = np.degrees(np.arctan2(np.abs(x), z - 0.36))
    return soft(-0.20, 0.02, y - line(phi)) * soft(6.2, 6.5, y)


def _under_beard(P):
    x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
    return np.maximum(soft(0.06, -0.02, beard_env(P.astype(np.float32))) * soft(0.2, 0.5, z), 0) * 0.8


UNDER = {'ruby': _under_bob, 'brick': _under_beard}
