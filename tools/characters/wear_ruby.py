"""Ruby's evening: a sleeveless jacket of ruby satin with a high wrapped collar and one long black lapel edged in gold, cinched by
a fine chain whose links are lock picks; long black gloves with one big ring over the left; slim black trousers."""
import numpy as np
from mathutils.bvhtree import BVHTree

import footwear as FW
import outfits as OF
import solve as S
import trims as T
import wear_common as WC
from cloth import soft
from parts import Part, ellipsoid, spline, tube
from sew import Garment

WAIST = 2.62
ARMHOLE = ([3.4, 3.7, 4.1, 4.6, 5.1, 5.6, 5.8], [2.2, 1.62, 1.38, 1.27, 1.24, 1.28, 1.32])
hole = lambda c: np.interp(c.n[:, 1], *ARMHOLE) - np.abs(c.n[:, 0]) + 9 * (c.n[:, 1] < 3.40)
#: The long edge: from behind her right shoulder, across her chest, to the waist on the other side.
EDGE = [(0.62, 5.52), (0.56, 5.25), (0.40, 4.80), (0.10, 4.20), (-0.28, 3.60), (-0.60, 3.05), (-0.80, 2.70)]


def panels(mid, arm):
    front = mid[:, 2] > WC.side_line(mid[:, 1])
    return np.where(front, np.where(mid[:, 0] > 0, 1, 2), np.where(mid[:, 0] > 0, 3, 4))


def jacket(body, mo):
    c = S.standing(body, OF.top_region()).label(panels)
    c = c.clip(lambda c: np.minimum.reduce([OF.neck(c, 5.66, 0.9, 0.45), c.n[:, 1] - 1.30, hole(c), 0.55 - c.armw() + 9 * (c.n[:, 1] > 3.40)]))
    c = WC.side_seams(c, back=(3, 4), front=(1, 1))
    c = T.true_edges(c.subdivide(1), 4, 2).subdivide(1)
    c.push(0.26).relax(10, 0.5)
    OF.smooth_front(c, 1.0, mo.surface(0.0), 0.20, OF.shell(body, 3.0, 4.75))
    y = c.n[:, 1]
    # Room above and below the waist; the skirt of the jacket stands away a little.
    c.push(0.42 * soft(2.1, 1.3, y) + 0.22 * np.exp(-((y - 3.15) / 0.30) ** 2))
    belt = np.exp(-((y - WAIST) / 0.07) ** 2)
    pin = np.maximum.reduce([soft(4.3, 5.2, y), 0.55 * belt, 0.10 * soft(1.6, 1.3, y)])
    out = S.sit(c, mo, pin, shrink=-0.085, tight=0.75 * belt, bend=0.7, stiff=20.0, shear=4.0, gravity=0.8, mass=0.22, thickness=0.12, rest=26)
    out.tag = c.tag
    return OF.even(out, 24)


def drapery(c):
    """Folds a tailor would pin: a few long, soft ones that fan out from the waist where the wrap is fastened, deep there and gone
    before they reach the shoulder; below the belt the skirt falls straight."""
    knot = np.array([-0.88, 2.66])
    d = np.stack([c.n[:, 0], c.n[:, 1]], 1) - knot
    r, a = np.linalg.norm(d, axis=1), np.arctan2(d[:, 1], d[:, 0])
    front = soft(0.30, 0.75, c.n[:, 2])
    h = np.zeros(len(c.v))
    # Each fold: its direction, how wide it is, how far it runs, how deep.
    for ang, wide, reach, deep in ((0.16, 0.110, 1.7, 0.26), (0.46, 0.120, 2.2, 0.34), (0.80, 0.130, 2.6, 0.32), (1.16, 0.130, 2.4, 0.24)):
        x = (a - ang - 0.16 * r * (0.9 - ang)) / (wide * (1 + 0.30 * r))
        ridge = np.exp(-x ** 2) - 0.50 * np.exp(-((x - 1.55) / 0.95) ** 2)
        h += deep * ridge * soft(0.05, 0.45, r) * soft(reach, reach * 0.30, r)
    y = c.n[:, 1]
    turn = np.arctan2(c.n[:, 0], c.n[:, 2] - 0.3)
    h += 0.20 * np.sin(turn * 9 + 0.7 * np.sin(y * 2)) * soft(2.55, 1.9, y) * soft(2.62, 2.5, y)
    c.push(h * np.where(y > 2.6, front, 1.0))
    return c


