"""Zara's evening: a cropped flying jacket of cognac leather, worn at the elbows, zipped, patched and faced with deep cream
shearling; a petrol silk scarf loosely knotted over a charcoal ribbed top; driving gloves, a pilot's watch, small gold hoops."""
import numpy as np

import needle
import footwear as FW
import outfits as OF
import solve as S
import trims as T
import wear_common as WC
from cloth import Cloth, soft
from parts import Part, lathe
from sew import Garment

HEM, CUFF = 2.72, 1.86
opening = lambda y: np.interp(y, [2.6, 3.4, 4.3, 5.0, 5.6], [0.30, 0.36, 0.46, 0.56, 0.62])


def build(body, rng):
    mo = S.Motion(body)
    nm = body.names
    J = WC.coat(body, mo, opening, hem=HEM, cuff=CUFF, ease=(0.62, 0.62), pads=0.45, stiff=34.0, bend=4.0, shrink=-0.055)
    J = T.true_edges(J, 6, 3).subdivide(1)
    tree = J.tree()
    axis = body.seat.P['head'] - body.seat.P['neck_01']
    parts = [Garment.of(J, 'coat', 'main', 0.13, 0.5, calm=9).part()]

    # The fleece: a deep collar that runs on down both fronts.
    P, N, n, w = T.run(J, lambda n: (n[:, 1] > HEM + 0.10) & (np.abs(n[:, 0]) < 1.6), 150)
    if n[20, 0] < 0:
        P, N, n, w = P[::-1], N[::-1], n[::-1], w[::-1]
    at = np.linspace(0, 1, 150)
    neck = lambda u: float(np.interp(u, at, soft(4.95, 5.45, n[:, 1])))
    wide = T.smooth_open(np.interp(n[:, 1], [2.8, 3.2, 4.0, 4.6, 5.0, 5.3], [0.70, 1.05, 1.45, 2.0, 2.6, 3.0])[:, None], 6)[:, 0]
    fur = T.revers(P, N, w, nm, axis, lambda u: 0.20 + 1.45 * neck(u), lambda u: float(np.interp(u, at, wide)), tree, 'lapel', 'fleece', 0.90, 0.85, 0.08, 11)
    parts.append(T.lumpy(fur, 0.24, 0.85).part())

    # One slanting pocket, zipped shut.
    Z, ZN, zw = T.follow(J, [(-1.10, 3.98), (-1.22, 3.72), (-1.34, 3.44)], 24, 4)
    parts += T.zipper(Z + ZN * 0.02, ZN, zw, nm, 0.15, 0.12)

    # Worn elbows, patched in darker leather; a badge on the arm and one over the heart.
    s, ang = J.arm()
    a = J.armw()
    for sd in (1, -1):
        parts.append(T.patch(J, lambda c, sd=sd: np.where((c.armw() > 0.5) & (np.sign(c.n[:, 0]) == sd), 1 - np.hypot((c.arm()[0] - 1.02) / 0.17, np.arctan2(np.sin(c.arm()[1] - 2.75 * sd), np.cos(c.arm()[1] - 2.75 * sd)) / 0.72) ** 1.0, -1), 'glove').part())
    spot = lambda c: np.hypot((c.arm()[0] - 0.40) / 0.105, np.arctan2(np.sin(c.arm()[1] + 1.35), np.cos(c.arm()[1] + 1.35)) / 0.46)
    badge = T.patch(J, lambda c: np.where((c.armw() > 0.5) & (c.n[:, 0] < 0), 1 - spot(c), -1), 'second', 'badge', 0.10, 0.06)
    badge.work = [(needle.wings, (int(np.argmin(np.linalg.norm(badge.v - badge.v.mean(0), axis=1))), 0.78))]
    parts.append(badge.part())
    parts += wings(J, nm)

    # Knitted cuffs and waistband.
    for side in ('l', 'r'):
        P, N, w, d = WC.wrist(J, body, side, 0.012, CUFF)
        P = P + d * 0.42 - N * 0.10
        N = T.unit(N - d * 0.22)
        parts.append(T.strap(P, N, w, nm, 0.62, 0.16, 'accent', 'band', True, -0.16, 0.10, 7).part())
    P, N, n, w = T.run(J, lambda n: n[:, 1] < HEM + 0.12, 120)
    if len(P):
        parts.append(T.strap(T.smooth_open(P, 6) - np.array([0, 0.55, 0]), T.unit(T.smooth_open(N, 10)), w, nm, 0.85, 0.20, 'accent', 'band', False, -0.12, 0.10, 7).part())

    # The top, ribbed; the scarf over it.
    top = Cloth.of(body, OF.top_region(), 'helper-tights').clip(lambda c: np.minimum.reduce([OF.neck(c, 5.60, 0.7, 0.42), c.n[:, 1] - 1.7, np.where(c.n[:, 1] < 3.0, 9, 1.30 - np.abs(c.n[:, 0])), np.where(c.n[:, 1] < 3.0, 9, c.n[:, 2] + 0.1), 0.4 - c.armw()])).subdivide(2)
    top.push(0.16).relax(6, 0.5)
    top.outside(body.surface, 0.12)
    legs = WC.trousers(body, mo, 'trousers', 0.40, hem=FW.HEM['zara'])
    parts += WC.under([Garment.of(top, 'top', 'accent', 0.10, 0.3, calm=3).part()], legs[0].garment_tree(), lambda y: soft(2.15, 1.85, y), 0.25)
    parts += scarf(body, top, nm)

    for side in ('l', 'r'):
        parts += WC.glove(body, side, top=1.70, hem=0.09, wrinkles=0.8, open_at=0.66)[0]
    parts += OF.watch(body, 'l') + OF.earrings(body, 'hoop', L=2.6)
    parts += legs + WC.belt(legs[0], 1.78, nm) + FW.shoes('zara', body, legs)
    keep = lambda n, q: (n[1] > 5.2 and abs(n[0]) < 1.0) or (n[1] > 4.9 and abs(n[0]) < 0.7 and n[2] > 0.2)
    keep.also = np.zeros(len(body.v), bool)  # fingers and knuckles look out of the gloves
    for side in ('l', 'r'):
        t = WC.along_fingers(body, body.v, body.w, side)
        keep.also |= t > 0.30
    return parts, keep


