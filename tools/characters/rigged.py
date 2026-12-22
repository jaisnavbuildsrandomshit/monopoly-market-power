"""Blender side: objects from parts, preview materials, face shapes, skeleton, export."""
import os

import bpy
import numpy as np

import blend as B


def gb(p):
    """Game space (y up, facing −z) to Blender (z up)."""
    p = np.asarray(p, float)
    return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)


def image_material(name, color=None, normal=None, rough=None, tint=None, normal_strength=1.0, metal=0.0, **kw):
    """`rough` is a number or the path of a map (its green channel)."""
    m = B.principled(name, rough=rough if isinstance(rough, float) else 0.5, metal=metal)
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    for k, v in kw.items():
        b.inputs[k].default_value = v

    def img(path, srgb):
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(os.path.abspath(path), check_existing=True)
        t.image.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'
        return t

    if color:
        t = img(color, True)
        out = t.outputs['Color']
        if tint is not None:
            mix = nt.nodes.new('ShaderNodeMix')
            mix.data_type = 'RGBA'
            mix.blend_type = 'MULTIPLY'
            mix.inputs['Factor'].default_value = 1
            nt.links.new(out, mix.inputs['A'])
            mix.inputs['B'].default_value = (*B.srgb(tint), 1)
            out = mix.outputs['Result']
        nt.links.new(out, b.inputs['Base Color'])
    if isinstance(rough, str):
        t = img(rough, False)
        sep = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(t.outputs['Color'], sep.inputs['Color'])
        nt.links.new(sep.outputs['Green'], b.inputs['Roughness'])
    if normal:
        t = img(normal, False)
        n = nt.nodes.new('ShaderNodeNormalMap')
        n.inputs['Strength'].default_value = normal_strength
        nt.links.new(t.outputs['Color'], n.inputs['Color'])
        nt.links.new(n.outputs['Normal'], b.inputs['Normal'])
    return m


def ao_multiply(m):
    """Multiplies a material's colour by the mesh's 'Color' attribute (baked shade)."""
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    at = nt.nodes.new('ShaderNodeVertexColor')
    at.layer_name = 'Color'
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.blend_type = 'MULTIPLY'
    mix.inputs['Factor'].default_value = 1
    src = b.inputs['Base Color'].links
    if src:
        nt.links.new(src[0].from_socket, mix.inputs['A'])
    else:
        mix.inputs['A'].default_value = b.inputs['Base Color'].default_value
    nt.links.new(at.outputs['Color'], mix.inputs['B'])
    nt.links.new(mix.outputs['Result'], b.inputs['Base Color'])
    return m


def to_object(p, names, mats):
    me = bpy.data.meshes.new(p.name)
    me.from_pydata([tuple(v) for v in gb(p.v)], [], p.f)
    if p.uv is not None:
        layer = me.uv_layers.new(name='UVMap')
        fu = p.fuv if p.fuv is not None else p.f
        layer.data.foreach_set('uv', np.array([p.uv[i] for f in fu for i in f], float).ravel())
    if p.smooth:
        me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    if p.color is not None:
        c = np.asarray(p.color, float)
        if c.ndim == 1:
            c = np.repeat(c[:, None], 3, 1)
        a = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        a.data.foreach_set('color', np.concatenate([c, np.ones((len(c), 1))], 1).astype(np.float32).ravel())
    ob = bpy.data.objects.new(p.name, me)
    bpy.context.scene.collection.objects.link(ob)
    if p.mat in mats:
        me.materials.append(mats[p.mat])
    if p.bone:
        vg = ob.vertex_groups.new(name=p.bone)
        vg.add(list(range(len(p.v))), 1.0, 'REPLACE')
    elif p.w is not None:
        nm = getattr(p, 'bones', names)
        w = np.asarray(p.w)
        # Four influences per vertex, as the engine has.
        if w.shape[1] > 4:
            cut = np.sort(w, 1)[:, -4][:, None]
            w = np.where(w >= cut, w, 0)
        w = w / np.maximum(w.sum(1, keepdims=True), 1e-9)
        for j, k in enumerate(nm):
            idx = np.nonzero(w[:, j] > 0.004)[0]
            if len(idx):
                vg = ob.vertex_groups.new(name=k)
                for i in idx:
                    vg.add([int(i)], float(w[i, j]), 'REPLACE')
    if p.morphs:
        ob.shape_key_add(name='Basis')
        for k, d in p.morphs.items():
            sk = ob.shape_key_add(name=k)
            sk.data.foreach_set('co', gb(p.v + d).ravel())
            sk.value = 0
    return ob


def express(objects, **values):
    for ob in objects:
        sk = ob.data.shape_keys
        if sk:
            for kb in sk.key_blocks:
                if kb.name != 'Basis':
                    kb.slider_min, kb.slider_max = -2, 2
                    kb.value = values.get(kb.name, 0)


def preview_materials(files, spec):
    hair = spec.get('hair_color', '#2a1c14')
    m = {
        'skin': image_material('skin', files['color'], files['normal'], files['rough'], **{'Subsurface Weight': 0.18, 'Subsurface Scale': 0.35, 'Specular IOR Level': 0.45}),
        'eye': ao_multiply(image_material('eye', files['eye'], rough=0.12, **{'Coat Weight': 1.0, 'Coat Roughness': 0.02})),
        'lash': B.principled('lash', '#0b0807', 0.55),
        'brow': B.principled('brow', spec['brow']['color'], 0.6),
        'teeth': B.principled('teeth', '#efe7d6', 0.18, **{'Coat Weight': 0.6, 'Subsurface Weight': 0.1, 'Subsurface Scale': 0.2}),
        'gold': B.principled('gold', '#f0bf4a', 0.18, 1.0),
        'gum': B.principled('gum', '#a84a50', 0.25, **{'Coat Weight': 0.6}),
        'hair': B.principled('hair', hair, 0.38),
    }
    return m
