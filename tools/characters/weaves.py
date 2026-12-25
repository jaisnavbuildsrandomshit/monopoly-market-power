"""The cloths of the wardrobe, woven here thread by thread: every weave is a height map worked out from how its threads cross,
drawn a little larger than life so that it can be read. python weaves.py [names…] writes game/src/assets/weave/<name>.d.webp
(grey: the light and dark of the weave, one half on average, to be dyed) and <name>.n.webp (the normal's x and y, and roughness).

Everything repeats seamlessly. One picture is `side` game units wide (a unit is two centimetres).
"""
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'game', 'src', 'assets', 'weave')
N = 512


def noise(seed, *sigma):
    """Soft random relief from −1 to 1 or so, seamless; sigma in pixels (one for both ways, or down and across)."""
    s = (sigma * 2)[:2]
    x = ndimage.gaussian_filter(np.random.default_rng(seed).normal(size=(N, N)), s, mode='wrap')
    return x / (2.2 * x.std())


def soft(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def threads(pattern, seed=0, slub=0.0, twist=0.35, crimp=0.8):
    """Weaves warp (upright) and weft (level) threads after `pattern`[weft, warp] (1: the warp lies on top), repeated over the
    picture. Returns height, which thread is on top (1 warp), and how far across that thread a point lies (−1 … 1)."""
    p = np.asarray(pattern, float)
    nf, nw = p.shape
    y, x = (np.mgrid[0:N, 0:N] + 0.5) / N
    wander = slub * 0.25
    u, v = x * nw + wander * noise(seed + 1, 30, 4), y * nf + wander * noise(seed + 2, 4, 30)
    i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    fx, fy = u - i, v - j
    i, j = i % nw, j % nf

    def ride(M, a, b, f, axis):
        """The thread's height where it crosses the others: eased from one crossing to the next."""
        n = M.shape[axis]
        k = (b if axis == 0 else b)
        before, after = np.where(f < 0.5, (k - 1) % n, k), np.where(f < 0.5, k, (k + 1) % n)
        t = soft(0.0, 1.0, np.where(f < 0.5, f + 0.5, f - 0.5))
        at = (lambda q: M[q, a]) if axis == 0 else (lambda q: M[a, q])
        return at(before) * (1 - t) + at(after) * t

    r = np.random.default_rng(seed)
    tw, tf = 1 + slub * r.normal(0, 0.25, nw), 1 + slub * r.normal(0, 0.25, nf)
    ax, ay = (2 * fx - 1) / tw[i], (2 * fy - 1) / tf[j]
    round_ = lambda q: np.sqrt(np.clip(1 - q ** 2, 0, 1))
    hw = round_(ax) + crimp * (ride(p, i, j, fy, 0) * 2 - 1)
    hf = round_(ay) + crimp * (ride(1 - p, j, i, fx, 1) * 2 - 1)
    hw = np.where(np.abs(ax) < 1, hw, -9)
    hf = np.where(np.abs(ay) < 1, hf, -9)
    top = hw > hf
    h = np.maximum(np.maximum(hw, hf), -0.6)
    # Each thread is spun: fine lines run slantwise round it.
    spin = np.where(top, np.sin(2 * np.pi * (v * 1.6 + ax * 0.55)), np.sin(2 * np.pi * (u * 1.6 + ay * 0.55)))
    return h + twist * 0.12 * spin * (h > -0.5), top.astype(float), np.where(top, ax, ay)


def finish(name, side, h, tone, rough, deep):
    """`h` in units of its own, `deep` times that is game units. `tone`: light and dark round 1."""
    s = side / N
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * deep / (2 * s)
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * deep / (2 * s)
    ln = np.sqrt(gx ** 2 + gy ** 2 + 1)
    # The picture's rows run down, the game's v runs up it: flipped twice, y keeps its sign the way three.js reads it.
    nrm = np.stack([-gx / ln * 0.5 + 0.5, gy / ln * 0.5 + 0.5, np.clip(rough, 0.05, 1)], -1)
    tone = np.clip(tone / tone.mean() * 0.5, 0, 1)
    grey = np.where(tone <= 0.0031308, tone * 12.92, 1.055 * tone ** (1 / 2.4) - 0.055)
    os.makedirs(OUT, exist_ok=True)
    save = lambda a, end, q: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUT, f'{name}.{end}.webp'), quality=q, method=6)
    save(np.repeat(grey[..., None], 3, 2), 'd', 82)
    save(nrm, 'n', 86)
    return grey, nrm


