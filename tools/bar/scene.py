"""The High Demand: a late bar in a wet neon city. Builds the whole room round the card table.

The table's middle is the origin, the floor is z = 0. The first chair is at −y and looks along +y, at the window.
"""
import math, os
import bpy
from mathutils import Vector
import kit as K
from kit import box, glow, lamp, lathe, mesh, neon, plain, put, quad, surface, tube  # noqa: F401  (see kit.py)

X0, X1, Y0, Y1, H = -4.35, 4.0, -3.8, 4.4, 3.05
PR = os.path.join(K.CACHE, 'prints')
rad = math.radians
N, S, E, W = rad(90), rad(-90), 0.0, rad(180)  # the way something faces


def materials():
    surface('w_floor', 'dark_wooden_planks', 2.2, tint='#c9a98a', gain=0.85, rmul=0.62, bump=0.006, coat=0.35, coat_rough=0.22, grime=0.55)
    surface('w_panel', 'dark_paneled_wood', 1.5, tint='#d8b090', gain=0.8, rmul=0.8, bump=0.012, coat=0.25, coat_rough=0.3, grime=0.45)
    surface('w_brick', 'dark_brick_wall', 1.9, tint='#e0b8a0', gain=0.9, bump=0.014, grime=0.4)
    surface('w_plaster', 'concrete_wall_004', 2.6, tint='#a98d72', gain=0.55, bump=0.004, grime=0.7)
    surface('w_beam', 'old_planks_02', 1.6, tint='#8a6448', gain=0.6, bump=0.008)
    surface('walnut', 'black_walnut_veneer_01', 1.1, tint='#e6bd96', gain=0.85, rmul=0.55, bump=0.0015, coat=0.6, coat_rough=0.1, grime=0.3)
    surface('cherry', 'lacquered_cherry_wood', 1.0, tint='#d99a72', gain=0.7, rmul=0.5, bump=0.001, coat=0.8, coat_rough=0.07, grime=0.25)
    surface('stone', 'marble_01', 1.2, tint='#6b635c', gain=0.32, rmul=0.35, bump=0.0, coat=0.5, coat_rough=0.05)
    surface('leather', 'leather_red_02', 0.55, color='#5c1712', rmul=0.8, bump=0.003, coat=0.15, coat_rough=0.3, grime=0.35)
    surface('rug', 'floral_jacquard', 0.9, tint='#b0453a', gain=0.75, bump=0.004, sheen=0.5, grime=0.35)
    surface('velvet', 'velour_velvet', 0.8, tint='#c02430', gain=0.7, bump=0.002, sheen=1.0)
    surface('iron', 'rusty_metal_02', 0.9, tint='#8b8580', gain=0.55, bump=0.003, metal=0.7)
    plain('brass', '#b98a42', 0.26, 1.0)
    plain('steel', '#8f9296', 0.28, 1.0)
    plain('black', '#0e0c0b', 0.45)
    plain('mirror', '#8a8178', 0.06, 1.0)
    plain('glass', '#f4fbff', 0.0, trans=1.0, ior=1.45)
    plain('pane', '#ffffff', 0.0, trans=1.0, ior=1.02)
    plain('paper', '#d9cdb4', 0.8)


