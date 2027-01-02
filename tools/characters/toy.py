"""The six as toys: bevelled blocks on the joints they already had, so every gesture still fits them.

  <blender python> toy.py [names] && node toy.mjs [names]

Each block follows one bone. Faces move by sliding blocks or some of their corners (the 14 shapes the game asks for).
Units and axes are the game's: they sit facing -z, x to the right, their own left is -x. Heads are laid out from the
point between the eyes on the front of the face (`F`). Also writes the head's measurements into rigs.json and fit.json.
"""
import json
import sys
from pathlib import Path

import bpy  # noqa: F401  (bmesh needs it loaded first)
import bmesh
import numpy as np

from gltf import Prim, write

HERE = Path(__file__).parent
GAME = HERE / '../../game/src/assets/characters'
RIGS, FITS = (json.loads((GAME / f).read_text(encoding='utf8')) for f in ('rigs.json', 'fit.json'))
SHAPES = ['blinkL', 'blinkR', 'browDown', 'browSad', 'browUpL', 'browUpR', 'frown', 'grin', 'open', 'pucker', 'smile', 'smirk', 'squint', 'wide']
GOLD, INK, LIP, CAVE, WHITE = '#e8b24a', '#0d0a0a', '#a85848', '#3a0f0c', '#f6f1e6'
RIG, J, NAMES, prims = {}, {}, [], {}  # whoever is being built


def linear(h):
    c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def block(w, h, d, bevel):
    """A bevelled box: 24 points, each facing the way of its big side, so light rolls round the edges."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for p in bm.verts:
        p.co.x, p.co.y, p.co.z = p.co.x * w, p.co.y * h, p.co.z * d
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, w * 0.3, h * 0.3, d * 0.3), segments=1, profile=0.5, affect='EDGES')
    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    bm.verts.index_update()
    v = np.array([p.co for p in bm.verts])
    t = np.array([[p.index for p in f.verts] for f in bm.faces])
    bm.free()
    assert len(v) == 24 and len(t) == 44
    k = (np.abs(v) / (np.array([w, h, d]) / 2)).argmax(1)
    n = np.zeros_like(v)
    n[np.arange(24), k] = np.sign(v[np.arange(24), k])
    return v, n, t


def turn(rx, ry, rz):
    cx, sx, cy, sy, cz, sz = np.cos(rx), np.sin(rx), np.cos(ry), np.sin(ry), np.cos(rz), np.sin(rz)
    return np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])


def box(mat, region, bone, at, size, r=(0, 0, 0), b=0.35, taper=(1, 1), shade=1.0, color=None, morphs=None, root=False):
    """`taper`: width and depth of the lower end. `morphs`: shape -> f(corner -1..1, position) -> how far it moves."""
    v, n, t = block(*size, b)
    unit = v / (np.array(size) / 2)
    low = 0.5 - unit[:, 1] / 2
    v[:, 0] *= 1 + (taper[0] - 1) * low
    v[:, 2] *= 1 + (taper[1] - 1) * low
    # The picture of the weave lies flat on each side.
    k = np.abs(n).argmax(1)
    uv = np.stack([np.where(k == 0, v[:, 2], v[:, 0]), np.where(k == 1, v[:, 2], v[:, 1])], 1) / 5
    R = r if isinstance(r, np.ndarray) else turn(*r)
    v, n = v @ R.T + np.array(at, float), n @ R.T
    c = np.tile(linear(color) if color else np.full(3, shade), (24, 1))
    tan = None
    if mat in ('hair', 'hair2', 'brow'):
        # No locks (blue 0): one smooth tone. Strands run down the block.
        c = np.tile([shade, 0.2, 0], (24, 1))
        uv = np.full((24, 2), 1.0 if root else 0.4)  # `root`: where hair leaves the head (Zara's is dark there)
        s = np.where(np.abs(n @ R[:, 1])[:, None] > 0.9, R[:, 2], R[:, 1])
        s = s - n * (s * n).sum(1, keepdims=True)
        tan = np.concatenate([np.cross(s / np.linalg.norm(s, axis=1, keepdims=True), n), np.ones((24, 1))], 1)
    j = np.zeros((24, 4), int)
    j[:, 0] = NAMES.index(bone)
    w = np.tile([1.0, 0, 0, 0], (24, 1))
    zero = np.zeros((24, 3))
    m = {k: (np.array([f(u, p) for u, p in zip(unit, v)], float), zero) for k, f in (morphs or {}).items()}
    if (mat, region) == ('skin', 'head'):
        m = {k: (zero, zero) for k in SHAPES} | m
    prims.setdefault((mat, region), Prim(mat, region)).add(v, n, uv, c, j, w, t, m, tan)


def limb(mat, region, bone, a, z, size, f=(0, 1), hint=(1, 0, 0), **o):
    """A block along the line a-z, from fraction f[0] to f[1] of it; its upper end is at a."""
    a, z = np.array(a, float), np.array(z, float)
    y = (a - z) / np.linalg.norm(a - z)
    x = np.array(hint, float) - y * np.dot(hint, y)
    x /= np.linalg.norm(x)
    p, q = a + (z - a) * f[0], a + (z - a) * f[1]
    box(mat, region, bone, (p + q) / 2, (size[0], np.linalg.norm(q - p), size[1]), np.stack([x, y, np.cross(x, y)], 1), **o)


def move(x=0.0, y=0.0, z=0.0):
    return lambda u, p: (x, y, z)


def lower(y):
    """Only the lower corners move."""
    return lambda u, p: (0, y if u[1] < 0 else 0, 0)



H = 'head'
SIDES = ((-1, 'l'), (1, 'r'))
SILVER = '#c4ccda'
WIDE = 1.1  # heads are broad and short, like Brick's


def F(x, y, z):
    """From the face to the world: y up from the eyes, z forward is negative."""
    return (x * WIDE, J['eye_l'][1] + y * 0.95, J['eye_l'][2] - 1.43 + z)


def hb(mat, at, size, *a, bone=H, **o):
    box(mat, H, bone, F(*at), (size[0] * WIDE, size[1] * 0.95, size[2]), *a, **o)


# Bodies ------------------------------------------------------------------------------------------------------------
def torso(mat, d, waist=1.0, hips=None, chest=None):
    """A plain trunk in one cloth; coats and collars go over it. Returns the height of the shoulders and the chest's width."""
    sx, sy = J['upperarm_r'][:2]
    cw = chest or 2 * sx - 3.4
    box('trousers', 'body', 'pelvis', (0, 25, 0.8), (hips or cw, 9, d + 0.5), b=1)
    box(mat, 'body', 'spine_02', (0, (27 + sy - 9) / 2, 0.6), (cw * waist, sy - 36, d), b=0.8)
    box(mat, 'body', 'spine_03', (0, sy - 5.2, 0.3), (cw, 15.4, d + 0.4), b=1, taper=(waist + 0.03, 1))
    return sy, cw


