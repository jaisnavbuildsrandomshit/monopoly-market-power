"""One character's body: a seated figure with a designed head (headform.py) on its neck, its skin and its face shapes. All
output is in game space; what is set into the head is in features.py."""
import numpy as np
from mathutils.bvhtree import BVHTree

import headfit as HT
import human as H
import pose as P
import sculpt as S
import skin as K
from parts import Part


class Body:
    """One character's body: seated mesh, weights, face shapes, and anchors from the neutral face."""

    def __init__(self, spec):
        self.spec = spec
        base, _, faces, fuv, g = H.base_mesh()
        self.neutral, self.faces, self.fuv, self.g = base, faces, fuv, g
        self.vg = H.vertex_groups()
        v = H.shape(dict(**spec['macro'], race=spec['race']), spec['details'])
        # A designed head on this body's neck.
        fitted, self.design = HT.fit(spec['form'])
        shift = H.joints(v)['head'][0] - H.joints(base)['head'][0]
        up = K.smoothstep(5.74, 6.16, base[:, 1])[:, None] * (np.abs(base[:, :1]) < 1.2)
        v = v * (1 - up) + (fitted + shift) * up
        # Clothes are cut over the chest, so it is smoothed out first.
        flat = np.zeros(len(v))
        flat[H.target('breast/nipple-size-incr')[0]] = 1
        v = S.relax(v, flat, 90, 0.8)
        self.k = np.asarray(spec['props'].get('head', 1.0)) * spec['scale']  # how much the head was enlarged
        v = S.proportions(v, spec['props']) * spec['scale']
        if 'sculpt' in spec:
            v = spec['sculpt'](v)
        self.seat = P.Seated(v, hips_y=spec.get('hips', P.HIPS_Y))
        self.v = self.seat.v
        self.names, self.w = self.seat.names, self.seat.w
        self.head = self.w[:, self.names.index('head')]
        # From the design's space to the seated figure's.
        on = (self.head > 0.9999) & (base[:, 1] > 6.4)
        self._lay = np.linalg.lstsq(np.concatenate([fitted[on], np.ones((on.sum(), 1))], 1), self.v[on], rcond=None)[0]
        self.body_faces = [i for i, x in enumerate(g) if x == 'body']
        head_faces = [i for i in self.body_faces if base[list(faces[i])][:, 1].min() > 5.6 and np.abs(base[list(faces[i])][:, 0]).max() < 1.2]
        self._hf = [faces[i] for i in head_faces]
        self.front = BVHTree.FromPolygons([tuple(x) for x in base], self._hf)
        self.surface = BVHTree.FromPolygons([tuple(x) for x in self.v], [faces[i] for i in self.body_faces])
        self.morphs = {k: self.to_game(d, True) * self.head[:, None] for k, d in HT.shapes(fitted, self.design).items()}

    def to_game(self, p, direction=False):
        """Points (or offsets) of the head's design in game space."""
        return np.asarray(p, float) @ self._lay[:3] + (0 if direction else self._lay[3])

    # ---- Anchors: a point on the neutral face, followed onto this character's face -----------------

    def anchor(self, x, y, lift=0.0, from_dir=(0, 0, -1)):
        """The skin at (x, y) as seen from the front of the neutral face: position, normal, corner weights."""
        o = np.array([x, y, 1.0]) - np.asarray(from_dir, float) * 4
        hit, n, fi, _ = self.front.ray_cast(tuple(o), from_dir)
        if hit is None:
            hit, n, fi, _ = self.front.find_nearest((x, y, 1.0))
        return self._on(self._hf[fi], np.array(hit), lift)

    def _on(self, f, hit, lift):
        q = self.neutral[list(f)]
        # Inverse bilinear by least squares is overkill here: inverse-distance weights on the quad are smooth enough.
        d = np.linalg.norm(q - hit, axis=1)
        A = np.vstack([q.T, np.ones(4) * 10])
        w, *_ = np.linalg.lstsq(np.vstack([A, np.eye(4) * 0.02]), np.concatenate([hit, [10], np.full(4, 0.005)]), rcond=None)
        w = np.clip(w, 0, None)
        w /= w.sum()
        ids = list(f)
        p = w @ self.v[ids]
        a, b, c, e = self.v[ids]
        n = np.cross(b - a, c - a) + np.cross(c - a, e - a)
        n /= np.linalg.norm(n)
        return ids, w, p + n * lift, n

    def nearest(self, pts):
        """Corner ids and weights of the closest skin to points in game space (for weights and face shapes)."""
        ids, ws = [], []
        faces = [self.faces[i] for i in self.body_faces]
        for p in np.asarray(pts, float):
            hit, n, fi, d = self.surface.find_nearest(tuple(p))
            f = list(faces[fi])
            q = self.v[f]
            dd = np.maximum(np.linalg.norm(q - np.array(hit), axis=1), 1e-5)
            w = 1 / dd**2
            ids.append(f)
            ws.append(w / w.sum())
        return np.array(ids), np.array(ws)

    def skin_weights(self, ids, ws):
        return np.einsum('ij,ijk->ik', ws, self.w[ids])

    # ---- The skin surface ----------------------------------------------------------------------------

    def shown(self, keep):
        """The faces of the skin that stay: `keep(centre_neutral, centre_game)` says which; `keep.also`, if there is one, is true
        for points that stay as well (fingers that look out of a glove)."""
        also = getattr(keep, 'also', np.zeros(len(self.v), bool))
        return [i for i in self.body_faces if keep(self.neutral[list(self.faces[i])].mean(0), self.v[list(self.faces[i])].mean(0)) or also[list(self.faces[i])].any()]

    def skin_part(self, ids):
        """The visible skin, from the faces that are shown."""
        uv, _ = K.layout()
        used = np.unique([k for i in ids for k in self.faces[i]])
        remap = -np.ones(len(self.v), int)
        remap[used] = np.arange(len(used))
        uvu = np.unique([k for i in ids for k in self.fuv[i]])
        rem2 = -np.ones(len(uv), int)
        rem2[uvu] = np.arange(len(uvu))
        # Game space mirrors nothing (it is a half turn), so the winding stays.
        f = [remap[list(self.faces[i])] for i in ids]
        fu = [rem2[list(self.fuv[i])] for i in ids]
        return Part('skin', self.v[used], f, 'skin', uv[uvu], fu, w=self.w[used], morphs={k: d[used] for k, d in self.morphs.items()})

    # ---- Eyes ----------------------------------------------------------------------------------------

    def eye_ball(self, s):
        e = self.design.f['eye']
        return self.to_game([[e['x'] * (1 if s == 'l' else -1), e['y'], e['z']]])[0], e['r'] * float(np.linalg.norm(self._lay[0]))


