"""Hair as film and games build it: strips laid in order like shingles, each strip a sheaf of strands that the shader
cuts out one by one, with thinner strips straying from it and single hairs that got away. Beards are made of the
same strips, rooted on the face, and move with the jaw.

A strip's texture coordinates run across it and from root to tip. Its vertex colour holds shade, a number of its
own (so no two strips have the same strands) and how many strands it is wide."""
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


def lock(path, width, thick=0.24, sides=4, taper=2.4, out=None, root=0.55, seg=None, twist=0.0, shade=(0.55, 1.0), rng=None, loose=2, stray=1.0, belly=0.6, cols=5):
    """One lock: a curved strip and a few thinner ones that stray from it. `taper` above 20 is a blunt cut."""
    rng = rng if rng is not None else np.random.default_rng(3)
    m = seg or max(8, len(path) + 3)
    P = spline(path, m)
    t = np.linspace(0, 1, m)
    blunt = taper > 20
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
    tw = twist * t[:, None]
    S, U = S * np.cos(tw) + U * np.sin(tw), U * np.cos(tw) - S * np.sin(tw)
    V, F, T_, C_, off = [], [], [], [], 0

    def strip(x0, half, lift, cols, wander, end, dark):
        nonlocal off
        w = width * half * (root + (1 - root) * np.clip(t * 4.5, 0, 1)) * (1 if blunt else (1 - 0.55 * t ** max(1.2, taper * 0.6)))
        a, b = rng.uniform(0, 6.28, 2)
        mid = P + S * (x0 * width * np.clip(t * 3, 0.35, 1) + wander * width * np.sin(a + t * rng.uniform(2.5, 5.0)) * t)[:, None] + U * (lift * width + 0.5 * wander * width * np.sin(b + t * 4.0) * t)[:, None]
        if end > 1:  # a little longer than the lock
            mid = mid + tan * ((end - 1) * np.linalg.norm(P[-1] - P[0]) * t**2)[:, None]
        q = np.linspace(-1, 1, cols)
        body_ = np.sqrt(np.clip(1 - (x0 + q * half) ** 2 * 0.75, 0.05, 1))
        G = mid[:, None] + S[:, None] * q[None, :, None] * w[:, None, None] + U[:, None] * (thick * width * (body_ - belly))[None, :, None]
        V.append(G.reshape(-1, 3))
        for i in range(m - 1):
            for k in range(cols - 1):
                c0 = off + i * cols + k
                F.append((c0, c0 + 1, c0 + cols + 1, c0 + cols))
        T_.append(np.stack([np.tile(np.linspace(0, 1, cols), m), np.repeat(t * (0.70 if blunt else 1.0), cols)], 1))
        sh = (shade[0] + (shade[1] - shade[0]) * np.clip(t * 2.2, 0, 1)) * dark
        n = np.clip(width * half * 2 * 14, 1.5, 63) / 64
        C_.append(np.stack([np.repeat(sh, cols), np.full(m * cols, rng.integers(0, 256) / 255), np.full(m * cols, n)], 1))
        off += m * cols

    strip(0.0, 1.0, 0.0, cols, 0.0, 1.0, 0.86)
    for k in range(loose):
        h = rng.uniform(0.34, 0.60)
        strip(rng.uniform(-1, 1) * (1.05 - h), h, rng.uniform(0.05, 0.20), 3, 0.10 * stray, rng.uniform(0.98, 1.05), rng.uniform(0.95, 1.08))
    v = np.concatenate(V)
    return v, F, np.concatenate(T_), np.clip(np.concatenate(C_), 0, 1)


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

def lay(hd, pts, wid, thick=0.34, taper=3.0, lift=0.08, shade=(0.62, 1.0), seg=22, sides=6, root=0.7, jitter=0.0, center=None, loose=2, stray=1.0, **kw):
    """One lock through control points in head units, `wid` head radii to either side of its middle."""
    P = guide(hd, pts, jitter, lift=lift, seg=seg, **kw)
    o = (P - (hd.c if center is None else center)) * [1, 0.25, 1]
    return lock(P, hd.r * wid, thick, sides, taper, o, root=root, seg=seg, rng=hd.rng, shade=shade, loose=loose, stray=stray)


