"""Odile's evening: a gown of midnight-blue velvet with long narrow sleeves; frost embroidered on it in silver thread, growing in
ferns from neck and wrists and thinning out into single crystals; a tall standing collar lined in ice silk; two rows of
pearls; white gloves."""
import numpy as np
from scipy.spatial import cKDTree

import needle
import footwear as FW
import outfits as OF
import solve as S
import trims as T
import wear_common as WC
from cloth import soft
from parts import Part, ellipsoid, spline
from sew import Garment

CUFF, HEM = 1.80, 1.55
#: Half the width of the opening in front, by height.
gape = lambda y: np.interp(y, [4.86, 5.05, 5.30, 5.60], [0.0, 0.17, 0.40, 0.60])


#: Where the side pieces begin: from the armhole down over the bust into the waist.
princess = lambda y: np.interp(y, [1.7, 2.6, 3.2, 3.9, 4.5, 4.9, 5.2], [0.62, 0.47, 0.46, 0.56, 0.78, 1.10, 1.50])


def gown(body, mo):
    c = S.standing(body, OF.top_region())
    front = lambda c: np.where((c.n[:, 2] > 0.25) & (c.n[:, 1] > 4.80) & (c.armw() < 0.5), np.abs(c.n[:, 0]) - gape(c.n[:, 1]), 9)
    c = c.clip(lambda c: np.minimum.reduce([OF.neck(c, 5.62, 0.9, 0.45), front(c), OF.hem(c, HEM), OF.sleeve(c, CUFF)]))
    c = T.true_edges(WC.panelled(c, princess, middle=False).subdivide(1), 5, 2).subdivide(1)
    s, _ = c.arm()
    a, y = c.armw(), c.n[:, 1]
    # Close at the waist and down the arm; the sleeve head stands up a little.
    head = np.exp(-(s / 0.22) ** 2) * soft(0.25, 0.6, a)
    c.push(0.20 + 0.12 * soft(0.3, 0.7, a) + 0.42 * head)
    c.relax(10, 0.5)
    OF.smooth_front(c, 1.0, mo.surface(0.0), 0.16, OF.shell(body, 3.0, 4.75))
    c.outside(mo.surface(0.0), 0.16)
    pin = np.maximum.reduce([soft(4.7, 5.3, y) * (1 - a), 0.8 * soft(HEM + 0.4, HEM, y) * (1 - a), 0.7 * soft(CUFF - 0.08, CUFF, s) * (a > 0.5), 0.06 * np.ones(len(y))])
    out = S.sit(c, mo, pin, shrink=-0.035, bend=1.6, stiff=24.0, shear=7.0, gravity=0.45, mass=0.28, thickness=0.12)
    out.tag = c.tag
    return OF.even(out, 24)