def arm(e, k, sleeve, fore, hand, fingers=None, up=5, fw=3.8, cuff=None, bare=0.0):
    """`sleeve` cloth down to the elbow (from `bare` of the way down), `fore` below it, then the hand in `hand` and `fingers`."""
    S, E, W = J[f'upperarm_{k}'], np.array(RIG['arms'][k]['elbow']), np.array(RIG['arms'][k]['wrist'])
    if bare:
        limb('skin', 'arm', f'upperarm_{k}', S, E, (up * 0.94, up), (-0.14, 1.05), b=0.8)
    limb(sleeve, 'arm', f'upperarm_{k}', S, E, (up, up * 1.08), (bare or -0.12, 1.14), b=0.7)
    limb(fore, 'arm', f'foretw1_{k}', E, W, (fw, fw * 1.05), (0, 1.04), b=0.6, taper=(0.82, 0.78))
    if cuff:
        limb(cuff, 'arm', f'foretw2_{k}', E, W, (fw * 1.16, fw * 1.16), (0.76, 0.98), b=0.4)
    at = {f: [J[f'{f}_0{i}_{k}'] for i in (1, 2, 3)] for f in ('index', 'middle', 'ring', 'pinky')}
    gap = abs(at['index'][0][0] - at['pinky'][0][0]) / 3
    g = gap / 1.916
    z0, z1 = W[2], at['middle'][0][2]
    box(hand, 'arm', f'hand_{k}', ((at['index'][0][0] + at['pinky'][0][0]) / 2, 40.6, (z0 + z1) / 2), (gap * 3.97, 3 * max(g, 0.8), z0 - z1 + 0.4), b=0.5, taper=(0.94, 0.94))
    fm = fingers or hand
    for f, wide in (('index', 1.02), ('middle', 1.04), ('ring', 1), ('pinky', 0.9)):
        p = at[f] + [at[f][2] + (at[f][2] - at[f][1]) * 0.95]
        for i in range(3):
            limb(fm, 'arm', f'{f}_0{i + 1}_{k}', p[i], p[i + 1], (wide * gap, (2.2 - i * 0.12) * max(g, 0.72)), (-0.1, 1.06), b=0.3, shade=1 - 0.03 * i)
    p = [J[f'thumb_0{i}_{k}'] for i in (1, 2, 3)]
    p.append(p[2] + (p[2] - p[1]) * 0.75)
    for i in range(3):
        limb(fm, 'arm', f'thumb_0{i + 1}_{k}', p[i], p[i + 1], ((2.3 - i * 0.1) * max(g, 0.72), (2.2 - i * 0.1) * max(g, 0.72)), (-0.15, 1.08), b=0.35)


def watch(strap, w=4.9):
    E, W = (np.array(RIG['arms']['l'][k]) for k in ('elbow', 'wrist'))
    limb(strap, 'arm', 'foretw2_l', E, W, (w, w), (0.8, 0.92), b=0.3)
    mid, s = E + (W - E) * 0.86, w / 4.9
    box('metal', 'arm', 'foretw2_l', mid + [0, 2.5 * s, 0.35], (2.6 * s, 0.8, 2.6 * s), b=0.3, color=GOLD)
    box('fuzz', 'arm', 'foretw2_l', mid + [0, 2.85 * s, 0.35], (1.8 * s, 0.4, 1.8 * s), b=0.1, color=WHITE)


def legs(shoe, w=6.6, flare=0.86, color=None):
    s = w / 8.6
    for e, k in SIDES:
        limb('trousers', 'body', f'thigh_{k}', J[f'thigh_{k}'], J[f'calf_{k}'], (w, w * 0.93), (-0.06, 1.12), b=0.9, taper=(0.9, 0.95))
        limb('trousers', 'body', f'calf_{k}', J[f'calf_{k}'], J[f'foot_{k}'], (w * 0.84, w * 0.84), (-0.05, 0.96), b=0.7, taper=(flare, flare))
        way = J[f'ball_{k}'] - J[f'foot_{k}']
        yaw = np.arctan2(-way[0], -way[2])
        foot = [J[f'foot_{k}'][0] + way[0] * 0.5, 0, J[f'foot_{k}'][2]]
        box(shoe, 'body', f'foot_{k}', foot + np.array([0, 3, -4.6 * s]), (6.4 * s, 4.6, 12.6 * s), (0, yaw, 0), b=0.8, color=color)
        box(shoe, 'body', f'foot_{k}', foot + np.array([0, 0.6, -4.8 * s]), (6.9 * s, 1, 13.2 * s), (0, yaw, 0), b=0.25, shade=0.35, color=color)


# Faces -------------------------------------------------------------------------------------------------------------
def eyes(ex, iris, w=3.0, h=2.1, lash=False):
    for e, k in ((-1, 'L'), (1, 'R')):
        bone = 'eye_l' if e < 0 else 'eye_r'
        t = h / 2.1
        hb('fuzz', (e * ex, 0, 0), (w, h, 0.5), b=0.15, color=WHITE)
        at = e * ex * 0.95
        hb('fuzz', (at, -0.05, -0.27), (1.55, 1.7 * t, 0.24), b=0.1, color=iris, bone=bone)
        hb('fuzz', (at, -0.05, -0.38), (0.84, t, 0.2), b=0.08, color=INK, bone=bone)
        hb('fuzz', (at + 0.3, 0.33 * t, -0.48), (0.32, 0.32, 0.1), b=0.04, color='#ffffff', bone=bone)
        top = h / 2 + 0.1
        shut = -h - 0.05
        hb('skin', (e * ex, top, -0.25), (w + 0.35, 0.66, 1.1), b=0.16, shade=0.72 if lash else 0.8, morphs={
            f'blink{k}': lower(shut), 'squint': lower(-0.42), 'wide': move(0, 0.38), 'browSad': lower(-0.15)})
        if lash:  # a painted line along the lid, with a wing
            ride = {f'blink{k}': move(0, shut), 'squint': move(0, -0.42), 'wide': move(0, 0.38), 'browSad': move(0, -0.15)}
            hb('fuzz', (e * ex, top - 0.38, -0.5), (w + 0.4, 0.3, 0.85), b=0.08, color=INK, morphs=ride)
            hb('fuzz', (e * (ex + w / 2 + 0.35), top - 0.15, -0.45), (0.95, 0.28, 0.6), (0, 0, e * 0.5), b=0.08, color=INK, morphs=ride)
        hb('skin', (e * ex, -h / 2 - 0.05, -0.2), (w + 0.25, 0.42, 0.9), b=0.14, shade=0.88, morphs={'squint': move(0, 0.42), 'smile': move(0, 0.12), f'blink{k}': move(0, 0.1)})


def brows(x, y, size, tilt=-0.06, lift=(0, 0)):
    for e, k in ((-1, 'L'), (1, 'R')):
        inner = lambda u, e=e: u[0] * e < 0  # noqa: E731  the end by the nose
        hb('brow', (e * x, y + lift[e > 0], -0.5), size, (0, 0, e * tilt), b=0.28, morphs={
            f'browUp{k}': move(0, 1.05), 'wide': move(0, 0.35),
            'browDown': lambda u, p, i=inner: (0, -0.9 if i(u) else -0.1, -0.1),
            'browSad': lambda u, p, i=inner: (0, 0.85 if i(u) else -0.45, 0)})


def head(w, top, depth=11.4, jaw=(0.72, 0.84), jh=3.6, nose=(1.6, 2.6, 1.7), cheeks=True):
    """Skull, jaw, nose and ears. The jaw's lower end falls when the mouth opens."""
    hb('skin', (0, (top - 3.6) / 2, depth / 2), (w, top + 3.6, depth), b=0.9)
    hb('skin', (0, -3 - jh / 2, depth / 2 + 0.05), (w * 0.985, jh + 0.9, depth * 0.96), b=0.6, taper=jaw, shade=0.96, morphs={'open': lower(-1.35), 'grin': lower(-0.3)})
    hb('skin', (0, -0.15 - nose[1] / 2, -nose[2] / 2 + 0.35), nose, b=0.35, taper=(1.3, 1.25), shade=0.88)
    for e, _ in SIDES:
        hb('skin', (e * (w / 2 + 0.35), -0.9, 6), (1.1, 2.7, 2), b=0.3, shade=0.92)
        if cheeks:
            hb('skin', (e * w * 0.33, -2.2, 0.24), (2.1, 1, 0.6), b=0.25, shade=0.96, morphs={
                'smile': move(0, 0.4, -0.4), 'grin': move(0, 0.45, -0.45), 'squint': move(0, 0.25, -0.2)} | ({'smirk': move(0, 0.45, -0.45)} if e > 0 else {}))


