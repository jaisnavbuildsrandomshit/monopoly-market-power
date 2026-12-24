"""Skin: a texture layout that gives the face most of the pixels, and complexions painted in 3D space.

Every texel knows its place on the neutral MakeHuman body (`p`, in decimetres, facing +z), so freckles,
blush or a pen stroke are placed by anatomy and land in the same spot on every character, with no seams.
"""
import os

import numpy as np
from PIL import Image
from scipy import ndimage

import human as H

CACHE = os.path.join(os.path.dirname(__file__), '.cache')

# Where each UV island goes: (scale, x, y of its lower-left corner) in the new 0..1 square.
_PLACE = {'head': (1.45, 0.008, 0.014), 'body': (0.585, 0.545, 0.495), 'handL': (1.1, 0.545, 0.262), 'handR': (1.1, 0.77, 0.262), 'earL': (1.45, 0.545, 0.115), 'earR': (1.45, 0.65, 0.115), 'mouth': (1.1, 0.76, 0.1), 'footL': (0.35, 0.545, 0.02), 'footR': (0.35, 0.63, 0.02)}


def _islands():
    """Labels each body UV vertex with the island it belongs to."""
    _, uv, _, fuv, g = H.base_mesh()
    parent = np.arange(len(uv))

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    for f, gg in zip(fuv, g):
        if gg == 'body':
            r = find(f[0])
            for k in f[1:]:
                parent[find(k)] = r
    used = sorted({k for f, gg in zip(fuv, g) if gg == 'body' for k in f})
    root = {k: find(k) for k in used}
    out = {}
    for r in set(root.values()):
        ids = np.array([k for k in used if root[k] == r])
        c = (uv[ids].min(0) + uv[ids].max(0)) / 2
        w = np.ptp(uv[ids], 0)
        if w[0] < 0.004 or w[1] < 0.004:
            name = 'tiny'
        elif c[0] > 0.6 and c[1] > 0.2:
            name = 'head'
        elif c[1] > 0.5 and w[0] < 0.1:
            name = 'earL' if c[0] < 0.08 else 'earR'
        elif w[0] > 0.5:
            name = 'body'
        elif c[0] > 0.75:
            name = 'mouth'
        elif c[0] < 0.36:
            name = 'footL' if c[0] < 0.19 else 'footR'
        else:
            name = 'handL' if c[0] < 0.56 else 'handR'
        out.setdefault(name, []).append(ids)
    return {k: np.concatenate(v) for k, v in out.items()}


def _magnify(q, k=1.6):
    """A gentle fisheye on the head island: the face gets about 2.6 times the detail of the scalp."""
    d = q - np.array([0.848, 0.4835])
    e = d / np.stack([np.where(d[:, 0] < 0, 0.205, 0.142), np.full(len(d), 0.335)], 1)
    r = np.linalg.norm(e, axis=1)
    f = np.where(r < 1, (1 + k) / (1 + k * r), 1.0)
    return q - d + d * f[:, None]


def layout():
    """New UVs for the whole base mesh (only the body's islands move), and the island of each UV vertex."""
    uv = H.base_mesh()[1].copy()
    lab = np.array(['none'] * len(uv), dtype=object)
    for name, ids in _islands().items():
        if name not in _PLACE:
            uv[ids] = 0.99
            continue
        s, x, y = _PLACE[name]
        lo = uv[ids].min(0)
        q = _magnify(uv[ids]) if name == 'head' else uv[ids]
        uv[ids] = (q - lo) * s + [x, y]
        lab[ids] = name
    return uv, lab


