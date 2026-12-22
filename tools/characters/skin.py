"""Skin: a texture layout that gives the face most of the pixels, and complexions painted in 3D space.

Every texel knows its place on the neutral MakeHuman body (`p`, in decimetres, facing +z), so freckles,
blush or stubble are placed by anatomy and land in the same spot on every character, with no seams.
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
    """Returns colour (linear), roughness and height for a complexion description."""
    p = T.p
    ax = np.abs(p[..., 0])
    base = lin(hexrgb(c['skin']))
    dark = float(base.mean()) < 0.16
    head = p[..., 1] > 5.9
    col = np.ones(p.shape, np.float32) * base

    def tint(mask, color, amount):
        nonlocal col
        m = np.clip(mask * amount, 0, 1)[..., None]
        col = col * (1 - m) + lin(hexrgb(color)) * m

    def mul(mask, factor):
        nonlocal col
        col = col * (1 + np.clip(mask, 0, 1)[..., None] * (np.asarray(factor, np.float32) - 1))

    # Skin is never one colour, but this is a stylised cast: broad warm and cool patches, very little grain.
    clean = c.get('clean', 0.55)
    n1, n2, n3 = fbm(p, 1.7, 4, 3), fbm(p, 7, 4, 11), fbm(p, 26, 2, 23)
    k = 1 - clean
    col = col * (1 + 0.06 * n1[..., None] * np.array([0.6, 1.0, 1.1], np.float32)) * (1 + 0.07 * k * n2[..., None]) * (1 + 0.06 * k * n3[..., None])

    red = [1.10, 0.66, 0.60] if not dark else [1.12, 0.80, 0.74]
    b = c.get('blush', 1.0)
    lift = c.get('blush_lift', 0.0)  # make-up blush sits high, toward the temples
    cheeks = both(p, [0.44 + 0.10 * lift, 6.98 + 0.10 * lift, 1.30 - 0.12 * lift], [0.36, 0.34 - 0.10 * lift, 0.5]) * (0.8 + 0.25 * n2)
    mul(cheeks * 0.62 * b, red)
    nose = spot(p, [0, 6.93, 1.68], [0.26, 0.25, 0.36]) * (0.9 + 0.3 * n2)
    mul(nose * 0.5 * c.get('nose_red', 1.0), red)
    mul(both(p, [0.8, 7.1, 0.35], [0.22, 0.5, 0.5]) * 0.55, red)  # ears
    mul(spot(p, [0, 6.34, 1.50], [0.3, 0.2, 0.3]) * 0.25, red)  # chin
    # Forehead and jaw run a touch yellower, eye sockets cooler and darker.
    mul(spot(p, [0, 7.85, 1.3], [0.7, 0.45, 0.7]) * 0.5, [1.03, 1.03, 0.93])
    under = both(p, [0.31, 7.11, 1.40], [0.25, 0.10, 0.25])
    mul(under * c.get('tired', 0.35), [0.72, 0.60, 0.74])
    if clean > 0.85:  # concealer
        mul(both(p, [0.30, 7.10, 1.42], [0.24, 0.13, 0.25]), [1.10, 1.09, 1.08])
    mul(both(p, [0.31, 7.29, 1.38], [0.30, 0.20, 0.3]) * 0.3, [0.86, 0.72, 0.72])
    # Knuckles, nails and palms.
    hand = p[..., 1] < 2.75
    mul(np.where(hand & (p[..., 2] > 1.6), 0.35 + 0.35 * n2, 0), red)
    nails = T.mask('fingernails')
    tint(smoothstep(0.35, 0.65, nails), c.get('nails', '#e8b9a6'), 0.85 if 'nails' in c else 0.5)

    # Creases collect shadow: painted into colour and height together.
    height = np.zeros(p.shape[:-1], np.float32)
    age = c.get('age', 0.0)
    lines = []

    def crease(pts, w, depth):
        for s in (1, -1):
            q = np.asarray(pts, np.float32) * [s, 1, 1]
            lines.append((stroke(p, q, w), depth))
            if abs(np.asarray(pts)[:, 0]).max() < 0.02:
                break

    crease([[0.17, 6.93, 1.52], [0.26, 6.80, 1.46], [0.33, 6.65, 1.40], [0.34, 6.53, 1.34]], 0.022, 0.10 + 0.9 * age)
    crease([[0.17, 7.13, 1.47], [0.30, 7.06, 1.45], [0.45, 7.09, 1.36]], 0.016, 0.10 + 0.7 * age)
    if age > 0.15:
        for k, y in enumerate([7.66, 7.76, 7.87, 7.97]):
            wob = [0.015, -0.01, 0.012, 0.0][k]
            crease([[-0.52, y - 0.05, 1.18], [-0.26, y + wob, 1.40], [0, y - 0.02, 1.48], [0.26, y + wob, 1.40], [0.52, y - 0.05, 1.18]] if False else [[0.0, y - 0.02, 1.48], [0.26, y + wob, 1.40], [0.52, y - 0.05, 1.18]], 0.017, 0.55 * age)
        for k in range(4):
            a = -0.35 + k * 0.27
            crease([[0.55, 7.26 + a * 0.12, 1.24], [0.66, 7.27 + a * 0.32, 1.08], [0.74, 7.28 + a * 0.45, 0.93]], 0.011, 0.6 * age)
        crease([[0.055, 7.38, 1.55], [0.06, 7.47, 1.53], [0.05, 7.56, 1.52]], 0.014, 0.6 * age)
        crease([[0.32, 6.50, 1.34], [0.32, 6.38, 1.29], [0.27, 6.30, 1.26]], 0.018, 0.6 * age)
        for k in range(9):
            x = -0.2 + k * 0.05
            lines.append((stroke(p, [[x, 6.72, 1.57], [x * 1.04, 6.78, 1.56]], 0.008), 0.55 * max(0, age - 0.5)))
        for y in (6.12, 5.98):
            crease([[0.0, y - 0.06, 0.95], [0.3, y, 0.8], [0.52, y + 0.08, 0.45]], 0.02, 0.5 * age)
    for m, d in lines:
        d = d * (1 - 0.95 * clean)
        height -= m * d * 0.030
        mul(m * min(1, d * 0.75), [0.72, 0.56, 0.55])

    # Pores and fine skin grain.
    d, r = cells(p, 34, 5)
    pores = np.clip(1 - d * 2.6, 0, 1) * (0.5 + 0.5 * r)
    zone = np.clip(both(p, [0.32, 6.95, 1.42], [0.40, 0.42, 0.5]) + spot(p, [0, 6.95, 1.65], [0.3, 0.35, 0.4]) + 0.35 * spot(p, [0, 7.8, 1.4], [0.7, 0.4, 0.7]), 0, 1)
    height -= pores * (0.0004 + 0.0018 * zone * c.get('pores', 1.0)) * (1 - 0.8 * clean)
    mul(pores * zone * 0.16 * c.get('pores', 1.0) * (1 - clean), [0.78, 0.68, 0.66])
    height += (0.0005 * fbm(p, 60, 2, 31) + 0.0012 * fbm(p, 18, 2, 37) * (0.15 + age)) * (1 - 0.7 * clean)

    if c.get('freckles'):
        zoneF = np.clip(both(p, [0.36, 7.02, 1.38], [0.42, 0.30, 0.6]) + spot(p, [0, 7.05, 1.6], [0.3, 0.3, 0.4]) + np.where(hand, 0.25, 0), 0, 1)
        for fr, seed, s in ((13, 41, 0.62), (21, 43, 0.55)):
            d, r = cells(p, fr, seed)
            mul(np.clip((s * (0.35 + 0.65 * r) - d) * 5, 0, 1) * (r < c['freckles'] * zoneF) * 0.6, [0.70, 0.47, 0.36])
    if c.get('spots'):
        d, r = cells(p, 5.2, 47)
        mul(np.clip((0.34 * (0.4 + r) - d) * 6, 0, 1) * (r < c['spots']) * 0.42, [0.72, 0.56, 0.44])
    if c.get('veins'):
        w = np.abs(fbm(p, 3.1, 3, 53))
        mul(np.clip(1 - w * 11, 0, 1) * np.where(hand, 0.5, 0) * c['veins'], [0.70, 0.80, 1.0])
        height += np.clip(1 - w * 8, 0, 1) * np.where(hand, 0.02, 0) * c['veins']
        cap = np.clip(1 - np.abs(fbm(p, 14, 2, 59)) * 9, 0, 1)
        mul(cap * np.clip(nose * 1.2 + cheeks * 0.6, 0, 1) * 0.5 * c['veins'], [1.05, 0.5, 0.48])

    rough = np.full(p.shape[:-1], 0.50, np.float32)
    rough -= 0.13 * np.clip(spot(p, [0, 7.0, 1.6], [0.28, 0.55, 0.5]) + spot(p, [0, 7.75, 1.4], [0.6, 0.3, 0.6]) + both(p, [0.45, 7.05, 1.3], [0.22, 0.16, 0.4]) * 0.7, 0, 1) * c.get('shine', 1.0)
    rough += 0.06 * n2

    # Beard shadow: a bluish cast, then thousands of clipped hairs.
    if c.get('stubble'):
        jaw = smoothstep(7.02, 6.72, p[..., 1] + 0.10 * noise(p, 6, 61)) * smoothstep(0.1, 0.55, p[..., 2]) * smoothstep(5.75, 6.15, p[..., 1])
        upper = spot(p, [0, 6.755, 1.56], [0.34, 0.085, 0.3], 0.6)
        side = smoothstep(0.62, 0.72, ax) * smoothstep(7.4, 7.0, p[..., 1]) * smoothstep(0.35, 0.6, p[..., 2]) * smoothstep(0.95, 0.75, p[..., 2])
        lipm = smoothstep(0.2, 0.6, T.mask('lips'))
        beard = np.clip(np.maximum(np.maximum(jaw, upper), side), 0, 1) * (1 - lipm) * (p[..., 1] > 5.7)
        mul(beard * 0.55 * c['stubble'], [0.62, 0.66, 0.74])
        tint(beard, c.get('stubble_color', '#2a2320'), 0.44 * c['stubble'])
        d, r = cells(p, 120, 67)
        hairs = np.clip((0.40 - d) * 4, 0, 1) * (r > 0.2)
        tint(hairs * beard, c.get('stubble_color', '#2a2320'), 0.20 * c['stubble'])
        height += hairs * beard * 0.0022
        rough += beard * 0.1

    # Lips: a soft edge, deeper colour at the rim, gloss in the middle.
    lips = smoothstep(0.18, 0.82, ndimage.gaussian_filter(T.mask('lips'), 2.2 * T.n / 1024))
    lipnoise = noise(p * np.array([1, 0.12, 0.3], np.float32), 52, 71)
    if c.get('lipstick'):
        over = c.get('overline', 0.0)
        body_ = np.maximum(lips, smoothstep(0.03, 0.35, ndimage.gaussian_filter(T.mask('lips'), 3 * T.n / 1024)) * over)
        tint(body_, c['lipstick'], 0.93)
        gloss = c.get('gloss', 0.0)
        mid = spot(p, [0, 6.595, 1.60], [0.19, 0.125, 0.3]) * lips
        if c.get('lip_center'):
            tint(mid, c['lip_center'], 0.8)
        rough = rough * (1 - body_) + body_ * (c.get('lip_rough', 0.22) - 0.10 * gloss)
        height -= lips * np.clip(lipnoise, 0, 1) * 0.0045 * (1 - 0.7 * gloss)
        mul(lips * np.clip(lipnoise, 0, 1) * 0.35 * (1 - 0.6 * gloss), [0.8, 0.7, 0.7])
    else:
        tint(lips, c.get('lips', '#b9675f'), 0.55)
        rough = rough * (1 - lips) + lips * 0.36
        height -= lips * np.clip(lipnoise, 0, 1) * 0.0045
        mul(lips * np.clip(lipnoise, 0, 1) * 0.35, [0.8, 0.7, 0.7])
    mul(stroke(p, [[-0.245, 6.620, 1.43], [-0.20, 6.616, 1.48], [-0.12, 6.614, 1.535], [0, 6.608, 1.553], [0.12, 6.614, 1.535], [0.20, 6.616, 1.48], [0.245, 6.620, 1.43]], 0.016) * 0.7, [0.45, 0.25, 0.25])

    # Make-up. Shadow follows the lid, the liner follows the real lash line and flicks up at the end.
    base_v = H.base_mesh()[0]
    if c.get('shadow'):
        lid = both(p, [0.33, 7.36, 1.42], [0.25, 0.12, 0.3], 0.8)
        wing = both(p, [0.50, 7.37, 1.30], [0.19, 0.11, 0.25], 0.9)
        tint(lid, c['shadow'][0], c['shadow'][2])
        tint(wing, c['shadow'][1], c['shadow'][2] * 0.8)
        rough -= lid * 0.18
        if c.get('shimmer'):
            tint(both(p, [0.31, 7.352, 1.43], [0.10, 0.045, 0.2], 0.9), c['shimmer'], 0.55)
    if c.get('wing'):
        for s, sd in ((1, 'l'), (-1, 'r')):
            up = base_v[H.lid_line(sd, True)[0]]
            low = base_v[H.lid_line(sd, False)[0]]
            up = up + np.array([0, 0.006, 0.004])
            n = len(up)
            q = p
            for k in range(n - 1):  # thickens from the inner corner outward
                t = (k + 0.5) / n
                w = (0.013 + 0.018 * t ** 1.2) * c['wing']
                tint(stroke(q, up[k:k + 2], w, False), '#0d0809', 0.97)
            tail = up[-3]
            tip = tail + np.array([s * 0.135, 0.072, -0.110])
            flat = np.array([1, 1, 0.25], np.float32)  # the skin bulges between the two ends: depth counts for little
            for k in range(6):
                a_, b_ = tail + (tip - tail) * k / 6, tail + (tip - tail) * (k + 1) / 6
                tint(stroke(q * flat, [a_ * flat, b_ * flat], 0.026 * c['wing'] * (1 - k / 6.3), False), '#0d0809', 0.95)
            half = low[len(low) // 2:]
            tint(stroke(q, half, 0.016, True), c['shadow'][1] if c.get('shadow') else '#3a221c', 0.6 * c['wing'])
        rough += 0
    if c.get('glow'):
        g_ = c['glow']
        spots = both(p, [0.52, 7.09, 1.22], [0.17, 0.075, 0.3]) + 0.4 * spot(p, [0, 7.12, 1.62], [0.045, 0.24, 0.3]) + 0.9 * spot(p, [0, 6.945, 1.70], [0.05, 0.05, 0.2]) \
            + 0.7 * spot(p, [0, 6.742, 1.57], [0.055, 0.024, 0.2]) + 0.8 * both(p, [0.165, 7.285, 1.40], [0.05, 0.05, 0.1]) + 0.35 * spot(p, [0, 7.75, 1.45], [0.35, 0.2, 0.5]) + 0.35 * both(p, [0.45, 7.57, 1.3], [0.16, 0.04, 0.3])
        spots = np.clip(spots, 0, 1)
        mul(spots * g_, [1.16, 1.13, 1.10])
        rough -= spots * 0.20 * g_
    if c.get('contour'):
        for s in (1, -1):
            mul(stroke(p, [[s * 0.72, 6.94, 0.85], [s * 0.57, 6.80, 1.17], [s * 0.46, 6.70, 1.29]], 0.09) * c['contour'], [0.80, 0.64, 0.58])
            mul(stroke(p, [[s * 0.095, 7.24, 1.50], [s * 0.085, 7.08, 1.58], [s * 0.10, 6.96, 1.62]], 0.030) * 0.5 * c['contour'], [0.84, 0.72, 0.67])
            mul(stroke(p, [[s * 0.62, 6.52, 0.95], [s * 0.42, 6.30, 1.22], [s * 0.18, 6.19, 1.38]], 0.07) * 0.6 * c['contour'], [0.84, 0.70, 0.65])
        mul(both(p, [0.62, 7.75, 1.05], [0.25, 0.3, 0.4]) * 0.5 * c['contour'], [0.88, 0.76, 0.70])
    if c.get('rouge_soft'):  # a powdered flush that runs up the cheekbone
        tint(both(p, [0.44, 7.00, 1.28], [0.36, 0.23, 0.5]) * (0.9 + 0.2 * n2), *c['rouge_soft'])
    if c.get('rouge'):
        tint(both(p, [0.45, 6.98, 1.28], [0.21, 0.19, 0.4], 0.7), c['rouge'][0], c['rouge'][1])
    if c.get('mole'):
        m = spot(p, c['mole'], [0.018, 0.018, 0.12], 0.6)
        tint(m, '#23110d', 0.95)
        height += m * 0.006

    # Inside the mouth: wet and dark toward the throat.
    inside = smoothstep(0.3, 0.7, T.mask('inside-mouth'))
    deep = smoothstep(1.5, 0.9, p[..., 2])
    im = inside[..., None]
    col = col * (1 - im) + im * (lin(hexrgb('#9c3f43')) * (1 - 0.92 * deep[..., None]))
    rough = rough * (1 - inside) + (0.32 + 0.6 * deep) * inside
    # Scalp under the hair.
    if c.get('scalp'):
        lo, hi = c.get('scalp_edge', (-0.05, 0.10))
        s = smoothstep(lo, hi, hairline(p, c.get('hair_low', 0)) + c.get('scalp_noise', 0.03) * noise(p * np.array([1.6, 0.7, 1], np.float32), 14, 83)) * head
        if c.get('fade'):  # clippered sides: darkest at the top, gone by the ears
            d, r = cells(p, 60, 89)
            s = s * smoothstep(6.95, 7.65, p[..., 1]) * (0.55 + 0.45 * np.clip((0.55 - d) * 5, 0, 1))
        tint(s * (0.85 + 0.2 * n3), c['scalp'], c.get('scalp_amt', 0.9))
    if c.get('brow'):
        color, width, path = c['brow']
        for s in (1, -1):
            pts = [[s * x, y, 1.62 - 0.55 * (x / 0.62) ** 2] for x, y in path]
            flat = p * np.array([1, 1, 0.35], np.float32)
            fade_ = np.clip((ax - path[0][0]) / 0.12, 0.25, 1)
            tint(stroke(flat, np.asarray(pts) * [1, 1, 0.35], width * 1.12) * fade_, color, 0.88)
    return np.clip(col, 0, 1), np.clip(rough, 0.12, 0.95), height


def save(arr, path, quality=90):
    a = np.clip(arr, 0, 1)
    a = (a[::-1] * 255 + 0.5).astype(np.uint8)
    Image.fromarray(a).save(path, quality=quality) if path.endswith(('.webp', '.jpg')) else Image.fromarray(a).save(path)


def bake(T, c, out):
    """Writes colour, normal and roughness images and returns their paths."""
    col, rough, height = paint(T, c)
    n = normal_map(ndimage.gaussian_filter(height, 0.6), T.du, T.dv)
    idx = ndimage.distance_transform_edt(~ndimage.binary_erosion(T.cover, iterations=2), return_distances=False, return_indices=True)
    n = n[idx[0], idx[1]]
    paths = [out + '_color.png', out + '_normal.png', out + '_rough.png']
    save(srgb(col), paths[0])
    save(n * 0.5 + 0.5, paths[1])
    r = np.stack([np.ones_like(rough), rough, np.zeros_like(rough)], -1)
    save(r, paths[2])
    return paths