def build(body, rng):
    mo = S.Motion(body)
    nm = body.names
    J = jacket(body, mo)
    # Snug where it is cut away at the shoulder.
    T.press(J, body.surface, soft(0.45, 0.05, hole(J)), 0.13)
    T.true_edges(J, 8, 4)
    J = J.subdivide(1)
    drapery(J).relax(3, 0.4)
    legs = WC.trousers(body, mo, 'trousers', 0.30, top=1.50)
    J.outside(body.surface, 0.60, J.n[:, 1] < 2.45)  # it lies on the lap; the trousers stay under it (below)
    J.relax(4, 0.4, (J.n[:, 1] < 2.45).astype(float))
    J.outside(body.surface, 0.55, J.n[:, 1] < 2.45)
    tree = J.tree()
    parts = [Garment.of(J, 'jacket', 'main', 0.09, 0.6, calm=9).part()]
    N = J.normals()
    for L in J.loops():
        if np.abs(J.n[L][:, 0]).min() > 0.8:  # the armholes, bound in satin of their own
            parts.append(T.cord(T.smooth_closed(J.v[L] + N[L] * 0.02, 8), J.w[L], 0.13, 'main', 'binding', 8, True, nm))

    # The lapel, a falling blade: tucked under the collar, broad and pointed over the chest, down to nothing at the waist. It is
    # turned back along the opening, so it rolls there and lies ever flatter toward its free edge.
    E, En, Ew = T.follow(J, EDGE, 72, 14)
    u = np.linspace(0, 1, 72)
    width = np.interp(u, [0, 0.08, 0.17, 0.205, 0.30, 0.60, 0.88, 1.0], [2.6, 3.7, 4.9, 4.75, 4.0, 2.7, 1.2, 0.35])
    lean = np.interp(u, [0, 0.10, 0.18, 0.30, 1.0], [0.0, -0.5, -1.5, -0.2, 0.0])  # the point looks up toward the shoulder
    Tn = T.unit(T.smooth_open(np.gradient(E, axis=0), 6))
    En = T.unit(T.smooth_open(En, 10))
    out = T.unit(np.cross(Tn, En))
    if out[30] @ np.array([1.0, 0.2, 0]) < 0:
        out = -out  # towards her right arm, away from the opening
    k = np.array([0.0, 0.03, 0.08, 0.16, 0.30, 0.46, 0.62, 0.78, 0.90, 1.0])
    M = E[:, None] + out[:, None] * (width[:, None] * k)[..., None] + Tn[:, None] * (lean[:, None] * k ** 2)[..., None]
    lift = np.interp(k, [0, 0.03, 0.08, 0.16, 0.30, 0.6, 1.0], [0.14, 0.36, 0.52, 0.56, 0.48, 0.36, 0.26])
    M = M + En[:, None] * lift[None, :, None]
    for _ in range(4):
        M = T.lay(M, [tree], lift * 0.9 + 0.03)
        M[1:-1, 1:] = M[1:-1, 1:] * 0.6 + (M[2:, 1:] + M[:-2, 1:]) * 0.2
    M = T.lay(M, [tree], lift * 0.8 + 0.03)
    parts.append(T._two_sided('lapel', 'lapel', M, Ew, nm, 0.20).part())
    parts.append(T.cord(M[:, -1] + out * 0.09 + En * 0.03, Ew, 0.095, 'trim', 'edge', 8, False, nm))

    parts += collar(J, body, nm, tree)
    parts += belt(J, body, nm, tree)
    for side in ('l', 'r'):
        parts += WC.glove(body, side)[0]
    parts += OF.earrings(body, 'drop', 'ruby', 3.4) + OF.rings_on(body, [('l', 'middle', 'ruby')], gloved=True)
    parts += WC.under(legs, tree, lambda y: soft(0.55, 0.95, y), 0.45) + FW.shoes('ruby', body, legs)
    edge = lambda y: np.interp(y, *ARMHOLE) - 0.22
    keep = lambda n, q: (n[1] > 5.2 and abs(n[0]) < 1.0) or (abs(n[0]) > edge(n[1]) and abs(n[0]) < 3.05 and n[1] > 3.2)
    return parts, keep