class Texels:
    """Which body triangle covers each texel of an n×n texture, with barycentric weights."""

    def __init__(self, n):
        self.n = n
        path = os.path.join(CACHE, f'texels-{n}.npz')
        v, uv0, f, fuv, g = H.base_mesh()
        uv, _ = layout()
        tris, tuv = [], []
        for fc, fu, gg in zip(f, fuv, g):
            if gg == 'body':
                tris += [[fc[0], fc[1], fc[2]], [fc[0], fc[2], fc[3]]]
                tuv += [[fu[0], fu[1], fu[2]], [fu[0], fu[2], fu[3]]]
        self.tris, self.tuv = np.array(tris), np.array(tuv)
        if os.path.exists(path):
            d = np.load(path)
            self.tri, self.bary, self.cover = d['tri'], d['bary'], d['cover']
        else:
            self._raster(uv)
            os.makedirs(CACHE, exist_ok=True)
            np.savez_compressed(path, tri=self.tri, bary=self.bary, cover=self.cover)
        self.uv0 = self.at(uv0, uvs=True)
        self.p = self.at(v)
        # Size of a texel on the body (decimetres) along both axes, for physically scaled normals.
        size = []
        for axis in (1, 0):
            g = np.linalg.norm(np.gradient(self.p, axis=axis), axis=-1)
            size.append(ndimage.median_filter(np.clip(g, 2e-4, 0.05), 5))
        self.du, self.dv = size

    def _raster(self, uv):
        n = self.n
        tri = np.full((n, n), -1, np.int32)
        bary = np.zeros((n, n, 3), np.float32)
        P = uv[self.tuv] * n - 0.5
        for t, (a, b, c) in enumerate(P):
            x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int)
            x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int)
            x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, n - 1), min(y1, n - 1)
            if x1 < x0 or y1 < y0:
                continue
            det = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(det) < 1e-12:
                continue
            X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
            l0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / det
            l1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / det
            l2 = 1 - l0 - l1
            m = (l0 >= -0.02) & (l1 >= -0.02) & (l2 >= -0.02)
            yy, xx = Y[m], X[m]
            tri[yy, xx] = t
            bary[yy, xx] = np.stack([l0[m], l1[m], l2[m]], 1)
        cover = tri >= 0
        # Bleed every island outward so mip-maps never pick up background.
        idx = ndimage.distance_transform_edt(~cover, return_distances=False, return_indices=True)
        b = np.clip(bary[idx[0], idx[1]], 0, 1)
        self.tri, self.bary, self.cover = tri[idx[0], idx[1]], b / b.sum(-1, keepdims=True), cover

    def at(self, values, uvs=False):
        """Interpolates per-vertex values (or per-UV-vertex ones) to every texel. Row 0 is v = 0."""
        ids = (self.tuv if uvs else self.tris)[self.tri]
        vals = np.asarray(values, np.float32)
        out = 0
        for k in range(3):
            w = self.bary[..., k]
            x = vals[ids[..., k]]
            out = out + (x * w[..., None] if x.ndim == 3 else x * w)
        return out

    def mask(self, name):
        """One of the supplied CC0 UV masks, resampled into the new layout (0..1)."""
        im = np.asarray(Image.open(os.path.join(H.DATA, 'textures', f'mpfb_{name}.jpg')).convert('L'), np.float32) / 255
        h, w = im.shape
        return ndimage.map_coordinates(im, [(1 - self.uv0[..., 1]) * h - 0.5, self.uv0[..., 0] * w - 0.5], order=1, mode='nearest')


# ---------------------------------------------------------------------------
# Noise and brushes over points in space.
# ---------------------------------------------------------------------------

def _hash(ix, iy, iz, seed):
    h = (ix.astype(np.uint32) * np.uint32(374761393) + iy.astype(np.uint32) * np.uint32(668265263) + iz.astype(np.uint32) * np.uint32(2147483647) + np.uint32(seed * 1274126177 & 0xFFFFFFFF))
    h = (h ^ (h >> np.uint32(13))) * np.uint32(1274126177)
    h ^= h >> np.uint32(16)
    return h.astype(np.float32) / np.float32(4294967295)


def noise(p, freq, seed=0):
    """Smooth value noise in −1..1."""
    q = p * freq
    i = np.floor(q).astype(np.int64)
    f = (q - i).astype(np.float32)
    u = f * f * (3 - 2 * f)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (u[..., 0] if dx else 1 - u[..., 0]) * (u[..., 1] if dy else 1 - u[..., 1]) * (u[..., 2] if dz else 1 - u[..., 2])
                out = out + w * _hash(i[..., 0] + dx, i[..., 1] + dy, i[..., 2] + dz, seed)
    return out * 2 - 1


