"""The hall's geometry: shell, the four walls' set pieces, chandeliers and small things.

Frames: each wall has a local frame (u along the wall to the viewer's right, v inwards, z up);
`wall(S, 'N')` is a context manager that puts you in it. World: x east, y north, z up (game z = -y).
"""
import math
import random

from mathutils import Matrix, Vector

from lib import V, rotz, trans

PI = math.pi
FLOOR = -0.8
CEIL = 3.3
HALF = 4.8
WAIN = 0.35  # top of the wainscot
WALLTOP = 3.0  # where the cornice starts
RX = Matrix.Rotation(-PI / 2, 4, 'X')  # local z -> wall-inwards (v), for panels that face the room
FRAMES = {'N': (0, HALF, PI), 'W': (-HALF, 0, -PI / 2), 'E': (HALF, 0, PI / 2), 'S': (0, -HALF, 0)}
# profile (v, z) extruded along u: local x = v, y = z, z = u
PROF = Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def wall(S, side):
    x, y, a = FRAMES[side]
    return S.at(x, y, 0, a)


def rng(seed):
    return random.Random(seed)


def ext(S, mat, pts, u0, u1, smooth=False):
    """Extrude a (v, z) polygon along u from u0 to u1 (in the current wall frame)."""
    S.push(trans(u0, 0, 0) @ PROF)
    S.poly(mat, pts, u1 - u0)
    S.pop()


def ring(S, mat, pts, z0=0.0, half=HALF, extra=0.0):
    """A moulding round the room, mitred at the corners. pts are (inward distance d, z) points of a solid section."""
    for side in 'NWES':
        with wall(S, side):
            prof = [(-d, z + z0) for d, z in pts]
            S.sweep(mat, prof, [(-half, 0, 0), (half, 0, 0)], pclosed=True, cap=True, smooth=False, mitre=-1)


def panel(S, mat, u, z, w, h, depth, inset, v=0.0, bevel=0.0):
    """A raised panel on a wall: a frustum rising from the wall."""
    S.push(trans(u, v, z) @ RX)
    S.frustum(mat, w, h, w - 2 * inset, h - 2 * inset, depth)
    S.pop()


def frame_rect(S, mat, u0, u1, z0, z1, t=0.03, d=0.03, v=0.0):
    cu, cz = (u0 + u1) / 2, (z0 + z1) / 2
    S.box(mat, u1 - u0 + t, d, t, (cu, v + d / 2, z0), bevel=t * 0.3)
    S.box(mat, u1 - u0 + t, d, t, (cu, v + d / 2, z1), bevel=t * 0.3)
    S.box(mat, t, d, z1 - z0, (u0, v + d / 2, cz), bevel=t * 0.3)
    S.box(mat, t, d, z1 - z0, (u1, v + d / 2, cz), bevel=t * 0.3)


def wquad(S, mat, u0, z0, u1, z1, v=0.0, uv=None):
    """A flat quad on a wall facing the room (+v). uv = (a0, b0, a1, b1) as fractions of one texture tile, else metres."""
    t = S.mats[mat].tile
    if uv is None:
        uvs = [[(u0, z0), (u0, z1), (u1, z1), (u1, z0)]]
    else:
        a0, b0, a1, b1 = uv
        uvs = [[(a0 * t, b0 * t), (a0 * t, b1 * t), (a1 * t, b1 * t), (a1 * t, b0 * t)]]
    S.emit(mat, [(u0, v, z0), (u0, v, z1), (u1, v, z1), (u1, v, z0)], [(0, 1, 2, 3)], uvs=uvs, smooth=False)


# ---------------------------------------------------------------------------
# Columns, capitals, small turned things.
# ---------------------------------------------------------------------------

def fluted_column(S, mat, r, z0, z1, flutes=16, per=4, c=(0, 0, 0)):
    rings = 8
    n = flutes * per
    verts = []
    uvs = []
    faces = []
    for k in range(rings + 1):
        t = k / rings
        z = z0 + (z1 - z0) * t
        taper = 1.0 - 0.06 * t + 0.015 * math.sin(math.pi * t)
        for i in range(n):
            a = 2 * PI * i / n
            fl = 0.5 + 0.5 * math.cos(flutes * a)
            rr = r * taper * (1 - 0.07 * (1 - fl) ** 2)
            verts.append((c[0] + rr * math.cos(a), c[1] + rr * math.sin(a), z))
    for k in range(rings):
        for i in range(n):
            i2 = (i + 1) % n
            faces.append((k * n + i, k * n + i2, (k + 1) * n + i2, (k + 1) * n + i))
            uvs.append([(2 * PI * r * i / n, z0 + (z1 - z0) * k / rings), (2 * PI * r * (i + 1) / n, z0 + (z1 - z0) * k / rings),
                        (2 * PI * r * (i + 1) / n, z0 + (z1 - z0) * (k + 1) / rings), (2 * PI * r * i / n, z0 + (z1 - z0) * (k + 1) / rings)])
    top = len(verts)
    verts.append((c[0], c[1], z1))
    bot = len(verts)
    verts.append((c[0], c[1], z0))
    for i in range(n):
        i2 = (i + 1) % n
        faces.append((top, rings * n + i, rings * n + i2))
        uvs.append([(0, 0), (0.01, 0), (0, 0.01)])
        faces.append((bot, i2, i))
        uvs.append([(0, 0), (0.01, 0), (0, 0.01)])
    S.emit(mat, verts, faces, uvs=uvs, smooth=True, closed=True)


