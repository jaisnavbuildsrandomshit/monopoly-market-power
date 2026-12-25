"""Brick's evening: a heavy linen shirt with the sleeves rolled into thick cuffs and held by garters, a mustard herringbone
waistcoat piped in gold with a watch chain, deep pockets and a spotted square."""
import numpy as np

import footwear as FW
import outfits as OF
import solve as S
import trims as T
import wear_common as WC
from cloth import Cloth, soft
from parts import Part, ellipsoid, spline
from sew import Garment

GARTER, CUFF = 0.40, 0.82
ARMHOLE = ([3.50, 3.85, 4.20, 4.70, 5.20, 5.60], [2.05, 1.62, 1.45, 1.36, 1.42, 1.50])
hole = lambda c: np.interp(c.n[:, 1], *ARMHOLE) - np.abs(c.n[:, 0]) + 9 * (c.n[:, 1] < 3.45)


def shirt(body, mo):
    c = S.standing(body, OF.top_region()).clip(lambda c: np.minimum.reduce([OF.neck(c, 5.62, 0.9, 0.45), OF.vee(c, 4.72, 5.6, 0.42, 0.0, 0.8), OF.hem(c, 1.4), OF.sleeve(c, CUFF)]))
    c = WC.panelled(c).subdivide(2)
    s, _ = c.arm()
    a = c.armw()
    cuff = soft(GARTER + 0.10, GARTER, np.abs(s - GARTER) + GARTER) * (a > 0.5)
    c.push(0.30 + 1.0 * soft(0.1, 0.6, a) * soft(-0.3, 0.25, s))
    c.relax(14, 0.5)
    c.outside(mo.surface(0.0), 0.28)
    held = np.exp(-((s - GARTER) / 0.045) ** 2) * (a > 0.5)
    pin = np.maximum.reduce([soft(1.9, 1.4, c.n[:, 1]) * (1 - a), 0.9 * soft(5.25, 5.45, c.n[:, 1]) * (1 - a), 0.7 * soft(CUFF - 0.07, CUFF, s) * (a > 0.5), 0.12 * held])
    out = S.sit(c, mo, pin, shrink=-0.07, tight=0.9 * held + 0.28 * soft(CUFF - 0.10, CUFF, s) * (a > 0.5), bend=0.9, stiff=18.0, gravity=0.7, mass=0.25)
    del cuff
    out.tag = c.tag
    return out


def vest(body, mo):
    low = lambda c: 1.55 - 0.75 * np.exp(-((np.abs(c.n[:, 0]) - 0.42) / 0.30) ** 2) * (c.n[:, 2] > 0.3)
    gap = lambda c: np.where((c.n[:, 1] < 1.95) & (c.n[:, 2] > 0.3), np.abs(c.n[:, 0]) - 0.55 * np.clip(1.95 - c.n[:, 1], 0, 2), 9)
    c = S.standing(body, OF.top_region())
    c = c.clip(lambda c: np.minimum.reduce([OF.neck(c, 5.42, 0.55, 0.62), OF.vee(c, 3.95, 5.45, 0.80, 0.0, 0.66), c.n[:, 1] - low(c), gap(c), hole(c), 0.55 - c.armw() + 9 * (c.n[:, 1] > 3.45)]))
    c = WC.side_seams(c, middle=0.10)
    c = T.true_edges(c.subdivide(1), 3, 2).subdivide(1)
    c.push(0.75).relax(16, 0.5)
    OF.smooth_front(c, 1.0, mo.surface(0.0), 0.65, OF.shell(body, 1.8, 4.75))
    a = c.armw()
    pin = np.maximum.reduce([0.95 * soft(4.9, 5.3, c.n[:, 1]), 0.85 * soft(2.1, 1.6, c.n[:, 1]), 0.10 * np.ones(len(c.v))]) * (1 - 0.5 * a)
    out = S.sit(c, mo, pin, shrink=-0.012, thickness=0.55, bend=9.0, stiff=45.0, shear=18.0, gravity=0.4, mass=0.4)
    out.tag = c.tag
    OF.even(out, 30)
    return out


