"""Skin: a texture layout that gives the face most of the pixels, painted by hand, so to speak.

Smooth tones that turn from warm to cool the way a portrait painter lays them, with make-up, stubble, scars, freckles
and nails placed by anatomy: every texel knows its place on the neutral body (`p`, in decimetres, facing +z), so they
land in the same spot on every character. A finer layer for the face can go on top (faces.py).
"""
import os

import numpy as np
from PIL import Image
from scipy import ndimage

import human as H
import stage

CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.cache')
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


def kept(p, key, make):
    """Noise over the whole texture is the same for everybody: it is worked out once and kept."""
    path = os.path.join(CACHE, 'fields', f'{key}-{p.shape[0]}.npy')
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        x = make()
        np.save(path, (np.stack(x, -1) if isinstance(x, tuple) else x).astype(np.float16))
    a = np.load(path).astype(np.float32)
    return (a[..., 0], a[..., 1]) if a.ndim == p.ndim else a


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
    pts = np.asarray(pts, np.float32)
    n = len(pts) - 1
    if p.ndim == 3:  # most of the texture is nowhere near
        near = ((p > pts.min(0) - 4 * width) & (p < pts.max(0) + 4 * width)).all(-1)
        whole = np.zeros(p.shape[:-1], np.float32)
        if near.any():
            whole[near] = stroke(p[near], pts, width, taper)
        return whole
    out = np.zeros(p.shape[:-1], np.float32)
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


def blur(x, s):
    return ndimage.gaussian_filter(x, (s, s, 0) if x.ndim == 3 else s)


def spread(x, w, sizes=(4, 9, 20, 45)):
    """Fills in x where the weight w is zero from what lies around it."""
    out, left = np.zeros_like(x), np.ones(w.shape, np.float32)
    for s in sizes:
        d = ndimage.gaussian_filter(w, s)
        k = np.clip(d / 0.12, 0, 1) * left
        out += blur(x * w[..., None], s) / np.maximum(d, 1e-6)[..., None] * k[..., None]
        left = left - k
    return out


def lids(T):
    """The skin that folds away when an eye opens (1), and what is round it (0)."""
    out = 0
    for side in ('left', 'right'):
        m = np.linalg.norm(T.at(H.expression_delta(f'eye-{side}-closure')), axis=-1)
        out = np.maximum(out, smoothstep(0.08, 0.28, m / m.max()))
    return out