def mouth(lip, w=3.4, y=-4.25, full=(0.42, 0.52), drop=1.6):
    """Two lips laid on the jaw, and the dark behind them when they part."""
    part = {'open': -drop, 'grin': -0.75, 'pucker': -0.3}
    wide = {'smile': 0.3, 'grin': 0.55, 'pucker': -0.55, 'open': -0.15}
    hb('fuzz', (0, y, -0.02), (w * 0.84, 0.4, 0.3), b=0.1, color=CAVE, morphs={
        s: (lambda u, p, s=s: (np.sign(u[0]) * wide.get(s, 0), part.get(s, 0) if u[1] < 0 else 0, 0)) for s in wide})
    hb('teeth', (0, y - 0.28, -0.1), (w * 0.66, 0.5, 0.2), b=0.08, color=WHITE, morphs={'grin': lambda u, p: (np.sign(u[0]) * 0.4, 0, 0)})
    for e, _ in SIDES:
        out = lambda u, e=e: u[0] * e > 0  # noqa: E731  the corner of the mouth
        up = {'smile': 0.62, 'grin': 0.45, 'frown': -0.6} | ({'smirk': 0.85} if e > 0 else {})
        for low, h in ((0, full[0]), (1, full[1])):
            m = {s: (lambda u, p, s=s, low=low, e=e, o=out: (
                e * wide.get(s, 0) * o(u), up.get(s, 0) * o(u) + low * part.get(s, 0) * (1 if s != 'grin' or not o(u) else 0.5), -0.3 if s == 'pucker' else 0)) for s in set(wide) | set(up)}
            hb('fuzz', (e * w * 0.235, y + (-h / 2 if low else h / 2) + (0.04 if low else 0), -0.2), (w * (0.45 if low else 0.5), h, 0.4), (0, 0, e * 0.09), b=0.12, color=lip, morphs=m)


def spring(name, at):
    """Moves the joint a loose part swings from."""
    at = [round(float(x), 4) for x in at]
    RIG['springs'][name]['p'] = at
    RIG['joints'][name] = at
    J[name] = np.array(at)


def measure(w, top, ex, depth=11.4, neck=(5, 5), lens=1.55, ears=None):
    """Tells the game where this head is: eyes, mouth and crown, and where hats and glasses sit."""
    fit, h = FITS[TOKEN], J['head']
    for e, k in SIDES:
        RIG['eyes'][k]['c'][0] = RIG['joints'][f'eye_{k}'][0] = J[f'eye_{k}'][0] = round(e * ex * WIDE, 3)
    r = lambda p: [round(float(a - b), 3) for a, b in zip(p, h)]  # noqa: E731
    g = lambda p: [round(float(a), 4) for a in p]  # noqa: E731
    RIG.update(mouth=g(F(0, -4.3, -0.6)), nose=g(F(0, -2.3, -1.6)), crown=g(F(0, top, depth / 2)))
    ear = ears or w / 2 + 0.9
    fit.update(headCenter=r(F(0, 2.7, depth / 2)), headRadius=4.7, crown=r(F(0, top, depth / 2)), width=round(w * WIDE * 1.226, 2), depth=round(depth * 1.3, 2),
               eyeL=r(J['eye_l']), eyeR=r(J['eye_r']), eyeRadius=lens, noseBridge=r(F(0, -0.08, -1.66)), noseTip=r(F(0, -2.3, -2.3)), mouth=r(F(0, -4.2, -0.8)),
               chin=r(F(0, -6.3, -0.7)), forehead=r(F(0, 2.9, -1)), hairline=r(F(0, 4.7, 0)), earL=r(F(-ear, -0.8, 6)), earR=r(F(ear, -0.8, 6)), neckRadiusX=neck[0], neckRadiusZ=neck[1])