def column(S, x, y, r, z0, z1, half=False):
    """Fluted green-marble column with a gilded base and capital."""
    with S.at(x, y, 0):
        zb = z0 + 0.22
        zc = z1 - 0.3
        fluted_column(S, 'marble', r, zb, zc)
        # base: plinth, tori and a scotia
        S.box('marble_dark', r * 2.7, r * 2.7, 0.1, (0, 0, z0), base=True, bevel=0.012)
        S.lathe('gilt', [(r * 1.3, z0 + 0.1), (r * 1.4, z0 + 0.12), (r * 1.4, z0 + 0.15), (r * 1.15, z0 + 0.17), (r * 1.12, z0 + 0.2), (r * 1.2, z0 + 0.22), (r * 1.05, z0 + 0.22)], seg=32)
        # capital: gilded, a bell with eight leaves and a square abacus
        S.lathe('gilt', [(r * 1.0, zc), (r * 1.2, zc + 0.02), (r * 1.3, zc + 0.08), (r * 1.55, zc + 0.16), (r * 1.7, zc + 0.22), (r * 1.7, zc + 0.26)], seg=32)
        for k in range(8):
            a = 2 * PI * k / 8
            S.push(trans(math.cos(a) * r * 1.22, math.sin(a) * r * 1.22, zc + 0.12) @ rotz(a))
            S.sphere('gilt', r * 0.22, (0, 0, 0), seg=8, rings=6, sx=0.5, sy=0.9, sz=1.6)
            S.pop()
        S.box('gilt', r * 3.6, r * 3.6, 0.045, (0, 0, z1 - 0.045), base=True, bevel=0.012)
        S.box('gilt', r * 2.9, r * 2.9, 0.045, (0, 0, z1 - 0.09), base=True, bevel=0.01)


BOTTLE_COLS = ['#0e3a22', '#16482a', '#6a3410', '#80440f', '#12306a', '#4a0c18', '#5c1020', '#c98a2a', '#d9c060', '#25252a', '#6f8a5a', '#8a1a22']
LABELS = ['#eadfc4', '#d8c08a', '#e8e8e0', '#1c1c1c', '#c8a050']
FOILS = ['#c9a04e', '#a02030', '#1c1c1c', '#c9a04e']


def bottle(S, x, y, z, kind, rot=0):
    """Bottles of six shapes, tinted by vertex colour (one material for all)."""
    rr = random.Random(int(x * 977 + y * 131 + z * 17) * 7 + kind)
    shape = kind % 6
    col = rr.choice(BOTTLE_COLS)
    k = rr.uniform(0.9, 1.12)
    h, r = {0: (0.30, 0.036), 1: (0.36, 0.031), 2: (0.27, 0.04), 3: (0.33, 0.034), 4: (0.24, 0.045), 5: (0.2, 0.042)}[shape]
    h *= k
    with S.at(x, y, z, rot):
        S.col(col)
        if shape == 4:  # a squat decanter with a ball stopper
            S.lathe('bottle', [(0.0, 0), (r * 0.95, 0), (r * 1.15, 0.04), (r * 1.2, 0.12), (r * 0.9, 0.18), (r * 0.4, 0.21), (r * 0.36, 0.28), (r * 0.5, 0.29), (0, 0.29)], seg=12)
            S.sphere('crystal', r * 0.55, (0, 0, 0.32), seg=10, rings=6)
        elif shape == 2:  # a square gin bottle
            S.lathe('bottle', [(0.0, 0), (r * 1.0, 0), (r * 1.05, 0.02), (r * 1.05, h * 0.62), (r * 0.5, h * 0.74), (r * 0.36, h * 0.8), (r * 0.36, h * 0.97), (r * 0.42, h), (0, h)], seg=4)
            S.col(rr.choice(LABELS))
            S.lathe('bottle', [(r * 1.07, h * 0.18), (r * 1.07, h * 0.5)], seg=4, cap=False)
        else:
            S.lathe('bottle', [(0.0, 0), (r * 0.94, 0), (r, 0.012), (r, h * 0.56), (r * 0.9, h * 0.63), (r * 0.5, h * 0.72), (r * 0.37, h * 0.8), (r * 0.37, h * 0.94), (r * 0.42, h * 0.96), (r * 0.42, h), (0, h)], seg=10)
            S.col(rr.choice(LABELS))
            S.lathe('bottle', [(r * 1.012, h * 0.2), (r * 1.012, h * 0.46)], seg=10, cap=False)
            S.col(rr.choice(FOILS))
            S.lathe('bottle', [(r * 0.43, h * 0.935), (r * 0.43, h * 1.0)], seg=10, cap=False)
    S.col('#ffffff')


