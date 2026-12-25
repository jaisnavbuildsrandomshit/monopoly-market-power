"""Pieces that several of them wear: trousers creased by sitting, leather gloves."""
import numpy as np

import solve as S
import trims as T
from cloth import Cloth, soft
from sew import Garment


def side_line(y):
    """Where front and back meet, by height."""
    return np.interp(y, [2, 4, 5.4], [0.22, 0.10, -0.05])


def side_seams(c, back=(3, 3), front=(1, 2), middle=0.0):
    """Fronts 1 and 2 (they meet at `middle`), the back 3 (or 3 and 4, with a seam down the middle), sewn along clean lines."""
    c = c.split(lambda c: c.n[:, 2] - side_line(c.n[:, 1]), 1, 3)
    if front[0] != front[1]:
        c = c.split(lambda c: c.n[:, 0] - middle, 1, 2, lambda c: (c.n[:, 2] > 0.5) & (c.n[:, 1] < 5.0))
    mid = np.array([c.n[list(f)].mean(0) for f in c.f])
    fr = mid[:, 2] > side_line(mid[:, 1])
    c.tag = np.where(fr, np.where(mid[:, 0] > middle, *front), np.where(mid[:, 0] > 0, *back))
    return c


def legs(mid, arm):
    """Four panels: front and back of each leg."""
    front = mid[:, 2] > np.interp(mid[:, 1], [-7, -3.7, 0, 2], [-0.75, -0.35, 0.0, 0.2])
    return np.where(front, 1, 3) + (mid[:, 0] > 0)


def trousers(body, mo, mat='trousers', ease=0.42, top=1.95, hem=-7.15):
    """`hem`: how far down they go (neutral height); into boots they go only a little way."""
    c = S.standing(body, lambda n: (n[:, 1] < top + 0.6) & (n[:, 1] > -7.7) & (np.abs(n[:, 0]) < 2.1 + 0.9 * (n[:, 1] < 0.9))).label(legs)
    c = c.clip(lambda c: np.minimum.reduce([top - c.n[:, 1], c.n[:, 1] - hem, 0.45 - c.armw()]))
    c = c.split(lambda c: c.n[:, 2] - np.interp(c.n[:, 1], [-7, -3.7, 0, 2], [-0.75, -0.35, 0.0, 0.2]), 1, 3)
    c.tag = c.tag + np.array([int(c.n[list(f)][:, 0].mean() > 0) for f in c.f])
    c = T.true_edges(c.subdivide(1), 4, 2)
    y = c.n[:, 1]
    c.push(ease).relax(8, 0.5)
    c.outside(mo.surface(0.0), 0.16)
    pin = np.maximum.reduce([soft(1.0, 1.7, y), 0.6 * soft(hem + 0.55, hem + 0.05, y), 0.04 * np.ones(len(y))])
    out = S.sit(c, mo, pin, shrink=-0.05, bend=1.4, stiff=20.0, gravity=0.7, mass=0.3, thickness=0.12)
    out.tag = c.tag
    # In the lap the cloth is squeezed into more folds than it has points for: there it is smoothed to one soft valley.
    lap = soft(-1.1, -0.3, y) * soft(2.3, 1.7, y) * soft(-0.35, 0.15, c.n[:, 2])
    out.relax(26, 0.5, lap)
    out.outside(body.surface, 0.14)
    out.relax(4, 0.4, 0.3 + 0.7 * lap)
    out = out.subdivide(1)
    return [Garment.of(out, 'trousers', mat, 0.10, 0.4, calm=8, scale=0.5).part()]


def belt(trousers, y, names, mat='glove', metal='brass', half=0.50):
    """A leather belt round the trousers at the neutral height y, its buckle in front."""
    g = trousers.garment
    c = Cloth(g.v, g.f, np.stack([0 * g.grain, g.grain, 0 * g.grain], 1), g.w, names)
    P, N, w = T.ring_of(c, g.grain, y, n=64)
    band = T.strap(P, N, w, names, half, 0.15, mat, 'belt', True, 0.05, 0.05, over=[trousers.garment_tree()])
    k = int(np.argmin(P[:, 2]))
    p, n = P[k] + N[k] * 0.36, N[k]
    x = T.unit((P[(k + 1) % 64] - P[k - 1])[None])[0]
    u = np.cross(n, x)
    ring = np.array([(-1, -1), (0, -1.04), (1, -1), (1.04, 0), (1, 1), (0, 1.04), (-1, 1), (-1.04, 0)]) * [0.62, half * 1.32]
    one = np.repeat(w[k][None], 8, 0)
    frame = T.cord(p + ring[:, :1] * x + ring[:, 1:] * u, one, 0.10, metal, 'buckle', 6, True, names, 0.4)
    pin = T.cord(np.stack([p - x * 0.60, p + n * 0.05, p + x * 0.62]), one[:3], 0.07, metal, 'buckle', 5, False, names, 0.6)
    return [band.part(), frame, pin]


