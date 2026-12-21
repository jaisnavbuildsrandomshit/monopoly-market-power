"""Caricature tools on top of the base mesh: scaling body parts about their joints, and soft brushes."""
import numpy as np

import human as H


def _tree():
    r = H.rig()
    names = list(r)
    parent = {n: (r[n].get('parent') or None) for n in names}
    order = []

    def visit(n):
        order.append(n)
        for c in names:
            if parent[c] == n:
                visit(c)

    for n in names:
        if not parent[n]:
            visit(n)
    return order, parent


def proportions(v, scales, moves=None):
    """Scales parts of the body about their joints: {'head': 1.3, 'hand_l': (1.2, 1.2, 1.2)}.

    A scale is inherited by the bones below it unless they have their own; everything stays attached.
    `moves` shifts a joint (and all below it), in decimetres.
    """
    order, parent = _tree()
    names, w = H.rig_weights()
    J = H.joints(v)
    S, newhead = {}, {}
    out = np.zeros_like(v)
    for b in order:
        p = parent[b]
        inherited = S[p] if p else np.ones(3)
        own = scales.get(b)
        s = np.ones(3) * own if own is not None else inherited
        h = J[b][0]
        nh = newhead[p] + S[p] * (h - J[p][0]) if p else h.copy()
        if moves and b in moves:
            nh = nh + np.asarray(moves[b], float)
        S[b], newhead[b] = np.asarray(s, float) * np.ones(3), nh
        wi = w[:, names.index(b)]
        k = wi > 0
        out[k] += wi[k, None] * (nh + S[b] * (v[k] - h))
    return out


def falloff(v, center, radius):
    """A smooth 0..1 brush: 1 at the centre, 0 at the radius (radius may differ per axis)."""
    d = np.linalg.norm((v - np.asarray(center)) / np.asarray(radius, float), axis=1)
    t = np.clip(1 - d, 0, 1)
    return t * t * (3 - 2 * t)


def grab(v, center, radius, move, mirror=True, mask=None):
    """Drags the skin near a point, on both sides of the face when mirrored."""
    v = v.copy()
    c, m = np.asarray(center, float), np.asarray(move, float)
    sides = [(c, m)]
    if mirror and abs(c[0]) > 1e-3:
        sides.append((c * [-1, 1, 1], m * [-1, 1, 1]))
    total = np.zeros_like(v)
    for cc, mm in sides:
        k = falloff(v, cc, radius)
        if mask is not None:
            k = k * mask
        total += k[:, None] * mm
    return v + total


def inflate(v, normals, center, radius, amount, mirror=True):
    v = v.copy()
    c = np.asarray(center, float)
    for cc in ([c, c * [-1, 1, 1]] if mirror and abs(c[0]) > 1e-3 else [c]):
        v += (falloff(v, cc, radius) * amount)[:, None] * normals
    return v


def vertex_normals(v, faces):
    n = np.zeros_like(v)
    for f in faces:
        a, b, c = v[f[0]], v[f[1]], v[f[2]]
        fn = np.cross(b - a, c - a)
        for i in f:
            n[i] += fn
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


class Landmarks:
    """Named points on the face, found once on the neutral mesh and then tracked by vertex index."""
    _idx = None

    @classmethod
    def index(cls):
        if cls._idx is None:
            v = H.base_mesh()[0]
            body = H.vertex_groups()['body']
            b = v[body]

            def near(p, filt=None):
                q = b if filt is None else b[filt]
                ids = body if filt is None else body[filt]
                return int(ids[np.argmin(np.linalg.norm(q - np.asarray(p), axis=1))])

            # On the neutral mesh the face runs from the chin at about 6.45 to the crown at 8.49.
            face = (np.abs(b[:, 0]) < 0.02) & (b[:, 1] > 6.35) & (b[:, 2] > 1.3)
            ids = body[face]
            q = v[ids]
            tip = int(ids[np.argmax(q[:, 2])])
            eye = v[H.vertex_groups()['helper-l-eye']].mean(0)
            chin_zone = (q[:, 1] < 6.62) & (q[:, 1] > 6.45)
            chin = int(ids[chin_zone][np.argmax(q[chin_zone][:, 2])])
            cls._idx = dict(nose=tip, chin=chin, crown=int(body[np.argmax(b[:, 1])]), brow=near([eye[0], eye[1] + 0.28, eye[2] + 0.25]), cheek=near([eye[0] + 0.12, eye[1] - 0.45, eye[2] + 0.1]), jaw=near([0.62, v[chin][1] + 0.35, 0.55]), glabella=near([0, eye[1] + 0.2, eye[2] + 0.4]))
        return cls._idx

    @classmethod
    def of(cls, v):
        lm = {k: v[i] for k, i in cls.index().items()}
        vg = H.vertex_groups()
        lm['eyeL'] = v[vg['helper-l-eye']].mean(0)
        lm['eyeR'] = v[vg['helper-r-eye']].mean(0)
        lm['mouth'] = v[vg['joint-mouth']].mean(0)
        return lm


