"""What the wardrobes of all six share: where cloth is cut, how a front is smoothed, jewellery and shoes. The clothes themselves
are in wear_<name>.py."""
import importlib

import numpy as np

import cloth as K
from parts import Part, ellipsoid, frames, grid, lathe, merge, tube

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


# ---------------------------------------------------------------------------
# Shape.
# ---------------------------------------------------------------------------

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


# ---------------------------------------------------------------------------
# Small things.
# ---------------------------------------------------------------------------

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


def faced(v, f, away):
    """Turns a patch so that it faces along `away` (one direction per vertex)."""
    v = np.asarray(v, float)
    t = np.array([x[:3] for x in f])
    q = v[t]
    n = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])
    return [tuple(x)[::-1] for x in f] if np.einsum('ij,ij->i', n, np.broadcast_to(away, v.shape)[t[:, 0]]).sum() < 0 else f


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


def shoes(body, mat='shoe'):
    c = K.Cloth.of(body, lambda n: (n[:, 1] < -7.15) & (np.abs(n[:, 0]) < 3.2), 'body')
    c.push(0.28).relax(10, 0.6)
    c.v[:, 1] = np.maximum(c.v[:, 1], 0.12)
    return [c.part('shoes', mat)]


def build(name, body, rng):
    """The clothes of one person: parts, and which skin still shows."""
    body.springs = getattr(body, 'springs', {})
    return importlib.import_module(f'wear_{name}').build(body, rng)
