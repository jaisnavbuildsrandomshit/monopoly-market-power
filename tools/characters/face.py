"""The head: body surface with face shapes, eyes, lashes, brows, teeth. All output is in game space."""
import os

import numpy as np
from mathutils.bvhtree import BVHTree
from PIL import Image
from scipy import ndimage

import human as H
import pose as P
import sculpt as S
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
        if 'style' in spec:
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
        self.body_faces = [i for i, x in enumerate(g) if x == 'body']
        head_faces = [i for i in self.body_faces if base[list(faces[i])][:, 1].min() > 5.6 and np.abs(base[list(faces[i])][:, 0]).max() < 1.2]
        self._hf = [faces[i] for i in head_faces]
        self.front = BVHTree.FromPolygons([tuple(x) for x in base], self._hf)
        self.surface = BVHTree.FromPolygons([tuple(x) for x in self.v], [faces[i] for i in self.body_faces])
        self.morphs = self._morphs()
        self._rest(spec.get('rest', {}))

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
        ids = self.vg[f'helper-{s}-eye']
        q = self.v[ids]
        r = np.ptp(q[:, 0]) / 2
        c = np.array([(q[:, 0].min() + q[:, 0].max()) / 2, (q[:, 1].min() + q[:, 1].max()) / 2, 0])
        c[2] = q[:, 2].max() - r if False else (q[:, 2].min() + r)
        return c, r


PUPIL, IRIS = 0.165, 0.420  # radians from the axis: a 12 mm iris, and a pupil open for a dim room


def eyes(body):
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


EYES = os.environ.get('MH_EYES', os.path.join(K.CACHE, 'eyes'))  # MakeHuman's CC0 eye pictures


def eye_texture(eye, path, n=512):
    """An eye from a photograph: its fibres and veins, dyed to this person's colours (`iris` outside, `inner` round the pupil)."""
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    dx, dy = (x + 0.5) / n - 0.5, (y + 0.5) / n - 0.5
    th = np.clip(np.hypot(dx, dy) * 2, 0, 1) ** 2 * np.pi
    ph = np.arctan2(dy, dx)
    im = np.asarray(Image.open(os.path.join(EYES, 'brownlight_eye.png')).convert('RGB'), np.float32) / 255
    c, ri, rb = (720.0, 305.0), 114.0, 268.0  # in the picture: the middle, the iris, the ball
    rho = np.where(th < IRIS, th / IRIS * ri, ri + (np.minimum(th, 1.75) - IRIS) / (1.75 - IRIS) * (rb - ri))
    at = [c[1] - np.sin(ph) * rho, c[0] + np.cos(ph) * rho]
    pic = K.lin(np.stack([ndimage.map_coordinates(im[..., k], at, order=1, mode='nearest') for k in range(3)], -1))
    lum = pic @ np.array([0.3, 0.55, 0.15], np.float32)
    outer, inner = K.lin(K.hexrgb(eye['iris'])), K.lin(K.hexrgb(eye['inner']))
    t = np.clip((th - PUPIL) / (IRIS - PUPIL), 0, 1)
    ragged = t + 0.10 * np.sin(ph * 9 + 3 * np.sin(ph * 4)) + 0.05 * np.sin(ph * 23)
    mix = K.smoothstep(0.15, 0.62, ragged)[..., None]
    ring = (th > PUPIL * 1.1) & (th < IRIS * 0.86)
    fibre = np.clip(lum / np.median(lum[ring]), 0.25, 2.6)[..., None] ** 0.85
    col = (inner * (1 - mix) + outer * mix) * fibre * 0.95
    limbus = K.smoothstep(IRIS * 0.80, IRIS * 1.0, th)[..., None]
    col = col * (1 - 0.72 * limbus)
    white = pic / np.median(pic[(th > 0.8) & (th < 1.3)], 0) * K.lin(K.hexrgb('#d9cfc6'))
    white = white * (1 - 0.30 * K.smoothstep(0.75, 1.5, th))[..., None] * np.array([1.0, 0.97, 0.95], np.float32)
    out = K.smoothstep(IRIS * 0.955, IRIS * 1.055, th)[..., None]
    col = col * (1 - out) + white * out
    pup = K.smoothstep(PUPIL + 0.018, PUPIL - 0.012, th)[..., None]
    col = col * (1 - pup) + np.array([0.004, 0.003, 0.003], np.float32) * pup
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


def ribbon(P, side, width):
    """One hair: a flat strip along the points P, pointed at its end."""
    m = len(P)
    w = width * np.linspace(1, 0, m) ** 0.6
    v = np.concatenate([P - side * w[:, None], (P + side * w[:, None])[:-1]])
    f = [(i, i + 1, m + i + 1, m + i) for i in range(m - 2)] + [(m - 2, m - 1, 2 * m - 2)]
    return v, f, np.zeros((len(v), 2))


