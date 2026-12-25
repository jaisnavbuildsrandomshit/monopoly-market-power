"""Costumes for the six high rollers, cut and draped with cloth.py. Returns parts and which skin to keep."""
import numpy as np

import cloth as K
import face as F
from parts import Part, ellipsoid, frames, grid, lathe, merge, spline, tube

soft = K.soft


# ---------------------------------------------------------------------------
# Cuts on the neutral mesh (decimetres). The table hides everything below about y = 2.8.
# ---------------------------------------------------------------------------

def neck(c, y=5.55, slope=0.9, x0=0.5, back=0.0):
    return y + back * soft(0.3, -0.2, c.n[:, 2]) - c.n[:, 1] + slope * np.maximum(0, np.abs(c.n[:, 0]) - x0)


def vee(c, bottom, top, x_top, x_bottom=0.0, power=1.0):
    """Opens the front in a V from (x_bottom, bottom) to (x_top, top)."""
    t = np.clip((c.n[:, 1] - bottom) / (top - bottom), 0, 1.5)
    open_ = np.where(c.n[:, 1] >= bottom, x_bottom + (x_top - x_bottom) * t ** power, -0.4 * np.clip((bottom - c.n[:, 1]) / 0.3, 0, 1) + x_bottom)
    return np.abs(c.n[:, 0]) - open_ + 6 * soft(0.55, 0.0, c.n[:, 2])


def sleeve(c, end):
    return end - np.where(c.armw() > 0.35, c.arm()[0], 0)


def top_region(low=0.0):
    return lambda n: (n[:, 1] > low - 0.6) | (np.abs(n[:, 0]) > 2.6)


def hem(c, low):
    return c.n[:, 1] - low + 99 * (c.armw() > 0.5)


def tailor(body, cut, gap=0.5, relax=5, res=1, pads=0.0, layer='helper-tights', region=None):
    c = K.Cloth.of(body, region or top_region(), layer).clip(cut)
    if res:
        c = c.subdivide(res)
    c.push(gap)
    if pads:
        d = np.linalg.norm((np.abs(c.n) - [1.42, 5.62, 0.1]) / [0.75, 0.5, 0.8], axis=1)
        c.v[:, 1] += pads * soft(1, 0, d)
        c.v[:, 0] += np.sign(c.n[:, 0]) * pads * 0.5 * soft(1, 0, d)
    c.relax(relax, 0.5)
    c.outside(body.surface, gap * 0.85)
    return c


def shell(body, lo, hi):
    """The trunk between two heights as one rounded form without hollows: what a lining is cut to."""
    from mathutils.bvhtree import BVHTree
    from scipy.spatial import ConvexHull
    n = body.neutral
    ids = np.array(body.vg['body'])
    arm = body.w[:, [i for i, k in enumerate(body.names) if k.split('_')[0] in ('upperarm', 'armtw', 'lowerarm', 'foretw1', 'foretw2', 'hand')]].sum(1)
    ids = ids[(n[ids][:, 1] > lo) & (n[ids][:, 1] < hi) & (arm[ids] < 0.15) & (np.abs(n[ids][:, 0]) < 1.55)]
    q = body.v[ids]
    h = ConvexHull(q)
    mid = q.mean(0)
    f = [t if np.cross(q[t[1]] - q[t[0]], q[t[2]] - q[t[0]]) @ (q[t[0]] - mid) > 0 else t[::-1] for t in h.simplices]
    return BVHTree.FromPolygons([tuple(x) for x in q], [tuple(int(i) for i in t) for t in f])


def smooth_front(c, amount=1.0, over=None, gap=0.2, form=None):
    """Cloth spans the chest in one clean curve, the way a lined bodice or a waistcoat does: it is pulled tight again
    and again and may never go under what it lies on (`over`) or inside its lining (`form`)."""
    q = np.stack([np.abs(c.n[:, 0]), c.n[:, 1], c.n[:, 2]], 1)
    d = np.linalg.norm((q - [0.55, 3.75, 1.2]) / [1.55, 1.75, 1.6], axis=1)
    m = soft(1.0, 0.45, d) * soft(0.45, 0.15, c.armw())
    for _ in range(max(1, int(8 * amount))):
        c.relax(12, 0.85, m)
        if over is not None:
            c.outside(over, gap, m > 0.02)
        if form is not None:
            c.outside(form, gap * 0.5, m > 0.12)
    c.relax(4, 0.6, m)
    return even(c)


def even(c, rounds=70):
    """The pattern this cloth is cut from has a knot of tiny faces on either side of the chest: they are ironed flat."""
    import human as H
    base = H.base_mesh()[0]
    ids = H.target('breast/nipple-size-incr')[0]
    for s in (1, -1):
        at = base[ids[np.sign(base[ids][:, 0]) == s]].mean(0)
        d = np.linalg.norm((c.n - at) / [0.42, 0.42, 0.9], axis=1)
        c.relax(rounds, 0.9, soft(1.0, 0.35, d))
    return c


def panel(c):
    """The part of a shirt that can be seen between the edges of an open jacket."""
    return (c.n[:, 2] > 0.35) & (np.abs(c.n[:, 0]) < 1.25) & (c.n[:, 1] < 5.25) & (c.n[:, 1] > 2.4) & (c.armw() < 0.3)


def settle(c, body, growth=0.05, cuff=None, obstacles=(), frames_=22, hold=(4.7, 5.4), bend=2.5):
    s, _ = c.arm()
    a = c.armw()
    pin = soft(hold[0], hold[1], c.n[:, 1]) * (1 - a)
    if cuff:
        pin = np.maximum(pin, soft(cuff - 0.08, cuff, s) * (a > 0.5) * 0.7)
    return K.drape(c, body, frames=frames_, growth=growth, pin=pin, obstacles=obstacles, bend=bend)


def pressed(c, body, clean, keep=0.22, slim=0.5, gap=0.34):
    """Tailored sleeves: a simulated sleeve bunches and folds into itself, so arms and shoulder caps go back
    to the clean cut and keep only a trace of the drape as creases. Above the elbow the skin underneath is
    left out, so the sleeve may be slimmer than the arm; from the elbow down it stays outside."""
    a = c.armw()
    s, _ = c.arm()
    m = soft(0.06, 0.45, a)
    upper = soft(0.92, 0.55, s)
    c.v += (clean - c.v) * (m * (1 - keep))[:, None]
    c.push(-slim * m * upper * soft(-0.35, 0.35, s) - 0.1 * m * (1 - upper))
    c.relax(10, 0.5, m)
    c.outside(body.surface, gap - (gap + slim * 0.8) * upper, a > 0.06)
    c.relax(3, 0.5, m)
    c.outside(body.surface, gap - (gap + slim) * upper, (a > 0.06) & (s > 0.6))
    # Below the button the front lies flat too.
    front = soft(2.75, 2.2, c.n[:, 1]) * (1 - a) * (c.n[:, 2] > -0.2)
    c.v += (clean - c.v) * (front * 0.8)[:, None]
    c.relax(14, 0.5, front)
    c.outside(body.surface, 0.42, front > 0.3)
    fold = np.exp(-((s - 1.0) / 0.16) ** 2) * np.cos((s - 1.0) * 34)  # cloth gathers at the elbow
    c.push(0.06 * np.maximum(fold, 0) * m)
    return c


def tuck(c, field, depth=0.15, over=0.30):
    """Eases an edge that another garment covers back toward the body, so it never shows through."""
    c.push(-depth * soft(over, 0.0, np.asarray(field(c), float)))
    return c


def seen(width, low, flare=(5.0, 5.3)):
    """The panel of a shirt that shows inside an open jacket, and all of it up at the collar."""
    return lambda c: np.minimum.reduce([width - np.abs(c.n[:, 0]) + 0.35 * soft(*flare, c.n[:, 1]), c.n[:, 1] - low, 0.75 - c.armw(), soft(0.0, 0.25, c.n[:, 2]) + 2 * soft(5.15, 5.4, c.n[:, 1]) - 0.5])


# ---------------------------------------------------------------------------
# Collars and lapels: one band that runs up a front edge, round the neck and down the other.
# ---------------------------------------------------------------------------

def opening(c, bottom, n=110):
    """The front edge as an ordered line from the wearer's left button, round the neck, to the right button."""
    best = None
    for loop in c.loops():
        q = c.n[loop]
        ok = (q[:, 1] > bottom) & (np.abs(q[:, 0]) < 2.2) & (c.w[loop][:, [i for i, k in enumerate(c.names) if k.startswith(('lowerarm', 'hand', 'foretw'))]].sum(1) < 0.2)
        if ok.sum() > 8 and (best is None or ok.sum() > best[1].sum()):
            best = (np.array(loop), ok)
    loop, ok = best
    if not ok.all():  # start the loop in the part we drop
        k = int(np.nonzero(~ok)[0][0])
        loop, ok = np.roll(loop, -k), np.roll(ok, -k)
        i = np.nonzero(ok)[0]
        loop = loop[i[0]:i[-1] + 1]
    else:  # a closed neckline: start at the front
        k = int(np.argmax(c.n[loop][:, 2] - np.abs(c.n[loop][:, 0])))
        loop = np.roll(loop, -k)
        loop = np.concatenate([loop, loop[:1]])
    if c.n[loop[len(loop) // 4]][0] < 0:
        loop = loop[::-1]
    N = c.normals()
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c.v[loop], axis=0), axis=1))])
    s = np.linspace(0, L[-1], n)
    pick = lambda A: np.stack([np.interp(s, L, A[loop][:, k]) for k in range(A.shape[1])], 1)
    v, nn, nt, w = pick(c.v), pick(N), pick(c.n), pick(c.w)
    nn /= np.linalg.norm(nn, axis=1, keepdims=True)
    k = np.array([1, 4, 6, 4, 1]) / 16
    for _ in range(3):  # iron out the steps left by the cut
        p = np.pad(v, ((2, 2), (0, 0)), 'reflect', reflect_type='odd')
        v = sum(k[j] * p[j:j + n] for j in range(5))
    return v, nn, nt, w