def paint(T, c, face=None):
    """Colour (linear), roughness and height (decimetres) for a complexion. `face` is (log ratio, weight) from faces.py."""
    p, k = T.p, T.n / 1024
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    ax = np.abs(x)
    head = y > 5.9
    want = lin(hexrgb(c['skin']))
    dark = float(want.mean()) < 0.16
    col = np.empty(p.shape, np.float32)
    col[:] = want

    def tint(mask, color, amount):
        nonlocal col
        m = np.clip(mask * amount, 0, 1)[..., None]
        col = col * (1 - m) + (lin(hexrgb(color)) if isinstance(color, str) else color) * m

    def stain(mask, color, amount):
        """Colour that skin shows through: a wash, not a coat."""
        nonlocal col
        m = np.clip(mask * amount, 0, 1)[..., None]
        own_ = (col @ np.array([0.3, 0.55, 0.15], np.float32))[..., None]
        ref = float(want @ np.array([0.3, 0.55, 0.15], np.float32))
        col = col * (1 - m) + lin(hexrgb(color)) * np.clip(own_ / ref, 0.25, 1.7) * m

    def mul(mask, factor):
        nonlocal col
        col = col * (1 + np.clip(mask, 0, 1)[..., None] * (np.asarray(factor, np.float32) - 1))

    n1, n2 = kept(p, 'fbm1.7-4-3', lambda: fbm(p, 1.7, 4, 3)), kept(p, 'fbm7-4-11', lambda: fbm(p, 7, 4, 11))
    col = col * (1 + 0.030 * n1[..., None] * np.array([0.5, 1.0, 1.1], np.float32)) * (1 + 0.012 * n2[..., None])

    # Three bands, as in a painted portrait: the forehead is light and golden, the middle warm, the jaw cool.
    on = smoothstep(5.75, 6.25, y)
    mul(on * smoothstep(7.42, 7.95, y) * smoothstep(-0.2, 0.8, z), [1.06, 1.05, 0.98])
    mul(on * smoothstep(6.72, 6.30, y) * smoothstep(0.1, 0.9, z), [0.90, 0.91, 0.95])
    mul(smoothstep(6.30, 5.85, y) * smoothstep(5.2, 5.7, y), [0.90, 0.87, 0.87])
    red = [1.10, 0.70, 0.64] if not dark else [1.16, 0.80, 0.72]
    b = c.get('blush', 0.5)
    mul(both(p, [0.46, 6.98, 1.30], [0.42, 0.34, 0.6]) * 0.85 * b, red)
    mul(spot(p, [0, 6.95, 1.68], [0.30, 0.30, 0.40]) * 0.75 * c.get('nose_red', 0.4), red)
    mul(both(p, [0.8, 7.1, 0.35], [0.26, 0.5, 0.5]) * 0.7, red)
    mul(spot(p, [0, 6.34, 1.5], [0.26, 0.18, 0.3]) * 0.30 * b, red)
    # Depth round the eyes and beside the nose; light on the bridge, the cheekbones, the brow bone and the chin.
    deep = [0.80, 0.62, 0.58] if not dark else [0.74, 0.60, 0.56]
    mul(both(p, [0.33, 7.27, 1.40], [0.36, 0.24, 0.5]) * 0.50, deep)
    mul(both(p, [0.125, 7.24, 1.46], [0.12, 0.22, 0.3]) * 0.45, deep)
    mul(both(p, [0.31, 7.12, 1.40], [0.27, 0.10, 0.25]) * (0.10 + 0.55 * c.get('tired', 0.0)), [0.72, 0.60, 0.70])
    glow = [1.12, 1.11, 1.08]
    mul(spot(p, [0, 7.10, 1.64], [0.07, 0.34, 0.3]) * 0.8, glow)
    mul(both(p, [0.50, 7.10, 1.24], [0.20, 0.10, 0.3]) * 0.6, glow)
    mul(both(p, [0.40, 7.60, 1.42], [0.24, 0.08, 0.3]) * 0.4, glow)
    if c.get('gaunt'):  # hollows under the cheekbones
        mul(both(p, [0.60, 6.80, 1.02], [0.24, 0.26, 0.5]) * c['gaunt'], [0.84, 0.76, 0.76])
    hand = y < 2.75
    mul(np.where(hand & (z > 1.6), 0.45, 0), red)
    nails = smoothstep(0.35, 0.65, T.mask('fingernails'))
    tint(nails, c.get('nails', '#dba993'), 0.95 if 'nails' in c else 0.55)

    height = np.zeros(p.shape[:-1], np.float32)
    rough = np.full(p.shape[:-1], 0.60, np.float32)
    if c.get('freckles'):  # a few, big and soft
        zone = np.clip(both(p, [0.36, 7.02, 1.38], [0.46, 0.26, 0.6]) + spot(p, [0, 7.05, 1.6], [0.3, 0.22, 0.4]) + np.where(hand | (y < 5.6), 0.45, 0), 0, 1)
        d, r = kept(p, 'cells13-41', lambda: cells(p, 13, 41))
        mul(smoothstep(0.42, 0.20, d) * smoothstep(1.0, 0.8, r / np.maximum(c['freckles'] * zone, 1e-3)) * 0.8, [0.72, 0.50, 0.40])

    if face is not None:  # what faces.py added
        col = col * np.exp(face[0])

    # The faintest grain, so a highlight has something to break on.
    height += 0.0005 * kept(p, 'fbm60-2-31', lambda: fbm(p, 60, 2, 31)) + 0.0009 * kept(p, 'fbm18-2-37', lambda: fbm(p, 18, 2, 37))
    # The lines of a face that has lived, as few and as clean as a sculptor would leave them.
    age = c.get('age', 0.0)

    def line(pts, width, deepness, both_sides=True):
        nonlocal height
        for s_ in ((1, -1) if both_sides else (1,)):
            m = stroke(p, [[s_ * q[0], q[1], q[2]] for q in pts], width)
            height -= m * 0.022 * deepness
            mul(m * 0.55 * min(1.0, deepness), [0.70, 0.55, 0.52])

    if age:
        line([(0.175, 6.93, 1.50), (0.245, 6.84, 1.48), (0.315, 6.72, 1.42), (0.345, 6.60, 1.36)], 0.020, age)
        line([(0.585, 7.315, 1.12), (0.655, 7.350, 1.02)], 0.011, age * 0.8)
        line([(0.585, 7.275, 1.12), (0.660, 7.270, 1.01)], 0.011, age * 0.8)
        for q, w_ in ((7.72, 0.40), (7.86, 0.34)):
            line([(-w_, q - 0.03, 1.32), (-w_ * 0.4, q, 1.46), (w_ * 0.4, q, 1.46), (w_, q - 0.03, 1.32)], 0.018, age * 0.75, False)
    if c.get('frown'):  # the crease a boxer's brows leave
        line([(0.060, 7.40, 1.55), (0.052, 7.50, 1.55), (0.060, 7.58, 1.53)], 0.014, c['frown'])

    # Oil sits on the forehead, the nose, the chin and the top of the cheeks.
    rough -= 0.12 * np.clip(spot(p, [0, 7.0, 1.6], [0.28, 0.55, 0.5]) + spot(p, [0, 7.75, 1.4], [0.6, 0.3, 0.6]) + both(p, [0.45, 7.05, 1.3], [0.22, 0.16, 0.4]) * 0.7 + 0.6 * spot(p, [0, 6.34, 1.5], [0.3, 0.2, 0.3]), 0, 1) * c.get('shine', 1.0)

    if c.get('stubble'):  # a shadow, not hairs
        jaw = smoothstep(7.00, 6.66, y + 0.05 * kept(p, 'noise6-61', lambda: noise(p, 6, 61))) * smoothstep(0.1, 0.55, z) * smoothstep(5.75, 6.15, y)
        upper = spot(p, [0, 6.755, 1.56], [0.36, 0.10, 0.3], 0.7)
        side = smoothstep(0.62, 0.72, ax) * smoothstep(7.4, 7.0, y) * smoothstep(0.35, 0.6, z) * smoothstep(0.95, 0.75, z)
        lipm = smoothstep(0.2, 0.6, T.mask('lips'))
        beard = np.clip(np.maximum(np.maximum(jaw, upper), side), 0, 1) * (1 - lipm) * (y > 5.7)
        beard = ndimage.gaussian_filter(beard, 5 * k)
        stain(beard, c.get('stubble_color', '#2a2320'), 0.42 * c['stubble'])
        rough += beard * 0.10 * c['stubble']

    lips = smoothstep(0.30, 0.74, ndimage.gaussian_filter(T.mask('lips'), 2.0 * k))
    gloss = c.get('gloss', 0.0)
    full = smoothstep(6.62, 6.53, y) * spot(p, [0, 6.535, 1.54], [0.20, 0.075, 0.3])  # light on the lower lip
    if c.get('lipstick'):
        color, amount = c['lipstick']
        stain(lips, color, amount)
    else:
        stain(lips, c.get('lips', '#a86a5c'), 0.60)
    mul(lips * smoothstep(6.60, 6.72, y) * 0.55, [0.74, 0.66, 0.68])  # the upper lip lies in its own shade
    mul(lips * full * 0.8, [1.22, 1.16, 1.16])
    crease = np.clip(kept(p, 'lipcrease', lambda: noise(p * np.array([1, 0.12, 0.3], np.float32), 52, 71)), 0, 1)
    height -= lips * crease * 0.0014
    rough = rough * (1 - lips) + lips * (0.42 - 0.17 * gloss)
    mul(stroke(p, [[-0.250, 6.620, 1.43], [-0.20, 6.616, 1.48], [-0.12, 6.614, 1.535], [0, 6.608, 1.553], [0.12, 6.614, 1.535], [0.20, 6.616, 1.48], [0.250, 6.620, 1.43]], 0.017) * 0.85, [0.34, 0.20, 0.20])
    mul(spot(p, [0, 6.43, 1.47], [0.17, 0.05, 0.25]) * 0.35, deep)

    base_v = H.base_mesh()[0]
    if c.get('shadow'):  # worked into the lid and blended up and out
        color, amount = c['shadow']
        lid = both(p, [0.33, 7.355, 1.42], [0.27, 0.13, 0.3], 0.8)
        out = both(p, [0.49, 7.375, 1.32], [0.20, 0.12, 0.25], 1.0)
        stain(np.clip(lid * 0.85 + out * 0.75, 0, 1), color, amount)
        rough -= lid * 0.06
    # Every eye is set off by a soft dark line at the lid's edge; make-up draws it out.
    draw = c.get('liner', 0.0)
    for s, sd in ((1, 'l'), (-1, 'r')):
        up = base_v[H.lid_line(sd, True)[0]] + np.array([0, 0.004, 0.004])
        low = base_v[H.lid_line(sd, False)[0]]
        n = len(up)
        for j in range(n - 1):
            t = (j + 0.5) / n
            tint(stroke(p, up[j:j + 2], (0.012 + 0.014 * t ** 1.2) * (0.7 + 0.6 * c.get('wing', 0)), False), '#120a0b' if draw else '#3a1c16', max(draw, 0.60))
        if c.get('wing'):
            tail = up[-3]
            tip = tail + np.array([s * 0.115, 0.058, -0.090])
            flat = np.array([1, 1, 0.25], np.float32)
            for j in range(6):
                a_, b_ = tail + (tip - tail) * j / 6, tail + (tip - tail) * (j + 1) / 6
                tint(stroke(p * flat, [a_ * flat, b_ * flat], 0.021 * c['wing'] * (1 - j / 6.3), False), '#120a0b', 0.95)
        tint(stroke(p, low[len(low) // 3:], 0.011, True), '#3a1c16', 0.35 + 0.30 * draw)
    if c.get('mole'):
        m = spot(p, c['mole'], [0.020, 0.020, 0.12], 0.6)
        tint(m, '#2a1610', 0.9)
        height += m * 0.004
    if c.get('scar'):  # an old cut through the brow and onto the cheek
        m = stroke(p, [[-0.415, 7.66, 1.38], [-0.385, 7.50, 1.46], [-0.375, 7.40, 1.44]], 0.014) + stroke(p, [[-0.365, 7.12, 1.44], [-0.340, 6.98, 1.47], [-0.300, 6.87, 1.48]], 0.013)
        m = np.clip(m, 0, 1)
        tint(m, want * np.array([1.60, 1.40, 1.36], np.float32), 0.75)
        height -= m * 0.007
    if c.get('scar2'):  # stitched long ago: cheekbone and brow
        m = np.clip(stroke(p, [[0.50, 7.10, 1.24], [0.56, 7.00, 1.20], [0.60, 6.86, 1.12]], 0.016) + stroke(p, [[-0.24, 7.62, 1.46], [-0.30, 7.50, 1.46]], 0.013), 0, 1)
        tint(m, want * np.array([1.26, 1.05, 1.02], np.float32), 0.75)
        height -= m * 0.008

    inside = smoothstep(0.3, 0.7, T.mask('inside-mouth'))
    far = smoothstep(1.5, 0.9, z)
    im = inside[..., None]
    col = col * (1 - im) + im * (lin(hexrgb('#7c3336')) * (1 - 0.92 * far[..., None]))
    rough = rough * (1 - inside) + (0.32 + 0.6 * far) * inside
    if c.get('scalp'):
        lo, hi = c.get('scalp_edge', (-0.05, 0.10))
        edge = hairline(p, c.get('hair_low', 0)) + 0.012 * kept(p, 'hairedge', lambda: noise(p * np.array([1.6, 0.7, 1], np.float32), 14, 83))
        s = smoothstep(lo, hi, edge) * head
        if c.get('fade'):  # clippered sides: darkest at the top, gone by the ears
            s = s * (0.25 + 0.75 * smoothstep(6.90, 7.60, y))
        tint(s, c['scalp'], c.get('scalp_amt', 0.97))
        rough += s * 0.16
    if c.get('brow'):  # a soft shade under each brow seats it on the face
        color, width, path = c['brow']
        for s in (1, -1):
            pts = np.array([[s * x_, y_, 1.62 - 0.55 * (x_ / 0.62) ** 2] for x_, y_ in path])
            flat = np.array([1, 1, 0.35], np.float32)
            tint(stroke(p * flat, pts * flat, width * 1.05) * np.clip((ax - path[0][0]) / 0.10, 0.2, 1), color, 0.45)
    return np.clip(col, 0, 1), np.clip(rough, 0.16, 0.95), height


def save(arr, path, quality=90):
    a = np.clip(arr, 0, 1)
    a = (a[::-1] * 255 + 0.5).astype(np.uint8)
    Image.fromarray(a).save(path, quality=quality) if path.endswith(('.webp', '.jpg')) else Image.fromarray(a).save(path)


def bake(T, c, out, face=None):
    """Writes the colour, and one picture with the normal's x and y and the roughness (see game/src/three/bar/scan.ts)."""
    if c.get('form'):  # a designed head: the body as ever, the face by its own curves (complexion.py)
        import complexion
        plain = {k: c[k] for k in ('skin', 'nails', 'freckles', 'stubble_color') if k in c}
        # (float16 on disk: a picture has 8 bits a channel in the end)
        col, rough, height = (x.astype(np.float32) for x in stage.kept('bodyskin', stage.digest(plain, T.n, files=('skin.py',)), lambda: [x.astype(np.float16) for x in paint(T, dict(plain, blush=0.0, nose_red=0.0, shine=0.0))]))
        complexion.paint(T, c, col, rough, height)
    else:
        col, rough, height = paint(T, c, face)
    n = normal_map(ndimage.gaussian_filter(height, 0.55 * T.n / 1024), T.du, T.dv)
    idx = ndimage.distance_transform_edt(~ndimage.binary_erosion(T.cover, iterations=2), return_distances=False, return_indices=True)
    n = n[idx[0], idx[1]]
    save(srgb(col), out + '_color.png')
    save(np.stack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, rough], -1), out + '_normal.png')
