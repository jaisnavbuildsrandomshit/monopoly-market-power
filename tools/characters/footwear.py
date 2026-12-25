"""Shoes. The last, the form a shoemaker works on, is a distance field (as the heads are). The upper is drawn over it ring by
ring: from the toe, round the heel like a fan, and up the leg as far as the shoe goes. The sole is cut to its outline. How each of
the six is shod stands at the end.

Lengths are in feet of the person who wears them: x away from the other foot, y up from the floor, z from the heel to the toe."""
import numpy as np

import headform as HF
import trims as T
from cloth import soft
from parts import Part, grid, merge, tube
from sew import smooth_closed, smooth_open

#: Toes: middle, radii of the form that is melted into the ball of the foot.
TOES = {'round': ((-0.012, 0.082, 0.800), (0.152, 0.092, 0.195)), 'cap': ((-0.010, 0.085, 0.800), (0.160, 0.100, 0.195)), 'point': ((-0.022, 0.062, 0.800), (0.098, 0.066, 0.330))}


def unit(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)


class Last:
    def __init__(self, body, side, toe='round', wide=1.0, rise=0.0, sole=0.030):
        P, names = body.seat.P, body.names
        self.body, self.side, self.toe, self.wide, self.rise, self.sole = body, side, TOES[toe], wide, rise, sole
        ids = body.vg['body']
        ours = body.w[ids][:, [names.index(f'{b}_{side}') for b in ('foot', 'ball')]].sum(1) > 0.9
        v, ankle = body.v[ids][ours], P[f'foot_{side}']
        f = unit((P[f'ball_{side}'] - ankle) * [1, 0, 1])
        o = np.cross([0, 1.0, 0], f)
        o *= np.sign(o[0] * ankle[0])
        t = (v - ankle) @ f
        self.L = np.ptp(t)
        self.axes = np.stack([o, [0, 1.0, 0], f])
        self.origin = ankle + f * (t.min() - 0.02 * self.L) + o * float(((v - ankle) @ o).mean()) * 0.6
        self.origin[1] = 0
        self.ankle = self.local(ankle)
        self.shin = unit(self.axes @ (P[f'calf_{side}'] - ankle))

    def local(self, X):
        return (np.asarray(X, float) - self.origin) @ self.axes.T / self.L

    def world(self, q):
        return self.origin + np.asarray(q, float) * self.L @ self.axes

    def lift(self, z):
        """How far the heel holds the foot up."""
        return self.rise * (1 - soft(0.24, 0.62, z))

    def field(self, q):
        z = q[..., 2]
        p = np.stack([(q[..., 0] + 0.030 * soft(0.5, 1.0, z)) / self.wide, q[..., 1] - self.sole - self.lift(z), z], -1)
        a, k = self.ankle - [0, self.sole, 0], self.shin
        d = HF.smin(HF.ell(p, (0, 0.100, 0.560), (0.166, 0.122, 0.300)), HF.ell(p, *self.toe), 0.07)
        d = HF.smin(d, HF.ell(p, (0, 0.110, 0.165), (0.118, 0.150, 0.155)), 0.09)
        d = HF.smin(d, HF.cone(p, (0, 0.140, 0.550), (0, 0.275, 0.285), 0.088, 0.112), 0.09)
        d = HF.smin(d, HF.cone(p, a, a + k * 0.6, 0.112, 0.125), 0.09)
        return HF.smax(d, -p[..., 1], 0.018)

    def crossing(self, c, d, far=0.55, n=90):
        """How far it is from the points c along d to the surface."""
        t = np.linspace(0, far, n)
        v = self.field((c[:, None] + d[:, None] * t[None, :, None]).astype(np.float32))
        out = v > 0
        i = np.clip(np.argmax(out, 1), 1, n - 1)
        r = np.arange(len(c))
        a, b = v[r, i - 1], v[r, i]
        x = t[i - 1] + (t[i] - t[i - 1]) * np.clip(a / np.where(a == b, 1, a - b), 0, 1)
        return np.where(out[:, 0], 0, np.where(out.any(1), x, far))

    def upper(self, top, across=24, toes=8, fan=9, legs=7, gap=0.030, over=None, peak=None):
        """The upper: points (rings, across, 3). `top`: how far up the leg it goes; `over`: what the leg of the boot is pulled over;
        `peak(turn)`: how far its edge rises or dips, by direction (0 outside, a quarter turn the front)."""
        a, k = self.ankle, self.shin
        x = np.array([1.0, 0, 0])
        x2 = unit(x - k * k[0])
        ahead = np.cross(x2, k)
        ahead *= np.sign(ahead[2])
        # The crook of the ankle: where the shin meets the instep; the fan turns about a point just outside it.
        lines = np.array([[k[1], -0.18], [k[2], 0.28]])
        s, _ = np.linalg.solve(lines, np.array([0.235 + self.sole + self.lift(0.55) - (a + ahead * 0.125)[1], 0.55 - (a + ahead * 0.125)[2]]))
        hinge = a + ahead * 0.125 + k * s + unit(np.array([0, 0.84, 0.54]) + ahead) * 0.075
        hinge[0] = 0
        tip = 1.2
        z = np.linspace(0.6, 1.25, 400)
        inside = self.field(np.stack([np.full(400, -0.03), np.full(400, 0.068 + self.sole), z], 1)) < 0
        tip = z[np.flatnonzero(inside)[-1]]
        up = np.array([0, 1.0, 0])
        rows = [(np.array([-0.03 * soft(0.5, 1, q), 0.068 + self.sole + self.lift(q), q]), x, up, -1.0) for q in hinge[2] + (tip - 0.0015 - hinge[2]) * (1 - np.linspace(0, 1, toes, endpoint=False) ** 1.8)]
        for q in np.linspace(0, 1, fan + 1):
            d = unit(up * (1 - q) + ahead * q) if q in (0, 1) else unit(up * np.cos(q * np.arccos(up @ ahead)) + unit(ahead - up * (up @ ahead)) * np.sin(q * np.arccos(up @ ahead)))
            rows.append((hinge - d * 0.26, unit(x * (1 - q) + x2 * q), d, -0.5 + q * 0.5))
        s0 = (hinge - a) @ k
        for q in np.linspace(0, 1, legs + 1)[1:]:
            s = s0 + (top - s0) * q
            rows.append((a + k * s, x2, ahead, s))
        turn = np.linspace(0, 2 * np.pi, across, endpoint=False)
        turn = turn + 0.26 * np.sin(2 * turn)  # closer together where a section is long and narrow: at the heel and on the instep
        G = []
        for i, (c, u, d, s) in enumerate(rows):
            if s < 0 or i <= toes + fan:  # move to the middle of the section
                for _ in range(2):
                    for e in (d, u):
                        r = self.crossing(np.stack([c, c]), np.stack([e, -e]))
                        c = c + e * (r[0] - r[1]) / 2
            D = u * np.cos(turn)[:, None] + d * np.sin(turn)[:, None]
            C = np.repeat(c[None], across, 0)
            if s > 0 and peak is not None:
                C = C + k * (peak(turn) * soft(top - 0.45, top, s))[:, None]
            r = self.crossing(C, D)
            if s > 0:
                skin = self.cast(self.body.surface, C, D) + gap
                r = np.where(s < s0 + 0.10, np.maximum(r, np.minimum(skin, r + 0.05)), skin)
                r = r + 0.010 * np.sin(s * 72) * np.exp(-((s - s0 - 0.10) / 0.09) ** 2) * np.abs(np.sin(turn))  # it creases where it bends
                if over is not None:
                    r = np.maximum(r, (self.cast(over, C, D) + 0.016) * soft(top - 0.30, top - 0.12, s))
                r = np.array([r, np.roll(r, 1), np.roll(r, -1)]).mean(0) if s > s0 + 0.12 else r
            G.append(C + D * r[:, None])
        G = np.array(G)
        G = np.concatenate([G[:1].mean(1, keepdims=True) + (G[:1] - G[:1].mean(1, keepdims=True)) * 0.02 + [0, 0, 0.002], G])
        # The edge at the top: over, and back down inside.
        inner = np.repeat((G[-1].mean(0) - G[-1])[None], 3, 0)
        inner = unit(inner)
        G = np.concatenate([G, G[-1:] + inner[:1] * 0.012 + k * 0.012, G[-1:] + inner[1:2] * 0.030 + k * 0.004, G[-1:] + inner[2:] * 0.034 - k * 0.07])
        self.G, self.turn, self.first_leg = G, turn, toes + fan + 2
        return G

    def cast(self, tree, C, D):
        out = []
        for c, d in zip(self.world(C), D @ self.axes):
            hit = tree.ray_cast(tuple(c), tuple(d), 0.5 * self.L)
            out.append(hit[3] / self.L if hit[0] is not None else 0.0)
        return np.array(out)

    def weights(self, q):
        """The foot carries it; the toes bend with the ball of the foot, the leg of a boot goes with the shin."""
        names = self.body.names
        w = np.zeros((len(q), len(names)))
        s = (q - self.ankle) @ self.shin
        leg = soft(0.00, 0.16, s) * soft(0.50, 0.36, q[:, 2] - 0.8 * np.maximum(s, 0) * max(self.shin[2], 0))
        toe = soft(0.62, 0.78, q[:, 2]) * (1 - leg)
        for b, x in (('calf', leg), ('ball', toe), ('foot', 1 - leg - toe)):
            w[:, names.index(f'{b}_{self.side}')] = x
        return w

    def at(self, ring, turn):
        """A point of the upper between its rings: position and which way is out."""
        ring = np.clip(np.asarray(ring, float), 0, len(self.G) - 4)
        n = len(self.turn)
        t = np.interp(np.asarray(turn, float) % (2 * np.pi), np.r_[self.turn, 2 * np.pi], np.arange(n + 1.0)) % n
        i, j = np.floor(ring).astype(int), np.floor(t).astype(int)
        i = np.minimum(i, len(self.G) - 5)
        a, b = (ring - i)[..., None], (t - j)[..., None]
        g = lambda di, dj: self.G[i + di, (j + dj) % n]
        P = (g(0, 0) * (1 - a) + g(1, 0) * a) * (1 - b) + (g(0, 1) * (1 - a) + g(1, 1) * a) * b
        N = np.cross(g(1, 0) - g(0, 0), g(0, 1) - g(0, 0))
        mid = self.G[i].mean(-2)
        N = unit(N)
        N *= np.sign(np.sum(N * (P - mid), -1, keepdims=True))
        return P, N

    # ---- Pieces --------------------------------------------------------------------------------------------------

    def cloth(self, name, mat, q, scale=0.5):
        """A piece of leather or canvas from a grid closed across, with simpler versions of itself."""
        g = T.sheet(name, mat, self.world(q), self.weights(q.reshape(-1, 3)), self.body.names, close=True, scale=scale)
        m, n = q.shape[:2]
        g.simple = [thinner(m, n, r, c, g.f) for r, c in ((2, 2), (4, 3))]
        return g.part()

    def solid(self, name, mat, q, close=True, small=((2, 2), (4, 3))):
        """The same in something that shines."""
        def make(q):
            m, n = q.shape[:2]
            v, f, uv = grid(self.world(q), close_u=close)
            p = Part(name, v, f, mat, uv, w=self.weights(q.reshape(-1, 3)))
            p.bones = self.body.names
            return p
        p = make(q)
        p.lod = {lv: make(q[rows_of(len(q), r)][:, ::c]) for lv, (r, c) in zip(('.lite', '.mini'), small)}
        return p

    def cord(self, q, r, mat, closed=False, sides=6, points=None):
        """A cord; `points`: how many it has along it, if there need not be many."""
        q = np.asarray(q, float)
        if points is None:
            return T.cord(self.world(q), self.weights(q), r * self.L, mat, 'lace', sides, closed, self.body.names, 0.03 * self.L)

        def make(n, sides):
            c = T.resample(q, n, closed)
            c = np.concatenate([c, c[:1]]) if closed else c
            v, f, uv = tube(self.world(c), r * self.L, sides, cap=not closed)
            w = np.repeat(self.weights(c), sides, 0)
            p = Part('lace', v, f, mat, uv, w=w if closed else np.concatenate([w, self.weights(c[:1]), self.weights(c[-1:])]))
            p.bones = self.body.names
            return p
        p = make(points, sides)
        p.lod = {'.lite': make(max(3 + closed, points // 2 + 1), 3), '.mini': make(3 + closed, 3)}
        return p

    def outline(self, welt=0.016, n=40):
        """The edge of the sole, seen from above."""
        z = np.linspace(-0.05, 1.3, 260)
        y = np.array([0.02, 0.045, 0.07])
        sides = []
        for s in (1.0, -1.0):
            x = np.linspace(0, 0.30, 70)
            X, Y, Z = np.meshgrid(x, y, z, indexing='ij')
            c = -0.03 * soft(0.5, 1.0, Z)
            v = self.field(np.stack([c + s * X, Y + self.sole + self.lift(Z), Z], -1).astype(np.float32)) < 0
            reach = np.where(v.any((0, 1)), (v.any(1) * x[:, None]).max(0), -1)
            sides.append((s, reach))
        on = np.flatnonzero((sides[0][1] >= 0) & (sides[1][1] >= 0))
        z, c = z[on], -0.03 * soft(0.5, 1.0, z[on])
        a = np.stack([c + sides[0][1][on], z], 1)
        b = np.stack([c - sides[1][1][on], z], 1)
        P = np.concatenate([a, b[::-1]])
        P = T.resample(np.concatenate([P, np.zeros((len(P), 1))], 1), n, True)
        P = smooth_closed(P, 2)[:, :2]
        d = unit(np.roll(P, -1, 0) - np.roll(P, 1, 0))
        out = np.stack([d[:, 1], -d[:, 0]], 1)
        out *= np.sign(((P - P.mean(0)) * out).sum())
        return P + out * welt, out

    def bottom(self, mat='sole', welt=0.016, thick=None, n=32, heel=None, taper=0.9, edge=None):
        """The sole, and under it a heel of its own if the foot stands higher there."""
        P, out = self.outline(welt, n)
        t = self.sole if thick is None else thick
        z = P[:, 1]
        y1 = self.sole + self.lift(z) + (t - self.sole)
        spring = 0.030 * soft(0.80, 1.10, z) ** 2
        ring = lambda o, y: np.stack([P[:, 0] + out[:, 0] * o, y, z + out[:, 1] * o], 1)
        low = np.maximum(y1 - t, 0) + spring
        rows = [ring(-welt - 0.030, y1 + 0.020), ring(-welt + 0.004, y1 + 0.013), ring(-0.004, y1 + 0.008), ring(0.0, y1 - 0.002), ring(0.003, (y1 + low) / 2), ring(0.0, low + 0.006), ring(-0.008, low)]
        mid = np.stack([np.interp(z, np.sort(z), np.full(len(z), P[:, 0].mean())), low, z], 1)
        rows.append(rows[-1] * 0.1 + mid * 0.9)
        parts = [self.solid('sole', mat, np.array(rows), small=((1, 2), (2, 4)))]
        if edge:
            parts.append(self.cord(ring(0.004, y1 - 0.45 * t), 0.0060, edge, True, 3, n))
        if heel and self.rise > 0:
            on = z < 0.27
            H = P[on]
            H = np.concatenate([H, np.stack([np.linspace(H[-1, 0], H[0, 0], 8)[1:-1], np.full(6, 0.262)], 1)]) if len(H) > 2 else H
            H = H[np.argsort(np.arctan2(H[:, 1] - 0.12, H[:, 0] - H[:, 0].mean()))]
            c = np.array([H[:, 0].mean(), 0.115])
            top = np.maximum(self.sole + self.lift(H[:, 1]) - 0.6 * t, 0.01)
            rows = [np.stack([c[0] + (H[:, 0] - c[0]) * k, top * h, c[1] + (H[:, 1] - c[1]) * k], 1) for h, k in ((1.0, 0.98), (0.75, 0.5 + 0.5 * taper + 0.02), (0.35, taper + 0.01), (0.03, taper), (0.0, taper - 0.03), (0.0, 0.05))]
            parts.append(self.solid('heel', heel, np.array(rows), small=((1, 2), (2, 3))))
        return parts


def rows_of(m, step, keep=1):
    return sorted({*range(0, m, step), *range(m - keep, m), 0})


def thinner(m, n, step, wide, f):
    """A simpler version of a grid closed across: every so-many-th row and column (see Garment.simple). The last rows, where the
    edge is rolled, all stay."""
    rows = rows_of(m, step, 3)
    cols = [*range(0, n, wide)]
    out = []
    # Corner k of small face (i, j) is found by its point; faces may run either way round.
    where = lambda i, j, v: f[i * n + j].index(v)
    for a, b in zip(rows, rows[1:]):
        for c, d in zip(cols, [*cols[1:], n]):
            small = [(a * n + c, a * n + c), (a * n + d - 1, a * n + d % n), ((b - 1) * n + d - 1, b * n + d % n), ((b - 1) * n + c, b * n + c)]
            at = [(q, f[q].index(v)) for q, v in small]
            if f[0][1] != 1:
                at = at[::-1]
            out.append((tuple(f[q][k] for q, k in at), at))
    return out


# ---------------------------------------------------------------------------
# Trimmings.
# ---------------------------------------------------------------------------

def speck(p):
    """Too small for the little bodies: next to nothing stands in for it."""
    q = Part(p.name, p.v[list(p.f[0][:3])] , [(0, 1, 2)], p.mat, np.zeros((3, 2)), w=np.asarray(p.w)[list(p.f[0][:3])])
    q.bones = p.bones
    return q


def together(name, parts, mini=False):
    """Several small pieces of one material as one."""
    lods = {lv: [p.lod.get(lv, p) if hasattr(p, 'lod') else p for p in parts] for lv in ('.lite', '.mini')}
    q = merge(name, parts)
    q.bones = parts[0].bones
    q.lod = {}
    for lv, ps in lods.items():
        x = merge(name, ps)
        x.bones = q.bones
        q.lod[lv] = x
    if not mini:
        q.lod['.mini'] = speck(q)
    return q


def laces(last, r0, r1, rows, mat, half=0.42, r=0.0085, bow=True, loose=False, eyes='brass'):
    """Laces crossed over the tongue between two rings of the upper, eyelets, and a bow at the top."""
    out, holes = [], []
    R = np.linspace(r0, r1, rows)
    front = np.pi / 2
    lift = lambda P, N, h: P + N * h
    for i in range(rows - 1):
        for s in (1, -1):
            t = np.linspace(-1, 1, 7)
            P, N = last.at(R[i] + (R[i + 1] - R[i]) * (t + 1) / 2, front + s * half * t)
            out.append(last.cord(lift(P, N, (0.012 + 0.010 * (1 - t ** 2) + 0.005 * s * (1 - t ** 2))[:, None]), r, mat, sides=4, points=5))
    t = np.linspace(-1, 1, 7)
    P, N = last.at(np.full(7, R[0]), front + half * t)
    out.append(last.cord(lift(P, N, 0.014), r, mat, sides=4, points=5))
    for x in R:
        for s in (1, -1):
            P, N = last.at(np.array([x]), np.array([front + s * half * 1.02]))
            holes.append(T.turned([(0, 0.003), (0.013, 0.005), (0.018, -0.004)], last.world(P[0]), unit((N[0] @ last.axes)[None])[0], last.weights(P)[0], eyes, 'eyelet', 6, last.body.names))
            holes[-1].v = last.world(P[0]) + (holes[-1].v - last.world(P[0])) * last.L
    if bow:
        P, N = last.at(np.array([R[-1]]), np.array([front]))
        p, n = P[0] + N[0] * 0.022, N[0]
        x = np.array([1.0, 0, 0])
        down = unit((np.array([0, -1.0, 0]) + n * n[1])[None])[0]
        for s in (1, -1):
            a = np.linspace(0, 1, 12)
            loop = p + x * (s * 0.095 * np.sin(np.pi * a))[:, None] + down * (0.075 * np.sin(np.pi * a) * a + 0.030 * a * (1 - a) - 0.018 * np.sin(2 * np.pi * a))[:, None] + n * (0.030 * np.sin(np.pi * a))[:, None]
            out.append(last.cord(loop, r, mat, sides=4, points=9))
            a = np.linspace(0, 1, 8)
            long = 1.9 if loose and s > 0 else 1.0
            end = p + x * (s * (0.050 * a + 0.030 * np.sin(2.2 * a)))[:, None] + down * (0.105 * long * a)[:, None] + n * (0.030 * np.sin(np.pi * a * 0.9) + 0.012)[:, None]
            out.append(last.cord(end, r, mat, sides=4, points=6))
        out.append(last.cord(np.stack([p - x * 0.014, p + n * 0.012, p + x * 0.014]), r * 1.7, mat, sides=5, points=3))
    return [together('lace', out), together('eyelet', holes)]


def strap(last, ring, a, b, mat, half=0.024, buckle='brass', closed=False, at=0.12, lean=0.0):
    """A strap over the upper from one direction to another, with a buckle."""
    n = 22
    t = np.linspace(0, 1, n, endpoint=not closed)
    turn = a + (b - a) * t
    P, N = last.at(ring + lean * np.sin(turn), turn)
    L, names = last.L, last.body.names
    W = last.weights(P)
    g = T.strap(last.world(P), unit(N @ last.axes), W, names, half * L, 0.014 * L, mat, 'strap', closed, 0.006 * L, 0.004 * L, 3)
    g.scale = 0.5
    k = int(at * n)
    p, nn = P[k] + N[k] * 0.030, N[k]
    x = unit((P[k + 1] - P[k - 1])[None])[0]
    y = np.cross(nn, x)
    c = np.array([(-1, -1), (0, -1.05), (1, -1), (1.05, 0), (1, 1), (0, 1.05), (-1, 1), (-1.05, 0)]) * [0.030, half * 1.45]
    frame = last.cord(p + x * c[:, :1] + y * c[:, 1:], 0.0065, buckle, True, 4, 8)
    pin = last.cord(np.stack([p - x * 0.028, p + nn * 0.004, p + x * 0.030]), 0.0045, buckle, sides=3, points=3)
    return [g.part(), together('buckle', [frame, pin])]


def cap(last, mat, ring, name='toecap', lift=0.007, scale=0.5, solid=False):
    """A second layer over the toe, back to a ring of the upper."""
    G = last.G[:ring + 1]
    mid = G.mean(1, keepdims=True)
    q = G + unit(G - mid) * lift
    q[:, :, 1] = np.maximum(q[:, :, 1], last.sole + 0.002)
    q[0] = mid[0] + [0, 0, lift]
    q = np.concatenate([q, G[-1:] + (G[-1:] - G[-2:-1]) * 0.02 - unit(G[-1:] - mid[-1:]) * 0.004])
    return last.solid(name, mat, q) if solid else last.cloth(name, mat, q, scale)


# ---------------------------------------------------------------------------
# The six.
# ---------------------------------------------------------------------------

def pilot(body, legs):
    """Zara: aviator's boots to the middle of the calf, two straps with buckles, a shearling cuff."""
    out = []
    for side in ('l', 'r'):
        f = Last(body, side, 'round', 1.02, 0.030, 0.040)
        G = f.upper(0.86, over=legs, legs=11)
        out.append(f.cloth('boot', 'glove', G))
        out += f.bottom(heel='sole', welt=0.009, taper=0.96)
        out += strap(f, 13.2, -0.25 * np.pi, 1.25 * np.pi, 'glove', at=0.14)
        out += strap(f, 26.0, 0, 2 * np.pi, 'glove', closed=True, at=0.02)
        P, N, n = f.G[-5], unit(f.G[-5] - f.G[-5].mean(0)), 0.075
        a = np.linspace(-0.6 * np.pi, 1.5 * np.pi, 15)
        ring = np.array([P + N * (0.020 + 0.034 * np.cos(t)) + f.shin * (0.010 + n * np.sin(t)) for t in a])
        g = T.lumpy(T.sheet('cuff', 'lapel', f.world(ring), f.weights(ring.reshape(-1, 3)), body.names, close=True, scale=0.6), 0.17, 0.95, 7)
        g.simple = [thinner(len(a), P.shape[0], 2, 2, g.f), thinner(len(a), P.shape[0], 5, 3, g.f)]
        out.append(g.part())
    return out


def cat(body, legs):
    """Ruby: soft black ankle boots with a pointed toe and a small heel; a red sole, seen by nobody who could tell."""
    out = []
    for side in ('l', 'r'):
        f = Last(body, side, 'point', 0.92, 0.120, 0.020)
        G = f.upper(0.46)
        out.append(f.cloth('boot', 'glove', G))
        out += f.bottom('ruby_ink', welt=0.004, heel='shoe', taper=0.62)
        P, N = f.at(np.linspace(10.5, 21, 16), np.full(16, 0.10))
        out.append(f.cord(smooth_open(P, 3) + N * 0.003, 0.0052, 'gold', sides=4, points=10))
    return out


def brogue(body, legs):
    """Brick: heavy lace-up boots with a cap on the toe and a welted sole."""
    out = []
    for side in ('l', 'r'):
        f = Last(body, side, 'cap', 1.06, 0.045, 0.048)
        G = f.upper(0.44)
        out.append(f.cloth('boot', 'lapel', G))
        out.append(cap(f, 'lapel', 6))
        out += f.bottom(heel='sole', welt=0.016, edge='amber', taper=0.97)
        out += laces(f, 9.0, 17.5, 4, 'pencil')
    return out


def sneaker(body, legs):
    """Vik: high canvas shoes with a rubber cap; one lace is always undone."""
    out = []
    for side in ('l', 'r'):
        f = Last(body, side, 'cap', 1.05, 0.0, 0.062)
        G = f.upper(0.44)
        out.append(f.cloth('boot', 'accent', G))
        out.append(cap(f, 'chalk', 5, solid=True))
        out += f.bottom('chalk', welt=0.011, thick=0.075, edge='blue_ink')
        out += laces(f, 8.0, 17.5, 5, 'chalk', loose=side == 'l')
    return out


def slipper(body, legs):
    """Odile: pointed satin shoes with a buckle of crystal."""
    out = []
    for side in ('l', 'r'):
        f = Last(body, side, 'point', 0.94, 0.130, 0.018)
        G = f.upper(0.34, legs=4)
        out.append(f.cloth('boot', 'glove', G))
        out += f.bottom('steel', welt=0.005, heel='steel', taper=0.58)
        a = np.linspace(0, 2 * np.pi, 10, endpoint=False)
        P, N = f.at(7.2 + 0.75 * np.sin(a), np.pi / 2 + 0.36 * np.cos(a))
        out.append(f.cord(P + N * 0.006, 0.0070, 'steel', True, 4, 10))
        p, n = f.world(P.mean(0) + N.mean(0) * 0.004), unit((N.mean(0) @ f.axes)[None])[0]
        stone = T.turned([(0, 0.24), (0.13, 0.22), (0.24, 0.08), (0.25, 0.0)], p, n, f.weights(P.mean(0)[None])[0], 'gem', 'stone', 8, body.names)
        stone.smooth = False
        out.append(stone)
    return out


def hussar(body, legs):
    """Lucien: tall polished boots, their tops cut like a heart, edged in gold, with a tassel in front."""
    out = []
    dip = lambda t: 0.055 * np.cos(2 * (t - np.pi / 2)) - 0.115 * np.exp(-(((t - np.pi / 2 + np.pi) % (2 * np.pi) - np.pi) / 0.36) ** 2)
    for side in ('l', 'r'):
        f = Last(body, side, 'round', 0.96, 0.065, 0.026)
        G = f.upper(1.06, 32, over=legs, legs=14, peak=dip)
        out.append(f.solid('boot', 'shoe', G))
        out += f.bottom(heel='sole', welt=0.006, taper=0.92)
        P = f.G[-4]
        N = unit(P - P.mean(0))
        out.append(f.cord(smooth_closed(T.resample(P + N * 0.010, 64, True), 2), 0.0115, 'trim', True, 5, 40))
        k = int(np.argmin(np.abs((f.turn - np.pi / 2))))
        out += tassel(f, P[k] + N[k] * 0.030, N[k])
    return out


def tassel(f, p, n):
    down = -f.shin
    x = unit(np.cross(n, down)[None])[0]
    turn = np.linspace(0, 2 * np.pi, 12, endpoint=False)
    rows = [(0.0, 0.004), (0.004, 0.017), (0.018, 0.021), (0.032, 0.016), (0.038, 0.012), (0.046, 0.020), (0.085, 0.027), (0.128, 0.030), (0.134, 0.022)]
    q = np.array([p + down * h + (x * np.cos(turn)[:, None] + n * np.sin(turn)[:, None]) * (r * (1 + (0.16 * (np.arange(12) % 2) if h > 0.045 else 0)))[:, None] if np.ndim(r * (1 + (0.16 * (np.arange(12) % 2) if h > 0.045 else 0))) else p + down * h + (x * np.cos(turn)[:, None] + n * np.sin(turn)[:, None]) * r for h, r in rows])
    return [f.solid('tassel', 'trim', q, small=((2, 2), (3, 4)))]


SHOD = dict(zara=pilot, ruby=cat, brick=brogue, vik=sneaker, odile=slipper, lucien=hussar)
#: Trousers that are tucked into boots end here (neutral height), well inside them.
HEM = dict(zara=-6.00, lucien=-5.65)


def shoes(name, body, legs=None):
    """Both shoes. `legs`: the trousers. Those that hang over the shoes come to rest on them."""
    tree = legs[0].garment_tree() if legs else None
    out = SHOD[name](body, tree)
    if legs and name not in HEM:
        for p in out:
            if p.name == 'boot':
                rest_on(legs[0], p.garment_tree())
    return out


def rest_on(p, tree, gap=0.16):
    """The hem of the trousers lies on the shoe, wherever it would go through it."""
    g = p.garment
    low = np.flatnonzero(g.grain < -5.9)
    E = g.edges()
    E = E[np.isin(E, low).all(1)]
    for turn in range(4):
        move = np.zeros_like(g.v)
        for i in low:
            hit, n, _, d = tree.find_nearest(tuple(g.v[i]), 1.8)
            if hit is not None and (h := (g.v[i] - np.array(hit)) @ np.array(n)) < gap:
                move[i] = np.array(n) * (gap - h)
        for _ in range(3):  # its neighbours go with it
            size = np.linalg.norm(move, axis=1)
            far = np.zeros_like(move)
            count = np.zeros(len(move))
            for a, b in ((0, 1), (1, 0)):
                np.add.at(far, E[:, a], move[E[:, b]])
                np.add.at(count, E[:, a], 1)
            far /= np.maximum(count, 1)[:, None]
            move = np.where((np.linalg.norm(far, axis=1) > size)[:, None], far * 0.9, move)
        g.v = g.v + move
    p.v = g.v
