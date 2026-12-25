"""Looks at a person while they are being made: sheets rendered in Blender, straight from the parts.

    python workshop.py ruby [views=front,quarter,side,back] [mode=clay|paint|shape] [size=420x520] [aim=body|chest|handR|handL|belly]
                       [tag=name] [out=folder] [samples=20] [only=main,glove] [head=0]

clay: one grey material, to judge form. paint: the first colourway. shape: black on white.
The head and hair change rarely and take long, so they are kept in .cache/heads until `head=1` is asked for.
"""
import os
import pickle
import sys
import time

import bpy
import numpy as np

import blend as B
import cast as C
import export as X
import face as F
import features as FT
import hair as HR
import outfits as OF
import rigged as G
import skin as K

HEADS = os.path.join(K.CACHE, 'heads')
# Where to look and how much of it to show, in game units (x right, y up, −z towards the viewer).
AIMS = dict(body=((0, 40, -6), 66), chest=((0, 45, -3), 34), belly=((0, 33, -5), 34), neck=((0, 53, -2), 24), handR=((10.5, 41, -19), 17), handL=((-10.5, 41, -19), 17), elbow=((19, 42, -6), 26), bust=((0, 50, -3), 50))
VIEWS = dict(front=(0, 4), quarter=(38, 6), quarter2=(-38, 6), side=(90, 4), side2=(-90, 4), back=(180, 6), top=(20, 55), low=(25, -12), over=(0, 38))


def head_parts(name, body, fresh=False):
    """Skin of the head, eyes, lashes, brows, teeth and hair; the body's own skin is cut by the clothes."""
    path = os.path.join(HEADS, name + '.pkl')
    if not fresh and os.path.exists(path):
        parts, springs = pickle.load(open(path, 'rb'))
        body.springs.update(springs)
        return parts
    rng = np.random.default_rng(7)
    before = dict(body.springs)
    hair = X.hair_rig(name, body, HR.build(name, body, rng), body.names)
    parts = [FT.eyes(body), FT.lashes(body, rng), FT.brows(body, rng), *hair]
    os.makedirs(HEADS, exist_ok=True)
    pickle.dump((parts, {k: v for k, v in body.springs.items() if k not in before}), open(path, 'wb'))
    return parts


def pictures(name):
    """The painted skin and eye, made once."""
    base = os.path.join(X.WORK, name)
    if not os.path.exists(base + '_eye.png'):
        os.makedirs(X.WORK, exist_ok=True)
        X.paint(name, K.Texels(1024), base)
    return base


def cloth_look(name, mat, way):
    """A preview of each cloth, close to what the game draws."""
    slot = dict(main=0, second=1, lapel=2, accent=3, trim=4, trousers=5, glove=6)
    if mat not in slot:
        return None
    from cloths import PREVIEW
    kw = dict(PREVIEW.get(name, {}).get(mat, {}))
    rough = kw.pop('rough', 0.7)
    metal = kw.pop('metal', 1.0 if mat == 'trim' else 0.0)
    return B.principled(mat, way[slot[mat]], rough, metal, **kw)


def materials(name, mode):
    m = {}
    spec = C.CAST[name]
    if mode == 'paint':
        base = pictures(name)
        m.update(G.preview_materials(dict(color=base + '_color.png', normal=base + '_normal.png', rough=base + '_rough.png' if os.path.exists(base + '_rough.png') else 0.5, eye=base + '_eye.png'), dict(spec, hair_color=HR.COLORS[name][0])))
        way = OF.WAYS[name][0]
        for k in ('main', 'second', 'lapel', 'accent', 'trim', 'trousers', 'glove'):
            m[k] = cloth_look(name, k, way)
        m['hair2'] = B.principled('hair2', HR.COLORS[name][1], 0.38)
        for k, (kind, col) in X.MERGED.items():
            if k not in m:
                m[k] = B.principled(k, col, dict(metal=0.24, gem=0.1, pearl=0.2, gloss=0.25).get(kind, 0.4), 1.0 if kind == 'metal' else 0.0)
    return m