def build(body, rng):
    mo = S.Motion(body)
    nm = body.names
    G = T.true_edges(gown(body, mo), 6, 3).subdivide(1)
    tree = G.tree()
    dress = Garment.of(G, 'gown', 'main', 0.09, 0.4, calm=8)
    parts = [dress.part(), skirt(body)]
    P, N, n, w = T.run(G, lambda n: (n[:, 1] > 4.78) & (np.abs(n[:, 0]) < 1.2) & (n[:, 1] > 4.0), 140)
    if n[20, 0] < 0:
        P, N, n, w = P[::-1], N[::-1], n[::-1], w[::-1]
    parts.append(T.cord(T.smooth_open(P, 4) + N * 0.05, w, 0.10, 'trim', 'edge', 7, False, nm))
    parts += collar(P, n, w, body, nm)
    down = T.unit(np.cross(N, T.unit(np.gradient(P, axis=0))))
    if down[len(P) // 2, 1] > 0:
        down = -down
    ends = [(P, down)]
    for side in ('l', 'r'):
        Q, O, cw, d = WC.wrist(G, body, side, 0.004, CUFF)
        ends.append((Q, np.repeat(-d[None], len(Q), 0)))
        parts.append(T.cord(Q + O * 0.06, cw, 0.12, 'trim', 'edge', 7, True, nm))
    dress.work = frost(G, ends)
    # Two rows of pearls, and a frost crystal where the neckline meets.
    ring, rw = OF.neck_path(body, 0.12, drop_back=0.0, gap=0.22, rx=0.52)
    for dy, r in ((1.55, 0.20), (1.05, 0.23)):
        parts.append(T.pearls(ring + [0, dy, 0], rw, r, 'pearl', nm))
    k = int(np.argmin(n[:, 1] + 9 * (np.abs(n[:, 0]) > 0.15)))
    parts += brooch(P[k] + N[k] * 0.22, T.unit((N[k] * [0.2, 1, 1])[None])[0], w[k], nm)
    for side in ('l', 'r'):
        parts += WC.glove(body, side, top=1.62, mat='glove', gap=0.07, hem=0.08, wrinkles=0.7, name='silk')[0]
    parts += OF.earrings(body, 'drop', 'gem', 2.8) + OF.rings_on(body, [('r', 'ring', 'gem'), ('l', 'index', 'gem')], gloved=True)
    parts += FW.shoes('odile', body)
    keep = lambda n, q: (n[1] > 5.2 and abs(n[0]) < 1.0) or (n[1] > 4.6 and n[2] > 0.2 and abs(n[0]) < gape(n[1]) + 0.22)
    return parts, keep


def scatter(points, amount, gap, seed):
    """Points picked at random, the more the higher `amount` (0 … 1), none closer to another than gap(amount)."""
    r = np.random.default_rng(seed)
    order = r.permutation(np.flatnonzero(r.random(len(points)) < amount))
    out = []
    for i in order:
        g = gap(amount[i])
        if all(np.linalg.norm(points[i] - points[j]) > (g + gap(amount[j])) / 2 for j in out):
            out.append(i)
    return np.array(out, int)


def frost(G, ends):
    """Ferns of hoar along the neck and the wrists (`ends`: lines of points and the way it grows from there), long and short in
    turn; beyond them single crystals, fewer and smaller the further they have blown."""
    r = np.random.default_rng(9)
    at = cKDTree(G.v)
    out, taken = [], []
    for j, (P, grow) in enumerate(ends):
        run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
        s, k = 0.25, 0
        while s < run[-1] - 0.2:
            i = int(np.searchsorted(run, s))
            long = (3.3, 1.5, 2.4, 1.2)[k % 4] * (1.0 if j == 0 else 1.15) * r.uniform(0.85, 1.12)
            a, b = at.query([P[i] + grow[i] * 0.10, P[i] + grow[i] * 1.5])[1]
            if a != b:
                out.append((needle.fern, (a, b, long, r.uniform(-0.10, 0.10), r.uniform(-0.35, 0.35), 0.042 + 0.006 * long, 0.36, int(r.integers(1 << 30)))))
                taken += [P[i] + grow[i] * x for x in np.arange(0, long, 0.4)]
            s += (0.66 if j == 0 else 0.58) * r.uniform(0.85, 1.15)
            k += 1
    far = cKDTree(np.array(taken)).query(G.v)[0]
    s, _ = G.arm()
    a, n = G.armw(), G.n
    much = np.clip(np.maximum(1.10 * np.exp(-far / 2.0), 0.03), 0, 1)
    pick = scatter(G.v, np.where(far > 0.75, np.clip(much * 0.9, 0.02, 1), 0), lambda x: 0.95 + 2.3 * (1 - x) ** 1.5, 5)
    for i in pick:
        z = (0.17 + 0.36 * much[i]) * r.uniform(0.7, 1.35)
        out.append((needle.crystal, (i, z, r.uniform(0, np.pi / 3), 0.030 + 0.012 * z, 6, 3 if z > 0.45 else 2 if z > 0.25 else 1)))
    # Fine snow between them.
    q = np.random.default_rng(3).permutation(len(much))
    q = q[np.random.default_rng(4).random(len(q)) < np.clip(0.0015 + 0.030 * np.exp(-far[q] / 3.2), 0, 1)][:2200]
    return out + [(needle.snow, (i, r.uniform(0.018, 0.042))) for i in q]


def skirt(body, hemline=1.0):
    """It lies over the lap and falls from the knees in deep, uneven folds."""
    P = body.seat.P
    hip, knee, foot = P['pelvis'], (P['calf_l'] + P['calf_r']) / 2, (P['foot_l'] + P['foot_r']) / 2
    kx = abs(P['calf_l'][0])
    m = 30
    k = np.linspace(0, 1, m)
    path = spline([hip + [0, 6.2, 0.6], hip + [0, 1.5, -1.0], hip + [0, 1.0, -6.0], knee + [0, 0.6, 3.5], knee + [0, -1.5, -2.6], knee + [0, -9, -2.2], [0, hemline, foot[2] - 1.7]], m)
    wx = np.interp(k, [0, 0.12, 0.3, 0.5, 0.65, 1], [4.6, 6.8, kx + 3.7, kx + 3.3, kx + 3.4, kx + 4.8])
    wz = np.interp(k, [0, 0.12, 0.3, 0.5, 0.65, 0.85, 1], [3.9, 4.9, 4.0, 3.5, 4.0, 5.8, 5.9])  # wide enough at the bottom to hide her heels
    along = T.unit(np.gradient(path, axis=0))
    X = np.array([1.0, 0, 0])
    a = np.linspace(0, 2 * np.pi, 168, endpoint=False)
    sq = lambda c: np.sign(c) * np.abs(c) ** 0.85
    up = np.cross(along, X)
    Q = path[:, None] + (sq(np.cos(a))[None] * wx[:, None])[..., None] * X + (sq(np.sin(a))[None] * wz[:, None])[..., None] * up[:, None]
    fold = np.cos(a * 15 + 1.7 * np.sin(a * 3 + 1)) * (0.65 + 0.35 * np.sin(a * 4 + 2))
    Q = Q + T.unit(Q - path[:, None]) * (fold[None] * soft(0.42, 0.9, k)[:, None] * 0.75)[..., None]
    v = Q.reshape(-1, 3)
    w = body.skin_weights(*body.nearest(v))
    # The lap follows both thighs evenly, so that the skirt never tears between the knees.
    for q in ('thigh', 'calf', 'foot', 'ball'):
        l, r = body.names.index(f'{q}_l'), body.names.index(f'{q}_r')
        s, t = w[:, l] + w[:, r], soft(-5, 5, v[:, 0])
        w[:, r], w[:, l] = s * t, s * (1 - t)
    return T.sheet('skirt', 'trousers', Q, w, body.names, close=True, calm=6, scale=0.5).part()


def collar(P, n, w, body, names):
    """It rises from the neckline behind the head like a sheet of ice: velvet without, ice silk within, a silver edge."""
    i = np.nonzero(n[:, 1] > 5.16)[0]
    Q = T.resample(np.concatenate([P, w], 1)[i[0]:i[-1] + 1], 90)
    v, w = T.smooth_open(Q[:, :3], 24), Q[:, 3:]
    u = np.linspace(-1, 1, len(v))
    J = body.seat.P['neck_01']
    lift = np.cos(u * np.pi / 2) ** 0.55
    t = np.linspace(0, 1, 15)
    high = 1.0 + 5.9 * lift + 1.3 * np.exp(-((np.abs(u) - 0.80) / 0.14) ** 2)
    side = np.sign(v[:, 0]) * np.minimum(np.abs(v[:, 0]) / 0.8, 1)
    out_x = (0.7 + 3.1 * np.abs(np.sin(u * np.pi * 0.62)) ** 0.9)[:, None] * t ** 0.85 * side[:, None]
    out_z = (2.5 * np.cos(u * np.pi / 2) + 0.3)[:, None] * t ** 0.8 - 0.5 * t * np.abs(u)[:, None]
    M = v[:, None] + np.stack([out_x, high[:, None] * t, out_z], -1)
    # Pressed in fine pleats that open like a fan.
    n_ = T.unit(np.cross(np.gradient(M, axis=0), np.gradient(M, axis=1)))
    if np.einsum('ijk,ijk->', n_, M - J) < 0:
        n_ = -n_
    M = M + n_ * (0.10 * np.cos(u[:, None] * 46) * t ** 1.4)[..., None]
    outer = T._two_sided('collar', 'main', M + n_ * 0.05, w, names, 0.12)
    k = outer.v.shape[0] // (len(v) + 2)

    r = np.random.default_rng(12)
    outer.work = [(needle.fern, (i * k + 14, i * k + 6, (3.4, 1.7, 2.6, 1.4)[j % 4] * r.uniform(0.85, 1.1), r.uniform(-0.1, 0.1), r.uniform(-0.3, 0.3), 0.062, 0.36, int(r.integers(1 << 30))))
                  for j, i in enumerate(range(3, len(v) - 1, 3))]  # hoar along its upper edge
    inner = T._two_sided('lining', 'lapel', M[:, 1:] - n_[:, 1:] * 0.06, w, names, 0.08)
    parts = [outer.part(), inner.part()]
    edge = np.concatenate([M[0, 2:], M[1:-1, -1], M[-1, 2:][::-1]])
    ew = np.concatenate([np.repeat(w[:1], len(t) - 2, 0), w[1:-1], np.repeat(w[-1:], len(t) - 2, 0)])
    parts.append(T.cord(edge, ew, 0.13, 'trim', 'edge', 7, False, names, 0.6))
    return parts


def brooch(c, n, w, names):
    """A silver frost crystal with an ice-blue stone."""
    B = OF.basis(n)
    out = []
    for i in range(6):
        t = np.pi * i / 3 + np.pi / 2
        d = B[:, 0] * np.cos(t) + B[:, 1] * np.sin(t)
        out.append(T.cord(np.array([c + d * 0.15, c + d * 0.98]), np.repeat(w[None], 2, 0), 0.085, 'trim', 'arm', 6, False, names))
        for s in (1, -1):
            e = B[:, 0] * np.cos(t + s * np.pi / 3) + B[:, 1] * np.sin(t + s * np.pi / 3)
            out.append(T.cord(np.array([c + d * 0.55, c + d * 0.55 + e * 0.32]), np.repeat(w[None], 2, 0), 0.062, 'trim', 'arm', 5, False, names))
        v, f, uv = ellipsoid((0, 0, 0), (0.11, 0.11, 0.09), 7, 4)
        out.append(Part('stone', OF.place(v, c + d * 1.05 + n * 0.02, n), f, 'gem', uv, w=np.repeat(w[None], len(v), 0), smooth=False))
    v, f, uv = ellipsoid((0, 0, 0.06), (0.30, 0.30, 0.20), 9, 5)
    out.append(Part('stone', OF.place(v, c, n), f, 'gem', uv, w=np.repeat(w[None], len(v), 0), smooth=False))
    for p in out:
        p.bones = names
    return out
