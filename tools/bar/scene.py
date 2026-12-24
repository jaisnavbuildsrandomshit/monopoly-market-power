"""The High Demand: a casino on the top floor. Builds everything round the card table.

The table's middle is the origin and stands on a gallery (floor at z = 0). In front of the first chair, which is at −y
and looks along +y, the gallery ends in a brass rail; the gaming floor lies a flight of steps lower, and its far side is
one wall of glass with the city beyond. The bar is on the left, machines are on the right, the way in is behind.
"""
import math, os
import bmesh
import bpy
from mathutils import Matrix, Vector
import kit as K
from kit import add, box, glow, lamp, lathe, mesh, neon, plain, put, quad, surface, tube  # noqa: F401  (see kit.py)

GX, GY0, GY1, GH = 6.4, -5.2, 2.75, 3.3      # the gallery: half its width, its back and front edge, its ceiling
PX, PY1, PZ, PH = 11.5, 12.5, -1.6, 4.4      # the gaming floor: half its width, the window, its floor, its ceiling
PR = os.path.join(K.CACHE, 'prints')
rad = math.radians
N, S, E, W = rad(90), rad(-90), 0.0, rad(180)  # the way something faces
WARM = '#ffb468'


# ---------------------------------------------------------------------------
# Materials.
# ---------------------------------------------------------------------------

def printed(name, file, rough=0.6, coat=0.0, sheen=0.0, bump=0.0, repeat=None, tint=None):
    """A picture as a surface: by its own UVs, or laid over the floor every `repeat` metres."""
    if name in K.mats:
        return K.mats[name]
    m = plain(name, '#ffffff', rough, coat=coat, sheen=sheen)
    N_, L = m.node_tree.nodes, m.node_tree.links
    t = N_.new('ShaderNodeTexImage')
    t.image = K._img(f'{PR}/{file}.png')
    b = N_['Principled BSDF']
    c = t.outputs['Color']
    if repeat:
        g, mp = N_.new('ShaderNodeNewGeometry'), N_.new('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = (1 / repeat,) * 3
        L.new(g.outputs['Position'], mp.inputs['Vector'])
        L.new(mp.outputs['Vector'], t.inputs['Vector'])
    if tint:
        x = N_.new('ShaderNodeMix')
        x.data_type, x.blend_type = 'RGBA', 'MULTIPLY'
        x.inputs['Factor'].default_value = 1.0
        x.inputs[7].default_value = K.srgb(tint)
        L.new(c, x.inputs[6])
        c = x.outputs[2]
    L.new(c, b.inputs['Base Color'])
    if bump:
        u = N_.new('ShaderNodeBump')
        u.inputs['Distance'].default_value = bump
        L.new(t.outputs['Color'], u.inputs['Height'])
        L.new(u.outputs['Normal'], b.inputs['Normal'])
    return m


def materials():
    printed('w_carpet', 'carpet', 0.95, sheen=0.25, bump=0.004, repeat=2.1, tint='#c8c4cc')
    surface('w_damask', 'floral_jacquard', 0.8, tint='#c01a28', gain=1.5, rmul=0.75, bump=0.004, sheen=0.35)
    surface('w_panel', 'dark_paneled_wood', 1.5, tint='#c08a68', gain=0.7, rmul=0.6, bump=0.01, coat=0.4, coat_rough=0.18)
    surface('walnut', 'black_walnut_veneer_01', 1.1, tint='#e6bd96', gain=0.85, rmul=0.5, bump=0.0015, coat=0.7, coat_rough=0.08)
    surface('cherry', 'lacquered_cherry_wood', 1.0, tint='#d08a62', gain=0.65, rmul=0.45, bump=0.001, coat=0.9, coat_rough=0.05)
    surface('rosewood', 'rosewood_veneer1', 1.2, tint='#d09a80', gain=0.7, rmul=0.5, bump=0.001, coat=0.9, coat_rough=0.06)
    surface('stone', 'marble_01', 1.2, tint='#6b635c', gain=0.3, rmul=0.3, bump=0.0, coat=0.6, coat_rough=0.04)
    surface('w_marble', 'marble_01', 1.7, tint='#d8c2a4', gain=0.8, rmul=0.35, bump=0.0, coat=0.6, coat_rough=0.05)
    surface('leather', 'leather_red_02', 0.55, color='#5c1712', rmul=0.7, bump=0.003, coat=0.25, coat_rough=0.25)
    surface('velvet', 'velour_velvet', 0.8, tint='#b01224', gain=0.7, bump=0.002, sheen=1.0)
    plain('gold', '#d39a3a', 0.24, 1.0)
    plain('brass', '#b98a42', 0.26, 1.0)
    plain('steel', '#8f9296', 0.28, 1.0)
    plain('black', '#0e0c0b', 0.45)
    plain('lacquer', '#0d090b', 0.14, coat=1.0)
    plain('wine', '#3a0610', 0.18, coat=1.0)
    plain('mirror', '#9a8f84', 0.05, 1.0)
    plain('glass', '#f4fbff', 0.0, trans=1.0, ior=1.45)
    plain('rail glass', '#eaf6f4', 0.0, trans=1.0, ior=1.04)
    plain('paper', '#d9cdb4', 0.8)
    plain('ivory', '#efe6d2', 0.4, coat=0.5)
    plain('ceiling', '#1a0f0c', 0.55, coat=0.25)
    m = plain('crystal', '#fff6e6', 0.0, trans=0.75, ior=1.6, coat=1.0)
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Emission Color'].default_value = K.srgb('#ffc98a')
    b.inputs['Emission Strength'].default_value = 0.18
    glow('cove', '#ffb468', 8)
    glow('bulb', '#ffc27a', 60)
    glow('marquee', '#ffcf7a', 24)


# ---------------------------------------------------------------------------
# Building something once and setting it down many times.
# ---------------------------------------------------------------------------

stock = {}


def bundle(name, build, fine=False):
    """Makes one mesh per light group out of whatever `build` makes (near the origin, front toward −y). `fine`: too small to matter to the room's shape."""
    before = set(bpy.data.objects)
    build()
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    new = [o for o in bpy.data.objects if o not in before]
    lights, sets, items = [], {}, []
    for o in new:
        if o.type == 'LIGHT':
            lights.append((o.data, o.matrix_world.copy(), o.lightgroup))
        else:
            sets.setdefault(o.lightgroup, []).append(o)
    for g, objs in sets.items():
        bm, ms = bmesh.new(), []
        for o in objs:
            me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
            me.transform(o.matrix_world)
            if me.uv_layers:
                me.uv_layers[0].name = 'UVMap'
            n = len(bm.faces)
            bm.from_mesh(me)
            bm.faces.ensure_lookup_table()
            idx = []
            for m in me.materials:
                if m not in ms:
                    ms.append(m)
                idx.append(ms.index(m))
            for k in range(n, len(bm.faces)):
                f = bm.faces[k]
                f.material_index = idx[f.material_index] if idx else 0
            bpy.data.meshes.remove(me)
        out = bpy.data.meshes.new(name)
        bm.to_mesh(out)
        bm.free()
        for m in ms:
            out.materials.append(m)
        items.append((out, g))
    for o in new:
        bpy.data.objects.remove(o)
    stock[name] = (items, lights, fine)


def place(name, x, y, z=0.0, rot=0.0, s=1.0):
    """`rot` in degrees: 0 fronts toward −y, 90 toward +x, 180 toward +y, −90 toward −x."""
    M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rad(rot), 4, 'Z') @ Matrix.Scale(s, 4)
    items, lights, fine = stock[name]
    for data, g in items:
        o = add(bpy.data.objects.new(name, data), None, g)
        o.matrix_world = M
        if fine:
            o['fine'] = 1
    for data, mw, g in lights:
        o = add(bpy.data.objects.new('l', data), None, g)
        o.matrix_world = M @ mw


def cyl(r, h, at, mat, seg=32):
    return lathe([(0, 0), (r, 0), (r, h), (0, h)], at, mat, seg)


def screen(w, h, at, name, file, power, tilt=0.0, face=S):
    o = quad(w, h, at, glow(name, '#ffffff', power, f'{PR}/{file}.png'), face, tilt=tilt)
    o.lightgroup = 'neon'
    return o


# ---------------------------------------------------------------------------
# Machines, tables, stools.
# ---------------------------------------------------------------------------

