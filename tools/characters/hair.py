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
            if K.hairline(c[None])[0] > -0.05:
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
        ok = (K.hairline(p0) > 0.0) & where(p0)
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

    def grow(self, p, d0, field, length, segs=12, lift=0.25, stiff=0.55, lift_end=None, hug=0.7, hug_to=1.0, low=-1.15):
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
        col = col * rng.uniform(0.82, 1.0)
    return pts, f, uv, col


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

def vivienne(hd):
    """Long brushed-out waves from a deep side part, one side swept back, the other falling forward."""
    rng, R = hd.rng, hd.r
    part = 0.30  # her right
    lam, amp = 1.15, 0.15
    out = []

    def build(n, lo, hi, wid, lift, where, shade=(0.6, 1.0)):
        p0, q, nn = hd.roots(n, where)
        for a, p, m in zip(p0, q, nn):
            h = hd.h(p)
            right = h[0] > part
            s = 1.0 if right else -1.0
            back = np.clip((h[2] + 0.30) * 1.1, 0, 1)
            L = R * rng.uniform(lo, hi)
            jit = rng.normal(0, 0.05)

            def field(x, t):
                over = np.clip((x[1] - 0.05) * 1.3, 0, 1)
                # Off the part: lift, then round the skull; the heavy side sweeps across the brow and down.
                top = np.array([s * 1.2, 0.15, 0.55 * back + (0.35 if right else 0.02) + 0.2 * np.clip(x[2], 0, 1)])
                y = x[1]
                wave = np.cos(2 * np.pi * (y / lam + 0.10)) * amp * 2 * np.pi / lam * np.clip(0.55 - y, 0, 1)
                pull = -np.clip(abs(x[0]) - 1.12, 0, 1) * np.sign(x[0]) * 1.6
                fwd = (0.55 if right else -0.10) * (1 - back) * np.clip(1.2 + y, 0, 1)
                if not right and y < -1.05:
                    fwd = -0.35 * (1 - back)
                down = np.array([s * wave * 0.8 + pull + jit, -1.0, fwd - 0.22 * wave * (1 - 0.5 * back)])
                return top * over + down * (1 - over)

            path = hd.grow(p, unit(m * 0.9 + np.array([s * 0.8, 0.35, 0.1 + 0.5 * back])), field, L, 20, lift[0] * R, 0.35, lift[1] * R, hug=0.55, hug_to=0.62)
            o = path - hd.c
            o[:, 1] *= 0.2
            out.append(lock(path, wid * R * rng.uniform(0.75, 1.25), 0.22, 4, 3.4, o, seg=24, rng=rng, shade=shade))

    build(130, 3.1, 3.6, 0.150, (0.06, 0.14), lambda p: p[:, 1] > 6.5, (0.35, 0.7))
    build(210, 3.0, 3.7, 0.115, (0.12, 0.24), lambda p: p[:, 1] > 7.0)
    build(130, 2.7, 3.5, 0.050, (0.16, 0.30), lambda p: p[:, 1] > 7.2)
    return [collect('hair', out)]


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


def _swept(hd, n, where, flow, lengths, wid, lift, segs=12, taper=2.6, shade=(0.6, 1.0), thick=0.22, start=0.7, front=0.0, stiff=0.4, hug=0.7):
    """Combed hair. `front` lifts locks rooted at the hairline over the ones behind them."""
    rng, R = hd.rng, hd.r
    out = []
    p0, q, nn = hd.roots(n, where)
    for a, p, m in zip(p0, q, nn):
        h = hd.h(p)
        L = R * rng.uniform(*lengths)
        k = 1 + front * np.clip(-h[2] * 1.1 + 0.1, 0, 1)
        jit = rng.normal(0, 0.06, 3)
        path = hd.grow(p, unit(m * start + np.asarray(flow(h, 0.0))), lambda x, t: np.asarray(flow(x, t)) + jit, L, segs, lift[0] * R * k, stiff, lift[1] * R, hug=hug)
        out.append(lock(path, wid * R * rng.uniform(0.6, 1.3), thick, 4, taper, path - hd.c, seg=segs + 4, rng=rng, shade=shade))
    return out


