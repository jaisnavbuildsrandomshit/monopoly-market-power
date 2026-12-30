"""Looks at a head's design straight from its formulas, without building a mesh: python preview.py ruby out.png [clay|paint|sil]

A small sphere tracer: front, three-quarter and side, a warm key, a cool fill, a coloured rim. Seconds per picture, so
shapes can be tried many times over before anything else is made of them.
"""
import sys

import numpy as np
from PIL import Image

import headform as HF

KEY = np.array([-0.55, 0.55, 0.70], np.float32) / np.linalg.norm([-0.55, 0.55, 0.70])
FILL = np.array([0.80, 0.05, 0.55], np.float32) / np.linalg.norm([0.80, 0.05, 0.55])
RIM = np.array([0.75, 0.35, -0.60], np.float32) / np.linalg.norm([0.75, 0.35, -0.60])


class Grid:
    """A coarse copy of a distance field, to get near the surface cheaply."""

    def __init__(self, f, lo, hi, n=88):
        self.lo, self.hi = np.asarray(lo, np.float32), np.asarray(hi, np.float32)
        ax = [np.linspace(self.lo[k], self.hi[k], n, dtype=np.float32) for k in range(3)]
        g = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
        self.v = np.concatenate([f(g[i:i + 200000]) for i in range(0, len(g), 200000)]).reshape(n, n, n)
        self.n = n

    def __call__(self, p):
        q = np.clip((p - self.lo) / (self.hi - self.lo) * (self.n - 1), 0, self.n - 1.001)
        i = q.astype(np.int32)
        t = q - i
        out = 0
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1):
                    w = (t[..., 0] if a else 1 - t[..., 0]) * (t[..., 1] if b else 1 - t[..., 1]) * (t[..., 2] if c else 1 - t[..., 2])
                    out = out + w * self.v[i[..., 0] + a, i[..., 1] + b, i[..., 2] + c]
        return out


def view(scene, yaw, size=(400, 520), centre=(0, 7.33, 0.62), high=2.75, pitch=0.0, mode='clay'):
    """One picture. `scene` has `fields`: name → (distance, colour function)."""
    w, h = size
    s = high / h
    X, Y = np.meshgrid((np.arange(w) + 0.5 - w / 2) * s, (h / 2 - np.arange(h) - 0.5) * s)
    a, b = np.radians(yaw), np.radians(pitch)
    fwd = -np.array([np.sin(a) * np.cos(b), np.sin(b), np.cos(a) * np.cos(b)], np.float32)
    right = np.array([np.cos(a), 0, -np.sin(a)], np.float32)
    up = np.cross(right, fwd)
    p = (np.asarray(centre, np.float32) + X[..., None] * right + Y[..., None] * up - fwd * 2.4).reshape(-1, 3).astype(np.float32)
    t = np.zeros(len(p), np.float32)
    live = np.arange(len(p))
    for _ in range(48):  # near the surface with the coarse copy
        d = scene.coarse(p[live] + fwd * t[live][:, None])
        t[live] += np.clip(d - 0.05, 0.0, None) * 0.9
        live = live[(d > 0.055) & (t[live] < 5.0)]
        if not len(live):
            break
    hit = np.where(t < 4.6)[0]
    who = np.full(len(p), -1)
    for _ in range(16):
        q = p[hit] + fwd * t[hit][:, None]
        ds = np.stack([f(q) for f, _ in scene.fields.values()], 1)
        d = ds.min(1)
        t[hit] += np.clip(d * 0.85, -0.03, 0.08)
        who[hit] = ds.argmin(1)
    q = p[hit] + fwd * t[hit][:, None]
    d = scene.whole(q)
    good = np.abs(d) < 0.02
    hit, q = hit[good], q[good]
    img = np.zeros((len(p), 3), np.float32)
    img[:] = (0.105, 0.095, 0.10) if mode != 'sil' else (1, 1, 1)
    if mode == 'sil':
        img[hit] = 0
        return img.reshape(h, w, 3)
    n = np.zeros_like(q)
    col = np.zeros_like(q)
    gloss = np.zeros(len(q), np.float32)
    names = list(scene.fields)
    for k, name in enumerate(names):
        m = who[hit] == k
        if m.any():
            f, paint = scene.fields[name]
            g = np.stack([f(q[m] + np.eye(3, dtype=np.float32)[j] * 0.004) - f(q[m] - np.eye(3, dtype=np.float32)[j] * 0.004) for j in range(3)], -1)
            n[m] = g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-6)
            col[m], gloss[m] = paint(q[m], n[m], mode)
    ao = np.ones(len(q), np.float32)
    for dist, wgt in ((0.05, 0.9), (0.12, 0.7), (0.26, 0.45)):
        ao -= wgt * np.clip(dist - scene.whole(q + n * dist), 0, None) / dist * 0.45
    ao = np.clip(ao, 0.15, 1)
    lit = np.ones(len(q), np.float32)
    s_ = np.full(len(q), 0.05, np.float32)
    for _ in range(14):
        d = scene.coarse(q + n * 0.02 + KEY * s_[:, None]) + 0.012
        lit = np.minimum(lit, np.clip(0.5 + 5.0 * d / np.maximum(s_, 0.05), 0, 1))
        s_ += np.clip(d, 0.03, 0.18)
    ndk = np.clip((n @ KEY + 0.22) / 1.22, 0, 1) * lit
    wrap = np.stack([np.clip((n @ KEY + w_) / (1 + w_), 0, 1) ** 1.2 for w_ in (0.45, 0.25, 0.18)], 1) * (0.25 + 0.75 * lit[:, None])
    light = wrap * np.array([1.55, 1.36, 1.12]) + np.clip(n @ FILL * 0.6 + 0.4, 0, 1)[:, None] * np.array([0.20, 0.26, 0.36]) + (0.5 + 0.5 * n[:, 1:2]) * 0.16
    rim = np.clip(n @ RIM, 0, 1) ** 2 * np.clip(1 + n @ fwd, 0, 1) ** 1.5
    hv = KEY - fwd
    hv = hv / np.linalg.norm(hv)
    spec = np.clip(n @ hv, 0, 1) ** (12 + 180 * gloss) * (0.10 + 0.9 * gloss) * lit
    c = col * light * ao[:, None] + rim[:, None] * np.array([0.75, 0.30, 0.50]) * 0.9 + spec[:, None]
    img[hit] = c / (1 + 0.28 * c)
    return img.reshape(h, w, 3)


