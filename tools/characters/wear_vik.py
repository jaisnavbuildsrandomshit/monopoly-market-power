"""Dr. Vik Ohm's evening: a teal corduroy jacket with leather on its elbows, singed here and there; a cream linen shirt; a tie
that hangs crooked, with a circuit worked on it in gold; too many pens in one pocket and springs in the other; round brass
glasses and a ring full of tools."""
import numpy as np

import needle
import footwear as FW
import outfits as OF
import solve as S
import trims as T
import wear_common as WC
from cloth import Cloth, soft
from parts import Part, ellipsoid, lathe, spline, tube
from sew import Garment

HEM, CUFF, BUTTON = 2.10, 1.74, 3.42
opening = lambda y: np.interp(y, [2.1, 2.7, BUTTON, 4.1, 4.8, 5.3, 5.6], [0.26, 0.10, 0.03, 0.20, 0.36, 0.50, 0.58])
DOWN = np.array([0, -1.0, 0])


def build(body, rng):
    mo = S.Motion(body)
    nm = body.names
    J = WC.coat(body, mo, opening, hem=HEM, cuff=CUFF, ease=(0.50, 0.52), pads=0.22, stiff=22.0, bend=2.2, shrink=-0.05, over=0.40)
    J = T.true_edges(J, 6, 3).subdivide(1)
    tree = J.tree()
    axis = body.seat.P['head'] - body.seat.P['neck_01']
    coat = Garment.of(J, 'coat', 'main', 0.10, 0.5, calm=9)
    coat.work = burns(J)
    parts = [coat.part()]

    # Collar and lapels in one piece: the notch is where it draws in.
    P, N, n, w = T.run(J, lambda n: (n[:, 1] > BUTTON - 0.06) & (np.abs(n[:, 0]) < 1.6), 220)
    if n[30, 0] < 0:
        P, N, n, w = P[::-1], N[::-1], n[::-1], w[::-1]
    y = n[:, 1]
    front = n[:, 2] > 0.1
    at = np.linspace(0, 1, 220)
    wide = np.where(front, np.interp(y, [BUTTON - 0.06, 3.6, 4.2, 4.72, 4.86, 4.93, 5.00, 5.10, 5.3], [0.25, 0.95, 1.95, 2.75, 2.80, 1.15, 1.35, 2.25, 2.25]), 2.25)
    peak = np.where(front, np.interp(y, [4.2, 4.80, 4.90, 4.96, 5.06, 5.25], [0, 0.55, 0.0, 0.0, -0.40, 0]), 0) * np.where(np.arange(220) < 110, 1, -1)
    neck = soft(4.95, 5.35, y)
    lap = T.revers(P, N, w, nm, axis, lambda u: 0.12 + 1.25 * float(np.interp(u, at, neck)), lambda u: float(np.interp(u, at, wide)), tree, 'lapel', 'lapel', 0.24, 0.32, 0.06, 11, lambda u: float(np.interp(u, at, peak)))
    parts.append(T.quarter(lap).part())

    # One button is brass; the other got lost and was replaced by a small cog.
    for by, kind in ((BUTTON - 0.10, 'button'), (2.86, 'cog')):
        Q, QN, qw = T.follow(J, [(-0.16, by + 0.02), (-0.16, by), (-0.16, by - 0.02)], 3, 0)
        parts += cog(Q[1] + QN[1] * 0.10, QN[1], qw[1], 0.46, nm) if kind == 'cog' else [T.button(Q[1], QN[1], qw[1], 0.46, 'brass', nm)]

    # Leather on the elbows.
    for sd in (1, -1):
        parts.append(T.patch(J, lambda c, sd=sd: np.where((c.armw() > 0.5) & (np.sign(c.n[:, 0]) == sd), 1 - np.hypot((c.arm()[0] - 1.00) / 0.19, np.arctan2(np.sin(c.arm()[1] - 2.75 * sd), np.cos(c.arm()[1] - 2.75 * sd)) / 0.80), -1), 'glove').part())

    # His left breast pocket holds everything that writes; the right one bulges with springs.
    pp = pocket(J, tree, [(0.70, 4.14), (0.99, 4.15), (1.28, 4.18)], 2.9, 0.44, nm)
    parts += pp[0] + pens(*pp[1], nm)
    pp = pocket(J, tree, [(-0.62, 3.62), (-0.95, 3.63), (-1.30, 3.67)], 3.0, 0.80, nm)
    parts += pp[0] + springs(*pp[1], nm)

    legs = WC.trousers(body, mo, 'trousers', 0.40, top=2.5)
    front = shirt(body, nm, axis, J)
    WC.under(front[:1], legs[0].garment_tree(), lambda y: soft(2.65, 2.35, y), 0.30)
    parts += front
    for side in ('l', 'r'):
        P, N, w, d = WC.wrist(J, body, side, 0.012, CUFF)
        parts.append(T.strap(P + d * 0.40 - N * 0.36, T.unit(N - d * 0.10), w, nm, 0.72, 0.13, 'second', 'cuff', True, -0.05, 0.03, 5).part())
        k = int(np.argmax(N @ T.unit((T.unit(np.cross(d, DOWN)[None])[0] * (1 if side == 'l' else -1) + [0, 0.6, 0])[None])[0]))
        parts.append(T.button(P[k] + d * 0.62 - N[k] * 0.18, N[k], w[k], 0.17, 'brass', nm))
    parts += glasses(body) + tool_ring(body) + OF.watch(body, 'l', 'brass')
    parts += WC.under(legs, tree, lambda y: soft(HEM - 0.15, HEM + 0.2, y)) + WC.belt(legs[0], 2.30, nm) + FW.shoes('vik', body, legs)
    keep = lambda n, q: (n[1] > 5.2 and abs(n[0]) < 1.0) or abs(n[0]) > 3.70
    return parts, keep