def brows(body, rng):
    """Brows from short strips of hair laid like shingles: upright beside the nose, combed outward along the arch."""
    from hair import lock
    b = body.spec['brow']
    path = spline(b['path'], 60)
    items, ids, ws = [], [], []
    sc = float(np.mean(body.k)) * P.UNIT
    n = max(18, b.get('n', 240) // 8)
    for s in (1, -1):
        for k in range(n):
            t = (k + rng.uniform(0.2, 0.8)) / n
            if b.get('gap') and s < 0 and b['gap'][0] - 0.05 < t < b['gap'][1]:
                continue
            i = min(int(t * 59), 58)
            tan = path[i + 1] - path[i]
            tan /= np.linalg.norm(tan)
            nor = np.array([-tan[1], tan[0]])
            half = b['width'] * (0.55 + 0.45 * K.smoothstep(0, 0.25, t)) * (1 - 0.82 * K.smoothstep(0.45, 1.0, t))
            o = ((k * 0.618) % 1.0) * 2 - 1
            root = path[i] + nor * o * half * 0.62 - tan * 0.012
            up = 0.95 * K.smoothstep(0.20, 0.0, t) + (0.24 - 0.40 * K.smoothstep(-0.5, 0.9, o)) * K.smoothstep(0.02, 0.25, t) + rng.normal(0, 0.05)
            d = tan * np.cos(up) + nor * np.sin(up)
            L = (0.095 + 0.030 * rng.random()) * (1 - 0.25 * t)
            pts, nn = [], []
            for q in np.linspace(0, 1, 5):
                x = root + d * L * q - nor * 0.10 * up * L * q * q
                a = body.anchor(s * x[0], x[1])
                pts.append(a[2] + a[3] * sc * (0.0016 + 0.0070 * np.sin(np.pi * min(1, q * 0.8 + 0.06))))
                nn.append(a[3])
                if q == 0:
                    a0 = a
            v, f, uv, col = lock(np.array(pts), sc * max(0.010, half * 0.62), 0.12, 5, 1.6, np.array(nn), root=0.85, seg=5, rng=rng, shade=(0.9, 1.0), loose=0, belly=1.0, cols=3)
            col[:, 2] = 9 / 64
            items.append((v, f, uv, col))
            ids += [a0[0]] * len(v)
            ws += [a0[1]] * len(v)
    p = _collect('brows', [x[:3] for x in items], 'brow')
    p.color = np.concatenate([x[3] for x in items])
    p.morphs = body.follow(np.array(ids), np.array(ws))
    p.bone = 'head'
    return p


def _turn(v, axis, angle):
    k = np.asarray(axis, float) / np.linalg.norm(axis)
    return v * np.cos(angle) + np.cross(k, v) * np.sin(angle) + k * (v @ k)[:, None] * (1 - np.cos(angle))


def lashes(body, rng):
    """Lashes hair by hair along both lids, fanned out and curled up; they close with the lid."""
    amt = body.spec.get('lashes', 0.5)
    items, deltas = [], {k: [] for k in ('blinkL', 'blinkR', 'wide', 'squint')}
    for s in ('l', 'r'):
        c, r = body.eye_ball(s)
        for upper in (True, False):
            root, _ = H.lid_line(s, upper)
            a = body.v[root]
            step = np.linalg.norm(np.diff(a, axis=0), axis=1)
            L0 = np.concatenate([[0], np.cumsum(step)]) / step.sum()
            at = lambda q, x: np.array([np.interp(x, L0, q[:, k]) for k in range(3)])
            n = int((58 if upper else 26) * (0.55 + 0.55 * amt))
            side = np.array([np.sign(c[0]), 0, 0])
            for k in range(n):
                t = 0.05 + 0.94 * (k + rng.uniform(-0.3, 0.3) + 0.5) / n
                p0 = at(a, t)
                out = (p0 - c) * [1, 0.5, 1]
                out /= np.linalg.norm(out)
                fan = side * (t - 0.42) * (1.5 if upper else 1.2)
                L = r * (0.20 + 0.30 * amt) * (0.62 + 0.55 * np.sin(np.pi * min(1, 0.18 + 0.72 * t))) if upper else r * (0.11 + 0.11 * amt)
                L *= rng.uniform(0.82, 1.08)
                up = np.array([0, 1.0 if upper else -1.0, 0])
                d0 = out * 0.95 + up * (0.02 if upper else 0.30) + fan
                d0 /= np.linalg.norm(d0)
                q = np.linspace(0, 1, 5)[:, None]
                pts = p0 - out * r * 0.01 + d0 * L * q + up * L * (0.55 if upper else 0.10) * q**2
                sd = np.cross(pts[-1] - pts[0], up)
                sd /= max(np.linalg.norm(sd), 1e-9)
                v, f, uv = ribbon(pts, sd, r * (0.0085 + 0.0075 * amt) * (1.0 if upper else 0.65))
                items.append((v, f, uv))
                for key in deltas:
                    m = np.repeat(at(body.morphs[key][root], t)[None], len(v), 0)
                    if upper and key == ('blinkL' if s == 'l' else 'blinkR'):  # they turn down with the lid
                        m = m + _turn(v - p0, [1, 0, 0], -1.0) - (v - p0)
                    deltas[key].append(m)
    p = _collect('lashes', items, 'lash')
    p.morphs = {k: np.concatenate(x) for k, x in deltas.items()}
    p.bone = 'head'
    return p


# ---------------------------------------------------------------------------
# Teeth and tongue.
# ---------------------------------------------------------------------------

def teeth(body, gold=()):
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