def band(c, line, width, stand=None, lift=0.22, thick=0.16, mat='lapel', name='lapel', sweep=None, tree=None, fluff=0.0):
    """A folded band along `line`: width(u), stand(u) and sweep(u) (slides the free edge along the line)."""
    v, N, nt, w = line
    n = len(v)
    u = np.linspace(0, 1, n)
    W = np.array([width(x) for x in u])
    St = np.array([stand(x) if stand else 0.0 for x in u])
    Sw = np.array([sweep(x) if sweep else 0.0 for x in u])
    T = np.gradient(v, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    O = np.cross(N, T)
    mid = v.mean(0)
    if np.sum((v + O - mid)[:, [0, 2]] ** 2) < np.sum((v - O - mid)[:, [0, 2]] ** 2):
        O = -O
    tree = tree or c.tree()
    up = np.array([0, 1.0, 0])

    def lay(p, h):
        out = np.empty_like(p)
        for i, x in enumerate(p):
            hit, nn, _, d = tree.find_nearest(tuple(x))
            hit, nn = np.array(hit), np.array(nn)
            if nn @ N[i] < 0:
                nn = -nn
            s = (x - hit) @ nn
            out[i] = hit + nn * h if s < h or not St[i] else x
        return out

    top = v + up * St[:, None] + N * 0.10
    rings = [v - N * 0.12 - O * 0.05, top - O * 0.10, top + N * lift * 1.1]
    for k in (0.3, 0.62, 0.9, 1.0):
        p = v + O * (W * k)[:, None] + T * (Sw * k ** 1.5)[:, None] + up * (St * (1 - k) ** 1.2)[:, None]
        rings.append(lay(p + N * lift, lift + thick * (0.6 if k < 0.95 else 0.2)))
    p = v + O * (W * 0.97)[:, None] + T * (Sw * 0.95)[:, None]
    rings.append(lay(p, 0.05))
    P = np.stack(rings, 1)  # along the line × across it
    if fluff:  # a fleece has no straight edge
        g = np.random.default_rng(5).normal(0, 1, P.shape[:2] + (1,))
        P[:, 2:] = P[:, 2:] + (N[:, None] * np.abs(g[:, 2:]) * 0.7 + O[:, None] * g[:, 2:] * 0.6) * fluff
    vv, f, uv = grid(P, uv_scale=(1.0, 12.0))
    side = np.einsum('ij,ij->i', np.cross(P[:, 4] - P[:, 3], np.roll(P[:, 3], -1, 0) - P[:, 3])[:-1], N[:-1]).sum()
    if side < 0:
        f = [x[::-1] for x in f]
    ww = np.repeat(w, P.shape[1], 0)
    return Part(name, vv, f, mat, uv, w=ww)


def lapels(kind, wide):
    """(width, stand, sweep) for a tailored front; u = 0 and 1 at the button, 0.5 behind the neck."""
    a, b = 0.30, 0.345  # where the lapel meets the collar

    def width(u):
        x = min(u, 1 - u)
        if kind == 'shawl':
            return wide * (np.interp(x, [0, 0.04, 0.16, 0.28, 0.40, 0.5], [0.10, 0.42, 0.95, 1.0, 0.72, 0.62]))
        if x < a:
            return wide * np.interp(x, [0, 0.03, 0.14, a - 0.03, a], [0.10, 0.35, 0.80, 1.05, 1.18 if kind == 'peak' else 0.98])
        if x < b:
            return wide * np.interp(x, [a, a + 0.012, b - 0.012, b], [1.18 if kind == 'peak' else 0.98, 0.38, 0.38, 0.78])
        return wide * np.interp(x, [b, 0.42, 0.5], [0.80, 0.66, 0.62])

    def stand(u):
        x = min(u, 1 - u)
        return np.interp(x, [0, 0.27, 0.36, 0.5], [0, 0, 0.75, 0.95])

    def sweep(u):
        x = min(u, 1 - u)
        s = 1 if u < 0.5 else -1
        if kind == 'peak' and x < a + 0.006:
            return s * wide * 0.55 * soft(a - 0.10, a, x)
        return 0.0

    return width, stand, sweep


def shirt_collar(points=1.6, wide=1.7, stand=1.0, spread=0.7):
    def width(u):
        x = min(u, 1 - u)
        return wide * np.interp(x, [0, 0.05, 0.16, 0.5], [1.25, 1.08, 0.88, 0.80])

    def st(u):
        return stand

    def sweep(u):
        x = min(u, 1 - u)
        s = -1 if u < 0.5 else 1
        return s * points * spread * soft(0.13, 0.0, x)

    return width, st, sweep


# ---------------------------------------------------------------------------
# Small things.
# ---------------------------------------------------------------------------

def on(c, x, y, front=True, tree=None):
    """The point, normal and weights of a garment nearest a neutral position."""
    q = np.stack([c.n[:, 0], c.n[:, 1]], 1)
    ok = (c.n[:, 2] > 0.35) if front else (c.n[:, 2] < 0.2)
    ok &= c.armw() < 0.5
    ids = np.nonzero(ok)[0]
    d = np.linalg.norm(q[ids] - [x, y], axis=1)
    k = ids[np.argsort(d)[:4]]
    ww = 1 / np.maximum(np.sort(d)[:4], 1e-3)
    ww /= ww.sum()
    N = c.normals()
    n = ww @ N[k]
    return ww @ c.v[k], n / np.linalg.norm(n), ww @ c.w[k]


def basis(n, up=(0, 1, 0)):
    x = np.cross(up, n)
    x /= np.linalg.norm(x)
    y = np.cross(n, x)
    return np.stack([x, y, n], 1)


def place(v, p, n, spin=0.0):
    B_ = basis(n)
    c, s = np.cos(spin), np.sin(spin)
    R = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
    return p + v @ R.T @ B_.T


def button(c, x, y, r=0.42, mat='button', lift=0.12):
    p, n, w = on(c, x, y)
    v, f, uv = lathe([(0.001, 0.20), (0.35, 0.18), (0.62, 0.14), (0.80, 0.20), (0.95, 0.20), (1.0, 0.10), (0.96, 0.0), (0.001, -0.02)], 20)
    v = np.stack([v[:, 0], v[:, 2], v[:, 1]], 1) * r
    return Part('button', place(v, p + n * lift, n), [q[::-1] for q in f], mat, uv, w=np.repeat(w[None], len(v), 0))


# Piping and braid are drawn a little bolder than life, and so is everything that glitters.
THICK = dict(roll=0.85, cuff=0.85)


def hoop(path_v, w, radius, mat, name='trim', sides=8, closed=False):
    """A tube along a line that already carries weights."""
    radius = np.asarray(radius) * THICK.get(name, 0.80)
    v, f, uv = tube(path_v, radius, sides, cap=not closed)
    ww = np.repeat(w, sides, 0)
    if not closed:
        ww = np.concatenate([ww, w[:1], w[-1:]])
    return Part(name, v, f, mat, uv * [1, 30], w=ww)


def neck_path(body, drop_front, drop_back=0.25, rx=0.62, n=72, gap=0.18, surfaces=None, y0=5.45):
    """A necklace line: a ring round the neck base, hanging lower in front, resting on the skin or cloth."""
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    nb = body.neutral
    P = []
    # Work in game space around the neck joint.
    J = body.seat.P['neck_01']
    s = float(np.mean(np.asarray(body.spec['scale']))) * 5
    for t in a:
        front = (1 + np.cos(t)) / 2
        r = rx * (1 + 0.55 * front * drop_front)
        P.append([J[0] + np.sin(t) * r * s * (1 - 0.30 * front * min(1, drop_front)), J[1] - 0.25 * s + (-(drop_front * front**1.5) - drop_back * (1 - front)) * s * 0.55, J[2] - 0.35 * s * front + (0.15 - np.cos(t) * r * 0.9) * s])
    P = np.array(P)
    trees = surfaces or [body.surface]
    W = []
    for i, p in enumerate(P):
        best = None
        for tr in trees:
            hit, nn, fi, d = tr.find_nearest(tuple(p))
            hit, nn = np.array(hit), np.array(nn)
            h = (p - hit) @ nn
            if best is None or h < best[0]:
                best = (h, hit, nn)
        P[i] = best[1] + best[2] * gap
    for _ in range(4):
        P = P * 0.5 + (np.roll(P, 1, 0) + np.roll(P, -1, 0)) * 0.25
    ids, ws = body.nearest(P)
    return P, body.skin_weights(ids, ws)


def beads(P, w, r, mat, every=1.0, name='beads', shape='bead', closed=True):
    """Spheres or links set along a line."""
    Q = np.concatenate([P, P[:1]]) if closed else np.asarray(P)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))])
    n = max(6, int(L[-1] / (2 * r * every)))
    s = (np.arange(n) + 0.5) / n * L[-1]
    c = np.stack([np.interp(s, L, Q[:, k]) for k in range(3)], 1)
    W = np.concatenate([w, w[:1]]) if closed else np.asarray(w)
    cw = np.stack([np.interp(s, L, W[:, k]) for k in range(W.shape[1])], 1)
    t = np.gradient(c, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    v, f, uv, wo, off = [], [], [], [], 0
    for i in range(n):
        if shape == 'bead':
            a, b, u = ellipsoid((0, 0, 0), (r, r, r), 12, 8)
        else:
            th = np.linspace(0, 2 * np.pi, 10, endpoint=False)
            ring = np.stack([np.cos(th) * r * 1.25, np.sin(th) * r * 0.80, 0 * th], 1)
            rings = []
            for q in np.linspace(0, 2 * np.pi, 4, endpoint=False):
                nrm = np.stack([np.cos(th), np.sin(th), 0 * th], 1)
                rings.append(ring + nrm * np.cos(q) * r * 0.30 + np.array([0, 0, 1]) * np.sin(q) * r * 0.30)
            G = np.array(rings)
            G = np.concatenate([G, G[:1]])
            a, b, u = grid(G, close_u=True)
            x = t[i]
            up = np.array([0, 1, 0]) if abs(x[1]) < 0.8 else np.array([0, 0, 1.0])
            y = np.cross(up, x)
            y /= np.linalg.norm(y)
            z = np.cross(x, y)
            an = (np.pi / 2 if i % 2 else 0) + 0.5
            y, z = y * np.cos(an) + z * np.sin(an), z * np.cos(an) - y * np.sin(an)
            a = a @ np.stack([x, y, z])
        v.append(a + c[i]); uv.append(u)
        f += [tuple(k + off for k in q) for q in b]
        wo.append(np.repeat(cw[i][None], len(a), 0))
        off += len(a)
    return Part(name, np.concatenate(v), f, mat, np.concatenate(uv), w=np.concatenate(wo))


def rings_on(body, picks, mat='gold', gloved=False):
    """Finger rings: (side, finger, stone colour material or None)."""
    out = []
    for s, finger, stone in picks:
        a, b = body.seat.P[f'{finger}_01_{s}'], body.seat.P[f'{finger}_02_{s}']
        d = (b - a) / np.linalg.norm(b - a)
        c = a + (b - a) * 0.52
        # Radius from the skin round the finger.
        ids = body.vg['body']
        q = body.v[ids]
        t = (q - c) @ d
        off = np.linalg.norm((q - c) - t[:, None] * d, axis=1)  # from the bone: only this finger, not its neighbours
        near = q[(np.abs(t) < 0.45) & (off < 0.72)]
        r = np.quantile(np.linalg.norm((near - c) - ((near - c) @ d)[:, None] * d, axis=1), 0.7) + (0.12 if gloved else 0.0) if len(near) else 0.45
        ctr = c + ((near - c) - ((near - c) @ d)[:, None] * d).mean(0) if len(near) else c
        up = np.array([0, 1, 0]) - d * d[1]
        up /= np.linalg.norm(up)
        sd = np.cross(up, d)
        th = np.linspace(0, 2 * np.pi, 28, endpoint=False)
        prof = [(-0.20, 0.01), (-0.185, 0.12), (0.0, 0.17), (0.185, 0.12), (0.20, 0.01)]
        R = np.array([[ctr + d * x + (up * np.cos(k) + sd * np.sin(k)) * (r * 1.02 + h) for k in th] for x, h in prof])
        v, f, uv = grid(R, close_u=True)
        out.append(Part('ring', v, f, mat, uv, bone=f'{finger}_01_{s}'))
        if stone:
            v, f, uv = ellipsoid((0, 0, 0), (0.46, 0.30, 0.40), 10, 5)
            out.append(Part('stone', ctr + up * (r + 0.30) + v[:, :1] * sd + v[:, 1:2] * up + v[:, 2:] * d, f, stone, uv, bone=f'{finger}_01_{s}', smooth=False))
    return out


def watch(body, s='l', mat='gold', dial='enamel'):
    a, b = body.seat.P[f'lowerarm_{s}'], body.seat.P[f'hand_{s}']
    d = (b - a) / np.linalg.norm(b - a)
    c = b - d * 1.7
    q = body.v[body.vg['body']]
    t = (q - c) @ d
    near = q[(np.abs(t) < 0.5) & (np.linalg.norm(q - c, axis=1) < 4)]
    up = np.array([0, 1, 0]) - d * d[1]
    up /= np.linalg.norm(up)
    sd = np.cross(up, d)
    y, x = (near - c) @ up, (near - c) @ sd
    ry, rx, cy, cx = np.ptp(y) / 2 + 0.12, np.ptp(x) / 2 + 0.12, (y.max() + y.min()) / 2, (x.max() + x.min()) / 2
    ctr = c + up * cy + sd * cx
    th = np.linspace(0, 2 * np.pi, 40, endpoint=False)
    prof = [(-0.60, 0.0), (-0.57, 0.13), (-0.24, 0.19), (0.24, 0.19), (0.57, 0.13), (0.60, 0.0)]
    R = np.array([[ctr + d * x_ + up * np.cos(k) * (ry + h) + sd * np.sin(k) * (rx + h) for k in th] for x_, h in prof])
    v, f, uv = grid(R, close_u=True)
    bone = f'foretw2_{s}'
    out = [Part('strap', v, f, mat, uv * [30, 1], bone=bone)]
    v, f, uv = lathe([(0.001, 0.42), (0.92, 0.42), (0.98, 0.50), (1.12, 0.48), (1.16, 0.2), (1.1, 0.0)], 32)
    M = lambda v: ctr + up * ry + v[:, :1] * sd * 1.10 + v[:, 1:2] * up * 1.0 + v[:, 2:] * d * 1.10
    n_in = 32 * 1
    out.append(Part('case', M(v), [q[::-1] for q in f], mat, uv, bone=bone))
    v, f, uv = lathe([(0.001, 0.46), (0.90, 0.44)], 32)
    out.append(Part('dial', M(v), [q[::-1] for q in f], dial, uv, bone=bone))
    return out


def earrings(body, style='drop', stone='gem', L=3.0):
    """Hang from the lobes on their own little springs."""
    out = []
    L *= 0.88
    z = 0.86
    n = body.neutral
    ids = np.array(body.vg['body'])
    for s, k in (('l', 1), ('r', -1)):
        lobe = ids[np.argsort(np.linalg.norm(n[ids] - [k * 0.80, 6.93, 0.36], axis=1))[:5]]
        p = body.v[lobe].mean(0) + np.array([-k * 0.25, -0.15, -0.2])
        bone = f'ear_{s}'
        body.springs[bone] = dict(parent='head', points=[p, p - [0, L, 0]], stiff=60, damp=5)
        items = []
        v, f, uv = ellipsoid(p, (0.30 * z, 0.30 * z, 0.30 * z), 10, 6)
        items.append(Part('stud', v, f, stone, uv, bone=bone, smooth=False))
        if style == 'drop':
            v, f, uv = tube(np.array([p, p - [0, L * 0.42, 0]]), 0.045, 6)
            items.append(Part('wire', v, f, 'gold', uv, bone=bone))
            for q, r in ((0.42, 0.34), (0.60, 0.26)):
                v, f, uv = ellipsoid(p - [0, L * q, 0], (r * z, r * 1.3 * z, r * z), 8, 5)
                items.append(Part('g', v, f, stone, uv, bone=bone, smooth=False))
            v, f, uv = lathe([(0.001, 0.0), (0.42, -0.5), (0.52, -0.95), (0.36, -1.35), (0.001, -1.55)], 9)
            items.append(Part('g', v * [z, 0.9 * z, 0.8 * z] + p - [0, L * 0.70, 0], [q[::-1] for q in f], stone, uv, bone=bone, smooth=False))
        elif style == 'hoop':
            t = np.linspace(0, 2 * np.pi, 33)
            r = L * 0.42
            ring = np.stack([0 * t, np.cos(t) * r - r, np.sin(t) * r], 1) + p
            v, f, uv = tube(ring, 0.105, 8, cap=False)
            items.append(Part('hoop', v, f, 'gold', uv, bone=bone))
        elif style == 'pearl':
            v, f, uv = ellipsoid(p - [0, 0.55, 0], (0.38, 0.43, 0.38), 14, 9)
            items.append(Part('pearl', v, f, 'pearl', uv, bone=bone))
        out += items
    return out


# ---------------------------------------------------------------------------
# Legs and shoes: simple, since the table hides them.
# ---------------------------------------------------------------------------

def trousers(body, mat='main', gap=0.45, shoe='shoe', sole='sole'):
    c = K.Cloth.of(body, lambda n: (n[:, 1] < 2.5) & (np.abs(n[:, 0]) < 2.2 + 0.5 * (n[:, 1] < 0.6)) & (n[:, 1] > -7.6)).clip(lambda c: np.minimum(c.n[:, 1] + 7.1, 0.5 - c.armw()))
    c.push(gap).relax(6, 0.5)
    c.outside(body.surface, gap * 0.8)
    c = c.subdivide(1)
    q = np.abs(c.n[:, 1] + 3.7)
    c.push(0.18 * np.sin(c.n[:, 1] * 9 + np.sin(c.n[:, 0] * 5)) * np.exp(-(q / 0.7) ** 2))
    return [c.part('trousers', mat), *shoes(body, shoe, sole)]


def shoes(body, mat='shoe', sole='sole', heel=0.0):
    c = K.Cloth.of(body, lambda n: (n[:, 1] < -7.15) & (np.abs(n[:, 0]) < 3.2), 'body')
    c.push(0.28).relax(10, 0.6)
    c.v[:, 1] = np.maximum(c.v[:, 1], 0.12)
    return [c.part('shoes', mat)]


def gown_skirt(body, mat='main', hemline=1.0):
    """A long skirt over the lap, falling from the knees."""
    P = body.seat.P
    hip, knee, foot = P['pelvis'], (P['calf_l'] + P['calf_r']) / 2, (P['foot_l'] + P['foot_r']) / 2
    kx = abs(P['calf_l'][0])
    path = spline([hip + [0, 5.0, 0.6], hip + [0, 1.5, -1.0], hip + [0, 1.0, -6.0], knee + [0, 0.6, 3.5], knee + [0, -1.5, -2.6], knee + [0, -9, -2.2], [0, hemline, foot[2] - 2.0]], 30)
    wx = np.interp(np.linspace(0, 1, 30), [0, 0.12, 0.3, 0.5, 0.65, 1], [5.2, 6.8, kx + 3.7, kx + 3.3, kx + 3.4, kx + 4.8])
    wz = np.interp(np.linspace(0, 1, 30), [0, 0.12, 0.3, 0.5, 0.65, 1], [4.3, 4.9, 4.0, 3.5, 3.7, 4.8])
    t = np.gradient(path, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    X = np.array([1.0, 0, 0])
    a = np.linspace(0, 2 * np.pi, 64, endpoint=False)
    rings = []
    for i in range(30):
        up = np.cross(t[i], X)
        k = i / 29
        fold = 1 + 0.05 * k**1.5 * np.sin(a * 9 + 2 * np.sin(a * 2)) * np.clip(k * 2 - 0.6, 0, 1)
        sq = lambda c_, p: np.sign(c_) * np.abs(c_) ** p
        rings.append(path[i] + np.outer(sq(np.cos(a), 0.85) * wx[i] * fold, X) + np.outer(sq(np.sin(a), 0.85) * wz[i] * fold, up))
    v, f, uv = grid(np.array(rings), close_u=True, uv_scale=(8, 8))
    ids, ws = body.nearest(v)
    w = body.skin_weights(ids, ws)
    # The lap follows both thighs evenly, so the skirt never tears between the knees.
    nm = body.names
    for k in ('thigh', 'calf', 'foot', 'ball'):
        L_, R_ = nm.index(f'{k}_l'), nm.index(f'{k}_r')
        s = w[:, L_] + w[:, R_]
        m = soft(-5, 5, v[:, 0])
        w[:, R_], w[:, L_] = s * m, s * (1 - m)
    return Part('skirt', v, f, mat, uv, w=w)


# ---------------------------------------------------------------------------
# Pieces that several of them wear.
# ---------------------------------------------------------------------------

def _finish(c, name, mat, rim=True, sub=1, depth=0.35, roll=0.13, **kw):
    if sub:
        c = c.subdivide(sub)
    if rim:
        c = c.rim(depth, roll)
    return c.part(name, mat, **kw)


def suit(body, bottom=3.05, gap=0.55, pads=0.55, cuff=1.90, kind='peak', wide=2.6, growth=0.055, shirt_mat='second', lapel_mat='lapel', shirt_v=None, open_neck=4.75, x_top=0.62, collar=None, relax=6, main='main', flare=(5.0, 5.3), collar_lift=0.75):
    """A shirt with an open collar under a tailored jacket. Returns (parts, jacket, shirt)."""
    parts = []
    sh = tailor(body, lambda c: np.minimum.reduce([neck(c, 5.62, 0.9, 0.45), vee(c, open_neck, 5.6, 0.36, 0.0, 0.8), hem(c, 1.2), sleeve(c, 0.9)]), 0.22, 3)
    # The collar follows the whole shirt's neckline; after that only the panel that shows is kept.
    whole = sh.subdivide(1)
    ln = opening(whole, open_neck + 0.02)
    show = seen(0.98, 2.75, flare)
    sh_f = tuck(whole.clip(show), show)
    parts.append(sh_f.part('shirt', shirt_mat))
    w, st, sw = shirt_collar(*(collar or (1.5, 1.9, 0.9)))
    j = tailor(body, lambda c: np.minimum.reduce([neck(c, 5.60, 0.85, 0.50), vee(c, bottom, 5.55, x_top, 0.02, 0.85), hem(c, 0.2), sleeve(c, cuff)]), gap, relax, pads=pads)
    clean = j.v.copy()
    j = pressed(settle(j, body, growth, cuff), body, clean, 0.45)
    j.outside(body.surface, 0.44, (j.armw() > 0.5) & (j.arm()[0] > 1.55))  # room for the shirt cuff
    j.outside(sh_f.tree(), 0.22, panel(j))
    jf = j.subdivide(1)
    parts.append(jf.rim(0.4, 0.14).part('jacket', main))
    line = opening(jf, bottom + 0.02)
    lw, ls, lsw = lapels(kind, wide)
    parts.append(band(jf, line, lw, ls, sweep=lsw, mat=lapel_mat, lift=0.24))
    # The shirt collar sits over the lapels at the neck.
    parts.append(band(sh_f, ln, w, st, sweep=sw, mat=shirt_mat, name='collar', lift=collar_lift, tree=jf.tree() if collar and len(collar) > 4 else None))
    for y in (bottom - 0.10, bottom - 0.75):
        parts.append(button(jf, -0.10, y, 0.46))
    return parts, jf, sh_f


def cuffs(body, end=2.04, mat='second', link='gold'):
    out = []
    c = K.Cloth.of(body, lambda n: np.abs(n[:, 0]) > 3.0).clip(lambda c: np.minimum(c.arm()[0] - 1.80, end - c.arm()[0]))
    c = c.subdivide(1)
    c.push(0.46).relax(8, 0.5)
    c.outside(body.surface, 0.42)
    tuck(c, lambda c: c.arm()[0] - 1.80, 0.26, 0.06)
    out.append(c.rim(0.2, 0.09).part('cuffs', mat))
    return out


def _bodice(body, cut, mat='main', gap=0.16, relax=4, sub=2):
    c = tailor(body, cut, gap, relax, 1)
    smooth_front(c, 1.0, body.surface, gap, shell(body, 3.05, 4.70))
    f = c.subdivide(sub - 1)
    f.outside(body.surface, gap * 0.9)
    return even(f, 40)


def c_arm_top(g):
    """Where a long glove ends: its hem is kept even."""
    return soft(0.75, 0.45, g.arm()[0])


def c_mean(c, loop):
    return float(c.n[loop][:, 1].mean())


def smooth_loop(v, w, times=6):
    for _ in range(times):
        v = v * 0.5 + (np.roll(v, 1, 0) + np.roll(v, -1, 0)) * 0.25
    return np.concatenate([v, v[:1]]), np.concatenate([w, w[:1]])


def settle_path(body, path, gap):
    P = np.array(path)
    for i, p in enumerate(P):
        hit, n, _, _ = body.surface.find_nearest(tuple(p))
        hit, n = np.array(hit), np.array(n)
        if (p - hit) @ n < gap:
            P[i] = hit + n * gap
    for _ in range(3):
        P[1:-1] = P[1:-1] * 0.5 + (P[2:] + P[:-2]) * 0.25
    ids, ws = body.nearest(P)
    return P, body.skin_weights(ids, ws)


def faced(v, f, away):
    """Turns a patch so that it faces along `away` (one direction per vertex)."""
    v = np.asarray(v, float)
    t = np.array([x[:3] for x in f])
    q = v[t]
    n = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])
    return [tuple(x)[::-1] for x in f] if np.einsum('ij,ij->i', n, np.broadcast_to(away, v.shape)[t[:, 0]]).sum() < 0 else f