def mane(hd, n, where, field, length, wid, lift, segs=22, end=None, wave=0.0, turns=1.6, phase=None, thick=0.34, taper=2.4, shade=(0.42, 1.0), within=None, stiff=0.42, hug=0.8, low=-1.0, loose=2, stray=1.2, rise=0.5, jitter=0.0, skip=None, edge=0):
    """A strip from every part of the scalp, combed along `field(h, t)` (head units), the lowest laid first. `edge` more
    grow in a close row along the hairline, where everybody looks."""
    rng, R = hd.rng, hd.r
    p0, q, nn = hd.roots(n, where)
    if edge:
        more = hd.roots(edge, lambda p: where(p) & (K.hairline(p, hd.low) < 0.11) & (p[:, 2] > 0.35), spread=40)
        p0, q, nn = (np.concatenate(x) for x in zip((p0, q, nn), more))
    out = []
    for k in np.argsort(hd.h(q)[:, 1] - 0.4 * hd.h(q)[:, 2]):
        h = hd.h(q[k])
        f0 = unit(np.asarray(field(h, 0.0), float) + rng.normal(0, jitter, 3))
        up = 0.55 + 0.45 * np.clip(h[1] + 0.4, 0, 1.3)
        L = (length(h) if callable(length) else length) * R * rng.uniform(0.93, 1.07)
        P = hd.grow(q[k], unit(nn[k] * rise + f0), lambda x, t: np.asarray(field(x, t), float), L, segs, lift=lift * R * up * rng.uniform(0.75, 1.25), stiff=stiff, hug=hug, low=low, within=within)
        if end is not None:  # cut to a line
            y = hd.h(P)[:, 1]
            stop = np.nonzero(y < end(h) + rng.normal(0, 0.035))[0]
            if len(stop) and stop[0] > 4:
                P = P[: stop[0] + 1]
        if skip is not None and skip(hd.h(P)):
            continue
        P = spline(P, segs)
        if wave:
            tan, S, U = frames(P)
            o = P - hd.c
            o /= np.maximum(np.linalg.norm(o, axis=1, keepdims=True), 1e-9)
            sd = np.cross(tan, o)
            sd /= np.maximum(np.linalg.norm(sd, axis=1, keepdims=True), 1e-9)
            s_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))] / R
            a = (phase(h) if phase else rng.uniform(0, 6.28)) + 6.28 * s_ / turns
            g = np.clip(s_ / 0.5, 0, 1)
            P = P + (sd * np.sin(a)[:, None] + o * 0.45 * np.cos(a)[:, None]) * (wave * R * g)[:, None]
            for i in range(2, len(P)):
                P[i], _ = hd.clear(P[i], 0.03 * R)
        out.append(lock(P, (wid(h) if callable(wid) else wid) * R * rng.uniform(0.85, 1.15), thick, 5, taper, P - hd.c, root=0.75, seg=segs, rng=rng, shade=shade, loose=loose if lift > 0.1 else 1, stray=stray, cols=3))
    return out


def zara(hd):
    """Bleached almost white and grown long on top, thrown over to one side; the sides are clippered (painted on the scalp)."""
    def top(p):
        return (p[:, 1] > 7.72 + 0.10 * np.clip(p[:, 2], -1, 0.6)) & (p[:, 0] < 0.46) & (p[:, 0] > -0.66) & (p[:, 2] > -0.75)

    def field(h, t):  # over the top to her left, a little forward, then down
        over = np.clip((h[0] + 1.02) / 0.5, 0, 1)
        return (-1.0 * over - 0.10, 0.50 * over * (t < 0.25) - 1.25 * (1 - over) - 0.10, -0.42 * over * np.clip(0.3 - h[2], 0, 1) - 0.05)

    out = []
    for n, lift, shade, wid in ((60, 0.09, (0.30, 0.80), 0.185), (70, 0.17, (0.38, 1.0), 0.165)):
        out += mane(hd, n, top, field, lambda h: 1.55 + 0.55 * np.clip(h[0] + 0.5, 0, 1) + 0.35 * np.clip(-h[2], 0, 1), wid, lift, 20, wave=0.035, turns=1.5, shade=shade, within=1.22, stiff=0.5, rise=0.9, jitter=0.10, stray=1.6, taper=2.0)
    return [collect('hair', out + astray(hd, out, 60))]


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
    return [collect('hair', main + astray(hd, main, 36)), collect('hair_streak', streak, 'hair2')]


