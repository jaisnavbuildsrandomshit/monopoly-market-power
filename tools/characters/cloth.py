"""Tailoring: garments cut from the base mesh's clothing layer, fitted to the seated body and draped by simulation.

A Cloth keeps, for every vertex, its place on the finished character (v), its place on the neutral standing mesh
(n, used to describe cuts such as "above the waist") and its skin weights (w). Every operation acts on all of
them with the same linear map, so cuts and extra resolution never disturb the fit. Faces may carry a panel number
(tag): the piece of the pattern they are cut from. Seams run where it changes.
"""
import numpy as np
from mathutils.bvhtree import BVHTree
from scipy import sparse

import human as H
from parts import Part

S0, E0, W0 = np.array([1.68, 5.25, 0.15]), np.array([3.13, 3.49, 0.13]), np.array([4.31, 2.45, 1.76])


def soft(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Cloth:
    def __init__(self, v, f, n, w, names, tag=None):
        self.v, self.f, self.n, self.w, self.names = v, [tuple(int(i) for i in x) for x in f], n, w, names
        self.tag = np.zeros(len(self.f), int) if tag is None else np.asarray(tag, int)
        self.coarse = []  # the faces it had before each subdivision, the latest first: simpler versions of the same cloth

    def copy(self):
        c = Cloth(self.v.copy(), list(self.f), self.n.copy(), self.w.copy(), self.names, self.tag.copy())
        c.coarse = list(self.coarse)
        return c

    # ---- Cutting -------------------------------------------------------------------------------------

    @staticmethod
    def of(body, keep, layer='helper-tights'):
        """Faces of a layer whose corners all satisfy keep(neutral points)."""
        n = body.neutral
        ok = keep(n)
        fs = [body.faces[i] for i in range(len(body.faces)) if body.g[i] == layer and all(ok[k] for k in body.faces[i])]
        return Cloth(body.v, fs, n, body.w, body.names).tidy()

    def tidy(self):
        used = np.unique([i for f in self.f for i in f])
        m = -np.ones(len(self.v), int)
        m[used] = np.arange(len(used))
        return Cloth(self.v[used], [tuple(m[list(f)]) for f in self.f], self.n[used], self.w[used], self.names, self.tag)

    def _map(self, M, f, tag=None):
        return Cloth(M @ self.v, f, M @ self.n, M @ self.w, self.names, tag)

    def label(self, field):
        """Gives every face the panel number that field(neutral middle, arm weight) says."""
        mid = np.array([self.n[list(f)].mean(0) for f in self.f])
        arm = np.array([self.armw()[list(f)].mean() for f in self.f])
        self.tag = np.asarray(field(mid, arm), int)
        return self

    def clip(self, field):
        """Keeps the side where field(self) ≥ 0, cutting cleanly through faces."""
        d = np.asarray(field(self), float)
        d = np.where(np.abs(d) < 1e-6, 1e-6, d)
        rows, cols, vals, f2, new, tag = [], [], [], [], {}, []
        n = len(self.v)
        keepid = {}

        def old(i):
            if i not in keepid:
                keepid[i] = len(keepid) + len(new)
                rows.append(keepid[i]); cols.append(i); vals.append(1.0)
            return keepid[i]

        def cut(a, b):
            k = (min(a, b), max(a, b))
            if k not in new:
                t = d[k[0]] / (d[k[0]] - d[k[1]])
                t = np.clip(t, 0.02, 0.98)
                new[k] = len(keepid) + len(new)
                rows.extend([new[k]] * 2); cols.extend(k); vals.extend([1 - t, t])
            return new[k]

        for f, tg in zip(self.f, self.tag):
            s = [d[i] > 0 for i in f]
            if not any(s):
                continue
            if all(s):
                f2.append(tuple(old(i) for i in f))
                tag.append(tg)
                continue
            out = []
            for k, i in enumerate(f):
                j = f[(k + 1) % len(f)]
                if d[i] > 0:
                    out.append(old(i))
                if (d[i] > 0) != (d[j] > 0):
                    out.append(cut(i, j))
            if len(out) >= 3:
                f2.append(tuple(out))
                tag.append(tg)
        m = len(keepid) + len(new)
        M = sparse.csr_matrix((vals, (rows, cols)), shape=(m, n))
        return self._map(M, f2, tag)

    def keep(self, field):
        """Drops what lies wholly where field(self) < 0, in whole faces of its simplest version, so that all its versions stay."""
        d = np.asarray(field(self), float)
        chain = [self.f, *self.coarse]
        on = np.array([(d[list(f)] > 0).any() for f in chain[-1]])
        levels = [on]
        for k in range(len(chain) - 1, 0, -1):
            on = np.repeat(on, [len(f) for f in chain[k]])
            levels.insert(0, on)
        faces = [[f for f, x in zip(q, on) if x] for q, on in zip(chain, levels)]
        used = np.unique([i for f in faces[0] for i in f])
        to = -np.ones(len(self.v), int)
        to[used] = np.arange(len(used))
        faces = [[tuple(int(i) for i in to[list(f)]) for f in q] for q in faces]
        out = Cloth(self.v[used], faces[0], self.n[used], self.w[used], self.names, self.tag[levels[0]])
        out.coarse = faces[1:]
        return out

    def split(self, field, plus, minus, where=None, among=None):
        """Cuts faces along field = 0 without taking anything away, and numbers the two sides: a seam runs in a clean line.
        `where`: which points take part; `among`: only panels with these numbers."""
        d = np.asarray(field(self), float)
        d = np.where(np.abs(d) < 1e-6, 1e-6, d)
        on = np.ones(len(self.v), bool) if where is None else np.asarray(where(self), bool)
        part = np.ones(len(self.f), bool) if among is None else np.isin(self.tag, among)
        n = len(self.v)
        rows, cols, vals = list(range(n)), list(range(n)), [1.0] * n
        new, f2, tag = {}, [], []

        def cut(a, b):
            k = (min(a, b), max(a, b))
            if k not in new:
                t = np.clip(d[k[0]] / (d[k[0]] - d[k[1]]), 0.04, 0.96)
                new[k] = n + len(new)
                rows.extend([new[k]] * 2); cols.extend(k); vals.extend([1 - t, t])
            return new[k]

        for f, tg, p in zip(self.f, self.tag, part):
            if not p or not all(on[i] for i in f):
                f2.append(f); tag.append(tg)
                continue
            s = [d[i] > 0 for i in f]
            if all(s) or not any(s):
                f2.append(f); tag.append(plus if s[0] else minus)
                continue
            sides = {True: [], False: []}
            for k, i in enumerate(f):
                j = f[(k + 1) % len(f)]
                sides[s[k]].append(i)
                if s[k] != (d[j] > 0):
                    c = cut(i, j)
                    sides[True].append(c); sides[False].append(c)
            for side, tg2 in ((True, plus), (False, minus)):
                if len(sides[side]) >= 3:
                    f2.append(tuple(sides[side])); tag.append(tg2)
        # Neighbours of a cut edge that were left whole take the new point into their outline.
        out = []
        for f in f2:
            g = []
            for k, i in enumerate(f):
                g.append(i)
                j = f[(k + 1) % len(f)]
                c = new.get((min(i, j), max(i, j)))
                if c is not None:
                    g.append(c)
            out.append(tuple(g))
        M = sparse.csr_matrix((vals, (rows, cols)), shape=(n + len(new), n))
        return self._map(M, out, tag)

    # ---- Topology --------------------------------------------------------------------------------------

    def edges(self):
        """Every edge once, how many faces use it, and the faces' corner structure."""
        a = np.concatenate([np.array(f) for f in self.f])
        b = np.concatenate([np.roll(f, -1) for f in self.f])
        lo, hi = np.minimum(a, b), np.maximum(a, b)
        key = lo.astype(np.int64) * len(self.v) + hi
        u, inv, cnt = np.unique(key, return_inverse=True, return_counts=True)
        return np.stack([u // len(self.v), u % len(self.v)], 1), cnt, inv, a, b

    def loops(self):
        """Boundary loops as ordered vertex lists, following the faces' winding."""
        nxt = {}
        E, cnt, inv, a, b = self.edges()
        for x, y, c in zip(a, b, cnt[inv]):
            if c == 1:
                nxt[int(x)] = int(y)
        out, seen = [], set()
        for s in list(nxt):
            if s in seen:
                continue
            loop, k = [], s
            while k in nxt and k not in seen:
                seen.add(k)
                loop.append(k)
                k = nxt[k]
            if len(loop) > 2:
                out.append(loop)
        return out

    def subdivide(self, times=1):
        """Catmull–Clark; boundaries follow their own smooth curve."""
        c = self
        for _ in range(times):
            c = c._sub()
        return c

    def _sub(self):
        M, f, tag = self.divided()
        out = self._map(M, f, tag)
        out.coarse = [list(self.f), *self.coarse]
        return out

    def divided(self):
        """One round of Catmull–Clark: the linear map from old points to new ones, the new faces, their panels."""
        n = len(self.v)
        E, cnt, inv, a, b = self.edges()
        nf, ne = len(self.f), len(E)
        size = np.array([len(f) for f in self.f])
        face = np.repeat(np.arange(nf), size)
        corner = np.concatenate([np.array(f) for f in self.f])
        F = sparse.csr_matrix((1.0 / size[face], (face, corner)), shape=(nf, n))
        # Edge points.
        bd = cnt == 1
        Em = sparse.csr_matrix((np.full(2 * ne, 0.5), (np.repeat(np.arange(ne), 2), E.ravel())), shape=(ne, n))
        EF = sparse.csr_matrix((np.ones(len(inv)), (inv, face)), shape=(ne, nf))
        EFm = sparse.diags(1.0 / np.maximum(np.asarray(EF.sum(1)).ravel(), 1)) @ EF @ F
        inn = sparse.diags((~bd).astype(float))
        Ep = sparse.diags(np.where(bd, 1.0, 0.5)) @ Em + 0.5 * inn @ EFm
        # Vertex points.
        VF = sparse.csr_matrix((np.ones(len(corner)), (corner, face)), shape=(n, nf))
        val_f = np.asarray(VF.sum(1)).ravel()
        VE = sparse.csr_matrix((np.ones(2 * ne), (E.ravel(), np.repeat(np.arange(ne), 2))), shape=(n, ne))
        val_e = np.asarray(VE.sum(1)).ravel()
        k = np.maximum(val_e, 1)
        Q = sparse.diags(1 / np.maximum(val_f, 1)) @ VF @ F
        R = sparse.diags(1 / k) @ VE @ Em
        I = sparse.identity(n)
        V_in = sparse.diags(1 / k) @ Q + sparse.diags(2 / k) @ R + sparse.diags((k - 3) / k) @ I
        VEb = VE @ sparse.diags(bd.astype(float))
        nb = np.asarray(VEb.sum(1)).ravel()
        Rb = sparse.diags(1 / np.maximum(nb, 1)) @ VEb @ Em  # mean of the two boundary midpoints
        V_bd = 0.5 * I + 0.5 * Rb
        on = nb > 0
        Vp = sparse.diags((~on).astype(float)) @ V_in + sparse.diags(on.astype(float)) @ V_bd
        M = sparse.vstack([Vp, Ep, F]).tocsr()
        # Faces: one quad per corner.
        start = np.concatenate([[0], np.cumsum(size)])
        f2 = []
        for i, f in enumerate(self.f):
            s, m = start[i], size[i]
            for j in range(m):
                f2.append((f[j], n + inv[s + j], n + ne + i, n + inv[s + (j - 1) % m]))
        return M, f2, np.repeat(self.tag, size)

    def lap(self, pin_edges=True):
        """A row-stochastic neighbour average; boundary vertices average along the boundary only."""
        E, cnt, *_ = self.edges()
        n = len(self.v)
        bd = np.zeros(n, bool)
        bd[E[cnt == 1].ravel()] = True
        a, b, c = np.concatenate([E[:, 0], E[:, 1]]), np.concatenate([E[:, 1], E[:, 0]]), np.concatenate([cnt, cnt])
        ok = ~bd[a] | (c == 1) if pin_edges else np.ones(len(a), bool)
        L = sparse.csr_matrix((np.ones(ok.sum()), (a[ok], b[ok])), shape=(n, n))
        return sparse.diags(1 / np.maximum(np.asarray(L.sum(1)).ravel(), 1)) @ L

    # ---- Shape -------------------------------------------------------------------------------------------

    def normals(self):
        v = self.v
        n = np.zeros_like(v)
        for size in {len(f) for f in self.f}:
            q = np.array([f for f in self.f if len(f) == size])
            p = v[q]
            if size == 4:
                m = np.cross(p[:, 2] - p[:, 0], p[:, 3] - p[:, 1])
            else:
                m = sum(np.cross(p[:, k], p[:, (k + 1) % size]) for k in range(size))
            for k in range(size):
                np.add.at(n, q[:, k], m)
        return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)

    def push(self, d):
        self.v = self.v + self.normals() * np.broadcast_to(np.asarray(d, float), (len(self.v),))[:, None]
        return self

    def relax(self, times=5, k=0.5, mask=None):
        L = self.lap()
        m = 1.0 if mask is None else np.asarray(mask)[:, None]
        for _ in range(times):
            self.v = self.v + (L @ self.v - self.v) * k * m
        return self

    def outside(self, tree, gap, mask=None):
        """Keeps the cloth at least `gap` off a surface, for all of it or only where `mask` is true."""
        gap = np.broadcast_to(np.asarray(gap, float), (len(self.v),))
        for i in range(len(self.v)) if mask is None else np.nonzero(mask)[0]:
            hit, n, _, _ = tree.find_nearest(tuple(self.v[i]))
            if hit is None:
                continue
            hit, n = np.array(hit), np.array(n)
            s = (self.v[i] - hit) @ n
            if s < gap[i]:
                self.v[i] = hit + n * gap[i]
        return self

    def tree(self):
        return BVHTree.FromPolygons([tuple(x) for x in self.v], self.f)

    # ---- Fields for describing cuts and folds -------------------------------------------------------------

    def arm(self):
        """Distance along the arm on the neutral mesh: 0 at the shoulder, 1 at the elbow, 2 at the wrist; and the angle round it."""
        q = np.stack([np.abs(self.n[:, 0]), self.n[:, 1], self.n[:, 2]], 1)
        a, b = E0 - S0, W0 - E0
        t1, t2 = ((q - S0) @ a) / (a @ a), ((q - E0) @ b) / (b @ b)
        k = soft(-0.15, 0.15, (q - E0) @ (a / np.linalg.norm(a) + b / np.linalg.norm(b)))
        s = (1 - k) * t1 + k * (1 + t2)
        # The angle round the upper arm eases into the angle round the forearm, so stripes bend at the elbow.
        flat = 0
        for start, axis, t, weight in ((S0, a, t1, 1 - k), (E0, b, t2, k)):
            r = q - (start + axis * np.clip(t, 0, 1)[:, None])
            side = np.cross(axis / np.linalg.norm(axis), [0, 0, 1.0])
            side /= np.linalg.norm(side)
            up = np.cross(side, axis / np.linalg.norm(axis))
            d = np.stack([r @ side, r @ up], 1)
            flat = flat + weight[:, None] * d / (np.linalg.norm(d, axis=1, keepdims=True) + 1e-9)
        return s, np.arctan2(flat[:, 0], flat[:, 1])

    def armw(self):
        """How much each vertex belongs to an arm rather than the trunk."""
        ids = [i for i, k in enumerate(self.names) if k.split('_')[0] in ('upperarm', 'lowerarm', 'foretw1', 'foretw2', 'hand')]
        return self.w[:, ids].sum(1)

    def restw(self):
        """How much each vertex belongs to the trunk or a leg."""
        return self.w[:, [i for i, k in enumerate(self.names) if k.split('_')[0] in ('pelvis', 'spine', 'thigh', 'calf', 'foot', 'ball')]].sum(1)

    # ---- Finishing -----------------------------------------------------------------------------------------

    def rim(self, depth=0.35, roll=0.12, loops=None):
        """Turns the edges inward so the cloth has a thickness, with a softly rolled hem."""
        c = self
        N = c.normals()
        v, f, n, w = [c.v], list(c.f), [c.n], [c.w]
        off = len(c.v)
        for loop in (c.loops() if loops is None else loops):
            P, nn = c.v[loop], N[loop]
            m = len(loop)
            t = np.roll(P, -1, 0) - np.roll(P, 1, 0)
            t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9)
            out = np.cross(t, nn)  # points out of the cloth, past the edge
            rings = [P + out * roll * 0.7 - nn * roll * 0.45, P + out * roll * 0.55 - nn * roll * 1.5, P - out * roll * 0.8 - nn * roll * 2.0, P - out * depth * 2.2 - nn * (roll * 2.0)]
            prev = np.array(loop)
            for R in rings:
                ids = np.arange(off, off + m)
                v.append(R); n.append(c.n[loop]); w.append(c.w[loop])
                for k in range(m):
                    j = (k + 1) % m
                    f.append((prev[j], prev[k], ids[k], ids[j]))
                prev, off = ids, off + m
        return Cloth(np.concatenate(v), f, np.concatenate(n), np.concatenate(w), c.names)

    def uv(self, scale=0.2):
        """Cloth-space coordinates from the neutral mesh: round the body or limb, and down it (in units × scale)."""
        s, ang = self.arm()
        a = np.arctan2(self.n[:, 0], self.n[:, 2] - 0.4)
        return np.stack([a * 1.55 * 5, self.n[:, 1] * 5], 1) * scale, np.stack([ang * 0.62 * 5, s * 2.3 * 5], 1) * scale

    def part(self, name, mat, scale=0.2, **kw):
        """A Part with texture coordinates split where they wrap round."""
        sets, armw = self.uv(scale), self.armw()
        out, fuv, idx = [], [], 0
        lookup = {}
        for f in self.f:
            # A face belongs to the sleeve or to the body, never to both: the change is a clean seam.
            sleeve = int(armw[list(f)].mean() > 0.5)
            uv = sets[sleeve]
            u = uv[list(f), 0]
            p = 2 * np.pi * (0.62 if sleeve else 1.55) * 5 * scale
            ref = u[0]
            ids = []
            for i, x in zip(f, u):
                k = int(np.round((ref - x) / p))
                key = (i, k, sleeve)
                if key not in lookup:
                    lookup[key] = len(out)
                    out.append((x + k * p, uv[i, 1]))
                ids.append(lookup[key])
            fuv.append(tuple(ids))
        return Part(name, self.v, self.f, mat, np.array(out), fuv, w=self.w, **kw)


def join(cloths):
    v, f, n, w, off = [], [], [], [], 0
    for c in cloths:
        v.append(c.v); n.append(c.n); w.append(c.w)
        f += [tuple(i + off for i in x) for x in c.f]
        off += len(c.v)
    return Cloth(np.concatenate(v), f, np.concatenate(n), np.concatenate(w), cloths[0].names, np.concatenate([c.tag for c in cloths]))


def drape(c, body, frames=26, growth=0.05, pin=None, thickness=0.12, stiff=12.0, bend=2.5, gravity=0.35, obstacles=()):
    """Settles the cloth on the body in Blender. `growth` makes the pattern larger than the body, which folds it."""
    import bpy

    import blend as B
    from rigged import gb

    sc = bpy.context.scene
    col = bpy.data.collections.new('drape')
    sc.collection.children.link(col)

    def obj(name, v, f):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(x) for x in gb(v) * 0.02], [], f)  # metres
        o = bpy.data.objects.new(name, me)
        col.objects.link(o)
        return o

    skin = [body.faces[i] for i in body.body_faces]
    solid = [obj('body', body.v, skin)] + [obj('solid', o.v, o.f) for o in obstacles]
    for o in solid:
        m = o.modifiers.new('c', 'COLLISION')
        o.collision.thickness_outer = thickness * 0.02
        o.collision.cloth_friction = 12
    ob = obj('cloth', c.v, c.f)
    if pin is not None:
        vg = ob.vertex_groups.new(name='pin')
        for i, x in enumerate(np.clip(pin, 0, 1)):
            if x > 0.01:
                vg.add([i], float(x), 'REPLACE')
    m = ob.modifiers.new('cloth', 'CLOTH')
    s, k = m.settings, m.collision_settings
    s.quality = 6
    s.mass = 0.25
    s.tension_stiffness = s.compression_stiffness = stiff
    s.shear_stiffness = stiff * 0.5
    s.bending_stiffness = bend
    s.tension_damping = s.compression_damping = 8
    s.bending_damping = 1.5
    s.air_damping = 3
    s.shrink_min = -growth
    s.effector_weights.gravity = gravity
    if pin is not None:
        s.vertex_group_mass = 'pin'
        s.pin_stiffness = 2.0
    k.collision_quality = 3
    k.distance_min = max(0.001, thickness * 0.02)
    k.use_self_collision = False
    m.point_cache.frame_start, m.point_cache.frame_end = 1, frames
    sc.frame_start, sc.frame_end = 1, frames
    for fr in range(1, frames + 1):
        sc.frame_set(fr)
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    a = np.empty(len(c.v) * 3)
    ev.data.vertices.foreach_get('co', a)
    a = a.reshape(-1, 3) / 0.02
    out = c.copy()
    out.v = np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
    for o in [*solid, ob]:
        bpy.data.objects.remove(o)
    bpy.data.collections.remove(col)
    sc.frame_set(1)
    return out