# The six -----------------------------------------------------------------------------------------------------------
def brick():
    # Trunk -------------------------------------------------------------------------------------------------------------
    box('trousers', 'body', 'pelvis', (0, 25, 0.8), (17.5, 9, 12), b=1.2)
    box('lapel', 'body', 'pelvis', (0, 29.6, 0.6), (17.9, 2, 12.5), b=0.3)
    box('metal', 'body', 'pelvis', (0, 29.6, -5.8), (3.2, 2.4, 0.7), color=GOLD)
    box('second', 'body', 'spine_02', (0, 38, 0.6), (17, 17, 11.4), b=1)
    box('second', 'body', 'spine_03', (0, 49.8, 0.3), (19, 17, 11.4), b=1.2)
    for e in (-1, 1):
        k = 'l' if e < 0 else 'r'
        box('main', 'body', 'spine_02', (e * 5.3, 37, 0.5), (7.6, 15.5, 12.8), b=0.9)
        box('main', 'body', 'spine_03', (e * 5.75, 46.5, 0.2), (8.6, 10.5, 13), b=0.9, taper=(0.93, 0.98))
        box('main', 'body', 'spine_03', (e * 7, 54.4, 0.3), (5.4, 7.6, 12.8), b=0.9)
        box('main', 'body', 'spine_03', (e * 3.7, 52.6, -6.2), (2.1, 9.6, 1.1), (0, 0, e * -0.36), b=0.3, shade=0.62)
        box('main', 'body', 'spine_02', (e * 5.2, 38.5, -6.05), (4.6, 0.9, 0.7), b=0.2, shade=0.62)
        box('second', 'body', 'spine_03', (e * 2.5, 58.9, -4.6), (4.6, 2.3, 2), (0.15, 0, e * 0.42), b=0.4)
        box('second', 'body', f'clavicle_{k}', (e * 10.2, 54.4, 0), (7.4, 7.2, 8.8), b=1.3)
    box('main', 'body', 'spine_02', (0, 37, 6.3), (14, 15.4, 1.7), b=0.5, shade=0.8)
    box('main', 'body', 'spine_03', (0, 49.6, 6.2), (16.4, 17, 1.7), b=0.5, shade=0.8)
    for y, bone in ((33, 'spine_02'), (37.4, 'spine_02'), (41.8, 'spine_03'), (46.2, 'spine_03')):
        box('metal', 'body', bone, (0, y, -5.4), (1.2, 1.2, 0.5), b=0.2, color=GOLD)
    for i in range(5):  # a watch chain from the button to the pocket
        box('metal', 'body', 'spine_02', (1.9 + i * 0.85, 37.1 - 1.1 * np.sin((i + 0.5) / 5 * np.pi) + i * 0.25, -6.3), (0.75, 0.42, 0.35), (0, 0, (i - 1.6) * 0.3), b=0.1, color=GOLD)
    box('skin', 'body', 'neck_01', (0, 60, -1.2), (7.6, 7, 7), b=0.8, shade=0.78)

    # Arms, hands, legs -------------------------------------------------------------------------------------------------
    for e, k in ((-1, 'l'), (1, 'r')):
        S, E, W = J[f'upperarm_{k}'], np.array(RIG['arms'][k]['elbow']), np.array(RIG['arms'][k]['wrist'])
        limb('second', 'arm', f'upperarm_{k}', S, E, (6.6, 7.2), (-0.1, 0.98), b=1)
        limb('lapel', 'arm', f'upperarm_{k}', S, E, (7, 7.6), (0.42, 0.54), b=0.25)
        limb('metal', 'arm', f'upperarm_{k}', S, E, (1.5, 8), (0.43, 0.53), b=0.2, color=GOLD)
        limb('second', 'arm', f'upperarm_{k}', S, E, (7.4, 8), (0.8, 1.17), b=0.7)
        limb('skin', 'arm', f'foretw1_{k}', E, W, (5.2, 5.4), (0, 1.04), b=0.8, taper=(0.76, 0.7))
        if e < 0:
            limb('lapel', 'arm', 'foretw2_l', E, W, (4.9, 4.9), (0.8, 0.92), b=0.3)
            mid = E + (W - E) * 0.86
            box('metal', 'arm', 'foretw2_l', mid + [0, 2.5, 0.35], (2.6, 0.8, 2.6), b=0.3, color=GOLD)
            box('fuzz', 'arm', 'foretw2_l', mid + [0, 2.85, 0.35], (1.8, 0.4, 1.8), b=0.1, color=WHITE)
        box('skin', 'arm', f'hand_{k}', (e * 10.45, 40.6, -19.2), (7.6, 3, 8.6), b=0.7, taper=(0.94, 0.94))
        for f, wide in (('index', 1.95), ('middle', 2), ('ring', 1.9), ('pinky', 1.7)):
            p = [J[f'{f}_0{i}_{k}'] for i in (1, 2, 3)]
            p.append(p[2] + (p[2] - p[1]) * (1.05 if f == 'pinky' else 0.9))
            for i in range(3):
                limb('skin', 'arm', f'{f}_0{i + 1}_{k}', p[i], p[i + 1], (wide, 2.2 - i * 0.12), (-0.1, 1.06), b=0.35, shade=1 - 0.03 * i)
        p = [J[f'thumb_0{i}_{k}'] for i in (1, 2, 3)]
        p.append(p[2] + (p[2] - p[1]) * 0.75)
        for i in range(3):
            limb('skin', 'arm', f'thumb_0{i + 1}_{k}', p[i], p[i + 1], (2.3 - i * 0.1, 2.2 - i * 0.1), (-0.15, 1.08), b=0.4)
        limb('trousers', 'body', f'thigh_{k}', J[f'thigh_{k}'], J[f'calf_{k}'], (8.6, 8), (-0.06, 1.1), b=1.1, taper=(0.9, 0.95))
        limb('trousers', 'body', f'calf_{k}', J[f'calf_{k}'], J[f'foot_{k}'], (7.2, 7.2), (-0.05, 0.96), b=0.9, taper=(0.86, 0.86))
        way = J[f'ball_{k}'] - J[f'foot_{k}']
        yaw = np.arctan2(-way[0], -way[2])
        box('glove', 'body', f'foot_{k}', J[f'foot_{k}'] + [way[0] * 0.5, -1.7, -4.6], (6.4, 4.6, 12.6), (0, yaw, 0), b=1)
        box('glove', 'body', f'foot_{k}', J[f'foot_{k}'] + [way[0] * 0.5, -4, -4.8], (6.9, 1, 13.2), (0, yaw, 0), b=0.25, shade=0.35)

    # Head --------------------------------------------------------------------------------------------------------------
    DROP = 2.1  # how far the jaw falls when the mouth is wide open


    def jaw(k=1.0):
        return {'open': move(0, -DROP * k), 'grin': move(0, -0.75 * k)}


    box('skin', H, H, (0, 69.2, -4), (12.4, 10.6, 12), b=1.1)
    box('skin', H, H, (0, 63.5, -3.9), (11.8, 4.2, 11.2), b=0.8, shade=0.92)
    box('skin', H, H, (0, 66.6, -11), (2.2, 3.4, 2.5), b=0.45, taper=(1.3, 1.25), shade=0.86)
    for e, k in ((-1, 'L'), (1, 'R')):
        eye = 'eye_l' if e < 0 else 'eye_r'
        x = e * 2.85
        box('skin', H, H, (e * 6.55, 67.3, -4), (1.2, 3, 2.3), b=0.35, shade=0.92)
        box('skin', H, H, (e * 7.05, 67.3, -4.15), (0.5, 1.7, 1.2), b=0.15, shade=0.6)
        box('skin', H, H, (e * 4.3, 65.8, -10), (2.7, 1.5, 0.9), b=0.35, shade=0.95, morphs={
            'smile': move(0, 0.45, -0.25), 'grin': move(0, 0.5, -0.3), 'squint': move(0, 0.25)} | ({'smirk': move(0, 0.5, -0.3)} if e > 0 else {}))
        box('fuzz', H, H, (x, 68.05, -10), (3, 2.1, 0.5), b=0.15, color=WHITE)
        at = J[eye][0] * 0.95
        box('fuzz', H, eye, (at, 68, -10.27), (1.55, 1.7, 0.24), b=0.1, color='#1f6aa8')
        box('fuzz', H, eye, (at, 68, -10.38), (0.84, 1, 0.2), b=0.08, color=INK)
        box('fuzz', H, eye, (at + 0.3, 68.38, -10.48), (0.32, 0.32, 0.1), b=0.04, color='#ffffff')
        box('skin', H, H, (x, 69.2, -10.25), (3.35, 0.66, 1.1), b=0.16, shade=0.8, morphs={
            f'blink{k}': lower(-2.15), 'squint': lower(-0.42), 'wide': move(0, 0.38), 'browSad': lower(-0.15)})
        box('skin', H, H, (x, 66.95, -10.2), (3.25, 0.42, 0.9), b=0.14, shade=0.88, morphs={'squint': move(0, 0.42), 'smile': move(0, 0.12), f'blink{k}': move(0, 0.1)})
        inner = lambda u, e=e: u[0] * e < 0  # noqa: E731  the end by the nose
        box('brow', H, H, (e * 3, 70.9, -10.5), (4.5, 1.35, 1.4), (0, 0, e * -0.06), b=0.28, morphs={
            f'browUp{k}': move(0, 1.05), 'wide': move(0, 0.35),
            'browDown': lambda u, p, i=inner: (0, -1.0 if i(u) else -0.1, -0.1),
            'browSad': lambda u, p, i=inner: (0, 0.85 if i(u) else -0.45, 0)})
        # Moustache: a bar drooping from the nose and a tip that lifts with a smile.
        lift = {'smile': (0.35, 0.95), 'grin': (0.35, 0.8), 'frown': (-0.1, -0.7), 'pucker': (-0.15, -0.1)}
        if e > 0:
            lift['smirk'] = (0.35, 1.1)
        near = {s: (lambda u, p, a=a, c=c, i=inner: (0, a if i(u) else c, 0)) for s, (a, c) in lift.items()}
        box('hair', H, H, (e * 2.15, 64.75, -11.15), (4.3, 1.65, 1.8), (0, e * 0.12, e * -0.2), b=0.35, morphs=near)
        box('hair', H, H, (e * 4.75, 64.55, -10.75), (2.2, 1.3, 1.5), (0, e * 0.3, e * 0.5), b=0.3, shade=0.72, morphs={s: move(0, c * 1.1) for s, (a, c) in lift.items()})
        box('hair', H, H, (e * 6.05, 66.2, -0.4), (1, 4.6, 4.6), b=0.3, shade=0.85)
        box('hair', H, H, (e * 6, 63.9, -5.4), (1, 4.8, 3.6), b=0.3)
    box('hair', H, H, (0, 66, 2), (12.1, 4.8, 1.1), b=0.3, shade=0.85)
    # Mouth: a dark gap between the moustache and a lip that rides on the jaw.
    widen = {'grin': lambda u, p: (u[0] * 0.85, -0.75 if u[1] < 0 else 0, 0), 'pucker': lambda u, p: (-u[0] * 0.75, -0.45 if u[1] < 0 else 0, -0.25),
             'smile': lambda u, p: (u[0] * 0.4, 0, 0), 'open': lambda u, p: (u[0] * -0.1, -DROP if u[1] < 0 else 0, 0)}
    box('fuzz', H, H, (0, 63.9, -10.1), (3.7, 0.8, 0.8), b=0.15, color=CAVE, morphs=widen)
    box('fuzz', H, H, (0, 63.3, -10.35), (3.4, 0.55, 1), b=0.18, color=LIP, morphs={
        'grin': lambda u, p: (u[0] * 0.8, -0.75, 0), 'pucker': lambda u, p: (-u[0] * 0.9, -0.3, -0.5), 'open': move(0, -DROP), 'smile': lambda u, p: (u[0] * 0.35, 0, 0)})
    for i in range(4):  # one of them is gold
        box('teeth', H, H, ((i - 1.5) * 0.82, 63.85, -10.45), (0.78, 0.75, 0.35), b=0.1, color=GOLD if i == 2 else WHITE, morphs={'grin': lambda u, p: (p[0] * 0.2, 0, 0)})
    box('hair', H, H, (0, 61.7, -7), (12.5, 3.2, 6.6), b=0.7, shade=0.6, morphs=jaw())
    for i in range(5):
        q = i - 2
        long = (4.4, 5.9, 7, 5.9, 4.4)[i]
        box('hair', H, 'beard', (q * 2.3, 63.15 - long / 2 - 0.1 * abs(q), -10.5 + 0.35 * abs(q)), (2.4, long, 2.7), (-0.06, 0, q * 0.05), b=0.35, taper=(0.72, 0.7), shade=0.62 if i % 2 else 1, morphs=jaw())


