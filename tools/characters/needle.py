"""Needlework: gold, silver or silk thread laid on the flat pattern of a garment (sew.pattern), and marks burnt or rubbed into it.
A garment carries its work as a list of (function, arguments): bake.py calls `function(page, garment, *arguments)` once the
pattern is drawn. Thread goes into the picture's fourth channel, its relief into the normals. Measures are game units; up on
the cloth is up here.
"""
import numpy as np
from scipy import ndimage


class Page:
    def __init__(self, on, per, garments, size):
        self.size, self.per = size, per
        self.lab = ndimage.label(on)[0]
        self.lab_near = self.lab[tuple(ndimage.distance_transform_edt(~on, return_distances=False, return_indices=True))]
        self.thread = np.zeros((size, size), np.float32)
        self.h = np.zeros((size, size), np.float32)  # units
        self.shade = np.ones((size, size), np.float32)

    def at(self, g, a):
        """Where a point of a garment lies on the sheet (pixels, x right and y down), and pixels per unit there."""
        if not hasattr(g, '_corner'):
            g._corner = {}
            for f, u in zip(g.f, g.fuv):
                for i, j in zip(f, u):
                    g._corner.setdefault(i, j)
        u, v = g.uv[g._corner[int(a)]]
        p = np.array([u, 1 - v]) * self.size
        i, j = np.clip(p[::-1].astype(int), 0, self.size - 1)
        return p, self.per[i, j]

    def _window(self, pts, r):
        lo = np.floor(pts.min(0) - r - 2).astype(int).clip(0, self.size - 1)
        hi = np.ceil(pts.max(0) + r + 2).astype(int).clip(1, self.size)
        y, x = np.mgrid[lo[1]:hi[1], lo[0]:hi[0]]
        return (slice(lo[1], hi[1]), slice(lo[0], hi[0])), np.stack([x + 0.5, y + 0.5], -1).astype(np.float32)

    def stitch(self, pts, width, k, raised=0.055, island=None):
        """A line of thread through points on the sheet (pixels); width in units (a number, or one for each point), k pixels a unit."""
        pts = np.asarray(pts, float)
        w = np.broadcast_to(np.asarray(width, float), (len(pts),)) * k / 2
        win, q = self._window(pts, w.max())
        if q.size == 0:
            return
        best, wide, run = np.full(q.shape[:2], 1e9), np.ones(q.shape[:2]), np.zeros(q.shape[:2])
        s = 0.0
        for a, b, ra, rb in zip(pts[:-1], pts[1:], w[:-1], w[1:]):
            ab = b - a
            L = max(np.linalg.norm(ab), 1e-6)
            t = np.clip(((q - a) @ ab) / L ** 2, 0, 1)
            d = np.linalg.norm(q - a - t[..., None] * ab, axis=-1)
            r = ra + (rb - ra) * t
            near = d - r < best - wide
            best, wide, run = np.where(near, d, best), np.where(near, r, wide), np.where(near, s + t * L, run)
            s += L
        if island is None:
            m = tuple(np.clip(pts[len(pts) // 2][::-1].astype(int), 0, self.size - 1))
            island = self.lab_near[m]
        on = self.lab_near[win] == island
        a = np.clip((wide - best) + 0.5, 0, 1) * on
        o = np.clip(best / np.maximum(wide, 1e-3), 0, 1)
        relief = raised * np.sqrt(np.clip(1 - o ** 2, 0, 1)) * (1 + 0.16 * np.sin((run / k) * 34 + o * 2.2))
        self.thread[win] = np.maximum(self.thread[win], a)
        self.h[win] = np.maximum(self.h[win], relief * a)

    def dot(self, p, r, k, raised=0.07, island=None):
        self.stitch(np.array([p, p + [0.01, 0]]), 2 * r, k, raised, island)

    def stain(self, p, r, k, dark):
        """A mark with a soft, uneven edge: `dark` is what is left of the light in its middle."""
        win, q = self._window(np.array([p]), r * k * 1.6)
        d = np.linalg.norm(q - p, axis=-1) / (r * k)
        a = np.arctan2(q[..., 1] - p[1], q[..., 0] - p[0])
        edge = 1 + 0.18 * np.sin(3 * a + p[0]) + 0.10 * np.sin(7 * a + p[1])
        on = self.lab_near[win] == self.lab_near[tuple(np.clip(p[::-1].astype(int), 0, self.size - 1))]
        self.shade[win] *= np.where(on, 1 - (1 - dark) * np.clip((edge - d) / 0.55, 0, 1) ** 1.3, 1)


def turn(pts, angle):
    """Turns points (x right, y up) and hands them over with y down."""
    c, s = np.cos(angle), np.sin(angle)
    p = np.asarray(pts, float) @ np.array([[c, s], [-s, c]])
    return p * [1, -1]


def crystal(page, g, a, size, angle=0.0, width=0.055, arms=6, rich=3):
    """A frost crystal: six arms with branches at sixty degrees, a bead at every tip."""
    at, k = page.at(g, a)
    island = page.lab_near[tuple(np.clip(at[::-1].astype(int), 0, page.size - 1))]
    lay = lambda pts, w: page.stitch(at + turn(pts, angle) * k, w, k, island=island)
    for i in range(arms):
        t = 2 * np.pi * i / arms + np.pi / 2
        d = np.array([np.cos(t), np.sin(t)])
        lay([d * 0.06 * size, d * 0.55 * size, d * size], np.array([1.25, 1.0, 0.55]) * width)
        for j in range(rich):
            f = 0.34 + 0.50 * j / max(rich - 1, 1)
            long = size * (0.40 - 0.24 * j / max(rich - 1, 1))
            for s in (1, -1):
                e = np.array([np.cos(t + s * np.pi / 3), np.sin(t + s * np.pi / 3)])
                lay([d * f * size, d * f * size + e * long], np.array([0.95, 0.5]) * width)
        if size > 0.8:
            page.dot(at + turn([d * size * 1.04], angle)[0] * k, width * 0.95, k, island=island)


def fern(page, g, a, b, long, lean=0.0, bend=0.25, width=0.05, side=0.44, seed=0):
    """Hoar frost as it grows on a window: from point `a` towards `b`, a bent stem with branches at sixty degrees that get shorter
    towards the tip, and twigs on them."""
    at, k = page.at(g, a)
    to, _ = page.at(g, b)
    island = page.lab_near[tuple(np.clip(at[::-1].astype(int), 0, page.size - 1))]
    r = np.random.default_rng(seed)
    start = np.arctan2(-(to - at)[1], (to - at)[0]) + lean
    way = lambda th: np.array([np.cos(th), -np.sin(th)])
    lay = lambda pts, w: page.stitch(np.array(pts), np.array(w) * width, k, island=island)
    m = 16
    t = np.linspace(0, 1, m)
    th = start + bend * t
    P = at + np.concatenate([[[0, 0]], np.cumsum([way(x) * long * k / (m - 1) for x in th[1:]], 0)])
    lay(P, 1.25 - 0.80 * t)
    s, n = 0.09, 0
    while s < 0.96:
        p, h = np.array([np.interp(s, t, P[:, 0]), np.interp(s, t, P[:, 1])]), np.interp(s, t, th)
        for sg in (1, -1):
            L = side * long * (1 - s) ** 0.75 * min(1, 0.45 + s * 2.6) * r.uniform(0.70, 1.12)
            e = h + sg * np.pi / 3 * r.uniform(0.92, 1.06)
            q = [p, p + way(e) * L * k * 0.55, p + way(e) * L * k * 0.55 + way(e - sg * 0.12) * L * k * 0.45]
            lay(q, [0.85, 0.70, 0.40])
            if L > 0.34:
                for u in np.arange(0.30, 0.90, max(0.17, 0.13 / L)):
                    o = p + way(e) * L * k * u
                    for sh in (1, -1):
                        lay([o, o + way(e + sh * np.pi / 3) * k * L * 0.34 * (1 - u) ** 0.7], [0.62, 0.36])
        s += (0.105 + 0.02 * r.random()) * min(1.0, 1.5 / long) * (1 - 0.35 * s)
        n += 1


def snow(page, g, a, r):
    """One knot of thread on point `a`."""
    p, k = page.at(g, a)
    page.dot(p, r, k)


def burn(page, g, a, r, dark):
    """A spot where a spark has landed."""
    p, k = page.at(g, a)
    page.stain(p, r, k, dark)


def wings(page, g, a, size, angle=0.0):
    """A squadron's badge: a star between two wings of three feathers, inside a corded ring."""
    at, k = page.at(g, a)
    island = page.lab_near[tuple(np.clip(at[::-1].astype(int), 0, page.size - 1))]
    lay = lambda pts, w: page.stitch(at + turn(np.asarray(pts) * size, angle) * k, np.asarray(w) * size, k, island=island)
    t = np.linspace(0, 2 * np.pi, 60)
    lay(np.stack([np.cos(t), np.sin(t)], 1), 0.09)
    r = np.where(np.arange(11) % 2 == 0, 0.30, 0.13)
    b = np.pi / 2 + np.arange(11) * np.pi / 5
    lay(np.stack([np.cos(b) * r, np.sin(b) * r + 0.06], 1), 0.075)
    for s in (1, -1):
        for j in range(3):
            u = np.linspace(0, 1, 9)
            x = s * (0.36 + (0.48 - 0.13 * j) * u)
            y = 0.18 - 0.19 * j + 0.13 * np.sin(u * 1.9)
            lay(np.stack([x, y], 1), 0.115 * (1 - 0.6 * u))


def circuit(page, g, a, pitch=0.30, width=0.045, seed=1):
    """Conductor paths all over the piece that point `a` lies on: they run straight, turn by half a right angle and end in round
    pads, as on a board."""
    at, k = page.at(g, a)
    island = page.lab_near[tuple(np.clip(at[::-1].astype(int), 0, page.size - 1))]
    on = page.lab == island
    ys, xs = np.nonzero(on)
    step = pitch * k
    lo = np.array([xs.min(), ys.min()]) + step * 0.6
    nx, ny = (np.array([xs.max(), ys.max()]) - lo) // step
    r = np.random.default_rng(seed)
    ways = [(1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1)]
    used = set()

    def free(q):
        p = lo + np.array(q) * step
        i, j = int(p[1]), int(p[0])
        return q not in used and 0 <= q[0] <= nx and 0 <= q[1] <= ny and on[min(i, page.size - 1), min(j, page.size - 1)]
    order = r.permutation(int((nx + 1) * (ny + 1)))
    for o in order:
        q = (int(o % (nx + 1)), int(o // (nx + 1)))
        if not free(q):
            continue
        d, path = int(r.integers(8)), [q]
        used.add(q)
        for _ in range(int(r.integers(4, 15))):
            if r.random() < 0.28:
                d = (d + r.choice([-1, 1])) % 8
            for turn_ in (0, 1, -1):
                w = ways[(d + turn_) % 8]
                n = (path[-1][0] + w[0], path[-1][1] + w[1])
                if free(n):
                    d = (d + turn_) % 8
                    break
            else:
                break
            used.add(n)
            path.append(n)
        P = lo + np.array(path) * step
        if len(path) > 2:
            page.stitch(P, width, k, island=island)
        if len(path) > 2 or r.random() < 0.4:
            for e in (P[0], P[-1]):
                page.dot(e, width * 1.9, k, island=island)


def braid(page, g, I, W, width, raised=0.10):
    """A braid sewn on along a line (`I`, `W`: see trims.trace), in as many pieces as there are panels under it."""
    pts, lab, ks = [], [], []
    for ids, w in zip(I, W):
        q, k = zip(*(page.at(g, a) for a in ids))
        on = [page.lab_near[tuple(np.clip(p[::-1].astype(int), 0, page.size - 1))] for p in q]
        same = np.array([x == on[0] for x in on]) * w
        pts.append((same / same.sum()) @ np.array(q)); lab.append(on[0]); ks.append(k[0])
    pts, lab, k = np.array(pts), np.array(lab), float(np.mean(ks))
    cut = np.flatnonzero(np.r_[True, (lab[1:] != lab[:-1]) | (np.linalg.norm(np.diff(pts, axis=0), axis=1) > 2.5 * k), True])
    for a, b in zip(cut[:-1], cut[1:]):
        if b - a > 1:
            page.stitch(pts[a:b], width, k, raised, lab[a])


def lace(page, g, a, rows, cols, edge=1.0):
    """Lace over the whole of a ruffle that is a grid of `rows` along and `cols` across, point `a` its first: little holes in
    waves, closer towards the free edge, and a corded scallop along it."""
    for j in range(cols):
        t = j / (cols - 1)
        if t < 0.35:
            continue
        for i in range(j % 2, rows, 2):
            p, k = page.at(g, a + i * cols + j)
            page.stain(p, 0.055 + 0.03 * t, k, 0.45)