def track(c, pts, n=40, front=True, smooth=6):
    """A line drawn on a garment through neutral (x, y) points: positions, normals and weights along it."""
    q = spline([(x, y, 0.0) for x, y in pts], n)
    row = [on(c, x, y, front) for x, y in q[:, :2]]
    P, N, W = (np.array([r[k] for r in row]) for k in range(3))
    for _ in range(smooth):
        P[1:-1] = P[1:-1] * 0.5 + (P[2:] + P[:-2]) * 0.25
        N[1:-1] = N[1:-1] * 0.5 + (N[2:] + N[:-2]) * 0.25
        W[1:-1] = W[1:-1] * 0.5 + (W[2:] + W[:-2]) * 0.25
    return P, N / np.linalg.norm(N, axis=1, keepdims=True), W


def strap(line, half, mat, name='strap', lift=0.08, thick=0.24, dome=1.2):
    """A flat band laid along a track: leather, braid or a sash."""
    P, N, W = line
    T = np.gradient(P, axis=0)
    S = np.cross(N, T)
    S /= np.maximum(np.linalg.norm(S, axis=1, keepdims=True), 1e-9)
    h = np.broadcast_to(np.asarray(half, float), (len(P),))[:, None]
    G = np.stack([P + S * h * o + N * (lift + y) for o, y in ((-1, -0.1), (-1, thick), (0, thick * dome), (1, thick), (1, -0.1))], 1)
    v, f, uv = grid(G, uv_scale=(1, 8))
    return Part(name, v, faced(v, f, np.repeat(N, 5, 0)), mat, uv, w=np.repeat(W, 5, 0))


