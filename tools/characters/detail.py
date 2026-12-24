"""Asks the local picture model (RealVisXL Lightning behind a small HTTP service on :7801) to turn the evenly lit
pictures of faces.py into photographs:  python detail.py front|sides [names…]
The faces are invented; nobody real is described or used."""
import json
import os
import sys
import urllib.request

import numpy as np
from PIL import Image

W = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.cache', 'faces')
WHO = dict(
    zara='a beautiful 34 year old Black woman with deep brown skin, shaved head, neutral expression, nude brown lipstick, thin old scar through one eyebrow',
    ruby='a beautiful 36 year old Chinese woman, shaved head, neutral expression, deep red lipstick, winged eyeliner',
    brick='a rugged 46 year old bald white man, retired boxer, once broken nose, short ginger stubble, light freckles, weathered skin, pale blue eyes, calm expression',
    vik='a gaunt 40 year old man of mixed heritage with light brown skin, shaved head, tired eyes, dark stubble, thick eyebrows, neutral expression',
    odile='an elegant 46 year old white woman, pale skin, high cheekbones, hair pulled tightly back, dark plum lipstick, soft grey eyeshadow, fine lines, neutral expression',
    lucien='a handsome 34 year old man with light olive skin, shaved head, trimmed dark moustache and short goatee, green eyes, neutral expression',
)
SEED = dict(zara=11, ruby=3, brick=5, vik=8, odile=4, lucien=6)
which, names = sys.argv[1], sys.argv[2:] or list(WHO)
r = np.random.default_rng(1)
for n in names:
    for view in (('front',) if which == 'front' else ('left', 'right')):
        src = os.path.join(W, f'{n}_{view}.png')
        a = np.asarray(Image.open(src).convert('RGB'), np.float32)
        on = (a.min(-1) < 225)[..., None]
        a = a + r.normal(0, 5.5, a.shape[:2])[..., None] * on  # film grain gives the model something to make pores of
        Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(f'/opt/ai/out/{n}_{view}_in.png')
        side = '' if view == 'front' else ', three-quarter view'
        q = dict(prompt=f'studio portrait photo of {WHO[n]}{side}, natural skin with pores and subtle imperfections, natural eyebrow hairs, eyelashes, soft even daylight, white background, sharp focus, raw photo',
                 steps=8, seed=SEED[n], cfg=1.6, init=f'/opt/ai/out/{n}_{view}_in.png', strength=0.5 if view == 'front' else 0.4, out=os.path.join(W, f'{n}_{view}_ai.png'))
        req = urllib.request.Request('http://127.0.0.1:7801', data=json.dumps(q).encode())
        print(n, view, urllib.request.urlopen(req, timeout=3000).read().decode()[-60:], flush=True)