def burns(J):
    """Where sparks have landed: the edge of one sleeve, the shoulder, a few spots on the front."""
    s, ang = J.arm()
    a, n = J.armw(), J.n
    arm = lambda sd, at, turn: np.where((a > 0.5) & (np.sign(n[:, 0]) == sd), np.hypot((s - at) * 6, np.arctan2(np.sin(ang - turn), np.cos(ang - turn))), 99)
    body_ = lambda x, y: np.where((a < 0.4) & (n[:, 2] > 0.2), np.hypot(n[:, 0] - x, n[:, 1] - y), 99)
    out = []
    for d, r, dark in ((arm(1, 1.70, -0.9), 0.85, 0.10), (arm(1, 1.56, -0.5), 0.34, 0.30), (arm(1, 1.62, -1.5), 0.22, 0.35), (arm(-1, 1.45, 0.4), 0.42, 0.28), (arm(-1, 0.32, -0.6), 0.55, 0.30), (arm(-1, 0.42, -0.2), 0.20, 0.35),
                       (body_(-0.55, 4.62), 0.26, 0.35), (body_(0.72, 3.25), 0.60, 0.16), (body_(0.95, 3.05), 0.28, 0.30), (body_(-1.05, 2.75), 0.45, 0.25)):
        out.append((needle.burn, (int(np.argmin(d)), r, dark)))
    return out


def pocket(J, tree, mouth, deep, bulge, names):
    """A patch pocket hung from the line `mouth`, open and stuffed: it stands away from the jacket at the top. Returns its parts
    and where things can be put into it: the middle of the mouth, its normals, the weights."""
    P, N, w = T.follow(J, mouth, 25, 3)
    N = T.unit(np.repeat(N.mean(0)[None], 25, 0) * 0.5 + N * 0.5)
    x = np.linspace(-1, 1, 25)
    t = np.linspace(0, 1, 15)
    side = T.unit((P[-1] - P[0])[None])[0]
    full = (1 - np.abs(x) ** 2.6)[:, None] * (0.92 * np.cos(t * 1.35) + 0.08)[None]
    round_ = np.clip(t - (1 - 0.16 * np.abs(x)[:, None] ** 6), 0, 1)
    M = P[:, None] + DOWN * (deep * (t[None] - round_))[..., None] - side * (0.10 * deep * 0.3 * x[:, None] * t[None] ** 6)[..., None]
    M = T.lay(M, [tree], 0.10)
    M = M + N[:, None] * (0.03 + bulge * full)[..., None]
    out = [T._two_sided('pocket', 'main', M, w, names, 0.13).part()]
    # Its hem along the mouth.
    out.append(T.strap(M[:, 1], N, w, names, 0.20, 0.07, 'main', 'band', False, 0.02, 0.02, 5).part())
    return out, (P, N, w, M[:, 0])


