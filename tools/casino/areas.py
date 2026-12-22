"""The four walls' set pieces (bar, slots, roulette and cards, booths) and the card table."""
import math
import random

from mathutils import Matrix

from hall import (wquad, CEIL, FLOOR, HALF, PI, PROF, WAIN, WALLTOP, RX, bottle, chips, ashtray, column, curtain, valance, ext, flute, frame_rect, mirror,
                  panel, picture, pot, sconce, stool, table_lamp, tumbler, wall)
from lib import rotz, trans, V

ZC = FLOOR  # floor level


def arch_pts(u, z0, w, zspring, n=16):
    r = w / 2
    pts = [(u - r, z0), (u + r, z0)]
    pts += [(u + r * math.cos(PI * k / n), zspring + r * math.sin(PI * k / n)) for k in range(n + 1)]
    return pts


def sunburst(S, u, z, r0, r1, n=17, v=0.04):
    """A gilded fan of rays rising from a half disc at (u, z) in the wall frame."""
    S.push(trans(u, v, z) @ Matrix.Rotation(PI / 2, 4, 'X'))
    for k in range(n):
        a0 = PI * (k + 0.15) / n
        a1 = PI * (k + 0.85) / n
        pts = [(r0 * math.cos(a0), r0 * math.sin(a0)), (r1 * math.cos((a0 + a1) / 2), r1 * math.sin((a0 + a1) / 2)), (r0 * math.cos(a1), r0 * math.sin(a1))]
        S.poly('gilt' if k % 2 == 0 else 'brass', pts[::-1], 0.012)
    S.poly('gilt', [(r0 * 0.8 * math.cos(PI * k / 16), r0 * 0.8 * math.sin(PI * k / 16)) for k in range(17)], 0.018)
    S.pop()


def neon_sign(S, key, u, z, w, h, v=0.07):
    """A neon sign on a dark backing board in a brass frame (in the current wall frame)."""
    S.box('black_metal', w + 0.1, 0.03, h + 0.1, (u, v - 0.02, z), bevel=0.01)
    frame_rect(S, 'brass', u - w / 2 - 0.04, u + w / 2 + 0.04, z - h / 2 - 0.04, z + h / 2 + 0.04, t=0.025, d=0.05, v=v - 0.03)
    wquad(S, 'neon_' + key, u - w / 2, z - h / 2, u + w / 2, z + h / 2, v=v, uv=(1, 0, 0, 1))


# ---------------------------------------------------------------------------
# North: the bar.
# ---------------------------------------------------------------------------

