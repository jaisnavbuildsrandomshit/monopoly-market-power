"""Hair the way a sculptor does it: a few big, clean locks with real body, laid by hand in order like shingles and kept
clear of the skull. The shader cuts shallow grooves along them. Beards are made of the same locks and move with the jaw.

A lock's texture coordinates run round it and from root to tip. Its vertex colour holds shade, a number of its own (so
no two locks have the same grooves) and how many grooves it has."""
import numpy as np

import human as H
import skin as K
from parts import Part, frames, spline, tube, ellipsoid


class Head:
    """Head-space helpers for one character: centre, size, scalp roots and clearance from the skull."""

    def __init__(self, body, rng):
        self.b, self.rng = body, rng
        self.low = body.spec['skin'].get('hair_low', 0.0)
        n = body.neutral
        ids = body.vg['body']
        head = ids[(n[ids][:, 1] > 6.9) & (np.abs(n[ids][:, 0]) < 0.9)]
        q = body.v[head]
        self.top = q[:, 1].max()
        eye = body.eye_ball('l')[0]
        self.c = np.array([0, eye[1] + (self.top - eye[1]) * 0.42, (q[:, 2].min() + q[:, 2].max()) / 2])
        self.r = (self.top - self.c[1])
        self.names = body.names
        tri = []
        for f in body._hf:
            c = n[list(f)].mean(0)
            if K.hairline(c[None], self.low)[0] > -0.05:
                tri += [(f[0], f[1], f[2]), (f[0], f[2], f[3])]
        self.tri = np.array(tri)
        a, b, c = (n[self.tri[:, k]] for k in range(3))
        self.area = np.linalg.norm(np.cross(b - a, c - a), axis=1)

    def roots(self, n, where=lambda p: np.ones(len(p), bool), spread=6):
        """Evenly spread scalp points: neutral position, game position, outward normal."""
        rng = self.rng
        m = n * spread * 3
        t = rng.choice(len(self.tri), m, p=self.area / self.area.sum())
        u, v = rng.random(m), rng.random(m)
        k = u + v > 1
        u[k], v[k] = 1 - u[k], 1 - v[k]
        w = np.stack([1 - u - v, u, v], 1)
        p0 = np.einsum('ij,ijk->ik', w, self.b.neutral[self.tri[t]])
        ok = (K.hairline(p0, self.low) > 0.0) & where(p0)
        t, w, p0 = t[ok], w[ok], p0[ok]
        if len(p0) == 0:
            return np.zeros((0, 3)), np.zeros((0, 3)), np.zeros((0, 3))
        # Farthest-point picking keeps the locks from clumping.
        pick = [0]
        d = np.linalg.norm(p0 - p0[0], axis=1)
        for _ in range(min(n, len(p0)) - 1):
            j = int(np.argmax(d))
            pick.append(j)
            d = np.minimum(d, np.linalg.norm(p0 - p0[j], axis=1))
        t, w, p0 = t[pick], w[pick], p0[pick]
        q = np.einsum('ij,ijk->ik', w, self.b.v[self.tri[t]])
        a, b, c = (self.b.v[self.tri[t][:, k]] for k in range(3))
        nn = np.cross(b - a, c - a)
        nn /= np.linalg.norm(nn, axis=1, keepdims=True)
        return p0, q, nn

    def clear(self, p, d):
        """Pushes a point out until it is at least d from the skin."""
        hit, n, _, dist = self.b.surface.find_nearest(tuple(p))
        if hit is None:
            return p, np.array([0, 1.0, 0])
        hit, n = np.array(hit), np.array(n)
        s = (p - hit) @ n
        return (hit + n * d if s < d else p), n

    def h(self, p):
        """Position relative to the head's centre in head radii."""
        return (np.asarray(p) - self.c) / self.r

    def grow(self, p, d0, field, length, segs=12, lift=0.25, stiff=0.55, lift_end=None, hug=0.7, hug_to=1.0, low=-1.15, within=None):
        """Steps along the flow, keeping `lift` off the skin; above the jaw it is also pulled back onto it."""
        pts, d = [np.array(p, float)], d0 / np.linalg.norm(d0)
        step = length / segs
        for i in range(segs):
            t = (i + 1) / segs
            f = np.asarray(field(self.h(pts[-1]), t), float)
            f = f / max(np.linalg.norm(f), 1e-9)
            d = d * stiff + f * (1 - stiff)
            d /= np.linalg.norm(d)
            q = pts[-1] + d * step
            L = (lift if lift_end is None else lift + (lift_end - lift) * t) * min(1.0, 0.35 + t * 4)
            hit, n, _, _ = self.b.surface.find_nearest(tuple(q))
            if hit is not None:
                hit, n = np.array(hit), np.array(n)
                s = (q - hit) @ n
                if s < L:
                    q = hit + n * L
                elif t <= hug_to and self.h(q)[1] > low:
                    q = q - n * (s - L) * hug
            if within is not None:  # nothing sticks out sideways above the shoulders
                o = q - self.c
                far = np.hypot(o[0], o[2] * 0.70) / self.r  # skulls are deeper than they are wide
                lim = within + 0.35 * np.clip(-0.6 - self.h(q)[1], 0, 1)
                if far > lim:
                    q = q - o * [1, 0, 1] * (1 - lim / far)
                    hit, n, _, _ = self.b.surface.find_nearest(tuple(q))
                    if (q - np.array(hit)) @ np.array(n) < L:
                        q = np.array(hit) + np.array(n) * L
            nd = q - pts[-1]
            d = nd / max(np.linalg.norm(nd), 1e-9)
            pts.append(q)
        return np.array(pts)


