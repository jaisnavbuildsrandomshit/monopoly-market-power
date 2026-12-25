"""Clothes put on standing and creased by sitting down: Blender's cloth solver on a body that moves into the seat.

The base mesh stands with its arms held away from the body, the way clothes are cut. A garment is fitted there
(`standing`), then the whole body takes its place at the table in a second or two while the cloth follows, so folds
come where cloth really bends: the elbow, the armpit, the waist, the lap.
"""
import hashlib
import os

import numpy as np
from mathutils.bvhtree import BVHTree

import pose as P
from cloth import Cloth


def _slerp(R, t):
    """Part of a rotation: the same axis, `t` of the angle."""
    w = np.clip((np.trace(R) - 1) / 2, -1, 1)
    a = np.arccos(w)
    if a < 1e-6:
        return np.eye(3)
    if a > np.pi - 1e-4:
        A = (R + np.eye(3)) / 2
        ax = np.sqrt(np.clip(np.diag(A), 0, None))
        k = int(np.argmax(ax))
        ax = A[k] / ax[k]
    else:
        ax = np.array([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1]]) / (2 * np.sin(a))
    return P.rot(ax, a * t)


class Motion:
    """The body on its way from standing (0) to seated (1)."""

    def __init__(self, body):
        s = body.seat
        self.seat, self.names = s, s.names
        self.X0 = s.X0
        self.faces = [body.faces[i] for i in body.body_faces]
        self.used = np.unique([i for f in self.faces for i in f])
        self.below = s.X0[body.neutral[:, 1] < 5.75]  # what clothes lie on: a new face does not change it

    def bones(self, t):
        s, R, N = self.seat, {}, {}
        for k in s.order:
            p = s.parent[k]
            R[k] = _slerp(s.R[k], t)
            # At the end it must be exactly the seated pose, whose chain was solved with the full rotations.
            N[k] = s.P0[k].copy() if p is None else N[p] + R[p] @ (s.P0[k] - s.P0[p])
        return R, N

    def skin(self, X, w, t):
        R, N = self.bones(t)
        out, total = np.zeros_like(X), np.zeros(len(X))
        for j, k in enumerate(self.names):
            m = w[:, j] > 1e-6
            if k == 'Root' or k not in R or not m.any():
                continue
            out[m] += w[m, j, None] * ((X[m] - self.seat.P0[k]) @ R[k].T + N[k])
            total[m] += w[m, j]
        return out / np.maximum(total, 1e-9)[:, None]

    def surface(self, t):
        v = self.skin(self.X0, self.seat.w, t)
        return BVHTree.FromPolygons([tuple(x) for x in v], self.faces)


def standing(body, keep, layer='helper-tights'):
    """A piece of the clothing layer on the standing body, in game units."""
    n = body.neutral
    ok = keep(n)
    fs = [body.faces[i] for i in range(len(body.faces)) if body.g[i] == layer and all(ok[k] for k in body.faces[i])]
    return Cloth(body.seat.X0, fs, n, body.w, body.names).tidy()


def sit(c, motion, pin, **kw):
    """`solve`, remembered: the same cloth on the same body is only solved once."""
    h = hashlib.sha1()
    for a in (c.v, np.concatenate([np.array(f) for f in c.f]), c.w, np.asarray(pin, float), motion.below, *(np.asarray(kw[k], float) for k in ('tight',) if kw.get(k) is not None), *(e.v for e in kw.get('extra', ()))):
        h.update(np.round(np.asarray(a, float), 4).tobytes())
    h.update(repr(sorted((k, v) for k, v in kw.items() if k not in ('tight', 'extra'))).encode())
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.cache', 'solve', h.hexdigest()[:20] + '.npy')
    if os.path.exists(path):
        out = c.copy()
        out.rest, out.v = c.v.copy(), np.load(path)
        return out
    out = solve(c, motion, pin, **kw)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    np.save(path, out.v)
    return out