def bar(S):
    r = random.Random(4)
    with wall(S, 'N'):
        # back bar: low cabinet with a marble top, panelled doors
        S.box('wood', 5.3, 0.55, 0.78, (0, 0.3, FLOOR), base=True, bevel=0.01)
        for k in range(10):
            u = -2.43 + k * 0.54
            panel(S, 'wood', u, FLOOR + 0.4, 0.46, 0.56, 0.02, 0.06, v=0.575)
        S.box('marble_dark', 5.4, 0.62, 0.045, (0, 0.31, FLOOR + 0.78), base=True, bevel=0.008)
        # tall arched mirror with shelves
        pts = arch_pts(0, FLOOR + 0.83, 5.0, 1.65, n=24)
        S.push(trans(0, 0.052, 0) @ Matrix.Rotation(PI / 2, 4, 'X'))
        S.poly('mirror', pts, 0.01)
        S.pop()
        path = [(p[0], 0.03, p[1]) for p in pts]
        S.sweep('gilt', [(-0.04, 0.0), (0.04, 0.0), (0.04, 0.06), (-0.04, 0.06)], path, closed=True, pclosed=True, smooth=False)
        sunburst(S, 0, 2.2, 0.16, 0.55)
        # shelves with brass brackets, warm strip lights and bottles
        for si, zs in enumerate([-0.3, 0.2, 0.7, 1.2]):
            S.box('glass', 4.7, 0.26, 0.016, (0, 0.18, zs), bevel=0.0)
            S.box('shelf_light', 4.7, 0.02, 0.014, (0, 0.3, zs - 0.012))
            for u in (-2.3, -1.15, 0, 1.15, 2.3):
                S.box('brass', 0.02, 0.22, 0.06, (u, 0.16, zs - 0.04), bevel=0.004)
            n = 31 if si else 24
            width = 4.4
            for k in range(n):
                u = -width / 2 + (k + 0.5) * width / n + r.uniform(-0.01, 0.01)
                kind = r.randint(0, 5)
                bottle(S, u, 0.14 + r.uniform(-0.02, 0.02), zs + 0.008, kind)
        # neon sign over the arch
        neon_sign(S, 'market', 0, 2.62, 2.7, 0.5)
        # counter: panelled front, marble top, leather arm pad, brass foot rail
        cv = 1.55
        S.box('wood', 5.6, 0.55, 1.0, (0, cv, FLOOR), base=True, bevel=0.012)
        for k in range(11):
            u = -2.5 + k * 0.5
            panel(S, 'wood', u, FLOOR + 0.55, 0.38, 0.62, 0.025, 0.06, v=cv + 0.275)
        S.box('wood', 5.6, 0.04, 0.09, (0, cv + 0.29, FLOOR + 0.05), bevel=0.01)
        S.box('marble_dark', 5.74, 0.78, 0.05, (0, cv + 0.02, FLOOR + 1.0), base=True, bevel=0.01)
        S.push(trans(0, cv + 0.37, FLOOR + 1.07) @ PROF @ Matrix.Identity(4))
        S.pop()
        S.tube('leather', [(-2.78, cv + 0.34, FLOOR + 1.09), (2.78, cv + 0.34, FLOOR + 1.09)], 0.04, seg=10)
        S.tube('brass', [(-2.7, cv + 0.52, FLOOR + 0.25), (2.7, cv + 0.52, FLOOR + 0.25)], 0.022, seg=10)
        for u in (-2.6, -1.3, 0, 1.3, 2.6):
            S.tube('brass', [(u, cv + 0.52, FLOOR + 0.25), (u, cv + 0.52, FLOOR), ], 0.014, seg=8)
            S.tube('brass', [(u, cv + 0.52, FLOOR + 0.25), (u, cv + 0.3, FLOOR + 0.25)], 0.012, seg=6)
        # things on the bar
        zt = FLOOR + 1.05
        for k, u in enumerate([-2.4, -1.9, -0.9, 0.3, 1.1, 2.0]):
            tumbler(S, u, cv - 0.1 + r.uniform(-0.1, 0.1), zt, rot=r.random())
        for u in (-1.5, 0.9):
            for j in range(3):
                flute(S, u + j * 0.07, cv - 0.15, zt)
        chips(S, -0.5, cv + 0.05, zt, 6, 'chip_red')
        chips(S, -0.44, cv + 0.07, zt, 4, 'chip_black')
        chips(S, 2.35, cv - 0.1, zt, 8, 'chip_green')
        ashtray(S, -1.2, cv + 0.12, zt)
        ashtray(S, 1.6, cv + 0.1, zt)
        till(S, 2.35, 0.3, FLOOR + 0.83)
        taps(S, -0.15, cv + 0.05, zt)
        ice_bucket(S, 1.55, cv + 0.12, zt)
        for u in (-2.0, -0.4, 0.4, 1.9):
            bottle(S, u, 0.4, FLOOR + 0.825, r.randint(0, 5))
        # stools
        for k in range(6):
            u = -2.25 + k * 0.9
            stool(S, u, 2.4, seat=0.62)
            S.empty(f'stool_bar_{k}', 'sit', (u, 2.4, FLOOR + 0.62), (0, -1, 0))
        S.empty('bartender', 'stand', (0.4, 0.95, FLOOR), (0, 1, 0))
        # sconces and pictures in the side bays
        for su in (-1, 1):
            sconce(S, su * 3.75, 1.9)
            picture(S, su * 3.75, 1.2, 0.7, 0.9, 1 if su < 0 else 2)


def tray(S, x, y, z):
    """A round brass tray with a few glasses."""
    with S.at(x, y, z):
        S.lathe('brass', [(0.0, 0.0), (0.12, 0.0), (0.125, 0.01), (0.13, 0.02), (0.125, 0.02), (0.12, 0.012), (0.0, 0.012)], seg=20)
        for k in range(5):
            a_ = 2 * PI * k / 5
            flute(S, 0.06 * math.cos(a_), 0.06 * math.sin(a_), 0.012)
        tumbler(S, 0.0, 0.0, 0.012)


def taps(S, u, v, z):
    """A row of four brass beer taps on a drip tray."""
    with S.at(u, v, z):
        S.box('brass', 0.62, 0.2, 0.025, (0, 0, 0), base=True, bevel=0.006)
        S.box('black_metal', 0.56, 0.15, 0.006, (0, 0, 0.025), base=True)
        S.box('brass', 0.5, 0.07, 0.07, (0, -0.04, 0.025), base=True, bevel=0.01)
        for k in range(4):
            x = -0.18 + k * 0.12
            S.lathe('brass', [(0.0, 0.095), (0.022, 0.095), (0.018, 0.2), (0.014, 0.3), (0.0, 0.3)], c=(x, -0.04, 0), seg=10)
            S.tube('brass', [(x, -0.04, 0.12), (x, 0.0, 0.1), (x, 0.03, 0.07)], 0.008, seg=6)
            S.col(['#a0101e', '#14683f', '#e6d9bc', '#14214a'][k])
            S.lathe('lacquer', [(0.0, 0.23), (0.014, 0.23), (0.012, 0.3), (0.0, 0.31)], c=(x, -0.04, 0), seg=8)
            S.col('#ffffff')