def zara():
    measure(10.8, 6.6, 2.55, neck=(4.4, 4.4))
    for e, k in SIDES:
        spring(f'ear_{k}', F(e * 6.1, -2.3, 6))
    spring('hair_t', F(0, 5.6, 5))
    sy, cw = torso('accent', 8.4, 0.86)
    # Flying jacket, open, with its shearling collar, and the scarf.
    for e, k in SIDES:
        box('main', 'body', 'spine_02', (e * (cw / 4 + 1), 33.8, 0.5), (cw / 2 - 1, 12, 9.8), b=0.7)
        box('main', 'body', 'spine_03', (e * (cw / 4 + 1.1), sy - 5.6, 0.3), (cw / 2 - 0.6, 15, 10), b=0.8, taper=(0.94, 0.98))
        box('main', 'body', f'clavicle_{k}', (e * (J['upperarm_r'][0] - 0.9), sy, 0), (5.4, 5.8, 7), b=1)
        box('lapel', 'body', 'spine_03', (e * 3.5, sy - 2.2, -5), (2.9, 9.6, 1.9), (0, 0, e * -0.24), b=0.6)
        box('lapel', 'body', 'spine_03', (e * 4, sy + 3.2, -0.6), (2.6, 3.4, 8), (0, 0, e * 0.2), b=0.8)
        box('lapel', 'body', 'spine_02', (e * (cw / 4 + 1), 28.4, 0.5), (cw / 2 - 0.6, 1.9, 10.3), b=0.6)
        box('main', 'body', 'spine_02', (e * 4.9, 34.6, -4.5), (3, 2.8, 0.6), b=0.2, shade=0.7)
        arm(e, k, 'main', 'main', 'glove', 'skin', up=5.2, fw=4, cuff='lapel')
        box('metal', H, f'ear_{k}', F(e * 6.1, -3.1, 6), (0.4, 1.9, 1.5), b=0.15, color=GOLD)
    box('main', 'body', 'spine_03', (0, sy - 5.4, 4.7), (cw * 0.8, 15, 1.4), b=0.5, shade=0.9)
    box('main', 'body', 'spine_02', (0, 33.8, 4.8), (cw * 0.72, 12, 1.4), b=0.5, shade=0.9)
    box('lapel', 'body', 'spine_03', (0, sy + 3.4, 3.4), (8.6, 3.6, 2.2), b=0.8)
    box('second', 'body', 'spine_03', (0, sy + 2.6, -1.4), (6.4, 2.6, 6.2), b=0.7)
    box('second', 'body', 'spine_03', (0.7, sy - 2.4, -4.5), (2.5, 7.4, 1), (0, 0, 0.08), b=0.3)
    box('second', 'body', 'spine_03', (-0.9, sy - 1.3, -4.4), (2.1, 5.4, 0.9), (0, 0, -0.1), b=0.3, shade=0.75)
    for x in (-1.1, 1.1):  # aviators hooked on the collar
        box('gloss', 'body', 'spine_03', (-4.3 + x, sy - 3.4, -6.15), (1.8, 1.6, 0.3), (0, 0, 0.24), b=0.3, color='#5a3212')
    box('metal', 'body', 'spine_03', (-4.3, sy - 2.5, -6.15), (3.6, 0.25, 0.25), (0, 0, 0.24), b=0.08, color=GOLD)
    box('skin', 'body', 'neck_01', (0, sy + 5.2, -0.6), (5, 6.6, 5), b=0.7, shade=0.8)
    box('accent', 'body', 'neck_01', (0, sy + 3.8, -0.6), (5.7, 2.6, 5.7), b=0.5)
    legs('glove', 6.9)
    head(10.8, 6.6, jaw=(0.66, 0.82))
    eyes(2.55, '#b06a22', 2.8, 2.15, lash=True)
    brows(2.65, 2.45, (3.3, 0.62, 0.9), 0.05)
    hb('skin', (-3.35, 2.45, -0.62), (0.28, 1.5, 0.85), (0, 0, -0.35), b=0.06, shade=1.25)  # the scar through one eyebrow
    mouth('#86303c', 3.4, full=(0.48, 0.62))
    # Shaved sides, dark; the crest is grown out platinum and falls over her right brow.
    for e, _ in SIDES:
        hb('hair', (e * 5.35, 3.3, 6.6), (0.6, 5.2, 9.2), b=0.25, root=True)
    hb('hair', (0, 1.6, 11.3), (10.4, 8.4, 0.7), b=0.25, root=True)
    hb('hair', (0, 6.5, 6), (10.6, 0.7, 10.8), b=0.25, root=True)
    for i in range(5):
        hb('hair', (1.1 - 0.15 * i, 7.9 - 0.16 * i, 1.1 + i * 2.25), (8.2 - 0.5 * i, 2.1, 2.5), (0.1, 0, -0.2), b=0.45, shade=0.68 if i % 2 else 0.82, bone='hair_t')
    hb('hair', (4.9, 5, -0.5), (2.5, 4.6, 1.5), (0, 0, 0.1), b=0.4, taper=(0.7, 0.8), shade=0.82, bone='hair_t')
    hb('hair', (2.8, 6, -0.7), (2.5, 3, 1.5), (0, 0, 0.16), b=0.4, taper=(0.8, 0.8), shade=0.68, bone='hair_t')
    hb('hair', (5.7, 5.3, 1.6), (1.5, 4, 2.6), (0, 0, 0.1), b=0.4, taper=(0.8, 0.8), shade=0.75, bone='hair_t')


