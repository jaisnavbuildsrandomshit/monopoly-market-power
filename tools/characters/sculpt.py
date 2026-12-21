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