def ice_bucket(S, u, v, z):
    """A brass ice bucket with a bottle of fizz and a stand."""
    with S.at(u, v, z):
        S.lathe('brass', [(0.0, 0.0), (0.07, 0.0), (0.1, 0.1), (0.115, 0.2), (0.12, 0.215), (0.105, 0.215), (0.0, 0.18)], seg=20)
        S.lathe('cream', [(0.0, 0.17), (0.095, 0.185), (0.0, 0.225)], seg=14, cap=False)
        S.col('#16482a')
        S.lathe('bottle', [(0.0, 0.18), (0.037, 0.18), (0.04, 0.2), (0.04, 0.36), (0.03, 0.42), (0.018, 0.5), (0.02, 0.52), (0.0, 0.52)], seg=12)
        S.col('#c9a04e')
        S.lathe('bottle', [(0.021, 0.47), (0.021, 0.52)], seg=12, cap=False)
        S.col('#ffffff')


def till(S, u, v, z):
    """A brass cash register: stepped body, key bank, display and a drawer."""
    with S.at(u, v, z):
        S.box('brass', 0.4, 0.34, 0.22, (0, 0, 0), base=True, bevel=0.015)
        S.push(trans(0, 0.02, 0.22) @ Matrix.Rotation(0.5, 4, 'X'))
        S.box('brass', 0.38, 0.22, 0.05, (0, 0, 0.02), bevel=0.008)
        for i in range(5):
            for j in range(3):
                S.cyl('cream', 0.012, 0.012, (-0.12 + i * 0.06, -0.06 + j * 0.05, 0.045), seg=8)
        S.pop()
        S.box('brass', 0.3, 0.04, 0.12, (0, 0.04, 0.3), bevel=0.01)
        S.box('cream', 0.2, 0.012, 0.06, (0, 0.062, 0.3))
        S.box('wood', 0.38, 0.015, 0.07, (0, -0.175, 0.07), bevel=0.003)


# ---------------------------------------------------------------------------
# West: slot machines.
# ---------------------------------------------------------------------------

SLOT = [(0.05, 0), (0.58, 0), (0.58, 0.12), (0.52, 0.12), (0.54, 0.5), (0.53, 0.92), (0.63, 0.95), (0.63, 1.02), (0.52, 1.06), (0.47, 1.08), (0.40, 1.55), (0.46, 1.62),
        (0.46, 1.72), (0.40, 1.80), (0.05, 1.80)]