def fine_skin(body, ids, refine):
    """The skin of a designed head, as fine as it needs to be and no finer: every quad of the face in four, the back of a
    head that hair covers as it is, nothing behind the eyeballs or the lips. The points lie on the smooth surface itself."""
    zones = HT.zones()
    n = body.neutral
    socket = np.zeros(len(n), bool)
    for i in HT.EYE_IN[2:]:
        socket[HT.loop(i)] = socket[HT.mirror()[HT.loop(i)]] = True
    ball = np.minimum(*(np.linalg.norm(n - [s * 0.3077, 7.284, 1.24], axis=1) for s in (1, -1)))
    socket |= zones['lining'] & (ball < 0.20) & (n[:, 2] < 1.15)
    # Nor is the base's own mouth of any use beyond the inner edge of the lips (features.teeth has a better one).
    lips = np.concatenate([HT.loop(i) for i in (HT.MOUTH[0], HT.MOUTH[-1], HT.MOUTH[-2], HT.MOUTH_IN[0])])
    deep = zones['lining'] & (n[:, 1] < 7.0) & (n[:, 1] > 6.3) & (np.abs(n[:, 0]) < 0.6)
    deep[lips] = False
    socket |= deep
    p0 = body.skin_part(ids)
    # skin_part numbers its points in the order of the whole mesh.
    used = np.unique([k for i in ids for k in body.faces[i]])
    keep_f = [k for k, f in enumerate(p0.f) if not all(socket[used[j]] for j in f)]
    p0 = p0.copy(f=[p0.f[k] for k in keep_f], fuv=[p0.fuv[k] for k in keep_f])
    p1 = refine(p0, body.names)
    p2 = refine(p1, body.names)
    m = len(p1.v)
    v, w, morphs = p2.v[:m], p2.w[:m], {k: d[:m] for k, d in p2.morphs.items()}
    bald = 'scalp' not in body.spec['skin']

    def fine(f):
        q = n[used[list(f)]]
        c = q.mean(0)
        if c[1] < 5.7:
            return True
        if zones['lining'][used[list(f)]].all():
            return ball[used[list(f)]].min() < 0.22  # only the edge of the lids
        if bald or zones['ear'][used[list(f)]].any():
            return True
        return K.hairline(c[None], 0.0)[0] < -0.10 and c[2] > 0.15 or c[1] < 6.3 and c[2] > 0.0

    pick = [fine(f) for f in p0.f]
    split = set()
    for k, f in enumerate(p0.f):
        if pick[k]:
            split |= {frozenset(e) for e in zip(f, (*f[1:], f[0]))}
    fs, us = [], []
    for k, f in enumerate(p0.f):
        kids, ku = p1.f[4 * k:4 * k + 4], p1.fuv[4 * k:4 * k + 4]
        if pick[k]:
            fs += kids
            us += ku
            continue
        poly, pu = [], []
        for j in range(4):
            poly.append(kids[j][0])
            pu.append(ku[j][0])
            if frozenset((f[j], f[(j + 1) % 4])) in split:
                poly.append(kids[j][1])
                pu.append(ku[j][1])
        if len(poly) == 4:
            fs.append(tuple(poly))
            us.append(tuple(pu))
        else:  # a neighbour is finer: a fan from the middle meets all its points
            c, cu = kids[0][2], ku[0][2]
            for j in range(len(poly)):
                fs.append((poly[j], poly[(j + 1) % len(poly)], c))
                us.append((pu[j], pu[(j + 1) % len(poly)], cu))
    seen = np.unique(np.concatenate([np.array(f) for f in fs]))
    to = -np.ones(m, int)
    to[seen] = np.arange(len(seen))
    return Part('skin', v[seen], [tuple(to[list(f)]) for f in fs], 'skin', p1.uv, us, w=w[seen], morphs={k: d[seen] for k, d in morphs.items()})