def lock(path, width, thick=0.24, sides=8, taper=2.4, out=None, root=0.55, seg=None, twist=0.0, shade=(0.55, 1.0), rng=None):
    """One lock: a tube, flat underneath and round on top, narrow at the root, full in the middle, pointed at the tip.
    `taper` above 20 is a blunt cut."""
    P = spline(path, seg or max(8, len(path) + 3))
    m = len(P)
    t = np.linspace(0, 1, m)
    w = width * (root + (1 - root) * _ease(np.clip(t * 3.5, 0, 1))) * np.maximum(1 - t**taper, 0.02)
    tan, S, U = frames(P)
    if out is not None:
        o = np.asarray(out, float)
        if o.ndim == 2 and len(o) != m:
            x = np.linspace(0, 1, len(o))
            o = np.stack([np.interp(t, x, o[:, k]) for k in range(3)], 1)
        S = np.cross(tan, o)
        S /= np.maximum(np.linalg.norm(S, axis=1, keepdims=True), 1e-9)
        for i in range(1, m):
            if S[i] @ S[i - 1] < 0:
                S[i] = -S[i]
        U = np.cross(S, tan)
        if (U * o).sum() < 0:
            U, S = -U, -S
    a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    tw = twist * t[:, None]
    S2 = S * np.cos(tw) + U * np.sin(tw)
    U2 = U * np.cos(tw) - S * np.sin(tw)
    high = np.where(np.sin(a) > 0, thick, thick * 0.55)  # the side against the head is flatter
    ring = np.cos(a)[None, :, None] * S2[:, None] + (np.sin(a) * high)[None, :, None] * U2[:, None]
    pts = P[:, None] + ring * w[:, None, None]
    pts = np.concatenate([pts, pts[:, :1]], 1).reshape(-1, 3)
    n = m * (sides + 1)
    f = []
    for i in range(m - 1):
        for j in range(sides):
            a0, b0 = i * (sides + 1) + j, i * (sides + 1) + j + 1
            f.append((a0, a0 + sides + 1, b0 + sides + 1, b0))
    uv = np.stack([np.tile(np.linspace(0, 1, sides + 1), m), np.repeat(t, sides + 1)], 1)
    dark = rng.uniform(0.92, 1.0) if rng is not None else 1.0
    sh = np.repeat(shade[0] + (shade[1] - shade[0]) * np.clip(t * 2.2, 0, 1), sides + 1) * dark
    seed = (rng.integers(1, 256) if rng is not None else 128) / 255
    return pts, f, uv, np.stack([np.clip(sh, 0, 1), np.full(n, seed), np.full(n, np.clip(round(width * 5.0), 4, 14) / 64)], 1)


def _ease(t):
    return t * t * (3 - 2 * t)


def guide(hd, pts, jitter=0.0, wave=0.0, turns=0.0, phase=0.0, start=0.35, lift=0.06, seg=26):
    """A lock from control points in head units, waved along its length and kept off the skin."""
    P = np.asarray(pts, float)
    if jitter:
        k = np.linspace(0, 1, len(P))[:, None]
        P = P + hd.rng.normal(0, jitter, (1, 3)) * np.clip(k * 2.5, 0, 1) + hd.rng.normal(0, jitter * 0.35, P.shape) * np.clip(k * 2, 0, 1)
    P = spline(P, seg) * hd.r + hd.c
    if wave:
        tan, S, U = frames(P)
        t = np.linspace(0, 1, seg)
        out = P - hd.c
        out[:, 1] = 0
        out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)
        sd = np.cross(tan, out)
        a = phase + 2 * np.pi * turns * t
        g = np.clip((t - start) / 0.25, 0, 1)
        P = P + (np.cos(a)[:, None] * out * 0.7 + np.sin(a)[:, None] * sd) * (wave * hd.r * g * (1 + 0.35 * t))[:, None]
    for i in range(1, seg):
        q, _ = hd.clear(P[i], lift * hd.r * min(1, 0.4 + 3 * i / seg))
        P[i] = q
    return P