def vik(hd):
    """Thick, dark and going its own way since about 1998: loose curls standing off his head, and a white streak from the brow."""
    rng, R = hd.rng, hd.r
    dark, white = [], []
    for n, wid, lens, shade in ((130, 0.115, (0.40, 0.62), (0.30, 0.66)), (190, 0.088, (0.62, 0.98), (0.44, 1.0))):
        p0, q, nn = hd.roots(n, lambda p: (p[:, 1] > 6.75) & ((p[:, 1] > 7.3) | (p[:, 2] < 0.55)))
        for a, p, m in zip(p0, q, nn):
            h = hd.h(p)
            low = np.clip((0.35 - h[1]) / 1.2, 0, 1)
            side = np.sign(h[0] - 0.12) if abs(h[0] - 0.12) > 0.05 else 1.0
            front = np.clip(-h[2] - 0.35, 0, 1)
            d = unit([h[0] * 1.0 + side * 0.25, 0.50 + 0.30 * h[1] - 0.8 * low, h[2] * 0.75 + 0.35 * front + 0.10])
            d = unit(d + rng.normal(0, 0.20, 3))
            L = R * rng.uniform(*lens) * (1.0 - 0.30 * low)
            seg = 14
            t = np.linspace(0, 1, seg)[:, None]
            sag = np.array([side * 0.10, -0.60 - 0.25 * low, 0.10]) * L
            path = p - m * 0.03 * R + (m * 0.24 + d * 0.80) * t * L + sag * t**2.2
            ax = unit(np.cross(d, rng.normal(0, 1, 3)))
            ay = np.cross(d, ax)
            turn, ph = rng.uniform(1.2, 2.3), rng.uniform(0, 6.28)
            curl = 0.095 * R * np.clip(t * 2.2, 0, 1) * (0.8 + 0.5 * t)
            path = path + (ax * np.cos(ph + turn * 6.28 * t) + ay * np.sin(ph + turn * 6.28 * t)) * curl
            for k in range(1, seg):
                path[k], _ = hd.clear(path[k], 0.04 * R)
            hp = hd.h(path)
            if ((hp[:, 2] < -1.15) & (hp[:, 1] < 0.50)).any():  # nothing hangs in his eyes
                continue
            grey = 0.08 < h[0] < 0.42 and h[2] < -0.20 and h[1] > 0.30
            item = lock(path, wid * R * rng.uniform(0.8, 1.2) * (0.55 if grey else 1.0), 0.55, 5, 1.6, path - hd.c, root=0.8, seg=seg, rng=rng, shade=shade, loose=3 if grey else 1, stray=3.0 if grey else 2.0, cols=3)
            (white if grey else dark).append(item)
    return [collect('hair', dark + astray(hd, dark, 120, 0.16)), collect('hair_bolt', white, 'hair2')]