def braid(line, r, mat='trim', name='braid', lift=0.12):
    P, N, W = line
    return hoop(P + N * (lift + r * 0.4), W, r, mat, name, 7)


def stand_collar(body, line, height, mat, lean=0.35, gap=0.30, trim=None, open_=0.0, thick=0.26, lining=None):
    """A collar that stands up round the neck from a neckline; `open_` is how much is left out at the front."""
    v, N, nt, w = line
    n = len(v)
    u = np.linspace(0, 1, n)
    keep = (u >= open_) & (u <= 1 - open_)
    v, N, w, u = v[keep], N[keep], w[keep], u[keep]
    for _ in range(12):
        v[1:-1] = v[1:-1] * 0.5 + (v[2:] + v[:-2]) * 0.25
    A = body.seat.P['head'] - body.seat.P['neck_01']
    A /= np.linalg.norm(A)
    c = v.mean(0)
    out = v - c
    out -= A * (out @ A)[:, None]
    out /= np.linalg.norm(out, axis=1, keepdims=True)
    H = np.array([height(x) if callable(height) else height for x in u])
    rows = []
    for k in np.linspace(0, 1, 6):
        p = v + A * (H * k)[:, None] - out * (lean * k)
        for i, x in enumerate(p):
            hit, nn, _, _ = body.surface.find_nearest(tuple(x))
            hit, nn = np.array(hit), np.array(nn)
            if (x - hit) @ nn < gap:
                p[i] = hit + nn * gap
        rows.append(p)
    outer = [p + out * thick for p in rows]
    parts = []
    for side, S_ in ((1, [rows[0] + out * thick * 0.2, *outer, rows[-1] + A * 0.05]), (-1, [rows[-1] + A * 0.05, *rows[::-1]])):
        G = np.stack(S_, 1)
        vv, f, uv = grid(G, uv_scale=(1, 12))
        parts.append(Part('stand', vv, faced(vv, f, np.repeat(out, G.shape[1], 0) * side), mat if side > 0 else lining or mat, uv, w=np.repeat(w, G.shape[1], 0)))
    if trim:
        parts.append(hoop(outer[-1] + A * 0.02, w, 0.17, trim, 'edge', 7))
        parts.append(hoop(outer[0] + out * 0.02 + A * 0.05, w, 0.15, trim, 'edge', 7))
        for i in (0, -1):
            parts.append(hoop(np.array([r[i] for r in outer]), np.repeat(w[i][None], 6, 0), 0.15, trim, 'edge', 7))
    return parts


def armband(c, body, side, at_, half, mat, lift=0.36, name='garter'):
    """A band round a sleeve, `at_` of the way from the shoulder (0) to the elbow (1) or the wrist (2)."""
    s, _ = c.arm()
    k = 1 if side == 'r' else -1
    m = (c.armw() > 0.6) & (np.sign(c.v[:, 0]) == k)
    near = np.nonzero(m & (np.abs(s - at_) < 0.07))[0]
    P = body.seat.P
    a, b = (P[f'upperarm_{side}'], P[f'lowerarm_{side}']) if at_ < 1 else (P[f'lowerarm_{side}'], P[f'hand_{side}'])
    d = (b - a) / np.linalg.norm(b - a)
    q = c.v[near]
    ctr = q.mean(0)
    up = np.cross(d, [0, 0, 1.0])
    up /= np.linalg.norm(up)
    sd = np.cross(d, up)
    th = np.linspace(0, 2 * np.pi, 40, endpoint=False)
    ang = np.arctan2((q - ctr) @ sd, (q - ctr) @ up) % (2 * np.pi)
    rad = np.linalg.norm((q - ctr) - ((q - ctr) @ d)[:, None] * d, axis=1)
    o = np.argsort(ang)
    rr = np.interp(th, np.r_[ang[o] - 2 * np.pi, ang[o], ang[o] + 2 * np.pi], np.tile(rad[o], 3))
    for _ in range(8):
        rr = np.maximum(rr * 0.5 + (np.roll(rr, 1) + np.roll(rr, -1)) * 0.25, rr * 0.985)
    xs = (-half - 0.07, -half, half, half + 0.07)
    G = np.stack([ctr + d * x + (np.cos(th)[:, None] * up + np.sin(th)[:, None] * sd) * (rr + h)[:, None] for x, h in zip(xs, (0.05, lift, lift, 0.05))])
    v, f, uv = grid(G, close_u=True)
    # It moves with the cloth it is wrapped round.
    from scipy.spatial import cKDTree
    dist, idx = cKDTree(c.v).query(v, 4)
    ww = 1 / np.maximum(dist, 1e-3)
    ww /= ww.sum(1, keepdims=True)
    return Part(name, v, faced(v, f, v - np.repeat(np.array([ctr + d * x for x in xs]), 40, 0)), mat, uv, w=np.einsum('ij,ijk->ik', ww, c.w[idx]))


def wool(path, radius, weights, mat='lapel', lumps=(4, 1.75), depth=0.20, sides=32):
    """Shearling the way it is drawn: a fat roll with a cloud's outline."""
    P = np.asarray(path, float)
    n = 90
    s0 = np.linspace(0, 1, len(P))
    s = np.linspace(0, 1, n)
    P = np.stack([np.interp(s, s0, P[:, k]) for k in range(3)], 1)
    W = np.stack([np.interp(s, s0, weights[:, k]) for k in range(weights.shape[1])], 1)
    r = np.interp(s, np.linspace(0, 1, len(radius)), radius)
    t, S, U = frames(P)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    row = L / (lumps[1] * 1.15)
    k = np.floor(row)
    bump = np.abs(np.sin(np.pi * row))[:, None] ** 0.55 * np.abs(np.sin(lumps[0] * (a[None] + (k[:, None] % 2) * np.pi / lumps[0] / 2 + 0.35 * np.sin(k * 2.3)[:, None]))) ** 0.55
    rr = r[:, None] * (1 - depth + 2 * depth * bump)
    G = P[:, None] + (np.cos(a)[None, :, None] * S[:, None] + np.sin(a)[None, :, None] * U[:, None]) * rr[..., None]
    v, f, uv = grid(G, close_u=True)
    v = np.concatenate([v, P[:1], P[-1:]])
    last = (n - 1) * sides
    f += [(n * sides, (j + 1) % sides, j) for j in range(sides)] + [(n * sides + 1, last + j, last + (j + 1) % sides) for j in range(sides)]
    f = faced(v, f, np.concatenate([(G - P[:, None]).reshape(-1, 3), -t[:1], t[-1:]]))
    # The hollows between the tufts are shaded.
    col = np.concatenate([(0.45 + 0.55 * bump).ravel(), [0.6, 0.6]])
    return Part('wool', v, f, mat, np.concatenate([uv, [[0, 0], [1, 1]]]), w=np.concatenate([np.repeat(W, sides, 0), W[:1], W[-1:]]), color=col)