def build(body, rng):
    mo = S.Motion(body)
    nm = body.names
    V = vest(body, mo)
    H = shirt(body, mo)
    legs = WC.trousers(body, mo, 'trousers', 0.55)
    # It lies on the shirt: closely where it is cut open, loosely elsewhere.
    vee = lambda c: OF.vee(c, 3.95, 5.45, 0.80, 0.0, 0.66)
    edge = np.minimum.reduce([hole(V), vee(V) + 9 * (V.n[:, 1] < 3.7), 5.42 - V.n[:, 1] + 0.55 * np.maximum(0, np.abs(V.n[:, 0]) - 0.62) + 9 * (np.abs(V.n[:, 0]) > 1.2)])
    T.press(V, H.tree(), soft(0.55, 0.05, edge), 0.24)
    T.true_edges(V, 10, 5)
    V.relax(3, 0.5)
    T.press(V, H.tree(), 0 * edge + 0.02, 0.20)
    low = V.n[:, 1] < 2.45
    V.outside(legs[0].garment_tree(), 0.24, low)
    V.relax(3, 0.4, low.astype(float))
    V.outside(legs[0].garment_tree(), 0.20, low)
    vtree = V.tree()
    parts = []

    # The shirt shows at the sleeves and in the opening of the waistcoat.
    show = lambda c: np.maximum.reduce([np.where(c.n[:, 1] > 2.0, 0.80 - hole(c) * (c.n[:, 1] >= 3.45) - 9 * (c.n[:, 1] < 3.45) * (c.armw() < 0.4), -1), np.minimum.reduce([0.30 - vee(c), c.n[:, 1] - 3.6, c.n[:, 2] - 0.2]), np.minimum(c.n[:, 1] - 5.05, 1.05 - np.abs(c.n[:, 0]))])
    seen = H.keep(show)
    # Where the waistcoat covers it, it stays underneath.
    cover = soft(0.0, 0.35, np.minimum.reduce([hole(seen), vee(seen), 5.42 - seen.n[:, 1] + 0.55 * np.maximum(0, np.abs(seen.n[:, 0]) - 0.62)])) * (seen.armw() < 0.7)
    for i in np.nonzero(cover > 0.02)[0]:
        hit, n, _, _ = vtree.find_nearest(tuple(seen.v[i]))
        h = (seen.v[i] - np.array(hit)) @ np.array(n)
        if h > -0.30 * cover[i]:
            seen.v[i] -= np.array(n) * (h + 0.30 * cover[i])
    neck = [L for L in seen.loops() if seen.n[L][:, 1].max() > 5.4 and seen.armw()[L].max() < 0.3]
    # The end of each sleeve goes well up inside its cuff.
    s, _ = seen.arm()
    for sd, side in ((1, 'r'), (-1, 'l')):
        d = T.unit((body.seat.P[f'lowerarm_{side}'] - body.seat.P[f'upperarm_{side}'])[None])[0]
        m = soft(CUFF - 0.09, CUFF, s) * (seen.armw() > 0.5) * (np.sign(seen.v[:, 0]) == sd)
        mid = np.average(seen.v, axis=0, weights=m + 1e-9)
        O = seen.v - mid - np.outer((seen.v - mid) @ d, d)
        seen.v += -np.outer(m * 1.3, d) - O * (0.10 * m)[:, None]
    parts.append(Garment.of(seen, 'shirt', 'second', 0.10, 0.3, calm=8, loops=neck).part())

    for sd, side in ((1, 'r'), (-1, 'l')):
        d = body.seat.P[f'lowerarm_{side}'] - body.seat.P[f'upperarm_{side}']
        P, _, w = T.ring_of(H, np.where(H.armw() > 0.5, H.arm()[0], -9), CUFF - 0.02, side=sd)
        parts.append(T.rolled_cuff(P, w, nm, d, up=3.1, down=0.5, seed=3 if side == 'r' else 8).part())

    # Garters: leather bands with a gold clasp, pulled tight.
    s, _ = seen.arm()
    seen_tree = seen.tree()
    for sd, side in ((1, 'r'), (-1, 'l')):
        P, N, w = T.ring_of(seen, np.where(seen.armw() > 0.5, s, -9), GARTER, side=sd)
        parts.append(T.strap(P, N, w, nm, 0.50, 0.16, 'lapel', 'garter', True, 0.10, over=[seen_tree]).part())
        k = int(np.argmax(-P[:, 2] + sd * P[:, 0] * 0.6))
        parts.append(clasp(P[k] + N[k] * 0.12, N[k], np.roll(P, -1, 0)[k] - P[k], w[k], nm))

    # The collar: it stands round the neck and falls open in two long points; below it the front edges run down to the first button.
    line, nn, nt, lw = OF.opening(H, 4.74, 120)
    axis = body.seat.P['head'] - body.seat.P['neck_01']
    i = np.nonzero(nt[:, 1] > 5.12)[0]
    q = T.resample(np.concatenate([line, lw], 1)[i[0]:i[-1] + 1], 84)
    e = lambda u: min(u, 1 - u)
    parts.append(T.collar(q[:, :3], q[:, 3:], nm, axis, lambda u: np.interp(e(u), [0, 0.10, 0.25, 0.5], [0.55, 0.95, 1.45, 1.70]), lambda u: np.interp(e(u), [0, 0.05, 0.16, 0.30, 0.5], [2.75, 2.8, 2.45, 2.25, 2.25]), [vtree, H.tree()], 'second', 'collar', 0.26, 0.34, 0.24,
                          lambda u: (-1 if u < 0.5 else 1) * 0.75 * soft(0.14, 0.0, e(u)), 0.20, 11, 0.42, lambda u: 1.25 * soft(0.20, 0.0, e(u))).part())
    for piece in (slice(0, i[0] + 6), slice(i[-1] - 5, len(line))):
        P, N, w = line[piece], T.unit(T.smooth_open(nn[piece], 6)), lw[piece]
        if len(P) > 6:
            parts.append(T.strap(P, N, w, nm, 0.34, 0.10, 'second', 'placket', False, 0.08, 0.02).part())

    # The waistcoat.
    g = Garment.of(V, 'vest', 'main', 0.15, 0.6, calm=10)
    parts.append(g.part())
    vl = V.loops()
    N = V.normals()
    for L in vl:
        P = V.v[L] + N[L] * 0.04
        parts.append(T.cord(T.smooth_closed(P, 5), V.w[L], 0.125, 'trim', 'piping', 6, True, nm))
    front = T.follow(V, [(0.10, 3.98), (0.10, 3.4), (0.10, 2.6), (0.10, 1.96)], 50, 4)
    parts.append(T.cord(front[0] + front[1] * 0.06, front[2], 0.115, 'trim', 'piping', 6, False, nm))
    for y in (3.72, 3.32, 2.92, 2.52, 2.12):
        P, NN, w = T.follow(V, [(-0.13, y + 0.02), (-0.13, y), (-0.13, y - 0.02)], 5, 0)
        parts.append(T.button(P[2], NN[2], w[2], 0.50, 'gold', nm))
    # Pockets: two deep ones below, one on the chest with the square in it.
    for pts, hw in (([(0.62, 2.62), (0.98, 2.66), (1.34, 2.74)], 0.42), ([(-0.62, 2.62), (-0.98, 2.66), (-1.34, 2.74)], 0.42), ([(-0.60, 3.94), (-0.86, 3.97), (-1.12, 4.03)], 0.36)):
        P, NN, w = T.follow(V, pts, 24, 2)
        parts.append(T.strap(P, NN, w, nm, hw, 0.14, 'main', 'welt', False, 0.02, 0.05).part())
        up = np.array([0, 1.0, 0])
        parts.append(T.cord(P + NN * 0.20 + up * hw * 0.98, w, 0.10, 'trim', 'piping', 7, False, nm))
    parts += square(V, nm)
    parts += chain(V, body, nm)
    parts += OF.rings_on(body, [('r', 'middle', None), ('r', 'pinky', 'ruby'), ('l', 'ring', None)]) + OF.watch(body, 'l')
    parts.append(forearms(body))
    parts += WC.under(legs, vtree, lambda y: soft(1.0, 1.4, y), 0.35) + FW.shoes('brick', body, legs)
    edge = lambda y: np.interp(y, *ARMHOLE)  # noqa: F841
    keep = lambda n, q: (n[1] > 5.0 and abs(n[0]) < 1.0) or (n[1] > 4.5 and abs(n[0]) < 0.8 and n[2] > 0.4) or abs(n[0]) > 2.30
    return parts, keep