def odile(hd):
    """Silver, parted on one side, set in soft waves and drawn back into a low knot."""
    part, R = 0.42, hd.r
    knot = np.array([0.0, -0.98, 1.30])

    def field(h, t):  # away from the part, round the head, then to the nape
        s = 1.0 if h[0] > part else -1.0
        front = np.clip((-h[2] - 0.40) / 0.35, 0, 1) * np.clip((h[1] + 0.10) / 0.25, 0, 1) * np.clip(2.0 - 2.2 * abs(h[0]), 0, 1)
        top = max(np.clip((h[1] - 0.30) / 0.55, 0, 1) * np.clip(1.1 - abs(h[0]) / 1.1, 0, 1), front)
        to = unit(knot - h)
        away = np.array([s * 1.0, -0.10 + 0.30 * front, 0.10 + 0.25 * front])
        down = np.array([s * 0.10, -0.85, 0.55]) if h[1] > -0.35 else np.array([-s * 0.25, -0.35, 1.0])
        k = np.clip(0.9 - np.linalg.norm(knot - h), 0, 1)
        return (away * top + down * (1 - top)) * (1 - k) + to * k

    out = []
    for n, edge, lift, shade, wid in ((66, 26, 0.05, (0.46, 0.80), 0.20), (72, 34, 0.11, (0.56, 1.0), 0.185)):
        out += mane(hd, n, lambda p: p[:, 1] > 6.75, field, lambda h: 2.1 + 0.5 * np.clip(-h[2], 0, 1) + 0.3 * np.clip(h[1], 0, 1), wid, lift, 21, wave=0.085, turns=0.92, phase=lambda h: 1.4 * h[2] + 0.6 * h[1], shade=shade, within=1.20, stiff=0.5, rise=0.6, stray=0.8, taper=3.0, edge=edge, skip=lambda q: ((q[:, 2] < -0.95) & (q[:, 1] < -0.05) & (np.abs(q[:, 0]) < 0.80)).any())
    for k in range(9):  # the wave that dips over the brow on the full side
        d = k / 8
        pts = [(part + 0.02, 0.86 - 0.20 * (1 - d), -0.84 + 0.16 * d), (0.10, 0.80 + 0.12 * d, -1.18 + 0.26 * d), (-0.36, 0.56 + 0.20 * d, -1.30 + 0.24 * d), (-0.78, 0.26 + 0.24 * d, -1.18 + 0.20 * d), (-1.02, -0.06 + 0.16 * d, -0.88 + 0.16 * d), (-1.12, -0.46 + 0.10 * d, -0.50 + 0.14 * d), (-1.08, -0.74, 0.05 + 0.10 * d)]
        out.append(lay(hd, pts, 0.120, 0.40, 5.0, 0.07 + 0.05 * d, (0.60, 1.0), seg=20, wave=0.05, turns=2.2, start=0.05, loose=1))
        pts = [(part + 0.02, 0.86 - 0.20 * (1 - d), -0.84 + 0.16 * d), (0.70, 0.58 + 0.16 * d, -1.02 + 0.18 * d), (0.94, 0.20 + 0.16 * d, -0.88 + 0.16 * d), (1.08, -0.26 + 0.10 * d, -0.56 + 0.14 * d), (1.08, -0.68, -0.02 + 0.10 * d)]
        out.append(lay(hd, pts, 0.105, 0.40, 5.0, 0.07 + 0.05 * d, (0.60, 1.0), seg=16, wave=0.04, turns=1.8, start=0.05, loose=1))
    c = hd.c + knot * R  # the knot: strips wound round and round
    for k in range(26):
        a = hd.rng.uniform(0, 6.28)
        t = np.linspace(0, 1, 18)
        tilt = hd.rng.normal(0, 0.5)
        r = 0.40 * hd.rng.uniform(0.70, 1.0)
        an = a + t * 4.4
        P = np.stack([np.cos(an) * r * 1.15, np.sin(an) * r * 0.92, 0.10 + np.sqrt(np.clip(0.46**2 - (r * 0.95) ** 2, 0.004, 1)) * np.cos(an * 0.5 + tilt) * 0.8 + 0.12], 1)
        out.append(lock(c + P * R, 0.105 * R, 0.5, 5, 6.0, P, root=0.9, seg=18, rng=hd.rng, shade=(0.55, 1.0), loose=1, stray=0.8))
    # A small star of diamonds over the ear.
    from parts import ellipsoid
    c = hd.c + np.array([1.12, 0.02, -0.52]) * R
    pin = []
    for k in range(8):
        a = k * np.pi / 4
        L = 0.17 if k % 2 == 0 else 0.10
        v, f, uv = ellipsoid((0, 0, 0), (0.024 * R, L * R * 0.5, 0.020 * R), 6, 4)
        v = v + [0, L * R * 0.5, 0]
        v = np.stack([v[:, 0], v[:, 1] * np.cos(a) - v[:, 2] * np.sin(a), v[:, 1] * np.sin(a) + v[:, 2] * np.cos(a)], 1)
        pin.append((v + c, f, uv, np.ones(len(v))))
    return [collect('hair', out + astray(hd, out, 40)), collect('pin', pin, 'gem')]