def ruby():
    measure(10.6, 7.3, 2.5, neck=(3.9, 4.4), ears=6.4)
    for e, k in SIDES:
        spring(f'ear_{k}', F(e * 5.9, -2.6, 5))
    sy, cw = torso('main', 8, 0.8, hips=12.4)
    box('lapel', 'body', 'spine_03', (1.9, sy - 5.2, -3.95), (3.7, 14.6, 0.7), (0, 0, -0.16), b=0.25, taper=(0.55, 1))
    box('metal', 'body', 'spine_03', (-0.2, sy - 5.4, -4.05), (0.32, 14.8, 0.6), (0, 0, -0.08), b=0.1, color=GOLD)
    for i in range(3):
        box('metal', 'body', 'spine_03', (2.1 - i * 0.45, sy - 0.8 - i * 3, -4.45), (0.8, 0.8, 0.4), b=0.15, color=GOLD)
    box('lapel', 'body', 'spine_02', (0, 29.6, 0.6), (cw * 0.84, 1.3, 8.5), b=0.25)
    box('metal', 'body', 'spine_02', (0, 29.6, -3.7), (1.7, 1.7, 0.4), b=0.15, color=GOLD)
    for e, k in SIDES:
        box('skin', 'body', f'clavicle_{k}', (e * (J['upperarm_r'][0] - 0.4), sy - 0.1, 0), (4.2, 4.6, 5.2), b=0.9)
        box('main', 'body', 'spine_03', (e * 4.2, sy + 1.2, 0.2), (4, 2.6, 6.4), (0, 0, e * -0.25), b=0.6)
        arm(e, k, 'glove', 'glove', 'glove', up=4.1, fw=3.5, bare=0.55)
        limb('metal', 'arm', f'upperarm_{k}', J[f'upperarm_{k}'], RIG['arms'][k]['elbow'], (4.4, 4.7), (0.54, 0.6), b=0.12, color=GOLD)
        box('gem', H, f'ear_{k}', F(e * 5.9, -4, 5), (0.7, 1.5, 0.7), b=0.25, color='#c0142a')
    ring = J['ring_01_r'] * 0.6 + J['ring_02_r'] * 0.4
    box('gem', 'arm', 'ring_01_r', ring + [0, 0.9, 0], (1, 0.6, 1), b=0.2, color='#c0142a')
    box('skin', 'body', 'neck_01', (0, sy + 5, -0.6), (4.3, 7, 4.4), b=0.6, shade=0.82)
    box('main', 'body', 'neck_01', (0, sy + 2.9, -0.6), (5.8, 3.4, 5.8), b=0.5, taper=(1.16, 1.1))
    box('metal', 'body', 'neck_01', (0, sy + 4.6, -0.6), (5.9, 0.35, 5.9), b=0.12, color=GOLD)
    legs('gloss', 6.2, color='#141116')
    head(10.6, 6.4, jaw=(0.56, 0.78), nose=(1.3, 2.3, 1.5))
    eyes(2.5, '#4a2212', 2.9, 2, lash=True)
    brows(2.55, 2.2, (3.1, 0.5, 0.8), 0.06)
    mouth('#b8142a', 2.9, full=(0.5, 0.62))
    hb('fuzz', (2.6, -3.2, -0.05), (0.36, 0.36, 0.3), b=0.08, color='#2a1a18')
    # The bob: a cap, a cut fringe, and panels that swing.
    hb('hair', (0, 6.6, 5.7), (11.6, 1.5, 12.2), b=0.5, shade=0.6)
    hb('hair', (0, 2.4, 11.5), (11.4, 9, 1.3), b=0.45)
    for i in range(7):
        hb('hair', ((i - 3) * 1.62, 4.7 + 0.05 * abs(i - 3), -0.35), (1.66, 3.6, 1.3), b=0.3, shade=0.72 if i % 2 else 1)
    for e, k in SIDES:
        for i in range(4):
            streak = e < 0 and i == 0
            hb('hair2' if streak else 'hair', (e * 5.75, 6.9 - (11.6 - 0.7 * i) / 2, 0.9 + i * 2.95), (1.15, 11.6 - 0.7 * i, 3), (0, 0, e * 0.02), b=0.35, shade=1 if streak else 0.72 if i % 2 else 1, bone=f'hair_{k}')
    for i in range(4):
        hb('hair', ((i - 1.5) * 2.85, -0.6, 11.9), (2.9, 7.6, 1.2), b=0.35, shade=0.72 if i % 2 else 1, bone='hair_b')


def vik():
    measure(10.4, 6.9, 2.6, neck=(4.5, 4.4))
    spring('hair_t', F(0, 6.4, 5))
    sy, cw = torso('second', 9.4, 0.88)
    for e, k in SIDES:
        box('main', 'body', 'spine_02', (e * (cw / 4 + 1.2), 34.5, 0.5), (cw / 2 - 1.2, 15, 10.8), b=0.7)
        box('main', 'body', 'spine_03', (e * (cw / 4 + 1.4), sy - 5, 0.3), (cw / 2 - 0.9, 16.2, 11), b=0.8)
        box('main', 'body', f'clavicle_{k}', (e * (J['upperarm_r'][0] - 1), sy + 0.1, 0), (6, 6.2, 7.6), b=1)
        box('lapel', 'body', 'spine_03', (e * 4.3, sy - 3, -5.45), (2.6, 10.4, 0.9), (0, 0, e * -0.24), b=0.3, shade=0.72)
        box('second', 'body', 'spine_03', (e * 2, sy + 2.8, -4.3), (3.6, 2.2, 1.5), (0.1, 0, e * 0.5), b=0.35)
        box('main', 'body', 'spine_02', (e * 5.6, 32.6, -5.1), (4, 3.4, 0.6), b=0.2, shade=0.75)
        arm(e, k, 'main', 'main', 'skin', up=5.8, fw=4.5, cuff='second')
        E, W = np.array(RIG['arms'][k]['elbow']), np.array(RIG['arms'][k]['wrist'])
        limb('glove', 'arm', f'upperarm_{k}', J[f'upperarm_{k}'], E, (6.2, 6.7), (0.74, 1.0), b=0.3)  # elbow patches
    box('main', 'body', 'spine_03', (0, sy - 5.4, 5.2), (cw * 0.8, 15, 1.4), b=0.5, shade=0.85)
    box('main', 'body', 'spine_02', (0, 34.5, 5.3), (cw * 0.74, 15, 1.4), b=0.5, shade=0.85)
    box('accent', 'body', 'spine_03', (0, sy + 1.2, -5), (1.9, 1.7, 1.1), b=0.3, shade=0.8)
    box('accent', 'body', 'spine_03', (0.1, sy - 6, -4.95), (2, 13, 0.7), (0, 0, 0.03), b=0.25, taper=(1.4, 1))
    for i, c in enumerate(('#c23a2a', '#2a6ac2', '#e8b24a')):  # pens
        box('gloss', 'body', 'spine_03', (-6.6 + i * 0.95, sy - 4.2, -5.6), (0.55, 2.8, 0.5), (0, 0, 0.08 - i * 0.06), b=0.12, color=c)
    box('main', 'body', 'spine_03', (-5.7, sy - 6, -5.55), (3.6, 2.6, 0.7), b=0.2, shade=0.75)
    box('skin', 'body', 'neck_01', (0, sy + 5.4, -1), (5, 8.4, 5.2), b=0.7, shade=0.8)
    watch('glove', 5.4)
    legs('gloss', 7.2, color='#2a1a14')
    head(10.4, 6.8, jaw=(0.68, 0.84), nose=(1.9, 3.2, 2.3))
    eyes(2.6, '#5a8a2c', 2.7, 2.1)
    brows(2.7, 3, (3.5, 1, 1.1), 0.1, lift=(0, 0.35))
    mouth('#a5604f', 3.8, full=(0.3, 0.42))
    # Big square spectacles: four gold bars round each glass.
    for e, _ in SIDES:
        x = e * 2.65
        for dy in (-1.75, 1.75):
            hb('metal', (x, dy - 0.1, -1.5), (4.3, 0.42, 0.45), b=0.12, color=GOLD)
        for dx in (-1.95, 1.95):
            hb('metal', (x + dx, -0.1, -1.5), (0.42, 3.5, 0.45), b=0.12, color=GOLD)
        hb('metal', (e * 5.1, 0.6, 2.2), (0.4, 0.42, 7.6), b=0.1, color=GOLD)
        hb('glass', (x, -0.1, -1.5), (3.7, 3.2, 0.12), b=0.04)
        hb('hair', (e * 5.35, 3.4, 7.2), (0.8, 7.2, 8), b=0.3, shade=0.8)
        hb('hair', (e * 5.35, 0.9, 3.9), (0.7, 3.2, 1.8), b=0.25, shade=0.8)
    hb('metal', (0, 0.5, -1.5), (1.1, 0.42, 0.45), b=0.1, color=GOLD)
    hb('hair', (0, 2.6, 11.2), (10.6, 9, 1.3), b=0.4, shade=0.8)
    hb('hair', (0, 6.9, 5.8), (11, 1.6, 11.6), b=0.5, shade=0.8)
    # Load-bearing hair: three rows of blocks that stand up and out.
    for r, (z, n, tall) in enumerate(((0.9, 5, 4.2), (4.9, 5, 5.6), (8.9, 4, 4.4))):
        for i in range(n):
            q = i - (n - 1) / 2
            long = tall - 0.35 * abs(q) + 0.7 * ((i + r) % 2)
            white = r == 0 and i == 1
            hb('hair2' if white else 'hair', (q * 2.35, 7 + long / 2, z + 0.3 * (i % 2)), (2.25, long, 3.2), ((-0.22, 0.02, 0.3)[r], 0, q * -0.17), b=0.45, taper=(1.25, 1.2), shade=0.84 if white else 1 if (i + r) % 2 else 0.75, bone='hair_t')