def shell():
    t = 0.12
    box((X1 - X0 + 1, Y1 - Y0 + 1, t), ((X0 + X1) / 2, (Y0 + Y1) / 2, -t / 2), K.mats['w_floor'], bevel=0)
    box((X1 - X0 + 1, Y1 - Y0 + 1, t), ((X0 + X1) / 2, (Y0 + Y1) / 2, H + t / 2), K.mats['w_plaster'], bevel=0)
    # Side and rear walls: panelling to 1.05 m, brick or plaster over it.
    for (a, b, c, rot, up) in ((X0, 0.3, Y1 - Y0, rad(90), 'w_plaster'), (X1, 0.3, Y1 - Y0, rad(90), 'w_brick'), (Y0, (X0 + X1) / 2, X1 - X0, 0, 'w_brick')):
        at = (a, b) if rot else (b, a)
        off = 0.06 * (-1 if a < 0 else 1)
        p = (at[0] + off, at[1]) if rot else (at[0], at[1] + off)
        box((c, t, H), (*p, H / 2), K.mats[up], rot, 0)
        s = -1 if a > 0 else 1
        q = (a + 0.02 * s, b) if rot else (b, a + 0.02 * s)
        box((c, 0.04, 1.02), (*q, 0.51), K.mats['w_panel'], rot, 0)
        q = (a + 0.035 * s, b) if rot else (b, a + 0.035 * s)
        box((c, 0.07, 0.05), (*q, 1.045), K.mats['walnut'], rot, 0.008)
        box((c, 0.06, 0.14), (*q, 0.07), K.mats['walnut'], rot, 0.008)
    # Beams, pipes and a cable tray across the ceiling.
    for y in (-3.0, -1.55, 0.15, 1.6, 3.05):
        box((X1 - X0, 0.16, 0.2), ((X0 + X1) / 2, y, H - 0.1), K.mats['w_beam'], 0, 0.01)
    for x, r, m in ((1.55, 0.055, 'iron'), (1.72, 0.03, 'brass'), (-1.35, 0.07, 'iron')):
        tube([(x, Y0, H - 0.3), (x, Y1, H - 0.3)], r, K.mats[m], smooth=False)


def window():
    """The street side: a wide window over a leather bench, bottles on its left, slot machines on its right."""
    y, t = Y1, 0.24
    wx0, wx1, z0, z1 = -1.95, 2.25, 0.96, 2.46
    w = K.mats['w_brick']
    box((X1 - wx1 + 0.4, t, H), ((X1 + 0.4 + wx1) / 2, y + t / 2, H / 2), w, 0, 0)
    box((wx0 - X0 + 0.4, t, H), ((X0 - 0.4 + wx0) / 2, y + t / 2, H / 2), w, 0, 0)
    box((wx1 - wx0, t, z0), ((wx0 + wx1) / 2, y + t / 2, z0 / 2), w, 0, 0)
    box((wx1 - wx0, t, H - z1), ((wx0 + wx1) / 2, y + t / 2, (H + z1) / 2), w, 0, 0)
    f = K.mats['walnut']
    for z, h in ((z0 - 0.03, 0.09), (z1, 0.1), (2.06, 0.05)):
        box((wx1 - wx0 + 0.12, 0.13, h), ((wx0 + wx1) / 2, y + 0.03, z), f, 0, 0.008)
    n = 4
    for k in range(n + 1):
        x = wx0 + (wx1 - wx0) * k / n
        box((0.075 if k in (0, n) else 0.05, 0.12, z1 - z0), (x, y + 0.03, (z0 + z1) / 2), f, 0, 0.008)
    box((wx1 - wx0 + 0.2, 0.26, 0.045), ((wx0 + wx1) / 2, y - 0.05, z0 - 0.035), f, 0, 0.012)
    return (wx0, wx1, z0, z1)


def door():
    """The way in, on the slot machine side: heavy, half glass, brass hardware, street light behind it."""
    f, c = K.mats['walnut'], K.mats['cherry']
    y0, y1, dz, x = 0.55, 1.5, 2.12, X1
    m = (y0 + y1) / 2
    for y in (y0, y1):
        box((0.12, 0.1, dz), (x - 0.03, y, dz / 2), f, 0, 0.01)
    box((0.12, 1.05, 0.1), (x - 0.03, m, dz), f, 0, 0.01)
    box((0.05, 0.85, 0.95), (x - 0.02, m, 0.49), c, 0, 0.006)
    box((0.07, 0.6, 0.6), (x - 0.02, m, 0.5), c, 0, 0.02)
    for y in (m - 0.38, m + 0.38):
        box((0.05, 0.1, dz), (x - 0.02, y, dz / 2), c, 0, 0.006)
    box((0.05, 0.85, 0.14), (x - 0.02, m, 2.0), c, 0, 0.006)
    o = quad(0.68, 0.98, (x - 0.012, m, 1.45), glow('door light', '#ffffff', 1.5, f'{PR}/city.png'), W, uv=((0.05, 0.3), (0.22, 0.3), (0.22, 0.88), (0.05, 0.88)))
    o.lightgroup = 'street'
    lamp('AREA', (x - 0.1, m, 1.45), 16, '#ff70c0', 0.7, 'street', look=(0.8, m, 0.4))
    tube([(x - 0.05, m + 0.34, 0.95), (x - 0.11, m + 0.34, 0.98), (x - 0.11, m + 0.34, 1.25), (x - 0.05, m + 0.34, 1.28)], 0.011, K.mats['brass'])
    box((0.012, 0.7, 0.16), (x - 0.05, m, 0.13), K.mats['brass'], 0, 0.002)