def fbm(p, freq, octaves=4, seed=0, gain=0.5):
    out, a, tot = 0, 1.0, 0.0
    for o in range(octaves):
        out = out + a * noise(p, freq * 2**o, seed + o * 17)
        tot += a
        a *= gain
    return out / tot


def cells(p, freq, seed=0):
    """Distance to the nearest scattered point, and a random value per point."""
    q = p * freq
    i = np.floor(q).astype(np.int64)
    best = np.full(q.shape[:-1], 9.0, np.float32)
    val = np.zeros(q.shape[:-1], np.float32)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                c = [i[..., k] + d for k, d in enumerate((dx, dy, dz))]
                pt = np.stack([c[k] + _hash(*c, seed + 31 * (k + 1)) for k in range(3)], -1)
                d = np.linalg.norm(q - pt, axis=-1).astype(np.float32)
                m = d < best
                best[m] = d[m]
                val[m] = _hash(*c, seed + 7)[m]
    return best, val


def spot(p, c, r, soft=1.0):
    """A soft round (or per-axis) brush: 1 at the centre, 0 past the radius; mirrored when c[0] is given as ±."""
    d = np.linalg.norm((p - np.asarray(c, np.float32)) / np.asarray(r, np.float32), axis=-1)
    t = np.clip((1 - d) / soft, 0, 1)
    return t * t * (3 - 2 * t)


def both(p, c, r, soft=1.0):
    q = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
    return spot(q, c, r, soft)


def stroke(p, pts, width, taper=True):
    """Distance-based line through points (a crease), 1 on the line."""
    out = np.zeros(p.shape[:-1], np.float32)
    pts = np.asarray(pts, np.float32)
    n = len(pts) - 1
    for k in range(n):
        a, b = pts[k], pts[k + 1]
        ab = b - a
        t = np.clip(((p - a) @ ab) / ab.dot(ab), 0, 1)
        d = np.linalg.norm(p - (a + t[..., None] * ab), axis=-1)
        s = (k + t) / n
        w = width * (np.sin(np.pi * np.clip(s, 0.02, 0.98)) ** 0.5 if taper else 1)
        out = np.maximum(out, np.exp(-((d / np.maximum(w, 1e-4)) ** 2)))
    return out


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def hexrgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255


