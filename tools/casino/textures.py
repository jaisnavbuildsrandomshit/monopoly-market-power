"""Procedural textures for the casino hall (numpy + Pillow). Every image is our own drawing.

`make_all(outdir)` writes PNGs; the Blender script loads them. Sizes are small (most 512 or 1024).
"""
import math
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy import ndimage as ndi

FONT = '/usr/share/fonts/truetype/freefont/FreeSansBold.ttf'


def rs(seed):
    return np.random.RandomState(seed)


def fbm(n, seed, scales=(4, 8, 16, 32, 64), gains=None, aniso=(1, 1)):
    """Tileable fractal noise in 0..1. `aniso` stretches the noise (grain)."""
    r = rs(seed)
    out = np.zeros((n, n), np.float32)
    amp = 1.0
    tot = 0.0
    for i, s in enumerate(scales):
        sx = max(1, int(s * aniso[0]))
        sy = max(1, int(s * aniso[1]))
        g = r.rand(sy, sx).astype(np.float32)
        z = ndi.zoom(np.tile(g, (3, 3)), (n / sy, n / sx), order=3, mode='wrap')
        z = z[n:2 * n, n:2 * n] if z.shape[0] >= 2 * n else z[:n, :n]
        out += amp * z[:n, :n]
        tot += amp
        amp *= 0.55 if gains is None else gains[i]
    out /= tot
    out -= out.min()
    out /= max(1e-6, out.max())
    return out


def save(a, path, mode=None):
    a = np.clip(a, 0, 1)
    img = Image.fromarray((a * 255 + 0.5).astype(np.uint8), mode)
    img.save(path)


def mix(c0, c1, t):
    c0 = np.array(c0, np.float32) / 255
    c1 = np.array(c1, np.float32) / 255
    return c0 + (c1 - c0) * t[..., None]


def wood(n=1024, seed=3):
    """Mahogany with long grain along x and darker figure streaks."""
    g = fbm(n, seed, scales=(2, 5, 12, 30), aniso=(1, 14))
    ring = np.sin((g * 18 + np.linspace(0, 6, n)[:, None] * 0.0) * math.pi)
    fine = fbm(n, seed + 9, scales=(3, 24, 90), aniso=(1, 90))
    t = 0.45 * (ring * 0.5 + 0.5) * 0.6 + 0.4 * g + 0.25 * fine
    t = (t - t.min()) / (t.max() - t.min())
    col = mix((52, 20, 12), (128, 62, 36), t)
    col *= (0.82 + 0.3 * fine)[..., None]
    rough = 0.55 + 0.25 * fine
    return col, rough


def marble(n=1024, seed=5, base=((10, 50, 36), (34, 104, 76)), vein=(226, 218, 186), nveins=5):
    """Deep green marble with pale ridged veins that branch and fade."""
    cloud = fbm(n, seed + 4, scales=(2, 4, 9, 20, 50))
    x = (np.arange(n)[None, :] + np.zeros((n, 1))) / n
    y = (np.arange(n)[:, None] + np.zeros((1, n))) / n
    t1 = fbm(n, seed, scales=(2, 3, 6, 12, 24), gains=(1.0, 0.8, 0.5, 0.4, 0.3))
    t2 = fbm(n, seed + 1, scales=(2, 4, 8, 16, 32), gains=(1.0, 0.8, 0.5, 0.4, 0.3))
    r = rs(seed)
    a1 = 2 * (x * 2 + y * 1) + 1.5 * t1
    a2 = 3 * (x * -1 + y * 2) + 1.8 * t2
    v = (1 - np.abs(np.sin(math.pi * a1))) ** 55 + 0.5 * (1 - np.abs(np.sin(math.pi * a2))) ** 80
    v = np.clip(v * (0.4 + 1.2 * cloud), 0, 1)
    col = mix(base[0], base[1], cloud ** 1.3)
    col = col * (0.9 + 0.2 * fbm(n, seed + 7, scales=(40, 90, 200), gains=(1, 1, 1)))[..., None]
    vm = v[..., None] * 0.7
    col = col * (1 - vm) + (np.array(vein, np.float32) / 255) * vm
    return col


