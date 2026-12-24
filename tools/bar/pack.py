"""Turns a rendered surround into game files. usage: pack.py seat [seat…]
<seat>.webp       the picture, half as wide again on High; light is stored as (kx/(1+kx))^(1/2.2)
<seat>.mask.webp  how much of each spot's light comes from lamps (r), neon (g) and the street (b)
centre → env.webp + env.mask.webp   the whole sphere, small, for reflections"""
import os, sys
import numpy as np, OpenEXR
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); IN = os.environ.get('PANO', os.path.join(HERE, '.cache', 'pano')); OUT = os.path.join(HERE, '../../game/src/assets/bar')
os.makedirs(OUT, exist_ok=True)
KX = 2.5

def read(p):
    ch = {}
    with OpenEXR.File(p, separate_channels=True) as f:
        for part in f.parts:
            for n, c in part.channels.items():
                ch[n] = np.asarray(c.pixels, np.float32)
    def rgb(tag):
        k = [n for n in ch if tag in n]
        return np.stack([next(ch[n] for n in k if n.endswith('.' + c)) for c in 'RGB'], -1)
    return rgb('Combined.') if any('Combined.' in n for n in ch) else rgb('Composite'), {g: rgb('Combined_' + g + '.') for g in ('warm', 'neon', 'street')}

def enc(x):
    x = np.maximum(x, 0) * KX
    return (x / (1 + x)) ** (1 / 2.2)

def save(a, name, size=None, q=88):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    if size:
        im = im.resize(size, Image.LANCZOS)
    im.save(os.path.join(OUT, name), quality=q, method=6)
    print(name, im.size, os.path.getsize(os.path.join(OUT, name)) // 1024, 'KB')

for who in sys.argv[1:]:
    img, g = read(f'{IN}/{who}.exr')
    h, w = img.shape[:2]
    lum = lambda a: a @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    m = np.stack([lum(g[k]) for k in ('warm', 'neon', 'street')], -1)
    # The masks are noisy, the picture is not: average the noise away before dividing.
    s = 4
    mm = m[:h // s * s, :w // s * s].reshape(h // s, s, w // s, s, 3).mean((1, 3))
    from scipy.ndimage import gaussian_filter
    mm = gaussian_filter(mm, (1.0, 1.0, 0))
    mm = mm / np.maximum(mm.sum(-1, keepdims=True), 1e-6)
    name = 'env' if who == 'centre' else who
    if who == 'centre':
        save(enc(img), 'env.webp', (512, 256), 92)
        save(mm, 'env.mask.webp', (128, 64), 90)
        continue
    save(enc(img), f'{who}.webp', None if w <= 5120 else (5120, round(h * 5120 / w)))
    save(enc(img), f'{who}.lite.webp', (2560, round(h * 2560 / w)), 84)
    save(mm, f'{who}.mask.webp', (640, round(h * 640 / w)), 86)
    Image.fromarray((np.clip(enc(img), 0, 1) * 255).astype(np.uint8)).resize((1600, round(h * 1600 / w))).save(f'{IN}/{who}.png')