def under(parts, tree, where, deep=0.35):
    """What another garment (`tree`) covers stays beneath it, in its simpler versions too: `where(neutral height)` 0 … 1."""
    for p in parts:
        g = p.garment
        m = where(g.grain)
        for i in np.flatnonzero(m > 0.01):
            hit, n, _, d = tree.find_nearest(tuple(g.v[i]))
            if hit is None or d > 3:
                continue
            n = np.array(n)
            h = (g.v[i] - np.array(hit)) @ n
            if h > -deep * m[i]:
                g.v[i] -= n * (h + deep * m[i])
        p.v = g.v
    return parts


def along_fingers(body, v, w, side):
    """How far out along the first bone of its finger each point lies (0 the knuckle, 1 the next joint); -9 if it is no finger."""
    P, names, out = body.seat.P, body.names, np.full(len(v), -9.0)
    for f in ('thumb', 'index', 'middle', 'ring', 'pinky'):
        first = 2 if f == 'thumb' else 1
        a, b = P[f'{f}_0{first}_{side}'], P[f'{f}_0{first + 1}_{side}']
        mine = w[:, [names.index(f'{f}_0{i}_{side}') for i in range(first, 4)]].sum(1)
        t = ((v - a) @ (b - a)) / ((b - a) @ (b - a))
        out = np.where(mine > 0.5, t, out)
    return out


def knuckle_holes(body, c, side):
    """Above 0 on a driving glove, below in the round openings over its knuckles."""
    up = body.seat.control[f'hand{side.upper()}'] @ np.array([0, 0, 1.0])
    P, d = body.seat.P, np.full(len(c.v), 9.0)
    back = c.normals() @ up > 0.25
    across = T.unit((P[f'pinky_01_{side}'] - P[f'index_01_{side}'])[None])[0]
    for f, r in (('index', 0.40), ('middle', 0.42), ('ring', 0.40), ('pinky', 0.34)):
        a = P[f'{f}_01_{side}']
        on = T.unit((P[f'{f}_02_{side}'] - a)[None])[0]
        q = c.v - a - on * 0.10
        d = np.minimum(d, np.hypot(q @ across / (r * 0.86), q @ on / r) - 1)
    return np.where(back, d, 9.0)