def solve(c, motion, pin, frames=44, rest=16, thickness=0.10, stiff=15.0, bend=1.2, shear=5.0, gravity=0.6, mass=0.22, quality=7, shrink=0.0, tight=None, extra=(), self_collide=False, friction=8.0, steps=9, target=None):
    """Moves the dressed body into the seat. `pin` (0 … 1 per vertex) says how firmly cloth stays where the body carries it;
    `shrink` below zero gives the pattern room (it folds), `tight` marks where it shrinks (a garter, a cuff). `extra`: other
    garments it lies on, as Cloths in the seat already posed at the end (they are carried along). Returns the seated cloth."""
    import bpy

    from rigged import gb

    sc = bpy.context.scene
    col = bpy.data.collections.new('sit')
    sc.collection.children.link(col)
    M = 0.02  # metres to a unit
    keys = np.linspace(0, 1, steps)
    start, end = 2, 2 + frames

    def moving(name, f, shapes):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(x) for x in gb(shapes[0]) * M], [], f)
        o = bpy.data.objects.new(name, me)
        col.objects.link(o)
        o.shape_key_add(name='Basis')
        for i, v in enumerate(shapes[1:], 1):
            k = o.shape_key_add(name=f'k{i}')
            k.data.foreach_set('co', (gb(v) * M).astype(np.float32).ravel())
            # A chain of shapes: each fades in as the one before it fades out.
            at = start + (end - start) * keys[i]
            before, after = start + (end - start) * keys[i - 1], start + (end - start) * (keys[i + 1] if i + 1 < steps else 1.0)
            for fr, x in ((before, 0.0), (at, 1.0)) + (((after, 0.0),) if i + 1 < steps else ()):
                k.value = x
                k.keyframe_insert('value', frame=fr)
        ad = o.data.shape_keys.animation_data
        for fc in _curves(ad):
            for kp in fc.keyframe_points:
                kp.interpolation = 'LINEAR'
        return o

    ease = [3 * k * k - 2 * k ** 3 for k in keys]
    solids = [moving('body', motion.faces, [motion.skin(motion.X0, motion.seat.w, t) for t in ease])]
    for e in extra:
        solids.append(moving('under', e.f, [motion.skin(e.rest, e.w, t) if t < 1 else e.v for t in ease]))
    for o in solids:
        o.modifiers.new('c', 'COLLISION')
        o.collision.thickness_outer = thickness * M
        o.collision.thickness_inner = 0.2 * M
        o.collision.cloth_friction = friction
    ob = moving('cloth', c.f, [motion.skin(c.v, c.w, t) for t in ease])
    pin = np.clip(np.asarray(pin, float), 0, 1)
    vg = ob.vertex_groups.new(name='pin')
    for i in np.nonzero(pin > 0.01)[0]:
        vg.add([int(i)], float(pin[i]), 'REPLACE')
    if tight is not None:
        tg = ob.vertex_groups.new(name='tight')
        for i in np.nonzero(tight > 0.01)[0]:
            tg.add([int(i)], float(tight[i]), 'REPLACE')
    m = ob.modifiers.new('cloth', 'CLOTH')
    s, k = m.settings, m.collision_settings
    s.quality = quality
    s.mass = mass
    s.tension_stiffness = s.compression_stiffness = stiff
    s.shear_stiffness = shear
    s.bending_stiffness = bend
    s.tension_damping = s.compression_damping = 5
    s.shear_damping = 5
    s.bending_damping = 0.6
    s.air_damping = 2
    s.vertex_group_mass = 'pin'
    s.pin_stiffness = 1.0
    s.shrink_min = shrink
    if tight is not None:
        s.vertex_group_shrink = 'tight'
        s.shrink_max = 0.35
    s.effector_weights.gravity = gravity
    k.collision_quality = 3
    k.distance_min = max(0.001, thickness * M)
    k.use_self_collision = self_collide
    k.self_distance_min = 0.003
    last = end + rest
    m.point_cache.frame_start, m.point_cache.frame_end = 1, last
    sc.frame_start, sc.frame_end = 1, last
    for fr in range(1, last + 1):
        sc.frame_set(fr)
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    a = np.empty(len(c.v) * 3)
    ev.data.vertices.foreach_get('co', a)
    a = a.reshape(-1, 3) / M
    out = c.copy()
    out.rest = c.v.copy()
    out.v = np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
    for o in [*solids, ob]:
        bpy.data.objects.remove(o)
    bpy.data.collections.remove(col)
    sc.frame_set(1)
    return out


def _curves(ad):
    """All curves of an action, in the layered form newer Blenders keep them in as well."""
    act = ad.action
    if hasattr(act, 'fcurves') and len(getattr(act, 'fcurves', [])):
        return list(act.fcurves)
    out = []
    for layer in act.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                out += list(bag.fcurves)
    return out
