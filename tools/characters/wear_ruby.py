"""Ruby's evening: a sleeveless jacket of ruby satin with a high wrapped collar and one long black lapel edged in gold, cinched by
a fine chain whose links are lock picks; long black gloves with one big ring over the left; slim black trousers."""
import numpy as np

import outfits as OF
import solve as S
import trims as T
from cloth import Cloth, soft
from parts import Part, ellipsoid, spline, tube
from sew import Garment

WAIST = 2.62
ARMHOLE = ([3.4, 3.7, 4.1, 4.6, 5.1, 5.6, 5.8], [2.2, 1.62, 1.38, 1.27, 1.24, 1.28, 1.32])
hole = lambda c: np.interp(c.n[:, 1], *ARMHOLE) - np.abs(c.n[:, 0]) + 9 * (c.n[:, 1] < 3.40)
#: The long edge: from behind her right shoulder, across her chest, to the waist on the other side.
EDGE = [(0.62, 5.52), (0.56, 5.25), (0.40, 4.80), (0.10, 4.20), (-0.28, 3.60), (-0.60, 3.05), (-0.80, 2.70)]


def panels(mid, arm):
    front = mid[:, 2] > np.interp(mid[:, 1], [2, 4, 5.4], [0.20, 0.10, -0.05])
    return np.where(front, np.where(mid[:, 0] > 0, 1, 2), np.where(mid[:, 0] > 0, 3, 4))


def jacket(body, mo):
    c = S.standing(body, OF.top_region()).label(panels)
    c = c.clip(lambda c: np.minimum.reduce([OF.neck(c, 5.66, 0.9, 0.45), c.n[:, 1] - 1.30, hole(c), 0.55 - c.armw() + 9 * (c.n[:, 1] > 3.40)]))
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


def glove(body, mo, side):
    """Leather up over the elbow, creased where the arm bends."""
    s_ = 1 if side == 'l' else -1  # the base mesh faces the other way
    c = S.standing(body, lambda n: (np.abs(n[:, 0]) > 1.9) & (np.sign(n[:, 0]) == s_), 'body')
    c = c.clip(lambda c: c.arm()[0] - 0.52).subdivide(1)
    s, ang = c.arm()
    c.tag = np.zeros(len(c.f), int)
    c.push(0.10)
    c.push(0.04).relax(9, 0.55, soft(1.95, 2.1, s))  # no fingernails under leather
    fine = c.subdivide(1)
    s, ang = fine.arm()
    m = [np.arctan2(np.sin(ang[list(f)]).mean(), np.cos(ang[list(f)]).mean()) for f in fine.f]
    where = np.array([s[list(f)].mean() for f in fine.f])
    fine.tag = np.where(where < 1.92, (np.array(m) > 0).astype(int), 2)
    pin = np.maximum(soft(1.70, 1.95, s), 0.16 + 0.5 * soft(0.62, 0.54, s))
    out = S.sit(fine, mo, pin, shrink=-0.10, bend=0.5, stiff=25.0, shear=8.0, gravity=0.1, mass=0.15, thickness=0.07, frames=40, rest=10)
    out.tag = fine.tag
    return out


def build(body, rng):
    mo = S.Motion(body)
    nm = body.names
    J = jacket(body, mo)
    T.true_edges(J, 8, 4)
    tree = J.tree()
    parts = [Garment.of(J, 'jacket', 'main', 0.09, 0.6, calm=9).part()]
    N = J.normals()
    for L in J.loops():
        if np.abs(J.n[L][:, 0]).min() > 0.8:  # the armholes, bound in satin of their own
            parts.append(T.cord(T.smooth_closed(J.v[L] + N[L] * 0.02, 8), J.w[L], 0.13, 'main', 'binding', 8, True, nm))

    # The lapel: narrow at the waist, broad over the chest, and it goes on round the neck as the collar.
    E, En, Ew = T.follow(J, EDGE, 60, 10)
    u = np.linspace(0, 1, 60)
    width = np.interp(u, [0, 0.10, 0.28, 0.45, 0.75, 1.0], [3.1, 3.5, 3.9, 3.5, 2.2, 0.8])
    Tn = T.unit(np.gradient(E, axis=0))
    out = T.unit(np.cross(Tn, En))
    if out[20] @ np.array([1.0, 0.2, 0]) < 0:
        out = -out  # towards her right arm, away from the opening
    rows = []
    for k in (0.0, 0.05, 0.12, 0.3, 0.5, 0.7, 0.88, 1.0):
        rows.append(E + out * (width * k)[:, None] + En * (0.10 + 0.42 * np.sin(np.pi * min(k * 1.15 + 0.10, 1)) * (0.6 + 0.4 * np.sin(np.pi * u)))[:, None])
    M = np.stack(rows, 1)
    for _ in range(3):
        M = T.lay(M, [tree], np.array([0.10, 0.26, 0.40, 0.42, 0.36, 0.28, 0.22, 0.20]))
        M[1:-1] = M[1:-1] * 0.5 + (M[2:] + M[:-2]) * 0.25
    lap = T._two_sided('lapel', 'lapel', M, Ew, nm, 0.20)
    parts.append(lap.part())
    parts.append(T.cord(M[:, -1] + out * 0.06 + En * 0.03, Ew, 0.085, 'trim', 'edge', 8, False, nm))
    parts.append(T.cord(M[:, 0] + En * 0.10, Ew, 0.075, 'trim', 'edge', 8, False, nm))

    parts += collar(J, body, nm, tree)
    parts += belt(J, body, nm, tree)
    for side in ('l', 'r'):
        g = glove(body, mo, side)
        G = Garment.of(g, 'glove', 'glove', 0.09, 0.4, calm=5)
        parts.append(G.part())
        L = max(g.loops(), key=len)
        parts.append(T.cord(T.smooth_closed(g.v[L] + g.normals()[L] * 0.03, 8), g.w[L], 0.12, 'glove', 'hem', 8, True, nm))
    parts += OF.earrings(body, 'drop', 'ruby', 3.4) + OF.rings_on(body, [('l', 'middle', 'ruby')], gloved=True)
    parts += OF.trousers(body, 'trousers', 0.35, 'glove')
    edge = lambda y: np.interp(y, *ARMHOLE) - 0.22
    keep = lambda n, q: (n[1] > 5.2 and abs(n[0]) < 1.0) or (abs(n[0]) > edge(n[1]) and abs(n[0]) < 3.05 and n[1] > 3.2)
    return parts, keep