def outside(image, openings):
    """The street picture, on a big screen far enough behind the glass to slide past the frame as you move."""
    m = glow('street', '#ffffff', 2.1, image)
    d, w = 7.0, 12.4
    o = quad(w, w * 640 / 1536, (0.35, Y1 + d, 1.78), m, S)
    o.lightgroup = 'street'
    for x, z, c, e, s in ((-1.0, 3.0, '#ff4fa0', 200, 1.6), (1.8, 2.6, '#38c8ff', 220, 1.6), (0.4, 1.2, '#ffb060', 90, 1.2)):
        lamp('AREA', (x, Y1 + 1.6, z), e, c, s, 'street', look=(x * 0.4, 0, 0.7))


def bench():
    """Buttoned leather along the window, two small tables with lamps, chairs."""
    x0, x1, y = -1.95, 2.25, Y1
    L = K.mats['leather']
    box((x1 - x0, 0.56, 0.3), ((x0 + x1) / 2, y - 0.3, 0.17), K.mats['w_panel'], 0, 0.01)
    n = 8
    for k in range(n):
        x = x0 + (k + 0.5) * (x1 - x0) / n
        o = box(((x1 - x0) / n - 0.008, 0.58, 0.16), (x, y - 0.31, 0.4), L, 0, 0.05)
        o.modifiers['b'].segments = 5
        o = box(((x1 - x0) / n - 0.008, 0.14, 0.46), (x, y - 0.09, 0.69), L, 0, 0.055, tilt=(rad(-7), 0))
        o.modifiers['b'].segments = 5
    tube([(x0, y - 0.1, 0.93), (x1, y - 0.1, 0.93)], 0.016, K.mats['brass'], smooth=False)
    for x, r in ((-0.95, 20), (1.2, -35)):
        put('round_wooden_table_02', x, y - 0.98, 0, r, 0.92)
        tablelamp(x + 0.05, y - 0.95, 0.69)
        glassware(x, y - 0.98, 0.69, int(x * 10) + 40)
    put('GreenChair_01', -1.45, 2.72, 0, 150)
    put('GreenChair_01', 1.72, 2.62, 0, 205)
    put('ArmChair_01', 2.65, 2.05, 0, 225)