def tumbler(S, x, y, z, rot=0, h=0.09, r=0.032):
    with S.at(x, y, z, rot):
        S.lathe('glass', [(0.0, 0.004), (r * 0.9, 0.004), (r, h), (r * 0.9, h)], seg=12, cap=False)
        S.col('#c98a2a')
        S.lathe('bottle', [(0.0, 0.012), (r * 0.86, 0.012), (r * 0.93, h * 0.45), (0, h * 0.45)], seg=12, cap=False)
        S.col('#ffffff')


def flute(S, x, y, z):
    with S.at(x, y, z):
        S.lathe('glass', [(0.0, 0), (0.03, 0), (0.03, 0.004), (0.004, 0.012), (0.004, 0.09), (0.02, 0.12), (0.026, 0.19), (0.022, 0.2)], seg=10, cap=False)


CHIP = {'chip_red': '#a3202c', 'chip_black': '#16161a', 'chip_green': '#14683f'}


def chips(S, x, y, z, n, mat):
    with S.at(x, y, z):
        for i in range(n):
            S.col(CHIP[mat])
            S.cyl('chip', 0.019, 0.0095, (0, 0, i * 0.0097), seg=14)
            S.col('#e6d9bc')
            S.cyl('chip', 0.0192, 0.0028, (0, 0, i * 0.0097 + 0.0033), seg=14)
    S.col('#ffffff')


def ashtray(S, x, y, z):
    with S.at(x, y, z):
        S.push(trans(0.0, 0.0, 0.026) @ rotz(0.6) @ Matrix.Rotation(PI / 2, 4, 'Y'))
        S.cyl('wood', 0.0075, 0.11, (0, 0, -0.04), seg=8)
        S.pop()
        S.lathe('crystal', [(0.0, 0.0), (0.05, 0.0), (0.06, 0.012), (0.07, 0.022), (0.06, 0.022), (0.05, 0.012), (0.0, 0.012)], seg=14, cap=False)


def stool(S, x, y, rot=0, seat=0.6, r=0.19, mat='leather'):
    """A bar or slot stool: brass pedestal, foot ring and a buttoned leather seat. Seat top at floor + seat."""
    z0 = FLOOR
    with S.at(x, y, z0, rot):
        S.lathe('brass', [(0.0, 0), (0.17, 0), (0.17, 0.012), (0.12, 0.03), (0.04, 0.06), (0.026, 0.1), (0.026, seat - 0.12), (0.05, seat - 0.1), (0.14, seat - 0.085), (0.0, seat - 0.085)], seg=20)
        S.sweep('brass', [(0.012 * math.cos(a), 0.012 * math.sin(a)) for a in [2 * PI * k / 8 for k in range(8)]],
                [(0.15 * math.cos(2 * PI * k / 20), 0.15 * math.sin(2 * PI * k / 20), 0.24) for k in range(20)], closed=True, pclosed=True)
        S.lathe(mat, [(0.0, seat - 0.085), (r * 0.9, seat - 0.085), (r, seat - 0.07), (r * 1.02, seat - 0.04), (r * 1.0, seat - 0.015), (r * 0.82, seat - 0.002), (r * 0.4, seat + 0.012), (0, seat + 0.016)], seg=28)
        S.sphere('brass', 0.008, (0, 0, seat + 0.012), seg=8, rings=4)


def table_lamp(S, x, y, z):
    with S.at(x, y, z):
        S.lathe('brass', [(0.0, 0), (0.07, 0), (0.07, 0.012), (0.04, 0.03), (0.018, 0.06), (0.026, 0.12), (0.018, 0.2), (0.012, 0.24)], seg=16)
        S.lathe('shade_warm', [(0.06, 0.2), (0.115, 0.3)], seg=16, cap=False)
        S.lathe('shade_warm', [(0.115, 0.3), (0.06, 0.2)], seg=16, cap=False)
        S.sphere('bulb_warm', 0.03, (0, 0, 0.27), seg=10, rings=6)
        S.lathe('brass', [(0.115, 0.3), (0.118, 0.3), (0.118, 0.305), (0.115, 0.305)], seg=16, cap=False)


