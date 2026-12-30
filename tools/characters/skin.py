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


def body_skin(T, c):
    """The skin below the collar: colour (linear), roughness and height (decimetres). Knuckles and elbows a little redder, nails
    with a pale moon, palms lighter than the backs of dark hands, freckles where there are any."""
    p = T.p
    y, z = p[..., 1], p[..., 2]
    want = lin(hexrgb(c['skin']))
    dark = float(want.mean()) < 0.16
    col = np.empty(p.shape, np.float32)
    col[:] = want

    def mul(mask, factor):
        nonlocal col
        col = col * (1 + np.clip(mask, 0, 1)[..., None] * (np.asarray(factor, np.float32) - 1))

    n1, n2 = kept(p, 'fbm1.7-4-3', lambda: fbm(p, 1.7, 4, 3)), kept(p, 'fbm7-4-11', lambda: fbm(p, 7, 4, 11))
    col = col * (1 + 0.030 * n1[..., None] * np.array([0.5, 1.0, 1.1], np.float32)) * (1 + 0.014 * n2[..., None])
    red = [1.10, 0.76, 0.70] if not dark else [1.14, 0.84, 0.76]
    height = 0.0005 * kept(p, 'fbm60-2-31', lambda: fbm(p, 60, 2, 31)) + 0.0009 * kept(p, 'fbm18-2-37', lambda: fbm(p, 18, 2, 37))
    rough = np.full(p.shape[:-1], 0.60, np.float32)
    J = H.joints(H.base_mesh()[0])
    hand = y < 2.75
    for s_ in 'lr':
        a, b = J[f'hand_{s_}'][0], J[f'middle_01_{s_}'][0]
        across = J[f'index_01_{s_}'][0] - J[f'pinky_01_{s_}'][0]
        back = np.cross(b - a, across)
        back = back / np.linalg.norm(back) * (1 if back[1] > 0 else -1)  # the way the back of the hand faces
        side = (p - (a + b) / 2) @ back.astype(np.float32)
        palm = smoothstep(0.02, -0.10, side) * (np.linalg.norm(p - b, axis=-1) < 1.3) * hand
        mul(palm * (0.75 if dark else 0.35), [1.55, 1.50, 1.45] if dark else [1.06, 0.92, 0.90])
        for f in ('thumb', 'index', 'middle', 'ring', 'pinky'):
            for k, r, much in ((1, 0.17, 0.66), (2, 0.11, 0.70), (3, 0.09, 0.50)):
                q, on = J[f'{f}_0{k}_{s_}']
                d = np.linalg.norm(p - q, axis=-1)
                mul(np.exp(-(d / r) ** 2) * much * (1 - 0.6 * palm), red)
                if k > 1:  # the skin over a joint lies in a few fine folds, and stands up a little between them
                    on = (on - q) / np.linalg.norm(on - q)
                    t = (p - q) @ on.astype(np.float32)
                    top = smoothstep(-0.02, 0.05, (p - q) @ back.astype(np.float32)) * np.exp(-(d / (r * 1.25)) ** 4)
                    height = height + top * (0.004 * np.exp(-(t / 0.05) ** 2) - 0.0042 * sum(np.exp(-((t - o) / 0.011) ** 2) for o in (-0.036, 0.0, 0.034)))
            if f != 'thumb':  # tendons fan out over the back of the hand
                e = J[f'{f}_01_{s_}'][0] - a
                L = np.linalg.norm(e)
                t = (p - a) @ (e / L).astype(np.float32)
                off = np.linalg.norm(p - a - t[..., None] * (e / L).astype(np.float32), axis=-1)
                run = smoothstep(0.15 * L, 0.45 * L, t) * smoothstep(1.02 * L, 0.90 * L, t) * smoothstep(0.0, 0.08, (p - a) @ back.astype(np.float32))
                height = height + 0.0085 * run * np.exp(-(off / 0.16) ** 4) * np.exp(-(((p - a - t[..., None] * (e / L).astype(np.float32)) @ np.cross(back, e / L).astype(np.float32)) / 0.045) ** 2)
            tip = J[f'{f}_03_{s_}'][1]
            mul(np.exp(-(np.linalg.norm(p - tip, axis=-1) / 0.13) ** 2) * 0.45, red)
        mul(np.exp(-(np.linalg.norm(p - J[f'lowerarm_{s_}'][0] - [0, 0, -0.35], axis=-1) / 0.38) ** 2) * 0.45, red)
    nails = smoothstep(0.35, 0.65, T.mask('fingernails'))
    shade = lin(hexrgb(c.get('nails', '#e0b3a0' if not dark else '#c08a72')))
    a = np.clip(nails * (0.95 if 'nails' in c else 0.75), 0, 1)[..., None]
    col = col * (1 - a) + shade * a
    rough = rough * (1 - 0.55 * nails)
    if c.get('freckles'):  # a few, soft, on the arms
        d, r = kept(p, 'cells13-41', lambda: cells(p, 13, 41))
        mul(smoothstep(0.40, 0.14, d) * smoothstep(1.0, 0.75, r / np.maximum(c['freckles'] * 0.30, 1e-3)) * 0.50, [0.78, 0.60, 0.50])
    return np.clip(col, 0, 1), np.clip(rough, 0.16, 0.95), height


def save(arr, path, quality=90):
    a = np.clip(arr, 0, 1)
    a = (a[::-1] * 255 + 0.5).astype(np.uint8)
    Image.fromarray(a).save(path, quality=quality) if path.endswith(('.webp', '.jpg')) else Image.fromarray(a).save(path)


def bake(T, c, out):
    """Writes the colour, and one picture with the normal's x and y and the roughness (see game/src/three/bar/scan.ts). The body
    is painted here, the head by its own curves (complexion.py)."""
    import complexion
    plain = {k: c[k] for k in ('skin', 'nails', 'freckles') if k in c}
    # (float16 on disk: a picture has 8 bits a channel in the end)
    col, rough, height = (x.astype(np.float32) for x in stage.kept('bodyskin', stage.digest(plain, T.n, files=('skin.py',)), lambda: [x.astype(np.float16) for x in body_skin(T, plain)]))
    complexion.paint(T, c, col, rough, height)
    n = normal_map(ndimage.gaussian_filter(height, 0.55 * T.n / 1024), T.du, T.dv)
    idx = ndimage.distance_transform_edt(~ndimage.binary_erosion(T.cover, iterations=2), return_distances=False, return_indices=True)
    n = n[idx[0], idx[1]]
    save(srgb(col), out + '_color.png')
    save(np.stack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, rough], -1), out + '_normal.png')
