"""Geometry kit for the casino hall: primitives written straight into one bmesh per material.

Units are metres, z up; the board's surface is z = 0 and the origin is the middle of the table.
Every primitive is built in local coordinates (physical size) and placed with the current matrix
(`S.push(...)`, `S.pop()`), so a set piece can be built once and put anywhere.
"""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector

V = Vector


def rotz(a):
    return Matrix.Rotation(a, 4, 'Z')


def trans(x, y, z):
    return Matrix.Translation((x, y, z))


class Mat:
    """What a material is: texture, tiling (metres per tile), and how it takes part in the bake."""

    def __init__(self, name, color=(0.5, 0.5, 0.5), tex=None, tile=1.0, rough=0.5, metal=0.0, lm=True, emit=None, emit_tex=None,
                 emit_strength=0.0, channel=None, normal=None, mr=None, alpha=None, grain=False, ior=1.45, coat=0.0, sheen=0.0, vcol=False, sheen_col=None):
        self.name = name
        self.color = color
        self.tex = tex
        self.tile = tile
        self.rough = rough
        self.metal = metal
        self.lm = lm  # takes a baked lightmap
        self.emit = emit  # emission colour
        self.emit_tex = emit_tex
        self.emit_strength = emit_strength
        self.channel = channel  # 'A' warm, 'B' neon: which bake pass it lights
        self.normal = normal
        self.mr = mr
        self.alpha = alpha
        self.grain = grain
        self.coat = coat
        self.sheen = sheen
        self.sheen_col = sheen_col
        self.vcol = vcol  # tint comes from per-face vertex colours (S.color)


