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


def trousers(body, mo, mat='trousers', ease=0.42, top=1.95, crease=0.0, taper=0.0):
    c = S.standing(body, lambda n: (n[:, 1] < top + 0.6) & (n[:, 1] > -7.7) & (np.abs(n[:, 0]) < 2.1 + 0.9 * (n[:, 1] < 0.9))).label(legs)
    c = c.clip(lambda c: np.minimum.reduce([top - c.n[:, 1], c.n[:, 1] + 7.15, 0.45 - c.armw()]))
    c = c.split(lambda c: c.n[:, 2] - np.interp(c.n[:, 1], [-7, -3.7, 0, 2], [-0.75, -0.35, 0.0, 0.2]), 1, 3)
    c.tag = c.tag + np.array([int(c.n[list(f)][:, 0].mean() > 0) for f in c.f])
    c = T.true_edges(c.subdivide(1), 4, 2)
    y = c.n[:, 1]
    c.push(ease * (1 - taper * soft(-1.0, -6.5, y))).relax(8, 0.5)
    c.outside(mo.surface(0.0), 0.16)
    pin = np.maximum.reduce([soft(1.0, 1.7, y), 0.6 * soft(-6.6, -7.1, y), 0.04 * np.ones(len(y))])
    out = S.sit(c, mo, pin, shrink=-0.05, bend=1.4, stiff=20.0, gravity=0.7, mass=0.3, thickness=0.12)
    out.tag = c.tag
    out = out.subdivide(1)
    parts = [Garment.of(out, 'trousers', mat, 0.10, 0.4, calm=8, scale=0.5).part()]
    return parts


def shoes(body, mat='shoe'):
    import outfits as OF
    return OF.shoes(body, mat)


def glove(body, side, top=0.52, mat='glove', gap=0.11, seed=2, wrinkles=1.0, hem=0.12):
    """A long glove: tight, with fine creases across the inside of the elbow and round the wrist."""
    s_ = 1 if side == 'l' else -1  # the base mesh faces the other way
    c = Cloth.of(body, lambda n: (np.abs(n[:, 0]) > 1.9) & (np.sign(n[:, 0]) == s_), 'body').clip(lambda c: c.arm()[0] - top).subdivide(1)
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
    h += 0.07 * ridge((s + wob) * 33 + ph[3]) * np.exp(-((s - 1.86) / 0.13) ** 2) * (0.45 + 0.55 * np.sin(ang + ph[4]) ** 2)
    h += 0.06 * ridge((s + wob * 1.4) * 17 + ph[5]) * np.exp(-((s - 0.70) / 0.14) ** 2) * (0.3 + 0.7 * np.sin(ang * 0.5 + ph[6]) ** 2)
    h += 0.045 * ridge((s * 9 + np.sin(ang + ph[7]) * 1.2 + ang * 0.8)) * np.exp(-((s - 1.42) / 0.22) ** 2) * np.sin(ang * 0.5 + ph[8]) ** 4
    c.push(h * wrinkles)
    c.relax(1, 0.4, (s < 1.95).astype(float))
    m = np.array([np.arctan2(np.sin(ang[list(f)]).mean(), np.cos(ang[list(f)]).mean()) for f in c.f])
    where = np.array([s[list(f)].mean() for f in c.f])
    c.tag = np.where(where < 1.90, (m > 0).astype(int), 2 + palm(c, body, side))
    g = Garment.of(c, 'glove', mat, 0.08, 0.4, calm=5, loops=[max(c.loops(), key=len)], scale=0.8)
    L = max(c.loops(), key=len)
    N = c.normals()
    return [g.part(), T.cord(T.smooth_closed(c.v[L] + N[L] * 0.03, 8), c.w[L], hem, mat, 'hem', 8, True, body.names)], c


def palm(c, body, side):
    """Which faces of a hand look down: gloves are sewn along that line."""
    up = body.seat.control[f'hand{side.upper()}'] @ np.array([0, 0, 1.0])
    N = c.normals()
    return np.array([int(N[list(f)].mean(0) @ up < -0.15) for f in c.f])
