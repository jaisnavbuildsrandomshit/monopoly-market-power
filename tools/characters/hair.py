"""Hair as sculpted locks: each is a tapered, curved ribbon with body, grown from a root on the scalp
along a flow that defines the style and kept clear of the skull."""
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


def lock(path, width, thick=0.24, sides=4, taper=2.4, out=None, root=0.55, seg=None, twist=0.0, shade=(0.55, 1.0), rng=None):
    """One lock: a flattened tube, narrow at the root, full in the middle, pointed at the tip."""
    P = spline(path, seg or max(8, len(path) + 3))
    m = len(P)
    t = np.linspace(0, 1, m)
    w = width * (root + (1 - root) * np.clip(t * 4.5, 0, 1)) * np.maximum(1 - t**taper, 0.02)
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
    a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    tw = twist * t[:, None]
    ca, sa = np.cos(a[None] + 0), np.sin(a[None] + 0)
    S2 = S * np.cos(tw) + U * np.sin(tw)
    U2 = U * np.cos(tw) - S * np.sin(tw)
    ring = ca[..., None] * S2[:, None] + sa[..., None] * U2[:, None] * thick
    pts = P[:, None] + ring * w[:, None, None]
    n = m * (sides + 1)
    pts = np.concatenate([pts, pts[:, :1]], 1).reshape(-1, 3)
    f = []
    for i in range(m - 1):
        for j in range(sides):
            a0, b0 = i * (sides + 1) + j, i * (sides + 1) + j + 1
            f.append((a0, a0 + sides + 1, b0 + sides + 1, b0))
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    uo = (rng.random() if rng is not None else 0.0)
    uv = np.stack([np.tile(np.linspace(0, 1, sides + 1) * min(1.0, width * 0.55) + uo, m), np.repeat(L * 0.05 + uo, sides + 1)], 1)
    col = np.repeat(shade[0] + (shade[1] - shade[0]) * np.clip(t * 2.2, 0, 1), sides + 1)
    if rng is not None:
        col = col * rng.uniform(0.94, 1.0)
    return pts, f, uv, col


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


def tidy(hd, items, slack=0.09, low=-0.9):
    """Drops the locks that stick out of the shape the others make. `items` are (path, lock) pairs."""
    P = np.concatenate([p for p, _ in items])
    owner = np.repeat(np.arange(len(items)), [len(p) for p, _ in items])
    h = hd.h(P)
    k = h[:, 1] > low
    P, owner, h = P[k], owner[k], h[k]
    off = np.zeros(len(P), np.float32)
    for i, x in enumerate(P):
        hit, n, _, _ = hd.b.surface.find_nearest(tuple(x))
        off[i] = (x - np.array(hit)) @ np.array(n) / hd.r
    u = (h / np.linalg.norm(h, axis=1, keepdims=True)).astype(np.float32)
    out = set()
    for i in range(len(P)):
        near = (u @ u[i] > 0.985) & (owner != owner[i])
        if near.sum() > 5 and off[i] > np.quantile(off[near], 0.95) + slack:
            out.add(int(owner[i]))
    return [x for i, (_, x) in enumerate(items) if i not in out]


