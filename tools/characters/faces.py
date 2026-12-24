"""Finer faces: each head is pictured evenly lit from a few sides, a picture model sharpens those pictures into
photographs, and what it changed is carried back onto the skin.

    python faces.py look out.png [names…]     path-traced heads, front and three-quarter
    python faces.py shoot front|sides [names…]   .cache/faces/<name>_<view>.png and where every pixel lies on the head
    python detail.py front|sides [names…]        the picture model writes .cache/faces/<name>_<view>_ai.png
    python faces.py carry front|sides [names…]   .cache/faces/<name>.npz, used by skin.py from then on
    (front first, all three steps; then the sides)
"""
import os
import sys

import bpy
import numpy as np

import blend as B
import cast as C
import export as X
import face as F
import human as H
import rigged as G
import skin as K

WORK = os.path.join(K.CACHE, 'faces')


def materials(base, brow):
    m = {
        'skin': G.image_material('skin', base + '_color.png', rough=0.46, **{'Subsurface Weight': 0.12, 'Subsurface Scale': 0.25, 'Specular IOR Level': 0.45}),
        'eye': G.ao_multiply(G.image_material('eye', base + '_eye.png', rough=0.25, **{'Coat Weight': 1.0, 'Coat Roughness': 0.02})),
        'lash': B.principled('lash', '#0b0807', 0.6), 'brow': B.principled('brow', brow, 0.65), 'teeth': B.principled('teeth', '#cfc3b2', 0.25), 'gum': B.principled('gum', '#8a4448', 0.3), 'gold': B.principled('gold', '#f0bf4a', 0.18, 1.0),
    }
    return m


def head(name, T, at=(0, 0, 0), fine=True, bare=False):
    """The head and shoulders with their skin, placed at `at`."""
    spec = C.CAST[name]
    os.makedirs(X.WORK, exist_ok=True)
    os.makedirs(WORK, exist_ok=True)
    base = os.path.join(X.WORK, name)
    X.paint(name, T, base, fine=fine)
    body = F.Body(spec)
    rng = np.random.default_rng(7)
    parts = [X.refine(X.refine(body.skin_part(lambda n, q: n[1] > 5.3 and abs(n[0]) < 1.2), body.names), body.names), F.eyes(body)]
    if not bare:
        parts += [F.lashes(body, rng), F.brows(body, rng)]
    mats = materials(base, spec['brow']['color'])
    if bare:  # no mirror images in the eyes
        mats['eye'].node_tree.nodes['Principled BSDF'].inputs['Coat Weight'].default_value = 0
    for p in parts:
        p.v = p.v + np.asarray(at, float)
        p.morphs = {}
        G.to_object(p, body.names, mats)
    return body


def look(out, names):
    T = K.Texels(2048)
    shots = []
    for name in names:
        B.reset()
        body = head(name, T)
        c = G.gb((body.eye_ball('l')[0] + body.eye_ball('r')[0]) / 2) + np.array([0, 0, -1.2])
        B.studio(tuple(c), 13, flip=True)
        for yaw in (180, 215):
            B.camera(tuple(c), 78, yaw, 4, lens=135)
            p = os.path.join(WORK, f'{name}_{yaw}.png')
            B.render(p, 420, 520, 20)
            shots.append(p)
    B.sheet(shots, out, 4)


# Seen from: degrees round from the front (positive: the character's left side), and up.
VIEWS = dict(front=(0, 2), left=(52, 2), right=(-52, 2))
SIZE, LENS = 1024, 215


def flat_light():
    w = bpy.data.worlds.new('even')
    bpy.context.scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes['Background']
    # Brighter from the front and above, the way a photographer lights a passport picture.
    tc, sep, mx = nt.nodes.new('ShaderNodeTexCoord'), nt.nodes.new('ShaderNodeSeparateXYZ'), nt.nodes.new('ShaderNodeMath')
    nt.links.new(tc.outputs['Generated'], sep.inputs[0])
    mx.operation = 'MULTIPLY_ADD'
    mx.inputs[1].default_value, mx.inputs[2].default_value = 0.35, 0.95
    nt.links.new(sep.outputs['Z'], mx.inputs[0])
    nt.links.new(mx.outputs[0], bg.inputs['Strength'])
    bg.inputs['Color'].default_value = (1, 1, 1, 1)