def lay_in(v, p, up, n):
    """Puts something that stands along y (front towards +z) where p is, along `up`, facing n."""
    x = T.unit(np.cross(up, n)[None])[0]
    return p + v @ np.stack([x, up, np.cross(x, up)])


def pens(P, N, w, M, names):
    """Three pens, a pencil that has been chewed and the screwdriver he is looking for."""
    out = []
    side = T.unit((P[-1] - P[0])[None])[0]
    n = T.unit(N.mean(0)[None])[0]
    kinds = ('screwdriver', 'red', 'black', 'pencil', 'blue')
    for j, (kind, x, tall, lean, deep) in enumerate(zip(kinds, (0.12, 0.32, 0.50, 0.68, 0.87), (2.1, 1.25, 1.70, 1.45, 1.05), (-0.20, -0.06, 0.05, 0.12, 0.24), (0.5, 0.62, 0.45, 0.6, 0.5))):
        i = int(round(x * 24))
        p = P[i] * (1 - deep) + M[i] * deep
        up = T.unit((-DOWN + side * lean + n * 0.10)[None])[0]
        put = lambda prof, mat, m=9, name='pen', **kw: out.append(_pen(prof, mat, p, up, n, w[i], names, m, name, **kw))
        if kind == 'screwdriver':
            put([(0.12, -2.0), (0.12, 0.15), (0.16, 0.25), (0.235, 0.38), (0.255, 0.60), (0.215, 0.82), (0.25, 1.10), (0.25, tall - 0.30), (0.19, tall - 0.08), (0.001, tall)], 'amber', 12, smooth=False)
        elif kind == 'pencil':
            put([(0.115, -2.0), (0.115, tall - 0.42)], 'pencil', 6, smooth=False)
            put([(0.125, tall - 0.44), (0.135, tall - 0.36), (0.125, tall - 0.28), (0.135, tall - 0.22)], 'brass', 9)
            put([(0.115, tall - 0.24), (0.11, tall - 0.05), (0.06, tall), (0.001, tall + 0.01)], 'rubber', 9)
        else:
            put([(0.125, -2.0), (0.135, 0.0), (0.145, tall - 0.55)], {'red': 'ruby_ink', 'black': 'enamel', 'blue': 'blue_ink'}[kind], 9)
            put([(0.150, tall - 0.56), (0.158, tall - 0.50), (0.150, tall - 0.44)], 'brass', 9)
            put([(0.145, tall - 0.44), (0.125, tall - 0.05), (0.08, tall), (0.001, tall + 0.01)], 'enamel' if kind != 'black' else 'gold', 9)
            q = p + n * 0.19 + up * (tall - 0.95)
            out.append(T.cord(np.array([q + up * 0.62 - n * 0.06, q + up * 0.60, q + up * 0.1, q - n * 0.03]), np.repeat(w[i][None], 4, 0), 0.038, 'brass', 'clip', 5, False, names, 0.4))
    return out


def _pen(prof, mat, p, up, n, w, names, m, name, smooth=True):
    v, f, uv = lathe(prof, m)
    q = Part(name, lay_in(v, p, up, n), [z[::-1] for z in f], mat, uv, w=np.repeat(w[None], len(v), 0), smooth=smooth)
    q.bones = names
    return q


def coil(p, up, n, long, r, wire, turns, bend, w, names, mat='steel'):
    """A coil spring from p along `up`, bent over towards `bend` (a vector)."""
    x = T.unit(np.cross(up, n)[None])[0]
    z = np.cross(x, up)

    def path(per):
        m = int(turns * per)
        t = np.linspace(0, 1, m + 1)
        a = t * turns * 2 * np.pi
        tight = soft(0.0, 0.10, t) * soft(1.0, 0.90, t)  # closed at both ends
        s = np.cumsum(0.35 + tight)
        s = (s - s[0]) / (s[-1] - s[0])
        rr = r * (1 - 0.25 * soft(0.93, 1.0, t))
        return p + np.outer(s * long, up) + np.outer(s ** 2, bend) + np.outer(np.cos(a) * rr, x) + np.outer(np.sin(a) * rr, z)

    def make(per, sides, wire):
        Q = path(per)
        v, f, uv = tube(Q, wire, sides)
        q = Part('spring', v, f, mat, uv, w=np.repeat(w[None], len(v), 0))
        q.bones = names
        return q
    q = make(11, 5, wire)
    core = tube(np.array([p, p + up * long * 0.5 + bend * 0.25, p + up * long + bend]), r, 5)
    mini = Part('spring', core[0], core[1], mat, core[2], w=np.repeat(w[None], len(core[0]), 0))
    mini.bones = names
    q.lod = {'.lite': make(6, 3, wire * 1.25), '.mini': mini}
    return q