def clasp(p, n, t, w, names):
    """A small gold buckle on a band."""
    t = t / np.linalg.norm(t)
    s = np.cross(n, t)
    a = np.linspace(0, 2 * np.pi, 29)
    sq = lambda x: np.sign(x) * np.abs(x) ** 0.45
    path = p + n * 0.36 + np.outer(sq(np.cos(a)) * 0.48, t) + np.outer(sq(np.sin(a)) * 0.74, s)
    return T.cord(path, np.repeat(w[None], len(a), 0), 0.12, 'gold', 'clasp', 8, False, names)


def square(V, names):
    """The pocket square: three soft points of spotted silk that look out of the pocket."""
    out = []
    P, N, w = T.follow(V, [(-0.64, 4.01), (-0.87, 4.04), (-1.08, 4.09)], 25, 2)
    up = np.array([0, 1.0, 0])
    x = np.linspace(-1, 1, 25)
    tree = V.tree()
    for k, (c, h, lean, off) in enumerate(((-0.46, 1.25, -0.30, 0.10), (0.44, 1.10, 0.34, 0.17), (0.02, 1.62, 0.04, 0.26))):
        height = h * np.clip(1 - (np.abs(x - c) / 0.60) ** 1.3, 0, 1) ** 0.9 + 0.10
        t = np.linspace(-0.55, 1, 13)
        side = T.unit(np.gradient(P, axis=0))
        G = P[:, None] + up * (height[:, None] * t[None])[..., None] + side[:, None] * (lean * height[:, None] * np.clip(t, 0, 1)[None] ** 1.5)[..., None]
        wave = 0.05 * np.sin(x * 6 + k * 2)[:, None] * np.clip(t, 0, 1)[None] + 0.14 * np.sin(np.pi * np.clip(t, 0, 1))[None] * (height[:, None] > 0.2)
        G = G + N[:, None] * (off + wave)[..., None]
        G = T.lay(G, [tree], 0.05 + off * 0.8)
        out.append(T._two_sided('square', 'accent', G, w, names, 0.07).part())
    return out