class Scene:
    def __init__(self, fields, lo=(-1.35, 5.75, -1.0), hi=(1.35, 9.0, 2.0)):
        self.fields = fields
        self.whole = lambda p: np.stack([f(p) for f, _ in fields.values()], 0).min(0)
        self.coarse = Grid(self.whole, lo, hi)


def lin(h):
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
    return c ** 2.2


LOOKS = {
    'ruby': dict(skin='#e9bd9c', lip='#b8202e', iris='#5b2a12', brow='#1a1416', hair='#0c0b10'),
    'brick': dict(skin='#d9966e', lip='#b56a58', iris='#3f8fc4', brow='#9a4a1c', hair='#a8481a'),
}


def person(name, hair=True):
    H = HF.Head(HF.FORMS[name])
    look = LOOKS[name]
    e, m = H.f['eye'], H.f['mouth']

    def skin(q, n, mode):
        c = np.empty_like(q)
        c[:] = lin(look['skin']) if mode == 'paint' else (0.62, 0.55, 0.50)
        if mode == 'paint':
            x, y = np.abs(q[:, 0]), q[:, 1]
            lip = HF.soft(0.012, -0.006, np.maximum(y - H.lip_top(x), H.lip_low(x) - y)) * (x < m['half'] * 1.02) * (q[:, 2] > 1.1)
            c = c * (1 - lip[:, None]) + lin(look['lip']) * lip[:, None]
            blush = np.exp(-((x - 0.42) / 0.16) ** 2 - ((y - 7.02) / 0.11) ** 2)[:, None] * 0.35
            c = c * (1 - blush * np.array([0.0, 0.42, 0.45], np.float32))
            l = H.eye_local(np.stack([x, y, q[:, 2]], -1))
            edge = np.exp(-(np.clip(l[:, 1] - H.lid_up(l[:, 0]), 0, 1) / 0.016) ** 2) * (np.abs(l[:, 0]) < e['half'] * 1.04) * (l[:, 1] > -0.01) * (l[:, 2] > 0)
            c = c * (1 - 0.93 * edge[:, None])
            b = HF.curve([0.10, 0.28, 0.43, 0.62], look.get('path', [7.505, 7.548, 7.565, 7.510]))(x)
            half = HF.curve([0.10, 0.17, 0.42, 0.62], [0.014, 0.030, 0.026, 0.002])(x)
            brow = HF.soft(1.15, 0.7, np.abs(y - b) / half) * (x > 0.11) * (x < 0.61) * (q[:, 2] > 0.8)
            c = c * (1 - 0.9 * brow[:, None]) + lin(look['brow']) * 0.9 * brow[:, None]
        return c, np.full(len(q), 0.10, np.float32)

    def eye(q, n, mode):
        c = np.empty_like(q)
        c[:] = (0.80, 0.78, 0.76)
        s = np.sign(q[:, 0])
        d = np.stack([np.abs(q[:, 0]) - e['x'] + 0.012, q[:, 1] - e['y'], q[:, 2] - e['z']], -1)
        th = np.arctan2(np.hypot(d[:, 0], d[:, 1] + 0.004), d[:, 2])
        ir = e.get('iris', 0.46)
        k = HF.soft(ir * 1.03, ir * 0.97, th)[:, None]
        iris = lin(look['iris']) * (0.55 + 1.3 * HF.soft(0.5, -1.0, d[:, 1] / (e['r'] * ir)))[:, None] * (1 - 0.75 * HF.soft(ir * 0.78, ir * 0.99, th))[:, None]
        c = c * (1 - k) + iris * k
        pu = HF.soft(ir * 0.46, ir * 0.40, th)[:, None]
        c = c * (1 - pu)
        lid = HF.soft(-0.005, 0.06, H.lid_up(np.clip(H.eye_local(np.stack([np.abs(q[:, 0]), q[:, 1], q[:, 2]], -1))[:, 0], -e['half'], e['half'])) - H.eye_local(np.stack([np.abs(q[:, 0]), q[:, 1], q[:, 2]], -1))[:, 1])
        c = c * (0.45 + 0.55 * lid)[:, None]
        g = np.exp(-((d[:, 0] * s * -1 - 0.030) ** 2 + (d[:, 1] - 0.045) ** 2) / 0.016 ** 2)[:, None]
        return c * (1 - g) + g * 2.2, np.full(len(q), 0.6, np.float32)

    fields = {'skin': (lambda p: H(p), skin), 'eye': (H.ball, eye)}
    if hair and name in HAIR:
        fields['hair'] = (HAIR[name], lambda q, n, mode: (np.tile(lin(look['hair']) if mode == 'paint' else np.array([0.36, 0.34, 0.36], np.float32), (len(q), 1)), np.full(len(q), 0.45, np.float32)))
    return Scene(fields)