def springs(P, N, w, M, names):
    side = T.unit((P[-1] - P[0])[None])[0]
    n = T.unit(N.mean(0)[None])[0]
    out = []
    for x, long, r, turns, lean, bend, mat in ((0.22, 2.5, 0.30, 9, 0.34, 0.75, 'steel'), (0.50, 1.9, 0.23, 9, -0.04, -0.15, 'brass'), (0.74, 2.9, 0.34, 8, -0.22, -0.95, 'steel')):
        i = int(round(x * 24))
        p = P[i] * 0.45 + M[i] * 0.55 + DOWN * 0.7
        up = T.unit((-DOWN + side * lean + n * 0.16)[None])[0]
        out.append(coil(p, up, n, long, r, 0.062, turns, side * bend * 0.8 + n * abs(bend) * 0.35, w[i], names, mat))
    return out


def cog(p, n, w, r, names):
    """A small brass gear wheel, sewn on where a button should be."""
    m = 10
    a = np.linspace(0, 2 * np.pi, m * 4, endpoint=False)
    rr = np.where(np.arange(m * 4) % 4 < 2, r, r * 0.80)
    ring = np.stack([np.cos(a), np.sin(a)], 1)
    rows = [(rr, 0.02), (rr, 0.15), (np.full(m * 4, r * 0.62), 0.17), (np.full(m * 4, r * 0.56), 0.10), (np.full(m * 4, r * 0.24), 0.10), (np.full(m * 4, r * 0.20), 0.19), (np.full(m * 4, 0.02), 0.19)]
    v = np.concatenate([np.concatenate([ring * q[:, None], np.full((m * 4, 1), z)], 1) for q, z in rows])
    k = m * 4
    f = [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for i in range(len(rows) - 1) for j in range(k)]
    q = Part('cog', OF.place(v, p, n, 0.2), f, 'brass', np.zeros((len(v), 2)), w=np.repeat(w[None], len(v), 0), smooth=False)
    q.bones = names
    return [q]


def shirt(body, names, axis, J):
    """What shows of the shirt: its front, a collar with soft points, and the tie."""
    c = Cloth.of(body, OF.top_region(), 'helper-tights')
    c = c.clip(lambda c: np.minimum.reduce([OF.neck(c, 5.86, 0.5, 0.40), 1.02 - np.abs(c.n[:, 0]), c.n[:, 2] - 0.05, c.n[:, 1] - 1.8, 0.4 - c.armw()])).subdivide(2)
    c.push(0.20).relax(14, 0.5)
    OF.smooth_front(c, 1.0, body.surface, 0.18, OF.shell(body, 2.6, 4.75))
    c.outside(body.surface, 0.16)
    tree = c.tree()
    parts = [Garment.of(c, 'shirt', 'second', 0.08, 0.3, calm=6).part()]
    line, lw = WC.throat(body, 0.75, 0.75, 0.26, 96)
    line, lw = np.concatenate([line, line[:1]])[2:-2], np.concatenate([lw, lw[:1]])[2:-2]
    e = lambda u: min(u, 1 - u)
    parts.append(T.collar(line, lw, names, axis, lambda u: np.interp(e(u), [0, 0.08, 0.25, 0.5], [0.85, 1.05, 1.40, 1.60]), lambda u: np.interp(e(u), [0, 0.04, 0.12, 0.25, 0.5], [2.45, 2.40, 1.95, 1.80, 1.85]), [tree, body.surface], 'second', 'collar', 0.16, 0.28, 0.17,
                          lambda u: (-1 if u < 0.5 else 1) * -0.30 * soft(0.12, 0.0, e(u)), 0.14, 10, 0.34, lambda u: 0.70 * soft(0.16, 0.0, e(u))).part())
    parts += tie(line, c, tree, names, axis)
    return parts