def lucien(hd):
    """Dark and heavy, thrown back from the brow, waved, and long enough to touch his collar."""
    def field(h, t):
        back = np.clip((h[2] + 0.25) / 0.9, 0, 1)
        front = np.clip((-h[2] - 0.35) / 0.35, 0, 1)  # over the brow everything still goes up and back
        up = np.clip((h[1] - 0.15 + 0.38 * front * np.clip(1.6 - 1.6 * abs(h[0]), 0, 1)) / 0.45, 0, 1) * (1 - back)
        s = np.sign(h[0]) if abs(h[0]) > 0.04 else 1.0
        lift = 0.85 * front * np.clip(1.15 - h[1], 0, 1)
        over = np.array([h[0] * 0.75 + s * 0.18, 0.05 + lift, 1.0])
        fall = np.array([s * 0.10 - 0.16 * h[0] * (h[1] < -0.7), -1.0, 0.42 * (1 - back) * (h[1] > -0.6)])
        return over * up + fall * (1 - up)

    out = []
    for n, edge, lift, shade, wid in ((72, 26, 0.07, (0.40, 0.78), 0.200), (84, 34, 0.15, (0.50, 1.0), 0.180)):
        out += mane(hd, n, lambda p: p[:, 1] > 6.75, field, lambda h: 3.6 - 0.9 * np.clip(-h[1] + 0.2, 0, 1), wid, lift, 20, end=lambda h: -1.85 - 0.25 * np.clip(h[2], 0, 1), wave=0.075, turns=1.35, phase=lambda h: 2.2 * h[0] + 1.2 * h[2] + hd.rng.normal(0, 0.5), shade=shade, within=1.26, stiff=0.5, rise=0.7, stray=1.3, taper=2.0, edge=edge, skip=lambda q: ((q[:, 2] < -0.9) & (q[:, 1] < -0.02)).any())
    pts = [(0.14, 0.72, -0.98), (-0.10, 0.84, -1.24), (-0.42, 0.56, -1.40), (-0.62, 0.10, -1.32), (-0.70, -0.38, -1.18), (-0.64, -0.78, -1.14)]  # one strand that will not be told
    out.append(lay(hd, pts, 0.050, 0.5, 1.8, 0.10, (0.85, 1.0), seg=24, wave=0.03, turns=1.2, stray=2.0))
    return [collect('hair', out + astray(hd, out, 70)), van_dyke(hd)]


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
        P.append(a[2] + a[3] * R * (0.012 if k == 0 else lift))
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
    item = lock(path, wid * R, thick, 6, taper, out, root=0.9, seg=seg, rng=hd.rng, shade=shade, loose=2, stray=1.3, belly=0.30)
    near = np.minimum(np.round(item[2][:, 1] * (len(P) - 1)).astype(int), len(P) - 1)
    return item, np.array(ids)[near], np.array(ws)[near]


def bearded(hd, name, whiskers, mat='hair'):
    p = collect(name, [w[0] for w in whiskers], mat)
    p.morphs = hd.b.follow(np.concatenate([w[1] for w in whiskers]), np.concatenate([w[2] for w in whiskers]))
    return p