def damask(n=512, seed=7):
    """Oxblood damask: an ogee lattice of lens-shaped flowers, raised flock on a satin ground."""
    S4 = 4
    N = n * S4
    img = Image.new('L', (N, N), 0)
    d = ImageDraw.Draw(img)

    def lens(cx, cy, hw, hh, fill, k=0.9):
        pts = []
        for i in range(0, 361, 4):
            t = math.radians(i)
            y = math.cos(t)
            x = math.sin(t) * (1 - abs(y) ** 3.0) ** 0.5 * 1.0
            pts.append((cx + x * hw, cy - y * hh))
        d.polygon(pts, fill=fill)

    def flower(cx, cy, s):
        lens(cx, cy, s * 0.36, s * 0.92, 255)
        lens(cx, cy, s * 0.22, s * 0.7, 0)
        lens(cx, cy, s * 0.13, s * 0.5, 255)
        lens(cx, cy, s * 0.05, s * 0.3, 0)
        for dy in (-0.62, 0.62):
            d.ellipse([cx - s * 0.07, cy + dy * s - s * 0.07, cx + s * 0.07, cy + dy * s + s * 0.07], fill=255)
        for k in (-1, 1):
            lens(cx + k * s * 0.34, cy, s * 0.16, s * 0.34, 255)
            lens(cx + k * s * 0.34, cy, s * 0.07, s * 0.2, 0)

    def frame(cx, cy, s):
        # four leaf scrolls linking the lattice, drawn as small lenses at the diagonal
        for kx in (-1, 1):
            for ky in (-1, 1):
                lens(cx + kx * s * 0.5, cy + ky * s * 0.5, s * 0.1, s * 0.3, 255)

    s = N * 0.2
    for ox in (-N, 0, N):
        for oy in (-N, 0, N):
            for (fx, fy) in [(0.25, 0.25), (0.75, 0.25), (0.0, 0.75), (0.5, 0.75), (1.0, 0.75)]:
                flower(N * fx + ox, N * fy + oy, s)
            for (fx, fy) in [(0.5, 0.25), (0.0, 0.25), (1.0, 0.25), (0.25, 0.75), (0.75, 0.75)]:
                frame(N * fx + ox, N * fy + oy, s * 0.55)
    img = img.resize((n, n), Image.LANCZOS)
    m = np.asarray(img.filter(ImageFilter.GaussianBlur(0.8)), np.float32) / 255
    nz = fbm(n, seed, scales=(64, 128, 256), gains=(1, 1, 1))
    grain = fbm(n, seed + 3, scales=(120, 250), gains=(1, 1))
    base = np.array((104, 18, 34), np.float32) / 255
    col = base * (0.5 + 0.5 * m)[..., None] * (0.86 + 0.28 * nz)[..., None]
    col = col + np.array((0.06, 0.0, 0.012)) * m[..., None] * (0.7 + 0.6 * grain)[..., None]
    return col, 0.86 - 0.3 * m


def silk(n=512, seed=14):
    """Green silk with a satin stripe and a fine gold pinstripe."""
    x = np.arange(n)[None, :] + np.zeros((n, 1))
    stripe = ((x % 64) < 28).astype(np.float32)
    nz = fbm(n, seed, scales=(100, 200), gains=(1, 1))
    col = np.array((12, 58, 44), np.float32)[None, None] / 255 * (0.7 + 0.45 * stripe[..., None]) * (0.9 + 0.2 * nz)[..., None]
    pin = ((x % 64) == 30).astype(np.float32)[..., None]
    col = col * (1 - pin) + np.array((0.5, 0.38, 0.16), np.float32) * pin
    return col


def curtain(n=512, seed=8):
    nz = fbm(n, seed, scales=(32, 96, 256), gains=(1, 1, 1))
    col = np.array((70, 8, 20), np.float32)[None, None] / 255 * (0.75 + 0.5 * nz)[..., None]
    return col


