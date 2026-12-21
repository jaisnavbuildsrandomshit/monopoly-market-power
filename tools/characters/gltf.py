"""Writes skinned, morphing geometry straight from numpy to a plain .glb (pack.mjs then compresses it)."""
import json
import struct

import numpy as np

FLOAT, U8, U16, U32 = 5126, 5121, 5123, 5125


def triangulate(f, v, uvf=None):
    """Triangles (and matching texture corners); quads split along their shorter diagonal."""
    t, u = [], []
    fu = uvf if uvf is not None else f
    quads = np.array([i for i, x in enumerate(f) if len(x) == 4], int)
    if len(quads):
        q = np.array([f[i] for i in quads])
        r = np.array([fu[i] for i in quads])
        d1 = np.linalg.norm(v[q[:, 0]] - v[q[:, 2]], axis=1)
        d2 = np.linalg.norm(v[q[:, 1]] - v[q[:, 3]], axis=1)
        a = d1 <= d2
        for s, idx in ((a, ((0, 1, 2), (0, 2, 3))), (~a, ((0, 1, 3), (1, 2, 3)))):
            for k in idx:
                t.append(q[s][:, k])
                u.append(r[s][:, k])
    rest = [(x, y) for x, y in zip(f, fu) if len(x) != 4]
    if rest:
        a = [(x[0], x[j], x[j + 1]) for x, _ in rest for j in range(1, len(x) - 1)]
        b = [(y[0], y[j], y[j + 1]) for _, y in rest for j in range(1, len(y) - 1)]
        t.append(np.array(a, int).reshape(-1, 3))
        u.append(np.array(b, int).reshape(-1, 3))
    return np.concatenate(t), np.concatenate(u)


def _angles(v, t):
    p = v[t]
    out = np.zeros(t.shape)
    for k in range(3):
        a, b = p[:, (k + 1) % 3] - p[:, k], p[:, (k + 2) % 3] - p[:, k]
        c = (a * b).sum(1) / np.maximum(np.linalg.norm(a, axis=1) * np.linalg.norm(b, axis=1), 1e-12)
        out[:, k] = np.arccos(np.clip(c, -1, 1))
    return out


def vertex_normals(v, t):
    n = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    w = _angles(v, t)
    out = np.zeros_like(v)
    for k in range(3):
        np.add.at(out, t[:, k], n * w[:, k:k + 1])
    return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)


def corner_normals(v, t, crease):
    """Normals per triangle corner: smooth, except across edges sharper than `crease` radians."""
    if crease >= 3.1:
        return vertex_normals(v, t)[t]
    n = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    if crease <= 0:
        return np.repeat(n[:, None], 3, 1)
    w = _angles(v, t).ravel()
    corner, face = t.ravel(), np.repeat(np.arange(len(t)), 3)
    o = np.argsort(corner, kind='stable')
    c = corner[o]
    start = np.flatnonzero(np.r_[True, c[1:] != c[:-1]])
    size = np.diff(np.r_[start, len(c)])
    gs, gn = np.repeat(start, size), np.repeat(size, size)
    i = np.repeat(np.arange(len(c)), gn)
    j = np.repeat(gs, gn) + (np.arange(len(i)) - np.repeat(np.cumsum(np.r_[0, gn[:-1]]), gn))
    a, b = face[o[i]], face[o[j]]
    ok = (n[a] * n[b]).sum(1) > np.cos(crease)
    out = np.zeros((len(c), 3))
    for k in range(3):
        out[:, k] = np.bincount(i, n[b][:, k] * w[o[j]] * ok, len(c))
    out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)
    res = np.zeros_like(out)
    res[o] = out
    return res.reshape(-1, 3, 3)


def tangents(v, n, uv, t):
    """Per-vertex tangents (u direction, and the sign that makes cross(n, t) follow v)."""
    e1, e2 = v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]
    d1, d2 = uv[t[:, 1]] - uv[t[:, 0]], uv[t[:, 2]] - uv[t[:, 0]]
    det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]
    k = np.where(np.abs(det) < 1e-12, 0, 1 / np.where(det == 0, 1, det))[:, None]
    B = (e2 * d1[:, :1] - e1 * d2[:, :1]) * k  # along v
    B /= np.maximum(np.linalg.norm(B, axis=1, keepdims=True), 1e-9)
    T = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) * k
    T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9)
    sb, st = np.zeros_like(v), np.zeros_like(v)
    for c in range(3):
        np.add.at(sb, t[:, c], B)
        np.add.at(st, t[:, c], T)
    sb -= n * (sb * n).sum(1, keepdims=True)
    bad = np.linalg.norm(sb, axis=1) < 1e-6
    sb[bad] = np.cross(n[bad], [0.3, 0.9, 0.1])
    sb /= np.linalg.norm(sb, axis=1, keepdims=True)
    tan = np.cross(sb, n)
    s = np.where((tan * st).sum(1) < 0, -1.0, 1.0)
    return np.concatenate([tan * s[:, None], s[:, None]], 1)