def collar(J, body, names, tree):
    """Tall, standing away from the neck, her left end wrapped over the right: satin outside, black within, gold on the rim."""
    line = max((L for L in J.loops() if np.abs(J.n[L][:, 0]).max() < 1.0 and J.n[L][:, 1].mean() > 5), key=len)
    P = T.smooth_closed(J.v[line], 16)
    W = J.w[line]
    k = int(np.argmin(P[:, 2] - 0.8 * P[:, 0]))  # starts in front, a little to one side
    P, W = np.roll(P, -k, 0), np.roll(W, -k, 0)
    Q = T.resample(np.concatenate([P, W], 1), 88, True)
    Q = np.concatenate([Q, Q[:14]])  # it wraps
    P, W = Q[:, :3], Q[:, 3:]
    m = len(P)
    u = np.linspace(0, 1, m)
    up = T.unit((body.seat.P['head'] - body.seat.P['neck_01'])[None])[0]
    mid = P[:88].mean(0)
    O = P - mid
    O = T.unit(O - np.outer(O @ up, up))
    front = soft(0.1, -0.95, O[:, 2])
    # The neck alone (without the chin above it) keeps the cloth off the skin.
    n = body.neutral
    skin = BVHTree.FromPolygons([tuple(x) for x in body.v], [body.faces[i] for i in body.body_faces if n[list(body.faces[i])][:, 1].max() < 6.22])
    h = (3.7 - 1.35 * front) * (1 - 0.55 * soft(0.93, 1.0, u) - 0.10 * soft(0.05, 0.0, u))
    over = 0.30 * soft(0.80, 0.88, u)  # the end that lies on top
    t = np.linspace(0, 1, 12)
    stand = 0.10 + 0.50 * t + 0.55 * t ** 2.2 * (0.6 + 0.6 * front[:, None])
    M = P[:, None] - up * 0.30 + up * (h[:, None] * t[None])[..., None] + O[:, None] * (over[:, None] + 0.05 + stand)[..., None]
    M = T.lay(M, [skin], 0.24 + over[:, None])
    for _ in range(6):
        M[1:-1] = M[1:-1] * 0.5 + (M[2:] + M[:-2]) * 0.25
        M[:, 1:-1] = M[:, 1:-1] * 0.6 + (M[:, 2:] + M[:, :-2]) * 0.2
    out = [T._two_sided('collar', 'main', M, W, names, 0.20).part()]
    I = M[:, 1:] - O[:, None] * 0.15
    out.append(T._two_sided('lining', 'lapel', I, W, names, 0.08).part())
    out.append(T.cord(M[:, -1] + up * 0.10, W, 0.10, 'trim', 'edge', 8, False, names))
    end = M[-1] + (M[-1] - M[-2]) * 0.25
    out.append(T.cord(end, np.repeat(W[-1:], len(end), 0), 0.10, 'trim', 'edge', 8, False, names))
    p, n_ = M[-7, 4] + O[-7] * 0.20, O[-7]
    v, f, uv = ellipsoid((0, 0, 0.05), (0.40, 0.40, 0.24), 14, 7)
    out.append(Part('stud', OF.place(v, p, n_), f, 'ruby', uv, w=np.repeat(W[-7][None], len(v), 0), smooth=False))
    a = np.linspace(0, 2 * np.pi, 29)
    ring = p + (np.outer(np.cos(a), OF.basis(n_)[:, 0]) + np.outer(np.sin(a), OF.basis(n_)[:, 1])) * 0.44
    out.append(T.cord(ring, np.repeat(W[-7][None], 29, 0), 0.075, 'gold', 'stud', 7, False, names))
    return out