def collect(name, locks, mat='hair', bone='head'):
    v, f, uv, col, off = [], [], [], [], 0
    for a, b, c, d in locks:
        v.append(a)
        uv.append(c)
        col.append(d)
        f += [tuple(i + off for i in x) for x in b]
        off += len(a)
    return Part(name, np.concatenate(v), f, mat, np.concatenate(uv), bone=bone, color=np.concatenate(col))


def unit(v):
    return np.asarray(v, float) / max(np.linalg.norm(v), 1e-9)


# ---------------------------------------------------------------------------
# Styles. In head space: +x is the character's right, +y up, −z forward, 1 = head radius.
# ---------------------------------------------------------------------------

def lay(hd, pts, wid, thick=0.34, taper=3.0, lift=0.08, shade=(0.62, 1.0), seg=22, sides=8, root=0.7, jitter=0.0, center=None, **kw):
    """One lock through control points in head units, `wid` head radii to either side of its middle."""
    P = guide(hd, pts, jitter, lift=lift, seg=seg, **kw)
    o = (P - (hd.c if center is None else center)) * [1, 0.25, 1]
    return lock(P, hd.r * wid, thick, sides, taper, o, root=root, seg=seg, rng=hd.rng, shade=shade)


def zara(hd):
    """A platinum crest swept across from one side, over clippered hair (the sides are painted on the scalp)."""
    out = []
    # Three rows of locks, each lapping over the next, so the crest is full all the way down to the scalp.
    for row, (x0, x1, up, wid, n) in enumerate(((0.10, -1.12, 0.06, 0.235, 10), (0.40, -1.24, 0.20, 0.235, 11), (0.68, -1.36, 0.36, 0.225, 12))):
        for i in range(n):
            u = min(1.0, (i + 0.5 * (row % 2)) / (n - 1))
            z = -1.02 + 1.90 * u  # front to back
            tall = 1 - 0.72 * u  # highest over the brow
            lean = 0.36 * (1 - u) ** 1.5  # and leaning out over it
            y0 = np.interp(z, [-1.1, -0.8, -0.3, 0.4, 1.0], [0.62, 0.84, 0.99, 0.97, 0.72])
            fall = 0.62 * max(0.0, 1 - 2.0 * u) * (0.6 + 0.2 * row)
            pts = [(x0, y0 - 0.05 - 0.16 * x0, z), (x0 * 0.62 + 0.02, y0 + 0.10 + up * tall, z - 0.10 - lean * 0.7), (x0 * 0.25 + x1 * 0.30, y0 + 0.13 + up * tall * 1.15, z - 0.14 - lean), (x1 * 0.72, y0 - 0.02 + up * tall * 0.9, z - 0.12 - lean),
                   (x1 * 0.98, y0 - 0.36 + up * tall * 0.5, z - 0.06 - lean * 0.9), (x1 * 1.06, y0 - 0.78 - fall * 0.5, z - lean * 0.8), (x1 * 0.99, y0 - 1.02 - fall, z + 0.02 - lean * 0.9)]
            if u > 0.75:
                pts = pts[:6]
            out.append(lay(hd, pts, wid * hd.rng.uniform(0.94, 1.08), 0.52, 2.8, 0.07 + 0.05 * row, (0.50 + 0.17 * row, 0.80 + 0.10 * row), jitter=0.012, seg=24))
    return [collect('hair', out)]


