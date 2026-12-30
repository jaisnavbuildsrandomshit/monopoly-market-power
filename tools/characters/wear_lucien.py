"""Prince Lucien Vale's evening: the dress uniform of a country that has been repossessed. An aubergine hussar jacket with eight
rows of gold cord and toggles, knots of braid on the sleeves, a standing collar, epaulettes that have lost some of their
fringe, an ivory sash, one medal nobody recognises, lace at his throat and wrists."""
import numpy as np

import needle
import footwear as FW
import outfits as OF
import solve as S
import trims as T
import wear_common as WC
from cloth import soft
from parts import Part, ellipsoid
from sew import Garment

HEM, CUFF = 1.95, 1.84
DOWN = np.array([0, -1.0, 0])
#: The way of the sash over the chest: across, up.
SASH = np.array([(-1.06, 5.30), (-0.86, 4.96), (-0.42, 4.35), (0.10, 3.62), (0.58, 2.90), (1.02, 2.12)])


def build(body, rng):
    mo = S.Motion(body)
    nm = body.names
    J = WC.coat(body, mo, None, hem=HEM, cuff=CUFF, neck=(5.62, 0.62, 0.45), ease=(0.36, 0.60), pads=0.42, stiff=26.0, bend=4.0, shrink=-0.045, over=0.34, princess=lambda y: np.interp(y, [1.7, 2.8, 3.6, 4.5, 5.0, 5.2], [0.80, 0.62, 0.72, 0.98, 1.25, 1.55]))
    J = T.true_edges(J, 6, 3).subdivide(1)
    tree = J.tree()
    coat = Garment.of(J, 'coat', 'main', 0.10, 0.5, calm=9)
    parts = [coat.part()]
    coat.work = knots(J)
    parts += frogs(J, nm)
    parts += collar(J, body, nm)
    parts += cravat(J, body, nm)
    for side in ('r', 'l'):
        parts += epaulette(J, body, side, nm, 9 if side == 'l' else 0)
    parts += sash(J, tree, body, nm) + medal(J, nm)
    for side in ('l', 'r'):
        P, N, w, d = WC.wrist(J, body, side, 0.012, CUFF)
        parts.append(T.cord(P - d * 0.10 + N * 0.04, w, 0.12, 'trim', 'edge', 7, True, nm))
        P2, N2, w2, _ = WC.wrist(J, body, side, 0.30, CUFF)
        parts.append(T.cord(P2 + N2 * 0.10, w2, 0.10, 'trim', 'edge', 6, True, nm))
        parts.append(ruffle(P, N, w, d, nm, 1 if side == 'l' else 5))
    parts += OF.rings_on(body, [('r', 'ring', 'amethyst'), ('l', 'pinky', None)]) + OF.earrings(body, 'pearl')[:1]
    legs = WC.trousers(body, mo, 'trousers', 0.30, top=2.35, hem=FW.HEM['lucien'])
    parts += WC.under(legs, tree, lambda y: soft(HEM - 0.15, HEM + 0.2, y)) + FW.shoes('lucien', body, legs)
    keep = lambda n, q: (n[1] > 5.2 and abs(n[0]) < 1.0) or abs(n[0]) > 3.80
    return parts, keep