def collar(J, body, names, tree):
    """Tall, leaning away from the neck, its left end wrapped over the right: satin outside, black within, gold on the rim."""
    line = max((L for L in J.loops() if np.abs(J.n[L][:, 0]).max() < 1.0 and J.n[L][:, 1].mean() > 5), key=len)
    P = T.smooth_closed(J.v[line], 12)
    W = J.w[line]
    k = int(np.argmin(P[:, 2] - 0.8 * P[:, 0]))  # starts in front, a little to one side
    P, W = np.roll(P, -k, 0), np.roll(W, -k, 0)
    Q = T.resample(np.concatenate([P, W], 1), 80, True)
    Q = np.concatenate([Q, Q[:12]])  # it wraps
    P, W = Q[:, :3], Q[:, 3:]
    m = len(P)
    u = np.linspace(0, 1, m)
    up = T.unit((body.seat.P['head'] - body.seat.P['neck_01'])[None])[0]
    mid = P[:80].mean(0)
    O = P - mid
    O = T.unit(O - np.outer(O @ up, up))
    front = soft(0.0, -0.9, O[:, 2])
    h = 3.5 - 0.9 * front + 0.5 * soft(0.16, 0.0, u) - 1.1 * soft(0.90, 1.0, u)
    lift = 0.02 + 0.30 * soft(0.84, 0.90, u)  # the end that lies on top
    t = np.linspace(0, 1, 11)
    lean = 0.10 + 0.85 * t ** 1.8
    M = P[:, None] - up * 0.25 + up * (h[:, None] * t[None])[..., None] + O[:, None] * (lift[:, None] + 0.05 + lean[None] * (0.55 + 0.45 * front[:, None]))[..., None]
    M = np.maximum(M, -1e9)
    M = T.lay(M, [body.surface], 0.22)
    M[1:-1] = M[1:-1] * 0.5 + (M[2:] + M[:-2]) * 0.25
    # The skin of a neck moves with neck and head; a stiff collar mostly with the chest.
    out = [T._two_sided('collar', 'main', M, W, names, 0.20).part()]
    I = M[:, 1:] - O[:, None] * 0.15
    out.append(T._two_sided('lining', 'lapel', I, W, names, 0.08).part())
    out.append(T.cord(M[:, -1] + up * 0.09, W, 0.085, 'trim', 'edge', 8, False, names))
    p, n = M[4, 2] + O[4] * 0.45, O[4]
    v, f, uv = ellipsoid((0, 0, 0.05), (0.42, 0.42, 0.26), 12, 7)
    out.append(Part('stud', OF.place(v, p, n), f, 'ruby', uv, w=np.repeat(W[4][None], len(v), 0), smooth=False))
    a = np.linspace(0, 2 * np.pi, 25)
    ring = p + (np.outer(np.cos(a), OF.basis(n)[:, 0]) + np.outer(np.sin(a), OF.basis(n)[:, 1])) * 0.46
    out.append(T.cord(ring, np.repeat(W[4][None], 25, 0), 0.075, 'gold', 'stud', 7, False, names))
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
    t = np.linspace(0, 1, 26)
    half = np.interp(t, [0, 0.03, 0.10, 0.28, 0.40, 0.46, 0.50, 1.0], [0.05, 0.15, 0.20, 0.15, 0.20, 0.12, 0.058, 0.050])
    bend = {0: 0.34 * soft(0.82, 1.0, t) ** 1.2, 1: 0.13 * np.maximum(0, 1 - np.abs(t - 0.93) / 0.07), 2: 0.085 * np.sin((t - 0.70) * 62) * (t > 0.70)}[kind]
    path = a + np.outer(t * ln, d) + np.outer(bend, s) + n * 0.10
    v, f, uv = tube(path, half, 8, squash=0.32, side=s)
    p = Part('pick', v, f, 'gold', uv, w=np.repeat(w[None], len(v), 0))
    p.bones = names
    return [p]