def tie(line, c, tree, names, axis):
    """Tied in a hurry: the knot sits askew under the collar, the blade swings off to one side."""
    P, N, w = T.follow(c, [(0.02, 5.56), (0.07, 5.05), (0.16, 4.3), (0.17, 3.5), (0.08, 2.75)], 50, 6)
    top = (line[0] + line[-1]) / 2
    n0 = T.unit((T.unit(N[:4].mean(0)[None])[0] + [0, 0.25, 0])[None])[0]
    P = P + N * 0.36
    # The blade comes out of the knot.
    A = np.concatenate([P, N, w], 1)
    A = T.resample(np.concatenate([[np.concatenate([top + n0 * 0.42 + DOWN * 0.7, n0, w[0]])], A]), 50)
    P, N, w = T.smooth_open(A[:, :3], 3), T.unit(A[:, 3:6]), A[:, 6:]
    m = len(P)
    t = np.linspace(0, 1, m)
    side = T.unit(np.cross(N, T.unit(np.gradient(P, axis=0))))
    x = np.linspace(-1, 1, 13)
    half = np.interp(t, [0, 0.12, 0.6, 1.0], [0.50, 0.66, 1.05, 1.18])
    dent = 0.16 * np.exp(-(x / 0.30) ** 2)[None] * soft(0.45, 0.0, t)[:, None]
    roll = 0.13 * (1 - x[None] ** 2) + 0.22 * np.sin(t * 4.2 + 0.5)[:, None] * x[None] * soft(0.1, 0.5, t)[:, None]
    M = P[:, None] + side[:, None] * (half[:, None] * x[None])[..., None] + N[:, None] * (roll - dent)[..., None]
    M = T.lay(M, [tree], 0.16)
    blade = T._two_sided('tie', 'accent', M, w, names, 0.13)
    blade.work = [(needle.circuit, (13 * 2 * 8 + 5, 0.30, 0.044, 5))]
    out = [blade.part()]
    # The knot: a band drawn round and pulled to one side.
    down = T.unit((P[5] - top)[None])[0]
    lean = T.unit((down + side[4] * 0.26)[None])[0]
    sd = T.unit(np.cross(n0, lean)[None])[0]
    a = np.linspace(0, 2 * np.pi, 30, endpoint=False)
    sq = lambda q, p: np.sign(q) * np.abs(q) ** p
    rows = []
    for h in np.linspace(0, 1, 13):
        wide = np.interp(h, [0, 0.10, 0.45, 0.9, 1.0], [0.62, 0.86, 0.76, 0.52, 0.40])
        thick = np.interp(h, [0, 0.12, 0.5, 1.0], [0.30, 0.46, 0.47, 0.30])
        crease = 1 + 0.07 * np.cos(7 * (h * 1.6 + 0.10 * np.cos(a)))
        rows.append(top + n0 * 0.42 - lean * 0.25 + lean * h * 1.55 + sd * (0.12 * np.sin(h * 3)) + np.outer(sq(np.cos(a), 0.8) * wide * crease, sd) + np.outer(sq(np.sin(a), 0.9) * thick * crease, n0))
    knot = T.sheet('tie', 'accent', np.array(rows), np.repeat(w[:1], 13, 0), names, close=True)
    knot.work = [(needle.circuit, (30 * 6 + 7, 0.30, 0.040, 9))]
    out.append(knot.part())
    return out