class Scene:
    def __init__(self):
        self.mats = {}  # name -> Mat
        self.bm = {}  # name -> bmesh
        self.stack = [Matrix.Identity(4)]
        self.empties = []  # (name, kind, location, facing, extra)
        self.lights = []  # (type, name, location, rotation_euler, energy, color, size, extra)
        self.counts = {}
        self.color = (1.0, 1.0, 1.0, 1.0)

    # -- matrices ---------------------------------------------------------
    @property
    def M(self):
        return self.stack[-1]

    def push(self, m):
        self.stack.append(self.M @ m)

    def pop(self):
        self.stack.pop()

    def at(self, x=0, y=0, z=0, rz=0.0):
        """Context manager style helper: S.at(...) returns an object usable with `with`."""
        return _At(self, trans(x, y, z) @ rotz(rz))

    def add_mat(self, m):
        self.mats[m.name] = m
        return m

    # -- low level --------------------------------------------------------
    def _bm(self, mat):
        if mat not in self.mats:
            raise KeyError('unknown material ' + mat)
        if mat not in self.bm:
            self.bm[mat] = bmesh.new()
            self.bm[mat].loops.layers.uv.new('UVMap')
            if self.mats[mat].vcol:
                self.bm[mat].loops.layers.float_color.new('Col')
        return self.bm[mat]

    def emit(self, mat, verts, faces, uvs=None, dims=None, smooth=True, closed=False):
        """Add a polygon soup in local coordinates. `uvs` is a per-face list of per-corner (u, v) in metres;
        without it, box-style projection is used."""
        bm = self._bm(mat)
        m = self.mats[mat]
        M = self.M
        uvl = bm.loops.layers.uv['UVMap']
        cl = bm.loops.layers.float_color['Col'] if m.vcol else None
        bv = [bm.verts.new(M @ V(v)) for v in verts]
        made = []
        for fi, f in enumerate(faces):
            if len(set(f)) < 3:
                continue
            try:
                face = bm.faces.new([bv[i] for i in f])
            except ValueError:
                continue
            face.smooth = smooth
            made.append(face)
            if cl is not None:
                for loop in face.loops:
                    loop[cl] = self.color
            if uvs is not None:
                for loop, uv in zip(face.loops, uvs[fi]):
                    loop[uvl].uv = (uv[0] / m.tile, uv[1] / m.tile)
            else:
                p = [V(verts[i]) for i in f]
                n = (p[1] - p[0]).cross(p[2] - p[0])
                if n.length < 1e-12:
                    continue
                n.normalize()
                ax = max(range(3), key=lambda i: abs(n[i]))
                a, b = [(1, 2), (0, 2), (0, 1)][ax]
                if m.grain and dims is not None:
                    # grain runs along the longer of the in-plane box dimensions
                    if dims[b] > dims[a]:
                        a, b = b, a
                for loop, q in zip(face.loops, p):
                    loop[uvl].uv = (q[a] / m.tile, q[b] / m.tile)
        if closed and made:
            bmesh.ops.recalc_face_normals(bm, faces=made)
        self.counts[mat] = self.counts.get(mat, 0) + len(faces)

    # -- primitives -------------------------------------------------------
    def box(self, mat, sx, sy, sz, c=(0, 0, 0), bevel=0.0, base=False, top=True, bottom=True):
        """Box centred at c (or with its base at c's z when base=True), optionally with a small chamfer."""
        cx, cy, cz = c
        if base:
            cz += sz / 2
        verts, faces = _box_geom(sx, sy, sz, bevel)
        verts = [(x + cx, y + cy, z + cz) for x, y, z in verts]
        self.emit(mat, verts, faces, dims=(sx, sy, sz), smooth=False, closed=True)

    def frustum(self, mat, w1, d1, w2, d2, h, c=(0, 0, 0), off=(0, 0)):
        """A box that narrows from (w1, d1) at the bottom to (w2, d2) at the top (raised panels, plinths)."""
        cx, cy, cz = c
        a = [(-w1 / 2, -d1 / 2, 0), (w1 / 2, -d1 / 2, 0), (w1 / 2, d1 / 2, 0), (-w1 / 2, d1 / 2, 0)]
        b = [(-w2 / 2 + off[0], -d2 / 2 + off[1], h), (w2 / 2 + off[0], -d2 / 2 + off[1], h), (w2 / 2 + off[0], d2 / 2 + off[1], h), (-w2 / 2 + off[0], d2 / 2 + off[1], h)]
        verts = [(x + cx, y + cy, z + cz) for x, y, z in a + b]
        faces = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        self.emit(mat, verts, faces, dims=(max(w1, w2), max(d1, d2), h), smooth=False, closed=True)

    def lathe(self, mat, prof, c=(0, 0, 0), seg=24, cap=True, smooth=True, tilt=None, close=False):
        """Surface of revolution about the local z axis. prof = [(r, z), ...] from bottom to top."""
        cx, cy, cz = c
        n = len(prof)
        verts = []
        uvs = []
        faces = []
        # profile arc length for v
        s = [0.0]
        for i in range(1, n):
            s.append(s[-1] + math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]))
        for k in range(seg):
            a = 2 * math.pi * k / seg
            ca, sa = math.cos(a), math.sin(a)
            for (r, z) in prof:
                verts.append((cx + r * ca, cy + r * sa, cz + z))
        for k in range(seg):
            k2 = (k + 1) % seg
            for i in range(n - 1):
                f = (k * n + i, k2 * n + i, k2 * n + i + 1, k * n + i + 1)
                faces.append(f)
                rr = max(prof[i][0], prof[i + 1][0], 0.001)
                u0 = 2 * math.pi * rr * k / seg
                u1 = 2 * math.pi * rr * (k + 1) / seg
                uvs.append([(u0, s[i]), (u1, s[i]), (u1, s[i + 1]), (u0, s[i + 1])])
        if cap and prof[0][0] > 1e-5:
            base = len(verts)
            verts.append((cx, cy, cz + prof[0][1]))
            for k in range(seg):
                k2 = (k + 1) % seg
                faces.append((base, k2 * n, k * n))
                uvs.append([(0, 0), (0.01, 0), (0, 0.01)])
        if cap and prof[-1][0] > 1e-5:
            base = len(verts)
            verts.append((cx, cy, cz + prof[-1][1]))
            for k in range(seg):
                k2 = (k + 1) % seg
                faces.append((base, k * n + n - 1, k2 * n + n - 1))
                uvs.append([(0, 0), (0.01, 0), (0, 0.01)])
        self.emit(mat, verts, faces, uvs=uvs, smooth=smooth, closed=(prof[0][0] < 1e-5 or cap) and (prof[-1][0] < 1e-5 or cap))

    def cyl(self, mat, r, h, c=(0, 0, 0), seg=24, base=True, r2=None, cap=True, smooth=True):
        z0 = 0 if base else -h / 2
        self.lathe(mat, [(r, z0), (r if r2 is None else r2, z0 + h)], c, seg, cap, smooth)

    def sphere(self, mat, r, c=(0, 0, 0), seg=16, rings=10, sx=1, sy=1, sz=1):
        prof = [(r * math.sin(math.pi * i / rings) * 1.0, -r * math.cos(math.pi * i / rings)) for i in range(rings + 1)]
        prof[0] = (0.0, prof[0][1])
        prof[-1] = (0.0, prof[-1][1])
        if sx == 1 and sy == 1 and sz == 1:
            self.lathe(mat, prof, c, seg, cap=False)
        else:
            self.push(Matrix.Translation(c) @ Matrix.Diagonal((sx, sy, sz, 1)))
            self.lathe(mat, prof, (0, 0, 0), seg, cap=False)
            self.pop()

    def sweep(self, mat, profile, path, closed=False, up=(0, 0, 1), cap=True, smooth=True, pclosed=False, mitre=0):
        """Extrude a 2D profile [(a, b), ...] (a = sideways/right, b = up) along a path of points.
        pclosed joins the profile's last point to its first (a solid section); with caps the result is closed
        and its normals are fixed to face outwards. Open profiles/paths are left as wound: faces look to
        the left of the profile direction crossed with the path direction."""
        path = [V(p) for p in path]
        n = len(path)
        m = len(profile)
        frames = []
        upv = V(up)
        for i in range(n):
            if closed:
                t = (path[(i + 1) % n] - path[(i - 1) % n])
            else:
                t = path[min(n - 1, i + 1)] - path[max(0, i - 1)]
            t.normalize()
            u = upv
            if abs(t.dot(u)) > 0.98:
                u = V((1, 0, 0))
            sd = t.cross(u).normalized()
            uu = sd.cross(t).normalized()
            frames.append((sd, uu))
        verts = []
        for i in range(n):
            sd, uu = frames[i]
            for (a, b) in profile:
                verts.append(path[i] + sd * a + uu * b)
        if mitre and not closed:
            for end, sg in ((0, 1), (n - 1, -1)):
                t = (path[1] - path[0]) if end == 0 else (path[n - 1] - path[n - 2])
                t = t.normalized()
                for j in range(m):
                    verts[end * m + j] = verts[end * m + j] + t * (profile[j][0] * mitre * sg)
        L = [0.0]
        for i in range(1, n + (1 if closed else 0)):
            L.append(L[-1] + (path[i % n] - path[i - 1]).length)
        pl = [0.0]
        for j in range(1, m + (1 if pclosed else 0)):
            pl.append(pl[-1] + math.hypot(profile[j % m][0] - profile[j - 1][0], profile[j % m][1] - profile[j - 1][1]))
        faces = []
        uvs = []
        segs = n if closed else n - 1
        for i in range(segs):
            i2 = (i + 1) % n
            for j in range(m if pclosed else m - 1):
                j2 = (j + 1) % m
                faces.append((i * m + j, i * m + j2, i2 * m + j2, i2 * m + j))
                uvs.append([(L[i], pl[j]), (L[i], pl[j + 1]), (L[i + 1], pl[j + 1]), (L[i + 1], pl[j])])
        isclosed = False
        if cap and not closed and pclosed:
            for end in (0, n - 1):
                idx = [end * m + j for j in range(m)]
                faces.append(tuple(idx))
                uvs.append([(profile[j][0], profile[j][1]) for j in range(m)])
            isclosed = True
        self.emit(mat, verts, faces, uvs=uvs, smooth=smooth, closed=isclosed or (closed and pclosed))

    def tube(self, mat, path, r, seg=8, closed=False, cap=True):
        prof = [(r * math.cos(2 * math.pi * k / seg), r * math.sin(2 * math.pi * k / seg)) for k in range(seg)]
        self.sweep(mat, prof, path, closed=closed, cap=cap, pclosed=True)

    def poly(self, mat, pts, h, c=(0, 0, 0), bottom=True, top=True):
        """Extrude a 2D polygon (counter-clockwise) up by h."""
        n = len(pts)
        cx, cy, cz = c
        verts = [(x + cx, y + cy, cz) for x, y in pts] + [(x + cx, y + cy, cz + h) for x, y in pts]
        faces = []
        uvs = []
        L = [0.0]
        for i in range(1, n + 1):
            L.append(L[-1] + math.hypot(pts[i % n][0] - pts[i - 1][0], pts[i % n][1] - pts[i - 1][1]))
        for i in range(n):
            i2 = (i + 1) % n
            faces.append((i, i2, n + i2, n + i))
            uvs.append([(L[i], 0), (L[i + 1], 0), (L[i + 1], h), (L[i], h)])
        if top:
            faces.append(tuple(range(n, 2 * n)))
            uvs.append([(p[0], p[1]) for p in pts])
        if bottom:
            faces.append(tuple(range(n - 1, -1, -1)))
            uvs.append([(p[0], p[1]) for p in pts[::-1]])
        self.emit(mat, verts, faces, uvs=uvs, smooth=False, closed=top and bottom)

    def quad(self, mat, a, b, c, d, uv=None):
        """A single quad (counter-clockwise seen from the front); uv in 0..1 of the material (scaled by tile)."""
        m = self.mats[mat]
        t = m.tile
        uvs = [[(uv[0] * t, uv[1] * t), (uv[2] * t, uv[1] * t), (uv[2] * t, uv[3] * t), (uv[0] * t, uv[3] * t)]] if uv else None
        self.emit(mat, [a, b, c, d], [(0, 1, 2, 3)], uvs=uvs, smooth=False)

    def grid(self, mat, w, h, nx, ny, fn, uv=(0, 0, 1, 1), smooth=True):
        """A w x h sheet in the local xz plane (x right, z up, facing -y... faces +y), with fn(u, v) -> (x, y, z)."""
        m = self.mats[mat]
        t = m.tile
        verts = []
        uvs = []
        for j in range(ny + 1):
            for i in range(nx + 1):
                verts.append(fn(i / nx, j / ny))
        faces = []
        for j in range(ny):
            for i in range(nx):
                a = j * (nx + 1) + i
                faces.append((a, a + 1, a + nx + 2, a + nx + 1))
                u0 = uv[0] + (uv[2] - uv[0]) * i / nx
                u1 = uv[0] + (uv[2] - uv[0]) * (i + 1) / nx
                v0 = uv[1] + (uv[3] - uv[1]) * j / ny
                v1 = uv[1] + (uv[3] - uv[1]) * (j + 1) / ny
                uvs.append([(u0 * t, v0 * t), (u1 * t, v0 * t), (u1 * t, v1 * t), (u0 * t, v1 * t)])
        self.emit(mat, verts, faces, uvs=uvs, smooth=smooth)

    # -- bookkeeping ------------------------------------------------------
    def col(self, hexstr):
        """Set the tint (sRGB hex) for following parts of vertex-coloured materials."""
        h = hexstr.lstrip('#')
        c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
        self.color = tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c) + (1.0,)

    def empty(self, name, kind, loc, facing, extra=None):
        self.empties.append((name, kind, V(self.M @ V(loc)), (self.M.to_3x3() @ V(facing)), extra))

    def light(self, kind, name, loc, energy, color=(1, 1, 1), size=0.1, rot=None, extra=None):
        self.lights.append((kind, name, V(self.M @ V(loc)), rot, energy, color, size, extra))