def lou(hd):
    """Combed straight back with height at the front, silver at the temples."""

    def flow(x, t):
        front = np.clip(-x[2] * 1.3, 0, 1)
        return np.array([x[0] * 0.10, 0.9 * front * (1 - 1.6 * t) - 0.9 * np.clip(x[2] - 0.1, 0, 1), 1.0])

    side = lambda x, t: np.array([x[0] * 0.02, -0.25 - 0.9 * np.clip(x[2] - 0.1, 0, 1), 1.0])
    temple = lambda p: (p[:, 1] <= 7.80) & (p[:, 1] > 7.0) & (p[:, 2] > 0.0)
    a = _swept(hd, 90, lambda p: p[:, 1] > 7.7, flow, (1.6, 2.1), 0.150, (0.07, 0.07), 14, shade=(0.4, 0.75))
    a += _swept(hd, 240, lambda p: p[:, 1] > 7.80, flow, (1.7, 2.4), 0.085, (0.13, 0.08), 16, front=1.3)
    a += _swept(hd, 90, lambda p: (p[:, 1] > 7.85) & (p[:, 2] > 0.6), flow, (1.6, 2.2), 0.045, (0.17, 0.11), 16, front=1.2)
    a += _swept(hd, 200, lambda p: (p[:, 1] <= 7.86) & ~temple(p), side, (0.55, 0.85), 0.070, (0.035, 0.03), 8)
    c = _swept(hd, 190, temple, side, (0.60, 0.95), 0.055, (0.035, 0.04), 9, shade=(0.8, 1.0))
    return [collect('hair', a), collect('hair_temples', c, 'hair2')]


def percival(hd):
    """Platinum, swept over from a side part and long enough to brush his collar."""

    def flow(x, t):
        front = np.clip(-x[2] * 1.3, 0, 1)
        return np.array([0.60 * front * (1 - t) + 0.10 * x[0] + 0.10 * np.sin(5 * x[2]), 1.05 * front * (1 - 1.7 * t) - 0.9 * np.clip(x[2], 0, 1) - 0.2 * t, 0.95])

    def side(x, t):
        return np.array([0.06 * np.sign(x[0]) * np.sin(7 * x[1]), -0.40 - 1.2 * np.clip(x[2] + 0.05, 0, 1), 1.0 - 0.9 * np.clip(x[2] - 0.35, 0, 1) + 0.3 * np.sin(6 * x[1])])

    a = _swept(hd, 100, lambda p: p[:, 1] > 7.0, flow, (1.6, 2.2), 0.150, (0.07, 0.07), 14, shade=(0.45, 0.8))
    a += _swept(hd, 250, lambda p: p[:, 1] > 7.80, flow, (2.0, 2.8), 0.080, (0.14, 0.10), 18, front=1.7)
    a += _swept(hd, 110, lambda p: (p[:, 1] > 7.85) & (p[:, 2] > 0.55), flow, (1.9, 2.6), 0.042, (0.18, 0.14), 18, front=1.6)
    a += _swept(hd, 260, lambda p: p[:, 1] <= 7.90, side, (0.95, 1.45), 0.075, (0.05, 0.08), 12)
    return [collect('hair', a)]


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
            core = spline(core, 34)
            tan, S, U = frames(core)
            t = np.linspace(0, 1, 34)
            turns = L / (R * rng.uniform(0.36, 0.50))
            rr = R * rad * rng.uniform(0.75, 1.3) * np.clip(t * 5, 0.05, 1) * (1 - 0.25 * t)
            a_ = rng.uniform(0, 6.28) + t * turns * 2 * np.pi * rng.choice([-1, 1])
            path = core + (np.cos(a_)[:, None] * S + np.sin(a_)[:, None] * U) * rr[:, None]
            out.append(lock(path, w * R * rng.uniform(0.8, 1.2), 0.42, 4, 4.0, None, seg=34, rng=rng, shade=shade))

    add(150, lambda p: p[:, 1] > 6.6, (1.5, 2.1), 0.085, 0.080, 0.16)
    add(120, lambda p: p[:, 1] > 7.55, (1.2, 1.8), 0.080, 0.070, 0.30)
    add(60, lambda p: (K.hairline(p) < 0.30) & (p[:, 2] > 0.55), (0.9, 1.5), 0.070, 0.060, 0.12, fwd=0.7)
    under = _swept(hd, 130, lambda p: p[:, 1] > 6.5, lambda x, t: np.array([x[0] * 0.3, 0.3 - 0.8 * t, 0.7]), (0.6, 0.9), 0.15, (0.06, 0.10), 8, shade=(0.3, 0.5))
    return [collect('hair', under + out)]