def glove(body, side, top=0.52, mat='glove', gap=0.11, seed=2, wrinkles=1.0, hem=0.12, open_at=None, name='glove'):
    """A long glove: tight, with fine creases across the inside of the elbow and round the wrist. `open_at`: a driving glove, its
    fingers cut off that far along their first bone, with openings over the knuckles."""
    s_ = 1 if side == 'l' else -1  # the base mesh faces the other way
    c = Cloth.of(body, lambda n: (np.abs(n[:, 0]) > 1.9) & (np.sign(n[:, 0]) == s_), 'body').clip(lambda c: np.minimum(c.arm()[0] - top, 0.5 - c.restw())).subdivide(1)
    if open_at:
        c = c.clip(lambda c: open_at - along_fingers(body, c.v, c.w, side)).clip(lambda c: knuckle_holes(body, c, side))
    s, _ = c.arm()
    c.push(gap)
    c.outside(body.surface, gap * 0.8)
    c.push(0.05).relax(9, 0.55, soft(1.95, 2.1, s))  # no fingernails under leather
    c = T.true_edges(c.subdivide(1), 6, 3)
    s, ang = c.arm()
    a = body.seat.arms[side]
    E, W, Sh = a['elbow'], a['wrist'], body.seat.P[f'upperarm_{side}']
    inside = T.unit((T.unit((Sh - E)[None]) + T.unit((W - E)[None])))[0]
    r = np.random.default_rng(seed + (side == 'l'))
    ph = r.uniform(0, 6.28, 12)
    rel = T.unit(c.v - E)
    crook = soft(-0.35, 0.65, rel @ inside)
    # Creases run round the arm, never quite level, and die out towards the outside.
    wob = 0.10 * np.sin(ang * 1.0 + ph[0]) + 0.05 * np.sin(ang * 2 + ph[1])
    ridge = lambda x: (1 - np.abs(np.sin(x))) ** 1.6
    h = 0.17 * ridge((s + wob * 0.6) * 21 + ph[2]) * np.exp(-((s - 1.0) / 0.17) ** 2) * crook
    h += 0.030 * np.sin((s + wob * 1.5) * 26 + ph[3]) * np.exp(-((s - 1.84) / 0.10) ** 2) * np.sin(ang * 0.5 + ph[4]) ** 2
    h += 0.06 * ridge((s + wob * 1.4) * 17 + ph[5]) * np.exp(-((s - 0.70) / 0.14) ** 2) * (0.3 + 0.7 * np.sin(ang * 0.5 + ph[6]) ** 2)
    h += 0.045 * ridge((s * 9 + np.sin(ang + ph[7]) * 1.2 + ang * 0.8)) * np.exp(-((s - 1.42) / 0.22) ** 2) * np.sin(ang * 0.5 + ph[8]) ** 4
    c.push(h * wrinkles)
    c.relax(1, 0.4, (s < 1.95).astype(float))
    m = np.array([np.arctan2(np.sin(ang[list(f)]).mean(), np.cos(ang[list(f)]).mean()) for f in c.f])
    where = np.array([s[list(f)].mean() for f in c.f])
    c.tag = np.where(where < 1.90, (m > 0).astype(int), 2 + palm(c, body, side))
    N = c.normals()
    if open_at:
        L = [q for q in c.loops() if len(q) > 5]
        g = Garment.of(c, 'glove', mat, 0.05, 0.12, calm=3, loops=L, scale=0.8)
        g.quiet = CROSS
        return [g.part()], c
    L = max(c.loops(), key=len)
    g = Garment.of(c, name, mat, 0.08, 0.4, calm=5, loops=[L], scale=0.8)
    g.quiet = CROSS
    return [g.part(), T.cord(T.smooth_closed(c.v[L] + N[L] * 0.03, 8), c.w[L], hem, mat, 'hem', 8, True, body.names)], c


#: Forearm (0, 1) and hand (2, 3) are one piece of leather; they only lie apart on the sheet.
CROSS = {(0, 2), (0, 3), (1, 2), (1, 3)}


def palm(c, body, side):
    """Which faces of a hand look down: gloves are sewn along that line."""
    up = body.seat.control[f'hand{side.upper()}'] @ np.array([0, 0, 1.0])
    N = c.normals()
    return np.array([int(N[list(f)].mean(0) @ up < -0.15) for f in c.f])


def panelled(c, princess=None, middle=True):
    """Cuts a top into panels along clean lines, the way a tailor does: 1 and 2 the fronts (one piece if there is no seam in the
    `middle`), 3 the back, 4 and 5 the sleeves, 6 and 7 the strips on their inner side. `princess(y)`: where the side pieces
    11, 12 and 13 begin."""
    def arm(c):  # with the top of the sleeve, which turns less than the arm itself
        a, M = c.armw() + c.w[:, [i for i, k in enumerate(c.names) if k.startswith('armtw')]].sum(1), c.lap(pin_edges=False)
        for _ in range(3):
            a = M @ a
        return a - 0.5
    c = c.split(arm, 40, 30)
    c = c.split(lambda c: np.cos(c.arm()[1] - 1.70) - np.cos(1.0), 60, 40, among=[40])
    c = c.split(lambda c: c.n[:, 2] - side_line(c.n[:, 1]), 10, 30, among=[30])
    if princess:
        c = c.split(lambda c: np.abs(c.n[:, 0]) - princess(c.n[:, 1]), 110, 10, among=[10])
        c = c.split(lambda c: np.abs(c.n[:, 0]) - princess(c.n[:, 1]), 130, 30, among=[30])
    if middle:
        c = c.split(lambda c: c.n[:, 0], 11, 10, among=[10])
    x = np.array([c.n[list(f), 0].mean() for f in c.f])
    t = c.tag
    c.tag = np.select([t == 10, t == 11, t == 30, t == 40, t == 60, t == 110, t == 130], [2, 1, 3, np.where(x > 0, 4, 5), np.where(x > 0, 6, 7), np.where(x > 0, 11, 12), np.where(x > 0, 13, 14)])
    return c


