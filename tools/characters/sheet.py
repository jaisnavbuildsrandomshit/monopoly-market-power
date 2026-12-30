"""A person's head as a contact sheet, from the same pieces the game gets: python sheet.py ruby out.png [view,view…] [--bald] [--size 460] [--face smile=1,open=.3]

Views: front, q (three-quarter), side, back, close, table (140 pixels, as across the table). Paints the skin anew with --paint.
"""
import os
import sys

import bpy
import numpy as np

import cast as C
import export as E
import face as F
import features as FT
import hair as HR
import lens
import skin as K

VIEWS = {'front': (0, 2.75, 0, 0.0), 'q': (-35, 2.75, 0, 0.0), 'q2': (38, 2.75, 0, 0.0), 'side': (-90, 2.75, 0, 0.0), 'back': (180, 2.75, 0, 0.0), 'close': (-14, 1.55, -0.10, 0.35), 'eye': (-6, 0.80, 0.06, 0.45), 'lid': (-24, 0.36, 0.02, 0.45), 'lip': (-10, 0.60, -0.62, 0.45)}
WORK = os.path.join(K.CACHE, 'sheet')


def skin_mat(base, sss=0.16):
    def f(nt, p):
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(base + '_color.png', check_existing=False)
        nt.links.new(t.outputs[0], p.inputs['Base Color'])
        r = nt.nodes.new('ShaderNodeTexImage')
        r.image = bpy.data.images.load(base + '_normal.png', check_existing=False)
        r.image.colorspace_settings.name = 'Non-Color'
        s = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(r.outputs[0], s.inputs[0])
        nt.links.new(s.outputs[2], p.inputs['Roughness'])
        c = nt.nodes.new('ShaderNodeCombineColor')
        nt.links.new(s.outputs[0], c.inputs[0])
        nt.links.new(s.outputs[1], c.inputs[1])
        c.inputs[2].default_value = 1.0
        n = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(c.outputs[0], n.inputs['Color'])
        nt.links.new(n.outputs[0], p.inputs['Normal'])
        p.inputs['Subsurface Weight'].default_value = sss
        p.inputs['Subsurface Radius'].default_value = (0.9, 0.35, 0.2)
        p.inputs['Specular IOR Level'].default_value = 0.42
    return lens.material('skin', f)


def eye_mat(base):
    def f(nt, p):
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(base + '_eye.png', check_existing=False)
        a = nt.nodes.new('ShaderNodeVertexColor')
        a.layer_name = 'Col'
        m = nt.nodes.new('ShaderNodeMix')
        m.data_type, m.blend_type = 'RGBA', 'MULTIPLY'
        m.inputs[0].default_value = 1.0
        nt.links.new(t.outputs[0], m.inputs[6])
        nt.links.new(a.outputs[0], m.inputs[7])
        nt.links.new(m.outputs[2], p.inputs['Base Color'])
        p.inputs['Roughness'].default_value = 0.35
        p.inputs['Coat Weight'].default_value = 1.0
        p.inputs['Coat Roughness'].default_value = 0.03
    return lens.material('eye', f)


def hair_mat(color, name='hair', rough=0.34, bump=0.25):
    c = E.lin(color)

    def f(nt, p):
        a = nt.nodes.new('ShaderNodeVertexColor')
        a.layer_name = 'Col'
        s = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(a.outputs[0], s.inputs[0])
        u = nt.nodes.new('ShaderNodeUVMap')
        sep = nt.nodes.new('ShaderNodeSeparateXYZ')
        nt.links.new(u.outputs[0], sep.inputs[0])
        # As many strands across as the piece says it is wide, wandering a little toward the tip.
        n = nt.nodes.new('ShaderNodeMath')
        n.operation = 'MULTIPLY'
        nt.links.new(s.outputs[2], n.inputs[0])
        n.inputs[1].default_value = 64 * 3.0
        x = nt.nodes.new('ShaderNodeMath')
        x.operation = 'MULTIPLY'
        nt.links.new(sep.outputs[0], x.inputs[0])
        nt.links.new(n.outputs[0], x.inputs[1])
        v = nt.nodes.new('ShaderNodeCombineXYZ')
        nt.links.new(x.outputs[0], v.inputs[0])
        y = nt.nodes.new('ShaderNodeMath')
        y.operation = 'MULTIPLY'
        nt.links.new(sep.outputs[1], y.inputs[0])
        y.inputs[1].default_value = 1.4
        nt.links.new(y.outputs[0], v.inputs[1])
        z = nt.nodes.new('ShaderNodeMath')
        z.operation = 'MULTIPLY'
        nt.links.new(s.outputs[1], z.inputs[0])
        z.inputs[1].default_value = 91.0
        nt.links.new(z.outputs[0], v.inputs[2])
        t = nt.nodes.new('ShaderNodeTexNoise')
        t.inputs['Detail'].default_value = 3.0
        t.inputs['Scale'].default_value = 1.0
        nt.links.new(v.outputs[0], t.inputs['Vector'])
        b = nt.nodes.new('ShaderNodeBump')
        b.inputs['Strength'].default_value = bump
        b.inputs['Distance'].default_value = 0.25
        nt.links.new(t.outputs[0], b.inputs['Height'])
        nt.links.new(b.outputs[0], p.inputs['Normal'])
        ramp = nt.nodes.new('ShaderNodeMapRange')
        nt.links.new(t.outputs[0], ramp.inputs[0])
        ramp.inputs[1].default_value, ramp.inputs[2].default_value = 0.3, 0.7
        ramp.inputs[3].default_value, ramp.inputs[4].default_value = 0.72, 1.18
        w = nt.nodes.new('ShaderNodeMath')
        w.operation = 'MULTIPLY'
        nt.links.new(ramp.outputs[0], w.inputs[0])
        nt.links.new(s.outputs[0], w.inputs[1])
        m = nt.nodes.new('ShaderNodeVectorMath')
        m.operation = 'SCALE'
        m.inputs[0].default_value = tuple(c)
        nt.links.new(w.outputs[0], m.inputs['Scale'])
        nt.links.new(m.outputs[0], p.inputs['Base Color'])
        p.inputs['Roughness'].default_value = rough
        p.inputs['Specular IOR Level'].default_value = 0.5
    return lens.material(name, f)


