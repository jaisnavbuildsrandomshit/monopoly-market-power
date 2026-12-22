"""The head: body surface with face shapes, eyes, lashes, brows, teeth. All output is in game space."""
import os

import numpy as np
from mathutils.bvhtree import BVHTree
from PIL import Image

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
        # Lids: MakeHuman's closure, pushed until this character's (larger) eye really shuts.
        for side, name in (('left', 'blinkL'), ('right', 'blinkR')):
            d = unit(f'eye-{side}-closure')
            m[name] = d * self._closure(side, d)
        m['wide'] = (unit('eye-left-opened-up') + unit('eye-right-opened-up')) * 2.2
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

    def _closure(self, side, d):
        """How much to scale the closing shape so the upper lid meets the lower one on this face."""
        up, lo = H.lid_line(side[0], True)[0], H.lid_line(side[0], False)[0]
        v = self.shaped
        up = up[len(up) // 3: -len(up) // 4]
        gap = v[up][:, 1] - np.interp(np.abs(v[up][:, 0]), np.abs(v[lo][:, 0]), v[lo][:, 1])
        move = np.interp(np.abs(v[up][:, 0]), np.abs(v[lo][:, 0]), d[lo][:, 1]) - d[up][:, 1]
        return float(np.clip((gap / np.maximum(move, 1e-3)).max(), 0.8, 2.4))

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


PUPIL, IRIS = 0.232, 0.625  # radians from the axis (large, soft irises suit the stylised faces)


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
        # The upper lid shades the top of the eye.
        shade = 1 - 0.62 * K.smoothstep(0.15, 0.95, v[:, 1] / r) - 0.18 * K.smoothstep(0.55, 1.0, np.abs(v[:, 0]) / r) - 0.12 * K.smoothstep(0.3, 1.0, -v[:, 1] / r)
        out.append(Part(f'eye_{s}', v + c, f, 'eye', uv, bone=bone, morphs={'pupil': v2 - v}, color=np.clip(shade, 0.25, 1)))
    e = merge('eyes', [p.copy(bone=None, w=np.stack([np.full(len(p.v), float(k == 0)), np.full(len(p.v), float(k == 1))], 1)) for k, p in enumerate(out)])
    e.color = np.concatenate([p.color for p in out])
    e.bones = ['eye_l', 'eye_r']
    return e


def eye_texture(colors, path, n=1024):
    """Iris fibres, a dark limbal ring and faint veins, painted around the axis of the eye."""
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    dx, dy = (x + 0.5) / n - 0.5, (y + 0.5) / n - 0.5
    rho = np.clip(np.hypot(dx, dy) * 2, 0, 1)
    th = rho**2 * np.pi
    ph = np.arctan2(dy, dx)
    ring = np.stack([np.cos(ph), np.sin(ph), np.zeros_like(ph)], -1)
    t = np.clip((th - PUPIL) / (IRIS - PUPIL), 0, 1)
    p1 = ring * 9 + np.array([0, 0, 1], np.float32) * t[..., None] * 0.8
    p2 = ring * 24 + np.array([0, 0, 1], np.float32) * t[..., None] * 1.6
    fibre = 0.55 * K.noise(p1, 1.0, 3) + 0.45 * K.noise(p2, 1.0, 5)
    c0, c1 = K.lin(K.hexrgb(colors[0])), K.lin(K.hexrgb(colors[1]))
    warm = K.smoothstep(0.52, 0.05, t + 0.16 * fibre)
    iris = c0 * (1 - warm[..., None] * 0.75) + c1 * warm[..., None] * 0.75
    iris = iris * (1.05 + 0.75 * fibre[..., None]) * (0.62 + 0.75 * K.smoothstep(1.0, 0.3, t))[..., None]
    iris = iris * (1 - 0.88 * K.smoothstep(0.76, 1.0, t))[..., None]
    white = np.ones((n, n, 3), np.float32) * K.lin(np.array([0.93, 0.905, 0.88], np.float32))
    back = K.smoothstep(0.75, 1.7, th)
    white = white * (1 - back[..., None] * np.array([0.05, 0.30, 0.32], np.float32))
    veins = np.clip(1 - np.abs(K.fbm(np.stack([dx, dy, dx * 0], -1), 22, 3, 9)) * 13, 0, 1) * K.smoothstep(0.75, 1.5, th)
    white = white * (1 - veins[..., None] * np.array([0.05, 0.42, 0.42], np.float32) * 0.6)
    edge = K.smoothstep(IRIS - 0.025, IRIS + 0.045, th)[..., None]
    col = iris * (1 - edge) + white * edge
    pup = K.smoothstep(PUPIL - 0.02, PUPIL + 0.02, th + 0.012 * fibre)[..., None]
    col = col * pup + 0.0015 * (1 - pup)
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
    """Each brow is one smooth, slightly raised shape, with a few hairs feathering its front and its edges."""
    b = body.spec['brow']
    path = spline(b['path'], 40)
    items, ids, ws = [], [], []
    sc = float(np.mean(body.k)) * P.UNIT
    lift = 0.014 + 0.022 * b['thick']

    def along(t):
        k = t * 39
        j = min(int(k), 38)
        tan = path[j + 1] - path[j]
        tan = tan / np.linalg.norm(tan)
        c = np.array([np.interp(k, range(40), path[:, 0]), np.interp(k, range(40), path[:, 1])])
        return c, tan, np.array([-tan[1], tan[0]])

    def half(t):
        f = b.get('front', 0.42)  # how full it starts beside the nose
        return b['width'] * (f + (1 - f) * K.smoothstep(0, 0.17 + 0.25 * (0.42 - f), t)) * (1 - 0.90 * K.smoothstep(0.42, 1.0, t))

    rows, across = 24, ((-1.0, -0.30), (-0.62, 0.60), (0.0, 1.0), (0.62, 0.60), (1.0, -0.30))
    for s in (1, -1):
        pts, out = [], []
        for i in range(rows + 1):
            t = i / rows
            c, tan, nor = along(t)
            h_ = min(1.0, half(t) / (b['width'] * 0.55)) * (0.0 if i in (0, rows) else 1.0)
            for o, h in across:
                q = c + nor * o * half(t)
                a = body.anchor(s * q[0], q[1])
                pts.append(a[2] + a[3] * (h * h_ - (0.2 if h_ == 0 else 0)) * lift * sc)
                out.append(a[3])
                ids.append(a[0])
                ws.append(a[1])
        g = np.array(pts).reshape(rows + 1, len(across), 3)
        for _ in range(3):  # the skin's own facets must not show along the edge
            g[1:-1] = 0.25 * g[:-2] + 0.5 * g[1:-1] + 0.25 * g[2:]
        v, f, uv = grid(g, uv_scale=(1.0, 2.4))
        a, b_, c_ = (v[f[len(f) // 2][k]] for k in range(3))
        if np.cross(b_ - a, c_ - a) @ out[len(out) // 2] < 0:
            f = [x[::-1] for x in f]
        items.append((v, f, uv))
        for _ in range(int(b['n'] * b.get('feather', 0.24))):
            t = rng.random() ** 1.25
            c, tan, nor = along(t)
            o = 1 - 1.85 * rng.random() ** b.get('spread', 1.6)  # mostly along the top edge
            r0 = c + nor * o * half(t) * 0.92
            up = np.clip(0.80 - t * 2.2, 0.05, 0.80) * (0.6 + 0.4 * rng.random())
            dirv = tan + nor * (up - max(0.0, o) * 0.30 * (t > 0.3))
            dirv = dirv / np.linalg.norm(dirv)
            r1 = r0 + dirv * b['width'] * rng.uniform(0.85, 1.35) * (1 - 0.45 * t)
            a0, a1 = body.anchor(s * r0[0], r0[1]), body.anchor(s * r1[0], r1[1])
            wd = 0.0125 * sc * min(b['thick'], 0.26) * rng.uniform(0.7, 1.15)
            v, f, uv = blade(a0[2] + a0[3] * 0.1 * lift * sc, a1[2] + a1[3] * 0.35 * lift * sc, a0[3], wd, 0.9, 3, 0.35)
            items.append((v, f, uv))
            for _q in range(12):
                ids.append(a0[0])
                ws.append(a0[1])
    p = _collect('brows', items, 'brow')
    p.morphs = body.follow(np.array(ids), np.array(ws))
    p.bone = 'head'
    return p


def lashes(body, rng):
    """Curved lashes fanned along the lid edges; they close with the lids."""
    amt = body.spec.get('lashes', 0.5)
    items, deltas = [], {k: [] for k in ('blinkL', 'blinkR', 'wide', 'squint')}
    for s in ('l', 'r'):
        c, r = body.eye_ball(s)
        for upper in (True, False):
            root, _ = H.lid_line(s, upper)
            a = body.v[root]
            L0 = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(a, axis=0), axis=1))])
            # Light lashes read as a soft line along the lid, so they are short and close together.
            light = amt < 0.3
            n = (90 if upper else 24) if light else int((54 if upper else 15) * (0.45 + 0.55 * amt))
            for i in range(n):
                t = (i + 0.5 + rng.uniform(-0.2, 0.2)) / n
                if not upper and t < 0.25:
                    continue
                x = np.interp(t * L0[-1], L0, np.arange(len(root)))
                at = lambda q: np.array([np.interp(x, np.arange(len(root)), q[:, k]) for k in range(3)])
                p0 = at(a)
                out = p0 - c
                out[1] *= 0.5
                out = out / np.linalg.norm(out)
                # Longest past the middle: the lifted, winged fan.
                size = 0.36 + 0.74 * K.smoothstep(0.05, 0.86, t) if upper else 0.5 + 0.5 * t
                size *= 1.0 if t < 0.94 else 0.85
                L = r * (0.47 if upper else 0.15) * size * (0.8 + 0.2 * (i % 3 == 0)) * (0.45 + 0.75 * amt) * rng.uniform(0.9, 1.08) * (0.5 if light else 1)
                fan = np.array([np.sign(c[0]) * (t - 0.22) * 1.7, 0, 0])
                up = np.array([0, 1.0 if upper else -0.8, 0])
                tipv = p0 + (out * 0.75 + fan * 0.6 + up * (0.50 if upper else 0.35)) * L
                w = r * 0.021 * (0.5 + 0.8 * amt) * (1.0 if upper else 0.55)
                v, f, uv2 = blade(p0 - out * r * 0.015, tipv, -up * 0.55 + out * 0.8, w, 0.8, 3, 0.6)
                items.append((v, f, uv2))
                for k in deltas:
                    deltas[k].append(np.repeat(at(body.morphs[k][root])[None], len(v), 0))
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
    out.append(Part('tongue', body.v[ids], fs, 'gum', np.zeros((len(ids), 2)), bone='head', morphs={k: body.morphs[k][ids] for k in ('open',)}))
    # The mouth is shut while the shade is baked, which would leave the teeth black in every smile. Their shade
    # is set by depth instead: bright in front, dim toward the back.
    front, back = min(p.v[:, 2].min() for p in out), max(p.v[:, 2].max() for p in out)
    for p in out:
        p.shade = 0.96 - 0.72 * np.clip((p.v[:, 2] - front) / (back - front), 0, 1) ** 0.8
    return out
