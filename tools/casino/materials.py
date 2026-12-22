"""Material list for the hall and the node setup that turns a Mat into a Blender material."""
import os

import bpy

from lib import Mat


def lin(h):
    """'#rrggbb' (sRGB) to a linear RGB tuple."""
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)


BRASS = lin('#c9a04e')
GOLD = lin('#d9b45a')


def define(S):
    """Register every material used by the hall."""
    A = S.add_mat
    # surfaces ----------------------------------------------------------
    A(Mat('carpet', tex='carpet.png', tile=9.6, rough=0.96))
    A(Mat('wood', tex='wood.png', tile=1.2, rough=0.42, grain=True))
    A(Mat('marble', tex='marble.png', tile=1.6, rough=0.1))
    A(Mat('marble_dark', tex='marble_dark.png', tile=1.6, rough=0.1))
    A(Mat('damask', tex='damask.png', tile=0.5, rough=0.8, sheen=0.6, sheen_col=(0.8, 0.2, 0.25)))
    A(Mat('silk', tex='silk.png', tile=0.5, rough=0.45, sheen=0.4, sheen_col=(0.2, 0.7, 0.5)))
    A(Mat('velvet', tex='curtain.png', tile=0.5, rough=0.9, sheen=0.7, sheen_col=(0.7, 0.12, 0.2)))
    A(Mat('leather', tex='leather.png', tile=0.18, rough=0.42, normal='leather_n.png', coat=0.25))
    A(Mat('plaster', tex='plaster.png', tile=1.0, rough=0.75))
    A(Mat('ceiling_paint', tex='plaster_green.png', tile=1.0, rough=0.8))
    A(Mat('brass', color=BRASS, mr='brass_mr.png', tile=0.5, rough=0.3, metal=0.92))
    A(Mat('gilt', color=GOLD, mr='gold_mr.png', tile=0.5, rough=0.35, metal=0.9))
    A(Mat('black_metal', color=lin('#1a1816'), rough=0.35, metal=0.6))
    A(Mat('lacquer', color=(1, 1, 1), rough=0.22, coat=0.4, vcol=True))
    A(Mat('bottle', color=(1, 1, 1), rough=0.12, coat=0.3, vcol=True))
    A(Mat('chip', color=(1, 1, 1), rough=0.4, vcol=True))
    A(Mat('cream', color=lin('#e6d9bc'), rough=0.6))
    A(Mat('mirror', color=lin('#e8f0ea'), rough=0.05, metal=0.88))
    A(Mat('glass', color=lin('#e8f4ee'), rough=0.03, lm=False, alpha=0.18))
    A(Mat('crystal', color=lin('#f4fbff'), rough=0.02, lm=False, alpha=0.5))
    A(Mat('art', tex='art.png', tile=1.0, rough=0.7))
    A(Mat('art_wide', tex='art_wide.png', tile=1.0, rough=0.7))
    A(Mat('baize', tex='roulette_cloth.png', tile=1.0, rough=0.95, sheen=0.3))
    A(Mat('felt', color=lin('#0d5136'), rough=0.97, sheen=0.5))
    # emitters ----------------------------------------------------------
    A(Mat('bulb_warm', color=lin('#ffe2b0'), lm=False, emit=lin('#ffcf94'), emit_strength=6.0, channel='A'))
    A(Mat('dome_glow', color=lin('#ffe8c0'), lm=False, emit=lin('#ffd9a0'), emit_strength=2.4, channel='A'))
    A(Mat('shade_warm', color=lin('#f4dcb0'), lm=False, emit=lin('#ffc27a'), emit_strength=3.5, channel='A'))
    A(Mat('shelf_light', color=lin('#ffe9c4'), lm=False, emit=lin('#ffc98a'), emit_strength=9.0, channel='A'))
    for key, col in [('market', '#ffb347'), ('jackpot', '#ff3d9a'), ('highstakes', '#3fe0ff'), ('allin', '#b06bff')]:
        A(Mat('neon_' + key, color=lin('#101010'), lm=False, emit=(1, 1, 1), emit_tex=f'neon_{key}.png', emit_strength=7.0, channel='B'))
    for i in range(4):
        A(Mat(f'screen_{i}', color=lin('#101010'), lm=False, emit=(1, 1, 1), emit_tex=f'slot_{i}.png', emit_strength=1.0, channel='B'))
    A(Mat('topper_r', color=lin('#200808'), lm=False, emit=lin('#ff3b4a'), emit_strength=3.0, channel='B'))
    A(Mat('topper_y', color=lin('#201808'), lm=False, emit=lin('#ffcf3a'), emit_strength=3.0, channel='B'))
    A(Mat('topper_c', color=lin('#082020'), lm=False, emit=lin('#3ae8ff'), emit_strength=3.0, channel='B'))
    # rotor (moves, so no lightmap) --------------------------------------
    A(Mat('rotor_ring', tex='wheel_ring.png', tile=1.0, rough=0.35, lm=False, coat=0.5))
    A(Mat('rotor_wood', tex='wood.png', tile=1.2, rough=0.3, lm=False, grain=True, coat=0.6))
    A(Mat('rotor_brass', color=BRASS, mr='brass_mr.png', tile=0.5, rough=0.28, metal=1.0, lm=False))
    # the card table (separate, unbaked) ----------------------------------
    A(Mat('t_leather', tex='leather.png', tile=0.5, rough=0.4, normal='leather_n.png', lm=False, coat=0.5))
    A(Mat('t_wood', tex='wood.png', tile=1.2, rough=0.3, lm=False, grain=True, coat=0.7))
    A(Mat('t_brass', color=BRASS, mr='brass_mr.png', tile=0.5, rough=0.28, metal=1.0, lm=False))
    A(Mat('t_dark', color=lin('#0a0a0a'), rough=0.6, lm=False))
    A(Mat('t_baize', color=lin('#0d3b29'), rough=1.0, lm=False))
    A(Mat('t_stitch', color=lin('#d8c08a'), rough=0.7, lm=False))