def frogs(J, names):
    """Rows of doubled cord from the middle to the sides, wide over the chest and narrow at the waist; each ends in a trefoil with
    a button on it, and a toggle holds each row in the middle."""
    out = []
    free = lambda x, y: abs(x - np.interp(y, SASH[::-1, 1], SASH[::-1, 0])) > 0.36  # nothing sits under the sash
    for i, y in enumerate(np.linspace(5.24, 2.40, 9)):
        X = np.interp(y, [2.3, 3.2, 4.2, 4.9, 5.3], [0.60, 0.72, 0.98, 1.00, 0.84])
        g = 0.034
        for s in (1, -1):
            row = np.array([(0.02, g), (0.35, g + 0.015), (0.72, g + 0.045), (0.93, g + 0.060), (1.0, 0.055), (0.93, -g + 0.050), (0.72, -g + 0.045), (0.35, -g + 0.015), (0.02, -g)]) * [s * X, 1] + [0, y]
            P, N, w = T.follow(J, row, 60, 1)
            out.append(T.cord(P + N * 0.09, w, 0.115, 'trim', 'frog', 5, False, names, 0.50))
            if not free(s * (X + 0.115), y):
                continue
            a = np.linspace(0, 2 * np.pi, 49)
            r = 0.105 * (0.62 + 0.38 * np.cos(3 * a))
            c = np.array([s * (X + 0.115), y + 0.062])
            tref = c + np.stack([s * np.cos(a) * r, np.sin(a) * r], 1)
            P, N, w = T.follow(J, tref[::3], 40, 0)
            out.append(T.cord(P + N * 0.09, w, 0.085, 'trim', 'frog', 5, False, names, 0.32))
            P, N, w = T.follow(J, [c + [0, 0.02], c, c - [0, 0.02]], 3, 0)
            out.append(ball(P[1] + N[1] * 0.20, N[1], 0.19, w[1], names))
        if not free(0, y):
            continue
        P, N, w = T.follow(J, [(0, y + 0.02), (0, y), (0, y - 0.02)], 3, 0)
        v, f, uv = ellipsoid((0, 0, 0), (0.62, 0.185, 0.185), 9, 6)
        v[:, 1:] *= (1 + 0.10 * np.cos(v[:, 0] * 14))[:, None]
        q = Part('toggle', OF.place(v, P[1] + N[1] * 0.30, N[1], 0.06 * (-1) ** i), f, 'gold', uv, w=np.repeat(w[1][None], len(v), 0))
        q.bones = names
        out.append(q)
    return out


def ball(p, n, r, w, names, mat='gold'):
    v, f, uv = ellipsoid((0, 0, 0), (r, r, r * 0.85), 8, 5)
    q = Part('ball', OF.place(v, p, n), f, mat, uv, w=np.repeat(w[None], len(v), 0))
    q.bones = names
    return q


def knots(J):
    """An Austrian knot in braid above each cuff: a tall loop with smaller ones beside and inside it."""
    s, ang = J.arm()
    a = J.armw() > 0.5
    out = []
    t = np.linspace(0, 1, 140)
    for sd in (1, -1):
        mid = -1.15  # the outside of the forearm
        off = np.arctan2(np.sin(ang - mid), np.cos(ang - mid))
        at = np.stack([off * 1.55, -s * 5.0], 1) / 0.74  # about as wide as it is long, in units of a game unit
        ok = a & (np.sign(J.n[:, 0]) == sd) & (np.abs(off) < 2.6) & (s > 1.0)
        base = -(CUFF - 0.06) * 5.0 / 0.74
        loop = lambda cx, cy, w, h, lo=-0.5 * np.pi, turn=2 * np.pi: np.stack([cx + w * np.cos(lo + turn * t), cy + h * np.sin(lo + turn * t)], 1)
        lines = [
            np.stack([1.75 * np.sin(2 * np.pi * (t - 0.5) * 0.98) * (1 - 0.35 * np.cos(np.pi * (t - 0.5)) ** 4), base + 3.6 * np.cos(np.pi * (t - 0.5)) ** 1.0], 1),
            np.stack([0.95 * np.sin(2 * np.pi * (t - 0.5) * 0.98) * (1 - 0.30 * np.cos(np.pi * (t - 0.5)) ** 4), base + 2.5 * np.cos(np.pi * (t - 0.5))], 1),
            loop(0, base + 4.10, 0.42, 0.55), loop(1.28, base + 2.75, 0.36, 0.40), loop(-1.28, base + 2.75, 0.36, 0.40), loop(1.72, base + 0.95, 0.36, 0.40), loop(-1.72, base + 0.95, 0.36, 0.40),
        ]
        for i, L in enumerate(lines):
            I, W = T.trace(at, ok, L)
            out.append((needle.braid, (I, W, 0.18 if i < 2 else 0.13, 0.10)))
    return out