def odile():
    measure(10.2, 7.4, 2.45, neck=(3.9, 4.4))
    for e, k in SIDES:
        spring(f'ear_{k}', F(e * 5.8, -2.4, 6))
    spring('hair_t', F(0, 7, 6.4))
    sy, cw = torso('main', 8.2, 0.8, hips=13.6)
    for e, k in SIDES:
        box('main', 'body', f'clavicle_{k}', (e * (J['upperarm_r'][0] - 0.6), sy, 0), (5, 5.2, 6.2), b=1)
        # A collar like two sails, standing up behind her face.
        box('lapel', 'body', 'spine_03', (e * 5.1, sy + 6.4, 1.6), (0.9, 12, 7.4), (-0.12, e * 0.5, e * -0.36), b=0.3, taper=(0.8, 0.55))
        box('metal', 'body', 'spine_03', (e * 7.15, sy + 12, 1.1), (1, 0.45, 7.6), (-0.12, e * 0.5, e * -0.36), b=0.12, color=SILVER)
        box('lapel', 'body', 'spine_03', (e * 2.5, sy - 2.2, -4), (1.9, 8, 0.8), (0, 0, e * -0.34), b=0.25)
        arm(e, k, 'main', 'main', 'glove', up=4.5, fw=3.6, cuff='glove')
        box('pearl', H, f'ear_{k}', F(e * 5.8, -2.6, 6), (0.7, 0.7, 0.7), b=0.2, color='#e8ecf4')
        box('gem', H, f'ear_{k}', F(e * 5.8, -3.8, 6), (0.75, 1.5, 0.75), b=0.25, color='#9cc4ee')
    box('lapel', 'body', 'spine_03', (0, sy + 4.6, 4.7), (9.4, 9, 0.9), (0.16, 0, 0), b=0.3)
    for i in range(7):  # pearls round her throat
        a = (i - 3) * 0.36
        box('pearl', 'body', 'neck_01', (np.sin(a) * 3.1, sy + 2.3 - np.cos(a) * 0.5, -0.5 - np.cos(a) * 3.1), (0.95, 0.95, 0.95), (0, -a, 0), b=0.28, color='#e8ecf4')
    for x, y, s in ((-4.4, -6, 1.5), (4.6, -9, 1.2), (-2.6, -11.5, 1), (4.3, -4.6, 0.9), (-5, -14, 1.1), (1.8, -14.5, 1.3)):  # snowflakes
        for r in (0, np.pi / 3, -np.pi / 3):
            box('metal', 'body', 'spine_03' if y > -11 else 'spine_02', (x, sy + y, -4.05), (0.26, s, 0.3), (0, 0, r), b=0.06, color=SILVER)
    box('gem', 'body', 'spine_03', (0, sy - 6, -4.35), (1.5, 1.9, 0.6), b=0.3, color='#9cc4ee')
    box('gem', 'arm', 'ring_01_l', J['ring_01_l'] * 0.6 + J['ring_02_l'] * 0.4 + [0, 0.9, 0], (1, 0.6, 1), b=0.2, color='#9cc4ee')
    box('skin', 'body', 'neck_01', (0, sy + 5.3, -0.6), (4.1, 9, 4.2), b=0.6, shade=0.84)
    box('skin', 'body', 'spine_03', (0, sy + 1, -2.6), (4.6, 3.6, 3.6), b=0.5, shade=0.92)
    legs('metal', 7.4, 1.25, color=SILVER)
    box('trousers', 'body', 'pelvis', (0, 25.2, -9), (11, 6.4, 15), b=0.9)  # a long skirt over both knees
    head(10.2, 6.6, jaw=(0.56, 0.78), nose=(1.3, 2.9, 1.7))
    eyes(2.45, '#3f78b8', 2.7, 1.9, lash=True)
    brows(2.5, 2.5, (3.1, 0.45, 0.8), 0.13)
    mouth('#6a1640', 2.8, full=(0.42, 0.5))
    # Set silver waves, brushed up into a roll.
    hb('hair', (0, 6.5, 5.9), (11, 1.9, 11.6), b=0.6, shade=0.78)
    hb('hair', (0, 2.9, 11.2), (10.8, 8, 1.4), b=0.5, shade=0.66)
    for e, _ in SIDES:
        for i in range(3):
            hb('hair', (e * 5.45, 3.6 - 0.2 * i, 2.2 + i * 3.2), (1, 5.4, 3.2), (e * 0, 0, e * -0.05), b=0.35, shade=0.64 if i % 2 else 0.78)
    for e, _ in SIDES:  # swept up and back from a parting
        hb('hair', (e * 2.9, 6, 0.1), (5.6, 1.7, 1.6), (-0.35, 0, e * -0.2), b=0.45, shade=0.8)
        hb('hair', (e * 2.6, 7.2, 1.5), (5, 1.2, 3), (-0.2, 0, e * -0.12), b=0.4, shade=0.66)
    hb('hair', (0, 8.4, 6.6), (7.4, 2.8, 7.6), b=0.8, shade=0.78, bone='hair_t')
    hb('hair', (0, 10.2, 7), (4.8, 1.9, 5), b=0.7, shade=0.66, bone='hair_t')
    for i in range(5):
        hb('pearl', ((i - 2) * 1.55, 8.1 + 0.9 - 0.2 * abs(i - 2), 2.7), (0.8, 0.8, 0.8), b=0.24, color='#e8ecf4', bone='hair_t')