LIGHT = ['#ffb63a', '#3adfff', '#ff5ac0', '#7dff5a', '#ffcf6a', '#ff6a3a']


def machine(k):
    c, g = K.mats['lacquer'], K.mats['gold']
    edge = glow(f'edge{k}', LIGHT[k], 11)
    box((0.68, 0.56, 0.74), (0, 0.02, 0.37), c, 0, 0.02)
    screen(0.52, 0.34, (0, -0.265, 0.42), f'belly{k}', f'topper{k}', 0.9)
    box((0.58, 0.02, 0.40), (0, -0.258, 0.42), g, 0, 0.004)
    box((0.68, 0.40, 0.09), (0, -0.16, 0.80), c, 0, 0.02, tilt=(rad(8), 0))
    for b in range(5):
        lathe([(0, 0), (0.024, 0), (0.021, 0.014), (0, 0.016)], (-0.2 + b * 0.1, -0.26, 0.835), glow(f'button{b % 2}', ('#ff4030', '#ffd060')[b % 2], 4), 16)
    box((0.68, 0.30, 0.98), (0, 0.12, 1.30), c, 0, 0.03)
    box((0.62, 0.02, 0.90), (0, -0.036, 1.31), g, 0, 0.006, tilt=(rad(-7), 0))
    screen(0.57, 0.82, (0, -0.056, 1.31), f'slot{k}', f'slot{k}', 1.6, rad(-7))
    box((0.70, 0.24, 0.50), (0, 0.13, 2.05), c, 0, 0.03)
    screen(0.64, 0.42, (0, 0.004, 2.05), f'topper{k}', f'topper{k}', 1.5)
    for s in (-1, 1):
        tube([(s * 0.342, -0.265, 0.06), (s * 0.342, -0.265, 0.74), (s * 0.342, -0.03, 0.86), (s * 0.342, -0.03, 1.78), (s * 0.352, 0.0, 1.82), (s * 0.352, 0.0, 2.3)], 0.010, edge, smooth=False, group='neon')
    tube([(-0.352, 0.0, 2.3), (0.352, 0.0, 2.3)], 0.010, edge, smooth=False, group='neon')
    o = cyl(0.045, 0.12, (0, 0.13, 2.3), glow(f'candle{k % 3}', ('#ff3a2a', '#4ad8ff', '#ffd24a')[k % 3], 9), 18)
    o.lightgroup = 'neon'
    lamp('AREA', (0, -0.22, 1.5), 9, LIGHT[k], (0.5, 1.2), 'neon', look=(0, -2.0, 0.6))


def stool():
    lathe([(0, 0), (0.21, 0), (0.21, 0.02), (0.19, 0.035), (0.05, 0.05), (0.032, 0.09), (0.032, 0.56), (0.07, 0.6), (0.19, 0.62), (0, 0.62)], (0, 0, 0), K.mats['brass'], 28)
    lathe([(0.032, 0.24), (0.15, 0.25), (0.155, 0.262), (0.032, 0.272)], (0, 0, 0), K.mats['brass'], 28)
    lathe([(0, 0.61), (0.19, 0.61), (0.215, 0.64), (0.215, 0.68), (0.19, 0.712), (0, 0.72)], (0, 0, 0), K.mats['leather'], 30)
    v, f, n = [], [], 14  # a low curved back, padded
    for i in range(n + 1):
        a = rad(-10 + 200 * i / n)
        for rr, z in ((0.205, 0.80), (0.245, 0.80), (0.255, 1.02), (0.215, 1.02)):
            v.append((rr * math.cos(a), rr * math.sin(a), z))
    for i in range(n):
        for j in range(4):
            a, b = i * 4 + j, i * 4 + (j + 1) % 4
            f.append((a, a + 4, b + 4, b))
    f += [(0, 1, 2, 3), (n * 4 + 3, n * 4 + 2, n * 4 + 1, n * 4)]
    o = mesh('back', v, f, K.mats['leather'], True)
    b = o.modifiers.new('b', 'BEVEL')
    b.width, b.segments, b.limit_method = 0.012, 3, 'ANGLE'
    for s in (-1, 1):
        tube([(s * 0.16, 0.12, 0.64), (s * 0.20, 0.13, 0.82)], 0.011, K.mats['brass'], smooth=False)


def rounded(w, d, r, n=8):
    """The outline of a rounded rectangle."""
    out = []
    for cx, cy, a0 in ((w / 2 - r, d / 2 - r, 0), (-w / 2 + r, d / 2 - r, 90), (-w / 2 + r, -d / 2 + r, 180), (w / 2 - r, -d / 2 + r, 270)):
        out += [(cx + r * math.cos(rad(a0 + 90 * i / n)), cy + r * math.sin(rad(a0 + 90 * i / n))) for i in range(n + 1)]
    return out


def slab(out, z0, z1, mat, grow=0.0):
    """An outline pulled up into a solid; `grow` widens its top."""
    n = len(out)
    cx, cy = sum(p[0] for p in out) / n, sum(p[1] for p in out) / n
    k = 1 + grow
    v = [(x, y, z0) for x, y in out] + [(cx + (x - cx) * k, cy + (y - cy) * k, z1) for x, y in out]
    f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n, 2 * n)), tuple(reversed(range(n)))]
    return mesh('slab', v, f, mat)


def top(out, z, mat, w, d, ox=0.0, oy=0.0):
    """Printed cloth cut to an outline; the picture covers w × d metres round (ox, oy)."""
    return mesh('cloth', [(x, y, z) for x, y in out], [tuple(range(len(out)))], mat, uv=[((x - ox) / w + 0.5, (y - oy) / d + 0.5) for x, y in out])


def stack(x, y, z, n, k):
    """n chips high, colour k."""
    r, h = 0.0195, 0.0034 * n
    v, f, uv, s = [], [], [], 20
    for i in range(s + 1):
        a = 2 * math.pi * i / s
        v += [(x + r * math.cos(a), y + r * math.sin(a), z), (x + r * math.cos(a), y + r * math.sin(a), z + h)]
        uv += [(i / s, 0), (i / s, n / 8)]
    f = [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(s)]
    mesh('chips', v, f, printed(f'chipside{k}', f'chip{k}', 0.4, 0.3), True, uv)
    c = [(x + r * math.cos(2 * math.pi * i / s), y + r * math.sin(2 * math.pi * i / s), z + h) for i in range(s)]
    mesh('chip', c, [tuple(range(s))], printed(f'chiptop{k}', f'chiptop{k}', 0.4, 0.3), uv=[((p[0] - x) / r / 2 + 0.5, (p[1] - y) / r / 2 + 0.5) for p in c])


def card(x, y, z, a, k):
    w, h, c, s = 0.0315, 0.044, math.cos(a), math.sin(a)
    v = [(x + u * c - q * s, y + u * s + q * c, z) for u, q in ((-w, -h), (w, -h), (w, h), (-w, h))]
    mesh('card', v, [(0, 1, 2, 3)], printed(f'card{k}', f'card{k}', 0.35, 0.4), uv=[(0, 0), (1, 0), (1, 1), (0, 1)])


def roulette():
    w, d, h = 2.7, 1.3, 0.80
    out = rounded(w, d, 0.22)
    slab(rounded(w - 0.5, d - 0.4, 0.1), 0, h - 0.16, K.mats['rosewood'], 0.12)
    slab(out, h - 0.18, h - 0.01, K.mats['rosewood'])
    for z in (h - 0.17, h - 0.03):
        tube([(*p, z) for p in rounded(w + 0.01, d + 0.01, 0.225)], 0.008, K.mats['gold'], True, smooth=False)
    top(out, h, printed('roulette felt', 'roulette', 0.95, sheen=0.5), 2.4, 1.2, 0.16)
    tube([(*p, h + 0.022) for p in rounded(w - 0.05, d - 0.05, 0.2)], 0.045, K.mats['leather'], True, smooth=False)
    x = -0.92
    lathe([(0, 0.0), (0.40, 0.0), (0.44, 0.06), (0.44, 0.115), (0.415, 0.13), (0.39, 0.12), (0.31, 0.07), (0.30, 0.055), (0, 0.055)], (x, 0, h), K.mats['walnut'], 48)
    lathe([(0.436, 0.112), (0.446, 0.118), (0.436, 0.128)], (x, 0, h), K.mats['gold'], 48)
    r = 0.298
    c = [(x + r * math.cos(2 * math.pi * i / 48), r * math.sin(2 * math.pi * i / 48), h + 0.062) for i in range(48)]
    mesh('wheel', c, [tuple(range(48))], printed('wheel', 'wheel', 0.3, 0.7), uv=[((p[0] - x) / r / 2 + 0.5, p[1] / r / 2 + 0.5) for p in c])
    lathe([(0.12, 0), (0.10, 0.02), (0.03, 0.04), (0.02, 0.09), (0.03, 0.10), (0.012, 0.13), (0, 0.135)], (x, 0, h + 0.062), K.mats['gold'], 28)
    for a in range(4):
        q = rad(a * 90 + 20)
        tube([(x, 0, h + 0.145), (x + 0.085 * math.cos(q), 0.085 * math.sin(q), h + 0.15)], 0.007, K.mats['gold'], smooth=False)
    lathe([(0, 0), (0.009, 0.009), (0, 0.018)], (x + 0.24, 0.12, h + 0.064), K.mats['ivory'], 12)
    R = K.rnd(11)
    for _ in range(34):
        stack(R.uniform(-0.25, 1.15), R.uniform(-0.42, 0.40), h + 0.001, R.randrange(2, 14), R.randrange(6))
    for i in range(6):  # the house's own, in ranks by the wheel
        for j in range(3):
            stack(-0.40 + j * 0.043, 0.30 + i * 0.043 - 0.02, h + 0.001, 20, i)