def places(path):
    """The same view, but every pixel holds its position on the head."""
    m = bpy.data.materials.new('place')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    g, e, o = nt.nodes.new('ShaderNodeNewGeometry'), nt.nodes.new('ShaderNodeEmission'), nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(g.outputs['Position'], e.inputs['Color'])
    nt.links.new(e.outputs[0], o.inputs['Surface'])
    sc = bpy.context.scene
    sc.view_layers[0].material_override = m
    keep = sc.world
    sc.world = None
    sc.cycles.samples, sc.cycles.use_denoising = 1, False
    sc.cycles.pixel_filter_type = 'BOX'
    sc.cycles.filter_width = 0.01
    sc.render.image_settings.file_format, sc.render.image_settings.color_depth = 'OPEN_EXR', '32'
    sc.view_settings.view_transform = 'Raw'
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    sc.view_layers[0].material_override = None
    sc.world = keep
    sc.render.image_settings.file_format, sc.render.image_settings.color_depth = 'PNG', '8'


def shoot(names, views):
    T = K.Texels(2048)
    for name in names:
        B.reset()
        body = head(name, T, fine='front' not in views, bare=True)
        flat_light()
        c = G.gb((body.eye_ball('l')[0] + body.eye_ball('r')[0]) / 2) + np.array([0, 2.0, 0.1])
        sc = bpy.context.scene
        sc.render.film_transparent = False
        cams = {}
        for view, (yaw, up) in ((v, VIEWS[v]) for v in views):
            cam = B.camera(tuple(c), 95, 180 + yaw, up, lens=LENS)
            p = os.path.join(WORK, f'{name}_{view}')
            sc.render.engine = 'CYCLES'
            sc.cycles.samples, sc.cycles.use_denoising = 14, True
            sc.render.resolution_x = sc.render.resolution_y = SIZE
            sc.view_settings.view_transform = 'Standard'
            sc.view_settings.look = 'None'
            sc.render.filepath = p + '.png'
            bpy.ops.render.render(write_still=True)
            places(p + '_at.exr')
            m = np.array(cam.matrix_world)
            cams[view] = dict(eye=m[:3, 3], x=m[:3, 0], y=m[:3, 1], z=m[:3, 2], lens=LENS / 36)
        kept = os.path.join(WORK, name + '_cams.npz')
        old = dict(np.load(kept)) if os.path.exists(kept) else {}
        np.savez(kept, **(old | {f'{v}_{k}': x for v, q in cams.items() for k, x in q.items()}))
        print('shot', name)


def read_exr(path):
    im = bpy.data.images.load(path, check_existing=False)
    im.colorspace_settings.name = 'Non-Color'
    w, h = im.size
    a = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    return a.reshape(h, w, 4)[..., :3]  # row 0 at the bottom


def surface(T, body):
    """Where every texel of the face lies on the finished, twice refined skin (the coarse one is a millimetre or two
    off at the lids, enough to paint the eye onto them)."""
    q = X.refine(X.refine(body.skin_part(lambda n, q: n[1] > 5.3 and abs(n[0]) < 1.2), body.names), body.names)
    P = T.at(body.v).astype(np.float32)
    f, fu = np.array([list(x) for x in q.f]), np.array([list(x) for x in q.fuv])
    t = (np.arange(20) + 0.5) / 20
    a, b = [x.ravel() for x in np.meshgrid(t, t)]
    w = np.stack([(1 - a) * (1 - b), a * (1 - b), a * b, (1 - a) * b], 0)
    for k in range(0, len(f), 4000):
        at = np.einsum('qck,cs->qsk', q.uv[fu[k:k + 4000]], w).reshape(-1, 2) * T.n - 0.5
        i, j = np.clip(np.rint(at[:, 1]).astype(int), 0, T.n - 1), np.clip(np.rint(at[:, 0]).astype(int), 0, T.n - 1)
        P[i, j] = np.einsum('qck,cs->qsk', q.v[f[k:k + 4000]], w).reshape(-1, 3)
    return P


