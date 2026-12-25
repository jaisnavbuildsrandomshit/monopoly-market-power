"""Pieces of a character: geometry in game space with a material name, skin weights and face shapes."""
import numpy as np


class Part:
    def __init__(self, name, v, f, mat, uv=None, fuv=None, bone=None, w=None, morphs=None, smooth=True, color=None, sharp=None):
        self.name, self.v, self.f, self.mat = name, np.asarray(v, float), [tuple(int(i) for i in x) for x in f], mat
        self.uv, self.fuv = (None if uv is None else np.asarray(uv, float)), fuv
        self.bone, self.w = bone, w
        self.morphs = morphs or {}
        self.smooth, self.color, self.sharp = smooth, color, sharp

    def garment_tree(self):
        """Its surface, for laying other cloth on it."""
        from mathutils.bvhtree import BVHTree
        return BVHTree.FromPolygons([tuple(x) for x in self.v], self.f)

    def copy(self, **kw):
        p = Part(self.name, self.v.copy(), self.f, self.mat, self.uv, self.fuv, self.bone, self.w, dict(self.morphs), self.smooth, self.color, self.sharp)
        for k, x in kw.items():
            setattr(p, k, x)
        return p


def merge(name, parts, mat=None):
    """Joins parts that share a material (and either all have dense weights or all are rigid to one bone)."""
    v, f, uv, fuv, w, off, uoff = [], [], [], [], [], 0, 0
    keys = sorted({k for p in parts for k in p.morphs})
    morphs = {k: [] for k in keys}
    for p in parts:
        n = len(p.v)
        v.append(p.v)
        f += [tuple(i + off for i in x) for x in p.f]
        u = p.uv if p.uv is not None else np.zeros((n, 2))
        fu = p.fuv if p.fuv is not None else p.f
        uv.append(u)
        fuv += [tuple(int(i) + uoff for i in x) for x in fu]
        uoff += len(u)
        if p.w is not None:
            w.append(p.w)
        for k in keys:
            morphs[k].append(p.morphs.get(k, np.zeros((n, 3))))
        off += n
    return Part(name, np.concatenate(v), f, mat or parts[0].mat, np.concatenate(uv), fuv, parts[0].bone if not w else None, np.concatenate(w) if w else None, {k: np.concatenate(x) for k, x in morphs.items()}, parts[0].smooth)


# ---------------------------------------------------------------------------
# Shapes.
# ---------------------------------------------------------------------------

def grid(P, close_u=False, uv_scale=(1, 1), flip=False):
    """A surface from an (m, n, 3) array of points: m along v, n along u."""
    m, n = P.shape[:2]
    v = P.reshape(-1, 3)
    f = []
    for i in range(m - 1):
        for j in range(n if close_u else n - 1):
            a, b = i * n + j, i * n + (j + 1) % n
            c, d = (i + 1) * n + (j + 1) % n, (i + 1) * n + j
            f.append((a, d, c, b) if flip else (a, b, c, d))
    U, V = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, m))
    uv = np.stack([U.ravel() * uv_scale[0], V.ravel() * uv_scale[1]], 1)
    return v, f, uv


def frames(path):
    """Tangent, side and up vectors along a polyline, without sudden twists."""
    P = np.asarray(path, float)
    t = np.gradient(P, axis=0)
    t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9)
    ref = np.array([0, 1.0, 0]) if abs(t[0][1]) < 0.9 else np.array([1.0, 0, 0])
    s = np.cross(t[0], ref)
    s /= np.linalg.norm(s)
    S = [s]
    for i in range(1, len(P)):
        s = S[-1] - t[i] * S[-1].dot(t[i])
        S.append(s / max(np.linalg.norm(s), 1e-9))
    S = np.array(S)
    return t, S, np.cross(S, t)


def tube(path, radius, sides=10, cap=True, squash=1.0, side=None):
    """A round (or flattened) tube along a path; radius may vary along it."""
    P = np.asarray(path, float)
    r = np.broadcast_to(np.asarray(radius, float), (len(P),))
    t, S, U = frames(P)
    if side is not None:
        S = np.asarray(side, float) - t * (t @ np.asarray(side, float))[:, None] if np.ndim(side) == 1 else np.asarray(side, float)
        S = S / np.maximum(np.linalg.norm(S, axis=1, keepdims=True), 1e-9)
        U = np.cross(S, t)
    a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    ring = np.cos(a)[None, :, None] * S[:, None] + np.sin(a)[None, :, None] * U[:, None] * squash
    pts = P[:, None] + ring * r[:, None, None]
    v, f, uv = grid(pts, close_u=True)
    if cap:
        n = len(v)
        v = np.concatenate([v, P[:1], P[-1:]])
        uv = np.concatenate([uv, [[0.5, 0]], [[0.5, 1]]])
        last = (len(P) - 1) * sides
        f += [(n, (j + 1) % sides, j) for j in range(sides)] + [(n + 1, last + j, last + (j + 1) % sides) for j in range(sides)]
    return v, f, uv


def lathe(profile, sides=32, axis_x=1.0, axis_z=1.0):
    """Turns a profile of (radius, height) points about the y axis."""
    p = np.asarray(profile, float)
    a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    P = np.stack([p[:, 0:1] * np.cos(a) * axis_x, np.repeat(p[:, 1:2], sides, 1), p[:, 0:1] * np.sin(a) * axis_z], -1)
    return grid(P, close_u=True)


def ellipsoid(c, r, seg=16, rings=10):
    t = np.linspace(0, np.pi, rings + 1)
    v, f, uv = lathe(np.stack([np.maximum(np.sin(t), 1e-4), -np.cos(t)], 1), seg)
    return v * np.asarray(r, float) + np.asarray(c, float), f, uv


def spline(pts, n):
    """Catmull–Rom through points, resampled evenly."""
    P = np.asarray(pts, float)
    P = np.concatenate([[2 * P[0] - P[1]], P, [2 * P[-1] - P[-2]]])
    out = []
    for i in range(1, len(P) - 2):
        t = np.linspace(0, 1, 24, endpoint=False)[:, None]
        a, b, c, d = P[i - 1:i + 3]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3))
    out = np.concatenate(out + [P[-2:-1]])
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(out, axis=0), axis=1))])
    s = np.linspace(0, L[-1], n)
    return np.stack([np.interp(s, L, out[:, k]) for k in range(out.shape[1])], 1)
