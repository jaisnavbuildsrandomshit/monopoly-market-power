"""Sewing: from a solved cloth to a finished garment with thick edges, seams and a flat pattern.

A Garment is what one dye region of the clothes is drawn from. It has the dense surface with all its folds (v), a calm
one under it (`form`, what the game's vertices follow), panels, and lines on it that mean something: an edge that is
stitched, a seam, a crease. `pattern` lays all garments of a person flat on one sheet, at one scale and without turning
them, so that one set of texture coordinates serves the baked picture and the weave alike, and the weave runs the way
the cloth was cut.
"""
import numpy as np
from scipy import sparse

import cloth as K
from parts import Part

soft = K.soft


def smooth_closed(P, times=4):
    for _ in range(times):
        P = P * 0.5 + (np.roll(P, 1, 0) + np.roll(P, -1, 0)) * 0.25
    return P


def smooth_open(P, times=4):
    P = P.copy()
    for _ in range(times):
        P[1:-1] = P[1:-1] * 0.5 + (P[2:] + P[:-2]) * 0.25
    return P


def normals(v, f):
    c = K.Cloth(v, f, v, np.zeros((len(v), 1)), ['x'])
    return c.normals()


class Garment:
    def __init__(self, name, mat, v, f, w, names, tag=None, form=None, calm=6, marks=None, grain=None, scale=1.0, simple=None):
        self.name, self.mat, self.names = name, mat, names
        self.v, self.f, self.w = np.asarray(v, float), [tuple(int(i) for i in x) for x in f], w
        self.tag = np.zeros(len(self.f), int) if tag is None else np.asarray(tag, int)
        self.form = form
        self.calm = calm
        self.marks = marks or []  # (kind, list of vertex ids along a line, closed)
        self.grain = grain  # per vertex: how far down the cloth it lies; the pattern hangs that way
        self.scale = scale
        self.uv = self.fuv = None
        # Simpler versions, finest first. Each is a list of (face, where its corners are found on the sheet: (dense face, corner)).
        self.simple = simple or []

    @classmethod
    def of(cls, c, name, mat, edge=0.16, depth=0.5, calm=6, loops=None, **kw):
        """A cloth with its edges turned in: `edge` is half its thickness, `depth` how far the hem reaches inside."""
        n0 = len(c.v)
        L = c.loops() if loops is None else loops
        v, f, w, g, tag = [c.v], list(c.f), [c.w], [c.n[:, 1]], list(c.tag)
        N = c.normals()
        owner = {}
        for i, face in enumerate(c.f):
            for a, b in zip(face, (*face[1:], face[0])):
                owner[(a, b)] = i
        off, marks = n0, []
        # Simpler versions: the faces the cloth had one, two … subdivisions ago. Corner j of a face became the first corner of the
        # j-th small face cut from it.
        simple, first = [], np.arange(len(c.f))
        for old in c.coarse:
            start = np.r_[0, np.cumsum([len(x) for x in old])]
            simple.append([(x, [(int(first[start[i] + j]), 0) for j in range(len(x))]) for i, x in enumerate(old)])
            first = first[start[:-1]]
        known = [max(max(x) for x in old) + 1 for old in c.coarse]  # the points each of them has
        for loop in L:
            P, nn = c.v[loop], N[loop]
            m = len(loop)
            t = np.roll(P, -1, 0) - np.roll(P, 1, 0)
            t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9)
            out = np.cross(t, nn)
            out = smooth_closed(out, 6)
            out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)
            nn = smooth_closed(nn, 3)
            # A soft roll: out, round and back in underneath.
            rings = [P + out * edge * 0.70 - nn * edge * 0.30, P + out * edge * 0.95 - nn * edge * 1.0, P + out * edge * 0.55 - nn * edge * 1.75, P - out * edge * 0.6 - nn * edge * 2.05, P - out * depth - nn * edge * 2.2]
            prev = np.array(loop)
            for R in rings:
                ids = np.arange(off, off + m)
                v.append(R); w.append(c.w[loop]); g.append(c.n[loop][:, 1])
                base = len(f)
                for k in range(m):
                    j = (k + 1) % m
                    f.append((prev[j], prev[k], ids[k], ids[j]))
                    tag.append(tag[owner[(loop[k], loop[j])]] if (loop[k], loop[j]) in owner else 0)
                for q, top in zip(simple, known):
                    has = [k for k in range(m) if loop[k] < top]
                    for k, j in zip(has, (*has[1:], *has[:1])):
                        last = base + (j - 1) % m
                        q.append(((prev[j], prev[k], ids[k], ids[j]), [(last, 0), (base + k, 1), (base + k, 2), (last, 3)]))
                prev, off = ids, off + m
            marks.append(('edge', list(loop), True))
        return cls(name, mat, np.concatenate(v), f, np.concatenate(w), c.names, tag, calm=calm, marks=marks, grain=np.concatenate(g), simple=simple, **kw)

    def edges(self):
        a = np.concatenate([np.array(x) for x in self.f])
        b = np.concatenate([np.roll(np.array(x), -1) for x in self.f])
        return np.unique(np.sort(np.stack([a, b], 1), 1), axis=0)

    def eased(self, k):
        """Points for the k-th simpler version: with so few of them a crease would only turn faces inside out, so they lie on the
        calm surface, and the picture keeps the creases. Trousers, bent sharply at the knee, are eased further. The finest one gives
        up part of its creases' depth, most on the sleeves: or its outline, once it has been thinned out, is a saw."""
        if k == 0:
            arm = self.w[:, [i for i, b in enumerate(self.names) if b.startswith(('upperarm', 'armtw', 'lowerarm', 'foretw'))]].sum(1)
            return self.v + (self.calm_form() - self.v) * (0.25 + 0.40 * arm)[:, None]
        return self.calm_form() if self.name != 'trousers' else self._ease(self.calm_form(), 24)

    def calm_form(self):
        """The calm surface under the folds. Edges and their rolls stay what they are."""
        if self.form is None:
            self.form = self._ease(self.v, self.calm)
        return self.form

    def _ease(self, v, times):
        if times:
            E, n = self.edges(), len(self.v)
            L = sparse.csr_matrix((np.ones(2 * len(E)), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(n, n))
            deg = np.maximum(np.asarray(L.sum(1)).ravel(), 1)
            L = sparse.diags(1 / deg) @ L
            free = np.ones(n)
            for kind, ids, _ in self.marks:
                if kind == 'edge':
                    free[ids] = 0
            hem = np.zeros(n, bool)
            hem[min((min(ids) for k, ids, _ in self.marks if k == 'edge'), default=n):] = False
            # Points added for the roll of the hem come after the cloth itself.
            if any(k == 'edge' for k, _, _ in self.marks):
                free[self.body_count():] = 0
            for _ in range(3):
                free = np.minimum(free, L @ free + 0.15)
            for _ in range(times):
                v = v + (L @ v - v) * 0.6 * free[:, None]
        return np.array(v)

    def body_count(self):
        """How many points belong to the cloth itself; the rest is the roll of its edges."""
        total = sum(len(ids) * 5 for k, ids, _ in self.marks if k == 'edge')
        return len(self.v) - total

    def lod(self, k):
        """Faces, and their corners on the sheet, of the k-th simpler version (or the simplest there is); 0 is the cloth itself."""
        if k == 0 or not self.simple:
            return self.f, self.fuv
        q = self.simple[min(k, len(self.simple)) - 1]
        return [tuple(int(i) for i in x) for x, _ in q], [tuple(self.fuv[a][b] for a, b in c) for _, c in q]

    def part(self):
        p = Part(self.name, self.v, self.f, self.mat, self.uv, self.fuv, w=self.w)
        p.bones = self.names
        p.garment = self
        return p


# ---------------------------------------------------------------------------
# The pattern.
# ---------------------------------------------------------------------------

def _unwrap(g):
    """Flattens every panel on its own with Blender's unwrapper. Returns per-corner uv in game units (roughly) and the island of each face."""
    import bpy

    import blend as B
    from rigged import gb
    me = bpy.data.meshes.new('flat')
    me.from_pydata([tuple(x) for x in gb(g.calm_form())], [], g.f)
    ob = bpy.data.objects.new('flat', me)
    bpy.context.scene.collection.objects.link(ob)
    # Seams: where the panel number changes.
    tag, first = g.tag, {}
    seam = set()
    for i, face in enumerate(g.f):
        for a, b in zip(face, (*face[1:], face[0])):
            k = (min(a, b), max(a, b))
            if k in first:
                if tag[first[k]] != tag[i]:
                    seam.add(k)
            else:
                first[k] = i
    for e in me.edges:
        k = tuple(sorted(e.vertices))
        e.use_seam = k in seam
    me.uv_layers.new(name='UVMap')
    B.activate(ob)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.unwrap(method='ANGLE_BASED', fill_holes=False, correct_aspect=False, margin=0.0)
    bpy.ops.object.mode_set(mode='OBJECT')
    uv = np.empty(len(me.loops) * 2)
    me.uv_layers[0].data.foreach_get('uv', uv)
    bpy.data.objects.remove(ob)
    return uv.reshape(-1, 2), seam


def _islands(g, seam):
    """Connected faces, not across seams."""
    from scipy.sparse.csgraph import connected_components
    first, pairs = {}, []
    for i, face in enumerate(g.f):
        for a, b in zip(face, (*face[1:], face[0])):
            k = (min(a, b), max(a, b))
            if k in first and k not in seam:
                pairs.append((first[k], i))
            first[k] = i
    n = len(g.f)
    p = np.array(pairs)
    _, lab = connected_components(sparse.coo_matrix((np.ones(len(p)), (p[:, 0], p[:, 1])), shape=(n, n)), directed=False)
    return lab


def pattern(garments, margin=0.35):
    """Lays all panels on one square sheet. Sets uv (0 … 1) on every garment; returns the sheet's side in game units."""
    boxes = []
    for g in garments:
        if g.uv is not None:  # brings its own flat shape, in game units, one uv per corner list
            corner = np.concatenate([np.array(x) for x in g.fuv])
            uv, lab = np.asarray(g.uv, float)[corner], getattr(g, 'islands', np.zeros(len(g.f), int))
            own = True
        else:
            uv, seam = _unwrap(g)
            lab, own = _islands(g, seam), False
        size = np.array([len(x) for x in g.f])
        face = np.repeat(np.arange(len(g.f)), size)
        vid = np.concatenate([np.array(x) for x in g.f])
        start = np.r_[0, np.cumsum(size)[:-1]]
        P = g.calm_form()
        out = np.zeros_like(uv)
        for k in range(lab.max() + 1):
            on = lab[face] == k
            q = uv[on]
            if not own:
                # Its real size.
                fs = np.nonzero(lab == k)[0]
                a3 = a2 = 0.0
                for i in fs:
                    ids = np.array(g.f[i])
                    c = uv[start[i]:start[i] + size[i]]
                    a3 += np.linalg.norm(sum(np.cross(P[ids[j]] - P[ids[0]], P[ids[j + 1]] - P[ids[0]]) for j in range(1, len(ids) - 1)))
                    a2 += abs(sum((c[j] - c[0])[0] * (c[j + 1] - c[0])[1] - (c[j] - c[0])[1] * (c[j + 1] - c[0])[0] for j in range(1, len(ids) - 1)))
                q = q * np.sqrt(a3 / max(a2, 1e-12))
                # Hung by the grain: up on the cloth is up on the sheet.
                gr = (g.grain if g.grain is not None else P[:, 1])[vid[on]]
                z = q - q.mean(0)
                d, *_ = np.linalg.lstsq(z, gr - gr.mean(), rcond=None)
                ang = np.arctan2(d[0], d[1])
                c_, s_ = np.cos(ang), np.sin(ang)
                q = z @ np.array([[c_, s_], [-s_, c_]])
            q = q * g.scale
            q = q - q.min(0)
            out[on] = q
            boxes.append([g, on, q.max(0), None, k])
        g._flat = out
    # Shelves, tallest first; the smallest square that holds them.
    boxes.sort(key=lambda b: -b[2][1])
    area = sum((b[2][0] + margin) * (b[2][1] + margin) for b in boxes)
    side = max(np.sqrt(area), max(b[2].max() + margin for b in boxes))
    while True:
        if _shelve(boxes, side, margin):
            break
        side *= 1.015
    for g, on, size, at, _ in boxes:
        g._flat[on] += at
    for g in garments:
        corner = g._flat / side
        # One uv per distinct corner of a point.
        vid = np.concatenate([np.array(x) for x in g.f])
        key = np.concatenate([vid[:, None], np.round(corner * 1e6).astype(int)], 1)
        _, idx, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        inv = inv.ravel()
        g.uv = corner[idx]
        s = np.r_[0, np.cumsum([len(x) for x in g.f])]
        g.fuv = [tuple(int(i) for i in inv[s[i]:s[i + 1]]) for i in range(len(g.f))]
        g.side = side
        del g._flat
    return side


def _shelve(boxes, side, margin):
    """Bottom-left packing on a skyline."""
    sky = [(0.0, 0.0, side)]  # x, height, width
    for b in boxes:
        w, h = b[2] + margin
        best = None
        for i in range(len(sky)):
            x, y, need, j = sky[i][0], 0.0, w, i
            if x + w > side:
                break
            while need > 1e-9 and j < len(sky):
                y = max(y, sky[j][1])
                need -= sky[j][2] if j > i else sky[j][2]
                j += 1
            if y + h <= side and (best is None or (y + h, x) < best[:2]):
                best = (y + h, x, y)
        if best is None:
            return False
        top, x, y = best
        b[3] = np.array([x + margin / 2, y + margin / 2])
        new = []
        for sx, sy, sw in sky:
            a, e = sx, sx + sw
            if e <= x or a >= x + w:
                new.append((sx, sy, sw))
                continue
            if a < x:
                new.append((a, sy, x - a))
            if e > x + w:
                new.append((x + w, sy, e - x - w))
        new.append((x, top, w))
        new.sort()
        sky = new
    return True