def pot(S, x, y, r=0.3):
    with S.at(x, y, FLOOR):
        S.lathe('brass', [(0.0, 0), (r * 0.7, 0), (r * 0.78, 0.04), (r * 0.95, 0.16), (r, 0.4), (r * 0.96, 0.5), (r * 1.03, 0.52), (r * 1.03, 0.56), (r * 0.9, 0.56), (r * 0.86, 0.52), (0, 0.5)], seg=28)
        S.cyl('black_metal', r * 0.9, 0.06, (0, 0, 0.5), seg=20)


# ---------------------------------------------------------------------------
# The shell.
# ---------------------------------------------------------------------------

def shell(S):
    # carpet
    S.quad('carpet', (-HALF, -HALF, FLOOR), (HALF, -HALF, FLOOR), (HALF, HALF, FLOOR), (-HALF, HALF, FLOOR), uv=(0, 0, 1, 1))
    # ceiling coffers over a 5 x 5 grid of 1.92 m cells; the middle one is the dome
    cell = 1.92
    bw = 0.07
    z = CEIL
    for i in range(6):
        c = -HALF + i * cell
        lo, hi = max(-HALF, c - bw), min(HALF, c + bw)
    # beams: the x-running ones are whole, the y-running ones are cut between them (no overlaps)
    xs = [-HALF + i * cell for i in range(6)]
    for i, c in enumerate(xs):
        if 0 < i < 5:
            lo, hi = c - bw, c + bw
        elif i == 0:
            lo, hi = -HALF, c + bw
        else:
            lo, hi = c - bw, HALF
        S.box('plaster', HALF * 2, hi - lo, 0.1, (0, (lo + hi) / 2, z + 0.05), bevel=0.008)
        if i < 5:
            ylo = hi
            yhi = xs[i + 1] - bw
            for j, cx_ in enumerate(xs):
                if 0 < j < 5:
                    l2, h2 = cx_ - bw, cx_ + bw
                elif j == 0:
                    l2, h2 = -HALF, cx_ + bw
                else:
                    l2, h2 = cx_ - bw, HALF
                S.box('plaster', h2 - l2, yhi - ylo, 0.1, ((l2 + h2) / 2, (ylo + yhi) / 2, z + 0.05), bevel=0.008)
    for ix in range(5):
        for iy in range(5):
            cx = -HALF + cell * (ix + 0.5)
            cy = -HALF + cell * (iy + 0.5)
            if ix == 2 and iy == 2:
                continue
            o = cell / 2 - bw
            i2 = o - 0.07
            top = z + 0.2
            # four sloped sides and the recessed ceiling panel
            c0 = [(-o, -o, z + 0.0), (o, -o, z), (o, o, z), (-o, o, z)]
            c1 = [(-i2, -i2, top), (i2, -i2, top), (i2, i2, top), (-i2, i2, top)]
            vs = [(a + cx, b + cy, c) for a, b, c in c0 + c1]
            faces = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
            # reversed so they face the room
            S.emit('plaster', vs, [f[::-1] for f in faces], smooth=False)
            S.emit('ceiling_paint', [vs[4], vs[7], vs[6], vs[5]], [(0, 1, 2, 3)], smooth=False)
            # a gilded rosette
            with S.at(cx, cy, top - 0.005):
                rosette(S)
            with S.at(cx, cy, z):
                S.sweep('gilt', [(0.012 * math.cos(a), 0.012 * math.sin(a)) for a in [2 * PI * k / 6 for k in range(6)]],
                        [(o * s1 * 0.999, o * s2 * 0.999, 0.0) for s1, s2 in [(-1, -1), (1, -1), (1, 1), (-1, 1)]], closed=True, pclosed=True, smooth=False)
    dome(S)
    # wainscot, wall cloth, columns and cornice for each wall
    for side in 'NWES':
        with wall(S, side):
            wainscot(S)
            wquad(S, 'silk', -HALF, WAIN, -2.9, WALLTOP)
            wquad(S, 'damask', -2.9, WAIN, 2.9, WALLTOP)
            wquad(S, 'silk', 2.9, WAIN, HALF, WALLTOP)
            frieze(S)
            wquad(S, 'plaster', -HALF, WALLTOP, HALF, CEIL)
            wquad(S, 'wood', -HALF, FLOOR, HALF, WAIN)
            # brass framed bays between the pilasters
            for (u0, u1) in [(-4.3, -3.15), (-2.65, 2.65), (3.15, 4.3)]:
                frame_rect(S, 'brass', u0, u1, 0.6, 2.75, t=0.035, d=0.03, v=0.0)
                frame_rect(S, 'gilt', u0 + 0.06, u1 - 0.06, 0.66, 2.69, t=0.014, d=0.015, v=0.0)
                frame_fans(S, u0 + 0.075, u1 - 0.075, 0.675, 2.675)
            # fluted pilasters (half columns) at u = +-2.9
            for u in (-2.9, 2.9):
                column(S, u, 0.1, 0.13, FLOOR, WALLTOP)
    # corner columns
    for sx in (-1, 1):
        for sy in (-1, 1):
            column(S, sx * 4.5, sy * 4.5, 0.26, FLOOR, WALLTOP)
    # skirting and crown mouldings
    ring(S, 'wood', [(0, 0), (0.03, 0), (0.03, 0.12), (0.014, 0.13), (0, 0.13)], z0=FLOOR)
    ring(S, 'plaster', [(0, 0), (0.06, 0), (0.06, 0.03), (0.14, 0.07), (0.24, 0.11), (0.30, 0.12), (0.30, 0.14), (0.12, 0.14), (0.12, 0.2), (0.36, 0.2), (0.36, 0.3), (0, 0.3)], z0=WALLTOP)
    ring(S, 'gilt', [(0.06, 0.0), (0.075, 0.0), (0.075, 0.03), (0.06, 0.03)], z0=WALLTOP - 0.03)
    ring(S, 'gilt', [(0.3, 0.12), (0.32, 0.12), (0.32, 0.17), (0.3, 0.17)], z0=WALLTOP)
    # hidden cove light on top of the lower crown
    for side in 'NWES':
        with wall(S, side):
            S.box('shelf_light', 8.6, 0.12, 0.02, (0, 0.2, WALLTOP + 0.15), bevel=0.0)