def wings(J, names):
    """A pilot's wings in gold, pinned over the heart: a small boss with three feathers a side."""
    P, N, w = T.follow(J, [(0.86, 4.42), (1.12, 4.45), (1.38, 4.42)], 25, 3)
    out, up = [], np.array([0, 1.0, 0])
    c, n, wc = P[12], N[12], w[12]
    v, f, uv = lathe([(0.001, 0.26), (0.22, 0.24), (0.34, 0.15), (0.40, 0.02)], 14)
    out.append(Part('boss', OF.place(np.stack([v[:, 0], v[:, 2], v[:, 1]], 1), c + n * 0.10, n), [q[::-1] for q in f], 'gold', uv, w=np.repeat(wc[None], len(v), 0)))
    for sd in (1, -1):
        for k in range(3):
            i = np.clip(np.linspace(12 + sd * 1.5, 12 + sd * (11.5 - 1.6 * k), 8), 0, 24)
            line = np.stack([np.interp(i, np.arange(25), P[:, j]) for j in range(3)], 1) + n * 0.12 + up * (0.16 - 0.17 * k + 0.10 * np.sin(np.linspace(0, 1.6, 8)))[:, None]
            out.append(T.cord(line, np.repeat(wc[None], 8, 0), 0.085, 'gold', 'feather', 6, False, names, 0.4))
    for p in out:
        p.bones = names
    return out