def agatha(hd):
    """A lilac sixties beehive: smooth sections wound up into a tall, slightly tilted dome."""
    rng, R = hd.rng, hd.r
    out = []
    H_ = 1.15  # how far the hive rises above the skull, in head radii

    def hive(a, y):
        """Radius of the dome at height y (0 at brow level, 1 at the tip)."""
        prof = np.interp(y, [0, 0.12, 0.3, 0.5, 0.7, 0.85, 0.95, 1.0], [1.02, 1.09, 1.13, 1.09, 0.93, 0.68, 0.38, 0.02])
        return prof

    base, tip = -0.05, 1.0 + H_
    n = 88
    for ring, (y0, cnt, w) in enumerate([(0.00, 46, 0.150), (0.22, 40, 0.155), (0.45, 32, 0.150), (0.66, 22, 0.135)]):
        for k in range(cnt):
            a0 = 2 * np.pi * (k + rng.uniform(-0.2, 0.2)) / cnt
            t = np.linspace(0, 1, 16)
            y = y0 + t * rng.uniform(0.34, 0.42)
            y = np.minimum(y, 1.0)
            a = a0 + t * (0.95 + 0.25 * ring)
            r = np.array([hive(b, c) for b, c in zip(a, y)]) * (0.985 + 0.035 * np.sin(np.pi * t)) + 0.02 * rng.random()
            yy = base + (tip - base) * y
            tilt = 0.30 * np.clip(yy - 0.6, 0, 3)
            P_ = hd.c + R * np.stack([np.sin(a) * r * 0.90, yy, -np.cos(a) * r * 0.98 + tilt * 0.55 + 0.05], 1)
            # The first ring starts at the hairline: lift it off the forehead and tuck it in behind the ears.
            o = np.stack([np.sin(a), np.zeros(16), -np.cos(a)], 1)
            out.append(lock(P_, w * R * rng.uniform(0.9, 1.15), 0.30, 6, 5.0, o, seg=16, rng=rng, shade=(0.7, 1.0), root=0.8))

    def up(x, t):
        # Up and back off the face, turning into the dome.
        return np.array([0.35 - 0.30 * x[0], 1.0, 0.45 - 0.35 * np.clip(x[2], 0, 1)])

    # From the hairline up into the dome.
    for cnt, wid, lift in ((190, 0.095, 0.05), (110, 0.050, 0.09)):
        p0, q, nn = hd.roots(cnt, lambda p: K.hairline(p) < 0.34)
        for a, p, m in zip(p0, q, nn):
            L = R * rng.uniform(0.85, 1.15)
            path = hd.grow(p, unit(m * 0.4 + np.array([0, 0.9, 0.3])), up, L, 10, lift * R, 0.4, 0.17 * R, hug=0.8)
            out.append(lock(path, wid * R * rng.uniform(0.8, 1.25), 0.24, 4, 5.0, path - hd.c, seg=13, rng=rng, shade=(0.75, 1.0)))
    # Two loose tendrils by the ears.
    for s in (1, -1):
        for k in range(3):
            p0_, q_, n_ = hd.roots(1, lambda p, s=s: (np.sign(p[:, 0]) == -s) & (p[:, 1] < 7.42) & (p[:, 1] > 7.12) & (p[:, 2] > 0.45))
            if len(q_):
                t = np.linspace(0, 1, 30)
                st = q_[0] + n_[0] * 0.05 * R
                core = st + np.stack([np.sign(st[0]) * 0.10 * R * np.sin(t * 3), -t * R * 1.25, -0.05 * R * t], 1)
                a_ = t * 2 * np.pi * 2.2 + k
                path = core + np.stack([np.cos(a_), 0 * t, np.sin(a_)], 1) * (R * 0.07 * np.clip(t * 4, 0, 1))[:, None]
                out.append(lock(path, 0.035 * R, 0.5, 5, 4.0, None, seg=30, rng=rng))
    return [collect('hair', out)]


STYLES = dict(vivienne=vivienne, jet=jet, lou=lou, percival=percival, ida=ida, agatha=agatha)
COLORS = dict(vivienne=('#1b1013', '#1b1013'), jet=('#e8cf8a', '#2a1a12'), lou=('#2a1d17', '#a9a7a6'), percival=('#dcd8d2', '#b8b4b0'), ida=('#b84a1a', '#8a3412'), agatha=('#b9a4e0', '#a48dd0'))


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