def frieze(S):
    """A plaster frieze under the crown with gilded rosettes, and a row of dentils below the cornice (in the wall frame)."""
    S.box('plaster', HALF * 2, 0.025, 0.16, (0, 0.0125, WALLTOP - 0.1), bevel=0.004)
    S.box('gilt', HALF * 2, 0.04, 0.012, (0, 0.02, WALLTOP - 0.185), bevel=0.003)
    S.box('gilt', HALF * 2, 0.04, 0.012, (0, 0.02, WALLTOP - 0.015), bevel=0.003)
    for k in range(48):
        u = -HALF + 0.1 + k * 0.2
        if abs(abs(u) - 2.9) < 0.18 or abs(u) > 4.45:
            continue
        S.push(trans(u, 0.03, WALLTOP - 0.1) @ RX)
        S.cyl('gilt', 0.045, 0.012, (0, 0, 0), seg=10)
        S.cyl('gilt', 0.02, 0.025, (0, 0, 0.01), seg=8)
        S.pop()
    for k in range(104):
        u = -HALF + 0.12 + k * 0.092
        if u > 4.5 or u < -4.5:
            continue
        S.box('cream', 0.045, 0.05, 0.045, (u, 0.05, WALLTOP - 0.07), bevel=0.004)


def wainscot(S):
    """Mahogany wainscot: base, rails, stiles and raised bevelled panels, with a capped top rail."""
    top = WAIN
    S.box('wood', HALF * 2, 0.02, 0.16, (0, 0.01, FLOOR), base=True, bevel=0.004)
    S.box('wood', HALF * 2, 0.045, 0.07, (0, 0.022, top - 0.035), bevel=0.01)
    S.box('wood', HALF * 2, 0.065, 0.025, (0, 0.032, top + 0.01), bevel=0.008)
    S.box('wood', HALF * 2, 0.03, 0.06, (0, 0.015, FLOOR + 0.16 + 0.03), bevel=0.006)
    zc = (FLOOR + 0.22 + top - 0.07) / 2
    ph = top - 0.07 - (FLOOR + 0.22) - 0.1
    for k in range(12):
        u = -HALF + 0.4 + k * 0.8
        S.box('wood', 0.07, 0.025, ph + 0.1, (u + 0.4, 0.0125, zc), bevel=0.005)
        panel(S, 'wood', u, zc, 0.6, ph, 0.028, 0.07, v=0.02)


def rosette(S):
    S.lathe('gilt', [(0.0, 0.0), (0.2, 0.0), (0.2, -0.012), (0.18, -0.02), (0.15, -0.02), (0.15, -0.035), (0.1, -0.05), (0.06, -0.06), (0.0, -0.075)], seg=24, cap=False)
    for k in range(12):
        a = 2 * PI * k / 12
        S.push(trans(math.cos(a) * 0.1, math.sin(a) * 0.1, -0.03) @ rotz(a))
        S.sphere('gilt', 0.03, (0, 0, 0), seg=6, rings=4, sx=2.2, sy=0.9, sz=0.7)
        S.pop()


