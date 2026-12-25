"""Brick's copper beard, full and combed in long waves, gathered in one gold bead; a moustache with its tips turned up."""
import numpy as np

import headform as HF
from faceshapes import Shapes
from locks import Tress, along, onto, slope, soft, spread, taper, trail, unit
from parts import Part, grid, spline

MOVES = ('open', 'smile', 'smirk', 'frown', 'pucker', 'grin')


def shape(p):
    """The beard's outer form."""
    q = np.asarray(p, np.float32).copy()
    q[..., 0] = np.abs(q[..., 0])
    d = HF.ell(q, (0, 6.42, 0.98), (0.725, 0.48, 0.590))
    d = HF.smin(d, HF.ell(q, (0.17, 6.05, 1.08), (0.400, 0.50, 0.430)), 0.30)
    return HF.smin(d, HF.ell(q, (0.655, 6.83, 0.670), (0.115, 0.42, 0.230)), 0.24)


def line(head):
    """Where a full beard starts, from under the lower lip along the cheek up to the ear: how far along, x, y, z."""
    y = head.f['mouth']['y']
    return np.array([[0, 0.16, 0.32, 0.48, 0.64, 0.80, 0.92, 1.0], [0.0, 0.18, 0.33, 0.48, 0.60, 0.69, 0.73, 0.74], [y - 0.100, y - 0.075, y + 0.040, y + 0.120, y + 0.215, y + 0.340, y + 0.450, y + 0.520], [1.55, 1.48, 1.32, 1.14, 0.96, 0.78, 0.66, 0.60]])


def edge(head, P):
    """Above zero where it grows: how far inside that line a point lies."""
    _, x, y, z = line(head)
    turn = np.degrees(np.arctan2(np.abs(P[:, 0]), P[:, 2] - 0.40))
    at = np.degrees(np.arctan2(x, z - 0.40))
    near = 0.05 - shape(P)
    return np.minimum(np.minimum(np.interp(turn, at, y) - P[:, 1], (P[:, 2] - 0.52) * 0.8), near)


def shadow(P):
    return np.maximum(soft(0.06, -0.02, shape(P)) * soft(0.2, 0.5, P[:, 2]), 0) * 0.8