def chain(V, body, names):
    """The watch chain across his front in two swags, a T-bar in the buttonhole and a little ingot hanging from it."""
    out = []
    tree = V.tree()
    at = lambda x, y: tuple(a[1] for a in T.follow(V, [(x, y + 0.02), (x, y), (x, y - 0.02)], 3, 0))
    a, m, b = at(1.02, 2.70), at(-0.02, 2.92), at(-1.02, 2.70)
    for (p0, _, w0), (p1, _, w1), sag in ((a, m, 2.2), (m, b, 2.0)):
        t = np.linspace(0, 1, 46)[:, None]
        L = p0 * (1 - t) + p1 * t - np.array([0, 1.0, 0]) * sag * (1 - (2 * t - 1) ** 2)
        for _ in range(3):
            for i, q in enumerate(L):
                hit, n, _, _ = tree.find_nearest(tuple(q))
                hit, n = np.array(hit), np.array(n)
                h = (q - hit) @ n
                if h < 0.26:
                    L[i] = q + n * (0.26 - h)
            L[1:-1] = L[1:-1] * 0.5 + (L[2:] + L[:-2]) * 0.25
        out.append(OF.beads(L, w0 * (1 - t) + w1 * t, 0.17, 'gold', 0.86, 'chain', 'link', False))
    p, n, w = m
    v, f, uv = ellipsoid((0, 0, 0), (0.55, 0.13, 0.13), 12, 8)
    out.append(Part('bar', OF.place(v, p + n * 0.42, n, 0.3), f, 'gold', uv, w=np.repeat(w[None], len(v), 0)))
    # The ingot: a gold bar small enough to wear.
    q = p + n * 0.34 - np.array([0, 1.55, 0])
    box = np.array([[sx * (0.34 if sz < 0 else 0.27), sy * 0.58 * (1 if sz < 0 else 0.86), sz * 0.16] for sz in (-1, 1) for sy in (-1, 1) for sx in (-1, 1)])
    fs = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]
    out.append(Part('ingot', OF.place(box, q, n, 0.12), fs, 'gold', np.zeros((8, 2)), w=np.repeat(w[None], 8, 0), smooth=False))
    out.append(OF.beads(np.array([p + n * 0.34 - np.array([0, y, 0]) for y in np.linspace(0.1, 1.0, 9)]), np.repeat(w[None], 9, 0), 0.11, 'gold', 0.86, 'chain', 'link', False))
    return out