def stage(parts, names, name, mode):
    B.reset()
    mats = materials(name, mode)
    if mode != 'paint':
        grey = B.principled('clay', '#b9aea4' if mode == 'clay' else '#000000', 0.62)
        mats = {p.mat: grey for p in parts}
        if mode == 'clay':
            mats['eye'] = B.principled('eye', '#e8e2da', 0.25)
            for k in ('hair', 'hair2', 'brow'):
                mats[k] = B.principled(k, '#8f8279', 0.6)
    out = [G.to_object(p.copy(morphs={}, color=None) if mode != 'paint' else p.copy(morphs={}), getattr(p, 'bones', names), mats) for p in parts]
    return out


def lights(center, size, mode):
    """A soft warm key high in front, a cool fill, a coloured edge: the light the game aims for."""
    sc = bpy.context.scene
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    if mode == 'shape':
        bg.inputs[0].default_value = (1, 1, 1, 1)
        return
    bg.inputs[0].default_value = (0.10, 0.11, 0.14, 1) if mode == 'paint' else (0.22, 0.22, 0.24, 1)
    c = np.array(center, float)

    def area(at, energy, wide, color):
        d = bpy.data.lights.new('a', 'AREA')
        d.energy, d.size, d.color = energy * size * size, wide * size, color
        o = bpy.data.objects.new('a', d)
        o.location = c + np.array([at[0], at[1], at[2]]) * size  # Blender space; people here face +y
        o.rotation_euler = B._look(c - np.array(o.location))
        sc.collection.objects.link(o)

    area((0.75, 1.35, 1.35), 30, 0.55, (1.0, 0.89, 0.76))
    area((-1.6, 1.1, 0.35), 9, 1.5, (0.66, 0.78, 1.0))
    area((-1.2, -1.3, 0.9), 24, 0.5, (0.45, 0.75, 1.0) if mode == 'paint' else (1, 1, 1))
    area((1.4, -1.2, 0.7), 18, 0.5, (1.0, 0.42, 0.66) if mode == 'paint' else (1, 1, 1))


def shoot(name, parts, names, views, mode, size, aim, out, tag, samples=20):
    stage(parts, names, name, mode)
    (x, y, z), span = AIMS[aim]
    c = G.gb(np.array([x, y, z], float))
    lights(c, span, mode)
    W, H = size
    files = []
    for v in views:
        yaw, pitch = VIEWS[v]
        lens = 85
        dist = span * lens / 36 * (max(W, H) / H if W < H else 1) * 1.0
        cam = B.camera(c, dist, yaw + 180, pitch, lens)
        cam.data.sensor_fit = 'VERTICAL'
        cam.data.sensor_height = 36
        f = os.path.join(out, f'{tag}-{mode}-{v}.png')
        B.render(f, W, H, 1 if mode == 'shape' else samples)
        files.append(f)
    sheet = os.path.join(out, f'{tag}-{mode}.png')
    B.sheet(files, sheet, len(files))
    return sheet


def options(args):
    return dict(a.split('=', 1) for a in args if '=' in a)


if __name__ == '__main__':
    name = sys.argv[1]
    o = options(sys.argv[2:])
    t = time.time()
    B.reset()
    body = F.Body(C.CAST[name])
    body.springs = {}
    rng = np.random.default_rng(7)
    clothes, keep = OF.build(name, body, rng)
    parts = [X.refine(body.skin_part(body.shown(keep)), body.names)] + clothes
    for p in parts:
        if not hasattr(p, 'bones'):
            p.bones = body.names
    if o.get('head', '') != 'none':
        parts += head_parts(name, body, o.get('head') == '1')
    if 'only' in o:
        parts = [p for p in parts if p.mat in o['only'].split(',') or p.name in o['only'].split(',')]
    t1 = time.time()
    out = o.get('out', os.path.join(K.CACHE, 'sheets'))
    os.makedirs(out, exist_ok=True)
    for mode in o.get('mode', 'clay').split(','):
        s = shoot(name, parts, body.names, o.get('views', 'front,quarter,side,back').split(','), mode, tuple(int(x) for x in o.get('size', '420x520').split('x')), o.get('aim', 'body'), out, o.get('tag', name), int(o.get('samples', 20)))
        print(s, f'build {t1 - t:.0f}s render {time.time() - t1:.0f}s')