def blackjack(cloth, name):
    h, r, n = 0.92, 1.08, 26
    arc = [(r * math.cos(rad(-180 + 180 * i / n)), 0.30 + r * math.sin(rad(-180 + 180 * i / n)) * 0.98) for i in range(n + 1)]
    out = [(-r, 0.42)] + arc + [(r, 0.42)]
    lathe([(0, 0), (0.36, 0), (0.36, 0.05), (0.16, 0.12), (0.13, 0.70), (0.30, h - 0.1), (0, h - 0.1)], (0, 0.0, 0), K.mats['rosewood'], 30)
    slab(out, h - 0.10, h - 0.01, K.mats['rosewood'])
    tube([(x * 1.004, y * 1.004, h - 0.075) for x, y in out], 0.008, K.mats['gold'], smooth=False)
    top(out, h, printed(cloth, cloth, 0.95, sheen=0.5), 2.2, -1.29, 0, -0.225)
    tube([(x, y, h + 0.022) for x, y in out[1:-1]], 0.052, K.mats['leather'], smooth=False)
    box((0.86, 0.17, 0.03), (0, 0.32, h + 0.015), K.mats['steel'], 0, 0.004)
    for i in range(12):
        stack(-0.36 + i * 0.065, 0.32, h + 0.02, 9, (0, 0, 3, 3, 1, 1, 2, 2, 4, 4, 5, 5)[i])
    box((0.10, 0.22, 0.09), (0.62, 0.26, h + 0.045), K.mats['lacquer'], rad(-14), 0.008)  # the shoe
    R = K.rnd(len(name) * 7 + ord(name[-1]))
    for k in range(6):
        a = rad(-168 + k * 31.2)
        x, y = 0.90 * math.cos(a), 0.30 + 0.90 * math.sin(a)
        if R.random() < 0.8:
            for j in range(R.randrange(2, 4)):
                card(x * 0.80 + j * 0.02, 0.30 + (y - 0.30) * 0.80 + j * 0.012, h + 0.002 + j * 0.0008, a + math.pi / 2 + R.uniform(-0.2, 0.2), R.randrange(4))
            for j in range(R.randrange(1, 5)):
                stack(x * 0.985 + R.uniform(-0.08, 0.08), 0.30 + (y - 0.30) * 0.985 + R.uniform(-0.05, 0.07), h + 0.001, R.randrange(3, 16), R.randrange(6))
    for j in range(3):
        card(-0.10 + j * 0.075, 0.13, h + 0.002, 0, (4, 1, 0)[j])


def craps():
    w, d, h = 3.3, 1.55, 0.72
    slab(rounded(w - 0.5, d - 0.4, 0.2), 0, h, K.mats['rosewood'], 0.10)
    slab(rounded(w, d, 0.45, 10), h - 0.12, h, K.mats['rosewood'])
    top(rounded(w - 0.14, d - 0.14, 0.40, 10), h + 0.002, printed('craps felt', 'craps', 0.95, sheen=0.5), 3.2, 1.45)
    o, i = rounded(w, d, 0.45, 10), rounded(w - 0.12, d - 0.12, 0.40, 10)
    n = len(o)
    v = [(*p, h - 0.02) for p in o] + [(*p, h + 0.28) for p in o] + [(*p, h + 0.28) for p in i] + [(*p, h) for p in i]
    mesh('tub', v, [(a + j * n, a + (j + 1) * n, (a + 1) % n + (j + 1) * n, (a + 1) % n + j * n)[::-1] for a in range(n) for j in range(3)], K.mats['wine'])
    tube([(*p, h + 0.285) for p in rounded(w - 0.05, d - 0.05, 0.42, 10)], 0.04, K.mats['walnut'], True, smooth=False)
    R = K.rnd(5)
    for _ in range(26):
        stack(R.uniform(-1.3, 1.3), R.uniform(-0.55, 0.5), h + 0.003, R.randrange(2, 12), R.randrange(6))


def light_bar(n=3, w=1.5):
    """A brass bar with green glass shades, hung over a table (origin: the middle of the bar)."""
    tube([(-w / 2, 0, 0), (w / 2, 0, 0)], 0.016, K.mats['gold'], smooth=False)
    for s in (-1, 1):
        lathe([(0, 0), (0.026, 0.01), (0.026, 0.04), (0, 0.05)], (s * w / 2, 0, -0.025), K.mats['gold'], 16)
        tube([(s * w * 0.3, 0, 0), (s * w * 0.3, 0, 4.0)], 0.007, K.mats['gold'], smooth=False)
    for k in range(n):
        x = (k - (n - 1) / 2) * w / n
        lathe([(0.03, 0.0), (0.05, -0.02), (0.11, -0.05), (0.19, -0.13), (0.185, -0.13), (0.10, -0.06), (0.03, -0.03)], (x, 0, 0), plain('green glass', '#0e4a30', 0.12, coat=1.0), 32)
        lathe([(0.19, -0.134), (0.195, -0.13), (0.19, -0.126)], (x, 0, 0), K.mats['gold'], 32)
        lathe([(0, -0.12), (0.03, -0.10), (0.034, -0.07), (0.015, -0.03), (0, -0.03)], (x, 0, 0), K.mats['bulb'], 16)
        lamp('SPOT', (x, 0, -0.10), 95, '#ffdcb4', 0.05, look=(x, 0, -3), cone=2.0, blend=0.6)


def crystals(rows):
    """Cut drops hanging in rings: (radius, height, how many, size)."""
    v, f = [], []
    R = K.rnd(4)
    for r, z, n, s in rows:
        for i in range(n):
            a = 2 * math.pi * (i + R.random() * 0.2) / n
            x, y, b = r * math.cos(a), r * math.sin(a), len(v)
            v += [(x, y, z + s), (x + s * 0.36, y, z), (x, y + s * 0.36, z), (x - s * 0.36, y, z), (x, y - s * 0.36, z), (x, y, z - s * 1.5)]
            f += [(b, b + 1, b + 2), (b, b + 2, b + 3), (b, b + 3, b + 4), (b, b + 4, b + 1), (b + 5, b + 2, b + 1), (b + 5, b + 3, b + 2), (b + 5, b + 4, b + 3), (b + 5, b + 1, b + 4)]
    mesh('crystals', v, f, K.mats['crystal'])