def dome(S):
    """A shallow lit dome over the table: a gilded ring, a drum and a glowing cap."""
    z = CEIL
    R = 0.92
    cap_h = 0.36
    Rc = (R * R + cap_h * cap_h) / (2 * cap_h)
    up = [(R, z), (R, z + 0.22)]
    for k in range(1, 9):
        r = R * (1 - k / 8)
        up.append((r, z + 0.22 + cap_h - (Rc - math.sqrt(max(0.0, Rc * Rc - r * r)))))
    # apex first, so the faces look down into the room
    S.lathe('dome_glow', up[::-1], seg=40, cap=False)
    S.lathe('gilt', [(R, z - 0.03), (R + 0.1, z - 0.03), (R + 0.1, z + 0.02), (R + 0.04, z + 0.02), (R + 0.03, z + 0.06), (R, z + 0.06)][::-1], seg=40, cap=False)
    for k in range(24):
        a = 2 * PI * k / 24
        S.push(trans(math.cos(a) * (R + 0.2), math.sin(a) * (R + 0.2), z - 0.01) @ rotz(a))
        S.box('gilt', 0.12, 0.03, 0.012, (0, 0, 0), bevel=0.003)
        S.pop()
    S.light('AREA', 'dome', (0, 0, z + 0.05), 60.0, color=(1.0, 0.82, 0.58), size=1.7, rot=(0, 0, 0))


# ---------------------------------------------------------------------------
# Chandeliers, sconces and palms' planters.
# ---------------------------------------------------------------------------

def chandelier(S, x, y, zc=1.95, s=1.0):
    r = random.Random(int(x * 10 + y * 7))
    with S.at(x, y, 0):
        top = CEIL + 0.2
        # chain, canopy and central column
        S.tube('brass', [(0, 0, top), (0, 0, zc + 0.5)], 0.012, seg=6)
        S.lathe('gilt', [(0.0, top - 0.1), (0.12, top - 0.1), (0.12, top - 0.04), (0.04, top - 0.02), (0.0, top)], seg=16, cap=False)
        S.lathe('gilt', [(0.0, zc - 0.3), (0.05, zc - 0.28), (0.1, zc - 0.2), (0.07, zc - 0.1), (0.035, zc), (0.05, zc + 0.12), (0.03, zc + 0.3), (0.03, zc + 0.5), (0.0, zc + 0.5)], seg=16)
        S.sphere('crystal', 0.05, (0, 0, zc - 0.34), seg=8, rings=6, sz=1.6)
        # two tiers of S-curved arms with candle cups, sleeves and glowing flames
        for tier, (n, rad, hz) in enumerate([(8, 0.5 * s, 0.0), (6, 0.3 * s, 0.38)]):
            for k in range(n):
                a = 2 * PI * (k + 0.5 * tier) / n
                ca, sa = math.cos(a), math.sin(a)
                path = []
                zb = zc - 0.12 + hz
                for j in range(13):
                    t = j / 12
                    rr = 0.04 + (rad - 0.04) * math.sin(t * PI / 2)
                    zz = zb - 0.07 * math.sin(t * PI) + 0.2 * t ** 3
                    path.append((ca * rr, sa * rr, zz))
                S.tube('gilt', path, 0.009, seg=6)
                ex, ey, ez = path[-1]
                S.lathe('gilt', [(0.0, ez + 0.0), (0.014, ez + 0.0), (0.03, ez + 0.02), (0.034, ez + 0.035), (0.022, ez + 0.032), (0.0, ez + 0.03)], c=(ex, ey, 0), seg=12)
                S.cyl('cream', 0.014, 0.05, (ex, ey, ez + 0.03), seg=10)
                S.sphere('bulb_warm', 0.016, (ex, ey, ez + 0.1), seg=8, rings=5, sz=1.6)
                # a small crystal bobeche under each cup
                S.lathe('crystal', [(0.0, ez - 0.012), (0.034, ez + 0.002), (0.0, ez + 0.006)], c=(ex, ey, 0), seg=12, cap=False)
        # hanging crystals on three hoops, with a ring of bead strands between the top hoop and the column
        for (hr, hz, n) in [(0.52 * s, zc - 0.16, 28), (0.34 * s, zc - 0.26, 20), (0.18 * s, zc - 0.34, 12)]:
            S.sweep('gilt', [(0.006 * math.cos(a), 0.006 * math.sin(a)) for a in [2 * PI * k / 6 for k in range(6)]],
                    [(hr * math.cos(2 * PI * k / 40), hr * math.sin(2 * PI * k / 40), hz) for k in range(40)], closed=True, pclosed=True, smooth=False)
            for k in range(n):
                a = 2 * PI * k / n
                ln = 0.06 + 0.035 * r.random()
                S.push(trans(math.cos(a) * hr, math.sin(a) * hr, hz - ln * 0.6) @ rotz(a))
                S.lathe('crystal', [(0.0, -ln / 2), (0.011, -ln * 0.2), (0.012, ln * 0.12), (0.006, ln * 0.4), (0.0, ln / 2)], seg=8, cap=False)
                S.pop()
        for k in range(10):
            a = 2 * PI * (k + 0.5) / 10
            for q in range(5):
                t = (q + 1) / 6
                rr = 0.52 * s * (1 - t) + 0.34 * s * t
                zz = (zc - 0.16) * (1 - t) + (zc - 0.26) * t - 0.03 * math.sin(t * PI)
                S.sphere('crystal', 0.011, (math.cos(a) * rr, math.sin(a) * rr, zz), seg=6, rings=4)
        # long drops hanging from the bottom hoop and a big ball finial
        for k in range(8):
            a = 2 * PI * (k + 0.5) / 8
            S.push(trans(math.cos(a) * 0.18 * s, math.sin(a) * 0.18 * s, zc - 0.44) @ rotz(a))
            S.lathe('crystal', [(0.0, -0.07), (0.014, -0.03), (0.014, 0.04), (0.0, 0.07)], seg=8, cap=False)
            S.pop()
        S.sphere('crystal', 0.06, (0, 0, zc - 0.42), seg=12, rings=8)
        S.light('POINT', 'chandelier', (0, 0, zc + 0.1), 100.0, color=(1.0, 0.82, 0.58), size=0.2)