def forearms(body):
    """Copper hair on his forearms: fine, sparse, swept towards the outer edge of the arm."""
    c = Cloth.of(body, lambda n: np.abs(n[:, 0]) > 2.2, 'body')
    s, ang = c.arm()
    N = c.normals()
    f = np.array([x for x in c.f if len(x) == 4])
    m, a = s[f].mean(1), np.arctan2(np.sin(ang[f]).mean(1), np.cos(ang[f]).mean(1))
    size = np.linalg.norm(np.cross(c.v[f[:, 2]] - c.v[f[:, 0]], c.v[f[:, 3]] - c.v[f[:, 1]]), axis=1)
    much = size * soft(0.94, 1.12, m) * soft(2.10, 1.75, m) * (0.10 + 0.90 * soft(-0.45, 0.60, np.cos(a + 1.9)))
    P = body.seat.P

    def make(n, wide, k):
        r = np.random.default_rng(5)
        pick, share = r.choice(len(f), n, p=much / much.sum()), r.dirichlet(np.ones(4), n)
        mix = lambda A: np.einsum('ij,ijk->ik', share, A[f[pick]])
        root, up, w = mix(c.v), T.unit(mix(N)), mix(c.w)
        d = np.array([T.unit((P[f'hand_{q}'] - P[f'lowerarm_{q}'])[None])[0] for q in ('r', 'l')])[(root[:, 0] < 0).astype(int)]
        side = np.cross(d, up) * np.where(root[:, :1] > 0, 1, -1)
        way = d + side * r.uniform(0.20, 0.80, (n, 1)) + r.normal(0, 0.14, (n, 3))
        way = T.unit(way - up * (way * up).sum(1, keepdims=True))
        t = np.linspace(0, 1, k)
        long = r.uniform(0.45, 0.95, n)
        curl = np.cross(up, way) * r.normal(0, 0.16, (n, 1))
        L = root[:, None] + way[:, None] * (long[:, None] * t)[..., None] + curl[:, None] * (long[:, None] * t ** 2)[..., None] + up[:, None] * (0.02 + long[:, None] * 0.15 * np.sin(np.pi * 0.75 * t))[..., None]
        half = (wide * r.uniform(0.75, 1.2, (n, 1)) * (1 - 0.88 * t))[..., None] * np.cross(way, up)[:, None]
        v = np.stack([L - half, L + half], 2).reshape(-1, 3)
        i = (np.arange(n)[:, None] * k + np.arange(k - 1)).ravel() * 2
        q = np.stack([i, i + 1, i + 3, i + 2], 1)
        if np.cross(v[q[0][1]] - v[q[0][0]], v[q[0][3]] - v[q[0][0]]) @ up[0] < 0:
            q = q[:, ::-1]
        p = Part('hair', v, [tuple(x) for x in q.tolist()], 'copper', np.zeros((len(v), 2)), w=np.repeat(w, k * 2, 0))
        p.bones = body.names
        return p
    p = make(520, 0.017, 4)
    p.lod = {'.lite': make(170, 0.030, 3), '.mini': make(6, 0.05, 2)}
    return p