def tablelamp(x, y, z):
    lathe([(0, 0), (0.055, 0), (0.055, 0.01), (0.012, 0.02), (0.009, 0.15), (0, 0.15)], (x, y, z), K.mats['brass'])
    m = K.glow('shade', '#ff8a34', 5.5)
    lathe([(0.075, 0.13), (0.045, 0.235), (0.0, 0.24)], (x, y, z), m)
    lamp('POINT', (x, y, z + 0.16), 6, '#ff9a4a', 0.04)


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
    lathe([(0.0165 * s, (prof[-1][1] - 0.02) * s), (0.0175 * s, (prof[-1][1] + 0.004) * s), (0, (prof[-1][1] + 0.006) * s)], (x, y, z), r.choice([K.mats['brass'], K.mats['black'], plain('wax', '#7a1218', 0.4)]), 20)
    k, R = r.randrange(8), max(a for a, b in prof[:4]) * s + 0.0008
    v, f, uv, face = [], [], [], turn + r.uniform(-0.35, 0.35)
    for i in range(9):
        a = face - 1.15 + 2.3 * i / 8
        for j in (0, 1):
            v.append((x + R * math.cos(a), y + R * math.sin(a), z + (lz - lh / 2 + lh * j) * s))
            uv.append((i / 8, j))
    f = [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(8)]
    m = K.mats.get(f'label{k}')
    if m is None:
        m = plain(f'label{k}', '#ffffff', 0.7)
        t = m.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = K._img(f'{PR}/label{k}.png')
        m.node_tree.links.new(t.outputs['Color'], m.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    mesh('label', v, f, m, True, uv)


def glassware(x, y, z, seed):
    r = K.rnd(seed)
    for k in range(3):
        a = r.uniform(0, 6.28)
        tumbler(x + 0.2 * math.cos(a), y + 0.2 * math.sin(a), z, r.choice(['#b5651d', '#7a2a10', '#d9a441']))
    a = r.uniform(0, 6.28)
    bottle(x + 0.26 * math.cos(a), y + 0.26 * math.sin(a), z, r)
    lathe([(0, 0), (0.06, 0), (0.066, 0.028), (0.058, 0.028), (0.052, 0.01), (0, 0.01)], (x - 0.12, y - 0.2, z), K.mats['glass'])  # ashtray
    tube([(x - 0.17, y - 0.23, z + 0.032), (x - 0.1, y - 0.19, z + 0.024)], 0.004, K.mats['paper'], smooth=False)


def backbar(wall, a0, a1, posts, sign=None):
    """Cabinets, a mirror and four lit shelves of bottles along a wall, between upright posts."""
    west = wall == 'W'
    face = E if west else S

    def at(u, d, z):
        return (X0 + d, u, z) if west else (u, Y1 - d, z)

    def slab(depth, length, h, u, d, z, mat, bevel=0.0):
        box((depth, length, h) if west else (length, depth, h), at(u, d, z), mat, 0, bevel)
    am, ln = (a0 + a1) / 2, a1 - a0
    slab(0.46, ln, 0.92, am, 0.23, 0.46, K.mats['cherry'], 0.006)
    slab(0.5, ln + 0.04, 0.045, am, 0.25, 0.945, K.mats['stone'], 0.008)
    slab(0.01, ln - 0.1, 1.32, am, 0.03, 1.65, K.mats['mirror'])
    for u in posts:
        slab(0.3, 0.07, 1.42, u, 0.16, 1.68, K.mats['walnut'], 0.012)
    slab(0.36, ln + 0.16, 0.12, am, 0.19, 2.42, K.mats['walnut'], 0.02)
    r = K.rnd(8 if west else 21)
    lit = glow('shelf light', '#ffa246', 30)
    n = max(2, round(ln / 0.9))
    for i, z in enumerate((1.16, 1.5, 1.84, 2.16)):
        for k, (a, b) in enumerate(zip(posts, posts[1:])):
            signed = k == sign and i in (1, 2)
            if signed and i == 2:
                continue
            slab(0.25, b - a - 0.07, 0.022, (a + b) / 2, 0.16, z, K.mats['glass' if i else 'walnut'], 0.003)
            slab(0.012, b - a - 0.1, 0.012, (a + b) / 2, 0.05, z + 0.02, lit)
            if signed:
                continue
            for depth in (0.1, 0.2):
                u = a + 0.09
                while u < b - 0.08:
                    if r.random() < 0.9:
                        bottle(*at(u, depth + r.uniform(-0.012, 0.012), z + 0.012), r, face)
                    u += r.uniform(0.085, 0.12)
        for k in range(n):
            u = a0 + ln * (k + 0.5) / n
            lamp('AREA', at(u, 0.12, z + 0.04), 2.2, '#ffa04a', (0.05, 0.9) if west else (0.9, 0.05), look=at(u, 0.6, z + 0.5))
    if sign is not None:
        c = (posts[sign] + posts[sign + 1]) / 2
        neon('High', 'yellowtail-400', 0.5, at(c - 0.24, 0.12, 1.86), face, '#ff2a4a', 20, 0.007, board=False)
        neon('DEMAND', 'tilt-neon-400', 0.25, at(c + 0.1, 0.12, 1.6), face, '#ff8a3a', 17, 0.004, board=False)
        lamp('AREA', at(c, 0.5, 1.7), 26, '#ff3a4c', 0.7, 'neon', look=(0, c, 0.9))


def bar():
    """Counter, brass rail, taps and stools; behind it lit shelves of bottles, a mirror and the house sign."""
    y0, y1 = -2.3, 2.95
    ym, ln = (y0 + y1) / 2, y1 - y0
    front, back = -2.62, -3.3
    box((0.06, ln, 1.02), (front - 0.05, ym, 0.51), K.mats['cherry'], 0, 0.004)
    n = 7
    for k in range(n):
        y = y0 + (k + 0.5) * ln / n
        box((0.03, ln / n - 0.14, 0.66), (front - 0.012, y, 0.52), K.mats['cherry'], 0, 0.02)
        box((0.05, 0.07, 0.98), (front - 0.005, y0 + k * ln / n, 0.5), K.mats['walnut'], 0, 0.01)
    box((0.86, ln + 0.12, 0.055), ((front + back) / 2 + 0.03, ym, 1.075), K.mats['stone'], 0, 0.012)
    box((0.05, ln + 0.14, 0.075), (front + 0.075, ym, 1.075), K.mats['walnut'], 0, 0.03)
    tube([(front + 0.16, y0, 0.2), (front + 0.16, y1, 0.2)], 0.022, K.mats['brass'], smooth=False)
    for y in (y0 + 0.2, -0.6, 1.1, y1 - 0.2):
        tube([(front + 0.02, y, 0.2), (front + 0.16, y, 0.2)], 0.014, K.mats['brass'], smooth=False)
    # Warm strip under the lip.
    box((0.012, ln - 0.1, 0.012), (front + 0.02, ym, 1.03), glow('strip', '#ff9a3c', 26), 0, 0)
    for k in range(6):
        y = -1.75 + k * 0.86
        put('bar_chair_round_01', front + 0.52, y, 0, 35 * k)
    backbar('W', y0, y1, (y0, -0.62, 1.12, y1), sign=1)
    backbar('N', X0 + 0.5, -2.08, (X0 + 0.5, -2.95, -2.08))
    # On the counter.
    for y in (-0.35, 0.55):
        for d in (0, 0.14, 0.28):
            lathe([(0, 0), (0.028, 0), (0.022, 0.05), (0.02, 0.26), (0, 0.26)], (-3.02, y + d, 1.1), K.mats['brass'], 20)
            tube([(-3.02, y + d, 1.34), (-2.93, y + d, 1.37), (-2.9, y + d, 1.31)], 0.011, K.mats['steel'])
            lathe([(0, 0.26), (0.012, 0.26), (0.017, 0.36), (0, 0.37)], (-3.02, y + d, 1.1), plain('tap', ['#7a1218', '#14110f', '#1f4a34'][int(d * 7) % 3], 0.25, coat=1.0), 18)
    put('CashRegister_01', -3.02, 2.2, 1.1, 90, 0.72)
    put('jug_01', -2.86, -1.75, 1.1, 40, 0.9)
    put('brass_goblets', -2.95, -1.25, 1.1, 90, 0.8)
    for y in (-0.95, 0.1, 1.45):
        tumbler(-2.76, y, 1.102)
    for y in (-0.8, 1.7):
        bottle(-2.86, y, 1.102, K.rnd(int(y * 10) + 70))
    put('wine_bottles_01', X0 + 0.24, 2.4, 0.97, 90, 1.0)
    put('wine_bottles_01', -3.4, Y1 - 0.26, 0.97, 0, 0.95)
    put('television_02', X0 + 0.34, 3.35, 1.98, 118, 1.25)
    box((0.42, 0.5, 0.035), (X0 + 0.28, 3.3, 1.96), K.mats['walnut'], 0, 0.006)
    o = quad(0.36, 0.27, (X0 + 0.565, 3.24, 2.245), glow('tv', '#ffffff', 5, f'{PR}/tv.png'), rad(28))
    o.lightgroup = 'neon'
    # Green glass lamps over the counter.
    for y in (-1.4, 0.3, 2.0):
        pendant(-2.92, y, 2.02, 0.17, '#164a35', 26)


def pendant(x, y, z, r, color, power):
    lathe([(0.02, 0.16), (0.035, 0.15), (r * 0.6, 0.11), (r, 0.0), (r * 0.985, 0.0), (r * 0.58, 0.1), (0.02, 0.135)], (x, y, z), plain('shade ' + color, color, 0.18, coat=1.0))
    lathe([(r, -0.004), (r + 0.004, 0.0), (r, 0.006)], (x, y, z), K.mats['brass'])
    tube([(x, y, z + 0.15), (x, y, H)], 0.006, K.mats['black'], smooth=False)
    lathe([(0, 0.02), (0.02, 0.03), (0.028, 0.06), (0.012, 0.1), (0, 0.1)], (x, y, z), glow('bulb', '#ffc27a', 60), 16)
    lamp('SPOT', (x, y, z + 0.03), power * 3, '#ffb066', 0.05, look=(x, y, 0), cone=2.3, blend=0.5)


def slot_machine(x, y, face, k):
    """A cabinet with a lit, slightly tilted screen, buttons and glowing edges."""
    c, n = math.cos(face), math.sin(face)
    turn = face + math.pi / 2
    cab = plain('cabinet', '#120d10', 0.28, coat=1.0)

    def at(out, side, z):
        return (x + c * out - n * side, y + n * out + c * side, z)
    box((0.66, 0.62, 0.78), at(0.0, 0, 0.39), cab, turn, 0.02)
    box((0.66, 0.5, 0.1), at(0.06, 0, 0.83), cab, turn, 0.02)
    box((0.66, 0.34, 0.98), at(-0.14, 0, 1.36), cab, turn, 0.03)
    o = quad(0.52, 0.78, at(0.06, 0, 1.3), glow(f'slot{k}', '#ffffff', 2.6, f'{PR}/slot{k}.png'), face, tilt=rad(-8))
    o.lightgroup = 'neon'
    edge = glow(f'edge{k}', ('#ff7a2a', '#22d6ff', '#ff3aa0')[k], 14)
    for s in (-1, 1):
        tube([at(0.32, s * 0.315, 0.05), at(0.315, s * 0.315, 0.84), at(0.08, s * 0.315, 0.92), at(0.03, s * 0.315, 1.78)], 0.008, edge, smooth=False, group='neon')
    tube([at(0.03, -0.315, 1.8), at(0.03, 0.315, 1.8)], 0.008, edge, smooth=False, group='neon')
    for b in range(4):
        lathe([(0, 0), (0.022, 0), (0.02, 0.014), (0, 0.016)], at(0.24, -0.2 + b * 0.13, 0.88), glow(f'button{b % 2}', ('#ff4030', '#ffc040')[b % 2], 3), 18)
    lamp('AREA', at(0.28, 0, 1.3), 8, ('#ffb060', '#50d8ff', '#ff60b0')[k], 0.45, 'neon', look=at(2.5, 0, 0.7))


def games():
    """Slot machines in the corner by the window, the door, darts and pictures."""
    xs = X1
    slot_machine(2.78, Y1 - 0.36, S, 0)
    slot_machine(3.52, Y1 - 0.36, S, 1)
    slot_machine(xs - 0.36, 2.35, W, 2)
    for x, y, a in ((2.72, Y1 - 1.05, 20), (3.4, Y1 - 1.12, 70), (xs - 1.02, 2.3, 130)):
        put('bar_chair_round_01', x, y, 0, a, 0.86)
    neon('COLD CASH', 'tilt-neon-400', 0.25, (xs, 3.2, 1.98), W, '#20d8ff', 17, 0.005)
    lamp('AREA', (xs - 0.35, 3.2, 1.9), 22, '#2ad0ff', 0.8, 'neon', look=(0.5, 2.4, 0.6))
    door()
    put('dartboard', xs - 0.03, -1.1, 1.62, -90, 1.0)
    box((0.02, 0.8, 0.8), (xs - 0.012, -1.1, 1.62), plain('cork', '#4a2f1c', 0.95), 0, 0.006)
    sconce(xs, -1.1, 2.24, W)
    sconce(xs, -0.15, 1.75, W)
    for k, (y, z) in enumerate(((-2.1, 1.75), (-2.95, 1.72))):
        poster(xs, y, z, W, k + 1)
    booth(xs - 0.42, -2.55, W)


def sconce(x, y, z, face, power=26):
    n = Vector((math.cos(face), math.sin(face), 0))
    p = Vector((x, y, z)) + n * 0.12
    tube([Vector((x, y, z - 0.05)), Vector((x, y, z)) + n * 0.08 - Vector((0, 0, 0.07)), p - Vector((0, 0, 0.02))], 0.009, K.mats['brass'])
    lathe([(0.03, 0), (0.06, 0.05), (0.075, 0.13), (0.071, 0.13), (0.055, 0.05), (0.02, 0.006)], tuple(p), plain('amber glass', '#e89a4a', 0.25, trans=0.75, ior=1.2))
    lathe([(0, 0.02), (0.018, 0.035), (0.022, 0.06), (0, 0.09)], tuple(p), glow('bulb', '#ffc27a', 60), 14)
    lamp('POINT', tuple(p + Vector((0, 0, 0.1))), power, '#ffa858', 0.05)


def poster(x, y, z, face, k, w=0.5):
    n = Vector((math.cos(face), math.sin(face), 0))
    m = K.mats.get(f'poster{k}')
    if m is None:
        m = plain(f'poster{k}', '#ffffff', 0.5, coat=0.6)
        t = m.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = K._img(f'{PR}/poster{k}.png')
        m.node_tree.links.new(t.outputs['Color'], m.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    h = w * 850 / 600
    quad(w, h, Vector((x, y, z)) + n * 0.026, m, face)
    box((w + 0.05, 0.022, h + 0.05), Vector((x, y, z)) + n * 0.012, K.mats['walnut'], face + math.pi / 2, 0.006)


def booth(x, y, face):
    put('sofa_02', x, y, 0, math.degrees(face) + 90, 1.0)
    put('round_wooden_table_02', x - 0.95, y, 0, 15, 0.85)
    tablelamp(x - 0.95, y + 0.05, 0.64)
    glassware(x - 0.95, y, 0.64, 3)


def rear():
    """Behind the first chair: a velvet curtain, a tall clock, trophies and the back office."""
    y = Y0
    v, f, nx, nz = [], [], 160, 6
    for i in range(nx + 1):
        x = -1.5 + 2.7 * i / nx
        d = 0.055 * math.sin(i * 0.62) + 0.02 * math.sin(i * 1.71 + 1)
        for j in range(nz + 1):
            t = j / nz
            v.append((x + 0.01 * math.sin(i * 0.9) * (1 - t), y + 0.13 + d * (0.55 + 0.45 * (1 - t)), 0.02 + 2.55 * t))
    f = [(i * (nz + 1) + j, i * (nz + 1) + j + 1, (i + 1) * (nz + 1) + j + 1, (i + 1) * (nz + 1) + j) for i in range(nx) for j in range(nz)]
    mesh('curtain', v, f, K.mats['velvet'], True)
    tube([(-1.65, y + 0.13, 2.62), (1.35, y + 0.13, 2.62)], 0.02, K.mats['brass'], smooth=False)
    put('vintage_grandfather_clock_01', 1.95, y + 0.25, 0, 180, 1.0)
    put('vintage_cabinet_01', 3.0, y + 0.42, 0, 180, 0.85)
    put('bronze_shark_statue', 3.0, y + 0.4, 1.905, 90, 1.0)
    put('bull_head', -2.2, y + 0.02, 1.95, 180, 1.25)
    sconce(-1.75, y, 1.95, N)
    sconce(1.5, y, 1.95, N)
    poster(-2.95, y, 1.7, N, 3, 0.56)
    poster(2.42, y, 2.1, N, 0, 0.4)
    neon('LAST CALL', 'yellowtail-400', 0.36, (-0.15, y + 0.26, 1.95), N, '#ff4fa0', 17, 0.006)
    lamp('AREA', (-0.15, y + 0.6, 1.9), 18, '#ff5aa8', 0.8, 'neon', look=(0, 0, 0.8))
    put('sofa_03', -2.7, y + 0.55, 0, 180, 0.8)
    put('side_table_tall_01', -1.55, y + 0.42, 0, 10, 0.8)
    tablelamp(-1.55, y + 0.42, 0.61)
    put('marble_bust_01', 1.42, y + 0.3, 0.9, 200, 1.0)
    lathe([(0, 0), (0.2, 0), (0.2, 0.04), (0.15, 0.07), (0.13, 0.82), (0.19, 0.87), (0.19, 0.9), (0, 0.9)], (1.42, y + 0.3, 0), K.mats['stone'])


def clutter():
    put('potted_plant_01', 2.36, 3.55, 0, 60, 0.8)
    put('wine_barrel_01', -2.35, 3.35, 0, 20, 0.9)
    tablelamp(-2.3, 3.4, 0.785)
    glassware(-2.38, 3.3, 0.785, 77)
    put('potted_plant_02', X1 - 0.4, -0.35, 0, 10, 0.9)
    put('wooden_crate_02', -3.9, 3.3, 0, 80, 0.7)
    put('ceiling_fan', 0.3, 2.35, H, 20)
    put('security_camera_01', X1 - 0.02, Y1 - 0.4, 2.75, 60)


def carpet():
    """One old rug under the table, from a picture if there is one."""
    p = os.path.join(PR, 'rug.png')
    if not os.path.exists(p):
        box((3.5, 2.9, 0.012), (0, 0, 0.006), K.mats['rug'], 0, 0.004)
        return
    m = plain('rug print', '#ffffff', 0.95, sheen=0.5)
    N_, L = m.node_tree.nodes, m.node_tree.links
    t = N_.new('ShaderNodeTexImage')
    t.image = K._img(p)
    b = N_['Principled BSDF']
    g = N_.new('ShaderNodeBump')
    g.inputs['Distance'].default_value = 0.004
    L.new(t.outputs['Color'], b.inputs['Base Color'])
    L.new(t.outputs['Color'], g.inputs['Height'])
    L.new(g.outputs['Normal'], b.inputs['Normal'])
    w, d = 1.95, 1.6
    mesh('rug', [(-w, -d, 0.012), (w, -d, 0.012), (w, d, 0.012), (-w, d, 0.012)], [(0, 1, 2, 3)], m, uv=[(0, 0), (1, 0), (1, 1), (0, 1)])


def stand_ins():
    """The card table and four chairs, unseen: they only throw their shadows and block light. The game draws the real ones."""
    out = [box((1.36, 1.36, 0.09), (0, 0, 0.7), K.mats['w_beam'], 0, 0.2), box((0.5, 0.5, 0.66), (0, 0, 0.33), K.mats['black'], 0, 0.02)]
    for k in range(4):
        a = k * math.pi / 2
        d = Vector((math.cos(a), math.sin(a), 0))
        out.append(box((0.6, 0.58, 0.14), d * 0.98 + Vector((0, 0, 0.42)), K.mats['black'], a, 0.03))
        out.append(box((0.12, 0.62, 0.85), d * 1.27 + Vector((0, 0, 0.8)), K.mats['black'], a, 0.04))
    for o in out:
        o.visible_camera = False
        o.visible_glossy = False
    lamp('SPOT', (0, 0, 1.86), 330, '#ffb872', 0.09, look=(0, 0, 0), cone=rad(118), blend=0.55)


def build(street=None):
    materials()
    shell()
    openings = window()
    if street:
        outside(street, openings)
    bench()
    bar()
    games()
    rear()
    clutter()
    carpet()
    stand_ins()
    # A breath of light from nowhere in particular: smoke in the room would do this.
    lamp('AREA', (0, 0.3, H - 0.32), 60, '#d8925a', 5.5, look=(0, 0.3, 0))
    for x, y, e in ((-2.2, 2.9, 24), (0.2, 3.1, 16), (2.5, 2.6, 16), (2.9, -1.2, 26), (2.6, -2.9, 22), (-0.2, -2.9, 26), (-2.6, -2.8, 24), (-1.7, 0.4, 18)):
        lamp('SPOT', (x, y, H - 0.35), e * 6, '#ffb070', 0.12, look=(x, y + 0.5, 0), cone=1.7, blend=0.8)
    return openings