def gloves(body, top, mat='glove', edge=None, gap=0.13):
    """Gloves from the fingertips to `top` along the arm (1 is the elbow, 2 the wrist)."""
    g = K.Cloth.of(body, lambda n: np.abs(n[:, 0]) > 2.0, 'body').clip(lambda c: c.arm()[0] - top).subdivide(1)
    g.push(gap)
    if top < 1:
        g.relax(3, 0.5, soft(top + 0.33, top + 0.03, g.arm()[0]))
    g.outside(body.surface, gap * 0.8)
    g.push(0.05).relax(9, 0.55, soft(1.95, 2.1, g.arm()[0]))  # no fingernails under leather or satin
    parts = [g.part('gloves', mat)]
    for loop in g.loops():
        q = np.array(loop)
        if len(q) > 20:
            v, w = smooth_loop(g.v[q] + g.normals()[q] * 0.10, g.w[q])
            parts.append(hoop(v, w, 0.20 if edge else 0.14, edge or mat, 'edge', 7, True))
    return parts


def rolled_shirt(body, end=1.10, gap=0.42, mat='second', open_neck=4.62, collar=(1.5, 1.8, 0.9), hole=None, low=3.20, over=None):
    """A shirt with the sleeves rolled above the elbow. Returns its parts and the cloth that shows."""
    sh = tailor(body, lambda c: np.minimum.reduce([neck(c, 5.62, 0.9, 0.45), vee(c, open_neck, 5.6, 0.34, 0.0, 0.8), hem(c, 1.0), sleeve(c, end)]), gap, 5)
    sh = settle(sh, body, 0.085, end)
    show = lambda c: np.maximum.reduce([np.minimum(0.15 - hole(c), c.n[:, 1] - 3.10 + 9 * (c.armw() > 0.5)), np.minimum.reduce([0.98 - np.abs(c.n[:, 0]) if over is None else 0.16 - over(c), c.n[:, 1] - low, c.n[:, 2] - 0.2]), np.minimum(c.n[:, 1] - 5.12, 0.95 - np.abs(c.n[:, 0]))])
    whole = sh.subdivide(1)
    line = opening(whole, open_neck + 0.02)
    sf = tuck(whole.clip(show), show, 0.16, 0.30)
    parts = [sf.part('shirt', mat)]
    w, st, sw = shirt_collar(*collar)
    parts.append(band(whole, line, w, st, sweep=sw, mat=mat, name='collar', lift=0.35))
    for loop in sf.loops():
        q = np.array(loop)
        if (sf.armw()[q] > 0.5).all() and sf.arm()[0][q].mean() > 0.6:
            side = 'r' if sf.v[q][:, 0].mean() > 0 else 'l'
            d = body.seat.arms[side]['axis']
            for k, (r, o) in enumerate(((0.46, 0.20), (0.52, 0.34), (0.44, 0.18))):
                v, ww = smooth_loop(sf.v[q] + sf.normals()[q] * o, sf.w[q], 8)
                parts.append(hoop(v - d * (k - 0.6) * 0.72, ww, r, mat, 'roll', 9, True))
    return parts, sf, whole


def waistcoat(body, under, hole, bottom=3.3, top=5.45, x_top=0.80, mat='main', gap=0.62):
    vest = tailor(body, lambda c: np.minimum.reduce([neck(c, top, 0.55, 0.62), vee(c, bottom, top, x_top, 0.02, 0.72), hem(c, 0.3), hole(c)]), gap, 6)
    smooth_front(vest, 1.0, under.tree(), 0.25, shell(body, 2.1, 4.75))
    vest.outside(under.tree(), 0.22, vest.armw() < 0.4)
    vf = even(vest.subdivide(1), 40)
    return [vf.rim(0.3, 0.13).part('vest', mat)], vf


def medal(line_at, r=0.95, mat='trim', points=8, stone='gem'):
    """A star on the chest: a faceted plate with a stone in the middle."""
    p, n, w = line_at
    a = np.linspace(0, 2 * np.pi, points * 2, endpoint=False)
    rr = np.where(np.arange(points * 2) % 2 == 0, r, r * 0.46)
    ring = np.stack([np.cos(a) * rr, np.sin(a) * rr, np.zeros(points * 2)], 1)
    v = np.concatenate([ring + [0, 0, 0.02], [[0, 0, 0.42]], [[0, 0, -0.1]]])
    m = points * 2
    f = [(i, (i + 1) % m, m) for i in range(m)] + [((i + 1) % m, i, m + 1) for i in range(m)]
    out = [Part('medal', place(v, p + n * 0.2, n), f, mat, np.zeros((len(v), 2)), w=np.repeat(w[None], len(v), 0), smooth=False)]
    v, f, uv = ellipsoid((0, 0, 0.40), (r * 0.27, r * 0.27, r * 0.16), 10, 5)
    out.append(Part('medal', place(v, p + n * 0.2, n), f, stone, uv, w=np.repeat(w[None], len(v), 0), smooth=False))
    return out


# ---------------------------------------------------------------------------
# The six costumes.
# ---------------------------------------------------------------------------

def zara(body, rng):
    """A worn leather flight jacket with a shearling collar, a henley and a silk scarf."""
    parts = []
    tee = tailor(body, lambda c: np.minimum.reduce([neck(c, 5.42, 0.9, 0.55, 0.15), hem(c, 1.0), sleeve(c, 0.55)]), 0.20, 3)
    smooth_front(tee, 1.0, body.surface, 0.18, shell(body, 3.05, 4.70))
    whole = even(tee.subdivide(1), 40)
    tf = tuck(whole.clip(seen(1.10, 2.34)), seen(1.10, 2.34))
    parts.append(tf.part('tee', 'trousers'))
    j = tailor(body, lambda c: np.minimum.reduce([neck(c, 5.56, 0.85, 0.52), vee(c, 2.35, 5.5, 0.62, 0.06, 0.75), hem(c, 0.2), sleeve(c, 1.80)]), 0.55, 7, pads=0.18)
    smooth_front(j, 0.7, body.surface, 0.4)
    clean = j.v.copy()
    j = pressed(settle(j, body, 0.10, 1.80, bend=1.6), body, clean, 0.62, 0.05, 0.45)
    j.outside(tf.tree(), 0.22, panel(j))
    jf = j.subdivide(1)
    parts.append(jf.rim(0.35, 0.12).part('jacket', 'main'))
    line = opening(jf, 2.37)
    # The zip, then the shearling from one lapel round the neck to the other.
    parts.append(hoop(line[0] + line[1] * 0.10, line[3], 0.17, 'brass', 'zip', 6))
    w, st, sw = lapels('shawl', 3.5)
    parts.append(band(jf, line, w, lambda u: np.interp(min(u, 1 - u), [0, 0.20, 0.34, 0.5], [0, 0, 0.55, 0.85]), sweep=sw, lift=0.62, thick=0.52, mat='lapel', name='shearling', fluff=0.10))
    for q in (0.42, 0.58):  # seams that run from the shoulder down
        side = 1 if q < 0.5 else -1
        parts.append(braid(track(jf, [(side * 1.18, 5.20), (side * 1.14, 4.40), (side * 1.02, 3.50), (side * 0.95, 2.60)], 30), 0.07, 'main', 'seam', 0.0))
    # The scarf: one loose turn, a knot, and its tails tucked in.
    Q, w = neck_path(body, 0.40, drop_back=0.0, gap=0.62, rx=0.54)
    v, f, uv = _fold_tube(Q + [0, 0.55, 0], 0.62)
    parts.append(Part('scarf', v, f, 'second', uv, w=np.repeat(np.concatenate([w, w[:1]]), 18, 0)))
    k = int(np.argmin(Q[:, 2]))
    knot = Q[k] + [0.25, 0.05, -0.40]
    v, f, uv = ellipsoid((0, 0, 0), (0.72, 0.62, 0.55), 18, 10)
    v = v * (1 + 0.10 * np.sin(np.arctan2(v[:, 1], v[:, 0]) * 6 + v[:, 2] * 3))[:, None]
    parts.append(Part('scarf', v + knot, f, 'second', uv * 4, w=np.repeat(w[k][None], len(v), 0)))
    for x1, L, wd, lift in ((0.22, 1.05, 0.78, 0.26), (0.02, 0.78, 0.70, 0.40)):
        t = track(tf, [(0.05, 5.10), (0.08 + x1 * 0.4, 4.75), (x1, 4.30), (x1 + 0.03, 5.10 - L * 1.45)], 30)
        t[0][:3] = knot * np.array([[0.6], [0.35], [0.15]]) + t[0][:3] * np.array([[0.4], [0.65], [0.85]])
        parts.append(_tail(t, np.interp(np.linspace(0, 1, 30), [0, 0.2, 1], [0.35, 0.75, 1.0]) * wd, 'second', lift))
    # Pilot's wings over the heart.
    p, nn, ww = on(jf, -1.26, 4.42)
    for s in (1, -1):
        for k in range(3):
            v, f, uv = ellipsoid((0, 0, 0), (0.70 - 0.15 * k, 0.125, 0.09), 8, 5)
            v = v @ np.array([[np.cos(0.22 * k * s), np.sin(0.22 * k * s), 0], [-np.sin(0.22 * k * s), np.cos(0.22 * k * s), 0], [0, 0, 1]]) + [s * (0.73 - 0.12 * k), 0.13 - 0.20 * k, 0]
            parts.append(Part('wings', place(v, p + nn * 0.20, nn), f, 'gold', uv, w=np.repeat(ww[None], len(v), 0)))
    v, f, uv = ellipsoid((0, 0, 0.05), (0.28, 0.28, 0.17), 12, 6)
    parts.append(Part('wings', place(v, p + nn * 0.20, nn), f, 'gold', uv, w=np.repeat(ww[None], len(v), 0)))
    parts += knit_cuffs(jf, body, 1.80, 'accent')
    parts += gloves(body, 1.86) + trousers(body, 'trousers') + earrings(body, 'hoop', 'gold', 2.7)
    keep = lambda n, q: n[1] > 5.2 and abs(n[0]) < 1.0
    return parts, keep