class _At:
    def __init__(self, s, m):
        self.s, self.m = s, m

    def __enter__(self):
        self.s.push(self.m)
        return self.s

    def __exit__(self, *a):
        self.s.pop()


_box_cache = {}


def _box_geom(sx, sy, sz, b):
    hx, hy, hz = sx / 2, sy / 2, sz / 2
    if b <= 1e-6:
        verts = [(-hx, -hy, -hz), (hx, -hy, -hz), (hx, hy, -hz), (-hx, hy, -hz), (-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz)]
        faces = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        return verts, faces
    b = min(b, hx * 0.9, hy * 0.9, hz * 0.9)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2.0)
    for v in bm.verts:
        v.co.x *= hx
        v.co.y *= hy
        v.co.z *= hz
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=b, segments=1, affect='EDGES')
    verts = [tuple(v.co) for v in bm.verts]
    idx = {v: i for i, v in enumerate(bm.verts)}
    faces = [tuple(idx[v] for v in f.verts) for f in bm.faces]
    bm.free()
    return verts, faces


def finish_meshes(S, sharp_deg=32, smooth=True):
    """Turn the bmeshes into Blender objects: triangulated, edges sharper than sharp_deg flat shaded."""
    objs = {}
    for name, bm in S.bm.items():
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        if smooth:
            lim = math.radians(sharp_deg)
            for e in bm.edges:
                if len(e.link_faces) == 2:
                    f0, f1 = e.link_faces
                    if f0.smooth and f1.smooth and f0.normal.angle(f1.normal, 0) > lim:
                        e.smooth = False
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        o = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(o)
        objs[name] = o
    S.bm = {}
    return objs