def collar(J, body, names):
    """Standing, a little open in front, edged in gold with a line of loops worked along it."""
    line = max((L for L in J.loops() if np.abs(J.n[L][:, 0]).max() < 1.0 and J.n[L][:, 1].mean() > 5), key=len)
    P, W = T.smooth_closed(J.v[line], 14), J.w[line]
    k = int(np.argmin(P[:, 2]))
    P, W = np.roll(P, -k, 0), np.roll(W, -k, 0)
    Q = T.resample(np.concatenate([P, W], 1), 90, True)
    Q = np.concatenate([Q, Q[:1]])
    P, W = Q[:, :3], Q[:, 3:]
    u = np.linspace(0, 1, 91)
    up = T.unit((body.seat.P['head'] - body.seat.P['neck_01'])[None])[0]
    mid = P[:-1].mean(0)
    O = T.unit(P - mid - np.outer((P - mid) @ up, up))
    e = np.minimum(u, 1 - u)
    gap = soft(0.07, 0.0, e)  # the two ends stand apart, their corners rounded
    side = np.sign(u - 0.5)[:, None] * np.array([1.0, 0, 0]) * np.sign(P[80, 0] - P[10, 0])
    h = 2.55 - 0.35 * soft(0.2, 0.0, e) - 0.75 * soft(0.022, 0.0, e)
    t = np.linspace(0, 1, 12)
    M = P[:, None] - up * 0.25 + up * (h[:, None] * t[None])[..., None] + O[:, None] * (0.10 + 0.34 * t ** 1.4)[None, :, None] + side[:, None] * (gap[:, None] * (0.30 + 0.55 * t[None]))[..., None]
    n = body.neutral
    from mathutils.bvhtree import BVHTree
    skin = BVHTree.FromPolygons([tuple(x) for x in body.v], [body.faces[i] for i in body.body_faces if n[list(body.faces[i])][:, 1].max() < 6.22])
    M = T.lay(M, [skin], 0.42)
    for _ in range(4):
        M[1:-1] = M[1:-1] * 0.5 + (M[2:] + M[:-2]) * 0.25
    g = T._two_sided('collar', 'lapel', M, W, names, 0.24)
    m = 12 * 2 + 2
    # Loops along its middle: points of the outer face, by where they lie on the grid.
    grid_ = np.stack([np.repeat(np.arange(len(P) + 2), m), np.tile(np.arange(m), len(P) + 2)], 1).astype(float)
    x = np.linspace(4, 88, 700)
    for shift in (0, np.pi):
        L = np.stack([x, 6.2 + 2.0 * np.sin(x * 2 * np.pi / 7.0 + shift)], 1)
        outer = grid_[:, 1] < 12 if _faces_out(g, M, O, m) else (grid_[:, 1] >= 13) & (grid_[:, 1] < 25)
        if not _faces_out(g, M, O, m):
            L[:, 1] = 24 - L[:, 1]
        I, w = T.trace(grid_, outer & (grid_[:, 0] > 0) & (grid_[:, 0] < len(P) + 1), L)
        g.work = getattr(g, 'work', []) + [(needle.braid, (I, w, 0.10, 0.06))]
    edge = np.concatenate([M[0, 1:-1], M[:, -1], M[-1, 1:-1][::-1]])
    ew = np.concatenate([np.repeat(W[:1], 10, 0), W, np.repeat(W[-1:], 10, 0)])
    return [g.part(), T.cord(edge, ew, 0.125, 'trim', 'edge', 7, False, names), T.cord(M[:, 1] + O * 0.16, W, 0.10, 'trim', 'edge', 6, False, names)]


def _faces_out(g, M, O, m):
    """Whether the first half of each row of a two-sided sheet is the side that looks away from the neck."""
    return (g.v[45 * m + 5] - M[44, 5]) @ O[44] > 0


def ruffle(P, N, w, d, names, seed):
    """Two frills of lace that fall from a sleeve over the wrist."""
    m = 96
    Q = T.resample(np.concatenate([P, N, w], 1), m, True)
    P, N, w = Q[:, :3], T.unit(Q[:, 3:6]), Q[:, 6:]
    a = np.linspace(0, 2 * np.pi, m, endpoint=False)
    t = np.linspace(0, 1, 11)
    r = np.random.default_rng(seed)
    ph = r.uniform(0, 6.28, 3)
    fold = np.cos(a * 13 + 0.9 * np.sin(a * 3 + ph[0])) * (0.8 + 0.2 * np.sin(a * 2 + ph[1]))
    long = 1.55 * (1 + 0.10 * np.sin(a + ph[2])) + 0.10 * np.abs(np.sin(a * 24))
    M = P[:, None] - N[:, None] * (0.30 - 0.10 * t)[None, :, None] + d * (-0.35 + (long[:, None] + 0.35) * t[None])[..., None] + N[:, None] * (0.34 * fold[:, None] * t[None] ** 0.8 + 0.10 * t[None])[..., None]
    M, w = np.concatenate([M, M[:1]]), np.concatenate([w, w[:1]])
    g = T._two_sided('ruffle', 'second', M, w, names, 0.05)
    g.work = [(needle.lace, (24, m, 24))]
    return g.part()


