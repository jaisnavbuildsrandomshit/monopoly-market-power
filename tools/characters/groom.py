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
    short = clumps(phis, cut, 1.0, rng) * np.where(np.abs(phis) < d2r(40), 0.026, 0.012)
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
            y1 = float(ends(phi)) + rng.uniform(-0.6, 1.0) * stray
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