def carry(names, views):
    """What the picture model changed, as a ratio per texel: where it changed nothing, nothing happens, so there are
    no seams. The sides are pictured with the front already carried, and only add what the front did not see well."""
    from PIL import Image
    from scipy import ndimage
    T = K.Texels(2048)
    face_ = T.p[..., 1] > 5.9
    for name in names:
        out = os.path.join(WORK, name + '.npz')
        body = F.Body(C.CAST[name])
        P = G.gb(surface(T, body)).astype(np.float32)
        n = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))
        n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
        cams = np.load(os.path.join(WORK, name + '_cams.npz'))
        layer, have = np.zeros(T.p.shape, np.float32), np.zeros(T.p.shape[:2], np.float32)
        if 'front' not in views:
            d = np.load(out)
            layer, have = d['ratio'].astype(np.float32), d['weight'].astype(np.float32)
        lids = np.zeros(T.p.shape[:2], np.float32)
        base = H.base_mesh()[0]
        for sd in ('l', 'r'):
            for up in (True, False):
                lids = np.maximum(lids, K.stroke(T.p, base[H.lid_line(sd, up)[0]], 0.012, False))
        # The skin that folds away when an eye opens: no camera saw it, and the lashes were drawn across the rest of it.
        shut = K.kept(T.p, 'lids', lambda: K.lids(T))
        near = K.smoothstep(0.10, -0.06, K.hairline(T.p, C.CAST[name]['skin'].get('hair_low', 0)))
        for view in views:
            p = os.path.join(WORK, f'{name}_{view}')
            q = {k: cams[f'{view}_{k}'] for k in ('eye', 'x', 'y', 'z', 'lens')}
            before = K.lin(np.asarray(Image.open(p + '.png').convert('RGB'), np.float32) / 255)[::-1]
            after = K.lin(np.asarray(Image.open(p + '_ai.png').convert('RGB').resize((SIZE, SIZE), Image.LANCZOS), np.float32) / 255)[::-1]
            at = read_exr(p + '_at.exr')
            # Exposure and tint may drift: match them broadly, keep everything finer than about 2 cm.
            on = np.abs(at).sum(-1) > 1e-3
            soft = lambda x: ndimage.gaussian_filter(np.where(on, x, 0), 70) / np.maximum(ndimage.gaussian_filter(on.astype(np.float32), 70), 1e-3)
            r = np.log(np.maximum(after, 0.004)) - np.log(np.maximum(before, 0.004))
            r = np.where(on[..., None], np.stack([r[..., k] - 0.85 * soft(r[..., k]) for k in range(3)], -1), 0)
            d = P - q['eye']
            depth = -(d @ q['z'])
            u = (d @ q['x']) / depth * q['lens'] * SIZE + SIZE / 2 - 0.5
            v = (d @ q['y']) / depth * q['lens'] * SIZE + SIZE / 2 - 0.5
            there = np.stack([ndimage.map_coordinates(at[..., k], [v, u], order=0, mode='constant', cval=1e6) for k in range(3)], -1)
            seen = (np.linalg.norm(there - P, axis=-1) < 0.07).astype(np.float32)
            facing = np.abs((n * -d).sum(-1)) / np.linalg.norm(d, axis=-1)
            w = ndimage.gaussian_filter(seen, 3) * seen * face_ * (1 if view == 'front' else 1 - shut) * K.smoothstep(0.32, 0.72, facing) * near * (1 - np.clip(T.mask('inside-mouth') * 1.5, 0, 1)) * (1 - 0.85 * np.clip(lids, 0, 1))
            if view != 'front':
                w = w * (1 - have)
            got = np.stack([ndimage.map_coordinates(r[..., k], [v, u], order=1, mode='nearest') for k in range(3)], -1)
            layer += np.clip(got, -1.6, 1.2) * w[..., None]
            if view == 'front':
                have = w.astype(np.float32)
        if 'front' in views:
            m = np.maximum(shut, 0)[..., None]
            layer = layer * (1 - m) + K.spread(layer, have * (1 - shut) * (1 - np.clip(lids * 2, 0, 1))) * m
        np.savez_compressed(out, ratio=np.clip(layer, -1.8, 1.4).astype(np.float16), weight=have.astype(np.float16))
        print('carried', name, views, 'over', round(float((np.abs(layer).sum(-1) > 0.02).mean() * 100), 1), '% of the picture')


if __name__ == '__main__':
    who = [a for a in sys.argv[2:] if a in C.CAST] or list(C.CAST)
    if sys.argv[1] == 'look':
        look(sys.argv[2], who)
    else:
        views = ['front'] if 'front' in sys.argv else ['left', 'right']
        {'shoot': shoot, 'carry': carry}[sys.argv[1]](who, views)