def scarf(body, top, names):
    """Silk wound once round the neck in soft folds, tied in front a little to her left, its two ends falling over the top."""
    P, W = OF.neck_path(body, 0.55, 0.15, rx=0.60, n=96, gap=0.55, y0=5.45)
    P = T.smooth_closed(P, 10)
    c = P.mean(0)
    up = T.unit((body.seat.P['head'] - body.seat.P['neck_01'])[None])[0]
    Tn = T.unit(np.roll(P, -1, 0) - np.roll(P, 1, 0))
    O = T.unit(P - c - np.outer((P - c) @ up, up))
    a = np.linspace(0, 2 * np.pi, 34, endpoint=False)
    turn = np.linspace(0, 2 * np.pi, 96, endpoint=False)
    front = soft(0.2, -0.9, O[:, 2])
    fold = 1 + 0.17 * np.cos(4 * a[None] + 1.6 * np.sin(turn)[:, None] + 0.8 * np.sin(2 * turn + 1)[:, None]) + 0.07 * np.cos(7 * a[None] - 2.2 * turn[:, None])
    wide, tall = 0.62 + 0.26 * front, 1.05 + 0.30 * front
    ring = P[:, None] + O[:, None] * (np.cos(a)[None] * fold * wide[:, None])[..., None] + up * (np.sin(a)[None] * fold * tall[:, None] + 0.35 - 0.25 * front[:, None])[..., None]
    neck = body.surface
    ring = T.lay(ring, [neck], 0.10)
    ring = np.concatenate([ring, ring[:1]])
    loop = T.sheet('scarf', 'second', ring, np.concatenate([W, W[:1]]), names, close=True, calm=2)
    out = [loop.part()]
    # The knot, and two tails.
    k = int(np.argmin(P[:, 2] + 0.25 * P[:, 0]))
    at, n, w = P[k] + O[k] * 0.55 + up * 0.05, T.unit((O[k] + [0, -0.15, 0])[None])[0], W[k]
    side = T.unit(np.cross([0, 1.0, 0], n)[None])[0]
    # A band drawn over the loop and pulled tight: its pleats run round the knot.
    th = np.linspace(0.02, np.pi - 0.02, 29)
    tilt = side * 0.96 + np.cross(n, side) * 0.28
    G = np.stack([at + tilt * (np.cos(t) * 1.02) + (np.outer(np.cos(a), n) * 0.66 + np.outer(np.sin(a), np.cross(n, tilt)) * 0.92) * (np.sin(t) ** 0.55 * (1 + 0.085 * np.cos(11 * (t + 0.10 * np.sin(a)))))[:, None] for t in th])
    out.append(T.sheet('scarf', 'second', G, np.repeat(w[None], len(G), 0), names, close=True, calm=2).part())
    tree = top.tree()
    for sd, long, lean, lift in ((0.5, 9.2, -0.10, 0.30), (-0.7, 7.6, 0.16, 0.62)):
        m = 26
        t = np.linspace(0, 1, m)
        mid = at + side * (sd * 0.35 + lean * long * t ** 1.2 + 0.25 * np.sin(3.0 * t + sd))[:, None] - np.array([0, 1.0, 0]) * (-0.25 + long * t)[:, None] - n * (0.30 * (1 - soft(0.0, 0.12, t)))[:, None]
        half = 0.42 + 0.95 * soft(0.0, 0.55, t) * (1 - 0.10 * t)
        x = np.linspace(-1, 1, 19)
        pleat = 0.17 * np.cos(x[None] * 8.2 + 1.4 * t[:, None] + sd) * (1 - 0.45 * t[:, None])
        M = mid[:, None] + side * (half[:, None] * x[None])[..., None] + n * pleat[..., None]
        M = T.lay(M, [tree], lift + pleat * 0.8 + 0.12)
        for _ in range(3):
            M[1:-1] = M[1:-1] * 0.5 + (M[2:] + M[:-2]) * 0.25
        out.append(T._two_sided('scarf', 'second', M, np.repeat(w[None], m, 0), names, 0.08).part())
    return out