def slot_machine(S, u, idx):
    topper = ['topper_r', 'topper_y', 'topper_c'][idx % 3]
    scr = f'screen_{idx % 4}'
    W = 0.62
    p0, p1 = (0.47, 1.08), (0.40, 1.55)  # the slanted screen face in (v, z)
    tilt = math.atan2(p0[0] - p1[0], p1[1] - p0[1])  # how far it leans back
    L = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
    mid = ((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)
    with S.at(u, 0.0, FLOOR):
        S.col(['#6a0f1e', '#0d4630', '#14214a'][idx % 3])
        ext(S, 'lacquer', SLOT, -W / 2, W / 2)
        S.col('#ffffff')
        # gilded trim: plinth band, deck edge and side strips
        S.box('gilt', W + 0.02, 0.04, 0.03, (0, 0.6, 0.09), bevel=0.006)
        S.box('gilt', W + 0.01, 0.08, 0.03, (0, 0.63, 1.0), bevel=0.006)
        for su in (-1, 1):
            S.box('gilt', 0.025, 0.04, 0.84, (su * (W / 2 + 0.003), 0.54, 0.54), bevel=0.005)
        # reels behind glass on the slanted face, in a gilded bezel
        with S.at(0, 0, 0):
            S.push(trans(0, mid[0], mid[1]) @ Matrix.Rotation(tilt, 4, 'X'))
            sw, sh = 0.46, L - 0.04
            # local frame: x = u, y = out of the face (+v), z = up the face
            S.emit(scr, [(-sw / 2, 0.004, -sh / 2), (-sw / 2, 0.004, sh / 2), (sw / 2, 0.004, sh / 2), (sw / 2, 0.004, -sh / 2)], [(0, 1, 2, 3)],
                   uvs=[[(1, 0), (1, 0.25), (0, 0.25), (0, 0)]], smooth=False)
            S.emit('glass', [(-sw / 2, 0.014, -sh / 2), (-sw / 2, 0.014, sh / 2), (sw / 2, 0.014, sh / 2), (sw / 2, 0.014, -sh / 2)], [(0, 1, 2, 3)], smooth=False)
            for sz in (-1, 1):
                S.box('gilt', sw + 0.07, 0.03, 0.035, (0, 0.012, sz * (sh / 2 + 0.012)), bevel=0.006)
            for su in (-1, 1):
                S.box('gilt', 0.035, 0.03, sh + 0.06, (su * (sw / 2 + 0.012), 0.012, 0), bevel=0.006)
            for k in (-1, 0, 1):  # reel dividers
                if k:
                    S.box('black_metal', 0.008, 0.012, sh, (k * sw / 6 + 0.0, 0.016, 0))
            S.pop()
        # buttons on the deck, coin tray, pay plate and lever
        for k in range(5):
            S.cyl('topper_r' if k in (0, 4) else 'cream', 0.018, 0.012, (-0.18 + k * 0.09, 0.58, 1.025), seg=10)
        S.box('cream', 0.3, 0.012, 0.09, (0, 0.545, 0.78), bevel=0.003)
        S.box('gilt', 0.32, 0.016, 0.11, (0, 0.538, 0.78), bevel=0.004)
        S.box('black_metal', 0.26, 0.08, 0.14, (0, 0.55, 0.38), bevel=0.012)
        S.box('brass', 0.3, 0.02, 0.18, (0, 0.575, 0.38), bevel=0.004)
        S.box('black_metal', 0.22, 0.03, 0.09, (0, 0.55, 0.38), bevel=0.01)
        S.tube('brass', [(W / 2 + 0.01, 0.35, 0.7), (W / 2 + 0.07, 0.35, 0.95), (W / 2 + 0.09, 0.35, 1.25), (W / 2 + 0.07, 0.35, 1.45)], 0.013, seg=8)
        S.col('#a0101e')
        S.sphere('lacquer', 0.045, (W / 2 + 0.07, 0.35, 1.5), seg=12, rings=8)
        S.col('#ffffff')
        # the topper: a lit sign box with a stepped crest and a marquee of bulbs
        S.box('gilt', 0.5, 0.2, 0.03, (0, 0.22, 1.8), bevel=0.006)
        S.box(topper, 0.46, 0.04, 0.2, (0, 0.33, 1.93), bevel=0.0)
        S.box('gilt', 0.5, 0.08, 0.025, (0, 0.31, 2.05), bevel=0.006)
        S.box('gilt', 0.34, 0.08, 0.03, (0, 0.28, 2.085), bevel=0.006)
        S.box('gilt', 0.18, 0.08, 0.03, (0, 0.26, 2.115), bevel=0.006)
        for k in range(7):
            S.sphere('bulb_warm', 0.012, (-0.21 + k * 0.07, 0.34, 2.065), seg=6, rings=4)


def slots(S):
    with wall(S, 'W'):
        for k in range(7):
            u = -2.34 + k * 0.78
            slot_machine(S, u, k)
            stool(S, u, 0.98, seat=0.58, rot=0)
            S.empty(f'stool_slot_{k}', 'sit', (u, 0.98, FLOOR + 0.58), (0, -1, 0))
        neon_sign(S, 'jackpot', 0, 2.6, 2.3, 0.55)
        for su in (-1, 1):
            sconce(S, su * 3.75, 1.9)
            picture(S, su * 3.75, 1.2, 0.7, 0.9, 0 if su < 0 else 1)


# ---------------------------------------------------------------------------
# East: roulette, a card table and velvet ropes.
# ---------------------------------------------------------------------------

def rounded_rect(w, h, r, n=6):
    pts = []
    for (cx, cy, a0) in [(w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, PI / 2), (-w / 2 + r, -h / 2 + r, PI), (w / 2 - r, -h / 2 + r, 3 * PI / 2)]:
        for k in range(n + 1):
            a = a0 + PI / 2 * k / n
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def skirt_panels(S, L, Wd, zc, ph, top):
    """Raised panels round a table's apron: along both long sides and the two ends (table-local frame)."""
    n = int(L / 0.42)
    pw = (L - 0.2) / n - 0.05
    for k in range(n):
        u = -L / 2 + 0.1 + (k + 0.5) * (L - 0.2) / n
        for sg in (1, -1):
            S.push(trans(u, sg * (Wd / 2 - 0.05), zc) @ Matrix.Rotation(sg * -PI / 2, 4, 'X'))
            S.frustum('wood', pw, ph, pw - 0.1, ph - 0.1, 0.028)
            S.pop()
    for sg in (1, -1):
        S.push(trans(sg * (L / 2 - 0.05), 0, zc) @ rotz(sg * -PI / 2) @ Matrix.Rotation(-PI / 2, 4, 'X'))
        S.frustum('wood', Wd - 0.3, ph, Wd - 0.4, ph - 0.1, 0.028)
        S.pop()


def roulette(S, RS):
    """The roulette table in the east frame (u along the table, v out from the wall). The rotor goes in RS."""
    with S.at(0.4, 1.7, 0):
        L, Wd = 3.0, 1.15
        top = FLOOR + 0.9
        # plinth, apron with raised panels, table top
        S.box('wood', L - 0.1, Wd - 0.1, 0.12, (0, 0, FLOOR), base=True, bevel=0.012)
        S.box('wood', L - 0.2, Wd - 0.2, top - 0.12 - FLOOR - 0.1, (0, 0, FLOOR + 0.12), base=True, bevel=0.01)
        skirt_panels(S, L - 0.14, Wd - 0.14, (FLOOR + 0.14 + top - 0.14) / 2, top - FLOOR - 0.52, top)
        S.box('wood', L, Wd, 0.06, (0, 0, top - 0.1), base=True, bevel=0.012)
        S.box('brass', L - 0.05, Wd - 0.05, 0.012, (0, 0, top - 0.105), bevel=0.003)
        # betting layout, 2.1 x 0.84, with the wheel at the +u end. The cloth faces +z; in this frame a viewer
        # at the table sees u to the left, so the picture is turned to read from the players' side.
        cx0 = -0.35
        lw, lh = 2.1, 0.84
        z = top - 0.04 + 0.002
        a = (cx0 - lw / 2, -lh / 2, z)
        b = (cx0 + lw / 2, -lh / 2, z)
        c = (cx0 + lw / 2, lh / 2, z)
        d = (cx0 - lw / 2, lh / 2, z)
        # players stand at +v looking toward -v; the layout's top should be at their left (-u... mirrored frame)
        S.emit('baize', [a, b, c, d], [(0, 1, 2, 3)], uvs=[[(1, 0), (1, 1), (0, 1), (0, 0)]], smooth=False)
        S.box('felt', L - 0.16, Wd - 0.16, 0.002, (0, 0, top - 0.043), bevel=0)
        # wheel bowl at the +u end
        wx = L / 2 - 0.52
        S.lathe('wood', [(0.0, top - 0.04), (0.5, top - 0.04), (0.5, top + 0.07), (0.46, top + 0.1), (0.395, top + 0.095), (0.38, top + 0.05), (0.37, top + 0.035), (0.0, top + 0.035)], c=(wx, 0, 0), seg=40)
        S.lathe('brass', [(0.385, top + 0.062), (0.4, top + 0.062), (0.4, top + 0.1), (0.385, top + 0.1)], c=(wx, 0, 0), seg=40, cap=False)
        S.lathe('brass', [(0.5, top + 0.0), (0.51, top + 0.0), (0.51, top + 0.03), (0.5, top + 0.03)], c=(wx, 0, 0), seg=40, cap=False)
        # the padded rail
        loop = rounded_rect(L - 0.02, Wd - 0.02, 0.16)
        S.tube('leather', [(p[0], p[1], top + 0.0) for p in loop], 0.05, seg=12, closed=True)
        S.tube('brass', [(p[0] * 1.01, p[1] * 1.02, top - 0.1) for p in loop], 0.011, seg=6, closed=True)
        # chips and a marker on the layout, a drink and ashtray on the rail side
        r = random.Random(9)
        for k in range(9):
            chips(S, cx0 - 0.8 + r.random() * 1.5, -0.3 + r.random() * 0.6, z, r.randint(1, 5), ['chip_red', 'chip_black', 'chip_green'][k % 3])
        S.cyl('cream', 0.03, 0.012, (cx0 + 0.2, 0.1, z), seg=14)
        # players stand on the room side; the dealer between table and wall
        for k in range(4):
            S.empty(f'roulette_player_{k}', 'stand', (-0.9 + k * 0.6, Wd / 2 + 0.45, FLOOR), (0, -1, 0))
        S.empty('roulette_dealer', 'stand', (-0.4, -Wd / 2 - 0.45, FLOOR), (0, 1, 0))
        with RS.at(0, 0, 0):
            rotor(RS)
    return (0.4 + (L / 2 - 0.52), 1.7, top + 0.036)


def rotor(S):
    """The wheel: a turned wooden disc with a numbered pocket ring and a brass turret, built about its own axis."""
    S.lathe('rotor_wood', [(0.0, 0.0), (0.36, 0.0), (0.37, 0.02), (0.36, 0.03), (0.34, 0.045)], seg=40, cap=True)
    # numbered ring (top face, texture mapped as a disc)
    verts = []
    faces = []
    uvs = []
    seg = 40
    verts.append((0, 0, 0.046))
    for k in range(seg):
        a = 2 * PI * k / seg
        verts.append((0.34 * math.cos(a), 0.34 * math.sin(a), 0.046))
    for k in range(seg):
        k2 = (k + 1) % seg
        faces.append((0, 1 + k, 1 + k2))
        c = lambda a: (0.5 + 0.5 * math.cos(a) * 0.9444, 0.5 - 0.5 * math.sin(a) * 0.9444)
        a0, a1 = 2 * PI * k / seg, 2 * PI * k2 / seg
        # texture is read as if the plane were seen from above: u right, v up
        uvs.append([(0.5, 0.5), (0.5 + 0.5 * math.cos(a0) * 0.72, 0.5 + 0.5 * math.sin(a0) * 0.72), (0.5 + 0.5 * math.cos(a1) * 0.72, 0.5 + 0.5 * math.sin(a1) * 0.72)])
    S.emit('rotor_ring', verts, faces, uvs=uvs, smooth=False)
    S.lathe('rotor_brass', [(0.0, 0.046), (0.07, 0.05), (0.06, 0.07), (0.03, 0.1), (0.022, 0.18), (0.03, 0.2), (0.0, 0.21)], seg=20)
    for k in range(4):
        a = PI / 2 * k
        S.tube('rotor_brass', [(0.022 * math.cos(a), 0.022 * math.sin(a), 0.13), (0.1 * math.cos(a), 0.1 * math.sin(a), 0.085)], 0.006, seg=6)
        S.sphere('rotor_brass', 0.014, (0.1 * math.cos(a), 0.1 * math.sin(a), 0.085), seg=8, rings=5)


def card_table(S):
    """A small round blackjack table with three leather chairs, in the east frame."""
    with S.at(-2.75, 2.45, 0):
        top = FLOOR + 0.82
        R = 0.78
        S.lathe('wood', [(0.0, FLOOR), (0.3, FLOOR), (0.3, FLOOR + 0.03), (0.2, FLOOR + 0.08), (0.08, FLOOR + 0.2), (0.07, FLOOR + 0.6), (0.14, FLOOR + 0.72), (0.0, top - 0.08)], seg=24)
        S.cyl('wood', R, 0.06, (0, 0, top - 0.08), seg=40, r2=R)
        S.cyl('felt', R - 0.1, 0.004, (0, 0, top - 0.024), seg=40)
        S.tube('leather', [(R * math.cos(2 * PI * k / 40), R * math.sin(2 * PI * k / 40), top - 0.02) for k in range(40)], 0.045, seg=10, closed=True)
        S.tube('brass', [(R * 1.0 * math.cos(2 * PI * k / 40), R * math.sin(2 * PI * k / 40), top - 0.075) for k in range(40)], 0.012, seg=6, closed=True)
        chips(S, 0.1, 0.2, top - 0.02, 5, 'chip_red')
        chips(S, -0.2, 0.3, top - 0.02, 3, 'chip_black')
        for k in range(7):  # a dealt hand
            S.push(trans(-0.3 + k * 0.075, -0.1 + 0.02 * math.sin(k), top - 0.019) @ rotz(0.15 * (k - 3)))
            S.box('cream', 0.06, 0.09, 0.002, (0, 0, 0), bevel=0.0005)
            S.pop()
        for k in range(3):
            a = -PI / 2 + (k - 1) * 0.75 + PI
            ccx, ccy = math.cos(a) * 1.12, math.sin(a) * 1.12
            chair(S, ccx, ccy, a + PI)


def chair(S, x, y, rot):
    """A buttoned leather armchair (front faces local -x after rotation... faces the table)."""
    with S.at(x, y, FLOOR, rot):
        for sx in (-1, 1):
            for sy in (-1, 1):
                S.lathe('wood', [(0.0, 0), (0.025, 0), (0.03, 0.2), (0.022, 0.42)], c=(sx * 0.19, sy * 0.19, 0), seg=8)
        S.box('leather', 0.46, 0.46, 0.1, (0, 0, 0.42), bevel=0.03)
        S.box('wood', 0.5, 0.5, 0.04, (0, 0, 0.4), bevel=0.01)
        # back: curved sweep
        path = [(-0.23, 0.23 * math.sin(PI * (t / 10 - 0.5)) * 0 + 0.0 + 0.0, 0) for t in range(2)]
        pts = [(-0.23 - 0.04 * math.sin(PI * t / 8), -0.23 + 0.46 * t / 8, 0.0) for t in range(9)]
        S.box('leather', 0.07, 0.5, 0.42, (-0.235, 0, 0.7), bevel=0.025)
        S.box('wood', 0.04, 0.54, 0.08, (-0.255, 0, 0.93), bevel=0.01)
        for sy in (-1, 1):
            S.box('leather', 0.4, 0.05, 0.05, (0, sy * 0.25, 0.65), bevel=0.015)
            S.box('wood', 0.04, 0.04, 0.25, (0.16, sy * 0.25, 0.54), bevel=0.01)
            S.box('wood', 0.04, 0.04, 0.25, (-0.2, sy * 0.25, 0.54), bevel=0.01)


def ropes(S):
    """Brass posts and sagging velvet ropes in a line in front of the roulette players."""
    xs = [(-1.5, 3.05), (-0.5, 3.05), (0.5, 3.05), (1.5, 3.05)]
    for (u, v) in xs:
        with S.at(u, v, FLOOR):
            S.lathe('brass', [(0.0, 0), (0.17, 0), (0.17, 0.02), (0.13, 0.05), (0.04, 0.08), (0.022, 0.12), (0.022, 0.84), (0.04, 0.86), (0.04, 0.9), (0.03, 0.96), (0.0, 0.96)], seg=20)
            S.sphere('brass', 0.035, (0, 0, 0.99), seg=10, rings=6)
            S.tube('brass', [(0, 0, 0.8), (0.06, 0, 0.8)], 0.01, seg=6)
    for (a, b) in zip(xs[:-1], xs[1:]):
        # a rope hangs from post top to post top and sags in the middle
        path = [(a[0] + (b[0] - a[0]) * k / 16, a[1] + (b[1] - a[1]) * k / 16, FLOOR + 0.8 - 0.2 * (1 - (2 * k / 16 - 1) ** 2)) for k in range(17)]
        path = [(p[0], p[1], FLOOR + 0.6 + 0.2 * (2 * k / 16 - 1) ** 2) for k, p in enumerate(path)]
        S.tube('velvet', path, 0.02, seg=8)


def east(S, RS):
    with wall(S, 'E'):
        wheel = roulette(S, RS)
        card_table(S)
        ropes(S)
        neon_sign(S, 'highstakes', 0.2, 2.6, 2.5, 0.55)
        picture(S, 0.4, 1.55, 2.2, 0.55, 'wide')
        for su in (-1, 1):
            sconce(S, su * 3.75, 1.9)
            sconce(S, su * 2.45, 1.9)
            picture(S, su * 3.75, 1.2, 0.7, 0.9, 2 if su < 0 else 0)
        return wheel


# ---------------------------------------------------------------------------
# South: tufted booths, curtains, pictures and mirrors.
# ---------------------------------------------------------------------------

def booth(S, u):
    W = 1.8
    seat_z = FLOOR + 0.46
    with S.at(u, 0.0, 0):
        # carcase and base
        S.box('wood', W, 0.7, 0.28, (0, 0.38, FLOOR), base=True, bevel=0.015)
        # seat cushion with pillowed top
        sx, sy = 3, 3

        def pillow(cx, cy, w, d, z, h):
            def fn(a, b):
                x = cx + (a - 0.5) * w
                y = cy + (b - 0.5) * d
                bump = math.sin(math.pi * a) * math.sin(math.pi * b)
                return (x, y, z + h * (0.2 + 0.8 * bump))
            S.grid('leather', w, d, 6, 6, fn, uv=(0, 0, w, d), smooth=True)
        nseat = 3
        for k in range(nseat):
            cx = -W / 2 + 0.16 + (W - 0.32) * (k + 0.5) / nseat
            pillow(cx, 0.42, (W - 0.32) / nseat - 0.01, 0.62, seat_z - 0.14, 0.14)
        # tufted back: a lattice of pillows leaning slightly back, with brass buttons at the corners
        rows, cols = 4, 9
        bw = (W - 0.2) / cols
        bh = 0.82 / rows
        for j in range(rows):
            for i in range(cols):
                x0 = -W / 2 + 0.1 + i * bw
                z0 = seat_z + j * bh
                off = 0.5 if j % 2 else 0.0
                if j % 2 and i == cols - 1:
                    continue

                def fn(a, b, x0=x0, z0=z0, off=off):
                    x = x0 + off * bw + a * bw
                    z = z0 + b * bh
                    bump = math.sin(math.pi * a) * math.sin(math.pi * b)
                    return (x, 0.2 - 0.08 * (z - seat_z) / 0.82 + 0.035 * bump, z)
                # faces +y (into the room): the grid's normal is du x dv, so run u backwards
                S.grid('leather', bw, bh, 4, 4, lambda a, b, fn=fn: fn(1 - a, b), uv=(0, 0, bw, bh), smooth=True)
        for j in range(rows + 1):
            for i in range(cols + 1):
                if j % 2 and i == cols:
                    continue
                x = -W / 2 + 0.1 + i * bw + (0.5 * bw if j % 2 else 0)
                if x > W / 2 - 0.1 or x < -W / 2 + 0.1 - 1e-6:
                    continue
                z = seat_z + j * bh
                S.sphere('brass', 0.012, (x, 0.2 - 0.08 * (z - seat_z) / 0.82 - 0.004, z), seg=6, rings=4)
        S.box('wood', W, 0.12, 0.08, (0, 0.1, seat_z + 0.86), bevel=0.02)
        # rolled arms
        for sx_ in (-1, 1):
            ax = sx_ * (W / 2 - 0.06)
            S.box('leather', 0.12, 0.7, 0.3, (ax, 0.4, seat_z - 0.1), bevel=0.04)
            S.push(trans(ax, 0.4, seat_z + 0.08) @ Matrix.Rotation(PI / 2, 4, 'X'))
            S.cyl('leather', 0.075, 0.7, (0, 0, 0), seg=14, base=False)
            S.pop()
            S.sphere('brass', 0.015, (ax, 0.77, seat_z + 0.08), seg=6, rings=4)
        for k in range(3):
            S.empty(f'booth_seat_{u:+.1f}_{k}', 'sit', (-W / 2 + 0.35 + k * 0.55 + u * 0, 0.45, seat_z), (0, 1, 0))
        # little table with a lamp
    with S.at(u, 1.3, FLOOR):
        S.lathe('wood', [(0.0, 0), (0.17, 0), (0.17, 0.02), (0.05, 0.06), (0.04, 0.5), (0.2, 0.6), (0.3, 0.64), (0.3, 0.7), (0.0, 0.7)], seg=28)
        S.cyl('marble_dark', 0.3, 0.02, (0, 0, 0.68), seg=28)
        S.cyl('brass', 0.305, 0.012, (0, 0, 0.66), seg=28)
        table_lamp(S, -0.1, 0.08, 0.7)
        tray(S, 0.1, -0.08, 0.7)
        ashtray(S, 0.12, 0.14, 0.7)


def south(S):
    with wall(S, 'S'):
        for u in (-1.9, 0, 1.9):
            booth(S, u)
        picture(S, -1.9, 1.55, 0.9, 1.1, 0)
        picture(S, 1.9, 1.55, 0.9, 1.1, 2)
        mirror(S, 0, 1.45, 1.2, 1.7)
        neon_sign(S, 'allin', 0, 2.62, 1.9, 0.5)
        for su in (-1, 1):
            sconce(S, su * 2.55, 2.0)
            # heavy curtains in the side bays, pulled to the columns, under a swagged pelmet
            lo, hi = (-4.3, -3.15) if su < 0 else (3.15, 4.3)
            curtain(S, lo, 1, 0.55, FLOOR, 2.95, folds=5, tie=0.85)
            curtain(S, hi, -1, 0.55, FLOOR, 2.95, folds=5, tie=0.85)
            valance(S, lo, hi, 2.95)
            mirror(S, (lo + hi) / 2, 1.5, 0.5, 1.9)


# ---------------------------------------------------------------------------
# The card table (separate, unbaked): one scene of its own, built about the origin.
# ---------------------------------------------------------------------------

def table(T):
    """The card table at the game's size: 1.16 m square, top at z = -0.026. Felt itself is a separate plane in code."""
    TT = -0.026
    H = 0.58
    # padded rail: rounded square tube, outer edge at 0.58
    Rr = 0.028
    ax = H - Rr
    loop = rounded_rect(2 * ax, 2 * ax, 0.09, n=8)
    T.tube('t_leather', [(p[0], p[1], TT + 0.008) for p in loop], Rr, seg=14, closed=True)
    # stitching and buttons along the rail
    T.tube('t_stitch', [(p[0] * 1.0, p[1] * 1.0, TT + 0.008 + Rr * 0.98) for p in loop], 0.0022, seg=4, closed=True)
    for side in range(4):
        with T.at(0, 0, 0, side * PI / 2):
            n = 11
            for k in range(n):
                u = -ax + 0.1 + (2 * ax - 0.2) * k / (n - 1)
                T.sphere('t_brass', 0.0062, (u, ax + 0.0, TT + 0.008 + Rr * 0.92), seg=6, rings=4)
    # wooden racetrack (flush with the felt) between the rail and the felt, with brass cup holders
    rt_o = H - 2 * Rr + 0.003
    rt_i = 0.492
    outer = rounded_rect(2 * rt_o, 2 * rt_o, 0.07, n=6)
    inner = [(p[0] * rt_i / rt_o, p[1] * rt_i / rt_o) for p in rounded_rect(2 * rt_o, 2 * rt_o, 0.07 * rt_i / rt_o, n=6)]
    n = len(outer)
    verts = [(p[0], p[1], TT) for p in outer] + [(p[0], p[1], TT) for p in inner]
    faces = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    uvs = [[(outer[i][0], outer[i][1]), (outer[(i + 1) % n][0], outer[(i + 1) % n][1]), (inner[(i + 1) % n][0], inner[(i + 1) % n][1]), (inner[i][0], inner[i][1])] for i in range(n)]
    T.emit('t_wood', verts, [f[::-1] for f in faces], uvs=uvs, smooth=False)
    cupr = 0.0145
    for side in range(4):
        with T.at(0, 0, 0, side * PI / 2):
            for u in (-0.3, 0.3):
                y = (rt_o + rt_i) / 2 + 0.002
                T.cyl('t_dark', cupr * 0.8, 0.003, (u, y, TT + 0.0004), seg=18)
                T.lathe('t_brass', [(cupr * 0.8, TT + 0.0035), (cupr, TT + 0.0035), (cupr, TT + 0.0045), (cupr * 0.8, TT + 0.0045)], c=(u, y, 0), seg=18, cap=False)
    # apron, brass band, a moulded edge
    T.box('t_wood', 2 * H - 0.04, 2 * H - 0.04, 0.062, (0, 0, TT - 0.08), bevel=0.012)
    T.box('t_brass', 2 * H - 0.01, 2 * H - 0.01, 0.014, (0, 0, TT - 0.042), bevel=0.003)
    T.box('t_wood', 2 * H - 0.07, 2 * H - 0.07, 0.03, (0, 0, TT - 0.13), bevel=0.008)
    # carved pedestal: a turned column with fluting rings, on a stepped foot
    prof = [(0.0, FLOOR + 0.0), (0.44, FLOOR + 0.0), (0.44, FLOOR + 0.016), (0.4, FLOOR + 0.04), (0.38, FLOOR + 0.06), (0.22, FLOOR + 0.09), (0.16, FLOOR + 0.12),
            (0.17, FLOOR + 0.16), (0.12, FLOOR + 0.22), (0.095, FLOOR + 0.3), (0.12, FLOOR + 0.36), (0.09, FLOOR + 0.42), (0.1, FLOOR + 0.5), (0.145, FLOOR + 0.55),
            (0.15, FLOOR + 0.6), (0.17, FLOOR + 0.64), (0.19, FLOOR + 0.68), (0.2, FLOOR + 0.72), (0.18, FLOOR + 0.74), (0, FLOOR + 0.74)]
    T.lathe('t_wood', prof, seg=40)
    T.lathe('t_brass', [(0.18, FLOOR + 0.08), (0.185, FLOOR + 0.08), (0.185, FLOOR + 0.09), (0.18, FLOOR + 0.09)], seg=40, cap=False)
    T.lathe('t_brass', [(0.447, FLOOR), (0.447, FLOOR + 0.016), (0.44, FLOOR + 0.016)][::-1], seg=48, cap=False)
    # base slab under the felt (so the table is solid)
    T.box('t_baize', 2 * H - 0.05, 2 * H - 0.05, 0.03, (0, 0, TT - 0.016))