def lin(c):
    c = np.asarray(c, np.float32)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def srgb(c):
    c = np.clip(np.asarray(c, np.float32), 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def normal_map(height, du, dv):
    """Tangent-space normals from a height field in decimetres, given the texel size."""
    gy, gx = np.gradient(height)
    n = np.stack([-gx / du, -gy / dv, np.ones_like(height)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


# ---------------------------------------------------------------------------
# Complexion.
# ---------------------------------------------------------------------------

_LINE = np.array([[0, 8.03], [22, 8.00], [38, 7.86], [50, 7.66], [57, 7.36], [66, 7.12], [76, 7.10], [82, 7.36], [100, 7.42], [112, 7.10], [128, 6.72], [150, 6.50], [180, 6.42]])


def hairline(p, low=0.0):
    """Height above the hairline on the neutral head (decimetres): positive where hair grows. `low` drops the front."""
    az = np.degrees(np.arctan2(np.abs(p[..., 0]), p[..., 2] - 0.35))
    return p[..., 1] - np.interp(az, _LINE[:, 0], _LINE[:, 1]) + low * smoothstep(58, 40, az)


def paint(T, c):
    """A complexion in flat shapes and pen strokes: returns colour (linear). Light and shadow are drawn by the game."""
    p = T.p
    ax = np.abs(p[..., 0])
    base = lin(hexrgb(c['skin']))
    head = p[..., 1] > 5.9
    hand = p[..., 1] < 2.75
    col = np.ones(p.shape, np.float32) * base
    # The pen: nearly black, with a little of the skin in it.
    ink = lin(hexrgb(c['ink'])) if c.get('ink') else base * 0.10 + 0.002

    def tint(mask, color, amount=1.0):
        nonlocal col
        m = np.clip(mask * amount, 0, 1)[..., None]
        col = col * (1 - m) + (lin(hexrgb(color)) if isinstance(color, str) else np.asarray(color, np.float32)) * m

    def cut(mask, at=0.5, soft_=0.10):
        """A brush with a clean edge."""
        return smoothstep(at - soft_, at + soft_, mask)

    def pen(pts, width, amount=1.0, mirror=True, taper=True, color=None):
        for s in (1, -1) if mirror else (1,):
            m = stroke(p, np.asarray(pts, np.float32) * [s, 1, 1], width, taper)
            tint(cut(m, 0.42, 0.20), ink if color is None else color, amount)

    # Blush: a flat stamp high on the cheeks, on the nose and the ears.
    b = c.get('blush', 0.6)
    flush = lin(hexrgb(c.get('blush_color', '#d06a50')))
    tint(cut(both(p, [0.47, 7.00, 1.25], [0.30, 0.22, 0.5]), 0.42, 0.34), flush, 0.36 * b)
    if c.get('nose_red'):
        tint(cut(spot(p, [0, 6.95, 1.70], [0.22, 0.19, 0.34]), 0.35, 0.25), flush, 0.55 * c['nose_red'])
    tint(both(p, [0.8, 7.1, 0.35], [0.22, 0.5, 0.5]), flush, 0.30)
    # Shadow that never leaves: under the brow, under the lower lip, under the chin, in a hollow cheek.
    dusk = base * np.array([0.72, 0.52, 0.55], np.float32)
    tint(cut(both(p, [0.135, 7.33, 1.44], [0.085, 0.125, 0.3])), dusk, 0.55)
    tint(cut(spot(p, [0, 6.445, 1.50], [0.13, 0.045, 0.3])), dusk, 0.75)
    if c.get('gaunt') or c.get('hatch'):
        g = max(c.get('gaunt', 0), c.get('hatch', 0) * 0.6)
        for s in (1, -1):
            tint(cut(stroke(p, [[s * 0.72, 6.95, 0.80], [s * 0.60, 6.82, 1.10], [s * 0.47, 6.70, 1.27]], 0.085)), dusk, 0.60 * g)
    if c.get('tired'):
        tint(cut(both(p, [0.31, 7.13, 1.42], [0.21, 0.075, 0.3])), base * np.array([0.62, 0.45, 0.60], np.float32), 0.55 * c['tired'])

    # Nails, and the lines over the knuckles.
    nails = smoothstep(0.35, 0.65, T.mask('fingernails'))
    tint(nails, c.get('nails', '#f0c0a4'), 0.95 if 'nails' in c else 0.45)

    if c.get('freckles'):
        zone = np.clip(both(p, [0.36, 7.04, 1.38], [0.42, 0.26, 0.6]) + spot(p, [0, 7.06, 1.6], [0.3, 0.24, 0.4]) + 0.8 * spot(p, [0, 7.95, 1.2], [0.8, 0.35, 0.7]) + np.where(p[..., 1] < 4.2, 0.35, 0), 0, 1)
        d, r = cells(p, 13, 41)
        tint(np.clip((0.40 * (0.45 + 0.55 * r) - d) * 9, 0, 1) * (r < c['freckles'] * zone), base * np.array([0.60, 0.40, 0.34], np.float32), 0.85)

    # A shaved chin is one flat, cooler patch with a clean border.
    lipm = smoothstep(0.2, 0.6, T.mask('lips'))
    if c.get('stubble'):
        jaw = smoothstep(6.98, 6.88, p[..., 1] + 0.35 * np.clip(0.55 - ax, 0, 1) * (p[..., 1] > 6.7)) * smoothstep(0.1, 0.4, p[..., 2]) * smoothstep(5.85, 6.1, p[..., 1])
        upper = cut(spot(p, [0, 6.755, 1.56], [0.36, 0.090, 0.35], 0.6), 0.4)
        tint(np.maximum(jaw, upper) * (1 - lipm) * (p[..., 1] > 5.7), c['stubble_color'], 0.42 * c['stubble'])
        d, r = cells(p, 46, 67)
        tint(np.clip((0.30 - d) * 9, 0, 1) * (r > 0.35) * np.maximum(jaw, upper) * (1 - lipm) * (p[..., 1] > 5.7), c['stubble_color'], 0.55 * c['stubble'])
    if c.get('goatee'):  # drawn on; the tuft on the chin is modelled (hair.py)
        chin = cut(spot(p, [0, 6.34, 1.48], [0.20, 0.155, 0.4]), 0.35, 0.08)
        soul = cut(spot(p, [0, 6.455, 1.52], [0.060, 0.075, 0.3]), 0.35, 0.10)
        tint(np.maximum(chin, soul) * (1 - lipm), c['stubble_color'], 1.0)
        for s in (1, -1):
            tint(cut(stroke(p, [[s * 0.022, 6.775, 1.60], [s * 0.10, 6.770, 1.575], [s * 0.20, 6.735, 1.505], [s * 0.285, 6.665, 1.42], [s * 0.315, 6.60, 1.37]], 0.030), 0.35, 0.15) * (1 - lipm), c['stubble_color'], 1.0)

    # Lips: two flat tones and a highlight.
    lips = smoothstep(0.30, 0.62, ndimage.gaussian_filter(T.mask('lips'), 1.5 * T.n / 1024))
    seam = 6.612 + 0.010 * np.clip(ax / 0.25, 0, 1) ** 2
    upper = smoothstep(seam - 0.006, seam + 0.006, p[..., 1])
    if c.get('lipstick'):
        paint_ = lin(hexrgb(c['lipstick']))
        tint(lips, paint_)
        tint(lips * upper, paint_ * 0.58)
        tint(lips * cut(spot(p, [-0.045, 6.555, 1.60], [0.105, 0.034, 0.3])), paint_ * 0.35 + 0.62, 0.95)
    else:
        paint_ = lin(hexrgb(c.get('lips', '#b9675f')))
        tint(lips, paint_, 0.80)
        tint(lips * upper, paint_ * 0.60, 0.85)
    pen([[0, 6.612, 1.555], [0.12, 6.617, 1.535], [0.20, 6.620, 1.48], [0.268, 6.632, 1.42]], 0.0125, taper=False)

    # The nose: the wing, the nostril and one line under the tip.
    pen([[0.155, 6.862, 1.545], [0.190, 6.905, 1.500], [0.185, 6.965, 1.480], [0.160, 7.005, 1.490]], 0.0105, 0.85)
    pen([[0.045, 6.845, 1.640], [0.090, 6.832, 1.605], [0.135, 6.842, 1.565]], 0.017)

    # The eyes. Colour on the lid, the crease above it, and a line that follows the lashes.
    base_v = H.base_mesh()[0]
    if c.get('shadow'):
        lid = np.maximum(cut(both(p, [0.32, 7.375, 1.42], [0.235, 0.120, 0.35]), 0.30, 0.10), cut(both(p, [0.50, 7.400, 1.30], [0.170, 0.095, 0.25]), 0.30, 0.10))
        tint(lid, c['shadow'][0], c['shadow'][2])
        tint(lid * cut(both(p, [0.52, 7.385, 1.28], [0.20, 0.13, 0.3]), 0.35, 0.12), c['shadow'][1], c['shadow'][2])
    for sd in ('l', 'r'):
        up = base_v[H.lid_line(sd, True)[0]]
        low = base_v[H.lid_line(sd, False)[0]]
        n = len(up)
        w = 0.010 + 0.016 * max(c.get('wing', 0), c.get('liner', 0) * 0.6)
        for k in range(n - 1):
            t = (k + 0.5) / n
            tint(cut(stroke(p, up[k:k + 2] + [0, 0.006, 0.004], w * (0.7 + 0.8 * t), False), 0.4, 0.2), ink)
        crease = up + np.stack([np.zeros(n), 0.030 + 0.050 * np.sin(np.pi * np.linspace(0.10, 0.92, n)), 0.02 * np.ones(n)], 1)
        tint(cut(stroke(p, crease[1:-1], 0.0085), 0.42, 0.2), ink, 0.80)
        tint(cut(stroke(p, low[len(low) // 3:] - [0, 0.004, 0], 0.0075 + 0.006 * c.get('wing', 0)), 0.42, 0.2), ink, 0.85)
        if c.get('wing'):
            s = np.sign(up[-1][0])
            tail = up[-3]
            tip = tail + np.array([s * 0.150, 0.085, -0.120])
            flat = np.array([1, 1, 0.25], np.float32)  # the skin bulges between the two ends: depth counts for little
            for k in range(6):
                a_, b_ = tail + (tip - tail) * k / 6, tail + (tip - tail) * (k + 1) / 6
                tint(cut(stroke(p * flat, [a_ * flat, b_ * flat], 0.030 * c['wing'] * (1 - k / 6.4), False), 0.4, 0.2), ink)

    # Lines a life leaves.
    age = c.get('age', 0.0)
    if age > 0.05:
        pen([[0.195, 6.955, 1.485], [0.285, 6.83, 1.445], [0.345, 6.69, 1.375]], 0.0095 + 0.004 * age, 0.9)
        pen([[0.055, 7.40, 1.55], [0.060, 7.48, 1.53], [0.048, 7.56, 1.52]], 0.009 + 0.004 * age, 0.9)
    if age > 0.4:
        for y, half in ((7.72, 0.40), (7.86, 0.46), (7.99, 0.36)):
            pen([[0.0, y, 1.48], [half * 0.5, y + 0.022, 1.41], [half, y - 0.02, 1.24]], 0.0105)
        for k in range(3):
            a = -0.30 + k * 0.32
            pen([[0.565, 7.27 + a * 0.12, 1.23], [0.66, 7.28 + a * 0.32, 1.08], [0.73, 7.29 + a * 0.45, 0.94]], 0.0085)
        pen([[0.20, 7.105, 1.47], [0.32, 7.060, 1.44], [0.44, 7.085, 1.36]], 0.0095)
    # Hatching in the shade of the cheekbone: three strokes of the pen.
    if c.get('hatch'):
        for k in range(4):
            x0, y0 = 0.73 - 0.050 * k, 6.98 - 0.055 * k
            pen([[x0, y0, 0.80 + 0.12 * k], [x0 - 0.055, y0 - 0.105, 0.95 + 0.10 * k], [x0 - 0.090, y0 - 0.165, 1.02 + 0.09 * k]], 0.0088, c['hatch'])
    if c.get('scar'):
        light = base * 0.55 + lin(hexrgb('#f0a890')) * 0.55
        for seg in ([[-0.435, 7.70, 1.32], [-0.405, 7.60, 1.38], [-0.415, 7.47, 1.40], [-0.385, 7.395, 1.42]], [[-0.375, 7.120, 1.42], [-0.350, 7.02, 1.42], [-0.360, 6.95, 1.41]]):
            pen(seg, 0.022, 1.0, False)
            pen(seg, 0.0135, 1.0, False, color=light)
    if c.get('mole'):
        tint(cut(spot(p, c['mole'], [0.019, 0.019, 0.14], 0.6)), ink)

    # Inside the mouth: one dark red, black toward the throat.
    inside = smoothstep(0.3, 0.7, T.mask('inside-mouth'))
    deep = smoothstep(1.45, 1.05, p[..., 2])
    tint(inside, '#8a2230')
    tint(inside * deep, '#1c0610')
    # Scalp under the hair, with the hairline cut clean.
    if c.get('scalp'):
        lo, hi = c.get('scalp_edge', (-0.01, 0.02))
        s = smoothstep(lo, hi, hairline(p, c.get('hair_low', 0))) * head
        tint(s, c['scalp'])
        if c.get('fade'):  # clippered sides, with two lines shaved in over the ear
            for y0 in (7.50, 7.60):
                pen([[0.80, y0 - 0.02, 0.62], [0.86, y0 + 0.02, 0.35], [0.88, y0 + 0.03, 0.05], [0.84, y0 + 0.01, -0.25]], 0.014, color=base)
    return np.clip(col, 0, 1)


def save(arr, path, quality=90):
    a = np.clip(arr, 0, 1)
    a = (a[::-1] * 255 + 0.5).astype(np.uint8)
    Image.fromarray(a).save(path, quality=quality) if path.endswith(('.webp', '.jpg')) else Image.fromarray(a).save(path)


def bake(T, c, out):
    """Writes the painted skin."""
    save(srgb(paint(T, c)), out + '_color.png')