def kinked(path, least=0.45):
    """True when a lock doubles back on itself: it would stand up as a spike."""
    d = np.diff(path, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9
    return bool((np.sum(d[1:] * d[:-1], axis=1) < least).any())


def unit(v):
    return np.asarray(v, float) / max(np.linalg.norm(v), 1e-9)


# ---------------------------------------------------------------------------
# Styles. In head space: +x is the character's right, +y up, −z forward, 1 = head radius.
# ---------------------------------------------------------------------------

def vivienne(hd):
    """Long glossy layers from a soft off-centre part, curtain bangs, and warm lights round the face."""
    rng, R = hd.rng, hd.r
    part = 0.16
    base, front = [], []

    def long(n, where, lo, hi, wid, lift, shade):
        p0, q, nn = hd.roots(n, where)
        for a, p, m in zip(p0, q, nn):
            h = hd.h(p)
            s = 1.0 if h[0] > part else -1.0
            back = np.clip((h[2] + 0.35) * 1.0, 0, 1)
            L = R * rng.uniform(lo, hi)
            jit = rng.normal(0, 0.05)

            def field(x, t):
                over = np.clip((x[1] - 0.0) * 1.3, 0, 1)
                top = np.array([s * 1.2, 0.10, 0.55 * back + 0.10 + 0.2 * np.clip(x[2], 0, 1)])
                y = x[1]
                wave = np.cos(2 * np.pi * (y / 1.25 + 0.05)) * 0.80 * np.clip(-0.35 - y, 0, 1)
                pull = -np.clip(abs(x[0]) - 1.10, 0, 1) * np.sign(x[0]) * 1.6
                down = np.array([s * wave * 0.9 + pull + jit, -1.0, 0.30 * np.clip(-0.35 - x[2], 0, 1) - 0.30 * wave * (1 - back) - 0.20 * back * np.clip(-1.2 - y, 0, 1)])
                return top * over + down * (1 - over)

            path = hd.grow(p, unit(m * 0.9 + np.array([s * 0.8, 0.35, 0.15 + 0.5 * back])), field, L, 20, lift[0] * R, 0.35, lift[1] * R, hug=0.55, hug_to=0.55, within=1.22 + 0.36 * rng.random() + 0.10 * back)
            if (hd.h(path)[:, 1] > 1.42).any() or kinked(path):
                continue
            o = path - hd.c
            o[:, 1] *= 0.2
            base.append((path, lock(path, wid * R * rng.uniform(0.8, 1.25), 0.24, 4, 6.0, o, seg=26, rng=rng, shade=shade)))

    behind = lambda p: p[:, 2] < 0.80
    long(120, lambda p: (p[:, 1] > 6.5) & behind(p), 4.1, 4.7, 0.270, (0.13, 0.26), (0.50, 0.75))
    long(210, lambda p: (p[:, 1] > 6.9) & behind(p), 4.0, 4.8, 0.200, (0.25, 0.46), (0.70, 1.0))
    long(60, lambda p: (p[:, 1] > 7.4) & behind(p), 3.8, 4.6, 0.080, (0.33, 0.54), (0.75, 1.0))
    base = tidy(hd, base)
    # A smooth layer over the front of the scalp, from the hairline back, under everything else.
    p0, q, nn = hd.roots(330, lambda p: (p[:, 2] > 0.62) & (p[:, 1] > 7.45) & (K.hairline(p, hd.low) > 0.05) & ((p[:, 2] < 1.08) | (np.abs(p[:, 0]) > 0.46)))
    for a, p, m in zip(p0, q, nn):
        s = 1.0 if hd.h(p)[0] > part * 0.8 else -1.0
        jit = rng.normal(0, 0.05)

        def field(x, t):
            over = np.clip(x[1] * 1.6 + 0.35, 0, 1)
            return np.array([s * 1.1, 0.06, 0.62 + jit]) * over + np.array([s * 0.15, -1.0, 0.45]) * (1 - over)

        path = hd.grow(p, unit(np.array([s, 0.25, 0.35])), field, R * rng.uniform(1.2, 1.9), 12, 0.050 * R, 0.3, 0.12 * R, hug=0.8)
        base.append(lock(path, R * rng.uniform(0.055, 0.095), 0.26, 4, 4.0, path - hd.c, root=0.25, seg=13, rng=rng, shade=(0.72, 0.90)))
    # A soft hairline: hundreds of fine strands, each starting a little higher or lower than the next, lying
    # the way the hair is parted and slipping under the bangs.
    p0, q, nn = hd.roots(620, lambda p: (p[:, 2] > 0.98) & (np.abs(p[:, 0]) < 0.56) & (K.hairline(p, hd.low) < 0.05 + 0.24 * hash_(p)))
    for a, p, m in zip(p0, q, nn):
        x0 = hd.h(p)[0] - part
        s = np.sign(x0) * np.clip(abs(x0) * 3.5, 0.25, 1)
        jit = rng.normal(0, 0.12)
        path = hd.grow(p, unit(np.array([s * 0.8 + jit, 1.0, 0.35])), lambda x, t: np.array([s * (0.9 + 0.9 * t) + jit, 0.9 - 0.8 * t, 0.8]), R * rng.uniform(0.42, 0.70), 7, 0.008 * R, 0.35, 0.040 * R, hug=0.95)
        path[0] = path[0] - m * 0.012 * R
        base.append(lock(path, R * rng.uniform(0.010, 0.019), 0.45, 3, 3.0, path - hd.c, root=0.25, seg=8, rng=rng, shade=(0.55, 0.85)))
    # The lengths in front of the shoulders and the bangs are laid by hand, in order, each lock lapping the
    # next like a shingle: big clean shapes instead of a tangle.
    for s in (1, -1):
        for layer, (n, wid, off) in enumerate(((15, 0.235, 0.0), (13, 0.165, 0.055))):
            for i in range(n):
                u = (i + 0.5) / n
                z0 = -0.80 + 0.95 * u
                y0 = np.interp(z0, [-0.9, -0.6, 0.0, 0.3], [0.80, 0.95, 1.02, 1.0])
                w = 1.0 + off
                zf = -0.58 + 0.62 * u
                e = rng.random()
                pts = [(part, y0 - 0.05, z0), (part + s * 0.26, y0 + 0.17 + off, z0 - 0.02), (s * 0.90 * w, 0.72 + off, zf - 0.02), (s * 1.26 * w, 0.02, zf + 0.10), (s * 1.36 * w, -0.80, zf + 0.12), (s * 1.20 * w, -1.55, zf + 0.02),
                       (s * (0.94 + 0.10 * u) * w, -2.45, zf - 0.12), (s * (0.90 + 0.08 * u), -3.05 - 0.45 * e, zf - 0.18)]
                P_ = guide(hd, pts, 0.02, 0.135, 2.3, 0.6 + 0.4 * s + 0.25 * u + 0.4 * layer, 0.36, 0.10 + off, 34)
                front.append(lock(P_, R * wid * rng.uniform(0.92, 1.08), 0.30, 6, 5.0, (P_ - hd.c) * [1, 0.2, 1], seg=34, rng=rng, shade=(0.62 + 0.13 * layer, 0.90 + 0.10 * layer)))
        for i in range(11):  # combed flat from the part to the side, from the hairline back to the bangs
            u = i / 10
            x0, y0, z0 = part - s * 0.015, 0.47 + 0.36 * u, -1.27 + 0.27 * u
            pts = [(x0, y0 - 0.03, z0 + 0.03), (part + s * 0.10, y0 + 0.005, z0 - 0.02), (part * 0.7 + s * 0.42, y0 - 0.02, z0 + 0.04), (s * 0.76, y0 - 0.13, z0 + 0.20), (s * 1.02, y0 - 0.36, z0 + 0.46), (s * 1.14, y0 - 0.72, z0 + 0.66)]
            P_ = guide(hd, pts, 0.006, lift=0.022 + 0.022 * u, seg=18)
            front.append(lock(P_, R * 0.085, 0.26, 6, 5.0, P_ - hd.c, root=0.95, seg=18, rng=rng, shade=(0.66, 0.86)))
        for layer, (n, wid, off) in enumerate(((13, 0.150, 0.0), (11, 0.105, 0.045))):  # curtain bangs
            for i in range(n):  # from the shortest, by the eye, to the longest, over the temple
                d = (i + 0.5) / n
                z0 = -1.03 + 0.40 * d
                y0 = np.interp(z0, [-1.05, -0.9, -0.6], [0.74, 0.86, 0.98])
                pts = [(part, y0 - 0.08, z0 + 0.03), (part + s * 0.07, y0 + 0.11 + off, z0 - 0.08), (part * 0.6 + s * (0.34 + 0.14 * d), 0.72 + 0.12 * d + off, -1.42 + 0.30 * d), (s * (0.76 + 0.17 * d), 0.24 + 0.20 * d, -1.44 + 0.26 * d - off),
                       (s * (1.08 + 0.12 * d), -0.28 + 0.18 * d, -1.21 + 0.27 * d), (s * (1.25 + 0.10 * d), -0.86 + 0.06 * d, -1.02 + 0.24 * d), (s * (1.38 + 0.07 * d), -1.32 - 0.25 * d, -0.86 + 0.16 * d), (s * (1.29 + 0.07 * d), -1.72 - 0.75 * d, -0.82 + 0.14 * d)]
                P_ = guide(hd, pts, 0.012, 0.035, 1.2, 0.5, 0.5, 0.06 + off, 30)
                front.append(lock(P_, R * wid * rng.uniform(0.92, 1.08), 0.32, 6, 3.4, P_ - hd.c, root=0.45, seg=30, rng=rng, shade=(0.72 + 0.10 * layer, 0.92 + 0.08 * layer)))
    return [collect('hair', base), collect('hair_front', front, 'hair2')]


def jet(hd):
    """Short bleached twists over a tight fade (the fade is painted on the scalp)."""
    rng, R = hd.rng, hd.r
    tips, roots = [], []
    p0, q, nn = hd.roots(150, lambda p: (p[:, 1] > 7.90) & (np.abs(p[:, 0]) < 0.62))
    for a, p, m in zip(p0, q, nn):
        h = hd.h(p)
        L = R * rng.uniform(0.42, 0.60) * (1.12 if h[2] < -0.2 else 0.95)
        lean = unit(np.array([h[0] * 0.7 + rng.normal(0, 0.22), 1.0, -0.32 + rng.normal(0, 0.2)]))
        n = 19
        t = np.linspace(0, 1, n)
        ax = p + (m * 0.35 + lean * 0.75) * (t * L)[:, None] + np.array([0, -1, 0]) * (t**2 * L * 0.10)[:, None]
        side = unit(np.cross(lean, [0.3, 0.1, 1]))
        up = np.cross(side, lean)
        ph = rng.uniform(0, 6.28)
        rad = R * 0.042
        turns = rng.uniform(2.6, 3.6)
        for k in range(2):
            a_ = ph + k * np.pi + t * turns * 2 * np.pi
            path = ax + (np.cos(a_)[:, None] * side + np.sin(a_)[:, None] * up) * rad
            cut = 8
            for lst, s in ((roots, slice(0, cut)), (tips, slice(cut - 1, n))):
                P_ = path[s]
                w = np.full(len(P_), R * 0.050)
                if lst is tips:
                    w *= np.clip((np.linspace(1, 0, len(P_))) * 5, 0.25, 1)
                v, f, uv = tube(P_, w, 5)
                lst.append((v, f, uv, np.full(len(v), rng.uniform(0.78, 1.0))))
    return [collect('hair_roots', roots, 'hair2'), collect('hair', tips)]


def hash_(p):
    """A steady random number in 0..1 for every point."""
    return np.abs(np.sin(p @ np.array([127.1, 311.7, 74.7])) * 43758.5453) % 1


def _swept(hd, n, where, flow, lengths, wid, lift, segs=12, taper=2.6, shade=(0.6, 1.0), thick=0.22, start=0.7, front=0.0, stiff=0.4, hug=0.7, keep=None):
    """Combed hair. `front` lifts locks rooted at the hairline over the ones behind them; `keep` drops unwanted locks by their path."""
    rng, R = hd.rng, hd.r
    out = []
    p0, q, nn = hd.roots(n, where)
    for a, p, m in zip(p0, q, nn):
        h = hd.h(p)
        L = R * rng.uniform(*lengths)
        k = 1 + front * np.clip(-h[2] * 1.1 + 0.1, 0, 1)
        jit = rng.normal(0, 0.06, 3)
        path = hd.grow(p, unit(m * start + np.asarray(flow(h, 0.0))), lambda x, t: np.asarray(flow(x, t)) + jit, L, segs, lift[0] * R * k, stiff, lift[1] * R, hug=hug)
        if keep and not keep(hd.h(path)):
            continue
        path[0] = path[0] - m * 0.06 * R  # rooted under the skin
        edge = K.hairline(a[None], hd.low)[0] < 0.16  # the front line grows out of the skin in points, not stumps
        out.append(lock(path, wid * R * rng.uniform(0.6, 1.3), thick, 4, taper, path - hd.c, root=0.12 if edge else 0.85, seg=segs + 4, rng=rng, shade=shade))
    return out


def lou(hd):
    """Combed straight back with height at the front, silver at the temples."""

    def flow(x, t):
        front = np.clip(-x[2] * 1.3, 0, 1)
        return np.array([x[0] * 0.10, 0.9 * front * (1 - 1.6 * t) - 0.9 * np.clip(x[2] - 0.1, 0, 1), 1.0])

    side = lambda x, t: np.array([x[0] * 0.02, -0.25 - 0.9 * np.clip(x[2] - 0.1, 0, 1), 1.0])
    def temple(p):
        # Silver just over the ears, thinning out strand by strand into the black above and behind.
        mix = hash_(p)
        return (p[:, 1] < 7.52 + 0.34 * mix) & (p[:, 1] > 7.0) & (p[:, 2] > 0.0) & (p[:, 2] < 0.55 + 0.6 * mix)

    brow = lambda p: p[:, 2] > 1.0  # the front line, wherever it sits
    a = _swept(hd, 90, lambda p: p[:, 1] > 7.7, flow, (1.6, 2.1), 0.150, (0.07, 0.07), 14, shade=(0.4, 0.75))
    a += _swept(hd, 260, lambda p: (p[:, 1] > 7.80) | brow(p), flow, (1.7, 2.4), 0.085, (0.13, 0.08), 16, front=1.3)
    a += _swept(hd, 90, lambda p: (p[:, 1] > 7.85) & (p[:, 2] > 0.6), flow, (1.6, 2.2), 0.045, (0.17, 0.11), 16, front=1.2)
    above = lambda p: (p[:, 1] < 7.88) & (p[:, 1] > 7.0) & (p[:, 2] > 0.0) & (p[:, 2] < 1.15)
    neat = lambda h: not (((np.abs(h[:, 0]) > 1.23) & (h[:, 1] < 0.10)) | ((np.abs(h[:, 0]) > 1.00) & (h[:, 1] < -0.28) & (h[:, 2] > 0.02) & (h[:, 2] < 0.60))).any()  # nothing rides over the ears or into them
    a += _swept(hd, 460, lambda p: above(p) & ~temple(p), side, (0.42, 0.66), 0.036, (0.030, 0.026), 9, taper=3.2, shade=(0.6, 1.0), hug=0.9, keep=neat)
    a += _swept(hd, 230, lambda p: (p[:, 1] <= 7.90) & ~above(p) & ~brow(p), side, (0.42, 0.62), 0.095, (0.04, 0.03), 8, taper=5.0, keep=neat)
    c = _swept(hd, 500, temple, side, (0.42, 0.66), 0.036, (0.030, 0.026), 9, taper=3.2, shade=(0.8, 1.0), hug=0.9, keep=neat)
    return [collect('hair', a), collect('hair_temples', c, 'hair2')]


def percival(hd):
    """Platinum, swept over from a side part and long enough to brush his collar."""

    def flow(x, t):
        # Up and forward off the brow first, then over and back: a proper quiff.
        front = np.clip(-x[2] * 1.3, 0, 1)
        return np.array([0.60 * front * (1 - t) + 0.10 * x[0] + 0.10 * np.sin(5 * x[2]), 1.25 * front * (1 - 1.8 * t) - 0.9 * np.clip(x[2], 0, 1) - 0.2 * t, 0.95 - 1.15 * front * np.clip(1 - 3.2 * t, 0, 1)])

    def fallen(x, t):  # the few strands that never stay up
        return np.array([0.75 - 0.3 * t, 0.9 - 2.6 * t, -0.75 + 1.1 * t])

    def side(x, t):
        return np.array([0.02 * np.sign(x[0]) * np.sin(7 * x[1]), -0.34 - 1.2 * np.clip(x[2] + 0.05, 0, 1), 1.0 - 0.9 * np.clip(x[2] - 0.35, 0, 1) + 0.08 * np.sin(6 * x[1])])

    a = _swept(hd, 100, lambda p: p[:, 1] > 7.62, flow, (1.5, 2.0), 0.150, (0.07, 0.07), 14, shade=(0.45, 0.8))
    a += _swept(hd, 250, lambda p: p[:, 1] > 7.80, flow, (2.0, 2.8), 0.080, (0.14, 0.10), 18, front=1.7)
    a += _swept(hd, 110, lambda p: (p[:, 1] > 7.85) & (p[:, 2] > 0.55), flow, (1.9, 2.6), 0.042, (0.18, 0.14), 18, front=1.6)
    a += _swept(hd, 430, lambda p: p[:, 1] <= 7.90, side, (0.85, 1.25), 0.058, (0.045, 0.055), 13, taper=3.2, hug=0.8, keep=lambda h: not ((h[:, 1] < -0.30) & ((h[:, 2] < 0.60) | (np.abs(h[:, 0]) > 0.95))).any())
    a += _swept(hd, 9, lambda p: (K.hairline(p, hd.low) < 0.16) & (p[:, 2] > 0.6) & (p[:, 0] > -0.30) & (p[:, 0] < 0.28), fallen, (0.95, 1.35), 0.050, (0.10, 0.10), 14, taper=2.2, hug=0.35)
    return [collect('hair', a)]


def over_lens(hp, side):
    """True when a curl (points in head units) crosses the front of one goggle lens; see outfits.goggles."""
    d = unit([side * 0.22, 0.60, -0.80])
    r = hp - np.array([side * 0.47, 1.06, -1.22])
    along = r @ d
    return bool(((along > 0.12) & (along < 1.2) & (np.linalg.norm(r - along[:, None] * d, axis=1) < 0.40)).any())


def ida(hd):
    """A cloud of copper ringlets framing her face, half pushed back by her goggles."""
    rng, R = hd.rng, hd.r
    out = []

    def add(n, where, lens, rad, w, lift, fwd=0.0, shade=(0.45, 1.0)):
        p0, q, nn = hd.roots(n, where)
        for a, p, m in zip(p0, q, nn):
            h = hd.h(p)
            L = R * rng.uniform(*lens)
            s = np.sign(h[0]) if abs(h[0]) > 0.05 else rng.choice([-1, 1])
            jit = rng.normal(0, 0.22, 3)

            def field(x, t):
                o = unit([x[0] + s * 0.15, 0.0, x[2] * 0.8 + 0.05])
                rise = 0.75 * (1 - t * 2.2)
                return np.array([o[0] * (1.0 - 0.8 * t), rise - 0.35 * t, o[2] * (0.7 - 0.4 * t) - fwd * (1 - t) * 0.6]) + jit * (1 - 0.6 * t)

            core = hd.grow(p, unit(m + np.array([s * 0.3, 0.45, -fwd * 0.5])), field, L, 10, lift * R, 0.55, lift * R * 1.7, hug=0.35)
            core = spline(core, 40)
            tan, S, U = frames(core)
            t = np.linspace(0, 1, 40)
            turns = L / (R * rng.uniform(0.44, 0.60))
            rr = R * rad * rng.uniform(0.75, 1.3) * np.clip(t * 5, 0.05, 1) * (1 - 0.25 * t)
            a_ = rng.uniform(0, 6.28) + t * turns * 2 * np.pi * rng.choice([-1, 1])
            path = core + (np.cos(a_)[:, None] * S + np.sin(a_)[:, None] * U) * rr[:, None]
            hp = (path - hd.c) / R
            if ((np.abs(hp[:, 0]) < 0.90) & (hp[:, 1] < 0.42) & (hp[:, 2] < -0.52)).any() or np.hypot(hp[-1, 0], hp[-1, 1] * 0.95).max() > 2.05:
                continue
            if any(over_lens(hp, e) for e in (1, -1)):
                continue
            out.append((np.abs(hp[:, 0]).max(), lock(path, w * R * rng.uniform(0.8, 1.2), 0.42, 4, 6.0, None, seg=40, rng=rng, shade=shade)))

    add(170, lambda p: p[:, 1] > 6.6, (2.4, 3.3), 0.105, 0.100, 0.18)
    add(120, lambda p: p[:, 1] > 7.4, (1.9, 2.8), 0.100, 0.085, 0.32)
    add(40, lambda p: (K.hairline(p, hd.low) < 0.30) & (p[:, 2] > 0.35) & (np.abs(p[:, 0]) > 0.34), (1.0, 1.9), 0.080, 0.070, 0.14, fwd=0.10)
    # No single curl sticks out of the cloud.
    wide = np.quantile([x for x, _ in out], 0.96) + 0.03
    out = [c for x, c in out if x <= wide]
    under = _swept(hd, 130, lambda p: p[:, 1] > 6.5, lambda x, t: np.array([x[0] * 0.3, 0.3 - 0.8 * t, 0.7]), (0.6, 0.9), 0.15, (0.06, 0.10), 8, shade=(0.3, 0.5))
    return [collect('hair', under + out)]


def agatha(hd):
    """Lilac hair pulled up into a high, bouncy ponytail, two long strands left loose by the face."""
    rng, R = hd.rng, hd.r
    tie = np.array([0.0, 1.08, 0.62])
    cap, tail, loose = [], [], []
    for cnt, wid, lift, shade in ((300, 0.130, 0.045, (0.62, 0.85)), (300, 0.080, 0.080, (0.85, 1.0)), (110, 0.035, 0.105, (0.92, 1.0))):
        p0, q, nn = hd.roots(cnt)
        for a, p, m in zip(p0, q, nn):
            h = hd.h(p)
            L = np.linalg.norm(h - tie) * R * 1.22

            def field(x, t):
                d = tie + np.array([0, 0.02, 0]) - x
                return d / max(np.linalg.norm(d), 1e-6)

            path = hd.grow(p, unit(m * 0.35 + unit(tie - h)), field, L, 11, lift * R, 0.25, (lift + 0.05) * R, hug=0.75)
            path[-1] = hd.c + tie * R + rng.normal(0, 0.05, 3) * R
            path[0] = path[0] - m * 0.10 * R  # rooted under the skin, so no comb of bare points at the hairline
            cap.append(lock(path, wid * R * rng.uniform(0.8, 1.2), 0.24, 4, 9.0, path - hd.c, root=0.9, seg=12, rng=rng, shade=shade))
    for k in range(150):
        a = 2 * np.pi * rng.random()
        r = 0.10 * np.sqrt(rng.random())
        o = np.array([np.cos(a) * r, np.sin(a) * r * 0.6, np.sin(a) * r * 0.8])
        f = 0.16 + 0.24 * rng.random()
        e = np.array([np.cos(a), 0, np.sin(a)]) * f
        L = rng.uniform(0.85, 1.1)
        pts = [tie + o, tie + o * 1.5 + [e[0] * 0.3, 0.32, 0.22], tie + [e[0] * 0.9, 0.36 + 0.10 * np.sin(a), 0.62 + e[2] * 0.4], tie + [e[0] * 1.2, -0.25, 1.02 + e[2] * 0.8], tie + [e[0] * 1.5, -1.15 * L, 1.05 + e[2]], tie + [e[0] * 1.4, -2.05 * L, 0.90 + e[2]], tie + [e[0] * 0.8, -2.85 * L, 0.98 + e[2] * 0.6]]
        P_ = guide(hd, pts, 0.03, 0.10, 2.2, 0.4 * rng.normal(), 0.30, 0.08, 30)
        tail.append(lock(P_, R * rng.uniform(0.08, 0.15), 0.26, 4, 3.0, P_ - (hd.c + (tie + [0, 0, 0.9]) * R) * [1, 0, 1] - P_ * [0, 1, 0], seg=30, rng=rng, shade=(0.7, 1.0)))
    for k in range(46):  # the fringe: fine, airy, parted a little to one side
        x0 = -0.62 + 1.24 * (k + rng.random()) / 46
        d = rng.random()
        side = np.sign(x0 - 0.10)
        fall = 0.10 + 0.20 * abs(x0 - 0.10)
        pts = [(x0 * 0.9, 0.66, -1.02), (x0 * 0.95, 0.80, -1.26), (x0 + side * fall * 0.4, 0.42, -1.58), (x0 + side * fall * 0.9, 0.02, -1.66), (x0 + side * fall * 1.3, -0.16 - 0.16 * d - 0.10 * abs(x0), -1.62)]
        P_ = guide(hd, pts, 0.02, 0, lift=0.07, seg=18)
        loose.append(lock(P_, R * rng.uniform(0.022, 0.046), 0.30, 4, 2.6, P_ - hd.c, seg=18, rng=rng, shade=(0.85, 1.0)))
    for s in (1, -1):
        for k in range(20):
            d, e = rng.random(2)
            pts = [(s * 0.58, 0.52, -1.00), (s * 0.70, 0.62, -1.22), (s * (0.98 + 0.08 * d), 0.05, -1.32 + 0.06 * d), (s * (1.20 + 0.06 * d), -0.50, -1.08 + 0.05 * d), (s * (1.30 + 0.08 * d), -1.05, -0.92), (s * (1.22 + 0.10 * d), -1.60 - 0.1 * e, -0.92), (s * (1.10 + 0.12 * d), -2.05 - 0.55 * e, -1.02)]
            P_ = guide(hd, pts, 0.03, 0.06, 1.7, 0.3 + 0.3 * e, 0.4, 0.07, 28)
            loose.append(lock(P_, R * rng.uniform(0.035, 0.075), 0.28, 4, 3.0, P_ - hd.c, seg=28, rng=rng, shade=(0.8, 1.0)))
    # A gold cuff hides the tie.
    t = np.linspace(0, 2 * np.pi, 33)
    ax = unit([0, 0.62, 0.45])
    sx = np.array([1.0, 0, 0])
    sy = np.cross(ax, sx)
    rings = []
    for k, (off, rad) in enumerate([(-0.09, 0.155), (-0.075, 0.185), (0.075, 0.185), (0.09, 0.155)]):
        rings.append(hd.c + R * (tie + ax * (off + 0.04) + (np.cos(t[:-1])[:, None] * sx + np.sin(t[:-1])[:, None] * sy) * rad))
    from parts import grid
    v, f, uv = grid(np.array(rings), close_u=True)
    cuff = Part('cuff', v, f, 'gold', uv, bone='head')
    return [collect('hair', cap + loose), collect('hair_tail', tail), cuff]


STYLES = dict(vivienne=vivienne, jet=jet, lou=lou, percival=percival, ida=ida, agatha=agatha)
COLORS = dict(vivienne=('#21150f', '#2c1a13'), jet=('#e8cf8a', '#2a1a12'), lou=('#2a1d17', '#7d7874'), percival=('#efe6d2', '#cfc6b4'), ida=('#b84a1a', '#8a3412'), agatha=('#b7a0e2', '#a48dd0'))


def build(name, body, rng):
    return STYLES[name](Head(body, rng))


def strand_textures(path, n=512):
    """Streaks along v: a brightness map and a normal map shared by every hairstyle."""
    from PIL import Image
    from scipy import ndimage
    rng = np.random.default_rng(3)
    h = np.zeros((n, n), np.float32)
    for f, a in ((24, 0.5), (60, 0.35), (140, 0.25)):
        row = ndimage.zoom(rng.random(f), n / f, order=1, mode='wrap')[:n]
        drift = np.cumsum(rng.normal(0, 0.25, n))
        drift -= np.linspace(0, drift[-1], n)
        for y in range(n):
            h[y] += a * np.roll(row, int(round(drift[y] * 1.5)))
    h = (h - h.min()) / np.ptp(h)
    c = 0.62 + 0.38 * h
    Image.fromarray((np.repeat(c[..., None], 3, 2) * 255).astype(np.uint8)).save(path + '_color.png')
    nrm = K.normal_map(ndimage.gaussian_filter(h, (3, 0.7)), 1 / 5.0, 1 / 5.0)
    Image.fromarray(((nrm[::-1] * 0.5 + 0.5) * 255).astype(np.uint8)).save(path + '_normal.png')


def materials(spec):
    import os

    import rigged as G
    base = os.path.join(K.CACHE, 'strand')
    if not os.path.exists(base + '_color.png'):
        os.makedirs(K.CACHE, exist_ok=True)
        strand_textures(base)
    name = next(k for k, v in __import__('cast').CAST.items() if v is spec)
    out = {}
    for key, c in zip(('hair', 'hair2'), COLORS[name]):
        out[key] = G.ao_multiply(G.image_material(key, base + '_color.png', base + '_normal.png', 0.34, tint=c, normal_strength=0.8, **{'Anisotropic': 0.7, 'Specular IOR Level': 0.6}))
    return out