def cravat(J, body, names):
    """A neckcloth wound under the collar, a knot, and three falls of lace one over another."""
    out = []
    ring, rw = OF.neck_path(body, 0.10, drop_back=0.0, gap=0.22, rx=0.50, n=80, y0=5.45)
    ring = T.smooth_closed(ring, 8)
    up = T.unit((body.seat.P['head'] - body.seat.P['neck_01'])[None])[0]
    mid = ring.mean(0)
    O = T.unit(ring - mid - np.outer((ring - mid) @ up, up))
    t = np.linspace(0, 1, 13)
    fold = 0.06 * np.cos(t[None] * 17 + 1.3 * np.sin(np.linspace(0, 6.28, 80, endpoint=False))[:, None])
    M = ring[:, None] + up * (t * 2.45 - 0.1)[None, :, None] + O[:, None] * (0.06 + 0.10 * np.sin(t * np.pi)[None] + fold)[..., None]
    M = T.lay(M, [body.surface], 0.14)
    M, W = np.concatenate([M, M[:1]]), np.concatenate([rw, rw[:1]])
    out.append(T._two_sided('neckcloth', 'second', M, W, names, 0.12).part())
    k = int(np.argmin(ring[:, 2]))
    P, N, w = T.follow(J, [(0, 5.05), (0, 4.9), (0, 4.6), (0, 4.2)], 30, 6)
    n = T.unit((T.unit(N[:6].mean(0)[None])[0] + [0, 0.12, 0])[None])[0]
    side = T.unit(np.cross([0, 1.0, 0], n)[None])[0]
    top = ring[k] + O[k] * 0.42 + up * 0.55
    tree = J.tree()
    for q, (start, long, wide, off, seed) in enumerate(((1.65, 3.5, 1.85, 0.30, 1), (0.85, 3.0, 1.60, 0.70, 2), (0.0, 2.6, 1.30, 1.08, 3))):
        m = 56
        x = np.linspace(-1, 1, m)
        t = np.linspace(0, 1, 13)
        half = 0.34 + (wide - 0.34) * t ** 0.7
        fold = np.cos(x * 10.5 + seed * 1.7 + 0.6 * np.sin(x * 4 + seed))
        scal = 0.10 * np.abs(np.sin(x * 9 * np.pi / 2 + seed))
        fall = long * (1 - 0.16 * x ** 2) + scal
        M = top + DOWN * start * 0.9 + side * (x[:, None] * half[None])[..., None] + DOWN * (fall[:, None] * t[None])[..., None] + n * (off + 0.27 * fold[:, None] * t[None] ** 0.7 + 0.10 * np.sin(t * np.pi)[None] - 0.20 * (x ** 2)[:, None] * t[None])[..., None]
        M = T.lay(M, [tree], 0.10 + 0.16 * (2 - q))
        g = T._two_sided('ruffle', 'second', M, np.repeat(w[2][None], m, 0), names, 0.05)
        g.work = [(needle.lace, (28, m, 28))]
        out.append(g.part())
    # The knot, with a pin in it.
    a = np.linspace(0, 2 * np.pi, 26, endpoint=False)
    th = np.linspace(0.02, np.pi - 0.02, 21)
    G = np.stack([top + n * 0.62 + side * (np.cos(b) * 0.72) + (np.outer(np.cos(a), n) * 0.44 + np.outer(np.sin(a), np.cross(n, side)) * 0.62) * (np.sin(b) ** 0.55 * (1 + 0.08 * np.cos(9 * (b + 0.1 * np.sin(a)))))[:, None] for b in th])
    out.append(T.sheet('neckcloth', 'second', G, np.repeat(rw[k][None], len(G), 0), names, close=True).part())
    out.append(ball(top + n * 1.12, n, 0.21, rw[k], names, 'pearl'))
    r = np.linspace(0, 2 * np.pi, 17)
    B = OF.basis(n)
    out.append(T.cord(top + n * 1.06 + (np.outer(np.cos(r), B[:, 0]) + np.outer(np.sin(r), B[:, 1])) * 0.25, np.repeat(rw[k][None], 17, 0), 0.05, 'gold', 'pin', 5, False, names, 0.2))
    return out