def ruby(hd):
    """A bob cut with a ruler: jaw length, longer toward the chin, a straight fringe, one red streak."""
    main, streak = [], []
    for s in (1, -1):
        for layer, (n, wid, off) in enumerate(((13, 0.250, 0.0), (12, 0.225, 0.075))):
            for i in range(n):
                u = (i + 0.5 * layer) / (n - 1)  # 0 at the face, 1 at the nape
                if u > 1.03:
                    continue
                a = np.radians(50 + 130 * u)
                x, z = s * np.sin(a) * (1.36 + off), -np.cos(a) * (1.66 + off) + 0.04
                end = np.interp(u, [0, 0.12, 0.45, 1.0], [-2.16, -2.04, -1.80, -1.60]) + 0.05 * layer
                z0 = np.interp(u, [0, 1], [-0.86, 0.62])
                y0 = 1.03 - 0.16 * abs(z0) ** 2
                pts = [(s * 0.01, y0, z0), (x * 0.40, 1.14 + off - 0.10 * abs(z0), z0 * 0.70 + z * 0.35), (x * 0.86, 0.70 + off, z * 0.90), (x * 1.02, 0.02, z), (x * 1.06, -0.75, z * 1.02), (x * 1.05, end * 0.72 - 0.10, z * 1.01), (x * 0.93, end, z * 0.95 - 0.10 * (1 - u))]
                item = lay(hd, pts, wid, 0.26, 60.0, 0.09 + off, (0.55 + 0.20 * layer, 0.88 + 0.12 * layer), seg=26, root=0.55)
                (streak if s < 0 and layer == 1 and i in (0, 1) else main).append(item)
    for layer, (n, wid, off) in enumerate(((9, 0.150, 0.0), (8, 0.145, 0.045))):  # the fringe
        for i in range(n):
            x = -0.98 + 1.96 * (i + 0.5 * layer) / (n - 1) * (1 if not layer else (n - 1) / (n - 0.0))
            pts = [(x * 0.30, 0.98 + off, -0.62), (x * 0.66, 0.94 + off, -1.12), (x * 0.93, 0.52, -1.52 + 0.30 * x * x - off), (x * 1.03, 0.08, -1.66 + 0.36 * x * x - off), (x * 1.05, -0.33, -1.68 + 0.38 * x * x - off)]
            main.append(lay(hd, pts, wid, 0.26, 60.0, 0.10 + off, (0.70 + 0.12 * layer, 0.90 + 0.10 * layer), seg=20, root=0.6))
    return [collect('hair', main), collect('hair_streak', streak, 'hair2')]


def vik(hd):
    """Every experiment has gone off in his face: big spikes, straight out, and a white bolt from the brow."""
    rng, R = hd.rng, hd.r
    dark, white = [], []
    for n, wid, lens, shade in ((78, 0.235, (0.80, 1.10), (0.42, 0.85)), (74, 0.185, (1.10, 1.62), (0.55, 1.0))):
        p0, q, nn = hd.roots(n, lambda p: (p[:, 1] > 6.75) & ((p[:, 1] > 7.3) | (p[:, 2] < 0.55)))
        for a, p, m in zip(p0, q, nn):
            h = hd.h(p)
            low = np.clip((0.35 - h[1]) / 1.2, 0, 1)
            d = unit([h[0] * 1.05, 0.62 + 0.55 * h[1], h[2] * 0.75 + 0.06])
            d = unit(d + rng.normal(0, 0.13, 3))
            L = R * rng.uniform(*lens) * (1.0 - 0.45 * low) * (1.12 if h[1] > 0.5 else 1.0)
            t = np.linspace(0, 1, 9)[:, None]
            bend = np.array([0.0, 0.30, 0.0]) + rng.normal(0, 0.16, 3)
            path = p - m * 0.05 * R + (m * 0.30 + d * 0.80) * t * L + bend * t**2 * L * 0.5
            hp = hd.h(path)
            if ((hp[:, 2] < -1.25) & (hp[:, 1] < 0.42)).any():  # nothing hangs in his eyes
                continue
            side = np.cross(d, rng.normal(0, 1, 3))
            item = lock(path, wid * R * rng.uniform(0.85, 1.15), 0.62, 6, 1.5, np.cross(side, d), root=0.95, seg=9, rng=rng, shade=shade)
            (white if 0.10 < h[0] < 0.62 and h[2] < 0.10 and h[1] > 0.35 else dark).append(item)
    return [collect('hair', dark), collect('hair_bolt', white, 'hair2')]