def _tail(line, half, mat, lift, folds=5, name='tail'):
    """The end of a scarf: a strip of silk with soft pleats along it."""
    P, N, W = line
    T = np.gradient(P, axis=0)
    S = np.cross(N, T)
    S /= np.maximum(np.linalg.norm(S, axis=1, keepdims=True), 1e-9)
    h = np.broadcast_to(np.asarray(half, float), (len(P),))[:, None]
    q = np.linspace(-1, 1, 13)
    t = np.linspace(0, 1, len(P))[:, None]
    ripple = 0.13 * np.cos(q[None] * folds * 1.6 + 1.2 * np.sin(t * 5)) * np.clip(1.25 - t, 0.3, 1)
    rows = [P + S * h * o * 0.92 + N * (lift + ripple[:, k:k + 1]) for k, o in enumerate(q)]
    back = [r - N * 0.09 for r in rows[::-1]]
    G = np.stack(rows + back, 1)
    v, f, uv = grid(G, close_u=True, uv_scale=(2, 8))
    return Part(name, v, faced(v, f, np.repeat(N, G.shape[1], 0) * np.tile(np.r_[np.ones(13), -np.ones(13)], len(P))[:, None]), mat, uv, w=np.repeat(W, G.shape[1], 0))


def _fold_tube(Q, r, sides=18):
    """A closed roll of cloth with soft pleats running along it: vertices, faces, coordinates."""
    P = np.concatenate([Q, Q[:1]])
    t, S, U = frames(P)
    a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    s = np.linspace(0, 2 * np.pi, len(P))
    rr = r * (1 + 0.16 * np.sin(5 * a[None] + 2.4 * np.sin(2 * s)[:, None]) + 0.08 * np.sin(9 * a[None] + 3 * s[:, None]))
    G = P[:, None] + (np.cos(a)[None, :, None] * S[:, None] + np.sin(a)[None, :, None] * U[:, None] * 1.25) * rr[..., None]
    v, f, uv = grid(G, close_u=True, uv_scale=(1.5, 8))
    return v, faced(v, f, (G - P[:, None]).reshape(-1, 3)), uv


def knit_cuffs(c, body, end, mat):
    """Ribbed bands at the ends of the sleeves."""
    out = []
    s, _ = c.arm()
    for loop in c.loops():
        q = np.array(loop)
        if (c.armw()[q] > 0.5).all() and s[q].mean() > end - 0.4:
            side = 'r' if c.v[q][:, 0].mean() > 0 else 'l'
            d = body.seat.P[f'hand_{side}'] - body.seat.P[f'lowerarm_{side}']
            d /= np.linalg.norm(d)
            v, w = smooth_loop(c.v[q], c.w[q], 8)
            for k in range(3):
                out.append(hoop(v + d * (k * 0.52 - 0.15) - (v - v[:-1].mean(0)) * (0.05 + 0.05 * k), w, 0.40, mat, 'cuff', 8, True))
    return out


def ruby(body, rng):
    """A red dress with a high collar and gold piping, black gloves past the elbow, and rather a lot of rubies."""
    def cut(c):
        x = np.abs(c.n[:, 0])
        arm = np.interp(c.n[:, 1], [3.6, 4.0, 4.5, 5.0, 5.5, 5.8], [2.2, 1.52, 1.34, 1.30, 1.36, 1.40]) - x
        return np.minimum.reduce([neck(c, 5.62, 0.9, 0.45), arm + 6 * (c.n[:, 1] < 3.55), hem(c, 0.4), sleeve(c, 0.02) + 2 * (x < 1.45)])

    f = _bodice(body, cut, gap=0.18)
    parts = [f.rim(0.2, 0.08).part('dress', 'main', 0.2), gown_skirt(body)]
    for loop in f.loops():
        q = np.array(loop)
        if c_mean(f, loop) > 3.0 and np.abs(f.n[q][:, 0]).mean() > 0.8:
            v, w = smooth_loop(f.v[q] + f.normals()[q] * 0.10, f.w[q])
            parts.append(hoop(v, w, 0.17, 'trim', 'edge', 7, True))
    parts += stand_collar(body, opening(f, 5.0), 2.1, 'main', 0.25, 0.20, 'trim', 0.012, 0.16)
    # The closure: piping from the throat to the arm, held by three knots.
    line = track(f, [(0.03, 5.50), (-0.20, 5.22), (-0.62, 5.02), (-1.02, 4.72), (-1.26, 4.28)], 36)
    parts.append(braid(line, 0.16))
    for k in (3, 15, 27):
        p, n, w = (x[k] for x in line)
        for s in (1, -1):
            v, g, uv = ellipsoid((s * 0.46, 0, 0), (0.44, 0.14, 0.13), 8, 5)
            parts.append(Part('knot', place(v, p + n * 0.24, n, 0.9), g, 'gold', uv, w=np.repeat(w[None], len(v), 0)))
        v, g, uv = ellipsoid((0, 0, 0.08), (0.22, 0.22, 0.18), 9, 6)
        parts.append(Part('knot', place(v, p + n * 0.24, n), g, 'ruby', uv, w=np.repeat(w[None], len(v), 0), smooth=False))
    parts += gloves(body, 0.62, edge='trim') + earrings(body, 'drop', 'ruby', 3.4) + rings_on(body, [('r', 'ring', 'ruby'), ('l', 'middle', 'ruby')], gloved=True)
    parts += shoes(body, 'glove')
    # Skin ends just inside the armhole: any further in and it shows through when she throws her arms up.
    edge = lambda y: np.interp(y, [3.6, 4.0, 4.5, 5.0, 5.5, 5.8], [2.2, 1.52, 1.34, 1.30, 1.36, 1.40]) - 0.20
    keep = lambda n, q: (n[1] > 5.3 and abs(n[0]) < 1.0) or (abs(n[0]) > edge(n[1]) and abs(n[0]) < 3.35 and n[1] > 3.4)
    return parts, keep


def brick(body, rng):
    """Shirt sleeves rolled over forearms like bollards, a mustard waistcoat, arm garters, a watch chain."""
    hole = lambda c: np.interp(c.n[:, 1], [3.50, 3.85, 4.20, 4.70, 5.20, 5.60], [2.05, 1.60, 1.42, 1.32, 1.38, 1.44]) - np.abs(c.n[:, 0])
    parts, sf, whole = rolled_shirt(body, 1.04, 0.40, 'second', 4.95, (1.3, 1.7, 0.9), hole, 4.05, lambda c: vee(c, 4.15, 5.45, 0.74, 0.02, 0.72))
    v, vf = waistcoat(body, whole, hole, 4.15, 5.45, 0.74, gap=0.86)
    parts += v
    ln = opening(vf, 4.17)
    parts.append(hoop(ln[0] + ln[1] * 0.12, ln[3], 0.20, 'lapel', 'piping'))
    parts.append(braid(track(vf, [(0.0, 4.12), (0.0, 3.4), (0.0, 2.6), (0.0, 1.8)], 30), 0.10, 'lapel', 'placket', 0.02))
    for y in (3.92, 3.50, 3.08, 2.66, 2.24):
        parts.append(button(vf, -0.10, y, 0.42, 'button'))
    # The chain across his front, pocket to pocket, in two swags.
    a, b = track(vf, [(1.0, 3.02), (0.98, 3.0)], 4), track(vf, [(-1.02, 3.0), (-1.0, 3.02)], 4)
    pin = track(vf, [(-0.16, 2.90), (-0.12, 2.88)], 4)
    mid = lambda L: (L[0].mean(0) + L[1].mean(0) * 0.55, L[2].mean(0))
    (p0, w0), (p1, w1), (p2, w2) = mid(a), mid(pin), mid(b)
    tree = vf.tree()
    for sag, r in ((1.7, 0.135),):
        for (q0, u0), (q1, u1), k in (((p0, w0), (p1, w1), 1.0), ((p1, w1), (p2, w2), 0.62)):
            t = np.linspace(0, 1, 40)[:, None]
            line = q0 * (1 - t) + q1 * t - np.array([0, 1.0, 0]) * sag * k * (1 - (2 * t - 1) ** 2)
            for i, q in enumerate(line):  # a real curve, held just clear of the cloth
                hit, nn, _, _ = tree.find_nearest(tuple(q))
                hit, nn = np.array(hit), np.array(nn)
                nn = nn if nn[2] < 0 else -nn
                if (q - hit) @ nn < 0.45:
                    line[i] = hit + nn * 0.45
            for _ in range(12):
                line[1:-1] = line[1:-1] * 0.5 + (line[2:] + line[:-2]) * 0.25
            parts.append(beads(line, u0 * (1 - t) + u1 * t, r, 'gold', 0.92, 'chain', 'link', False))
    for x in (1.02, -1.04):
        parts.append(strap(track(vf, [(x - 0.32, 3.00), (x, 3.03), (x + 0.32, 3.00)], 12), 0.20, 'lapel', 'welt', 0.06, 0.20))
    # Garters above the elbow, and knuckles full of gold.
    parts += [armband(sf, body, side, 0.52, 0.26, 'lapel', 0.12) for side in ('r', 'l')]
    parts += rings_on(body, [('r', 'middle', None), ('r', 'pinky', 'ruby'), ('l', 'ring', None)]) + watch(body, 'l')
    parts += trousers(body)
    keep = lambda n, q: (n[1] > 5.2 and abs(n[0]) < 1.1) or (n[1] > 4.4 and abs(n[0]) < 0.7 and n[2] > 0.4) or abs(n[0]) > 2.90
    return parts, keep


def vik(body, rng):
    """A teal lab coat with the collar up, a magenta bow tie, round amber glasses and a pocket full of tools."""
    parts, j, sh = suit(body, bottom=2.75, gap=0.62, pads=0.42, cuff=1.72, kind='notch', wide=2.5, growth=0.075, open_neck=5.25, x_top=0.66, collar=(1.0, 1.5, 0.8), collar_lift=0.45)
    parts += cuffs(body, 1.98)
    # The bow tie, a little crooked.
    p, n, w = on(sh, 0.0, 5.30)
    p = p + n * 0.55 + [0, 0.30, 0]
    z = 0.62
    tilt = 0.10
    for s_ in (1, -1):
        t = np.linspace(0, 1, 9)
        a = np.linspace(-1, 1, 9)
        half = np.interp(t, [0, 0.25, 0.8, 1.0], [0.42, 0.78, 1.22, 1.15])
        X = np.outer(np.ones(9), t * 2.55 * s_).T
        Y = np.outer(half, a)
        Z = 0.62 * np.sin(np.pi * np.clip(t * 0.92 + 0.08, 0, 1))[:, None] * (1 - 0.55 * np.abs(a)[None] ** 2) + 0.10 * np.cos(a * 9)[None] * (1 - t[:, None])
        front = np.stack([X, Y, Z], -1) * z
        back = np.stack([X, Y, -0.25 - 0.1 * Z], -1) * z
        G = np.concatenate([front, back[:, ::-1]], 1)
        v, f, uv = grid(G, close_u=True)
        v2 = place(v, p, n, tilt)
        parts.append(Part('bow', v2, faced(v2, f, v2 - (p + n * 0.1)), 'accent', uv, w=np.repeat(w[None], len(v), 0)))
    v, f, uv = ellipsoid((0, 0, 0.32 * z), (0.42 * z, 0.52 * z, 0.42 * z), 10, 7)
    parts.append(Part('bow', place(v, p, n, tilt), f, 'accent', uv, w=np.repeat(w[None], len(v), 0)))
    # Pens, a screwdriver and a very small wrench.
    p, n, w = on(j, 1.04, 4.18)
    for dx, m, L in ((-0.42, 'brass', 2.5), (-0.08, 'enamel', 2.8), (0.28, 'pencil', 2.6)):
        v, f, uv = lathe([(0.001, L * 0.5), (0.09, L * 0.5 - 0.16), (0.14, L * 0.5 - 0.24), (0.14, -L * 0.5), (0.001, -L * 0.5)], 10)
        parts.append(Part('pen', place(np.stack([v[:, 0] + dx, v[:, 1] + 0.7, v[:, 2] + 0.28], 1), p, n), [q[::-1] for q in f], m, uv, w=np.repeat(w[None], len(v), 0)))
    P_ = np.stack([np.stack([np.linspace(-1.35, 1.35, 9), np.full(9, yy), np.full(9, zz)], 1) for yy, zz in [(-1.7, 0.03), (-1.65, 0.20), (0.15, 0.24), (0.20, 0.16), (0.18, 0.03)]])
    v, f, uv = grid(P_)
    v2 = place(v, p, n)
    parts.append(Part('pocket', v2, faced(v2, f, np.repeat(n[None], len(v), 0)), 'main', uv, w=np.repeat(w[None], len(v), 0)))
    parts += glasses(body) + trousers(body, 'trousers') + rings_on(body, [('l', 'ring', None)], 'brass') + watch(body, 'r', 'brass')
    keep = lambda n, q: (n[1] > 5.2 and abs(n[0]) < 1.0) or abs(n[0]) > 3.75
    return parts, keep