def belt(J, body, names, tree):
    """Lock picks linked with rings, lying round the waist, the ends hanging from her left hip."""
    P, N, W = T.ring_of(J, J.n[:, 1], WAIST, n=120)
    P = T.lay(P[:, None], [tree], 0.16)[:, 0]
    P = T.smooth_closed(P, 4)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.concatenate([P, P[:1]]), axis=0), axis=1))]
    k = int(round(L[-1] / 2.6))
    out = []
    at = lambda s: tuple(np.array([np.interp(s % L[-1], L, np.r_[A[:, j], A[0, j]]) for j in range(A.shape[1])]) for A in (P, N, W))
    for i in range(k):
        s0 = i * L[-1] / k
        a, na, wa = at(s0 + 0.32)
        b, nb, wb = at(s0 + L[-1] / k - 0.32)
        out += pick(a, b, T.unit((na + nb)[None])[0], (wa + wb) / 2, i % 3, names)
        c, nc, wc = at(s0)
        out.append(_ring(c + nc * 0.10, nc, 0.30, wc, names))
    # Two picks and a small key swing below the hip.
    j = int(np.argmin(P[:, 2] + P[:, 0] * 1.1 + 100 * (P[:, 0] > 0)))
    p, n, w = P[j], N[j], W[j]
    down = np.array([0, -1.0, 0])
    side = T.unit(np.cross(n, down)[None])[0]
    for q, (dx, ln, kind) in enumerate(((-0.35, 2.6, 0), (0.05, 3.1, 1), (0.42, 2.2, 2))):
        a = p + n * 0.25 + side * dx + down * 0.45
        out += pick(a, a + down * ln + side * dx * 0.5 + n * 0.15, n, w, kind, names)
    out.append(_ring(p + n * 0.30 + down * 0.25, side, 0.42, w, names))
    return out


def _ring(c, n, r, w, names):
    a = np.linspace(0, 2 * np.pi, 19)
    B = OF.basis(n)
    path = c + (np.outer(np.cos(a), B[:, 0]) + np.outer(np.sin(a), B[:, 1])) * r
    return T.cord(path, np.repeat(w[None], 19, 0), 0.072, 'gold', 'ring', 6, False, names)


def pick(a, b, n, w, kind, names):
    """A lock pick from a to b: a flat waisted handle, a thin blade and a hook, a half diamond or a rake at its end."""
    d = b - a
    ln = np.linalg.norm(d)
    d = d / ln
    s = np.cross(n, d)
    t = np.array([0, 0.03, 0.10, 0.28, 0.40, 0.46, 0.50, 0.70, 0.76, 0.82, 0.87, 0.91, 0.94, 0.97, 1.0])
    half = np.interp(t, [0, 0.03, 0.10, 0.28, 0.40, 0.46, 0.50, 1.0], [0.05, 0.15, 0.20, 0.15, 0.20, 0.12, 0.058, 0.050])
    bend = {0: 0.34 * soft(0.82, 1.0, t) ** 1.2, 1: 0.13 * np.maximum(0, 1 - np.abs(t - 0.93) / 0.07), 2: 0.085 * np.sin((t - 0.70) * 62) * (t > 0.70)}[kind]
    path = a + np.outer(t * ln, d) + np.outer(bend, s) + n * 0.10
    v, f, uv = tube(path, half, 6, squash=0.32, side=s)
    p = Part('pick', v, f, 'gold', uv, w=np.repeat(w[None], len(v), 0))
    p.bones = names
    return [p]