def epaulette(J, body, side, names, lost):
    """A board of gold lace with a crescent and a fringe; `lost`: how many of its threads are gone."""
    s = 1 if side == 'r' else -1
    Pj = body.seat.P
    sh, nk = Pj[f'upperarm_{side}'], Pj['neck_01']
    tree = J.tree()
    line, N_ = [], []
    for f in np.linspace(0.46, 1.06, 14):
        q = nk + (sh - nk) * f + [0, 6, 0]
        hit, n, _, _ = tree.ray_cast(tuple(q), (0, -1, 0))
        if hit is None:
            hit, n, _, _ = tree.find_nearest(tuple(q - [0, 6, 0]))
        line.append(np.array(hit)); N_.append(np.array(n))
    line = T.smooth_open(np.array(line), 8)
    up = T.unit(np.mean(N_, 0)[None])[0]
    out_ = T.unit((line[-1] - line[0])[None])[0]
    fwd = T.unit(np.cross(out_, up)[None])[0]
    W = np.zeros((1, len(names)))
    W[0, names.index(f'clavicle_{side}')] = 1
    parts = []
    half = np.interp(np.linspace(0, 1, 14), [0, 0.15, 0.7, 1], [0.55, 0.88, 1.05, 1.45])
    x = np.linspace(-1, 1, 11)
    over = 0.40 * soft(0.45, 0.10, np.linspace(0, 1, 14)) * (side == 'r')  # the sash goes under it
    G = line[:, None] + fwd * (half[:, None] * x[None])[..., None] + up * (0.34 + over[:, None] - 0.10 * x[None] ** 4 + 0.03 * np.cos(x * 9.4)[None])[..., None]
    board = T._two_sided('epaulette', 'trim', G, np.repeat(W, 14, 0), names, 0.22)
    parts.append(board.part())
    c = line[-1] + up * 0.34 - out_ * 0.25
    th = np.linspace(0, 2 * np.pi, 41)
    ring = lambda k, h=0.0: c + (np.outer(np.cos(th), fwd) * 1.95 + np.outer(np.sin(th), out_) * 1.50) * k + up * h
    # The pad inside the crescent, in the collar's velvet, and the crescent itself: two twisted rolls.
    t = np.linspace(0.02, 1, 6)
    G = np.stack([ring(q, 0.34 * (1 - q ** 2)) for q in t], 1)
    parts.append(T._two_sided('epaulette', 'lapel', G, np.repeat(W, 41, 0), names, 0.06).part())
    for k, r, h in ((1.0, 0.27, 0.0), (0.80, 0.15, 0.13)):
        parts.append(T.cord(ring(k, h)[:-1], np.repeat(W, 40, 0), r, 'trim', 'crescent', 8, True, names, 0.4))
    # Fringe: thick twisted threads, uneven by now.
    r = np.random.default_rng(4 if side == 'r' else 8)
    m = 25
    gone = set(r.choice(np.arange(3, m - 3), lost, replace=False)) if lost else set()
    for i, q in enumerate(np.linspace(-0.14 * np.pi, 1.14 * np.pi, m)):
        if i in gone:
            continue
        o = np.cos(q) * fwd * 1.98 + np.sin(q) * out_ * 1.55
        o1 = T.unit(o[None])[0]
        long = 2.15 * r.uniform(0.90, 1.06) * (0.55 if r.random() < 0.06 else 1)
        lean = r.normal(0, 0.07, 3)
        a = c + o
        path = np.array([a, a + o1 * 0.14 + DOWN * 0.45, a + o1 * 0.16 + DOWN * long * 0.6 + lean * 0.5, a + o1 * 0.10 + DOWN * long + lean])
        parts.append(T.cord(T.smooth_open(path, 0), np.repeat(W, 4, 0), 0.165, 'trim', 'fringe', 5, False, names, 0.7))
    return parts