def glasses(body, r=1.46, wire=0.135, mat='brass'):
    """Round frames that sit on the nose, with amber glass."""
    out = []
    eyes = [body.eye_ball(s)[0] for s in ('l', 'r')]
    R = body.eye_ball('l')[1]
    r = r * R
    front = min(body.anchor(0.0, 7.16)[2][2] - 0.05, *(e[2] - R * 1.12 for e in eyes))
    a = np.linspace(0, 2 * np.pi, 41)
    ear = [body.v[body.vg['body'][np.argmin(np.linalg.norm(body.neutral[body.vg['body']] - [k * 0.80, 7.30, 0.30], axis=1))]] for k in (1, -1)]
    rings = []
    for e, k in zip(eyes, (1, -1)):
        side = np.sign(e[0])
        c = np.array([e[0] + side * 0.10 * R, e[1] - 0.05 * R, front])
        turn = side * 0.13
        d = np.array([np.sin(turn), 0.0, -np.cos(turn)])
        x = np.array([np.cos(turn), 0.0, np.sin(turn)])
        ring = c + np.outer(np.cos(a), x) * r + np.outer(np.sin(a), [0, 1.0, 0]) * r
        v, f, uv = tube(ring, wire * R * 1.05, 8, cap=False)
        out.append(Part('frame', v, f, mat, uv, bone='head'))
        t = np.linspace(0.001, 1, 5)
        G = np.stack([c + (np.outer(np.cos(a[:-1]), x) + np.outer(np.sin(a[:-1]), [0, 1.0, 0])) * r * k_ + d * 0.10 * R * (1 - k_**2) for k_ in t])
        v, f, uv = grid(G, close_u=True)
        out.append(Part('lens', v, faced(v, f, np.repeat(d[None], len(v), 0)), 'glass', np.stack([(v - c) @ x / r * 0.5 + 0.5, (v[:, 1] - c[1]) / r * 0.5 + 0.5], 1), bone='head'))
        rings.append((c, x, side))
        E = ear[0] if side == np.sign(ear[0][0]) else ear[1]
        hinge = c + x * side * r * 1.02
        path = spline([hinge, hinge + (E - hinge) * [0.75, 0.15, 0.30] + [side * 0.25, 0, 0], E + [side * 0.35, 0.10, 0], E + [side * 0.1, -0.7, 1.0]], 16)
        for i, q in enumerate(path[2:], 2):
            hit, nn, _, _ = body.surface.find_nearest(tuple(q))
            hit, nn = np.array(hit), np.array(nn)
            if (q - hit) @ nn < 0.16:
                path[i] = hit + nn * 0.16
        v, f, uv = tube(path, 0.115 * R, 6)
        out.append(Part('frame', v, f, mat, uv, bone='head'))
    (c0, x0, s0), (c1, x1, s1) = rings
    m0, m1 = c0 - x0 * s0 * r, c1 - x1 * s1 * r
    mid = (m0 + m1) / 2 + [0, 0.35 * R, -0.12 * R]
    v, f, uv = tube(spline([m0, mid, m1], 12), 0.130 * R, 7)
    out.append(Part('frame', v, f, mat, uv, bone='head'))
    return out


def odile(body, rng):
    """Midnight velvet strewn with crystals, a collar that stands away from the neck, diamonds, long satin gloves."""
    def cut(c):
        x = np.abs(c.n[:, 0])
        v_ = vee(c, 4.62, 5.70, 0.74, 0.0, 0.80)
        return np.minimum.reduce([neck(c, 5.60, 0.85, 0.62), v_, hem(c, 0.4), sleeve(c, 1.72)])

    f = _bodice(body, cut, gap=0.20)
    parts = [f.rim(0.2, 0.08).part('dress', 'main', 0.2), gown_skirt(body)]
    line = opening(f, 4.64)
    parts.append(hoop(line[0] + line[1] * 0.14, line[3], 0.20, 'trim', 'edge'))
    # The collar: rises behind the head from one side of the neckline to the other.
    v, N, nt, w = line
    n = len(v)
    a, b = int(n * 0.20), int(n * 0.80)
    v, w = v[a:b].copy(), w[a:b]
    for _ in range(20):
        v[1:-1] = v[1:-1] * 0.5 + (v[2:] + v[:-2]) * 0.25
    u = np.linspace(-1, 1, len(v))
    J = body.seat.P['neck_01']
    lift = np.cos(u * np.pi / 2) ** 0.55
    side = np.sign(v[:, 0].copy()) * np.abs(u) ** 0.8
    rows = []
    for t in np.linspace(0, 1, 9):
        H = (1.0 + 5.6 * lift) * t
        out_x = (0.7 + 3.1 * np.abs(np.sin(u * np.pi * 0.62)) ** 0.9) * t ** 0.85 * np.sign(v[:, 0]) * np.minimum(np.abs(v[:, 0]) / 0.8, 1)
        out_z = (2.4 * np.cos(u * np.pi / 2) + 0.3) * t ** 0.8 - 0.5 * t * np.abs(u)
        p = v + np.stack([out_x, H, out_z], 1)
        rows.append(p)
    G = np.array(rows)
    m, k = G.shape[:2]
    nrm = np.cross(np.gradient(G, axis=0), np.gradient(G, axis=1))
    nrm /= np.maximum(np.linalg.norm(nrm, axis=-1, keepdims=True), 1e-9)
    inward = np.array([0, 0, 0]) + (J - G)
    if np.einsum('ijk,ijk->', nrm, inward) < 0:
        nrm = -nrm
    front, rear = G + nrm * 0.07, G - nrm * 0.07
    for S_, sgn in ((front, 1), (rear, -1)):
        vv, g, uv = grid(S_, uv_scale=(10, 3))
        parts.append(Part('fan', vv, faced(vv, g, (nrm * sgn).reshape(-1, 3)), 'lapel' if sgn > 0 else 'main', uv, w=np.tile(w, (m, 1))))
    edge = np.concatenate([G[1:, 0], G[-1], G[1:, -1][::-1]])
    ew = np.concatenate([np.repeat(w[:1], m - 1, 0), w, np.repeat(w[-1:], m - 1, 0)])
    parts.append(hoop(edge, ew, 0.20, 'trim', 'edge', 7))
    for loop in f.loops():  # sleeves end in a point of silver
        q = np.array(loop)
        if (f.armw()[q] > 0.5).all():
            vv, ww = smooth_loop(f.v[q] + f.normals()[q] * 0.12, f.w[q])
            parts.append(hoop(vv, ww, 0.26, 'trim', 'edge', 8, True))
    # A choker, and the snowflake that hangs from it.
    P, w = neck_path(body, 0.12, drop_back=0.0, gap=0.24, rx=0.52)
    for dy, r in ((1.62, 0.19), (1.12, 0.24)):
        parts.append(beads(P + [0, dy, 0], w, r, 'gem', 0.98, 'choker'))
    hang = body.anchor(0.0, 6.20)
    P2, w2 = neck_path(body, 0.95, gap=0.22, rx=0.60)
    parts.append(beads(P2, w2, 0.09, 'trim', 1.0, 'chain'))
    i = int(np.argmin(P2[:, 1] + 0.2 * P2[:, 2]))
    c = P2[i] + [0, -0.62, -0.22]
    for q in range(6):
        ang = q * np.pi / 3
        for L, rr, off in ((0.95, 0.11, 0.48),):
            vv, g, uv = ellipsoid((0, 0, 0), (rr, L * 0.5, rr), 6, 4)
            vv = vv + [0, off, 0]
            vv = np.stack([vv[:, 0] * np.cos(ang) - vv[:, 1] * np.sin(ang), vv[:, 0] * np.sin(ang) + vv[:, 1] * np.cos(ang), vv[:, 2]], 1)
            parts.append(Part('flake', vv + c, g, 'gem', uv, w=np.repeat(w2[i][None], len(vv), 0), smooth=False))
    vv, g, uv = ellipsoid(c, (0.30, 0.30, 0.21), 8, 5)
    parts.append(Part('flake', vv, g, 'gem', uv, w=np.repeat(w2[i][None], len(vv), 0), smooth=False))
    parts += gloves(body, 1.66) + earrings(body, 'drop', 'gem', 2.8) + rings_on(body, [('r', 'ring', 'gem'), ('l', 'index', 'gem')], gloved=True)
    parts += shoes(body, 'glove')
    # Only the neck and what the neckline shows.
    gape = lambda y: 0.74 * min(1.2, max(0.0, (y - 4.62) / 1.08)) ** 0.8
    keep = lambda n, q: (n[1] > 5.35 and abs(n[0]) < 1.0) or (n[1] > 4.50 and n[2] > 0.2 and abs(n[0]) < gape(n[1]) + 0.15)
    return parts, keep


