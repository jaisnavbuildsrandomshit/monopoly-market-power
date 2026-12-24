"""Building blocks for the bar: scanned materials, scanned furniture, neon tubes, bottles. Metres, z up."""
import math, os, random
import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, '.cache')
TEX, MODELS, FONTS = (os.path.join(CACHE, d) for d in ('tex', 'models', 'fonts'))
mats, protos = {}, {}


def _img(path, data=False):
    im = bpy.data.images.load(path, check_existing=True)
    if data:
        im.colorspace_settings.name = 'Non-Color'
    return im


def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1.0,)


def surface(name, tex=None, size=1.0, tint=None, rough=None, rmul=1.0, bump=0.004, metal=0.0, coat=0.0, coat_rough=0.15, sheen=0.0, grime=0.0, gain=1.0, turn=0.0, color='#808080', spec=0.5):
    """A scanned material laid on by box projection (`size` metres per repeat), optionally tinted, varnished and dirtied."""
    if name in mats:
        return mats[name]
    m = mats[name] = bpy.data.materials.new(name)
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    b = N['Principled BSDF']
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = coat_rough
    b.inputs['Sheen Weight'].default_value = sheen
    b.inputs['Specular IOR Level'].default_value = spec
    co = N.new('ShaderNodeTexCoord')
    mp = N.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (1 / size,) * 3
    mp.inputs['Rotation'].default_value = (0, 0, turn)
    geo = N.new('ShaderNodeNewGeometry')
    L.new(geo.outputs['Position'] if name.startswith('w_') else co.outputs['Object'], mp.inputs['Vector'])

    def tx(key, data):
        p = os.path.join(TEX, tex, key + '.jpg')
        if not os.path.exists(p):
            return None
        t = N.new('ShaderNodeTexImage')
        t.image = _img(p, data)
        t.projection = 'BOX'
        t.projection_blend = 0.15
        L.new(mp.outputs['Vector'], t.inputs['Vector'])
        return t.outputs['Color']

    c = tx('color', False) if tex else None
    if c is None:
        rgb = N.new('ShaderNodeRGB')
        rgb.outputs[0].default_value = srgb(color)
        c = rgb.outputs[0]
    if tint or gain != 1.0:
        x = N.new('ShaderNodeMix')
        x.data_type, x.blend_type = 'RGBA', 'MULTIPLY'
        x.inputs['Factor'].default_value = 1.0
        t = srgb(tint or '#ffffff')
        x.inputs[7].default_value = tuple(v * gain for v in t[:3]) + (1,)
        L.new(c, x.inputs[6])
        c = x.outputs[2]
    r = tx('rough', True) if tex else None
    if grime:
        n = N.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = 1.7
        n.inputs['Detail'].default_value = 9
        n.inputs['Roughness'].default_value = 0.66
        L.new(geo.outputs['Position'], n.inputs['Vector'])
        q = N.new('ShaderNodeMapRange')
        q.inputs['From Min'].default_value, q.inputs['From Max'].default_value = 0.42, 0.66
        q.inputs['To Max'].default_value = grime
        L.new(n.outputs['Fac'], q.inputs['Value'])
        x = N.new('ShaderNodeMix')
        x.data_type, x.blend_type = 'RGBA', 'MULTIPLY'
        x.inputs[7].default_value = (0.16, 0.11, 0.075, 1)
        L.new(q.outputs['Result'], x.inputs['Factor'])
        L.new(c, x.inputs[6])
        c = x.outputs[2]
    L.new(c, b.inputs['Base Color'])
    if rough is not None:
        b.inputs['Roughness'].default_value = rough
    elif r is not None:
        k = N.new('ShaderNodeMath')
        k.operation = 'MULTIPLY'
        k.use_clamp = True
        k.inputs[1].default_value = rmul
        L.new(r, k.inputs[0])
        L.new(k.outputs[0], b.inputs['Roughness'])
    h = tx('height', True) if tex and bump else None
    if h is not None:
        u = N.new('ShaderNodeBump')
        u.inputs['Distance'].default_value = bump
        u.inputs['Strength'].default_value = 1.0
        L.new(h, u.inputs['Height'])
        L.new(u.outputs['Normal'], b.inputs['Normal'])
    return m


def plain(name, color, rough=0.5, metal=0.0, trans=0.0, ior=1.45, coat=0.0, alpha=1.0, sheen=0.0):
    if name in mats:
        return mats[name]
    m = mats[name] = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = srgb(color)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Transmission Weight'].default_value = trans
    b.inputs['IOR'].default_value = ior
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Alpha'].default_value = alpha
    b.inputs['Sheen Weight'].default_value = sheen
    return m


def glow(name, color, power, image=None):
    """A surface that gives light. `power` is radiance; with `image` it is a screen or a lit print."""
    if name in mats:
        return mats[name]
    m = mats[name] = bpy.data.materials.new(name)
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    N.remove(N['Principled BSDF'])
    e = N.new('ShaderNodeEmission')
    e.inputs['Color'].default_value = srgb(color)
    e.inputs['Strength'].default_value = power
    if image:
        t = N.new('ShaderNodeTexImage')
        t.image = _img(image)
        L.new(t.outputs['Color'], e.inputs['Color'])
    L.new(e.outputs[0], N['Material Output'].inputs['Surface'])
    return m


GROUP = ['warm']


def add(o, mat=None, group=None):
    if o.name not in bpy.context.scene.collection.all_objects:
        bpy.context.scene.collection.objects.link(o)
    if mat is not None:
        o.data.materials.clear()
        o.data.materials.append(mat)
    o.lightgroup = group or GROUP[0]
    return o


