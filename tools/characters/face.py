"""The head: body surface with face shapes, eyes, lashes, brows, teeth. All output is in game space."""
import os

import numpy as np
from mathutils.bvhtree import BVHTree
from PIL import Image
from scipy import ndimage

import headfit as HT
import human as H
import pose as P
import sculpt as S
import features as FT
import skin as K
from parts import Part, grid, merge, spline, tube

MORPHS = ['blinkL', 'blinkR', 'wide', 'squint', 'browUpL', 'browUpR', 'browDown', 'browSad', 'smile', 'smirk', 'frown', 'open', 'pucker', 'grin']


class Body:
    """One character's body: seated mesh, weights, face shapes, and anchors from the neutral face."""

    def __init__(self, spec):
        self.spec = spec
        base, _, faces, fuv, g = H.base_mesh()
        self.neutral, self.faces, self.fuv, self.g = base, faces, fuv, g
        self.vg = H.vertex_groups()
        v = H.shape(dict(**spec['macro'], race=spec['race']), spec['details'])
        self.design = None
        if 'form' in spec:  # a designed head on this body's neck
            fitted, self.design = HT.fit(spec['form'])
            shift = H.joints(v)['head'][0] - H.joints(base)['head'][0]
            up = K.smoothstep(5.74, 6.16, base[:, 1])[:, None] * (np.abs(base[:, :1]) < 1.2)
            v = v * (1 - up) + (fitted + shift) * up
        elif 'style' in spec:
            v = S.stylise(v, **spec['style'])
        # Clothes are cut over the chest, so it is smoothed out first.
        flat = np.zeros(len(v))
        flat[H.target('breast/nipple-size-incr')[0]] = 1
        v = S.relax(v, flat, 90, 0.8)
        self.clean = spec.get('style', {}).get('clean', 0)
        self.show = 0.068 if spec['macro']['gender'] < 0.5 else 0.050  # how far a grin lifts the upper lip: fuller lips need more
        self.shaped = v
        self.k = np.asarray(spec['props'].get('head', 1.0)) * spec['scale']  # how much the head was enlarged
        v = S.proportions(v, spec['props']) * spec['scale']
        if 'sculpt' in spec:
            v = spec['sculpt'](v)
        self.seat = P.Seated(v, hips_y=spec.get('hips', P.HIPS_Y))
        self.v = self.seat.v
        self.names, self.w = self.seat.names, self.seat.w
        self.head = self.w[:, self.names.index('head')]
        if self.design:  # from the design's space to the seated figure's
            on = (self.head > 0.9999) & (base[:, 1] > 6.4)
            self._lay = np.linalg.lstsq(np.concatenate([fitted[on], np.ones((on.sum(), 1))], 1), self.v[on], rcond=None)[0]
            self._fitted = fitted
        self.body_faces = [i for i, x in enumerate(g) if x == 'body']
        head_faces = [i for i in self.body_faces if base[list(faces[i])][:, 1].min() > 5.6 and np.abs(base[list(faces[i])][:, 0]).max() < 1.2]
        self._hf = [faces[i] for i in head_faces]
        self.front = BVHTree.FromPolygons([tuple(x) for x in base], self._hf)
        self.surface = BVHTree.FromPolygons([tuple(x) for x in self.v], [faces[i] for i in self.body_faces])
        if self.design:
            self.morphs = {k: self.to_game(d, True) * self.head[:, None] for k, d in HT.shapes(fitted, self.design).items()}
        else:
            self.morphs = self._morphs()
            self._rest(spec.get('rest', {}))

    def to_game(self, p, direction=False):
        """Points (or offsets) of the head's design in game space."""
        return np.asarray(p, float) @ self._lay[:3] + (0 if direction else self._lay[3])

    def _rest(self, rest):
        """The resting look (relaxed lids, a hint of a smile) becomes the bind face; closing still closes fully."""
        for k, x in rest.items():
            self.v = self.v + self.morphs[k] * x
        for k in ('blinkL', 'blinkR'):
            self.morphs[k] = self.morphs[k] * (1 - rest.get(k, 0)) - self.morphs['squint'] * 0
        self.surface = BVHTree.FromPolygons([tuple(x) for x in self.v], [self.faces[i] for i in self.body_faces])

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

    def follow(self, ids, ws, names=MORPHS):
        """Face shapes for points glued to the skin."""
        out = {}
        for k in names:
            d = self.morphs[k]
            x = np.einsum('ij,ijk->ik', ws, d[ids])
            if np.abs(x).max() > 1e-3:
                out[k] = x
        return out

    def skin_weights(self, ids, ws):
        return np.einsum('ij,ijk->ik', ws, self.w[ids])

    # ---- Face shapes ---------------------------------------------------------------------------------

    def _morphs(self):
        n = self.neutral
        x, y, z = n[:, 0], n[:, 1], n[:, 2]
        head = (self.head > 0.02) | (y > 6.0)
        unit = H.expression_delta
        skin = np.zeros(len(n), bool)
        skin[self.vg['body']] = True

        def brush(c, r):
            q = np.stack([np.abs(x), y, z], 1)
            return S.falloff(q, c, r) * skin

        L, R = x > 0, x < 0
        sL = K.smoothstep(-0.10, 0.10, x)
        sR = 1 - sL
        m = {}
        # Lids: MakeHuman's closure, fitted to this character's eye.
        for side, name in (('left', 'blinkL'), ('right', 'blinkR')):
            m[name] = self._closure(side, unit(f'eye-{side}-closure'))
        lift = self.spec.get('wide', 1.25)  # heavy lids go up less
        m['wide'] = self._opened('left', unit('eye-left-opened-up') * lift) + self._opened('right', unit('eye-right-opened-up') * lift)
        m['squint'] = (unit('eye-left-slit') + unit('eye-right-slit')) * 1.1
        m['squint'][:, 1] += brush([0.36, 7.04, 1.40], [0.36, 0.16, 0.4]) * 0.045
        brow = brush([0.36, 7.52, 1.42], [0.44, 0.34, 0.6]) * (y > 7.36)
        for name, s in (('browUpL', sL), ('browUpR', sR)):
            d = np.zeros_like(n)
            d[:, 1] = brow * s * 0.135
            m[name] = d + unit(f"eyebrows-{'left' if name[-1] == 'L' else 'right'}-up") * 0.4
        d = np.zeros_like(n)
        inner = brush([0.15, 7.48, 1.5], [0.26, 0.28, 0.5]) * (y > 7.34)
        d[:, 1] = -brow * 0.055 - inner * 0.075
        d[:, 0] = -np.sign(x) * inner * 0.045
        d[:, 2] = inner * 0.02
        m['browDown'] = d
        d = np.zeros_like(n)
        outer = brush([0.58, 7.47, 1.2], [0.28, 0.24, 0.5]) * (y > 7.34)
        d[:, 1] = inner * 0.125 - outer * 0.06
        d[:, 0] = -np.sign(x) * inner * 0.03
        m['browSad'] = d
        # The mouth. A smile curves the whole lip line, a little at the middle and most at the corners, widens it
        # and wraps it round the teeth; pulling only the corners up gives a sharp V.
        across = np.minimum(np.abs(x) / 0.25, 1)
        out_x, out_y = np.maximum(np.abs(x) - 0.25, 0) / 0.34, np.maximum(np.abs(y - 6.615) - 0.08, 0) / 0.22
        reach = (1 - K.smoothstep(0, 1, np.hypot(out_x, out_y))) * K.smoothstep(0.7, 1.1, z) * skin
        reach = self._outside(reach)  # widening the mouth's lining would push it out through the jaw
        puff = brush([0.42, 6.93, 1.36], [0.28, 0.26, 0.4])
        smile = unit('mouth-corner-puller') * 0.30
        smile[:, 0] += np.sign(x) * 0.055 * across * reach
        smile[:, 1] += (0.060 * across**2 - 0.006 * (1 - across**2)) * reach + puff * 0.045
        smile[:, 2] += -0.030 * across**2 * reach + puff * 0.045
        if self.clean:  # a soft cheek instead of a sharp dimple beside the mouth
            beside = np.sqrt((x / 0.275) ** 2 + ((y - 6.605) / 0.130) ** 2)
            near = brush([0.34, 6.74, 1.38], [0.30, 0.34, 0.5]) ** 0.5 * K.smoothstep(1.0, 1.35, beside)
            smile = S.relax(smile, near * self.clean, 25)
        m['smile'] = smile
        m['smirk'] = smile * sR[:, None] * 1.15
        m['frown'] = unit('mouth-depression') * 1.3
        m['open'] = unit('mouth-open') * 0.95
        m['pucker'] = unit('mouth-pursing') * 0.9 + unit('mouth-protusion') * 0.35
        # Showing teeth: the upper lip lifts off them and the lower one drops a little, not at all in the corners.
        # Which lip a point belongs to is read off the jaw: the lower lip swings with it, the upper one stays.
        lower = K.smoothstep(0.08, 0.26, -unit('mouth-open')[:, 1])
        part = self._outside((1 - np.minimum(np.abs(x) / 0.26, 1) ** 3) * K.smoothstep(1.1, 1.3, z) * skin * (y > 6.2) * (y < 7.0))
        d = np.zeros_like(n)
        d[:, 0] = np.sign(x) * 0.022 * across * reach
        d[:, 1] = part * (self.show * (1 - lower) * (1 - K.smoothstep(6.69, 6.80, y)) - 0.030 * lower * K.smoothstep(6.36, 6.48, y))
        d[:, 2] = -0.018 * reach
        m['grin'] = d
        out = {}
        for k, d in m.items():
            d = d * head[:, None]
            out[k] = self.seat.head_delta(d * self.k)
        return out

    def _outside(self, mask):
        """Fades a brush out inside the mouth: what lies well behind other skin, seen from outside, is its lining."""
        out = mask.copy()
        for i in np.where(mask > 0)[0]:
            p = self.neutral[i]
            d = np.array([np.clip(p[0] / 0.6, -1, 1) * 0.8, 0.0, 1.0])
            d /= np.linalg.norm(d)
            hit, _, _, far = self.front.ray_cast(tuple(p + d * 0.012), tuple(d))
            if hit is not None:
                out[i] *= 1 - K.smoothstep(0.08, 0.20, far)
        return out

    def _ball(self, s):
        """Centre and radius of an eyeball, on this character's face at MakeHuman's size."""
        e = self.shaped[self.vg[f'helper-{s}-eye']]
        r = np.ptp(e[:, 0]) / 2
        return np.array([(e[:, 0].min() + e[:, 0].max()) / 2, (e[:, 1].min() + e[:, 1].max()) / 2, e[:, 2].max() - r]), r

    def _opened(self, side, d):
        """A lid that goes up slides over the eyeball: it keeps its distance from the middle of the eye."""
        c, r = self._ball(side[0])
        w = self.shaped + d - c
        far, was = np.linalg.norm(w, axis=1), np.linalg.norm(self.shaped - c, axis=1)
        near = 1 - K.smoothstep(1.35 * r, 1.9 * r, was)
        return d + w * ((was / np.maximum(far, 1e-6) - 1) * near)[:, None]

    def _closure(self, side, d):
        """The closing shape fitted to this face: along its whole length the upper lid comes down until it just meets
        the lower one, and it lies on the eyeball instead of standing off it."""
        v, s = self.shaped, side[0]
        across = lambda i: np.abs(v[i][:, 0])
        up, lo = [k[np.argsort(across(k))] for k in (np.asarray(H.lid_line(s, u)[0]) for u in (True, False))]
        x = across(up)
        # Shut eyes make a shallow curve: the lower lid comes up a little and the outer corner sinks.
        raise_ = H.expression_delta(f'eye-{side}-slit')
        raise_ = raise_ * (raise_[:, 1] > 0)[:, None]
        mid = len(lo) // 2
        opening = float(np.interp(x[len(x) // 2], x, v[up][:, 1]) - np.interp(x[len(x) // 2], across(lo), v[lo][:, 1]))
        raise_ *= 0.24 * opening / max(raise_[lo[mid - 1:mid + 2], 1].mean(), 1e-3)
        corner = self.neutral[up[-1]]
        sink = np.zeros_like(v)
        away = np.linalg.norm((self.neutral - corner) / [0.13, 0.12, 0.25], axis=1)
        sink[:, 1] = -0.45 * max(v[up[-1], 1] - v[lo][:, 1].min(), 0) * (1 - K.smoothstep(0.15, 1.0, away))
        add = raise_ + sink
        v0, v = v, v + add
        gap = v[up][:, 1] - np.interp(x, across(lo), v[lo][:, 1]) + 0.010
        move = np.interp(x, across(lo), d[lo][:, 1]) - d[up][:, 1]
        k = np.clip(gap / np.maximum(move, 0.012), 0.2, 2.0)
        for _ in range(3):
            k = np.convolve(np.pad(k, 1, 'edge'), [0.25, 0.5, 0.25], 'valid')
        q = v + d * np.interp(np.abs(v[:, 0]), x, k)[:, None]
        c, r = self._ball(s)
        w = q - c
        far = np.linalg.norm(w, axis=1)
        size = np.linalg.norm(d, axis=1)
        lid = K.smoothstep(0.10, 0.55, size / size.max())
        near = np.where(far > 1.07 * r, 1.07 * r + (far - 1.07 * r) * 0.22, far)
        return c + w * (1 + (near / np.maximum(far, 1e-6) - 1) * lid)[:, None] - v0

    # ---- The skin surface ----------------------------------------------------------------------------

    def skin_part(self, keep):
        """The visible skin: `keep(centre_neutral, centre_game)` says which faces stay."""
        uv, _ = K.layout()
        ids = [i for i in self.body_faces if keep(self.neutral[list(self.faces[i])].mean(0), self.v[list(self.faces[i])].mean(0))]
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
        if self.design:
            e = self.design.f['eye']
            return self.to_game([[e['x'] * (1 if s == 'l' else -1), e['y'], e['z']]])[0], e['r'] * float(np.linalg.norm(self._lay[0]))
        ids = self.vg[f'helper-{s}-eye']
        q = self.v[ids]
        r = np.ptp(q[:, 0]) / 2
        c = np.array([(q[:, 0].min() + q[:, 0].max()) / 2, (q[:, 1].min() + q[:, 1].max()) / 2, 0])
        c[2] = q[:, 2].max() - r if False else (q[:, 2].min() + r)
        return c, r


def fine_skin(body, keep, refine):
    """The skin of a designed head, as fine as it needs to be and no finer: every quad of the face in four, the back of a
    head that hair covers as it is, nothing behind the eyeballs. The points lie on the smooth surface itself."""
    zones = HT.zones()
    n = body.neutral
    socket = np.zeros(len(n), bool)
    for i in HT.EYE_IN[2:]:
        socket[HT.loop(i)] = socket[HT.mirror()[HT.loop(i)]] = True
    ball = np.minimum(*(np.linalg.norm(n - [s * 0.3077, 7.284, 1.24], axis=1) for s in (1, -1)))
    socket |= zones['lining'] & (ball < 0.20) & (n[:, 2] < 1.15)
    p0 = body.skin_part(keep)
    # skin_part numbers its points in the order of the whole mesh.
    ids = [i for i in body.body_faces if keep(n[list(body.faces[i])].mean(0), body.v[list(body.faces[i])].mean(0))]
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


PUPIL, IRIS = 0.250, 0.620  # radians from the axis: large, soft irises suit these faces


def eyes(body):
    if body.design:
        return FT.eyes(body)
    out = []
    for s, bone in (('l', 'eye_l'), ('r', 'eye_r')):
        c, r = body.eye_ball(s)
        th = np.concatenate([[0.0], np.linspace(0.05, PUPIL, 4), np.linspace(PUPIL + 0.05, IRIS, 8), np.linspace(IRIS + 0.05, 1.45, 9), [1.8, 2.3, 2.8, np.pi]])
        n = 36
        a = np.linspace(0, 2 * np.pi, n, endpoint=False)

        def shell(t, tex_t):
            rr = r * (1 + 0.055 * np.clip(1 - (t / (IRIS * 1.06)) ** 2, 0, 1) ** 0.8)
            P_ = np.stack([np.sin(t)[:, None] * np.cos(a) * rr[:, None], np.sin(t)[:, None] * np.sin(a) * rr[:, None], -np.cos(t)[:, None] * np.ones(n) * rr[:, None]], -1)
            v, f, _ = grid(P_, close_u=True)
            rho = np.sqrt(tex_t / np.pi) * 0.5
            uv = np.stack([0.5 + rho[:, None] * np.cos(a), 0.5 + rho[:, None] * np.sin(a)], -1).reshape(-1, 2)
            return v, f, uv

        v, f, uv = shell(th, th)
        f = [x[::-1] for x in f]
        # Pinpoint pupils: rings inside the iris slide inward (a negative weight dilates them).
        t2 = np.where(th <= PUPIL, th * 0.42, np.where(th < IRIS, PUPIL * 0.42 + (th - PUPIL) * (IRIS - PUPIL * 0.42) / (IRIS - PUPIL), th))
        v2, _, _ = shell(t2, th)
        # The lids and lashes shade the ball, most of all from above and in the corners.
        lid = lambda upper: body.v[H.lid_line(s, upper)[0]]
        up, lo = lid(True), lid(False)
        q = v + c
        fx = lambda e: np.interp(q[:, 0], *(lambda o: (e[o][:, 0], e[o][:, 1]))(np.argsort(e[:, 0])))
        gap = np.minimum((fx(up) - q[:, 1]) / (r * 0.42), (q[:, 1] - fx(lo)) / (r * 0.16))
        side = np.minimum(q[:, 0] - up[:, 0].min(), up[:, 0].max() - q[:, 0]) / (r * 0.35)
        shade = (0.50 + 0.50 * K.smoothstep(-0.10, 1.0, gap)) * (0.62 + 0.38 * K.smoothstep(-0.2, 1.0, side))
        out.append(Part(f'eye_{s}', v + c, f, 'eye', uv, bone=bone, morphs={'pupil': v2 - v}, color=np.clip(shade, 0.12, 1)))
    e = merge('eyes', [p.copy(bone=None, w=np.stack([np.full(len(p.v), float(k == 0)), np.full(len(p.v), float(k == 1))], 1)) for k, p in enumerate(out)])
    e.color = np.concatenate([p.color for p in out])
    e.bones = ['eye_l', 'eye_r']
    return e


def eye_texture(eye, path, n=512):
    """A painted eye: a soft warm white, an iris that is dark outside and lit from below, a clean rim and a big pupil."""
    if eye.get('deep'):
        return FT.eye_texture(eye, path, n)
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    dx, dy = (x + 0.5) / n - 0.5, (y + 0.5) / n - 0.5
    th = np.clip(np.hypot(dx, dy) * 2, 0, 1) ** 2 * np.pi
    ph = np.arctan2(dy, dx)
    outer, inner = K.lin(K.hexrgb(eye['iris'])), K.lin(K.hexrgb(eye['inner']))
    t = np.clip((th - PUPIL) / (IRIS - PUPIL), 0, 1)
    # Light falls in from above and pools in the lower half, like in a marble.
    pool = np.clip(0.55 - 0.55 * np.sin(ph) * (0.35 + 0.65 * t), 0, 1)
    mix = np.clip(K.smoothstep(0.0, 0.95, t) * 0.65 + (1 - pool) * 0.55, 0, 1)[..., None]
    col = inner * (1 - mix) + outer * mix
    # Broad soft fibres instead of fine ones.
    ray = 0.5 + 0.30 * np.sin(ph * 17 + 2.2 * np.sin(ph * 5 + 1.0)) + 0.20 * np.sin(ph * 31 + 1.7 * np.sin(ph * 7))
    col = col * (0.86 + 0.30 * ray * K.smoothstep(0.02, 0.35, t) * K.smoothstep(1.0, 0.70, t))[..., None]
    col = col * (1 - 0.80 * K.smoothstep(0.66, 0.98, t))[..., None]  # the dark rim
    white = K.lin(K.hexrgb('#e9e2dc')) * (1 - 0.34 * K.smoothstep(0.85, 1.6, th))[..., None]
    pink = K.smoothstep(0.95, 1.55, th)[..., None]
    white = white * (1 - pink * np.array([0.02, 0.14, 0.16], np.float32))
    out = K.smoothstep(IRIS * 0.965, IRIS * 1.045, th)[..., None]
    col = col * (1 - out) + white * out
    pup = K.smoothstep(PUPIL + 0.030, PUPIL - 0.010, th)[..., None]
    col = col * (1 - pup) + np.array([0.004, 0.003, 0.004], np.float32) * pup
    a = (np.clip(K.srgb(col), 0, 1)[::-1] * 255 + 0.5).astype(np.uint8)
    Image.fromarray(a).save(path)
    return path


# ---------------------------------------------------------------------------
# Hair on the face.
# ---------------------------------------------------------------------------

def blade(root, tip, up, width, thick, seg=4, bow=0.25):
    """A tapered three-sided hair from root to tip, bowed along `up`."""
    root, tip, up = map(np.asarray, (root, tip, up))
    d = tip - root
    L = np.linalg.norm(d)
    side = np.cross(d, up)
    side = side / max(np.linalg.norm(side), 1e-9)
    t = np.linspace(0, 1, seg + 1)
    c = root + d * t[:, None] + up * (np.sin(np.pi * np.clip(t, 0, 1)) * bow * L * 0.5)[:, None]
    w = width * np.array([0.8, *([1.0] * (seg - 1)), 0.0]) * (1 - t**2.2 * 0.75)
    h = w * thick
    pts = np.stack([c - side * w[:, None], c + up * h[:, None], c + side * w[:, None]], 1)
    v, f, uv = grid(pts, close_u=True)
    return v, f, uv


def _collect(name, items, mat):
    v, f, uv, off = [], [], [], 0
    for a, b, c in items:
        v.append(a)
        uv.append(c)
        f += [tuple(i + off for i in x) for x in b]
        off += len(a)
    return Part(name, np.concatenate(v), f, mat, np.concatenate(uv))


def brows(body, rng):
    if body.design:
        return FT.brows(body, rng)
    """Each brow is one solid sculpted shape, slightly raised; a scar may cut it in two."""
    b = body.spec['brow']
    path = spline(b['path'], 40)
    items, ids, ws = [], [], []
    sc = float(np.mean(body.k)) * P.UNIT
    lift = 0.010 + 0.026 * b.get('thick', 0.35)

    def along(t):
        k = t * 39
        j = min(int(k), 38)
        tan = path[j + 1] - path[j]
        tan = tan / np.linalg.norm(tan)
        return np.array([np.interp(k, range(40), path[:, 0]), np.interp(k, range(40), path[:, 1])]), tan, np.array([-tan[1], tan[0]])

    def half(t):
        f = b.get('front', 0.42)  # how full it starts beside the nose
        return b['width'] * (f + (1 - f) * K.smoothstep(0, 0.30, t)) * (1 - 0.94 * K.smoothstep(0.40, 1.0, t))

    across = ((-1.0, -0.34), (-0.80, 0.38), (-0.42, 0.88), (0.0, 1.0), (0.42, 0.88), (0.80, 0.38), (1.0, -0.34))
    for s in (1, -1):
        spans = [(0.0, 1.0)]
        if b.get('gap') and s < 0:
            spans = [(0.0, b['gap'][0]), (b['gap'][1], 1.0)]
        for t0, t1 in spans:
            rows = max(8, int(26 * (t1 - t0)))
            pts, out = [], []
            for i in range(rows + 1):
                t = t0 + (t1 - t0) * i / rows
                c, tan, nor = along(t)
                end = i in (0, rows)
                for o, h in across:
                    q = c + nor * o * half(t) + tan * (0.020 * o if i == 0 else 0)  # the front edge is cut on a slant
                    a = body.anchor(s * q[0], q[1])
                    pts.append(a[2] + a[3] * (-0.25 if end else h) * lift * sc)
                    out.append(a[3])
                    ids.append(a[0])
                    ws.append(a[1])
            g = np.array(pts).reshape(rows + 1, len(across), 3)
            for _ in range(3):  # the skin's own facets must not show along the edge
                g[1:-1] = 0.25 * g[:-2] + 0.5 * g[1:-1] + 0.25 * g[2:]
            v, f, uv = grid(g)
            uv[:, 0] = 0.05 + uv[:, 0] * 0.40  # the upper half of a lock, as the hair shader sees it
            a, b_, c_ = (v[f[len(f) // 2][k]] for k in range(3))
            if np.cross(b_ - a, c_ - a) @ out[len(out) // 2] < 0:
                f = [x[::-1] for x in f]
            items.append((v, f, uv))
    p = _collect('brows', items, 'brow')
    n = len(p.v)
    p.color = np.stack([np.ones(n), np.full(n, 0.37), np.full(n, 11 / 64)], 1)
    p.morphs = body.follow(np.array(ids), np.array(ws))
    p.bone = 'head'
    return p


def _turn(v, axis, angle):
    k = np.asarray(axis, float) / np.linalg.norm(axis)
    return v * np.cos(angle) + np.cross(k, v) * np.sin(angle) + k * (v @ k)[:, None] * (1 - np.cos(angle))


def lashes(body, rng):
    if body.design:
        return FT.lashes(body, rng)
    """A solid line along each lid that swells toward the outer corner, and a few thick lashes that curl out of it."""
    amt = body.spec.get('lashes', 0.5)
    items, deltas = [], {k: [] for k in ('blinkL', 'blinkR', 'wide', 'squint')}

    def put(v, f, move):
        items.append((v, f, np.zeros((len(v), 2))))
        for k in deltas:
            deltas[k].append(move[k])

    for s in ('l', 'r'):
        c, r = body.eye_ball(s)
        side = np.array([np.sign(c[0]), 0, 0])
        for upper in (True, False):
            root, _ = H.lid_line(s, upper)
            a = body.v[root]
            step = np.linalg.norm(np.diff(a, axis=0), axis=1)
            L0 = np.concatenate([[0], np.cumsum(step)]) / step.sum()
            at = lambda q, x: np.stack([np.interp(x, L0, q[:, k]) for k in range(3)], -1)
            shut = 'blinkL' if s == 'l' else 'blinkR'

            def drag(t, v, p0):
                """What rides on the lid moves with it, and an upper lash turns down as the lid does."""
                move = {k: at(body.morphs[k][root], t) for k in deltas}
                if upper:
                    move[shut] = move[shut] + _turn(v - p0, [1, 0, 0], -1.0) - (v - p0)
                return move

            n = 34
            t = np.linspace(0.02 if upper else 0.34, 1.0, n)
            p0 = at(a, t)
            out = (p0 - c) * [1, 0.55, 1]
            out /= np.linalg.norm(out, axis=1, keepdims=True)
            up = np.array([0, 1.0 if upper else -0.7, 0])
            if upper:
                w = r * (0.045 + (0.030 + 0.085 * amt) * K.smoothstep(0.0, 0.9, t))
            else:
                w = r * (0.018 + 0.026 * amt) * np.sin(np.pi * np.clip((t - 0.32) / 0.72, 0, 1)) ** 0.6
            d = out * 0.70 + up * 0.45 + side * (t[:, None] - 0.35) * 0.5 * amt
            # A rounded bead of three rows, so it catches the light like something solid.
            rows = [p0 - out * r * 0.015, p0 + d * w[:, None] * 0.55 + up * w[:, None] * 0.35, p0 + d * w[:, None]]
            v = np.concatenate(rows)
            f = [(i + k * n, i + 1 + k * n, i + 1 + (k + 1) * n, i + (k + 1) * n) for k in range(2) for i in range(n - 1)]
            tt, pp = np.tile(t, 3), np.tile(p0, (3, 1))
            put(v, f, drag(tt, v, pp))
            m = int(round((9 if upper else 0) * np.clip(amt * 1.35 - 0.15, 0, 1)))
            for k in range(m):
                x = 0.22 + 0.77 * (k + 0.5) / m
                q0 = at(a, np.array([x]))[0]
                o = (q0 - c) * [1, 0.5, 1]
                o /= np.linalg.norm(o)
                L = r * (0.20 + 0.42 * amt) * (0.45 + 0.65 * K.smoothstep(0.1, 0.95, x))
                fan = side * (x - 0.42) * 1.7
                d0 = o * 0.85 + up * 0.10 + fan
                d0 /= np.linalg.norm(d0)
                q = np.linspace(0, 1, 6)[:, None]
                pts = q0 + d0 * L * q + up * L * 0.62 * q**1.8
                wide = r * (0.050 + 0.030 * amt)
                v, f, _ = tube(pts, wide * np.array([1.0, 0.92, 0.74, 0.50, 0.26, 0.03]), 5, squash=0.62, side=np.cross(d0, up))
                put(v, f, drag(np.full(len(v), x), v, np.repeat(q0[None], len(v), 0)))
    p = _collect('lashes', items, 'lash')
    p.morphs = {k: np.concatenate(x) for k, x in deltas.items()}
    p.bone = 'head'
    return p


# ---------------------------------------------------------------------------
# Teeth and tongue.
# ---------------------------------------------------------------------------

def teeth(body, gold=()):
    if body.design:
        return FT.teeth(body, gold)
    out = []
    for which, upper in (('upper', True), ('lower', False)):
        q = body.v[body.vg[f'helper-{which}-teeth']]
        lo, hi = q.min(0), q.max(0)
        cx, half = (lo[0] + hi[0]) / 2, (hi[0] - lo[0]) / 2 * 0.94
        front, depth, h = lo[2], hi[2] - lo[2], hi[1] - lo[1]
        # Lower than MakeHuman has them: a smile shows the upper row, and the lower lip keeps the lower row to itself.
        drop = h * (0.20 if upper else 0.52)
        lo[1] -= drop
        hi[1] -= drop
        widths = [1.0, 0.80, 0.88, 0.80, 0.82, 0.95] if upper else [0.66, 0.70, 0.80, 0.80, 0.82, 0.95]
        total = sum(widths)
        pos = 0
        items, gum = [], []
        for k, wd in enumerate(widths):
            mid = (pos + wd / 2) / total
            pos += wd
            for s in (1, -1):
                a = mid * 1.45
                x = cx + s * np.sin(a) * half
                z = front + 0.10 * depth + (1 - np.cos(a)) * depth * 0.95
                ang = -s * a * 0.95
                w = wd / total * half * 1.55
                hh = h * (0.60 if upper else 0.52) * (1.06 if k == 0 else 0.98 if k != 2 else 1.08)
                y0 = lo[1] + h * 0.04 if upper else hi[1] - h * 0.04
                nx, ny = 7, 7
                U, V = np.meshgrid(np.linspace(-1, 1, nx), np.linspace(-1, 1, ny))
                sq = lambda t, p: np.sign(t) * np.abs(t) ** p
                X = sq(np.sin(U * np.pi / 2), 0.55) * w * 0.5 * (1 - 0.13 * (V * (-1 if upper else 1) * -1 + 1) / 2)
                Y = V * hh * 0.5 * (1 - 0.10 * U**4)
                Zf = -np.sqrt(np.clip(1 - np.abs(U) ** 4, 0, 1)) * np.sqrt(np.clip(1.02 - np.abs(V) ** 6, 0, 1)) * w * 0.34
                P_ = np.stack([X, Y + y0 + (hh / 2 if upper else -hh / 2), Zf], -1)
                ca, sa = np.cos(ang), np.sin(ang)
                R = np.stack([P_[..., 0] * ca + P_[..., 2] * sa + x, P_[..., 1], -P_[..., 0] * sa + P_[..., 2] * ca + z], -1)
                v, f, uv = grid(R)
                key = (which, k * s if k else s * 0.5)
                items.append((Part('t', v, f, 'gold' if (upper and (k, s) in gold) else 'teeth', uv, bone='head')))
        # A pale band behind the row: the gaps between the teeth read as soft lines, not as black slits.
        a = np.linspace(-1.40, 1.40, 30)
        arc = np.stack([cx + np.sin(a) * half, np.zeros(30), front + 0.10 * depth + (1 - np.cos(a)) * depth * 0.95 - h * 0.05], 1)
        tall = h * (0.60 if upper else 0.52)
        edge = lo[1] + h * 0.04 if upper else hi[1] - h * 0.04
        rows = np.linspace(0.16, 0.98, 4) * tall * (1 if upper else -1)
        v, f, uv = grid(np.stack([arc + [0, edge + y, 0] for y in rows], 1))
        items.append(Part('t', v, f if upper else [q[::-1] for q in f], 'teeth', uv, bone='head'))
        if upper:  # the lower gum never shows, and a slim jaw has no room for it
            a = np.linspace(-1.45, 1.45, 28)
            arc = np.stack([cx + np.sin(a) * half * 1.02, np.full(28, hi[1] - h * 0.16), front + 0.17 * depth + (1 - np.cos(a)) * depth * 0.95], 1)
            v, f, uv = tube(arc, h * 0.27, 8)
            items.append(Part('g', v, f, 'gum', uv, bone='head'))
        if not upper:
            d = body.morphs['open'][body.vg['helper-lower-teeth']].mean(0)
            for it in items:
                # The jaw swings: the front drops more than the back.
                k = np.clip((hi[2] + depth * 0.6 - it.v[:, 2]) / (depth * 1.6), 0, 1.15)
                it.morphs = {'open': d * k[:, None]}
        out += items
    ids = body.vg['helper-tongue']
    remap = {k: i for i, k in enumerate(ids)}
    fs = [[remap[k] for k in body.faces[i]] for i in range(len(body.faces)) if body.g[i] == 'helper-tongue']
    # The tongue lies in the jaw and goes down with it, its root less than its tip.
    t = body.v[ids]
    k = np.clip((t[:, 2].max() - t[:, 2]) / np.ptp(t[:, 2]), 0, 1)
    jaw = body.morphs['open'][body.vg['helper-lower-teeth']].mean(0)
    out.append(Part('tongue', t, fs, 'tongue', np.zeros((len(ids), 2)), bone='head', morphs={'open': jaw * (0.30 + 0.62 * k)[:, None]}))
    # The mouth is shut while the shade is baked, which would leave the teeth black in every smile. Their shade
    # is set by depth instead: bright in front, dim toward the back.
    front, back = min(p.v[:, 2].min() for p in out), max(p.v[:, 2].max() for p in out)
    for p in out:
        p.shade = 0.96 - 0.72 * np.clip((p.v[:, 2] - front) / (back - front), 0, 1) ** 0.8
        if p.morphs and p.mat == 'teeth':  # the lower row sits behind the lip
            p.shade = p.shade * 0.80
    return out
