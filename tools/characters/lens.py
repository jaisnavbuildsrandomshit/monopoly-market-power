"""A photographer for heads: puts pieces of a head in front of a camera and takes pictures (Cycles, on the processor).

    import lens
    lens.studio()                              # empty scene, lights
    lens.add('skin', v, faces, lens.clay())    # any mesh; coordinates y up, facing +z (or −z with turn=True)
    lens.shoot(path, yaw=0, …)
"""
import math

import bpy
import numpy as np
from mathutils import Matrix, Vector


def studio(samples=24, size=512, world=(0.030, 0.028, 0.032)):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    c = sc.cycles
    c.device, c.samples, c.use_denoising = 'CPU', samples, True
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transparent_max_bounces = 4, 2, 2, 12
    sc.render.threads_mode, sc.render.threads = 'FIXED', 3
    sc.render.resolution_x = sc.render.resolution_y = size
    sc.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (*world, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 3.0
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    return sc


def gb(v):
    v = np.asarray(v, float)
    return np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1)


def light(at, to, power, color, size):
    """An area lamp (positions y up)."""
    d = bpy.data.lights.new('l', 'AREA')
    d.energy, d.color, d.size = power, color, size
    o = bpy.data.objects.new('l', d)
    a, b = Vector(gb(np.array(at))), Vector(gb(np.array(to)))
    o.matrix_world = Matrix.Translation(a) @ (b - a).to_track_quat('-Z', 'Y').to_matrix().to_4x4()
    bpy.context.scene.collection.objects.link(o)
    return o


def portrait(c, u=1.0, clay=False):
    """A soft warm key from above left, a cool fill, a coloured edge. c: middle of the head, u: its height / 2.2."""
    c = np.asarray(c, float)
    at = lambda x, y, z: c + np.array([x, y, z]) * u
    k = u * u
    if clay:
        light(at(-3.4, 3.2, 4.2), c, 330 * k, (1, 0.95, 0.90), 1.9 * u)
        light(at(4.2, 0.8, 3.0), c, 34 * k, (0.75, 0.86, 1), 4 * u)
        light(at(2.6, 2.4, -3.8), c, 150 * k, (1, 1, 1), 1.6 * u)
    else:
        light(at(-3.2, 3.0, 4.4), c, 235 * k, (1, 0.86, 0.68), 2.2 * u)
        light(at(4.4, 0.6, 3.0), c, 55 * k, (0.55, 0.72, 1), 4 * u)
        light(at(3.0, 2.2, -3.6), c, 300 * k, (1, 0.42, 0.66), 1.4 * u)


def material(name, build):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    build(nt, p)
    return m


def clay(color=(0.55, 0.47, 0.42), rough=0.55, sss=0.12):
    def f(nt, p):
        p.inputs['Base Color'].default_value = (*color, 1)
        p.inputs['Roughness'].default_value = rough
        p.inputs['Subsurface Weight'].default_value = sss
        p.inputs['Subsurface Radius'].default_value = (0.10, 0.06, 0.04)
    return material('clay', f)


def black():
    def f(nt, p):
        e = nt.nodes.new('ShaderNodeEmission')
        e.inputs[0].default_value = (0, 0, 0, 1)
        nt.links.new(e.outputs[0], next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL').inputs[0])
    return material('black', f)


def add(name, v, faces, mat, sub=0, uv=None, fuv=None, color=None):
    me = bpy.data.meshes.new(name)
    size = np.array([len(x) for x in faces], np.int32)
    me.vertices.add(len(v))
    me.vertices.foreach_set('co', gb(v).astype(np.float32).ravel())
    me.loops.add(int(size.sum()))
    me.loops.foreach_set('vertex_index', np.concatenate([np.asarray(x, np.int32) for x in faces]))
    me.polygons.add(len(faces))
    me.polygons.foreach_set('loop_start', np.r_[0, np.cumsum(size)[:-1]].astype(np.int32))
    me.update(calc_edges=True)
    me.polygons.foreach_set('use_smooth', np.ones(len(faces), bool))
    if uv is not None:
        lay = me.uv_layers.new(name='uv')
        idx = np.concatenate([np.asarray(x, np.int64) for x in (fuv or faces)])
        lay.data.foreach_set('uv', np.asarray(uv, np.float32)[idx].ravel())
    if color is not None:
        a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        c = np.asarray(color, np.float32)
        c = np.repeat(c[:, None], 3, 1) if c.ndim == 1 else c
        a.data.foreach_set('color', np.concatenate([c, np.ones((len(c), 1), np.float32)], 1).ravel())
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    if sub:
        s = o.modifiers.new('s', 'SUBSURF')
        s.levels = s.render_levels = sub
    return o


def shoot(path, c, u=1.0, yaw=0.0, pitch=4.0, size=512, high=2.7, back=9.0, wide=None):
    """high: how much of the picture's height, in units of u, is seen at the head."""
    sc = bpy.context.scene
    a, b = math.radians(yaw), math.radians(pitch)
    c = np.asarray(c, float)
    d = np.array([math.sin(a) * math.cos(b), math.sin(b), math.cos(a) * math.cos(b)])
    at = c + d * back * u
    cam = sc.camera
    cam.data.lens_unit = 'FOV'
    cam.data.sensor_fit = 'VERTICAL'
    cam.data.angle = 2 * math.atan(high / 2 / back)
    p, q = Vector(gb(at)), Vector(gb(c))
    cam.matrix_world = Matrix.Translation(p) @ (q - p).to_track_quat('-Z', 'Y').to_matrix().to_4x4()
    sc.render.resolution_y = size
    sc.render.resolution_x = wide or size
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return path


def montage(paths, out, cols=None, drop=True):
    import os
    from PIL import Image
    ims = [Image.open(p).convert('RGB') for p in paths]
    cols = cols or len(ims)
    w, h = max(i.width for i in ims), max(i.height for i in ims)
    rows = (len(ims) + cols - 1) // cols
    o = Image.new('RGB', (w * cols, h * rows))
    for k, i in enumerate(ims):
        o.paste(i, ((k % cols) * w, (k // cols) * h))
    o.save(out)
    if drop:
        for p in paths:
            os.remove(p)
    return out