def sconce(S, u, z, mat_back='brass'):
    """A wall sconce in the current wall frame: backplate, curved arm and a glowing shade."""
    with S.at(u, 0.0, z):
        S.box('brass', 0.1, 0.02, 0.3, (0, 0.01, 0), bevel=0.006)
        S.tube('brass', [(0, 0.02, -0.1), (0, 0.1, -0.1), (0, 0.15, -0.05), (0, 0.17, 0.04)], 0.008, seg=6)
        S.lathe('shade_warm', [(0.03, 0.04), (0.075, 0.2)], c=(0, 0.17, 0), seg=14, cap=False)
        S.lathe('shade_warm', [(0.075, 0.2), (0.03, 0.04)], c=(0, 0.17, 0), seg=14, cap=False)
        S.sphere('bulb_warm', 0.025, (0, 0.17, 0.12), seg=8, rings=5)
        S.lathe('brass', [(0.07, 0.19), (0.08, 0.19), (0.08, 0.205), (0.07, 0.205)], c=(0, 0.17, 0), seg=14, cap=False)
        S.light('POINT', 'sconce', (0, 0.17, 0.12), 4.0, color=(1.0, 0.75, 0.45), size=0.05)


def fan(S, cu, cz, r, a0, v=0.03, n=7):
    """A gilded quarter-fan ornament (wall frame): rays over a quarter disc starting at angle a0 (radians, in the u-z plane)."""
    S.push(trans(0, v + 0.014, 0) @ Matrix.Rotation(PI / 2, 4, 'X'))
    pts = [(cu + r * 0.35 * math.cos(a0 + PI / 2 * k / 8), cz + r * 0.35 * math.sin(a0 + PI / 2 * k / 8)) for k in range(9)]
    S.poly('gilt', [(cu, cz)] + pts, 0.012)
    for i in range(n):
        a1 = a0 + PI / 2 * (i + 0.12) / n
        a2 = a0 + PI / 2 * (i + 0.88) / n
        S.poly('gilt' if i % 2 == 0 else 'brass', [(cu + r * 0.38 * math.cos(a1), cz + r * 0.38 * math.sin(a1)), (cu + r * math.cos(a1), cz + r * math.sin(a1)), (cu + r * math.cos(a2), cz + r * math.sin(a2)),
                                                    (cu + r * 0.38 * math.cos(a2), cz + r * 0.38 * math.sin(a2))], 0.012)
    S.pop()


def frame_fans(S, u0, u1, z0, z1, r=0.11, v=0.03):
    for (cu, cz, a0) in [(u0, z0, 0), (u1, z0, PI / 2), (u1, z1, PI), (u0, z1, 3 * PI / 2)]:
        fan(S, cu, cz, r, a0, v)