def bob(p):
    """A stand-in for Ruby's hair, to judge the face inside its frame."""
    x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]
    out = HF.ell(p, (0, 7.60, 0.42), (0.93, 1.02, 1.12))
    out = HF.smin(out, HF.ell(p, (0, 7.10, 0.30), (0.98, 0.95, 1.02)), 0.4)
    ins = HF.ell(p, (0, 7.45, 0.50), (0.74, 0.90, 0.95))
    d = np.maximum(out, -ins)
    d = np.maximum(d, (6.42 + 0.10 * np.clip(-z + 0.6, 0, 2)) - y)  # cut
    face = np.maximum(np.maximum(x - (0.62 + 0.05 * np.clip(7.3 - y, 0, 1)), y - (7.63 - 0.05 * (x / 0.6) ** 2)), 0.55 - z)
    return np.maximum(d, -face)


def beard(p):
    y, z = p[..., 1], p[..., 2]
    x = np.abs(p[..., 0])
    d = HF.ell(p, (0, 6.42, 1.05), (0.62, 0.56, 0.58))
    d = HF.smin(d, HF.ell(p, (0, 5.95, 1.12), (0.40, 0.55, 0.40)), 0.3)
    d = HF.smin(d, HF.ell(np.stack([x, y, z], -1), (0.60, 6.85, 0.72), (0.14, 0.42, 0.22)), 0.15)
    mouth = HF.ell(p, (0, 6.665, 1.62), (0.17, 0.035, 0.30))
    d = np.maximum(d, y - np.interp(x, [0, 0.10, 0.25, 0.42, 0.60, 0.72], [6.83, 6.84, 6.78, 6.80, 7.10, 7.35]))
    q = np.stack([x, y, z], -1)
    d = HF.smax(d, -mouth, 0.03)
    return HF.smin(d, HF.smin(HF.cone(q, (0.02, 6.80, 1.60), (0.26, 6.72, 1.50), 0.075, 0.085), HF.cone(q, (0.26, 6.72, 1.50), (0.52, 6.82, 1.28), 0.085, 0.02), 0.05), 0.02)


HAIR = {'ruby': bob, 'brick': beard}


def sheet(scene, mode='paint', yaws=(0, -35, -90), size=(400, 520), **kw):
    ims = [view(scene, y, size, mode=mode, **kw) for y in yaws]
    return np.concatenate(ims, 1)


def save(img, path):
    Image.fromarray((np.clip(img, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(path)


if __name__ == '__main__':
    name, out = sys.argv[1], sys.argv[2]
    modes = sys.argv[3].split(',') if len(sys.argv) > 3 else ['clay', 'paint']
    bare = person(name, hair=False) if 'clay' in modes or 'bald' in modes else None
    full = person(name) if 'paint' in modes or 'sil' in modes else None
    rows = [sheet(bare if m in ('clay', 'bald') else full, 'paint' if m == 'bald' else m) for m in modes]
    save(np.concatenate(rows, 0), out)