def plain(color, rough=0.5, metal=0.0):
    c = E.lin(color)

    def f(nt, p):
        p.inputs['Base Color'].default_value = (*c, 1)
        p.inputs['Roughness'].default_value = rough
        p.inputs['Metallic'].default_value = metal
    return lens.material('plain', f)


def scene(name, paint=False, bald=False, mix=None, clay=False, texels=1024):
    """Sets everything up; returns (middle of the head, its size)."""
    spec = C.CAST[name]
    body = F.Body(spec)
    rng = np.random.default_rng(7)
    os.makedirs(WORK, exist_ok=True)
    base = os.path.join(WORK, name)
    if not clay and (paint or not os.path.exists(base + '_color.png')):
        E.paint(name, K.Texels(texels), base)
    keep = lambda a, g: a[1] > 5.35 and abs(a[0]) < 1.5
    skin = F.fine_skin(body, body.shown(keep), E.refine)
    parts = [skin, FT.eyes(body), FT.lashes(body, rng), FT.brows(body, rng), *FT.teeth(body, {(1, -1)} if name == 'brick' else ())]
    if not bald:
        body.springs = {}
        parts += HR.build(name, body, rng)
    c, r = np.array(body.eye_ball('l')[0]), body.eye_ball('l')[1]
    u = 5 * float(np.mean(body.k))
    mid = np.array([0, c[1], c[2] + 0.75 * u])
    lens.studio(20)
    # The figure faces −z: it is turned round for the camera.
    lens.portrait(mid * [-1, 1, -1], u, clay)
    hair = HR.COLORS[name]
    brow = spec['brow']['color']
    look = {'skin': lambda: lens.clay() if clay else skin_mat(base), 'eye': lambda: lens.clay((0.7, 0.69, 0.67), 0.2, 0) if clay else eye_mat(base), 'lash': lambda: plain('#0b0807', 0.6), 'brow': lambda: hair_mat(brow, 'brow', 0.5, 0.1), 'teeth': lambda: plain('#e9e2d4', 0.25), 'gum': lambda: plain('#a84a50'), 'tongue': lambda: plain('#a8504f', 0.35),
            'gold': lambda: plain('#f0bf4a', 0.25, 1), 'hair': lambda: lens.clay((0.35, 0.33, 0.33), 0.5, 0) if clay else hair_mat(hair[0]), 'hair2': lambda: hair_mat(hair[1], 'hair2')}
    mats = {}
    for p in parts:
        v = p.v.copy()
        for k, x in (mix or {}).items():
            if k in p.morphs:
                v = v + p.morphs[k] * x
        if p.mat not in mats:
            mats[p.mat] = look.get(p.mat, lambda: plain('#c0a060', 0.3, 1))()
        lens.add(p.name, v * [-1, 1, -1], p.f, mats[p.mat], uv=p.uv, fuv=p.fuv, color=p.color)
    return mid * [-1, 1, -1], u


def shoot(mid, u, views, out, size=460, cols=None):
    ps = []
    for k, w in enumerate(views):
        f = f'{out}.{k}.png'
        if w == 'table':
            lens.shoot(f, mid, u, -12, 6, 224, 3.4)
            from PIL import Image
            Image.open(f).convert('RGB').resize((size, size), Image.NEAREST).save(f)
        else:
            yaw, high, dy, dz = VIEWS[w]
            lens.shoot(f, mid + np.array([-0.32 if w == 'lid' else 0, dy, dz]) * u, u, yaw, 3 if w != 'eye' else 0, size, high)
        ps.append(f)
    return lens.montage(ps, out, cols)


if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if not x.startswith('--')]
    opt = {x.split('=', 1)[0]: x.split('=', 1)[1] if '=' in x else True for x in sys.argv[1:] if x.startswith('--')}
    mix = {q.split('=')[0]: float(q.split('=')[1]) for q in opt['--face'].split(',')} if '--face' in opt else None
    views = a[2].split(',') if len(a) > 2 else ['front', 'q', 'side', 'close']
    mid, u = scene(a[0], '--paint' in opt, '--bald' in opt, mix, '--clay' in opt)
    shoot(mid, u, views, a[1], int(opt.get('--size', 460)))