class Prim:
    """One drawable: flattened vertices that share a material and a region of the body."""

    def __init__(self, mat, region):
        self.mat, self.region = mat, region
        self.v, self.n, self.uv, self.c, self.j, self.w, self.t, self.m, self.mn, self.tan = [], [], [], [], [], [], [], {}, {}, []
        self.count = 0

    def add(self, v, n, uv, c, j, w, t, morphs, tan=None):
        if tan is not None:
            self.tan.append(tan)
        for k in set(self.m) | set(morphs):
            if k not in self.m:
                self.m[k], self.mn[k] = [np.zeros((self.count, 3))], [np.zeros((self.count, 3))]
            d, dn = morphs.get(k, (np.zeros((len(v), 3)),) * 2)
            self.m[k].append(d)
            self.mn[k].append(dn)
        for a, x in ((self.v, v), (self.n, n), (self.uv, uv), (self.c, c), (self.j, j), (self.w, w), (self.t, t + self.count)):
            a.append(x)
        self.count += len(v)

    def done(self):
        for k in ('v', 'n', 'uv', 'c', 'j', 'w', 't'):
            setattr(self, k, np.concatenate(getattr(self, k)))
        self.tan = np.concatenate(self.tan) if self.tan else None
        self.m = {k: np.concatenate(x) for k, x in self.m.items()}
        self.mn = {k: np.concatenate(x) for k, x in self.mn.items()}
        return self


def write(path, prims, joints, extras=None):
    """`joints`: name → bind position; every joint's bind orientation is the identity."""
    blob, views, acc = bytearray(), [], []

    def accessor(a, comp, typ, target=None, bounds=False):
        dt = {FLOAT: np.float32, U8: np.uint8, U16: np.uint16, U32: np.uint32}[comp]
        a = np.ascontiguousarray(a, dt)
        while len(blob) % 4:
            blob.append(0)
        views.append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, **({'target': target} if target else {})))
        blob.extend(a.tobytes())
        x = dict(bufferView=len(views) - 1, componentType=comp, count=len(a), type=typ)
        if bounds:
            x['min'], x['max'] = [float(i) for i in a.min(0)], [float(i) for i in a.max(0)]
        acc.append(x)
        return len(acc) - 1

    names = list(joints)
    nodes = [dict(name=k, translation=[float(x) for x in joints[k]]) for k in names]
    ibm = np.tile(np.eye(4), (len(names), 1, 1))
    ibm[:, 3, :3] = -np.array([joints[k] for k in names])  # column major
    skin = dict(joints=list(range(len(names))), inverseBindMatrices=accessor(ibm.reshape(-1, 16), FLOAT, 'MAT4'))
    mats, meshes = [], []
    for p in prims:
        if p.mat not in mats:
            mats.append(p.mat)
        at = dict(POSITION=accessor(p.v, FLOAT, 'VEC3', 34962, True), NORMAL=accessor(p.n, FLOAT, 'VEC3', 34962), TEXCOORD_0=accessor(p.uv, FLOAT, 'VEC2', 34962),
                  COLOR_0=accessor(p.c, FLOAT, 'VEC3', 34962), JOINTS_0=accessor(p.j, U8, 'VEC4', 34962), WEIGHTS_0=accessor(p.w, FLOAT, 'VEC4', 34962))
        if p.tan is not None:
            at['TANGENT'] = accessor(p.tan, FLOAT, 'VEC4', 34962)
        pr = dict(attributes=at, indices=accessor(p.t.ravel(), U32, 'SCALAR', 34963), material=mats.index(p.mat), mode=4)
        mesh = dict(name=f'{p.mat}@{p.region}', primitives=[pr])
        if p.m:
            keys = sorted(p.m)
            pr['targets'] = [dict(POSITION=accessor(p.m[k], FLOAT, 'VEC3', None, True), NORMAL=accessor(p.mn[k], FLOAT, 'VEC3')) for k in keys]
            mesh['weights'] = [0.0] * len(keys)
            mesh['extras'] = dict(targetNames=keys)
        meshes.append(mesh)
        nodes.append(dict(name=mesh['name'], mesh=len(meshes) - 1, skin=0))
    doc = dict(asset=dict(version='2.0', generator='market-power character pipeline'), scene=0, scenes=[dict(nodes=list(range(len(nodes))), **({'extras': extras} if extras else {}))], nodes=nodes, meshes=meshes, skins=[skin],
               materials=[dict(name=m, pbrMetallicRoughness={}) for m in mats], accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(blob))])
    js = json.dumps(doc, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    while len(blob) % 4:
        blob.append(0)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(blob)))
        f.write(struct.pack('<I4s', len(js), b'JSON') + js)
        f.write(struct.pack('<I4s', len(blob), b'BIN\0') + bytes(blob))