def build(body, rng, grade=1.0):
    head = body.design
    sh = Shapes(head)
    mouth = head.f['mouth']
    whole = lambda p: HF.smin(head.masses(np.concatenate([np.abs(p[..., :1]), p[..., 1:]], -1)), shape(p), 0.10)
    hair = Tress()
    few, wide = (lambda n: max(4, int(n * grade))), min(1.9, grade ** -0.45)

    def riding(roots, loose=1.0):
        """A lock goes where the skin at its root goes, and swings with the jaw."""
        d = sh.all(roots, None, None, MOVES)
        w = sh.jaw(roots, sh.lower(roots))
        off = d['open'] - sh.swing(roots, w)
        return lambda i, X: {**{k: d[k][i] * loose for k in MOVES if k != 'open'}, 'open': sh.swing(X, w[i]) + off[i]}

    # ---- a solid form underneath ---------------------------------------------------------------------------------------
    C = np.array([0, 6.50, 0.72])
    a = np.linspace(-1.95, 1.95, 45 if grade > 0.6 else 23)
    b = np.linspace(0.62, -1.50, 27 if grade > 0.6 else 14)
    A, B = np.meshgrid(a, b)
    dirs = np.stack([np.sin(A) * np.cos(B), np.sin(B), np.cos(A) * np.cos(B)], -1).reshape(-1, 3)
    t = np.full(len(dirs), 1.6, np.float32)
    for _ in range(40):
        t -= np.clip(whole((C + dirs * t[:, None]).astype(np.float32)) + 0.050, -0.05, 0.3) * 0.8
    v = C + dirs * t[:, None]
    over = np.clip(-edge(head, v) + 0.02, 0, None)
    v = v - dirs * np.clip(over * 1.5, 0, 0.35)[:, None]  # above its edge it dives under the skin
    near, _ = onto(head, v)
    w = sh.jaw(near, sh.lower(near))
    hair.skin(v.reshape(*A.shape, 3), dirs.reshape(*A.shape, 3), 0.46, 40, moves=lambda X: {'open': sh.swing(X, w)})
    keep = (over[hair.f[-1]] < 0.16).any(1)
    hair.f[-1] = hair.f[-1][keep]

    # ---- locks --------------------------------------------------------------------------------------------------------
    rim = line(head)

    def comb(phase, curl):
        """Down, in toward the tip, and in long waves that neighbours share."""
        def flow(p, n, k):
            x, y = p[:, 0], p[:, 1]
            low = soft(6.55, 5.75, y)
            d = np.stack([-x * (0.26 + 1.35 * low), -np.ones(len(x)), 0.16 * soft(6.4, 5.9, y)], 1)
            d[:, 0] += curl * np.cos(y * 2 * np.pi / 0.50 + 2.0 * np.abs(x) + phase) * np.clip(x / 0.14, -1, 1) * (1 - 0.5 * low)
            return d
        return flow

    def roots(n, lo, hi):
        """Places over the beard: u is how high (0 its lowest roots … 1 along its edge), c how far round (−1 … 1)."""
        u = lo + (hi - lo) * np.sqrt(rng.random(n)) if lo < 0.5 else rng.uniform(lo, hi, n)
        c = spread(n, rng, -1, 1, 0.5)[rng.permutation(n)]
        far = np.abs(c) * np.interp(u, [0, 0.45, 1], [0.50, 0.90, 1.0])
        x0, top, z0 = (np.interp(far, rim[0], rim[k]) for k in (1, 2, 3))
        y0 = top - 0.010 - (1 - u) * np.interp(far, [0, 0.5, 1], [0.80, 0.80, 0.62])
        return np.stack([np.sign(c) * (x0 + 0.10 * soft(0.1, 0.4, far)), y0, z0 + 0.12], 1), u

    def coat(n, lo, hi, long, half, up, arch, cross, steps, strands, shade, curl=0.50, tip=0.40, flat=0.22):
        p, u = roots(few(n), lo, hi)
        k = len(p)
        P, N = trail(whole, p, comb(rng.normal(0, 0.22, k), curl), rng.uniform(*long, k), steps)
        t = np.linspace(0, 1, steps + 1)
        lift = -0.028 + (0.028 + up) * soft(0.0, flat, t) - 0.010 * soft(0.80, 1.0, t)
        lift = lift * np.where(u > 0.93, 0.6, 1.0)[:, None] + rng.uniform(-0.003, 0.006, (k, 1))
        P = P + N * lift[..., None]
        W = rng.uniform(*half, k)[:, None] * wide * taper(t, 0.22, tip, 0.03, 0.30)
        tone = shade[0] + (shade[1] - shade[0]) * soft(0.0, 0.75, t)
        hair.locks(P, N, W, rng, arch, cross, shade=tone * rng.uniform(0.80, 1.0, (k, 1)), strands=strands, moves=riding(P[:, 0]))

    step = 9 if grade > 0.6 else 5
    coat(112, 0.05, 0.98, (0.70, 1.05), (0.052, 0.080), 0.016, 0.34, 4 if grade > 0.6 else 3, step, 11, (0.46, 0.90))
    if grade > 0.2:
        coat(190, 0.10, 1.00, (0.45, 0.85), (0.022, 0.036), 0.026, 0.42, 3, step - 1, 6, (0.54, 1.0), 0.56, 0.35)
        coat(115, 0.96, 1.00, (0.20, 0.42), (0.013, 0.022), 0.012, 0.40, 3, 6, 4, (0.60, 0.95), 0.30, 0.25)  # its edge on the cheek: short and fine
    if grade > 0.6:
        coat(90, 0.10, 0.95, (0.35, 0.75), (0.008, 0.014), 0.036, 0.45, 3, 7, 3, (0.66, 1.0), 0.66, 0.30)
        p, _ = roots(34, 0.05, 0.75)  # a few hairs of their own mind
        P, N = trail(whole, p, comb(rng.normal(0, 1.0, len(p)), 0.8), rng.uniform(0.35, 0.60, len(p)), 7)
        t = np.linspace(0, 1, 8)
        P = P + N * (0.030 + rng.uniform(0.02, 0.07, (len(p), 1)) * t ** 1.5)[..., None]
        hair.locks(P, N, 0.0050 * (1 - 0.85 * t), rng, 0.5, 3, strands=2, moves=riding(P[:, 0]))

    # ---- the tuft under the bead --------------------------------------------------------------------------------------
    tip = onto(whole, np.array([[0.0, 5.45, 1.12]]), 0.0, 14)[0][0] + [0, 0.045, 0.0]
    chin = np.array([[0, head.f['chin'][0][1], head.f['chin'][0][2] + 0.15]])
    k = max(5, int(16 * grade))
    an = 2 * np.pi * (np.arange(k) + rng.uniform(-0.2, 0.2, k)) / k
    o = np.stack([np.cos(an), 0 * an, np.sin(an)], 1)
    t = np.linspace(0, 1, 8)
    long = rng.uniform(0.17, 0.25, (k, 1))
    P = tip + o[:, None] * (0.030 + 0.034 * np.sin(np.pi * t * 0.85))[None, :, None] + np.array([0, -1.0, 0.10]) * (0.02 + long * t)[..., None]
    hair.locks(P, np.repeat(o[:, None], 8, 1), 0.028 * wide * (1 - 0.95 * soft(0.25, 1, t)), rng, 0.5, 3, strands=6, shade=0.62 + 0.38 * t, moves=lambda i, X: riding(chin)(np.zeros(len(X), int), X))

    # ---- the moustache: from under the nose out and down, its tips turned up in a curl --------------------------------
    path = np.array([(0.006, 6.845), (0.10, 6.838), (0.21, 6.795), (0.33, 6.735), (0.45, 6.712), (0.555, 6.748), (0.612, 6.832), (0.590, 6.912), (0.528, 6.918), (0.512, 6.866)])
    g = spline(np.concatenate([path, np.zeros((len(path), 1))], 1), 30)[:, :2]
    lip = lambda x: np.stack([np.clip(x, -mouth['half'] * 1.05, mouth['half'] * 1.05), np.full(len(x), mouth['y'] + mouth['up'] + 0.03), np.full(len(x), 1.5)], 1)

    def with_lip(i, X):
        d = sh.all(lip(X[:, 0]), np.zeros(len(X)), None, MOVES)
        return {k_: d[k_] * 0.9 for k_ in MOVES}

    for s in (1, -1):
        base = np.stack([g[:, 0] * s, g[:, 1], np.full(30, 1.9)], 1).astype(np.float32)
        for _ in range(60):
            base[:, 2] -= np.clip(np.minimum(head(base), shape(base) + 0.03), -0.03, 0.2) * 0.8
        t = np.linspace(0, 1, 30)
        rad = np.interp(t, [0, 0.10, 0.30, 0.52, 0.72, 0.88, 1.0], [0.046, 0.062, 0.076, 0.064, 0.038, 0.020, 0.006])
        z = base[:, 2] + 0.55 * rad + 0.020
        z = np.maximum(z, np.interp(t, [0, 0.45, 0.7, 1], [0, 0, z[17] - 0.06, z[17] - 0.10]))
        mid = np.stack([base[:, 0], base[:, 1], z], 1).astype(float)
        T = along(mid[None])[0]
        U = unit(np.cross(np.cross(T, [0, 0, 1.0]), T))  # toward the viewer
        V = np.cross(T, U)
        # From the inside out: a few broad locks for the body, then many that start and end where they like.
        for count, deep, half, cross, strands, tone, loose in ((9, 0.66, 0.60, 4, 12, 0.50, 0.0), (21, 0.92, 0.30, 3, 7, 0.76, 1.0), (14, 1.06, 0.14, 3, 4, 0.90, 1.0)):
            k = max(4, int(count * min(1, grade * 1.4)))
            if grade < 0.2 and deep > 0.7:
                continue
            m = 13 if grade > 0.6 else 8
            an = np.pi * (-0.66 + 1.30 * (np.arange(k) + 0.5) / k) + rng.uniform(-0.1, 0.1, k)  # over the top, the front and the underside
            t0, t1 = rng.uniform(0, 0.45, k) * loose * (np.arange(k) % 3 > 0), 1 - rng.uniform(0, 0.36, k) * loose
            q = np.linspace(0, 1, m)
            at = t0[:, None] + (t1 - t0)[:, None] * q
            turn = an[:, None] + 0.55 * at + 0.10 * np.sin(5 * at + np.arange(k)[:, None])
            on = lambda x: np.stack([np.interp(at, t, x[:, c]) for c in range(3)], -1)
            r = np.interp(at, t, rad)
            O = unit(on(U)) * np.cos(turn)[..., None] + unit(on(V)) * np.sin(turn)[..., None]
            P = on(mid) + O * (r * deep)[..., None] * [1, 1, 0.85]
            W = r * half * min(1.5, wide) * taper(q, 0.18, 0.50, 0.05, 0.40) + 0.0015
            hair.locks(P, O, W, rng, 0.55, cross, strands=strands, shade=(tone + (1 - tone) * 0.6 * soft(0, 0.5, q)) * rng.uniform(0.86, 1.0, (k, 1)), moves=with_lip)

    # ---- the bead: a turned gold ring with a rounded waist ---------------------------------------------------------------
    prof = [(0.050, 0.060), (0.070, 0.058), (0.086, 0.030), (0.080, 0.0), (0.086, -0.030), (0.070, -0.058), (0.050, -0.060)]
    an = np.linspace(0, 2 * np.pi, 28, endpoint=False)
    G = np.stack([np.stack([r * np.cos(an), np.full(28, y), r * np.sin(an)], 1) for r, y in prof]) + tip
    v, f, uv = grid(G, close_u=True)
    bead = Part('bead', body.to_game(v), f, 'gold', uv, bone='beard')
    bead.morphs = {'open': body.to_game(sh.swing(v, np.ones(len(v))), True)}
    return [hair.part(body, 'beard'), bead]


