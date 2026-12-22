"""Small helpers over Blender's Python module: meshes from numpy, materials, a studio and quick renders.

MakeHuman space (y up, facing +z) becomes Blender space (z up, facing −y) through `to_b`.
"""
import math
import os

import bpy
import numpy as np


def to_b(p):
    p = np.asarray(p, float)
    return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)


def from_b(p):
    p = np.asarray(p, float)
    return np.stack([p[..., 0], p[..., 2], -p[..., 1]], -1)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for a in ('objects', 'meshes', 'materials', 'images', 'armatures', 'curves', 'lights', 'cameras'):
        coll = getattr(bpy.data, a)
        for x in list(coll):
            coll.remove(x)


def mesh(name, verts, faces, uvs=None, face_uvs=None, smooth=True, mat=None):
    """An object from vertices already in Blender space; uvs are per corner through face_uvs."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in np.asarray(verts, float)], [], [tuple(int(i) for i in f) for f in faces])
    if uvs is not None:
        layer = me.uv_layers.new(name='UVMap')
        flat = np.array([uvs[i] for f in face_uvs for i in f], float)
        layer.data.foreach_set('uv', flat.ravel())
    if smooth:
        me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if mat is not None:
        me.materials.append(mat)
    return ob


def coords(ob):
    a = np.empty(len(ob.data.vertices) * 3)
    ob.data.vertices.foreach_get('co', a)
    return a.reshape(-1, 3)


def set_coords(ob, v):
    ob.data.vertices.foreach_set('co', np.asarray(v, float).ravel())
    ob.data.update()


def principled(name, color=(0.8, 0.8, 0.8), rough=0.5, metal=0.0, **kw):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*srgb(color), 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    for k, v in kw.items():
        b.inputs[k].default_value = v
    return m


def srgb(c):
    """Accepts '#rrggbb' or an sRGB triple; returns linear."""
    if isinstance(c, str):
        c = [int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    c = np.asarray(c, float)
    return tuple(np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4))


def activate(ob):
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


def apply_modifiers(ob):
    activate(ob)
    for m in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)


def studio(center, size, flip=False):
    """A lounge-like portrait set: warm key from above, cool and pink rims, a dark backdrop."""
    w = bpy.data.worlds.new('w')
    bpy.context.scene.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.05, 0.04, 0.05, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 1.0
    cx, cy, cz = center

    def area(loc, energy, sz, color):
        d = bpy.data.lights.new('a', 'AREA')
        d.energy = energy * size * size
        d.size = sz * size
        d.color = color
        o = bpy.data.objects.new('a', d)
        k = -1 if flip else 1  # characters in game space face the other way
        o.location = (cx + k * loc[0] * size, cy + k * loc[1] * size, cz + loc[2] * size)
        bpy.context.scene.collection.objects.link(o)
        direction = np.array(center) - np.array(o.location)
        o.rotation_euler = _look(direction)

    area((-0.9, -1.7, 1.2), 46, 0.9, (1.0, 0.90, 0.78))
    area((1.5, -1.6, 0.2), 13, 1.6, (1.0, 0.80, 0.70))
    area((1.6, 1.3, 0.9), 34, 0.7, (0.50, 0.76, 1.0))
    area((-1.7, 1.3, 1.0), 26, 0.7, (1.0, 0.45, 0.72))


def _look(d):
    from mathutils import Vector
    return Vector(d).to_track_quat('-Z', 'Y').to_euler()


def camera(center, dist, yaw=0.0, pitch=0.0, lens=70):
    c = bpy.data.cameras.new('cam')
    c.lens = lens
    o = bpy.data.objects.new('cam', c)
    y, p = math.radians(yaw), math.radians(pitch)
    d = np.array([math.sin(y) * math.cos(p), -math.cos(y) * math.cos(p), math.sin(p)])
    o.location = np.array(center) + d * dist
    o.rotation_euler = _look(-d)
    c.clip_end = 10000
    bpy.context.scene.collection.objects.link(o)
    bpy.context.scene.camera = o
    return o


def render(path, w=480, h=600, samples=20):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.render.resolution_x, s.render.resolution_y = w, h
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    s.render.filepath = os.path.abspath(path)
    bpy.ops.render.render(write_still=True)


def sheet(paths, out, cols=3):
    from PIL import Image
    ims = [Image.open(p).convert('RGB') for p in paths]
    w, h = ims[0].size
    rows = math.ceil(len(ims) / cols)
    im = Image.new('RGB', (w * cols, h * rows))
    for i, x in enumerate(ims):
        im.paste(x, ((i % cols) * w, (i // cols) * h))
    im.save(out)