def odile(hd):
    """Silver finger waves, combed from a side part and set like icing, rolled at the nape."""
    out, part = [], 0.46
    R = hd.r
    for layer, (n, wid, off) in enumerate(((10, 0.300, 0.0), (9, 0.215, 0.07))):
        for i in range(n):
            u = (i + 0.5 * layer) / (n - 1)
            z0 = -0.92 + 1.85 * u
            y0 = 0.98 - 0.22 * abs(z0) ** 2
            # Over the top and down the far side, each lock waving in step with its neighbour.
            e = 0.10 * np.sin(u * np.pi)
            far = [(part, y0, z0), (-0.02, 1.10 - 0.18 * z0 * z0, z0 - 0.02), (-0.72, 0.92 - 0.12 * z0 * z0, z0 * 1.12), (-1.18, 0.38, z0 * 1.22), (-1.38, -0.30, z0 * 1.22 + 0.06), (-1.36, -0.86, z0 * 1.12 + 0.18), (-1.22, -1.22 + e, z0 * 1.0 + 0.34)]
            near = [(part + 0.02, y0, z0), (0.86, 0.78 - 0.10 * z0 * z0, z0 * 1.10), (1.20, 0.30, z0 * 1.20), (1.38, -0.32, z0 * 1.20 + 0.06), (1.36, -0.86, z0 * 1.10 + 0.18), (1.22, -1.22 + e, z0 * 1.0 + 0.34)]
            for pts, turns, phase in ((far, 2.6, 0.0), (near, 1.7, 1.2)):
                if u < 0.05:
                    continue
                out.append(lay(hd, pts, wid, 0.46, 9.0, 0.085 + off, (0.52 + 0.20 * layer, 0.84 + 0.16 * layer), seg=34, wave=0.215, turns=turns, phase=phase, start=0.02))
    for layer, (n, wid, off) in enumerate(((9, 0.27, 0.0), (8, 0.20, 0.07))):  # the back, in the same rhythm
        for i in range(n):
            x = -1.16 + 2.32 * (i + 0.5 * layer) / (n - 1)
            if x > 1.2:
                continue
            c = np.sqrt(max(0.0, 1 - (x / 1.36) ** 2))
            pts = [(part * 0.6 + x * 0.40, 0.98, 0.50), (x * 0.85, 0.72, 0.62 + 0.75 * c), (x, 0.16, 0.45 + 1.22 * c), (x * 1.04, -0.42, 0.40 + 1.24 * c), (x * 0.98, -0.96, 0.42 + 1.10 * c), (x * 0.86, -1.36, 0.50 + 0.92 * c)]
            out.append(lay(hd, pts, wid, 0.46, 9.0, 0.09 + off, (0.52 + 0.20 * layer, 0.84 + 0.16 * layer), seg=30, wave=0.19, turns=2.0, phase=0.6, start=0.05))
    for k in range(6):  # the dip over the brow
        d = k / 5
        pts = [(part + 0.02, 0.62 + 0.22 * d, -1.10 + 0.22 * d), (0.10, 0.44 + 0.36 * d, -1.50 + 0.14 * d), (-0.38, 0.12 + 0.40 * d, -1.70 + 0.16 * d), (-0.86, 0.04 + 0.34 * d, -1.52 + 0.14 * d), (-1.18, 0.10 + 0.14 * d, -1.18 + 0.12 * d), (-1.36, -0.32 + 0.10 * d, -0.96 + 0.12 * d), (-1.36, -0.80, -0.62 + 0.10 * d)]
        out.append(lay(hd, pts, 0.135, 0.46, 7.0, 0.10 + 0.05 * d, (0.72, 1.0), seg=28))
        pts = [(part + 0.02, 0.62 + 0.22 * d, -1.10 + 0.22 * d), (0.76, 0.42 + 0.26 * d, -1.34 + 0.16 * d), (1.08, 0.12 + 0.18 * d, -1.14 + 0.14 * d), (1.32, -0.32 + 0.10 * d, -0.92 + 0.12 * d), (1.36, -0.80, -0.60 + 0.10 * d)]
        out.append(lay(hd, pts, 0.120, 0.46, 7.0, 0.10 + 0.05 * d, (0.72, 1.0), seg=24))
    # Between the dip and the first wave, on the full side of the part: no scalp when she looks down.
    dip = np.array([(part, 0.84, -0.88), (0.10, 0.80, -1.36), (-0.38, 0.52, -1.54), (-0.86, 0.38, -1.38), (-1.18, 0.24, -1.06), (-1.36, -0.22, -0.84), (-1.36, -0.80, -0.52)])
    crest = np.array([(part, 0.87, -0.71), (0.10, 1.00, -0.73), (-0.38, 0.96, -0.77), (-0.86, 0.76, -0.82), (-1.18, 0.38, -0.87), (-1.38, -0.30, -0.81), (-1.36, -0.86, -0.62)])
    for k in range(5):
        d = (k + 0.4) / 5
        pts = dip + (crest - dip) * d + np.array([0, 0.07 * np.sin(d * np.pi), 0])
        out.append(lay(hd, pts, 0.175, 0.46, 8.0, 0.12, (0.62 + 0.03 * k, 0.94), seg=28, wave=0.09, turns=2.4, start=0.05))
    for s in (1, -1):  # a kiss curl on each cheek
        t = np.linspace(0, 1, 34)
        a = 0.4 + t * 2.15 * np.pi * 1.35
        r = 0.27 * (1 - 0.80 * t)
        P = np.stack([s * (1.30 - 0.02 * t), -1.02 + np.cos(a) * r, -0.70 - np.sin(a) * r], 1)
        out.append(lay(hd, P, 0.075, 0.55, 5.0, 0.06, (0.8, 1.0), seg=34))
    for k in range(5):  # the roll
        y = -1.42 - 0.02 * k
        a = 2 * np.pi * k / 5
        dy, dz = 0.17 * np.cos(a), 0.17 * np.sin(a)
        pts = [(-1.16, y + 0.25 + dy * 0.4, 0.72 + dz * 0.4), (-0.70, y + dy, 1.42 + dz), (0, y - 0.05 + dy, 1.68 + dz), (0.70, y + dy, 1.42 + dz), (1.16, y + 0.25 + dy * 0.4, 0.72 + dz * 0.4)]
        out.append(lay(hd, pts, 0.17, 0.7, 14.0, 0.10, (0.6, 0.95), seg=22, center=hd.c + np.array([0, y, 1.3]) * R))
    # A star of ice over the ear.
    from parts import ellipsoid
    c = hd.c + np.array([1.36, 0.02, -0.62]) * R
    pin = []
    for k in range(8):
        a = k * np.pi / 4
        L = 0.34 if k % 2 == 0 else 0.20
        v, f, uv = ellipsoid((0, 0, 0), (0.045 * R, L * R * 0.5, 0.045 * R), 6, 4)
        v = v + [0, L * R * 0.5, 0]
        v = np.stack([v[:, 0], v[:, 1] * np.cos(a) - v[:, 2] * np.sin(a), v[:, 1] * np.sin(a) + v[:, 2] * np.cos(a)], 1)
        pin.append((v + c, f, uv, np.ones((len(v), 3))))
    return [collect('hair', out), collect('pin', pin, 'gem')]