def picture(S, u, z, w, h, k, v=0.0):
    """A framed abstract drawing (k = 0, 1, 2 picks one of three in the art atlas)."""
    if k == 'wide':
        wquad(S, 'art_wide', u - w / 2, z - h / 2, u + w / 2, z + h / 2, v=v + 0.04, uv=(1, 0, 0, 1))
    else:
        wquad(S, 'art', u - w / 2, z - h / 2, u + w / 2, z + h / 2, v=v + 0.04, uv=((k + 1) / 3.0, 0, k / 3.0, 1.0))
    frame_rect(S, 'gilt', u - w / 2 - 0.01, u + w / 2 + 0.01, z - h / 2 - 0.01, z + h / 2 + 0.01, t=0.05, d=0.05, v=v)
    frame_rect(S, 'wood', u - w / 2 + 0.02, u + w / 2 - 0.02, z - h / 2 + 0.02, z + h / 2 - 0.02, t=0.025, d=0.045, v=v)


def mirror(S, u, z, w, h, arch=True, v=0.0):
    """A tall mirror with a gilded frame (a round top if arch), in the current wall frame."""
    r = w / 2
    zb = z - h / 2
    ztop = z + h / 2 - (r if arch else 0)
    pts = [(u - r, zb), (u + r, zb)]
    if arch:
        pts += [(u + r * math.cos(PI * k / 16), ztop + r * math.sin(PI * k / 16)) for k in range(0, 17)]
    else:
        pts += [(u + r, z + h / 2), (u - r, z + h / 2)]
    # the face: a thin slab (local x = u, y = z, extruded towards -v from v + 0.052)
    S.push(trans(0, v + 0.052, 0) @ Matrix.Rotation(PI / 2, 4, 'X'))
    S.poly('mirror', pts, 0.012)
    S.pop()
    path = [(p[0], v + 0.03, p[1]) for p in pts]
    S.sweep('gilt', [(-0.03, 0.0), (0.03, 0.0), (0.03, 0.045), (-0.03, 0.045)], path, closed=True, pclosed=True, smooth=False)


def curtain(S, u_outer, direction, width, z0, z1, folds=6, v=0.0, depth=0.13, tie=0.95):
    """One heavy velvet curtain panel (in the current wall frame): hangs from a rail at z1 to the floor z0,
    pulled to its outer edge by a tie-back at height `tie`, with deep folds and a pool at the floor.
    direction = +1 if the free edge lies at larger u than u_outer, else -1."""
    nx, nz = folds * 8, 28

    def fn(a, b):
        z = z0 + (z1 - z0) * b
        d = (z - tie) / 0.42
        pinch = math.exp(-d * d)
        flare = 1.0 + 0.3 * max(0.0, (tie - z) / (tie - z0)) ** 1.5
        wf = (1.0 - 0.42 * pinch) * flare
        u = u_outer + direction * a * width * wf
        ph = a * folds * 2 * math.pi
        amp = depth * (0.7 + 0.5 * pinch) * (1.0 + 0.5 * max(0.0, (tie - z) / (tie - z0)))
        vv = v + 0.075 + amp * (0.5 + 0.5 * math.cos(ph)) + 0.05 * pinch * (1 - a)
        return (u, vv, z)

    # the grid's normal is du x dv: with u growing to the right and z up that faces the wall, so run it backwards
    flip = direction > 0
    S.grid('velvet', width, z1 - z0, nx, nz, (lambda a, b: fn(1 - a, b)) if not flip else fn, uv=(0, 0, width * 2.0, (z1 - z0)), smooth=True)
    # tie-back: a brass medallion on the wall side and a cord round the pinched cloth
    tu = u_outer + direction * width * 0.2
    S.push(trans(tu, v + 0.12, tie) @ RX)
    S.cyl('brass', 0.045, 0.03, (0, 0, 0), seg=16)
    S.sphere('brass', 0.022, (0, 0, 0.035), seg=10, rings=6)
    S.pop()


def valance(S, u0, u1, z1, v=0.0, swags=3):
    """A velvet pelmet with swags, a gilded rail and finials (wall frame)."""
    w = u1 - u0
    nx, nz = swags * 12, 4

    def fn(a, b):
        u = u0 + w * a
        s = 0.5 - 0.5 * math.cos(2 * math.pi * a * swags)
        zb = z1 - 0.1 - 0.2 * s
        z = zb + (z1 + 0.05 - zb) * b
        return (u, v + 0.13 + 0.05 * s * (1 - b) + 0.03 * math.sin(a * 40), z)

    S.grid('velvet', w, 0.3, nx, nz, lambda a, b: fn(1 - a, b), uv=(0, 0, w * 2.0, 0.6), smooth=True)
    S.tube('gilt', [(u0 - 0.04, v + 0.1, z1 + 0.06), (u1 + 0.04, v + 0.1, z1 + 0.06)], 0.02, seg=8)
    for q in (u0 - 0.04, u1 + 0.04):
        S.sphere('gilt', 0.04, (q, v + 0.1, z1 + 0.06), seg=10, rings=6)