def bristle(hd, name, spots, n, length, flow, width=0.0016, lift=0.35, mat='hair'):
    """Short hairs one by one. `spots(rng)` gives a place on the neutral face, `flow(x, y)` which way they lie there."""
    b, rng = hd.b, hd.rng
    sc = float(np.mean(b.k)) * 5.0
    v, f, uv, col, ids, ws, off = [], [], [], [], [], [], 0
    for _ in range(n):
        x, y = spots(rng)
        d = np.asarray(flow(x, y), float) + rng.normal(0, 0.22, 2)
        d /= np.linalg.norm(d)
        L = length * rng.uniform(0.6, 1.15)
        a0 = b.anchor(x, y)
        pts = []
        for q in (0.0, 0.35, 0.70, 1.0):
            a = b.anchor(x + d[0] * L * q, y + d[1] * L * q)
            pts.append(a[2] + a[3] * sc * L * lift * q)
        pts = np.array(pts)
        side = np.cross(pts[-1] - pts[0], a0[3])
        side /= max(np.linalg.norm(side), 1e-9)
        w = sc * width * rng.uniform(0.7, 1.2) * np.array([1, 0.9, 0.7, 0.25])[:, None]
        V = np.concatenate([pts - side * w, pts + side * w])
        v.append(V)
        f += [(off + i, off + i + 1, off + 4 + i + 1, off + 4 + i) for i in range(3)]
        uv.append(np.stack([np.repeat([0.30, 0.70], 4), np.tile([0.0, 0.2, 0.4, 0.6], 2)], 1))
        col.append(np.stack([np.tile([0.7, 0.85, 1, 1], 2) * rng.uniform(0.8, 1.05), np.full(8, rng.random()), np.full(8, 0.0)], 1))
        ids += [a0[0]] * 8
        ws += [a0[1]] * 8
        off += 8
    p = Part(name, np.concatenate(v), f, mat, np.concatenate(uv), bone='head', color=np.concatenate(col))
    p.morphs = b.follow(np.array(ids), np.array(ws))
    return p


def van_dyke(hd):
    """Lucien's: a trimmed moustache, a patch under the lip and a short pointed chin beard."""
    def spots(rng):
        while True:
            k = rng.random()
            if k < 0.45:
                x = rng.uniform(-0.30, 0.30)
                y = 6.765 - 0.42 * max(0, abs(x) - 0.10) + rng.uniform(-0.035, 0.035)
            elif k < 0.53:
                x, y = rng.normal(0, 0.035), rng.uniform(6.42, 6.50)
            else:
                x, y = rng.normal(0, 0.12), rng.uniform(6.22, 6.42)
                if abs(x) > 0.25 - 0.4 * abs(y - 6.34):
                    continue
            return x, y

    def flow(x, y):
        return (np.sign(x) * (0.9 if y > 6.6 else 0.12), -0.8 if y > 6.6 else -1.0)

    return bristle(hd, 'goatee', spots, 720, 0.075, flow, 0.0017, 0.30)