def linen():
    r = np.random.default_rng(3)
    n = 56
    p = (np.add.outer(np.arange(n), np.arange(n)) % 2)
    h, top, a = threads(p, 3, slub=0.45, twist=0.5, crimp=0.55)
    warp, weft = 1 + 0.055 * r.normal(size=n), 1 + 0.055 * r.normal(size=n)
    y, x = np.mgrid[0:N, 0:N] * n // N
    tone = np.where(top > 0.5, warp[x], weft[y]) * (0.80 + 0.24 * soft(-0.6, 1.4, h)) * (1 + 0.05 * noise(4, 1.2))
    return 6.0, h, tone, 0.86 + 0.05 * noise(5, 3), 0.022


def herringbone():
    """A two-and-two twill that turns round every eight threads: the zigzag of a good waistcoat."""
    n, block = 64, 8
    j, i = np.mgrid[0:n, 0:n]
    way = (i // block) % 2
    k = i % block
    p = (((np.where(way == 0, k, block - 1 - k) + j) % 4) < 2).astype(float)
    h, top, a = threads(p, 7, slub=0.25, twist=0.6, crimp=0.60)
    tone = np.where(top > 0.5, 1.22, 0.74) * (0.80 + 0.25 * soft(-0.6, 1.5, h)) * (1 + 0.07 * noise(8, 1.1) + 0.05 * noise(9, 5))
    return 6.4, h + 0.25 * noise(10, 1.0), tone, 0.90 + 0.04 * noise(11, 3), 0.024


def twill():
    """Fine wool for trousers and jackets: a two-and-two twill, a little felted."""
    n = 60
    j, i = np.mgrid[0:n, 0:n]
    p = (((i + j) % 4) < 2).astype(float)
    h, top, a = threads(p, 13, slub=0.3, twist=0.3, crimp=0.55)
    h = 0.75 * ndimage.gaussian_filter(h, 1.0, mode='wrap') + 0.30 * noise(14, 0.9)
    tone = np.where(top > 0.5, 1.05, 0.93) * (0.88 + 0.14 * soft(-0.6, 1.4, h)) * (1 + 0.06 * noise(15, 1.0) + 0.05 * noise(16, 6))
    return 5.0, h, tone, 0.92 + 0.03 * noise(17, 3), 0.018


def corduroy():
    """Round cords with a deep groove between, each brushed pile that leans this way and that."""
    y, x = (np.mgrid[0:N, 0:N] + 0.5) / N
    n = 12
    u = x * n + 0.05 * noise(21, 40, 6)
    f = u - np.floor(u)
    cord = np.sqrt(np.clip(1 - np.abs(2 * f - 1) ** 2.6, 0, 1))
    pile = noise(22, 1.6, 0.8)
    h = cord * (1 + 0.05 * noise(23, 9, 3)) + 0.05 * pile * cord
    tone = (0.52 + 0.56 * soft(0.05, 0.75, cord)) * (1 + 0.08 * pile + 0.07 * noise(24, 12, 3))
    return 6.0, h, tone, 0.93 - 0.05 * cord, 0.15


def satin():
    """Long floats: next to no relief, only fine lines the way the warp runs."""
    y, x = (np.mgrid[0:N, 0:N] + 0.5) / N
    line = noise(31, 60, 0.8)
    h = 0.6 * line + 0.5 * noise(32, 22, 1.8)
    return 5.0, h, 1 + 0.035 * line + 0.02 * noise(33, 1.0), 0.40 + 0.03 * line, 0.0032


def velvet():
    """Pile, brushed in places."""
    h = noise(41, 1.0) * 0.6 + noise(42, 2.4) * 0.5
    brushed = noise(43, 34)
    return 6.0, h, 1 + 0.06 * noise(44, 1.0) + 0.10 * brushed, 0.95 + 0 * h, 0.010


def leather():
    """Calf: small flat pebbles between fine creases, no two alike, and here and there a wrinkle."""
    r = np.random.default_rng(51)
    n = 1900
    pts = r.random((n, 2)) * N
    all_ = np.concatenate([pts + [a * N, b * N] for a in (-1, 0, 1) for b in (-1, 0, 1)])
    from scipy.spatial import cKDTree
    y, x = np.mgrid[0:N, 0:N]
    q = np.stack([x + 5 * noise(52, 9), y * 1.0 + 5 * noise(53, 9)], -1).reshape(-1, 2)
    d, i = cKDTree(all_).query(q, k=3)
    d = d.reshape(N, N, 3)
    gap = (d[..., 1] - d[..., 0]) / (d[..., 1] + d[..., 0])
    pebble = soft(0.0, 0.42, gap)
    lift = r.uniform(0.75, 1.0, n)[i.reshape(N, N, 3)[..., 0] % n]
    fold = 1 - soft(0.0, 0.16, np.abs(noise(54, 26, 40)))
    h = pebble * lift - 0.55 * fold * soft(0.2, 0.9, noise(55, 40)) + 0.05 * noise(56, 0.8)
    tone = 0.90 + 0.11 * pebble + 0.06 * noise(57, 16)
    return 7.0, h, tone, 0.50 - 0.10 * pebble + 0.04 * noise(58, 3), 0.015


def knit():
    """Ribbed jersey: rows of little V stitches, every other pair of columns set back."""
    y, x = (np.mgrid[0:N, 0:N] + 0.5) / N
    cols, rows = 32, 40
    u, v = x * cols, y * rows
    i = np.floor(u).astype(int)
    f = u - i
    lean = np.where(i % 2 == 0, f - 0.5, 0.5 - f)
    s = (v + lean * 0.95) % 1.0
    yarn = np.sqrt(np.clip(1 - ((s - 0.5) / 0.52) ** 2, 0, 1)) * np.sqrt(np.clip(1 - (2 * f - 1) ** 2 * 0.80, 0, 1))
    rib = 0.5 + 0.5 * np.cos(2 * np.pi * (x * cols / 4 - 0.25))
    ribbed = soft(0.15, 0.85, rib)
    h = yarn * (0.45 + 0.55 * ribbed) + 1.6 * ribbed + 0.10 * noise(61, 0.9)
    tone = (0.62 + 0.42 * ribbed) * (0.74 + 0.30 * yarn) * (1 + 0.06 * noise(62, 1.0))
    return 5.2, h, tone, 0.92 + 0 * h, 0.045


def shearling():
    """Deep wool in small curls: hundreds of little hooks of twisted fleece, thrown one over another."""
    r = np.random.default_rng(71)
    h = np.full((N, N), -0.5)
    tone = np.full((N, N), 0.62)
    for k in range(1500):
        rad = r.uniform(9, 19)
        a0, turn = r.uniform(0, 2 * np.pi), r.uniform(1.1, 1.75) * np.pi * r.choice([-1, 1])
        c = r.random(2) * N
        base = r.uniform(0, 0.55) + 0.75 * k / 1500
        w0 = r.uniform(4.6, 7.0)
        R = int(rad + w0 + 3)
        yy, xx = np.mgrid[-R:R + 1, -R:R + 1].astype(float)
        yy, xx = yy + (np.floor(c[1]) - c[1]), xx + (np.floor(c[0]) - c[0])
        rho, th = np.hypot(xx, yy), np.arctan2(yy, xx)
        along = ((th - a0) * np.sign(turn)) % (2 * np.pi) / abs(turn)  # 0 … 1 along the hook
        shrink = rad * (1 - 0.42 * along)
        w = w0 * (0.35 + 0.65 * np.sin(np.pi * np.clip(along * 0.92 + 0.06, 0, 1)) ** 0.6)
        off = (rho - shrink) / w
        on = (along < 1) & (np.abs(off) < 1)
        z = base + 0.55 * np.sqrt(np.clip(1 - off ** 2, 0, 1)) + 0.05 * np.sin(off * 9 + along * 5)
        iy, ix = (np.floor(c[1]).astype(int) + np.arange(-R, R + 1)) % N, (np.floor(c[0]).astype(int) + np.arange(-R, R + 1)) % N
        sub = np.ix_(iy, ix)
        better = on & (z > h[sub])
        h[sub] = np.where(better, z, h[sub])
        tone[sub] = np.where(better, (0.70 + 0.34 * np.sqrt(np.clip(1 - off ** 2, 0, 1))) * (0.86 + 0.20 * base) * (1 + 0.05 * np.sin(off * 9 + along * 5)), tone[sub])
    return 7.0, ndimage.gaussian_filter(h, 0.7, mode='wrap'), tone, 0.95 + 0 * h, 0.10


ALL = dict(linen=linen, herringbone=herringbone, twill=twill, corduroy=corduroy, satin=satin, velvet=velvet, leather=leather, knit=knit, shearling=shearling)

if __name__ == '__main__':
    look = next((a[7:] for a in sys.argv if a.startswith('--look=')), None)  # a picture of all of them, plain and lit from the side
    names = [a for a in sys.argv[1:] if not a.startswith('--')] or list(ALL)
    tiles = []
    for name in names:
        side, h, tone, rough, deep = ALL[name]()
        grey, nrm = finish(name, side, h, tone, rough, deep)
        size = [os.path.getsize(os.path.join(OUT, f'{name}.{e}.webp')) // 1024 for e in 'dn']
        print(name, f'{side} units,', *size, 'KB')
        n = nrm[..., :2] * 2 - 1
        z = np.sqrt(np.clip(1 - (n ** 2).sum(-1), 0, 1))
        lit = np.clip(n[..., 0] * -0.45 + n[..., 1] * 0.45 + z * 0.77, 0, 1) * grey ** 2.2 * 2.2
        tiles.append(np.concatenate([grey, np.clip(lit, 0, 1) ** (1 / 2.2)], 0))
    if look:
        Image.fromarray((np.concatenate(tiles, 1) * 255).astype(np.uint8)).resize((min(300 * len(tiles), 2700), min(600, 600))).save(look)