def chandelier():
    """Three rings of cut glass. The origin is the bottom of the lowest."""
    rows = []
    for r, z, n in ((1.05, 0.62, 120), (0.74, 0.36, 88), (0.42, 0.12, 52)):
        tube([(r * math.cos(a), r * math.sin(a), z + 0.2) for a in (2 * math.pi * i / 48 for i in range(48))], 0.018, K.mats['gold'], True, smooth=False)
        rows += [(r, z + 0.13, n * 3 // 2, 0.020), (r, z + 0.07, n * 3 // 2, 0.022), (r, z, n, 0.030), (r * 0.985, z - 0.08, n, 0.034), (r * 0.96, z - 0.17, n * 2 // 3, 0.040)]
        for i in range(n // 7):
            a = 2 * math.pi * i / (n // 7)
            lathe([(0, 0), (0.014, 0.01), (0.018, 0.035), (0, 0.075)], (r * 0.93 * math.cos(a), r * 0.93 * math.sin(a), z + 0.2), K.mats['bulb'], 10)
    for i in range(24):  # strands from the crown down to the big ring
        a = 2 * math.pi * i / 24
        for k in range(9):
            t = k / 9
            rows.append((0.12 + 0.93 * t ** 1.6, 1.65 - 0.85 * t ** 0.8, 36, 0.017)) if i == 0 else None
    crystals(rows)
    tube([(0, 0, 0.2), (0, 0, 4.0)], 0.016, K.mats['gold'], smooth=False)
    lathe([(0, 1.6), (0.13, 1.62), (0.16, 1.7), (0.05, 1.82), (0, 1.84)], (0, 0, 0), K.mats['gold'], 30)
    lamp('POINT', (0, 0, 0.55), 260, '#ffd8ae', 0.35)


def column(h):
    m, g = K.mats['w_marble'], K.mats['gold']
    box((0.66, 0.66, 0.34), (0, 0, 0.17), K.mats['stone'], 0, 0.02)
    lathe([(0, 0.34), (0.33, 0.34), (0.33, 0.40), (0.29, 0.46), (0.25, 0.50), (0, 0.50)], (0, 0, 0), g, 40)
    lathe([(0.245, 0.5), (0.25, 0.7), (0.225, h - 0.55)], (0, 0, 0), m, 40)
    lathe([(0.225, h - 0.55), (0.25, h - 0.53), (0.25, h - 0.49), (0.23, h - 0.46), (0.25, h - 0.36), (0.36, h - 0.12), (0.38, h - 0.06), (0.38, h), (0, h)], (0, 0, 0), g, 40)
    tube([(0.29 * math.cos(a), 0.29 * math.sin(a), h - 0.62) for a in (2 * math.pi * i / 32 for i in range(32))], 0.008, K.mats['cove'], True, smooth=False)


def coffer(w, d):
    """One field of the ceiling: a sunk black panel, gold edges, light round the rim. Its underside is z = 0."""
    g = K.mats['gold']
    b = 0.16
    for sx, sy, lx, ly in ((0, 1, w, b), (0, -1, w, b), (1, 0, b, d - 2 * b), (-1, 0, b, d - 2 * b)):
        x, y = sx * (w - b) / 2, sy * (d - b) / 2
        box((lx, ly, 0.2), (x, y, 0.1), K.mats['ceiling'], 0, 0.006)
        ix, iy = sx * (w / 2 - b - 0.012), sy * (d / 2 - b - 0.012)
        box((lx if lx > b else 0.024, ly if ly > b else 0.024, 0.024), (ix, iy, 0.012), g, 0, 0.004)
        o = box((lx - 0.3 if lx > b else 0.02, ly - 0.3 if ly > b else 0.02, 0.012), (sx * (w / 2 - b - 0.05), sy * (d / 2 - b - 0.05), 0.15), K.mats['cove'], 0, 0)
        o.lightgroup = 'warm'
    box((w - 2 * b, d - 2 * b, 0.02), (0, 0, 0.2), K.mats['w_ceil'], 0, 0)


def sconce():
    """Two amber glasses on a gold arm. Sits against a wall behind it (y = 0)."""
    g = K.mats['gold']
    lathe([(0, 0), (0.05, 0.004), (0.06, 0.02), (0, 0.03)], (0, 0, 0), g, 20).rotation_euler = (rad(90), 0, 0)
    for s in (-1, 1):
        tube([(0, -0.02, 0), (s * 0.08, -0.09, -0.06), (s * 0.14, -0.10, 0.02)], 0.009, g)
        lathe([(0.02, 0), (0.05, 0.04), (0.06, 0.12), (0.056, 0.12), (0.046, 0.04), (0.018, 0.008)], (s * 0.14, -0.10, 0.02), plain('amber glass', '#f0b060', 0.2, trans=0.8, ior=1.2), 24)
        lathe([(0, 0.02), (0.016, 0.03), (0.02, 0.055), (0, 0.085)], (s * 0.14, -0.10, 0.02), K.mats['bulb'], 12)
    lamp('POINT', (0, -0.16, 0.12), 17, '#ffb060', 0.05)


def stanchion():
    lathe([(0, 0), (0.16, 0), (0.16, 0.015), (0.05, 0.05), (0.022, 0.08), (0.022, 0.86), (0.045, 0.88), (0.05, 0.93), (0.03, 0.96), (0.04, 0.99), (0, 1.02)], (0, 0, 0), K.mats['gold'], 28)


def rope(a, b):
    p, q = Vector((*a, 0.87)), Vector((*b, 0.87))
    tube([p.lerp(q, t) - Vector((0, 0, 0.75 * t * (1 - t))) for t in (0, 0.12, 0.3, 0.5, 0.7, 0.88, 1)], 0.022, K.mats['velvet'])


def pedestal(x, y, z, h=0.95, r=0.2):
    lathe([(0, 0), (r * 1.25, 0), (r * 1.25, 0.06), (r, 0.1), (r * 0.82, h - 0.12), (r * 1.1, h - 0.05), (r * 1.2, h), (0, h)], (x, y, z), K.mats['stone'], 36)
    lathe([(r * 1.0, 0.1), (r * 1.06, 0.115), (r * 0.98, 0.13)], (x, y, z), K.mats['gold'], 36)


def tablelamp(x, y, z):
    lathe([(0, 0), (0.055, 0), (0.055, 0.01), (0.012, 0.02), (0.009, 0.15), (0, 0.15)], (x, y, z), K.mats['gold'])
    lathe([(0.08, 0.13), (0.05, 0.235), (0.0, 0.24)], (x, y, z), glow('shade', '#ff9a44', 5.5))
    lamp('POINT', (x, y, z + 0.16), 7, '#ffa45a', 0.04)


# ---------------------------------------------------------------------------
# Bottles and glasses.
# ---------------------------------------------------------------------------

def tumbler(x, y, z, fill='#b5651d', h=0.09):
    lathe([(0, 0), (0.033, 0), (0.038, h), (0.035, h), (0.031, 0.012), (0, 0.012)], (x, y, z), K.mats['glass'], 28)
    lathe([(0, 0.013), (0.0308, 0.013), (0.033, h * 0.45), (0, h * 0.45)], (x, y, z), plain('drink ' + fill, fill, 0.02, trans=0.9, ior=1.33), 28)


BOTTLES = [
    ([(0, 0), (0.037, 0), (0.038, 0.006), (0.038, 0.17), (0.03, 0.2), (0.014, 0.225), (0.0135, 0.3), (0.0155, 0.302), (0.0155, 0.315), (0, 0.315)], 0.08, 0.075),
    ([(0, 0), (0.044, 0), (0.045, 0.008), (0.045, 0.15), (0.04, 0.165), (0.016, 0.185), (0.0145, 0.25), (0.018, 0.252), (0.018, 0.27), (0, 0.27)], 0.075, 0.08),
    ([(0, 0), (0.034, 0), (0.035, 0.006), (0.035, 0.2), (0.022, 0.25), (0.013, 0.28), (0.013, 0.33), (0.016, 0.332), (0.016, 0.345), (0, 0.345)], 0.1, 0.08),
    ([(0, 0), (0.04, 0), (0.05, 0.02), (0.052, 0.09), (0.03, 0.15), (0.014, 0.18), (0.0135, 0.24), (0.019, 0.243), (0.019, 0.27), (0, 0.27)], 0.06, 0.05),
]
GLASS = ['#c8701a', '#7a3d10', '#1d4a26', '#e8b050', '#dfe9ea', '#4a1410', '#a8501a', '#235a66', '#d98a2a']


def bottle(x, y, z, r, turn=0.0):
    """One of four shapes, tinted, with a paper label turned to the room."""
    prof, lz, lh = BOTTLES[r.randrange(4)]
    key = r.choice(GLASS)
    s = r.uniform(0.92, 1.1)
    lathe([(a * s, b * s) for a, b in prof], (x, y, z), plain('bottle ' + key, key, 0.04, trans=0.82, ior=1.22, coat=1.0), 28)
    lathe([(0.0165 * s, (prof[-1][1] - 0.02) * s), (0.0175 * s, (prof[-1][1] + 0.004) * s), (0, (prof[-1][1] + 0.006) * s)], (x, y, z), r.choice([K.mats['gold'], K.mats['black'], plain('wax', '#7a1218', 0.4)]), 20)
    k, R = r.randrange(8), max(a for a, b in prof[:4]) * s + 0.0008
    v, uv, face = [], [], turn + r.uniform(-0.35, 0.35)
    for i in range(9):
        a = face - 1.15 + 2.3 * i / 8
        for j in (0, 1):
            v.append((x + R * math.cos(a), y + R * math.sin(a), z + (lz - lh / 2 + lh * j) * s))
            uv.append((i / 8, j))
    mesh('label', v, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(8)], printed(f'label{k}', f'label{k}', 0.7), True, uv)


def bar():
    """The left side: a marble counter, gold rail and stools; behind it mirrors and lit shelves of bottles under the house's name."""
    y0, y1, x0 = -2.5, 2.35, -GX
    ym, ln, front, back = (y0 + y1) / 2, y1 - y0, x0 + 1.73, x0 + 1.05
    box((0.06, ln, 1.02), (front - 0.05, ym, 0.51), K.mats['rosewood'], 0, 0.004)
    n = 6
    for k in range(n + 1):
        box((0.06, 0.08, 1.0), (front - 0.005, y0 + k * ln / n, 0.5), K.mats['gold'], 0, 0.01)
    for k in range(n):
        y = y0 + (k + 0.5) * ln / n
        box((0.03, ln / n - 0.2, 0.62), (front - 0.012, y, 0.52), K.mats['leather'], 0, 0.02)
    box((0.88, ln + 0.12, 0.055), ((front + back) / 2 + 0.03, ym, 1.075), K.mats['w_marble'], 0, 0.012)
    box((0.03, ln + 0.14, 0.06), (front + 0.075, ym, 1.075), K.mats['gold'], 0, 0.012)
    tube([(front + 0.16, y0, 0.2), (front + 0.16, y1, 0.2)], 0.022, K.mats['gold'], smooth=False)
    box((0.012, ln - 0.1, 0.012), (front + 0.02, ym, 1.03), glow('strip', '#ff9a3c', 26), 0, 0)
    for k in range(5):
        place('stool', front + 0.55, y0 + 0.55 + k * 0.94, 0, -90 + (k * 37) % 50 - 25)
    # The wall of bottles.
    face, r = E, K.rnd(8)
    box((0.46, ln, 0.92), (x0 + 0.23, ym, 0.46), K.mats['rosewood'], 0, 0.006)
    box((0.5, ln + 0.04, 0.045), (x0 + 0.25, ym, 0.945), K.mats['stone'], 0, 0.008)
    box((0.01, ln - 0.1, 1.9), (x0 + 0.03, ym, 1.92), K.mats['mirror'], 0, 0)
    posts = (y0, -0.95, 0.8, y1)
    for u in posts:
        box((0.3, 0.09, 2.0), (x0 + 0.16, u, 1.95), K.mats['gold'], 0, 0.012)
    box((0.4, ln + 0.2, 0.16), (x0 + 0.2, ym, 2.98), K.mats['gold'], 0, 0.02)
    lit = glow('shelf light', '#ffb05a', 30)
    for i, z in enumerate((1.16, 1.5, 1.84, 2.18, 2.5)):
        for k, (a, b) in enumerate(zip(posts, posts[1:])):
            signed = k == 1 and i in (1, 2, 3)
            if signed and i > 1:
                continue
            box((0.25, b - a - 0.09, 0.022), (x0 + 0.16, (a + b) / 2, z), K.mats['glass'], 0, 0.003)
            box((0.012, b - a - 0.12, 0.012), (x0 + 0.05, (a + b) / 2, z + 0.02), lit, 0, 0)
            lamp('AREA', (x0 + 0.12, (a + b) / 2, z + 0.04), 5, '#ffb060', (0.05, 1.4), look=(x0 + 0.6, (a + b) / 2, z + 0.5))
            if signed:
                continue
            for depth in (0.1, 0.2):
                u = a + 0.1
                while u < b - 0.09:
                    if r.random() < 0.92:
                        bottle(x0 + depth + r.uniform(-0.012, 0.012), u, z + 0.012, r, face)
                    u += r.uniform(0.085, 0.115)
    c = -0.075
    neon('High', 'yellowtail-400', 0.62, (x0 + 0.12, c - 0.26, 2.12), face, '#ff2a4a', 20, 0.008, board=False)
    neon('DEMAND', 'limelight-400', 0.30, (x0 + 0.12, c + 0.05, 1.80), face, '#ffb03a', 18, 0.004, board=False)
    lamp('AREA', (x0 + 0.5, c, 1.95), 30, '#ff4a4c', 0.8, 'neon', look=(0, c, 0.9))
    # On the counter.
    for d in (0, 0.14, 0.28):
        lathe([(0, 0), (0.028, 0), (0.022, 0.05), (0.02, 0.26), (0, 0.26)], (back + 0.28, 0.4 + d, 1.1), K.mats['gold'], 20)
        lathe([(0, 0.26), (0.012, 0.26), (0.017, 0.36), (0, 0.37)], (back + 0.28, 0.4 + d, 1.1), plain('tap', '#14110f', 0.25, coat=1.0), 18)
    put('brass_goblets', back + 0.35, -1.25, 1.1, 90, 0.8)
    for y in (-2.0, -0.6, 1.45):
        tumbler(front - 0.14, y, 1.102)
    for y in (-0.8, 1.7):
        bottle(front - 0.24, y, 1.102, K.rnd(int(y * 10) + 70))
    lathe([(0, 0), (0.09, 0), (0.12, 0.05), (0.13, 0.2), (0.125, 0.2), (0.11, 0.05), (0, 0.02)], (front - 0.3, -1.7, 1.102), K.mats['steel'], 32)  # champagne on ice
    bottle(front - 0.3, -1.7, 1.16, K.rnd(4))


# ---------------------------------------------------------------------------
# The rooms.
# ---------------------------------------------------------------------------

def shell():
    c, t = K.mats['w_carpet'], 0.12
    surface('w_ceil', 'floral_jacquard', 1.1, tint='#5a1a14', gain=0.5, bump=0.003, sheen=0.2)
    # The gallery and its edge.
    box((2 * PX, GY1 - GY0 + 0.3, t), (0, (GY0 + GY1) / 2 - 0.15, -t / 2), c, 0, 0)
    box((2 * PX, 0.05, 0.10), (0, GY1 + 0.01, -0.05), K.mats['gold'], 0, 0.012)
    box((2 * PX, 0.06, -PZ - 0.1), (0, GY1 - 0.03, PZ / 2 - 0.05), K.mats['rosewood'], 0, 0)
    # The gaming floor.
    box((2 * PX + 0.4, PY1 - GY1 + 0.6, t), (0, (PY1 + GY1) / 2, PZ - t / 2), c, 0, 0)
    # Walls: walnut below, damask between gold mouldings above.

    def wall(x0, y0, x1, y1, z0, z1, face):
        n = Vector((math.cos(face), math.sin(face), 0))
        a, b = Vector((x0, y0, 0)), Vector((x1, y1, 0))
        ln, m, rot = (b - a).length, (a + b) / 2, math.atan2(y1 - y0, x1 - x0)
        at = lambda o, z: tuple(m + n * o + Vector((0, 0, z)))
        box((ln, 0.1, z1 - z0), at(-0.05, (z0 + z1) / 2), K.mats['w_damask'], rot, 0)
        box((ln, 0.03, 0.95), at(0.015, z0 + 0.475), K.mats['w_panel'], rot, 0)
        for z, h, d in ((z0 + 0.06, 0.12, 0.06), (z0 + 0.97, 0.05, 0.07), (z1 - 0.10, 0.2, 0.09), (z1 - 0.24, 0.03, 0.05)):
            box((ln, d, h), at(d / 2, z), K.mats['gold' if h < 0.15 else 'walnut'], rot, 0.01)
        k = max(1, round(ln / 1.7))
        for i in range(k):  # framed fields
            u = a.lerp(b, (i + 0.5) / k)
            w, h = ln / k - 0.28, z1 - z0 - 1.55
            for dx, dz, sx, sz in ((0, h / 2, w, 0.03), (0, -h / 2, w, 0.03), (w / 2, 0, 0.03, h), (-w / 2, 0, 0.03, h)):
                p = u + (b - a).normalized() * dx + n * 0.012
                box((sx, 0.025, sz), (p.x, p.y, z0 + 1.15 + h / 2 + dz + 0.05), K.mats['gold'], rot, 0.006)
    wall(-GX, GY0, -GX, GY1, 0, GH, E)
    wall(GX, GY0, GX, GY1, 0, GH, W)
    wall(-GX, GY0, GX, GY0, 0, GH, N)
    wall(-PX, GY1, -PX, PY1, PZ, PH, E)
    wall(PX, GY1, PX, PY1, PZ, PH, W)
    # What closes the hall over and beside the gallery.
    box((2 * PX, 0.2, PH - GH + 0.3), (0, GY1 - 0.1, (PH + GH) / 2 + 0.1), K.mats['walnut'], 0, 0)
    box((2 * PX, 0.05, 0.08), (0, GY1 + 0.02, GH + 0.02), K.mats['gold'], 0, 0.01)
    for s in (-1, 1):
        box((PX - GX, 0.2, GH), (s * (PX + GX) / 2, GY1 - 0.1, GH / 2), K.mats['w_damask'], 0, 0)
    # Ceilings.
    w, d = 2 * GX / 6, (GY1 - GY0) / 4
    bundle('coffer', lambda: coffer(w, d))
    for i in range(6):
        for j in range(4):
            place('coffer', -GX + (i + 0.5) * w, GY0 + (j + 0.5) * d, GH)
    w2, d2 = 2 * PX / 8, (PY1 - GY1) / 4
    bundle('coffer2', lambda: coffer(w2, d2))
    for i in range(8):
        for j in range(4):
            place('coffer2', -PX + (i + 0.5) * w2, GY1 + (j + 0.5) * d2, PH)


def rail():
    """Gold posts, glass, and a rail to lean on."""
    y, h = GY1 - 0.10, 0.88
    n = 12
    for k in range(n + 1):
        x = -GX + 2 * GX * k / n
        lathe([(0, 0), (0.05, 0), (0.05, 0.02), (0.02, 0.04), (0.02, h - 0.06), (0.032, h - 0.03), (0, h - 0.02)], (x, y, 0), K.mats['gold'], 20)
    for k in range(n):
        x = -GX + 2 * GX * (k + 0.5) / n
        box((2 * GX / n - 0.1, 0.012, h - 0.2), (x, y, h / 2 + 0.01), K.mats['rail glass'], 0, 0)
    tube([(-GX, y, h), (GX, y, h)], 0.030, K.mats['gold'], smooth=False)
    tube([(-GX, y, 0.09), (GX, y, 0.09)], 0.010, K.mats['gold'], smooth=False)


def window():
    """The far wall: glass from floor to ceiling between slim gold bars, velvet at either end."""
    g, y = K.mats['gold'], PY1
    n = 10
    for k in range(n + 1):
        x = -PX + 2 * PX * k / n
        box((0.07, 0.16, PH - PZ), (x, y - 0.02, (PH + PZ) / 2), g, 0, 0.012)
    for z, h in ((PZ + 0.05, 0.10), (2.75, 0.05), (PH - 0.08, 0.16)):
        box((2 * PX, 0.14, h), (0, y - 0.02, z), g, 0, 0.01)
    for s in (-1, 1):
        drape(s * (PX - 0.75), y - 0.42, 1.5, PZ + 0.02, PH - 0.1, s)
    box((2 * PX, 0.05, 0.03), (0, y - 0.5, PH - 0.05), K.mats['cove'], 0, 0)


def drape(x, y, w, z0, z1, seed=1, face=-1):
    v, nx, nz = [], int(w * 60), 8
    for i in range(nx + 1):
        u = i / nx
        d = 0.07 * math.sin(i * 0.62 + seed) + 0.025 * math.sin(i * 1.71 + 1)
        for j in range(nz + 1):
            t = j / nz
            v.append((x + (u - 0.5) * w * (0.92 + 0.08 * t) + 0.012 * math.sin(i * 0.9) * (1 - t), y + d * (0.55 + 0.45 * (1 - t)), z0 + (z1 - z0) * t))
    f = [(i * (nz + 1) + j, i * (nz + 1) + j + 1, (i + 1) * (nz + 1) + j + 1, (i + 1) * (nz + 1) + j) for i in range(nx) for j in range(nz)]
    if face < 0:
        f = [q[::-1] for q in f]
    mesh('curtain', v, f, K.mats['velvet'], True)
    tube([(x - w / 2, y - 0.0, z1 + 0.02), (x + w / 2, y, z1 + 0.02)], 0.022, K.mats['gold'], smooth=False)


VIEW = (38.0, -0.3705, 0.1822)  # the picture: half its width in degrees, the slopes of its lower and upper edge (Street.tsx has the same)


def outside(image, power=1.7):
    """The city, on a far-away curved screen, laid out the way the game shows it."""
    m = glow('street', '#ffffff', power, image)
    m.node_tree.nodes['Image Texture'].extension = 'EXTEND'
    R, (half, lo, hi) = 90.0, VIEW
    v, uv, n = [], [], 48
    for i in range(n + 1):
        d = -54 + 108 * i / n
        d = half * (1 if d > 0 else -1) if abs(abs(d) - half) < 1.2 else d
        a, u = rad(d), 0.5 + d / (2 * half)
        u = 2 - u if u > 1 else -u if u < 0 else u  # folded back past its ends
        for t in (lo, hi + 0.25):
            v.append((R * math.sin(a), R * math.cos(a), 1.36 + R * t))
            uv.append((u, (t - lo) / (hi - lo)))
    o = mesh('city', v, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(n)], m, uv=uv)
    o.lightgroup = 'street'
    for x, c, e in ((-6, '#c05aff', 260), (1, '#ffa050', 300), (6.5, '#ff5a90', 260)):
        lamp('AREA', (x, PY1 + 0.6, 1.2), e, c, 4.0, 'street', look=(x * 0.5, 2, -1.5))


def pit():
    """The gaming floor, a storey of steps lower."""
    z = PZ
    for k in range(3):
        bundle(f'lights{k}', lambda k=k: light_bar(*((3, 1.7), (2, 1.0), (4, 2.4))[k]))
    # Tables under their lamps.
    for x, y, r in ((-4.5, 5.3, 8), (4.4, 5.6, -10)):
        place('roulette', x, y, z, r)
        place('lights0', x, y, z + 2.02, r)
        for a, b in ((-0.9, -1.0), (-0.1, -1.05), (0.7, -1.0), (0.2, 1.05), (1.0, 1.0)):
            c, s_ = math.cos(rad(r)), math.sin(rad(r))
            place('stool', x + a * c - b * s_, y + a * s_ + b * c, z, r + (180 if b < 0 else 0) + a * 14)
    for i, (x, y, r) in enumerate(((0.1, 6.9, 0), (-2.9, 9.0, 12), (2.9, 9.1, -12), (-6.6, 8.4, 40))):
        place('blackjack' if i % 2 == 0 else 'blackjack2', x, y, z, r)
        place('lights1', x, y - 0.15, z + 2.05, r)
        for k in range(5):
            a = rad(-160 + k * 35)
            px, py = 1.38 * math.cos(a), 0.30 + 1.38 * math.sin(a)
            c, s_ = math.cos(rad(r)), math.sin(rad(r))
            place('stool', x + px * c - py * s_, y + px * s_ + py * c, z, r + math.degrees(a) - 90)
    place('craps', 6.4, 8.3, z, 62)
    place('lights2', 6.4, 8.3, z + 2.1, 62)
    # Machines along both sides, some of them turned to us.
    for s in (-1, 1):
        for k in range(8):
            y = 4.1 + k * 0.76
            place(f'slot{(k * 5 + (s > 0)) % 6}', s * 10.75, y, z, s * -90)
            place('stool', s * 9.85, y, z, s * 90 + (k * 53) % 40 - 20)
        for k in range(4):
            x = s * (7.75 + k * 0.76)
            place(f'slot{(k * 2 + (s > 0) * 3) % 6}', x, 11.3, z, 0)
            place('stool', x, 10.35, z, 180 + (k * 41) % 50 - 25)
        board(s * 8.9, 10.9, 1.42, 3.6, S)
        for y in (4.05, 7.75, 11.75):
            place('column', s * (7.2 if y < 5 else 5.55 if y > 10 else 8.3), y, z)
    for x, y in ((-3.9, 7.2), (3.9, 7.2), (0, 10.2)):
        place('chandelier', x, y, 2.35)
    for s, t, c in ((-1, 'Roulette', '#ff3a8a'), (1, 'Blackjack', '#3ad0ff')):
        neon(t, 'yellowtail-400', 1.15, (s * PX, 6.6, 2.15), E if s < 0 else W, c, 16, 0.012, board=False)
        lamp('AREA', (s * (PX - 0.7), 6.6, 2.1), 60, c, (3.0, 0.6), 'neon', look=(0, 6.6, -1))
    # By the window: easy chairs, low tables, lamps, green things in brass.
    for x in (-3.6, -1.3, 1.3, 3.6):
        put('modern_arm_chair_01', x, 11.55, z, 180 + x * 6, 1.0)
    for x in (-2.45, 0, 2.45):
        lathe([(0, 0), (0.17, 0), (0.17, 0.02), (0.03, 0.05), (0.03, 0.52), (0.32, 0.54), (0.32, 0.56), (0, 0.56)], (x, 11.6, z), K.mats['gold'], 36)
        tablelamp(x, 11.6, z + 0.56)
    for x, y in ((-6.0, 11.3), (6.0, 11.3), (-8.9, 3.6), (8.9, 3.6)):
        put('pachira_aquatica_01', x, y, z, x * 40, 1.0)
    for x in range(-9, 10, 3):
        for y in (4.4, 7.6, 10.6):
            lamp('SPOT', (x, y, PH - 0.05), 230, '#ffdcba', 0.12, look=(x, y, PZ), cone=1.15, blend=0.7)


def board(x, y, z, w, face):
    """The running total, in lights."""
    h = w * 420 / 2048
    n = Vector((math.cos(face), math.sin(face), 0))
    p = Vector((x, y, z))
    screen(w, h, tuple(p + n * 0.062), 'jackpot', 'jackpot', 2.6, face=face)
    box((w + 0.1, 0.1, h + 0.1), tuple(p), K.mats['gold'], face + math.pi / 2, 0.02)
    t = Vector((-n.y, n.x, 0))
    for s in (-1, 1):
        q = p + t * s * w * 0.4
        tube([tuple(q), (q.x, q.y, PH if y > GY1 else GH)], 0.012, K.mats['gold'], smooth=False)
    lamp('AREA', tuple(p + n * 0.3), 24, '#ff6a3a', (w, 0.5), 'neon', look=tuple(p + n * 4 - Vector((0, 0, 3))))


def machines():
    """The right side of the gallery: five machines under the jackpot, then the cashier."""
    x = GX - 0.42
    for k in range(6):
        y = -1.55 + k * 0.76
        place(f'slot{(k * 5 + 1) % 6}', x, y, 0, -90)
        if k != 2:
            place('stool', x - 0.95, y, 0, 90 + (k * 47) % 40 - 20)
    board(GX - 0.16, 0.35, 2.80, 3.4, W)
    # The cage.
    y0, y1, g = -4.75, -2.35, K.mats['gold']
    m, ln = (y0 + y1) / 2, y1 - y0
    f = GX - 0.95
    box((0.5, ln, 1.0), (f + 0.2, m, 0.5), K.mats['rosewood'], 0, 0.008)
    box((0.66, ln + 0.08, 0.05), (f + 0.14, m, 1.025), K.mats['w_marble'], 0, 0.012)
    for k in range(4):
        box((0.02, ln / 4 - 0.12, 0.7), (f - 0.055, y0 + (k + 0.5) * ln / 4, 0.52), K.mats['leather'], 0, 0.01)
    for k in range(27):
        y = y0 + ln * k / 26
        gap = any(abs(y - (y0 + ln * q)) < 0.22 for q in (0.25, 0.75))
        tube([(f + 0.1, y, 1.42 if gap else 1.05), (f + 0.1, y, 2.3)], 0.009, g, smooth=False)
    for z in (1.62, 2.3):
        box((0.04, ln, 0.04), (f + 0.1, m, z), g, 0, 0.008)
    for y in (y0, y1):
        box((0.12, 0.12, 2.5), (f + 0.1, y, 1.25), g, 0, 0.015)
    box((0.2, ln + 0.2, 0.42), (f + 0.1, m, 2.55), K.mats['lacquer'], 0, 0.02)
    neon('CASHIER', 'limelight-400', 0.34, (f - 0.01, m, 2.54), W, '#ffc04a', 13, 0.005, 'warm', board=False)
    lamp('AREA', (GX - 0.35, m, 2.35), 70, '#ffc890', (0.5, 1.8), look=(GX - 0.5, m, 0))
    put('CashRegister_01', f + 0.2, y0 + ln * 0.62, 1.05, -90, 0.72)
    R = K.rnd(9)
    for _ in range(40):
        stack(f + R.uniform(0.18, 0.36), y0 + R.uniform(0.15, 0.95), 1.051, R.randrange(8, 24), R.randrange(6))


def money_wheel(x, y, z, r=0.86, face=N):
    """A wheel of fortune as tall as a man, with a bulb on every spoke."""
    g = K.mats['gold']
    n = Vector((math.cos(face), math.sin(face), 0))
    t = Vector((-n.y, n.x, 0))
    p = Vector((x, y, z))
    c = [tuple(p + n * 0.06 + t * (r * math.cos(a)) + Vector((0, 0, r * math.sin(a)))) for a in (2 * math.pi * i / 72 for i in range(72))]
    mesh('disc', c, [tuple(range(72))], printed('money', 'moneywheel', 0.35, 0.6), uv=[(0.5 - 0.5 * math.cos(2 * math.pi * i / 72), 0.5 + 0.5 * math.sin(2 * math.pi * i / 72)) for i in range(72)])
    for rr, s in ((r + 0.03, 0.045), (r * 0.62, 0.012)):
        tube([tuple(p + n * 0.05 + t * (rr * math.cos(a)) + Vector((0, 0, rr * math.sin(a)))) for a in (2 * math.pi * i / 64 for i in range(64))], s, g, True, smooth=False)
    for i in range(54):
        a = 2 * math.pi * i / 54
        q = p + n * 0.10 + t * ((r + 0.03) * math.cos(a)) + Vector((0, 0, (r + 0.03) * math.sin(a)))
        lathe([(0, 0), (0.014, 0.008), (0.014, 0.02), (0, 0.028)], tuple(q), K.mats['marquee'], 10)
    box((0.14, 0.10, z), (x, y - n.y * 0.05, z / 2), g, 0, 0.02)
    box((1.1, 0.5, 0.12), (x, y, 0.06), K.mats['rosewood'], 0, 0.02)
    lamp('SPOT', tuple(p + n * 1.6 + Vector((0, 0, 1.5))), 160, '#ffd9a8', 0.1, look=tuple(p), cone=0.9, blend=0.6)


def entrance():
    """Behind the first chair: the way in, under the name in bulbs, between the wheel and the cage."""
    y, g = GY0, K.mats['gold']
    drape(0.55, y + 0.16, 2.5, 0.02, 2.5, 3, 1)
    box((3.5, 0.24, 0.74), (0.55, y + 0.22, 2.78), K.mats['lacquer'], 0, 0.03)
    neon('HIGH DEMAND', 'limelight-400', 0.50, (0.55, y + 0.31, 2.77), N, '#ffb83a', 15, 0.006, 'neon', board=False)
    for i in range(34):  # bulbs chase round the frame
        u = i / 34 * 8.0
        px, pz = (u, 0) if u < 3.3 else (3.3, u - 3.3) if u < 4.0 else (3.3 - (u - 4.0), 0.7) if u < 7.3 else (0, 0.7 - (u - 7.3))
        o = lathe([(0, 0), (0.02, 0.006), (0.024, 0.022), (0, 0.045)], (0.55 - 1.65 + px, y + 0.345, 2.43 + pz), K.mats['marquee'], 12)
        o.rotation_euler = (rad(-90), 0, 0)
        o.lightgroup = 'neon'
    lamp('AREA', (0.55, y + 0.9, 2.7), 46, '#ffb050', (3.0, 0.5), 'neon', look=(0.4, 0, 0.6))
    money_wheel(-2.7, y + 0.55, 1.42)
    for x in (-0.55, 1.65):
        for yy in (y + 1.0, y + 2.4):
            place('stanchion', x, yy)
        rope((x, y + 1.0), (x, y + 2.4))
    pedestal(-1.35, y + 0.45, 0)
    put('horse_statue_01', -1.35, y + 0.45, 0.95, 160, 1.3)
    pedestal(2.45, y + 0.45, 0)
    put('marble_bust_01', 2.45, y + 0.45, 0.95, 180, 1.05)
    for k, x in enumerate((-4.3, -5.4, 3.5)):
        poster(x, y, 1.78, N, k, 0.62)
    put('sofa_03', -4.85, y + 0.62, 0, 180, 0.85)
    for x in (-3.72, -1.95, 2.95):
        place('sconce', x, y + 0.02, 2.0, 180)
    put('antique_ceramic_vase_01', GX - 0.45, y + 0.42, 0, 30, 1.5)


def poster(x, y, z, face, k, w=0.5):
    n = Vector((math.cos(face), math.sin(face), 0))
    h = w * 850 / 600
    quad(w, h, Vector((x, y, z)) + n * 0.044, printed(f'poster{k}', f'poster{k}', 0.4, 0.6), face)
    box((w + 0.08, 0.04, h + 0.08), Vector((x, y, z)) + n * 0.022, K.mats['gold'], face + math.pi / 2, 0.012)
    lamp('SPOT', tuple(Vector((x, y, z + h / 2 + 0.25)) + n * 0.4), 24, '#ffd0a0', 0.04, look=(x, y, z - 0.1), cone=1.3, blend=0.6)


def gallery():
    for s in (-1, 1):
        for y in (GY1 - 0.35, -3.05):
            if s < 0 or y > 0:
                place('column3', s * (GX - 0.36), y)
    for x, y in ((-3.2, -2.6), (3.2, -2.6), (-3.2, 1.2), (3.2, 1.2), (0, -3.9), (-4.9, -3.9)):
        lamp('SPOT', (x, y, GH - 0.03), 150, '#ffdcba', 0.10, look=(x, y, 0), cone=1.35, blend=0.7)
        lathe([(0.05, 0), (0.07, 0), (0.07, 0.02), (0.05, 0.02)], (x, y, GH - 0.03), K.mats['gold'], 24)
    put('potted_plant_04', -GX + 0.5, -3.75, 0, 40, 1.1)
    place('chandelier', -4.7, -4.1, 2.25, 0, 0.5)


def guests():
    """Everybody else who is in tonight (people.mjs poses them)."""
    import json
    import numpy as np
    d = os.path.join(K.CACHE, 'people')
    if not os.path.exists(f'{d}/crowd.json'):
        return
    u = 1 / 52.3
    for who in json.load(open(f'{d}/crowd.json')):
        M = Matrix.Translation((who['x'], who['y'], PZ + who['up'])) @ Matrix.Rotation(rad(who['rot']), 4, 'Z')
        for q in who['parts']:
            if q['mat'] in ('teeth', 'brow'):
                continue
            g = lambda k, t: np.fromfile(f"{d}/{q[k]}", t)
            v, f, vc, uv = g('pos', np.float32).reshape(-1, 3), g('idx', np.uint32), g('vc', np.float32).reshape(-1, 3), g('uv', np.float32).reshape(-1, 2)
            if not len(f):
                continue
            me = bpy.data.meshes.new('guest')
            me.vertices.add(len(v))
            me.vertices.foreach_set('co', np.stack([-v[:, 0] * u, v[:, 2] * u, v[:, 1] * u], 1).astype(np.float32).ravel())
            n = len(f) // 3
            me.loops.add(n * 3)
            me.loops.foreach_set('vertex_index', f.astype(np.int32))
            me.polygons.add(n)
            me.polygons.foreach_set('loop_start', np.arange(n, dtype=np.int32) * 3)
            me.polygons.foreach_set('use_smooth', np.ones(n, bool))
            me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.stack([uv[f, 0], 1 - uv[f, 1]], 1).astype(np.float32).ravel())
            c = me.color_attributes.new('shade', 'FLOAT_COLOR', 'POINT')
            if q['mat'] in ('hair', 'hair2'):  # hair keeps its shade in the first channel, other things in the others
                vc = np.repeat(vc[:, :1], 3, 1)
            c.data.foreach_set('color', np.concatenate([vc, np.ones((len(vc), 1), np.float32)], 1).astype(np.float32).ravel())
            me.update(calc_edges=True)
            o = add(bpy.data.objects.new('guest', me), cloth(who['who'], q))
            o.matrix_world = M


def cloth(who, q):
    """What a guest's part is made of: its colour, shaded by its vertices."""
    kind = q['mat']
    key = f"guest {kind} {who if kind in ('skin', 'eye') else ''} {[round(x, 3) for x in q['color']]} {q['metal']:.1f} {q['rough']:.1f} {q['clear']}"
    if key in K.mats:
        return K.mats[key]
    if q['clear']:
        return K.mats['glass']
    m = plain(key, '#ffffff', {'skin': 0.5, 'hair': 0.38, 'hair2': 0.38, 'eye': 0.1, 'thing': q['rough']}.get(kind, 0.72), 1.0 if kind in ('metal', 'trim') else q['metal'] if kind == 'thing' else 0.0, sheen=0.0 if kind in ('skin', 'eye', 'thing') else 0.3)
    N_, L = m.node_tree.nodes, m.node_tree.links
    a = N_.new('ShaderNodeVertexColor')
    a.layer_name = 'shade'
    x = N_.new('ShaderNodeMix')
    x.data_type, x.blend_type = 'RGBA', 'MULTIPLY'
    x.inputs['Factor'].default_value = 1.0
    L.new(a.outputs['Color'], x.inputs[6])
    if kind in ('skin', 'eye'):
        t = N_.new('ShaderNodeTexImage')
        t.image = K._img(os.path.join(K.HERE, f"../../game/src/assets/characters/{who}_{'color' if kind == 'skin' else 'eye'}.webp"))
        y = N_.new('ShaderNodeMix')
        y.data_type, y.blend_type = 'RGBA', 'MULTIPLY'
        y.inputs['Factor'].default_value = 1.0
        y.inputs[7].default_value = (*q['color'], 1) if kind == 'skin' else (1, 1, 1, 1)
        L.new(t.outputs['Color'], y.inputs[6])
        L.new(y.outputs[2], x.inputs[7])
    else:
        x.inputs[7].default_value = (*q['color'], 1)
    L.new(x.outputs[2], N_['Principled BSDF'].inputs['Base Color'])
    return m


def stand_ins():
    """The card table and four chairs, unseen: they only throw their shadows and block light. The game draws the real ones."""
    out = [box((1.36, 1.36, 0.09), (0, 0, 0.7), K.mats['rosewood'], 0, 0.2), box((0.5, 0.5, 0.66), (0, 0, 0.33), K.mats['black'], 0, 0.02)]
    for k in range(4):
        a = k * math.pi / 2
        d = Vector((math.cos(a), math.sin(a), 0))
        out.append(box((0.6, 0.58, 0.14), d * 0.98 + Vector((0, 0, 0.42)), K.mats['black'], a, 0.03))
        out.append(box((0.12, 0.62, 0.85), d * 1.27 + Vector((0, 0, 0.8)), K.mats['black'], a, 0.04))
    for o in out:
        o.visible_camera = False
        o.visible_glossy = False
    lamp('SPOT', (0, 0, 1.86), 330, '#ffd9b0', 0.09, look=(0, 0, 0), cone=rad(118), blend=0.55)


def build(street=None):
    materials()
    for k in range(6):
        bundle(f'slot{k}', lambda k=k: machine(k))
    bundle('stool', stool)
    bundle('roulette', roulette)
    bundle('blackjack', lambda: blackjack('blackjack', 'a1'))
    bundle('blackjack2', lambda: blackjack('blackjack2', 'b22'))
    bundle('craps', craps)
    bundle('chandelier', chandelier, fine=True)
    bundle('column', lambda: column(PH - PZ))
    bundle('column3', lambda: column(GH))
    bundle('sconce', sconce)
    bundle('stanchion', stanchion)
    shell()
    rail()
    window()
    pit()
    bar()
    machines()
    entrance()
    gallery()
    guests()
    stand_ins()
    if street:
        outside(street)
    # A breath of light from nowhere in particular: smoke in the hall would do this.
    lamp('AREA', (0, -1.2, GH - 0.1), 70, '#e0a068', 6.0, look=(0, -1.2, 0))
    lamp('AREA', (0, 7.6, PH - 0.3), 260, '#e0a068', 9.0, look=(0, 7.6, PZ))