def sash(J, tree, body, names):
    """Ivory silk from his right shoulder down to the other hip, laid in soft pleats."""
    P, N, w = T.follow(J, SASH, 54, 8)
    # Over the shoulder and a little way down the back, beside the epaulette.
    Pj = body.seat.P
    top = Pj['neck_01'] + (Pj['upperarm_r'] - Pj['neck_01']) * 0.47
    lead, ln = [], []
    for q in (top + [0, -1.2, 4.2], top + [0, 0.9, 2.6], top + [0, 1.9, 0.6], top * 0.5 + P[0] * 0.5 + [0, 1.6, -0.4]):
        hit, n, _, _ = tree.find_nearest(tuple(q))
        lead.append(np.array(hit)); ln.append(np.array(n))
    one = np.zeros((1, len(names)))
    one[0, names.index('spine_03')] = 0.6
    one[0, names.index('clavicle_r')] = 0.4
    P, N, w = np.concatenate([lead, P]), np.concatenate([ln, N]), np.concatenate([np.repeat(one, 4, 0), w])
    Q = T.resample(np.concatenate([P, N, w], 1), 66)
    P, N, w = T.smooth_open(Q[:, :3], 4), Q[:, 3:6], Q[:, 6:]
    N = T.unit(T.smooth_open(N, 10))
    side = T.unit(np.cross(N, T.unit(np.gradient(P, axis=0))))
    x = np.linspace(-1, 1, 25)
    t = np.linspace(0, 1, 66)
    half = 1.18 + 0.08 * np.sin(t * 7)
    pleat = 0.075 * np.cos(x[None] * 11 + 0.8 * np.sin(t * 5)[:, None]) + 0.10 * (1 - x[None] ** 2)
    M = P[:, None] + side[:, None] * (half[:, None] * x[None])[..., None] + N[:, None] * (0.46 + pleat)[..., None]
    M = T.lay(M, [tree], 0.36 + pleat)
    for _ in range(2):
        M[1:-1] = M[1:-1] * 0.5 + (M[2:] + M[:-2]) * 0.25
    out = [T._two_sided('sash', 'accent', M, w, names, 0.08).part()]
    for j, sd in ((0, -1), (-1, 1)):
        out.append(T.cord(M[:, j] + side * sd * 0.03 + N * 0.03, w, 0.075, 'trim', 'edge', 6, False, names))
    return out


def medal(J, names):
    """A star of eight long points round a stone, on a short ribbon."""
    P, N, w = T.follow(J, [(0.98, 4.52), (0.98, 4.38), (0.98, 4.24), (0.98, 4.05)], 30, 2)
    n = T.unit(N.mean(0)[None])[0]
    x = np.linspace(-1, 1, 7)
    side = T.unit(np.cross([0, 1.0, 0], n)[None])[0]
    half = np.interp(np.linspace(0, 1, 12), [0, 0.7, 1], [0.62, 0.62, 0.18])
    G = P[4:16][:, None] + side * (half[:, None] * x[None])[..., None] + n * (0.26 + 0.04 * np.cos(x * 6))[None, :, None]
    out = [T._two_sided('ribbon', 'accent', G, np.repeat(w[10][None], 12, 0), names, 0.06).part()]
    out.append(T.cord(np.array([P[4] + side * 0.70 + n * 0.30, P[4] + n * 0.36, P[4] - side * 0.70 + n * 0.30]), np.repeat(w[10][None], 3, 0), 0.09, 'gold', 'bar', 6, False, names, 0.4))
    c = P[15] + DOWN * 0.95 + n * 0.30
    parts = OF.medal((c, n, w[10]), 1.02, 'gold', 8, 'amethyst')
    for p in parts:
        p.bones = names
    a = np.linspace(0, 2 * np.pi, 33)
    B = OF.basis(n)
    out.append(T.cord(c + n * 0.42 + (np.outer(np.cos(a), B[:, 0]) + np.outer(np.sin(a), B[:, 1])) * 0.42, np.repeat(w[10][None], 33, 0), 0.07, 'gold', 'ring', 6, False, names, 0.25))
    return out + parts