def forearms(body, rng, grade=1.0):
    """The same copper on his forearms, sparse and soft, lying towards the outer side; none on the smallest bodies."""
    if grade < 0.2:
        return []
    from cloth import Cloth
    from parts import Part
    c = Cloth.of(body, lambda n: np.abs(n[:, 0]) > 2.2, 'body')
    s, ang = c.arm()
    N = c.normals()
    f = np.array([x for x in c.f if len(x) == 4])
    m, a = s[f].mean(1), np.arctan2(np.sin(ang[f]).mean(1), np.cos(ang[f]).mean(1))
    size = np.linalg.norm(np.cross(c.v[f[:, 2]] - c.v[f[:, 0]], c.v[f[:, 3]] - c.v[f[:, 1]]), axis=1)
    much = size * soft(0.98, 1.12, m) * soft(2.06, 1.80, m) * (0.12 + 0.88 * soft(-0.35, 0.65, np.cos(a + 1.9)))
    n, wide = (380, 0.030) if grade > 0.6 else (130, 0.052)
    pick = rng.choice(len(f), n, p=much / much.sum())
    share = rng.dirichlet(np.ones(4), n)
    root = np.einsum('ij,ijk->ik', share, c.v[f[pick]])
    up = unit(np.einsum('ij,ijk->ik', share, N[f[pick]]))
    w = np.einsum('ij,ijk->ik', share, c.w[f[pick]])
    P = body.seat.P
    d = np.array([unit(P[f'hand_{k}'] - P[f'lowerarm_{k}']) for k in ('r', 'l')])[(root[:, 0] < 0).astype(int)]
    side = np.cross(d, up) * np.where(root[:, :1] > 0, 1, -1)
    way = unit(d + side * rng.uniform(0.25, 0.95, (n, 1)) + rng.normal(0, 0.16, (n, 3)))
    way = unit(way - up * (way * up).sum(1, keepdims=True))
    k = 5 if grade > 0.6 else 4
    t = np.linspace(0, 1, k)
    long = rng.uniform(0.55, 1.05, n)
    line = root[:, None] + way[:, None] * (long[:, None] * t)[..., None] + up[:, None] * (0.01 + long[:, None] * (0.16 * np.sin(np.pi * 0.72 * t)))[..., None]
    hair = Tress()
    hair.locks(line, np.repeat(up[:, None], k, 1), wide * (1 - 0.85 * t) * rng.uniform(0.8, 1.2, (n, 1)), rng, 0.4, 3, shade=(0.72 + 0.28 * t) * rng.uniform(0.85, 1.0, (n, 1)), strands=3)
    v, col = np.concatenate(hair.v), np.concatenate(hair.col)
    p = Part('forearm', v, [tuple(x) for x in np.concatenate(hair.f).tolist()], 'hair', np.concatenate(hair.uv), w=np.repeat(w, k * 3, 0), color=col)
    p.lay, p.bones = unit(np.concatenate(hair.n)), body.names
    return [p]
