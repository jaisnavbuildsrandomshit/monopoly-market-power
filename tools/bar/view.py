"""The view from the window, made twice as sharp: the picture is enlarged and redrawn in overlapping squares by the local
image service (/opt/ai/serve.py), then joined. Also draws the map of its avenues, along which the game lets cars run.
usage: view.py in.png          writes .cache/prints/city.png and game/src/assets/bar/{city,roads}.webp"""
import json, os, sys, urllib.request
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT, TMP = os.path.join(HERE, '../../game/src/assets/bar'), os.path.join(HERE, '.cache/view')
os.makedirs(TMP, exist_ok=True)
SAY = ('night aerial photo of a casino strip in a dense city, glowing avenues of car lights, giant ferris wheels lit magenta and gold, resort towers with thousands '
       'of tiny lit windows, purple dusk sky, mountains on the horizon, extremely sharp, fine detail, long exposure, photorealistic')
NO = 'text, letters, blurry, soft, noise, illustration, 3d render, painting, people'


def ask(**j):
    r = urllib.request.Request('http://127.0.0.1:7801', data=json.dumps(j).encode())
    return json.loads(urllib.request.urlopen(r, timeout=3000).read())


src = Image.open(sys.argv[1]).convert('RGB')
W, H = src.width * 2, src.height * 2
big = src.resize((W, H), Image.LANCZOS)
S, row = 1024, 0
xs = [round(i * (W - S) / 3) for i in range(4)]
if '--join' not in sys.argv:
    for k, x in enumerate(xs):  # only the part that can be seen over the gaming floor
        big.crop((x, row, x + S, row + S)).save(f'{TMP}/in{k}.png')
        print(ask(prompt=SAY, negative=NO, w=S, h=S, steps=12, cfg=1.5, seed=7, init=f'{TMP}/in{k}.png', strength=0.34, control=[[6, f'{TMP}/in{k}.png', 0.65]], out=f'{TMP}/out{k}.png'), flush=True)
acc, wt = np.zeros((H, W, 3)), np.zeros((H, W, 1))
acc += np.asarray(big, float) * 1e-3
wt += 1e-3
ramp = lambda n, e: np.clip(np.minimum(np.arange(n) + 1, n - np.arange(n)) / e, 0, 1)
for k, x in enumerate(xs):
    im = np.asarray(Image.open(f'{TMP}/out{k}.png').convert('RGB').resize((S, S)), float)
    a = np.asarray(big.crop((x, row, x + S, row + S)), float)
    im = (im - im.mean((0, 1))) * (a.std((0, 1)) / im.std((0, 1))) + a.mean((0, 1))  # keep the light of the whole
    rx = ramp(S, 230)
    if k == 0:
        rx[:S // 2] = 1
    if k == 3:
        rx[S // 2:] = 1
    ry = np.ones(S)
    ry[-160:] = np.linspace(1, 0, 160)
    w = (rx[None, :] * ry[:, None])[..., None]
    acc[row:row + S, x:x + S] += im * w
    wt[row:row + S, x:x + S] += w
city = Image.fromarray(np.clip(acc / wt, 0, 255).astype(np.uint8))
city.save(os.path.join(HERE, '.cache/prints/city.png'))
city.save(os.path.join(OUT, 'city.webp'), quality=86, method=6)
print('city', city.size, os.path.getsize(os.path.join(OUT, 'city.webp')) // 1024, 'KB')

# The avenues, as they lie in the picture: where they run, how wide, and whether cars come (1) or go (0).
ROADS = [
    (0, [(1925, 440, 22), (1985, 498, 34), (2040, 550, 44), (2085, 600, 52), (2130, 650, 60), (2178, 700, 72), (2240, 752, 82), (2290, 850, 88), (2350, 950, 95), (2425, 1060, 105)]),
    (1, [(1962, 615, 18), (1966, 670, 24), (1946, 735, 30), (1912, 800, 36), (1884, 870, 42), (1858, 940, 48), (1822, 1060, 56)]),
    (0, [(1893, 668, 14), (1866, 740, 22), (1836, 800, 28), (1796, 870, 32), (1762, 940, 36), (1716, 1060, 42)]),
    (1, [(1806, 500, 8), (1900, 548, 10), (2010, 588, 11), (2150, 644, 12)]),
]


def roads(w=768, h=320):
    """red: how much of a road is here; green: how far along it (near cars take longer strides); blue: which way."""
    k = w / 3072
    best = np.full((h, w), 1e9)
    out = np.zeros((h, w, 3))
    Y, X = np.mgrid[0:h, 0:w].astype(float)
    for n, (way, pts) in enumerate(ROADS):
        far = 0.0
        for (x0, y0, w0), (x1, y1, w1) in zip(pts, pts[1:]):
            ax, ay, bx, by = x0 * k, y0 * k, x1 * k, y1 * k
            L = np.hypot(bx - ax, by - ay)
            t = np.clip(((X - ax) * (bx - ax) + (Y - ay) * (by - ay)) / L ** 2, 0, 1)
            d = np.hypot(X - ax - t * (bx - ax), Y - ay - t * (by - ay))
            half = (w0 + (w1 - w0) * t) * k / 2
            step = L / ((w0 + w1) * k / 2)  # a car's length in the picture grows with the road's width
            q = d / np.maximum(half, 0.6)
            on = np.clip(1.25 - q, 0, 1)
            m = (q < best) & (q < 2.2)
            best[m] = q[m]
            out[m] = np.stack([on, (far + t * step) / 22.0 % 1.0, np.full_like(on, way)], -1)[m]
            far += step
        print('road', n, 'is', round(far, 1), 'widths long')
    Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUT, 'roads.png'), optimize=True)


roads()