def lucien(hd):
    """Black waves to the shoulder, thrown back from the brow, and one strand that will not be told."""
    out = []
    for s in (1, -1):
        for layer, (n, wid, off) in enumerate(((10, 0.330, 0.0), (9, 0.255, 0.10))):
            for i in range(n):
                u = (i + 0.5 * layer) / (n - 1)
                if u > 1.02:
                    continue
                a = np.radians(46 + 134 * u)
                x, z = s * np.sin(a) * (1.42 + off), -np.cos(a) * (1.62 + off) + 0.10
                front = (1 - u) ** 2
                z0 = np.interp(u, [0, 1], [-1.08, 0.70])
                y0 = 1.0 - 0.34 * abs(z0) ** 2
                end = np.interp(u, [0, 0.3, 1], [-2.55, -2.85, -2.70]) + 0.14 * np.sin(i * 2.1)
                pts = [(0.12 + s * 0.02, y0, z0), (0.12 + s * 0.24, y0 + 0.32 * front + 0.16 + off, z0 - 0.26 * front), (x * 0.74, 0.92 + 0.22 * front + off, z * 0.86 - 0.08 * front), (x * 1.04, 0.22, z * 1.0 + 0.10), (x * 1.08, -0.70, z * 0.98 + 0.20), (x * 1.00, -1.55, z * 0.90 + 0.28), (x * 0.94, end * 0.85, z * 0.86 + 0.24), (x * 1.02, end, z * 0.90 + 0.16)]
                out.append(lay(hd, pts, wid * hd.rng.uniform(0.92, 1.08), 0.40, 3.0, 0.10 + off, (0.50 + 0.20 * layer, 0.84 + 0.16 * layer), seg=40, wave=0.205, turns=2.2, phase=0.5 + 0.5 * s + 0.30 * u, start=0.26))
    pts = [(0.16, 0.60, -1.14), (-0.06, 0.98, -1.52), (-0.46, 0.72, -1.78), (-0.72, 0.10, -1.74), (-0.78, -0.55, -1.62), (-0.66, -1.10, -1.62)]
    out.append(lay(hd, pts, 0.060, 0.5, 2.2, 0.12, (0.85, 1.0), seg=24))
    return [collect('hair', out), van_dyke(hd)]


# ---------------------------------------------------------------------------
# Beards: locks rooted on the face, which move with the skin they grow from.
# ---------------------------------------------------------------------------