# ---------------------------------------------------------------------------
# The house style: slightly larger eyes and clearer shapes than life, on adult faces.
# ---------------------------------------------------------------------------

def _soft(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def stylise(v, eye=1.0, tilt=0.0, spread=0.0, nose=1.0, mouth=(1.0, 1.0), jaw=1.0, cheek=0.0, temple=0.0, drop=0.0, brow=0.0):
    """Reshapes a standing head. Masks come from the neutral mesh, so they land on the same features of every face.

    eye: scale; tilt: outer corners up (radians); spread/drop: move the eyes apart/down; nose, jaw: width;
    mouth: (width, height); cheek: fullness of the apples; temple: width at the temples; brow: lift.
    """
    n = H.base_mesh()[0]
    vg = H.vertex_groups()
    out = v.copy()
    x, y, z = n[:, 0], n[:, 1], n[:, 2]
    face = (y > 6.2) & (np.abs(x) < 1.1)

    def scale_about(c, s, w):
        nonlocal out
        out = out + ((out - c) * (np.asarray(s, float) - 1)) * w[:, None]

    if jaw != 1.0:
        w = _soft((7.0 - y) / 0.45) * _soft((y - 6.0) / 0.3) * _soft((z - 0.1) / 0.5) * face
        scale_about(np.array([0, 0, 0]), [jaw, 1, 1], w)
    if temple:
        w = _soft(1 - np.abs(y - 7.55) / 0.45) * face
        scale_about(np.array([0, 0, 0]), [1 + temple, 1, 1], w)
    if cheek:
        for s in (1, -1):
            d = np.linalg.norm((n - [s * 0.42, 6.96, 1.33]) / [0.33, 0.30, 0.45], axis=1)
            out += (_soft(1 - d) * cheek)[:, None] * np.array([s * 0.35, 0.10, 0.75])
    if nose != 1.0:
        d = np.linalg.norm((n - [0, 7.03, 1.58]) / [0.30, 0.34, 0.45], axis=1)
        w = _soft((1 - d) * 1.6) * face
        scale_about(np.array([0, 0, 0]), [nose, 1, 1], w)
    if tuple(mouth) != (1.0, 1.0):
        d = np.sqrt((x / 0.50) ** 2 + ((y - 6.74) / 0.24) ** 2)
        w = _soft((1 - d) * 1.7) * (z > 0.75) * face
        c = v[np.asarray(vg['helper-upper-teeth'])].mean(0)
        c = np.array([0, np.interp(6.74, *_line(n, v, 1)), c[2]])
        scale_about(c, [mouth[0], mouth[1], 1], w)
    if brow:
        d = np.sqrt(((np.abs(x) - 0.36) / 0.42) ** 2 + ((y - 7.52) / 0.24) ** 2)
        out[:, 1] += _soft((1 - d) * 1.4) * (z > 0.8) * brow
    if eye != 1.0 or tilt or spread or drop:
        for s, name in ((1, 'l'), (-1, 'r')):
            ball = np.asarray(vg[f'helper-{name}-eye'])
            lash = np.concatenate([vg[f'helper-{name}-eyelashes-1'], vg[f'helper-{name}-eyelashes-2']])
            c = (out[ball].min(0) + out[ball].max(0)) / 2
            cn = (n[ball].min(0) + n[ball].max(0)) / 2
            d = np.sqrt(((x - cn[0] - s * 0.03) / 0.36) ** 2 + ((y - cn[1] - 0.02) / 0.27) ** 2)
            w = _soft((1 - d) * 2.1) * _soft((z - 0.75) / 0.25) * face
            w[ball] = 1
            w[lash] = 1
            q = out - c
            a = tilt * s
            r = np.stack([q[:, 0] * np.cos(a) - q[:, 1] * np.sin(a), q[:, 0] * np.sin(a) + q[:, 1] * np.cos(a), q[:, 2]], 1)
            rad = np.ptp(out[ball][:, 0]) / 2
            move = np.array([s * spread, -drop, -(eye - 1) * rad * 0.75])
            out = out + (r * eye - q + move) * w[:, None]
    return out


def _line(n, v, k):
    """Maps a neutral height to this face's height along the front of the face."""
    m = (np.abs(n[:, 0]) < 0.08) & (n[:, 2] > 1.2) & (n[:, 1] > 6.2) & (n[:, 1] < 8.0)
    o = np.argsort(n[m][:, k])
    return n[m][:, k][o], v[m][:, k][o]