def leather(n=512, seed=9):
    """Oxblood buttoned leather: pebbled grain colour and a matching normal map."""
    r = rs(seed)
    pts = r.rand(900, 2) * n
    from scipy.spatial import cKDTree
    tree = cKDTree(np.vstack([pts + [dx, dy] for dx in (-n, 0, n) for dy in (-n, 0, n)]))
    yy, xx = np.mgrid[0:n, 0:n]
    d, _ = tree.query(np.stack([xx.ravel(), yy.ravel()], 1), k=2)
    cell = (d[:, 1] - d[:, 0]).reshape(n, n)
    cell = np.clip(cell / 9.0, 0, 1)
    h = cell ** 0.7 + 0.15 * fbm(n, seed + 1, scales=(64, 128, 256), gains=(1, 1, 1))
    gx = np.roll(h, -1, 1) - np.roll(h, 1, 1)
    gy = np.roll(h, -1, 0) - np.roll(h, 1, 0)
    nrm = np.stack([-gx * 3.2, gy * 3.2, np.ones_like(h)], -1)
    nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    nmap = nrm * 0.5 + 0.5
    col = np.array((86, 24, 26), np.float32)[None, None] / 255 * (0.9 + 0.14 * h)[..., None]
    return col, nmap


def brushed(n=512, seed=10):
    """Metal map: R unused (1), G roughness (brushed lines), B metalness."""
    g = fbm(n, seed, scales=(2, 8, 64, 256), aniso=(1, 40), gains=(1, 1, 1, 1))
    out = np.zeros((n, n, 3), np.float32)
    out[..., 0] = 1
    out[..., 1] = 0.18 + 0.2 * g
    out[..., 2] = 1
    return out


def plaster(n=512, seed=11, tint=(214, 196, 160)):
    nz = fbm(n, seed, scales=(8, 32, 128), gains=(1, 1, 1))
    return np.array(tint, np.float32)[None, None] / 255 * (0.9 + 0.18 * nz)[..., None]


def gold_leaf(n=512, seed=12):
    nz = fbm(n, seed, scales=(6, 24, 96), gains=(1, 1, 1))
    out = np.zeros((n, n, 3), np.float32)
    out[..., 0] = 1
    out[..., 1] = 0.28 + 0.22 * nz
    out[..., 2] = 1
    return out