def whisker(hd, on, drop, wid, lift=0.05, bend=(0, 0, 0), taper=2.2, thick=0.5, seg=12, shade=(0.62, 1.0), side=0):
    """A lock that lies along neutral-face points `on` and then hangs by `drop` (head units). Returns the lock and
    the skin each of its rings is glued to."""
    R = hd.r
    P, ids, ws, N = [], [], [], []
    for k, (x, y) in enumerate(on):
        a = hd.b.anchor(x, y, from_dir=(-np.sign(x) * side, 0.25 * side, -1.0)) if side else hd.b.anchor(x, y)
        P.append(a[2] + a[3] * R * lift * (0.0 if k == 0 else 1.0))
        N.append(a[3])
        ids.append(a[0])
        ws.append(a[1])
    drop = np.asarray(drop, float) * R
    if np.abs(drop).max() > 0:
        p = P[-1]
        for t in (0.35, 0.70, 1.0):
            P.append(p + drop * t + np.asarray(bend, float) * R * np.sin(np.pi * t))
            ids.append(ids[len(on) - 1])
            ws.append(ws[len(on) - 1])
            N.append(N[len(on) - 1])
    path = spline(P, seg)
    out = np.stack([np.interp(np.linspace(0, 1, seg), np.linspace(0, 1, len(N)), np.array(N)[:, k]) for k in range(3)], 1)
    item = lock(path, wid * R, thick, 8, taper, out, root=0.9, seg=seg, rng=hd.rng, shade=shade)
    ring = len(item[0]) // seg
    near = np.repeat(np.minimum(np.round(np.linspace(0, len(P) - 1, seg)).astype(int), len(P) - 1), ring)
    return item, np.array(ids)[near], np.array(ws)[near]


def bearded(hd, name, whiskers, mat='hair'):
    p = collect(name, [w[0] for w in whiskers], mat)
    p.morphs = hd.b.follow(np.concatenate([w[1] for w in whiskers]), np.concatenate([w[2] for w in whiskers]))
    return p


def van_dyke(hd):
    """Lucien's: a waxed moustache that turns up at the ends, a patch under the lip and a pointed chin beard."""
    hairs = []
    for s in (1, -1):
        for k in range(3):
            d = 0.020 * k
            on = [(s * 0.018, 6.792 - d * 0.7), (s * 0.095, 6.780 - d), (s * 0.185, 6.742 - d * 0.9), (s * 0.275, 6.700 - d * 0.6), (s * 0.350, 6.700 - d * 0.2), (s * 0.402, 6.742)]
            hairs.append(whisker(hd, on, (0, 0, 0), 0.052 - 0.006 * k, 0.040 + 0.012 * (2 - k), thick=0.8, taper=2.2, seg=18, shade=(0.75, 1.0)))
    for x in (-0.030, 0.0, 0.030):
        hairs.append(whisker(hd, [(x, 6.475), (x * 0.9, 6.415)], (0, 0, 0), 0.040, 0.030, thick=0.7, taper=1.8, seg=8, shade=(0.75, 1.0)))
    for row, (y, w, L) in enumerate(((6.36, 0.125, 0.26), (6.29, 0.105, 0.22))):
        for k in range(7):
            u = (k - 3) / 3
            x = u * w
            drop = (-x * 1.6, -L * (1.15 - 0.55 * abs(u)), 0.02 - 0.05 * (1 - abs(u)))
            hairs.append(whisker(hd, [(x, y), (x * 0.98, y - 0.030)], drop, 0.070, 0.035, (0, 0, -0.03), 1.7, 0.7, 12, (0.62, 1.0)))
    return bearded(hd, 'goatee', hairs)