def mesh(name, v, f, mat, smooth=False, uv=None, group=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in v], [], f)
    if uv:
        l = me.uv_layers.new(name='UVMap')
        for p in me.polygons:
            for i, k in zip(p.loop_indices, p.vertices):
                l.data[i].uv = uv[k]
    me.update()
    if smooth:
        me.shade_smooth()
    return add(bpy.data.objects.new(name, me), mat, group)


def box(size, at, mat, rot=0.0, bevel=0.004, tilt=(0, 0)):
    x, y, z = (s / 2 for s in size)
    v = [(sx * x, sy * y, sz * z) for sz in (-1, 1) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    o = mesh('box', v, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat)
    o.location = at
    o.rotation_euler = (tilt[0], tilt[1], rot)
    if bevel:
        b = o.modifiers.new('b', 'BEVEL')
        b.width, b.segments = min(bevel, 0.45 * min(size)), 2
    return o


def quad(w, h, at, mat, face, uv=((0, 0), (1, 0), (1, 1), (0, 1)), tilt=0.0):
    """An upright rectangle whose front looks along `face` (radians from +x)."""
    o = mesh('quad', [(-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2)], [(0, 1, 2, 3)], mat, uv=uv)
    o.location = at
    o.rotation_euler = (tilt, 0, face + math.pi / 2)
    return o


def lathe(profile, at, mat, seg=40, rot=0.0):
    v, f, n = [], [], len(profile)
    for k in range(seg):
        a = 2 * math.pi * k / seg
        v += [(r * math.cos(a), r * math.sin(a), z) for r, z in profile]
    for k in range(seg):
        for i in range(n - 1):
            a, b = k * n + i, ((k + 1) % seg) * n + i
            f.append((a, b, b + 1, a + 1))
    o = mesh('lathe', v, f, mat, smooth=True)
    o.location = at
    e = o.modifiers.new('e', 'EDGE_SPLIT')
    e.split_angle = math.radians(38)
    return o


def tube(pts, r, mat, closed=False, res=6, smooth=True, group=None):
    c = bpy.data.curves.new('tube', 'CURVE')
    c.dimensions, c.bevel_depth, c.bevel_resolution, c.resolution_u, c.use_fill_caps = '3D', r, 3, res, True
    s = c.splines.new('BEZIER' if smooth else 'POLY')
    p = s.bezier_points if smooth else s.points
    p.add(len(pts) - 1)
    for q, t in zip(p, pts):
        q.co = tuple(t) if smooth else (*t, 1)
        if smooth:
            q.handle_left_type = q.handle_right_type = 'AUTO'
    s.use_cyclic_u = closed
    return add(bpy.data.objects.new('tube', c), mat, group)


def neon(text, font, size, at, face, color, power=14.0, r=0.006, group='neon', back='#0c0a0a', board=True):
    """Glass tube lettering on standoffs, in front of a dark board. `face`: the way it looks, radians from +x."""
    c = bpy.data.curves.new('neon', 'FONT')
    c.body, c.size, c.align_x, c.align_y = text, size, 'CENTER', 'CENTER'
    c.font = bpy.data.fonts.load(os.path.join(FONTS, font + '.ttf'), check_existing=True)
    c.extrude, c.bevel_depth, c.bevel_resolution = 0.0015, r, 3
    o = add(bpy.data.objects.new('neon', c), glow('neon ' + color, color, power), group)
    n = Vector((math.cos(face), math.sin(face), 0))
    o.location = Vector(at) + n * 0.045
    o.rotation_euler = (math.pi / 2, 0, face + math.pi / 2)
    bpy.context.view_layer.update()
    if board:
        w, h = o.dimensions.x + 0.16, o.dimensions.y + 0.13
        box((w, 0.02, h), Vector(at) + n * 0.01, plain('neonboard', back, 0.35), face + math.pi / 2, 0.006)
    return o


def lamp(kind, at, power, color, size=0.1, group=None, look=None, cone=None, blend=0.4):
    d = bpy.data.lights.new('l', kind)
    d.energy, d.color = power, srgb(color)[:3]
    if kind == 'AREA':
        if isinstance(size, tuple):
            d.shape, d.size, d.size_y = 'RECTANGLE', *size
        else:
            d.size = size
    else:
        d.shadow_soft_size = size
    if kind == 'SPOT':
        d.spot_size, d.spot_blend = cone or 1.2, blend
    o = add(bpy.data.objects.new('l', d), None, group)
    o.location = at
    if look is not None:
        o.rotation_euler = (Vector(look) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    return o


def put(name, x, y, z=0.0, rot=0.0, scale=1.0, tint=None, skip=(), tilt=0.0):
    """A scanned model, standing on its own origin. Copies share their mesh."""
    if name not in protos:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS, name, name + '.gltf'))
        new = [o for o in bpy.data.objects if o not in before]
        protos[name] = [(o.data, o.matrix_world.copy(), o.name) for o in new if o.type == 'MESH']
        for o in new:
            bpy.data.objects.remove(o)
    M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(rot), 4, 'Z') @ Matrix.Rotation(math.radians(tilt), 4, 'X') @ Matrix.Scale(scale, 4)
    out = []
    for me, mw, n in protos[name]:
        if any(s in n for s in skip):
            continue
        o = add(bpy.data.objects.new(n, me))
        o.matrix_world = M @ mw
        out.append(o)
    return out


def rnd(seed):
    return random.Random(seed)