def coat(body, mo, opening, hem=2.75, cuff=1.90, neck=(5.62, 0.9, 0.45), ease=(0.55, 0.60), pads=0.35, stiff=32.0, bend=5.0, shrink=-0.045, over=0.42, princess=None):
    """A jacket with sleeves, cut open in front (`opening(y)`: how far each front edge stands from the middle) or closed, solved
    while its wearer sits down. See `panelled` for its seams."""
    import outfits as OF
    front = lambda c: np.where((c.n[:, 2] > 0.25) & (c.armw() < 0.5), np.abs(c.n[:, 0]) - opening(c.n[:, 1]), 9) if opening else np.full(len(c.v), 9.0)
    c = S.standing(body, OF.top_region()).clip(lambda c: np.minimum.reduce([OF.neck(c, *neck), front(c), OF.hem(c, hem), OF.sleeve(c, cuff)]))
    c = T.true_edges(panelled(c, princess).subdivide(1), 5, 2).subdivide(1)
    s, _ = c.arm()
    a = c.armw()
    y = c.n[:, 1]
    c.push(ease[0] * (1 - soft(0.3, 0.7, a)) + ease[1] * soft(0.3, 0.7, a) * soft(-0.3, 0.3, s) * (1 - 0.30 * soft(1.2, 1.9, s)))
    if pads:  # a shoulder with a shape of its own
        d = np.linalg.norm((np.abs(c.n) - [1.45, 5.60, 0.10]) / [0.70, 0.45, 0.75], axis=1)
        c.v[:, 1] += pads * soft(1, 0, d)
        c.v[:, 0] += np.sign(c.v[:, 0]) * pads * 0.35 * soft(1, 0, d)
    c.relax(12, 0.5)
    OF.smooth_front(c, 0.6, mo.surface(0.0), over, OF.shell(body, 2.6, 4.75))
    c.outside(mo.surface(0.0), over)
    edge = np.maximum(soft(0.16, 0.0, front(c)) * (c.n[:, 2] > 0.25), 0)
    pin = np.maximum.reduce([soft(5.05, 5.40, y) * (1 - a), 0.75 * soft(hem + 0.25, hem, y) * (1 - a), 0.75 * soft(cuff - 0.10, cuff, s) * (a > 0.5), 0.55 * edge * (1 - a), 0.05 * np.ones(len(y))])
    out = S.sit(c, mo, pin, shrink=shrink, bend=bend, stiff=stiff, shear=stiff * 0.4, gravity=0.5, mass=0.4, thickness=0.30)
    out.tag = c.tag
    return OF.even(out, 24)


def throat(body, low=0.6, tilt=0.6, gap=0.2, n=90):
    """A ring round the neck itself, starting in front: `low` units above the neck's joint, `tilt` lower in front and higher
    behind. Points and weights."""
    J = body.seat.P['neck_01']
    up = T.unit((body.seat.P['head'] - J)[None])[0]
    fwd = T.unit((np.array([0, 0, -1.0]) + up * up[2])[None])[0]
    sd = np.cross(up, fwd)
    out = []
    for a in np.linspace(0, 2 * np.pi, n, endpoint=False):
        d = np.cos(a) * fwd + np.sin(a) * sd
        o = J + up * (low - tilt * np.cos(a))
        hit, _, _, _ = body.surface.ray_cast(tuple(o), tuple(d))
        out.append((np.array(hit) if hit is not None else o + d * 2.2) + d * gap)
    P = T.smooth_closed(np.array(out), 6)
    ids, ws = body.nearest(P)
    return P, body.skin_weights(ids, ws)


def wrist(c, body, side, at=0.02, cuff=1.90, n=60):
    """The line round the end of a sleeve: points, normals, weights."""
    sd = 1 if side == 'r' else -1
    s = np.where(c.armw() > 0.5, c.arm()[0], -9)
    P, N, w = T.ring_of(c, s, cuff - at, n=n, side=sd)
    d = T.unit((body.seat.P[f'hand_{side}'] - body.seat.P[f'lowerarm_{side}'])[None])[0]
    O = P - P.mean(0)
    return P, T.unit(O - np.outer(O @ d, d)), w, d