def brick(hd):
    """Not a hair on his head; all of it moved to the beard, which he keeps in a gold ring."""
    from parts import grid
    rng, R = hd.rng, hd.r
    chin = hd.b.anchor(0.0, 6.36)[2]
    ring_at = (hd.h(chin) + np.array([0, -1.02, -0.10]))
    hairs = []

    def toward(x, y, end, side=0):
        a = hd.b.anchor(x, y, from_dir=(-np.sign(x) * side, 0.25 * side, -1.0)) if side else hd.b.anchor(x, y)
        return np.asarray(end) - hd.h(a[2])

    # From the ears along the jaw, row over row, everything sweeping down to the ring.
    for s in (1, -1):
        for k in range(7):
            q = k / 6
            on = [(s * (0.79 - 0.03 * q), 7.10 - 0.30 * q), (s * (0.755 - 0.07 * q), 6.84 - 0.20 * q), (s * (0.66 - 0.14 * q), 6.60 - 0.13 * q)]
            sd = 1.3 - 0.5 * q
            for lift, w, depth, shade_ in ((0.07, 0.250, 0.0, (0.52, 0.86)), (0.17, 0.200, 0.14, (0.66, 1.0))):
                a = hd.h(hd.b.anchor(*on[-1], from_dir=(-s * sd, 0.25 * sd, -1.0))[2])
                end = ring_at + np.array([s * (0.62 - 0.30 * q) * (1 - depth), 0.70 - 0.42 * q - depth, 0.34 - 0.24 * q])
                hairs.append(whisker(hd, on, end - a, w, lift, (s * (0.30 - 0.12 * q), -0.14, -0.16), 2.6, 0.55, 20, shade_, sd))
        for k in range(6):
            x = 0.46 - 0.085 * k
            for y, lift, w in ((6.52 - 0.012 * k, 0.07, 0.24), (6.38, 0.17, 0.20)):
                end = ring_at + np.array([s * x * 0.34, 0.14 - 0.10 * (y < 6.4), 0.02])
                hairs.append(whisker(hd, [(s * x, y)], toward(s * x, y, end), w, lift, (s * x * 0.55, 0.02, -0.34 - 0.12 * (y < 6.4)), 5.0, 0.55, 16, (0.62, 1.0)))
    hairs.append(whisker(hd, [(0.0, 6.40)], toward(0.0, 6.40, ring_at + np.array([0, 0.05, -0.02])), 0.19, 0.14, (0, 0.02, -0.34), 6.0, 0.55, 16))
    for k in range(7):  # the brush below the ring
        a = 2 * np.pi * k / 7
        e = ring_at + np.array([0.13 * np.cos(a), -0.52 - 0.06 * (k % 2), 0.13 * np.sin(a) - 0.05])
        w = whisker(hd, [(0.0, 6.36)], (0, -0.1, 0), 0.10, 0.0, seg=10)
        P = spline(np.array([ring_at, ring_at + np.array([0.12 * np.cos(a), -0.20, 0.12 * np.sin(a)]), e]) * R + hd.c, 10)
        item = lock(P, 0.10 * R, 0.6, 8, 2.0, P - (hd.c + ring_at * R) * [1, 0, 1] - P * [0, 1, 0], root=0.8, seg=10, rng=rng, shade=(0.6, 1.0))
        hairs.append((item, w[1], w[2]))
    # The moustache rides over all of it and turns up at the ends.
    for s in (1, -1):
        for k in range(5):
            d = k * 0.026
            on = [(s * 0.012, 6.800 - d * 0.6), (s * 0.12, 6.795 - d), (s * 0.25, 6.735 - d * 1.2), (s * 0.375, 6.625 - d * 1.2), (s * 0.480, 6.560 - d), (s * 0.575, 6.600 - d * 0.6)]
            hairs.append(whisker(hd, on, (0, 0, 0), 0.105 - 0.008 * k, 0.17 - 0.012 * k, thick=0.75, taper=2.4, seg=18, shade=(0.8, 1.0)))
    beard = bearded(hd, 'beard', hairs)
    t = np.linspace(0, 2 * np.pi, 25)[:-1]
    c = hd.c + ring_at * R
    rings = [c + np.stack([np.cos(t) * r, np.full(24, y), np.sin(t) * r], 1) * R for y, r in ((0.13, 0.155), (0.15, 0.205), (0.05, 0.225), (-0.08, 0.225), (-0.17, 0.200), (-0.15, 0.150))]
    v, f, uv = grid(np.array(rings), close_u=True)
    a = hd.b.anchor(0.0, 6.36)
    ring = Part('beard_ring', v, f, 'gold', uv, bone='head', morphs=hd.b.follow(np.repeat(np.array(a[0])[None], len(v), 0), np.repeat(np.array(a[1])[None], len(v), 0)))
    return [beard, ring]


STYLES = dict(zara=zara, ruby=ruby, brick=brick, vik=vik, odile=odile, lucien=lucien)
COLORS = dict(zara=('#efe2c2', '#c9b484'), ruby=('#141014', '#8c1222'), brick=('#b04e1c', '#8a3410'), vik=('#33242a', '#e6e0dc'), odile=('#c3c6d2', '#9aa0b4'), lucien=('#37231a', '#4a3024'))


def build(name, body, rng, grade=1.0):
    import importlib
    import importlib.util
    if importlib.util.find_spec(f'groom_{name}'):  # hair for the designed heads
        return importlib.import_module(f'groom_{name}').build(body, rng, grade)
    return STYLES[name](Head(body, rng))