def brick(hd):
    """Not a hair on his head; all of it moved to the beard, thick and full to the top of his chest."""
    rng = hd.rng
    hairs = []
    # From the ears down to the chin, each row lapping over the one below it, so the lowest go on first.
    rows = [(6.30, 0.00, 0.30, 1.02), (6.38, 0.00, 0.44, 0.98), (6.46, 0.14, 0.56, 0.88), (6.55, 0.33, 0.64, 0.80), (6.65, 0.40, 0.70, 0.72), (6.75, 0.52, 0.74, 0.62), (6.84, 0.60, 0.765, 0.54), (6.93, 0.655, 0.785, 0.48), (7.01, 0.70, 0.795, 0.42), (7.09, 0.735, 0.80, 0.36), (7.16, 0.755, 0.80, 0.30)]
    for k, (y, x0, x1, L) in enumerate(rows):
        n = max(3, int(round((x1 - x0) / 0.050)) + 1)
        for s in (1, -1):
            for i in range(n):
                x = x0 + (x1 - x0) * (i + 0.5 * (k % 2)) / max(1, n - 1)
                if x > x1 + 0.03:
                    continue
                x = s * max(x + rng.normal(0, 0.012), 0.012)
                side = 1.4 * np.clip((abs(x) - 0.42) / 0.3, 0, 1)
                q = abs(x) / 0.8
                drop = np.array([-x * (0.42 + 0.25 * q) * L, -L * rng.uniform(0.80, 1.14), (0.20 * q - 0.10 * (1 - q)) * L])
                on = [(x, y), (x * 0.985, y - 0.045)] if y > 6.36 else [(x, y)]
                hairs.append(whisker(hd, on, drop, (0.070 + 0.070 * L) * rng.uniform(0.85, 1.15), 0.030 + 0.030 * (1 - q), (s * 0.05 * q, 0.0, -0.10 * (1 - q)), 1.5, 0.35, 15, (0.44, 0.96), side))
    # The moustache falls over the lip and out into the beard.
    for s in (1, -1):
        for k in range(9):
            u = k / 8
            x, y = s * (0.015 + 0.21 * u), 6.800 - 0.045 * u + rng.normal(0, 0.006)
            on = [(x, y), (x + s * (0.05 + 0.03 * u), y - 0.060), (x + s * (0.13 + 0.05 * u), y - 0.150 - 0.03 * u)]
            hairs.append(whisker(hd, on, (s * (0.12 + 0.05 * u), -0.16 - 0.12 * u, 0.03), 0.105, 0.085, (0, 0, -0.03), 1.6, 0.6, 14, (0.60, 1.0)))
    beard = bearded(hd, 'beard', hairs)

    def spots(r):  # where it thins out over the cheek
        y = r.uniform(6.62, 7.16)
        return r.choice([-1, 1]) * (np.interp(y, [6.62, 6.76, 6.88, 7.0, 7.16], [0.36, 0.50, 0.60, 0.68, 0.73]) + r.normal(0, 0.030)), y

    return [beard, bristle(hd, 'beard_edge', spots, 520, 0.085, lambda x, y: (-np.sign(x) * 0.15, -1.0), 0.0018, 0.30)]


def astray(hd, locks, n, far=0.07):
    """Single hairs that left the lock they grew in."""
    out, rng, R = [], hd.rng, hd.r
    for i in rng.choice(len(locks), n):
        v, _, uv, col = locks[i]
        m = len(np.unique(uv[:, 1]))
        c = int(np.argmax(np.diff(uv[:, 0]) < 0)) + 1  # strips across
        base = v[: m * c].reshape(m, c, 3)[:, c // 2]
        k0 = rng.integers(0, max(1, m // 3))
        P = base[k0:]
        if len(P) < 5:
            continue
        t = np.linspace(0, 1, len(P))[:, None]
        o = P - hd.c
        o = o / np.maximum(np.linalg.norm(o, axis=1, keepdims=True), 1e-9)
        P = P + o * R * far * rng.uniform(0.3, 1.0) * np.sin(np.pi * np.clip(t * 0.9 + 0.05, 0, 1)) + rng.normal(0, far * R * 0.6, 3) * t**1.5
        P = spline(P[:: max(1, len(P) // 6)], 9)
        side = np.cross(np.gradient(P, axis=0), o[:9] if len(o) >= 9 else o[0])
        side /= np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-9)
        w = R * 0.0045 * np.linspace(1, 0.3, 9)[:, None]
        V = np.concatenate([P - side * w, P + side * w])
        f = [(a, a + 1, 9 + a + 1, 9 + a) for a in range(8)]
        out.append((V, f, np.stack([np.repeat([0.30, 0.70], 9), np.tile(np.linspace(0, 0.6, 9), 2)], 1), np.stack([np.full(18, 0.95), np.full(18, rng.random()), np.zeros(18)], 1)))
    return out


STYLES = dict(zara=zara, ruby=ruby, brick=brick, vik=vik, odile=odile, lucien=lucien)
COLORS = dict(zara=('#d9cdb4', '#b3a27c'), ruby=('#14100f', '#8e1420'), brick=('#8a4520', '#5e2c12'), vik=('#1b1513', '#6f6a64'), odile=('#b9b2a8', '#8f877c'), lucien=('#17110e', '#2a1e18'))


def build(name, body, rng):
    return STYLES[name](Head(body, rng))