def carpet(n=2048):
    """Art-deco carpet: a field of linked fans, a medallion in the middle and a wide border."""
    S = n
    img = Image.new('RGB', (S, S), (58, 12, 24))
    d = ImageDraw.Draw(img)
    gold = (196, 156, 74)
    teal = (22, 76, 74)
    cream = (214, 190, 140)
    deep = (34, 6, 14)
    cell = S // 12  # a field of fans, 12 across the 9.6 m room
    for j in range(-1, 28):
        for i in range(-1, 14):
            cx = i * cell + (cell // 2 if j % 2 else 0)
            cy = j * cell * 0.5
            for k, (r, col) in enumerate([(cell * 0.5, gold), (cell * 0.42, deep), (cell * 0.34, teal), (cell * 0.26, deep), (cell * 0.18, gold), (cell * 0.09, deep)]):
                d.pieslice([cx - r, cy - r, cx + r, cy + r], 180, 360, fill=col)
    # border: bands and a running diamond chain
    b = int(S * 0.115)
    for (x0, y0, x1, y1) in [(0, 0, S, b), (0, S - b, S, S), (0, 0, b, S), (S - b, 0, S, S)]:
        d.rectangle([x0, y0, x1, y1], fill=(46, 8, 18))
    d.rectangle([b * 0.2, b * 0.2, S - b * 0.2, S - b * 0.2], outline=gold, width=10)
    d.rectangle([b * 0.28, b * 0.28, S - b * 0.28, S - b * 0.28], outline=cream, width=3)
    d.rectangle([b * 0.92, b * 0.92, S - b * 0.92, S - b * 0.92], outline=gold, width=10)
    d.rectangle([b * 0.84, b * 0.84, S - b * 0.84, S - b * 0.84], outline=cream, width=3)
    step = b * 0.5
    t = b * 0.2 + step
    mid = b * 0.56
    while t < S - b * 0.45:
        for (px, py) in [(t, mid), (t, S - mid), (mid, t), (S - mid, t)]:
            rr = step * 0.36
            d.polygon([(px, py - rr), (px + rr, py), (px, py + rr), (px - rr, py)], fill=teal if int(t / step) % 2 else gold)
        t += step
    # centre medallion under the table
    c = S // 2
    for k, (r, col) in enumerate([(S * 0.2, gold), (S * 0.19, (40, 8, 18)), (S * 0.17, teal), (S * 0.14, (40, 8, 18)), (S * 0.12, gold), (S * 0.105, (58, 12, 24))]):
        d.ellipse([c - r, c - r, c + r, c + r], fill=col)
    for k in range(16):
        a = k * math.pi / 8
        d.polygon([(c + math.cos(a) * S * 0.12, c + math.sin(a) * S * 0.12), (c + math.cos(a + 0.12) * S * 0.18, c + math.sin(a + 0.12) * S * 0.18), (c + math.cos(a - 0.12) * S * 0.18, c + math.sin(a - 0.12) * S * 0.18)], fill=cream if k % 2 else gold)
    a = np.asarray(img, np.float32) / 255
    nz = fbm(S, 21, scales=(200, 400, 800), gains=(1, 1, 1))
    a *= (0.6 + 0.3 * nz)[..., None]
    return a


def art(n=1024):
    """Three abstract deco drawings in a 3x1 atlas (each 1/3 wide): sunburst, overlapping rings, stepped towers."""
    W, H = n * 3 // 2, n
    img = Image.new('RGB', (W, H), (20, 16, 24))
    d = ImageDraw.Draw(img)
    cw = W // 3
    # 1: sunburst over a stepped sea
    x0 = 0
    d.rectangle([x0, 0, x0 + cw, H], fill=(24, 44, 60))
    cx, cy = x0 + cw / 2, H * 0.62
    for k in range(18):
        a0 = math.pi + k * math.pi / 18
        a1 = a0 + math.pi / 36
        d.polygon([(cx, cy), (cx + math.cos(a0) * H, cy + math.sin(a0) * H), (cx + math.cos(a1) * H, cy + math.sin(a1) * H)], fill=(232, 170, 70) if k % 2 else (196, 80, 60))
    d.ellipse([cx - H * 0.14, cy - H * 0.14, cx + H * 0.14, cy + H * 0.14], fill=(246, 220, 140))
    for k in range(6):
        d.rectangle([x0, cy + k * H * 0.07, x0 + cw, H], fill=(14 + k * 4, 40 + k * 10, 62 + k * 8) if k % 2 else (10, 28, 46))
    # 2: rings
    x0 = cw
    d.rectangle([x0, 0, x0 + cw, H], fill=(34, 14, 26))
    cols = [(210, 160, 70), (170, 40, 60), (40, 130, 120), (240, 220, 180)]
    for k, (dx, dy) in enumerate([(-0.18, -0.12), (0.18, -0.12), (0, 0.12), (-0.1, 0.3), (0.1, 0.3)]):
        r = H * (0.25 - 0.015 * k)
        px, py = x0 + cw / 2 + dx * cw, H / 2 + dy * H
        d.ellipse([px - r, py - r, px + r, py + r], outline=cols[k % 4], width=int(H * 0.025))
    # 3: towers
    x0 = 2 * cw
    d.rectangle([x0, 0, x0 + cw, H], fill=(18, 52, 46))
    for k in range(7):
        w = cw * 0.11
        hh = H * (0.25 + 0.5 * abs(math.sin(k * 1.9 + 0.5)))
        bx = x0 + cw * 0.1 + k * cw * 0.115
        for s in range(5):
            d.rectangle([bx + s * w * 0.1, H - hh + s * hh * 0.07, bx + w - s * w * 0.1, H], fill=(210, 170, 80) if (k + s) % 2 else (150, 40, 50))
    d.ellipse([x0 + cw * 0.62, H * 0.1, x0 + cw * 0.9, H * 0.1 + cw * 0.28], fill=(240, 226, 190))
    return np.asarray(img, np.float32) / 255


def art_wide(w=1536, h=384):
    """A wide deco night skyline: a big moon, stepped towers with lit windows, a gold bridge and stars."""
    img = Image.new('RGB', (w, h))
    d = ImageDraw.Draw(img)
    for y in range(h):
        t = y / h
        d.line([(0, y), (w, y)], fill=(int(10 + 40 * t), int(18 + 70 * t), int(46 + 70 * t)))
    r = rs(3)
    for _ in range(140):
        x, y = r.randint(w), r.randint(int(h * 0.6))
        d.ellipse([x - 1, y - 1, x + 1, y + 1], fill=(235, 225, 190))
    d.ellipse([w * 0.74, h * 0.08, w * 0.74 + h * 0.36, h * 0.08 + h * 0.36], fill=(244, 226, 170))
    d.ellipse([w * 0.74 + 10, h * 0.08 - 4, w * 0.74 + h * 0.36 + 10, h * 0.08 + h * 0.36 - 4], fill=(14, 40, 78))
    x = 0
    k = 0
    while x < w:
        bw = int(w * (0.035 + 0.03 * r.rand()))
        bh = int(h * (0.3 + 0.5 * r.rand()))
        for s in range(5):
            d.rectangle([x + s * bw * 0.08, h - bh + s * bh * 0.05, x + bw - s * bw * 0.08, h], fill=(16 + s * 3, 26 + s * 3, 44 + s * 4))
        for wy in range(h - bh + 12, h - 6, 14):
            for wx in range(x + 6, x + bw - 6, 10):
                if r.rand() < 0.45:
                    d.rectangle([wx, wy, wx + 4, wy + 7], fill=(236, 190, 90))
        x += bw + int(w * 0.004)
        k += 1
    d.line([(0, h * 0.78), (w, h * 0.78)], fill=(206, 160, 70), width=5)
    for i in range(0, w, 48):
        d.line([(i, h * 0.78), (i + 24, h * 0.9)], fill=(206, 160, 70), width=2)
    return np.asarray(img, np.float32) / 255


def neon(text, color, w=1024, h=256, pad=0.12):
    """A neon sign: monoline tubes from the skeleton of bold text, glowing. Returns RGB emission (linear-ish) and a plain mask."""
    from skimage.morphology import skeletonize
    S = 2
    big = Image.new('L', (w * S, h * S), 0)
    d = ImageDraw.Draw(big)
    size = int(h * S * 0.7)
    f = ImageFont.truetype(FONT, size)
    while d.textlength(text, font=f) > w * S * (1 - 2 * pad) and size > 20:
        size -= 6
        f = ImageFont.truetype(FONT, size)
    d.text((w * S / 2, h * S / 2), text, font=f, fill=255, anchor='mm')
    sk = skeletonize(np.asarray(big) > 128)
    tube = ndi.binary_dilation(sk, iterations=int(h * S * 0.022))
    core = ndi.binary_dilation(sk, iterations=max(1, int(h * S * 0.009)))
    tube_i = Image.fromarray((tube * 255).astype(np.uint8)).resize((w, h), Image.LANCZOS)
    core_i = Image.fromarray((core * 255).astype(np.uint8)).resize((w, h), Image.LANCZOS)
    t = np.asarray(tube_i, np.float32) / 255
    c = np.asarray(core_i, np.float32) / 255
    glow = ndi.gaussian_filter(t, h * 0.03) * 0.55
    col = np.array([int(color[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
    rgb = col[None, None] * np.clip(t * 1.0 + glow, 0, 1)[..., None]
    rgb = rgb * (1 - c[..., None] * 0.8) + (c[..., None] * 0.8) * (col * 0.35 + 0.65)[None, None]
    return np.clip(rgb, 0, 1), np.clip(t + glow, 0, 1)


def slot_strip(seed, w=256, h=1024):
    """A tall strip of three reels (symbols) for a slot screen; the game scrolls it."""
    r = rs(seed)
    img = Image.new('RGB', (w, h), (18, 8, 20))
    d = ImageDraw.Draw(img)
    f = ImageFont.truetype(FONT, 58)
    fb = ImageFont.truetype(FONT, 34)
    syms = ['7', '$', 'BAR', '*', 'W', 'o']
    cols = [(255, 70, 70), (90, 255, 150), (255, 220, 80), (110, 220, 255), (255, 255, 255), (255, 130, 220)]
    cw = w // 3
    for c in range(3):
        d.rectangle([c * cw + 3, 0, (c + 1) * cw - 3, h], fill=(244, 238, 224))
        for row in range(h // 128):
            i = int(r.randint(len(syms)))
            ff = fb if syms[i] == 'BAR' else f
            col = cols[i] if syms[i] != '*' or True else (0, 0, 0)
            if col == (255, 255, 255):
                col = (30, 30, 30)
            d.text((c * cw + cw / 2, row * 128 + 64), syms[i], font=ff, fill=col, anchor='mm')
            d.line([(c * cw + 6, row * 128), ((c + 1) * cw - 6, row * 128)], fill=(200, 190, 170), width=2)
    return np.asarray(img, np.float32) / 255


def roulette_cloth(w=512, h=1280):
    """The betting layout, printed on green baize: 0 and 00, 36 numbers in three columns, dozens and chances."""
    img = Image.new('RGB', (w, h), (14, 82, 52))
    base = np.asarray(img, np.float32) / 255
    base *= (0.88 + 0.25 * fbm(max(w, h), 31, scales=(64, 128, 256), gains=(1, 1, 1))[:h, :w])[..., None]
    img = Image.fromarray((np.clip(base, 0, 1) * 255).astype(np.uint8))
    d = ImageDraw.Draw(img)
    f = ImageFont.truetype(FONT, 34)
    fs = ImageFont.truetype(FONT, 24)
    line = (236, 214, 150)
    red = {1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36}
    x0, y0 = 70, 120
    cw, ch = 120, 78
    # zeros across the top
    for k, t in enumerate(['0', '00']):
        d.rectangle([x0 + k * cw * 1.5, y0 - ch, x0 + (k + 1) * cw * 1.5, y0], outline=line, width=3)
        d.text((x0 + (k + 0.5) * cw * 1.5, y0 - ch / 2), t, font=f, fill=(120, 230, 150), anchor='mm')
    for n in range(1, 37):
        row = (n - 1) // 3
        col = (n - 1) % 3
        bx, by = x0 + col * cw, y0 + row * ch
        if n in red:
            d.ellipse([bx + cw * 0.18, by + ch * 0.12, bx + cw * 0.82, by + ch * 0.88], fill=(170, 28, 36))
        else:
            d.ellipse([bx + cw * 0.18, by + ch * 0.12, bx + cw * 0.82, by + ch * 0.88], fill=(16, 16, 18))
        d.rectangle([bx, by, bx + cw, by + ch], outline=line, width=3)
        d.text((bx + cw / 2, by + ch / 2), str(n), font=f, fill=(246, 238, 220), anchor='mm')
    yb = y0 + 12 * ch
    for k, t in enumerate(['1st 12', '2nd 12', '3rd 12']):
        d.rectangle([x0 + cw * 3, y0 + k * 4 * ch, x0 + cw * 3 + 90, y0 + (k + 1) * 4 * ch], outline=line, width=3)
        tt = Image.new('RGBA', (4 * ch, 60), (0, 0, 0, 0))
        ImageDraw.Draw(tt).text((2 * ch, 30), t, font=fs, fill=(236, 214, 150), anchor='mm')
        tt = tt.rotate(-90, expand=True)
        img.paste(tt, (int(x0 + cw * 3 + 14), int(y0 + k * 4 * ch)), tt)
    for k in range(3):
        d.rectangle([x0 + k * cw, yb, x0 + (k + 1) * cw, yb + 60], outline=line, width=3)
        d.text((x0 + (k + 0.5) * cw, yb + 30), '2 to 1', font=fs, fill=line, anchor='mm')
    return np.asarray(img, np.float32) / 255


def wheel_ring(n=512):
    """Top of a roulette wheel: 37 pockets round a ring, red, black and green, numbers in gold."""
    order = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26]
    red = {1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36}
    img = Image.new('RGB', (n, n), (40, 20, 12))
    d = ImageDraw.Draw(img)
    c = n / 2
    f = ImageFont.truetype(FONT, int(n * 0.035))
    for k, v in enumerate(order):
        a0 = math.radians(-90 + k * 360 / 37 - 360 / 74)
        a1 = a0 + math.radians(360 / 37)
        col = (20, 120, 70) if v == 0 else ((170, 28, 36) if v in red else (14, 14, 16))
        d.pieslice([c - n * 0.36, c - n * 0.36, c + n * 0.36, c + n * 0.36], math.degrees(a0), math.degrees(a1), fill=col, outline=(190, 150, 70), width=2)
    d.ellipse([c - n * 0.28, c - n * 0.28, c + n * 0.28, c + n * 0.28], fill=(70, 34, 18), outline=(190, 150, 70), width=3)
    for k, v in enumerate(order):
        a = math.radians(-90 + k * 360 / 37)
        d.text((c + math.cos(a) * n * 0.32, c + math.sin(a) * n * 0.32), str(v), font=f, fill=(236, 214, 150), anchor='mm')
    d.ellipse([c - n * 0.2, c - n * 0.2, c + n * 0.2, c + n * 0.2], fill=(120, 70, 36))
    return np.asarray(img, np.float32) / 255


def write(path, rgb, linear=False):
    a = np.clip(rgb, 0, 1)
    Image.fromarray((a * 255 + 0.5).astype(np.uint8)).save(path)


def make_all(out):
    os.makedirs(out, exist_ok=True)
    col, rough = wood()
    write(f'{out}/wood.png', col)
    write(f'{out}/marble.png', marble())
    write(f'{out}/marble_dark.png', marble(seed=15, base=((14, 14, 18), (44, 42, 50)), vein=(214, 196, 140), nveins=3))
    col, rough = damask()
    write(f'{out}/damask.png', col)
    write(f'{out}/curtain.png', curtain())
    write(f'{out}/silk.png', silk())
    col, nm = leather()
    write(f'{out}/leather.png', col)
    write(f'{out}/leather_n.png', nm)
    write(f'{out}/brass_mr.png', brushed())
    write(f'{out}/gold_mr.png', gold_leaf())
    write(f'{out}/plaster.png', plaster())
    write(f'{out}/plaster_dark.png', plaster(seed=13, tint=(70, 52, 40)))
    write(f'{out}/plaster_green.png', plaster(seed=17, tint=(30, 66, 54)))
    write(f'{out}/carpet.png', carpet())
    write(f'{out}/art.png', art())
    write(f'{out}/art_wide.png', art_wide())
    write(f'{out}/roulette_cloth.png', roulette_cloth())
    write(f'{out}/wheel_ring.png', wheel_ring())
    for i in range(4):
        write(f'{out}/slot_{i}.png', slot_strip(40 + i))
    for key, text, color in [('market', 'MARKET POWER', '#ffb347'), ('jackpot', 'JACKPOT', '#ff3d9a'), ('highstakes', 'HIGH STAKES', '#3fe0ff'), ('allin', 'ALL IN', '#b06bff')]:
        rgb, mask = neon(text, color, 1024, 256)
        write(f'{out}/neon_{key}.png', rgb)


if __name__ == '__main__':
    import sys
    make_all(sys.argv[1])