_imgs = {}


def load_img(texdir, name, nc=False):
    key = (name, nc)
    if key not in _imgs:
        im = bpy.data.images.load(os.path.join(texdir, name))
        im.colorspace_settings.name = 'Non-Color' if nc else 'sRGB'
        _imgs[key] = im
    return _imgs[key]


def make_blender_material(m, texdir):
    mat = bpy.data.materials.new(m.name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    uv = nt.nodes.new('ShaderNodeUVMap')
    uv.uv_map = 'UVMap'

    def img_node(name, nc=False):
        n = nt.nodes.new('ShaderNodeTexImage')
        n.image = load_img(texdir, name, nc)
        n.interpolation = 'Linear'
        n.extension = 'REPEAT'
        nt.links.new(uv.outputs['UV'], n.inputs['Vector'])
        return n

    bsdf.inputs['Base Color'].default_value = (*m.color, 1)
    if m.vcol:
        ca = nt.nodes.new('ShaderNodeVertexColor')
        ca.layer_name = 'Col'
        nt.links.new(ca.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = m.rough
    bsdf.inputs['Metallic'].default_value = m.metal
    if m.tex:
        n = img_node(m.tex)
        nt.links.new(n.outputs['Color'], bsdf.inputs['Base Color'])
    if m.normal:
        n = img_node(m.normal, True)
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nm.inputs['Strength'].default_value = 1.0
        nt.links.new(n.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    if m.mr:
        n = img_node(m.mr, True)
        sep = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(n.outputs['Color'], sep.inputs['Color'])
        nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
        nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
    if m.coat:
        bsdf.inputs['Coat Weight'].default_value = m.coat
        bsdf.inputs['Coat Roughness'].default_value = 0.15
    if m.sheen:
        bsdf.inputs['Sheen Weight'].default_value = m.sheen
        bsdf.inputs['Sheen Roughness'].default_value = 0.5
        if m.sheen_col:
            bsdf.inputs['Sheen Tint'].default_value = (*m.sheen_col, 1)
    if m.emit is not None:
        if m.emit_tex:
            n = img_node(m.emit_tex)
            nt.links.new(n.outputs['Color'], bsdf.inputs['Emission Color'])
        else:
            bsdf.inputs['Emission Color'].default_value = (*m.emit, 1)
        bsdf.inputs['Emission Strength'].default_value = m.emit_strength
    if m.alpha is not None:
        bsdf.inputs['Alpha'].default_value = m.alpha
    return mat