def lucien():
    measure(10.8, 7.2, 2.6, neck=(4.6, 4.4), ears=6.5)
    for e, k in SIDES:
        spring(f'ear_{k}', F(e * 6, -2.3, 5.4))
    sy, cw = torso('main', 10, 0.86)
    for e, k in SIDES:
        sx = J['upperarm_r'][0]
        box('main', 'body', f'clavicle_{k}', (e * (sx - 1.2), sy, 0), (6.2, 6.2, 7.8), b=1)
        # Epaulettes with a fringe.
        box('metal', 'body', f'clavicle_{k}', (e * (sx - 0.7), sy + 3.4, 0), (7, 0.9, 6.6), (0, 0, e * -0.14), b=0.3, color=GOLD)
        for i in range(5):
            box('metal', 'body', f'clavicle_{k}', (e * (sx + 2.7), sy + 1.9, (i - 2) * 1.35), (0.7, 2.2, 1.1), (0, 0, e * 0.1), b=0.2, color=GOLD if i % 2 else '#b9862e')
        box('lapel', 'body', 'spine_03', (e * 5, sy - 5.4, -5.1), (1.7, 13.6, 0.8), (0, 0, e * -0.08), b=0.25)
        box('lapel', 'body', 'spine_03', (e * 2.7, sy + 4, -1.4), (1.5, 4.2, 7.6), (0, e * 0.15, e * -0.08), b=0.35)
        box('metal', 'body', 'spine_03', (e * 2.9, sy + 6.2, -1.4), (1.6, 0.35, 7.7), (0, e * 0.15, e * -0.08), b=0.1, color=GOLD)
        for i in range(4):  # braid across the front
            bone = 'spine_03' if i < 3 else 'spine_02'
            box('metal', 'body', bone, (e * 3.2, sy - 4.4 - i * 3.7, -5.15), (3.2, 0.5, 0.5), b=0.12, color=GOLD)
            box('metal', 'body', bone, (e * 1.4, sy - 4.4 - i * 3.7, -5.25), (1, 1, 0.6), b=0.2, color=GOLD)
        arm(e, k, 'main', 'main', 'skin', up=5.9, fw=4.6, cuff='lapel')
        limb('metal', 'arm', f'foretw2_{k}', RIG['arms'][k]['elbow'], RIG['arms'][k]['wrist'], (5.5, 5.5), (0.72, 0.77), b=0.12, color=GOLD)
        limb('second', 'arm', f'foretw2_{k}', RIG['arms'][k]['elbow'], RIG['arms'][k]['wrist'], (4.7, 4.7), (0.95, 1.04), b=0.25)
    box('lapel', 'body', 'spine_03', (0, sy + 4, 2.9), (6.8, 4.2, 1.3), b=0.35)
    box('accent', 'body', 'spine_03', (0, sy + 2.3, -4.9), (3.2, 2, 1.4), b=0.4)
    box('accent', 'body', 'spine_03', (0.5, sy - 0.9, -5.2), (2.5, 5, 0.9), (0, 0, 0.1), b=0.3, taper=(1.3, 1))
    box('accent', 'body', 'spine_03', (-0.7, sy - 0.3, -5.5), (2.1, 3.8, 0.8), (0, 0, -0.12), b=0.3, taper=(1.3, 1), shade=0.85)
    box('gem', 'body', 'spine_03', (0, sy + 2.3, -5.7), (1, 1, 0.5), b=0.2, color='#3a9a5a')
    box('lapel', 'body', 'spine_02', (0, 29.4, 0.6), (cw * 0.9, 1.9, 10.7), b=0.3)
    box('metal', 'body', 'spine_02', (0, 29.4, -4.9), (2.6, 2.3, 0.5), b=0.2, color=GOLD)
    for i, c in enumerate(('#c0142a', '#2a6ac2')):  # medals from a country that no longer exists
        box('gem', 'body', 'spine_03', (-7 + i * 2, sy - 3.6, -5.3), (1.4, 1.6, 0.4), b=0.12, color=c)
        box('metal', 'body', 'spine_03', (-7 + i * 2, sy - 5.3, -5.35), (1.4, 1.4, 0.5), (0, 0, 0.78), b=0.2, color=GOLD)
    box('gem', 'arm', 'ring_01_r', J['ring_01_r'] * 0.6 + J['ring_02_r'] * 0.4 + [0, 1, 0], (1.3, 0.7, 1.3), b=0.2, color='#3a9a5a')
    box('skin', 'body', 'neck_01', (0, sy + 6, -1), (5.4, 8, 5.4), b=0.7, shade=0.8)
    box('second', 'body', 'neck_01', (0, sy + 3.8, -1), (6, 2.8, 6), b=0.5)
    legs('gloss', 7.5, color='#15100f')
    head(10.8, 6.6, jaw=(0.62, 0.84), nose=(1.7, 3.2, 2.1))
    eyes(2.6, '#4f7a34', 2.8, 1.85)
    brows(2.7, 2.35, (3.5, 0.85, 1), 0.02, lift=(0, 0.25))
    mouth('#a85f50', 3.2, y=-4.6, full=(0.28, 0.4), drop=1.5)
    for e, _ in SIDES:
        up = {'smile': 0.7, 'grin': 0.6, 'frown': -0.5} | ({'smirk': 0.9} if e > 0 else {})
        hb('hair', (e * 1.25, -3.7, -0.6), (2.3, 0.55, 0.6), (0, 0, e * -0.14), b=0.15, morphs={s: (lambda u, p, a=a, e=e: (0, a * 0.5 if u[0] * e > 0 else 0, 0)) for s, a in up.items()})
        hb('hair', (e * 2.75, -3.5, -0.6), (1.2, 0.42, 0.5), (0, 0, e * 0.7), b=0.12, morphs={s: move(0, a * 0.7) for s, a in up.items()})
    hb('hair', (0, -6.2, -0.1), (1.7, 2, 1), b=0.3, taper=(0.55, 0.7), morphs={'open': move(0, -1.35), 'grin': move(0, -0.4)})
    hb('metal', (6, -2.9, 5.4), (0.4, 1.3, 1.1), b=0.12, color=GOLD, bone='ear_r')
    # Parted in the middle, down to the collar.
    for e, k in SIDES:
        hb('hair', (e * 2.95, 6.9, 5.3), (5.9, 1.5, 11.8), (0, 0, e * -0.1), b=0.5)
        hb('hair', (e * 3.5, 5.6, -0.2), (4.7, 2.3, 1.2), (0, 0, e * -0.24), b=0.4, shade=0.85)
        for i in range(4):
            long = (9.4, 12.2, 13, 13.4)[i]
            hb('hair', (e * (5.85 + 0.1 * i), 6.2 - long / 2, 1.3 + i * 2.9), (1.25, long, 3), (0, 0, e * 0.05), b=0.4, shade=0.75 if i % 2 else 1, bone=f'hair_{k}')
    for i in range(4):
        hb('hair', ((i - 1.5) * 2.95, -0.2, 11.6), (3, 13.4, 1.5), b=0.4, shade=0.75 if i % 2 else 1, bone='hair_b')


out = HERE / '.cache' / 'export'
out.mkdir(parents=True, exist_ok=True)
SIX = {RIGS[t]['id']: t for t in RIGS}
for who in sys.argv[1:] or SIX:
    TOKEN = SIX[who]
    RIG = RIGS[TOKEN]
    J = {k: np.array(v, float) for k, v in RIG['joints'].items()}
    NAMES, prims = list(J), {}
    globals()[who]()
    done = [p.done() for p in prims.values()]
    assert set(prims['skin', H].m) == set(SHAPES)
    write(out / f'toy_{who}.glb', done, J)
    print(who, 'triangles', sum(len(p.t) for p in done), 'draws', len(done))
(GAME / 'rigs.json').write_text(json.dumps(RIGS, separators=(',', ':'), ensure_ascii=False), encoding='utf8', newline='\n')
(GAME / 'fit.json').write_text(json.dumps(FITS, indent=1, ensure_ascii=False), encoding='utf8', newline='\n')