def glasses(body, r=1.42):
    """Round brass rims with a little bridge and pads, side bars over the ears, and clear lenses."""
    eyes = [body.eye_ball(s)[0] for s in ('l', 'r')]
    R = body.eye_ball('l')[1]
    r = r * R
    front = min(body.anchor(0.0, 7.16)[2][2] - 0.05, *(e[2] - R * 1.12 for e in eyes))
    a = np.linspace(0, 2 * np.pi, 72, endpoint=False)
    head = body.vg['body']
    ear = [body.v[head[np.argmin(np.linalg.norm(body.neutral[head] - [k * 0.80, 7.30, 0.30], axis=1))]] for k in (1, -1)]
    one = np.zeros((1, len(body.names)))
    one[0, body.names.index('head')] = 1
    out, rings = [], []

    def wire(path, w, closed=False, name='frame', sides=8):
        p = T.cord(path, np.repeat(one, len(path), 0), w * R, 'brass', name, sides, closed, body.names, 0.22)
        p.bone = 'head'
        out.append(p)
        return p
    for e in eyes:
        side = np.sign(e[0])
        c = np.array([e[0] + side * 0.10 * R, e[1] - 0.05 * R, front])
        turn = side * 0.13
        d, x = np.array([np.sin(turn), 0.0, -np.cos(turn)]), np.array([np.cos(turn), 0.0, np.sin(turn)])
        wire(c + np.outer(np.cos(a), x) * r + np.outer(np.sin(a), [0, 1.0, 0]) * r, 0.135, True)
        t = np.linspace(0.001, 1, 4)
        G = np.stack([c + (np.outer(np.cos(a[::2]), x) + np.outer(np.sin(a[::2]), [0, 1.0, 0])) * r * k + d * 0.10 * R * (1 - k ** 2) for k in t])
        from parts import grid
        v, f, uv = grid(G, close_u=True)
        out.append(Part('lens', v, OF.faced(v, f, np.repeat(d[None], len(v), 0)), 'glass', np.stack([(v - c) @ x / r * 0.5 + 0.5, (v[:, 1] - c[1]) / r * 0.5 + 0.5], 1), bone='head'))
        rings.append((c, x, side))
        E = ear[0] if side == np.sign(ear[0][0]) else ear[1]
        hinge = c + x * side * r * 1.02 + [0, 0.20 * R, 0]
        path = spline([hinge, hinge + (E - hinge) * [0.75, 0.15, 0.30] + [side * 0.25, 0, 0], E + [side * 0.35, 0.10, 0], E + [side * 0.1, -0.7, 1.0]], 24)
        for i, q in enumerate(path[2:], 2):
            hit, nn, _, _ = body.surface.find_nearest(tuple(q))
            hit, nn = np.array(hit), np.array(nn)
            if (q - hit) @ nn < 0.16:
                path[i] = hit + nn * 0.16
        wire(T.smooth_open(path, 2), 0.105, sides=6)
        v, f, uv = ellipsoid((0, 0, 0), (0.17 * R, 0.17 * R, 0.12 * R), 8, 6)
        out.append(Part('hinge', v + hinge, f, 'brass', uv, bone='head'))
    (c0, x0, s0), (c1, x1, s1) = rings
    m0, m1 = c0 - x0 * s0 * r, c1 - x1 * s1 * r
    wire(spline([m0, (m0 + m1) / 2 + [0, 0.35 * R, -0.12 * R], m1], 14), 0.130)
    return out


def tool_ring(body):
    """A brass ring with three little tools folded out of it: a blade, a hook and a spanner."""
    out = OF.rings_on(body, [('r', 'index', None)], 'brass')
    a, b = body.seat.P['index_01_r'], body.seat.P['index_02_r']
    d = T.unit((b - a)[None])[0]
    band = out[0].v
    c = band.mean(0)
    r = np.linalg.norm((band - c) - np.outer((band - c) @ d, d), axis=1).max()
    up = T.unit((np.array([0, 1.0, 0]) - d * d[1])[None])[0]
    sd = np.cross(up, d)
    one = np.zeros((1, len(body.names)))
    one[0, body.names.index('index_01_r')] = 1
    v, f, uv = lathe([(0.001, 0.10), (0.16, 0.10), (0.19, 0.05), (0.19, 0.0)], 12)
    B = np.stack([v[:, 0], v[:, 2], v[:, 1]], 1)
    p0 = c + up * (r + 0.02)
    out.append(Part('hub', OF.place(B, p0, up), [q[::-1] for q in f], 'brass', uv, bone='index_01_r'))
    for ang, long, tip in ((0.25, 0.75, 'blade'), (1.05, 0.62, 'hook'), (-0.62, 0.66, 'fork')):
        e = d * np.cos(ang) + sd * np.sin(ang)
        q = p0 + up * 0.09
        pts = {'blade': [q, q + e * long * 0.7, q + e * long], 'hook': [q, q + e * long * 0.8, q + e * long + up * 0.12, q + e * long * 0.9 + up * 0.22], 'fork': [q, q + e * long * 0.75, q + e * long]}[tip]
        p = T.cord(np.array(pts), np.repeat(one, len(pts), 0), 0.050 if tip != 'blade' else 0.065, 'steel', 'tool', 5, False, body.names, 0.2)
        p.bone = 'index_01_r'
        out.append(p)
    return out