def lucien(body, rng):
    """The dress uniform of a country that no longer exists: violet, frogged in gold, epaulettes and all."""
    j = tailor(body, lambda c: np.minimum.reduce([neck(c, 5.62, 0.85, 0.50), hem(c, 0.2), sleeve(c, 1.90)]), 0.50, 6, pads=0.62)
    clean = j.v.copy()
    j = pressed(settle(j, body, 0.060, 1.90), body, clean, 0.42)
    smooth_front(j, 0.4, body.surface, 0.4, shell(body, 2.4, 4.75))
    j.outside(body.surface, 0.44, (j.armw() > 0.5) & (j.arm()[0] > 1.55))
    jf = j.subdivide(1)
    parts = [jf.rim(0.4, 0.14).part('coat', 'main')]
    parts += stand_collar(body, opening(jf, 5.0), 2.2, 'lapel', 0.10, 0.26, 'trim', 0.020, 0.20)
    # The front edge, two rows of buttons, and the braids between them.
    parts.append(braid(track(jf, [(0.0, 5.42), (0.0, 4.6), (0.0, 3.6), (0.0, 2.3)], 40), 0.17))
    for k, y in enumerate((5.02, 4.52, 4.02, 3.52, 3.02, 2.52)):
        x = 0.76 - 0.050 * k
        for dy in (0.10, -0.10):
            parts.append(braid(track(jf, [(x, y + 0.10), (x * 0.5, y + dy * 0.6), (0.0, y + dy), (-x * 0.5, y + dy * 0.6), (-x, y + 0.10)], 40), 0.135))
        for s in (1, -1):
            parts.append(button(jf, s * x, y + 0.10, 0.44, 'gold', 0.18))
    # Epaulettes: a board, a crescent and a fringe that swings with the shoulder.
    for side, s in (('r', 1), ('l', -1)):
        bone = f'clavicle_{side}'
        P = body.seat.P
        sh_, nk = P[f'upperarm_{side}'], P['neck_01']
        tree = jf.tree()
        a0 = nk + (sh_ - nk) * 0.44 + [0, 6, 0]
        a1 = nk + (sh_ - nk) * 1.04 + [0, 6, 0]
        line = np.linspace(a0, a1, 12)
        N_ = []
        for i, q in enumerate(line):
            hit, nn, _, _ = tree.ray_cast(tuple(q), (0, -1, 0))
            if hit is None:
                hit, nn, _, _ = tree.find_nearest(tuple(q - [0, 6, 0]))
            line[i] = np.array(hit)
            N_.append(np.array(nn))
        for _ in range(8):
            line[1:-1] = line[1:-1] * 0.5 + (line[2:] + line[:-2]) * 0.25
        up = np.mean(N_, 0)
        up = up / np.linalg.norm(up)
        T_ = line[-1] - line[0]
        T_ /= np.linalg.norm(T_)
        fwd = np.cross(T_, up)
        fwd /= np.linalg.norm(fwd)
        half = np.interp(np.linspace(0, 1, 12), [0, 0.65, 1], [0.86, 1.06, 1.45])
        G = np.stack([line + fwd * (half * o)[:, None] + up * h for o, h in ((-1, 0.05), (-1, 0.36), (0, 0.50), (1, 0.36), (1, 0.05))], 1)
        v, f, uv = grid(G)
        parts.append(Part('epaulette', v, faced(v, f, np.repeat(up[None], len(v), 0)), 'gold', uv, bone=bone))
        c = line[-1] + up * 0.35 - T_ * 0.35
        th = np.linspace(0, 2 * np.pi, 33)
        ring = c + np.outer(np.cos(th), fwd) * 1.95 + np.outer(np.sin(th), T_) * 1.55
        v, f, uv = tube(ring, 0.31, 8, cap=False)
        parts.append(Part('epaulette', v, f, 'gold', uv, bone=bone))
        t = np.linspace(0.001, 1, 5)
        G = np.stack([c + (np.outer(np.cos(th[:-1]), fwd) * 1.95 + np.outer(np.sin(th[:-1]), T_) * 1.55) * q + up * 0.36 * (1 - q**2) for q in t])
        v, f, uv = grid(G, close_u=True)
        parts.append(Part('epaulette', v, faced(v, f, np.repeat(up[None], len(v), 0)), 'lapel', uv, bone=bone))
        for q in np.linspace(-0.12 * np.pi, 1.12 * np.pi, 24):  # the fringe
            o = np.cos(q) * fwd * 2.0 + np.sin(q) * T_ * 1.6
            r0 = c + o
            v, f, uv = tube(np.array([r0, r0 + o * 0.08 - [0, 0.95, 0], r0 + o * 0.08 - [0, 2.15, 0]]), [0.21, 0.23, 0.17], 6)
            parts.append(Part('fringe', v, f, 'gold', uv, bone=bone))
    # The sash comes from under one epaulette and runs down to the other hip; two stars beside it.
    P_, N_, W_ = track(jf, [(-1.18, 5.30), (-0.62, 4.62), (0.0, 3.86), (0.62, 3.05), (1.10, 2.25)], 44)
    under = body.seat.P['neck_01'] + (body.seat.P['upperarm_l' if P_[0][0] < 0 else 'upperarm_r'] - body.seat.P['neck_01']) * 0.62 + [0, 1.9, 0]
    lead = np.linspace(under, P_[0], 7)[:-1]
    skin_ = jf.tree()
    up_ = []
    for i, q in enumerate(lead):  # over the shoulder, lying on the coat
        hit, nn, _, _ = skin_.find_nearest(tuple(q + [0, 1.5, 0]))
        lead[i] = np.array(hit)
        up_.append(np.array(nn) * (1 if nn[1] > -0.2 else -1))
    P_, N_, W_ = np.concatenate([lead, P_]), np.concatenate([np.array(up_), N_]), np.concatenate([np.repeat(W_[:1], 6, 0), W_])
    for _ in range(10):
        P_[1:-1] = P_[1:-1] * 0.5 + (P_[2:] + P_[:-2]) * 0.25
    N_ /= np.linalg.norm(N_, axis=1, keepdims=True)
    parts.append(strap((P_, N_, W_), 0.66, 'accent', 'sash', 0.26, 0.08, 1.1))
    for o in (0.54, -0.54):
        T_ = np.gradient(P_, axis=0)
        S_ = np.cross(N_, T_)
        S_ /= np.linalg.norm(S_, axis=1, keepdims=True)
        parts.append(hoop(P_ + S_ * o + N_ * 0.36, W_, 0.08, 'trim', 'sash', 6))
    parts += medal(on(jf, 1.12, 4.40), 0.95, 'gold', 8, 'amethyst') + medal(on(jf, 1.10, 3.72), 0.62, 'gold', 5, 'ruby')
    parts += cuffs(body) + trousers(body, 'trousers')
    s_, _ = jf.arm()
    for loop in jf.loops():
        q = np.array(loop)
        if (jf.armw()[q] > 0.5).all():
            side = 'r' if jf.v[q][:, 0].mean() > 0 else 'l'
            d = body.seat.P[f'hand_{side}'] - body.seat.P[f'lowerarm_{side}']
            d /= np.linalg.norm(d)
            v, w = smooth_loop(jf.v[q] + jf.normals()[q] * 0.14, jf.w[q], 8)
            for x in (0.1, 1.5, 2.0):
                parts.append(hoop(v - d * x + (v - v[:-1].mean(0)) * 0.03 * x, w, 0.17, 'trim', 'edge', 7, True))
    parts += rings_on(body, [('r', 'ring', 'amethyst'), ('l', 'pinky', None)]) + earrings(body, 'pearl')[:1]
    keep = lambda n, q: (n[1] > 5.3 and abs(n[0]) < 1.0) or abs(n[0]) > 3.95
    return parts, keep


OUTFITS = dict(zara=zara, ruby=ruby, brick=brick, vik=vik, odile=odile, lucien=lucien)

# Colourways: main, second, lapel, accent, trim, trousers, glove. The first is the character's own.
WAYS = {
    'zara': [('#c65a1e', '#24447a', '#f2e5c8', '#3c2214', '#dca744', '#2c2a32', '#3a2216'), ('#2a4272', '#e8b42e', '#f0e6ce', '#1c2338', '#dca744', '#2b2a30', '#202c48'), ('#8c2c28', '#f0e4ce', '#e8d5b2', '#3c1b18', '#dca744', '#282830', '#401d1b'), ('#406c4c', '#dc5480', '#f0e6ce', '#273220', '#ced4dc', '#2b2e35', '#2d3b2b')],
    'ruby': [('#a80f2a', '#1d181c', '#17141a', '#dca744', '#e8b24a', '#1b181d', '#17141a'), ('#211c26', '#c21b2e', '#a5142a', '#c21b2e', '#e8b24a', '#1b181d', '#17141a'), ('#0f6a5c', '#1d181c', '#14181a', '#dca744', '#e8b24a', '#15191b', '#14181a'), ('#efe4d0', '#c21b2e', '#17141a', '#c21b2e', '#d8dbe2', '#1b181d', '#a5142a')],
    'brick': [('#d2962c', '#f4ecda', '#4c2d1d', '#b2501e', '#e8b24a', '#3b3138', '#4c2d1d'), ('#902c3a', '#f4ecda', '#2c1b20', '#b2501e', '#e8b24a', '#2c2630', '#2c1b20'), ('#306c54', '#f2e0c2', '#1d2c27', '#b2501e', '#e8b24a', '#282830', '#1d2c27'), ('#383c4a', '#88b6d6', '#181820', '#b2501e', '#ced4dc', '#1f1f27', '#181820')],
    'vik': [('#1e827b', '#f6eedc', '#0f4c4e', '#ce327a', '#e2ad47', '#36334c', '#0f4c4e'), ('#ebe5d6', '#414852', '#c1baa8', '#3068c6', '#e2ad47', '#3b3b4a', '#c1baa8'), ('#584290', '#f6eedc', '#35265e', '#64c65c', '#ced4dc', '#2a263c', '#35265e'), ('#cb622e', '#f2ebda', '#7e3218', '#1e827b', '#e2ad47', '#2f2c33', '#7e3218')],
    'odile': [('#243880', '#cfdaee', '#4164be', '#cfdaee', '#d4dcea', '#243880', '#e1e8f4'), ('#e1e5f0', '#243880', '#9ab6de', '#243880', '#9aa8c6', '#e1e5f0', '#243880'), ('#5c2662', '#eed4e2', '#a54e94', '#eed4e2', '#d4dcea', '#5c2662', '#eed4e2'), ('#1b1c26', '#d1a44e', '#90263a', '#d1a44e', '#e2ad47', '#1b1c26', '#90263a')],
    'lucien': [('#5d3898', '#f8f1e2', '#2c1b4a', '#f1e5c8', '#e8b24a', '#282238', '#f2ecda'), ('#a52638', '#f8f1e2', '#501222', '#f1e5c8', '#e8b24a', '#262028', '#f2ecda'), ('#f1e8d4', '#f8f1e2', '#316a8c', '#316a8c', '#e8b24a', '#2e3646', '#f2ecda'), ('#235248', '#f8f1e2', '#122621', '#c44a2e', '#d4dcea', '#1a1f22', '#f2ecda')],
}


def build(name, body, rng):
    body.springs = getattr(body, 'springs', {})
    # The new wardrobe has a file of its own for everybody; whoever has none yet is dressed the old way.
    import importlib
    import importlib.util
    if importlib.util.find_spec(f'wear_{name}'):
        return importlib.import_module(f'wear_{name}').build(body, rng)
    return OUTFITS[name](body, rng)
