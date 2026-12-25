"""Builds the six characters for the game.

    python export.py [names…] [--repaint [--small]] [--draft | --flat | --head] [--no-join]

--draft bakes the shade roughly, --flat not at all; --head makes only the head and its hair anew and puts them on the clothes
of the last run, which takes seconds instead of minutes.

Writes raw .glb geometry and .png textures to the work folder (pack.mjs compresses them into
game/src/assets/characters) and merges each character's rig measurements into rigs.json there.
"""
import json
import os
import pickle
import sys
import time

import bpy
import numpy as np
from PIL import Image

import bake as BK
import blend as B
import cast as C
import face as F
import features as FT
import gltf as GL
import hair as HR
import outfits as OF
import rigged as G
import sew as SW
import skin as K
import stage
from cloth import Cloth, soft
from parts import Part

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.join(HERE, '..', '..', 'game', 'src', 'assets', 'characters')
WORK = os.path.join(K.CACHE, 'export')
TOKEN = dict(zara='rocket', ruby='diamond', brick='bars', vik='gear', odile='piggy', lucien='crown')

# Materials that never change colour are merged: their colour goes into the vertices.
MERGED = {
    'gold': ('metal', '#f0bf4a'), 'brass': ('metal', '#c9923c'), 'gem': ('gem', '#eaf4ff'), 'ruby': ('gem', '#e0142f'), 'amethyst': ('gem', '#8a48cc'),
    'shoe': ('gloss', '#0d0a0a'), 'sole': ('gloss', '#1a1512'), 'button': ('gloss', '#17120f'), 'enamel': ('gloss', '#0c0d12'), 'pencil': ('gloss', '#e0a020'), 'lens': ('gloss', '#2f6a58'),
    'amber': ('gloss', '#e07a18'), 'rubber': ('gloss', '#c26a62'), 'ruby_ink': ('gloss', '#b01c24'), 'blue_ink': ('gloss', '#1f4a9c'), 'steel': ('metal', '#c4c8d0'), 'chalk': ('gloss', '#e4ddcc'), 'copper': ('gloss', '#d2844a'),
    'teeth': ('teeth', '#ddd2bf'), 'gum': ('teeth', '#a84a50'), 'tongue': ('teeth', '#b9625c'), 'pearl': ('pearl', '#f6efe4'), 'lash': ('fuzz', '#0b0807'), 'glass': ('glass', '#ffb52e'),
}
HARD = {'gold': 0.75, 'brass': 0.75, 'trim': 0.9, 'shoe': 0.9, 'sole': 0.7, 'button': 0.7, 'enamel': 0.7, 'pencil': 0.8, 'lens': 0.6, 'amber': 0.8, 'ruby_ink': 0.8, 'blue_ink': 0.8, 'steel': 0.9}


def lin(h):
    h = h.lstrip('#')
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


# ---------------------------------------------------------------------------
# Finer skin.
# ---------------------------------------------------------------------------

def refine(p, names):
    """One round of Catmull–Clark on a skin part; texture coordinates split exactly along the old faces."""
    M, faces, _ = Cloth(p.v, p.f, p.v, p.w, names).divided()
    fu, edges, out, uv = p.fuv, {}, [], [*p.uv]
    for f in fu:
        m = len(f)
        mid = []
        for j in range(m):
            k = tuple(sorted((f[j], f[(j + 1) % m])))
            if k not in edges:
                edges[k] = len(uv)
                uv.append((p.uv[k[0]] + p.uv[k[1]]) / 2)
            mid.append(edges[k])
        ctr = len(uv)
        uv.append(p.uv[list(f)].mean(0))
        for j in range(m):
            out.append((f[j], mid[j], ctr, mid[(j - 1) % m]))
    return Part(p.name, M @ p.v, faces, p.mat, np.array(uv), out, w=M @ p.w, morphs={k: M @ d for k, d in p.morphs.items()})


# ---------------------------------------------------------------------------
# Loose hair rides on springs; long hair also rests on the shoulders.
# ---------------------------------------------------------------------------

def hair_rig(name, body, parts, names):
    hd = HR.Head(body)
    c, R = np.asarray(hd.c, float), float(hd.r)
    S = body.springs
    names = list(names)

    def spring(key, pivot, tip, stiff, damp, gain, limit, parent='head'):
        S.setdefault(key, dict(parent=parent, points=[c + R * np.array(pivot), c + R * np.array(tip)], stiff=stiff, damp=damp, gain=gain, limit=limit))
        names.append(key)

    long = name in ('ruby', 'lucien')
    if long:
        tip = -2.0 if name == 'ruby' else -2.6
        spring('hair_l', (-1.0, -0.2, 0.0), (-1.1, tip, 0), 84 if name == 'ruby' else 58, 7.0, 1.4, 0.22 if name == 'ruby' else 0.30)
        spring('hair_r', (1.0, -0.2, 0.0), (1.1, tip, 0), 80 if name == 'ruby' else 54, 7.0, 1.4, 0.22 if name == 'ruby' else 0.30)
        spring('hair_b', (0, -0.2, 0.95), (0, tip, 1.2), 74 if name == 'ruby' else 48, 6.5, 1.3, 0.18 if name == 'ruby' else 0.26)
    elif name == 'brick':
        q = np.concatenate([p.v for p in parts])
        chin = np.array([0, float(body.anchor(0.0, 6.36)[2][1]), float(body.anchor(0.0, 6.36)[2][2])])
        S.setdefault('beard', dict(parent='head', points=[chin, np.array([chin[0], q[:, 1].min(), chin[2]])], stiff=64, damp=5.5, gain=1.6, limit=0.34))
        names.append('beard')
    else:
        spring('hair_t', (0, 0.75, -0.2), (0, 1.8, -0.3), dict(zara=105, vik=70, odile=260)[name], dict(zara=7.5, vik=5.0, odile=16)[name], dict(zara=1.3, vik=1.8, odile=0.2)[name], dict(zara=0.16, vik=0.26, odile=0.02)[name])
    out = []
    for p in parts:
        w = np.zeros((len(p.v), len(names)))
        at = names.index
        h = (p.v - c) / R
        if p.bone and p.bone != 'head':
            w[:, at(p.bone)] = 1
        elif long:
            s = 0.85 * soft(-0.3, -1.8, h[:, 1])
            rest = 0.40 * soft(-1.9, -2.6, h[:, 1]) * (name == 'lucien')  # lies on the shoulders
            a = np.stack([soft(-0.15, -0.8, h[:, 0]), soft(0.15, 0.8, h[:, 0]), soft(-0.1, 0.8, h[:, 2]) + 1e-3], 1)
            a /= a.sum(1, keepdims=True)
            for k, key in enumerate(('hair_l', 'hair_r', 'hair_b')):
                w[:, at(key)] = s * a[:, k] * (1 - rest)
            w[:, at('spine_03')] = rest
            w[:, at('head')] = 1 - w.sum(1)
        elif name == 'brick':
            w[:, at('beard')] = 0.95 * soft(chin[1] + 0.2 * R, chin[1] - 0.9 * R, p.v[:, 1])
            w[:, at('head')] = 1 - w[:, at('beard')]
        else:
            r = np.linalg.norm(h, axis=1) if name == 'vik' else h[:, 1]
            w[:, at('hair_t')] = 0.85 * (soft(1.25, 2.3, r) if name == 'vik' else soft(0.95, 1.6, r))
            w[:, at('head')] = 1 - w[:, at('hair_t')]
        q = p.copy(w=w, bone=None)
        q.bones = names
        out.append(q)
    return out


# ---------------------------------------------------------------------------
# Baked shade.
# ---------------------------------------------------------------------------

CLOTHS = ('main', 'second', 'lapel', 'accent', 'trousers', 'glove')


def dug_out(a, f, rounds=40):
    """Points buried in something else saw no light at all. They take theirs from the cloth around them."""
    lost = a < 0.05
    if not lost.any() or len(a) == 0:
        return a
    e = np.unique(np.sort(np.concatenate([np.stack([np.array(x), np.roll(np.array(x), -1)], 1) for x in f]), 1), axis=0)
    e = e[(e < len(a)).all(1)]
    know, a = (~lost).astype(float), np.where(lost, 0, a)
    for _ in range(rounds):
        s = np.bincount(e[:, 0], a[e[:, 1]] * know[e[:, 1]], len(a)) + np.bincount(e[:, 1], a[e[:, 0]] * know[e[:, 0]], len(a))
        n = np.bincount(e[:, 0], know[e[:, 1]], len(a)) + np.bincount(e[:, 1], know[e[:, 0]], len(a))
        new = lost & (n > 0)
        a = np.where(new, s / np.maximum(n, 1e-9), a)
        know = np.where(new, 1.0, know)
    return np.where(know > 0, a, 0.5)


def nearby(p, shade, q):
    """The shade of one version of a part for the points of another."""
    from scipy.spatial import cKDTree
    return np.asarray(shade)[cKDTree(p.v).query(q.v)[1]]


def is_arm(p):
    """How much each point of a part belongs to an arm."""
    names = list(getattr(p, 'bones', []))
    if p.bone:
        return np.full(len(p.v), float(p.bone.startswith(ARM)))
    ids = [i for i, k in enumerate(names) if k.startswith(ARM)]
    w = np.asarray(p.w)
    return w[:, ids].sum(1) / np.maximum(w.sum(1), 1e-9)


def shade_head(parts, clothes, distance=9.0, samples=12):
    """The same for a head alone, with the clothes standing round it: quick, for trying things."""
    trunk = [a < 0.5 for a in map(is_arm, clothes)]
    return [finish(p, x) for p, x in zip(parts, occlusion(parts, None, distance, samples, (clothes, trunk)))]


def shade(parts, distance=9.0, samples=40):
    """Ambient occlusion with the whole dressed person in place. Arms move: what they and the trunk take from each other's
    light counts for little, or a lifted arm would leave its shadow behind on the waistcoat."""
    arms = [is_arm(p) for p in parts]
    whole = occlusion(parts, None, distance, samples)
    trunk = occlusion(parts, [a < 0.5 for a in arms], distance, samples)
    limbs = occlusion(parts, [a >= 0.5 for a in arms], distance, samples)
    out = []
    for p, a, x, t, m in zip(parts, arms, whole, trunk, limbs):
        k = soft(0.35, 0.65, a)
        own = t * (1 - k) + m * k
        both = np.minimum(own, 0.28 * x + 0.72 * own)
        if p.mat == 'trousers':  # hands lie on the thighs only sometimes, and a lap is not always a lap
            both = np.maximum(own, 0.45)
        out.append(finish(p, both))
    return out


def _mesh(name, parts, keep):
    """All parts as one mesh, and where each one's points begin."""
    v, f, off = [], [], [0]
    for p in parts:
        layers, one = getattr(p, 'shells', (1, p.f))
        q = p.v[-(len(p.v) // layers):]
        v.append(G.gb(q))
        k = None if keep is None else keep[len(off) - 1]
        f += [tuple(i + off[-1] for i in x) for x in one if k is None or all(k[i] for i in x)]
        off.append(off[-1] + len(q))
    size = np.array([len(x) for x in f], np.int32)
    me = bpy.data.meshes.new(name)
    me.vertices.add(off[-1])
    me.vertices.foreach_set('co', np.concatenate(v).astype(np.float32).ravel())
    me.loops.add(int(size.sum()))
    me.loops.foreach_set('vertex_index', np.concatenate([np.array(x, np.int32) for x in f]))
    me.polygons.add(len(f))
    me.polygons.foreach_set('loop_start', np.r_[0, np.cumsum(size)[:-1]].astype(np.int32))
    me.update(calc_edges=True)
    me.polygons.foreach_set('use_smooth', np.ones(len(f), bool))
    me.materials.append(B.principled(name, '#ffffff', 0.5))
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob, off


def occlusion(parts, keep, distance, samples, around=None):
    """Ambient occlusion per vertex, in one bake; `keep` leaves faces out whose points are not wanted. `around`: (parts, keep)
    of what only stands in the light."""
    B.reset()
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = samples
    sc.cycles.device = 'CPU'
    if sc.world is None:
        sc.world = bpy.data.worlds.new('w')
    sc.world.light_settings.distance = distance
    if around:
        _mesh('around', *around)
    ob, off = _mesh('all', parts, keep)
    me = ob.data
    a = me.color_attributes.new('AO', 'FLOAT_COLOR', 'POINT')
    me.color_attributes.active_color = a
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    x = np.zeros(off[-1] * 4, np.float32)
    me.color_attributes['AO'].data.foreach_get('color', x)
    x = x.reshape(-1, 4)[:, 0]
    out = []
    for p, i, j in zip(parts, off[:-1], off[1:]):
        out.append(np.tile(x[i:j], getattr(p, 'shells', (1,))[0]))
    return out


def finish(p, a):
    """What a surface makes of its shade."""
    if hasattr(p, 'shade'):
        return p.shade
    if p.mat == 'skin':  # no speckles on faces
        e = np.unique(np.sort(np.concatenate([np.stack([np.array(f), np.roll(np.array(f), -1)], 1) for f in p.f]), 1), axis=0)
        deg = np.maximum(np.bincount(e.ravel(), minlength=len(a)), 1)
        for _ in range(3):
            a = 0.4 * a + 0.6 * (np.bincount(e[:, 0], a[e[:, 1]], len(a)) + np.bincount(e[:, 1], a[e[:, 0]], len(a))) / deg
        # What is folded away behind an open eye comes out when it shuts: it must not carry the fold's shade along.
        for k in ('blinkL', 'blinkR'):
            if k in p.morphs:
                m = np.linalg.norm(p.morphs[k], axis=1)
                lid = soft(0.10, 0.45, m / max(m.max(), 1e-6))
                a = a + (np.maximum(a, 0.86) - a) * lid
    elif p.mat in CLOTHS:
        a = 0.10 + 0.90 * dug_out(a, p.f)
    return a


# ---------------------------------------------------------------------------
# Regions, weights and flattening.
# ---------------------------------------------------------------------------

ARM = ('upperarm', 'armtw', 'lowerarm', 'foretw', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky')


def four(w):
    """The four strongest bones per vertex."""
    j = np.argsort(-w, 1)[:, :4]
    x = np.take_along_axis(w, j, 1)
    x[x < 0.004] = 0
    x /= np.maximum(x.sum(1, keepdims=True), 1e-9)
    j[x == 0] = 0
    return j, x


def outward(p):
    """Turns every closed piece of a part (beads, tubes, hair locks) the right way out."""
    from scipy import sparse
    from scipy.sparse.csgraph import connected_components
    n = len(p.v)
    a = np.concatenate([np.array(f) for f in p.f])
    b = np.concatenate([np.roll(np.array(f), -1) for f in p.f])
    k, lab = connected_components(sparse.coo_matrix((np.ones(len(a)), (a, b)), shape=(n, n)), directed=False)
    t, _ = GL.triangulate(p.f, p.v)
    c = np.stack([np.bincount(lab, p.v[:, i], k) for i in range(3)], 1) / np.maximum(np.bincount(lab, minlength=k), 1)[:, None]
    q = p.v[t] - c[lab[t[:, 0]]][:, None]
    vol = np.bincount(lab[t[:, 0]], np.einsum('ij,ij->i', q[:, 0], np.cross(q[:, 1], q[:, 2])), k)
    bad = vol < 0
    if bad.any():
        flip = [bad[lab[f[0]]] for f in p.f]
        p.f = [f[::-1] if x else f for f, x in zip(p.f, flip)]
        if p.fuv is not None:
            p.fuv = [f[::-1] if x else f for f, x in zip(p.fuv, flip)]
    return p


# How far each head of hair is shaded as one smooth mass (the locks keep most of their own shape).
COMB = dict(zara=0.10, ruby=0.40, brick=0.12, vik=0.20, odile=0.35, lucien=0.25)


def combed(p, t, head, much):
    """Hair normals: each lock's own roundness blended with the round shape of the whole head of hair, which
    is what makes many separate locks read as one soft mass."""
    _, inv = np.unique(np.round(p.v, 3), axis=0, return_inverse=True)
    inv = inv.ravel()
    first = np.zeros(inv.max() + 1, int)
    first[inv] = np.arange(len(inv))
    own = GL.vertex_normals(p.v[first], inv[t])[inv]
    c, r = head
    if p.name in ('beard', 'goatee', 'brows'):
        return own
    if hasattr(p, 'lay'):  # new hair knows the big form each lock lies on
        n = own * (1 - much) + p.lay * much
        return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    h = (p.v - c) / r
    out = np.stack([h[:, 0], np.clip(h[:, 1], 0, None), h[:, 2]], 1)
    m = much * (1 - 0.45 * soft(-0.5, -1.6, h[:, 1]))
    out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-6)
    n = own * (1 - m)[:, None] if np.ndim(m) else own * (1 - m)
    n = n + out * (m[:, None] if np.ndim(m) else m)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


#: How many triangles a garment may have on each body: it wears the finest of its versions that keeps to it.
ROOM = dict(jacket=13000, shirt=12000, vest=10000, gown=14000, trousers=1700, glove=7900, silk=7900, collar=2600, lapel=2600, cuff=2200, lining=1300, coat=14000, fleece=7000, scarf=2600, top=1800, square=900, patch=900, band=1300, boot=2300, strap=300)
SHARE = {'': 1.0, '.lite': 0.30, '.mini': 0.055}


def version(g, level):
    room = ROOM.get(g.name, 700) * SHARE[level]
    for k in range(len(g.simple) + 1):
        f, fuv = g.lod(k)
        if sum(len(x) - 2 for x in f) <= room:
            break
    return f, fuv, g.eased(k)


def flatten(parts, ao, joints, tint, skull, much, level=None, side=0):
    """Parts → one mesh for every material and region. What is made for one body in particular (hair, garments, cords) carries
    `level` in its name; detail.mjs picks by it and thins out only the rest."""
    pale = float(lin(tint) @ [0.3, 0.6, 0.1])  # light hair scatters light between its locks
    idx = {k: i for i, k in enumerate(joints)}
    prims = {}
    for p, sh in zip(parts, ao):
        nm = list(getattr(p, 'bones', p.names if hasattr(p, 'names') else []))
        n = len(p.v)
        w = np.zeros((n, len(joints)))
        if p.bone:
            w[:, idx[p.bone]] = 1
        else:
            for a, k in enumerate(nm):
                if k in idx:
                    w[:, idx[k]] += np.asarray(p.w)[:, a]
            w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
        arm = w[:, [i for k, i in idx.items() if k.startswith(ARM)]].sum(1)
        head = w[:, [i for k, i in idx.items() if k == 'head' or k.startswith(('eye_', 'hair', 'ear_', 'beard'))]].sum(1)
        g = getattr(p, 'garment', None)
        f, fuv, v = version(g, level) if g and level is not None else (p.f, p.fuv, p.v)
        t, tu = GL.triangulate(f, v, fuv)
        hair = p.mat in ('hair', 'hair2', 'brow')
        nc = SW.normals(g.calm_form(), g.f)[t] if g else combed(p, t, skull, much)[t] if hair else GL.corner_normals(p.v, t, HARD.get(p.mat, 3.2) if p.smooth else 0.0)
        mat, col = MERGED.get(p.mat, (p.mat, None))
        sh = np.clip(sh, 0, 1)
        if level == '.mini' and p.mat == 'trousers':  # the little figures also stand: the lap is no hollow then
            sh = np.maximum(sh, 0.66)
        if hair:  # gaps between locks stay soft
            floor = 0.40 + 0.28 * min(1.0, pale * 1.4)
            sh = floor + (1 - floor) * sh
        if p.mat in ('brow', 'lash'):  # rooted in the skin, so baked shade means nothing here
            sh = np.ones_like(sh)
        c = np.repeat(sh[:, None], 3, 1)
        if hair:  # shade, the strip's own number, how many strands wide (see hair.py)
            c = np.stack([sh * p.color[:, 0], p.color[:, 1], p.color[:, 2]], 1)
        elif p.color is not None:
            q = np.asarray(p.color, float)
            c = c * (q[:, None] if q.ndim == 1 else q)
        if col:
            c = c * lin(col)
        moved = np.zeros(n, bool)
        morphs = {}
        if p.morphs:
            base = GL.vertex_normals(p.v, t)
            for k, d in p.morphs.items():
                if np.abs(d).max() < 1e-4:
                    continue
                moved |= np.linalg.norm(d, axis=1) > 1e-4
                morphs[k] = (d, GL.vertex_normals(p.v + d, t) - base)
        tri_arm = arm[t].mean(1) > 0.5
        tri_head = ((head[t].mean(1) > 0.5) | moved[t].any(1)) & ~tri_arm
        uv = p.uv if p.uv is not None else np.zeros((n, 2))
        if p.uv is None:
            tu = np.zeros_like(tu)
        if side and (p.mat in CLOTHS or p.mat == 'trim') and not g:
            # Cords and the like have no place on the clothes' sheet; their threads are as large as anybody's. Gold cord keeps how
            # far round it a point lies.
            uv = np.stack([uv[:, 0] * (1 if p.mat == 'trim' else getattr(p, 'girth', 1.0) / side), (uv[:, 1] / side) % 1.0], 1)
        elif side and g and level != '.mini':
            c = c * [1, 1, 0]  # no blue: the shade is on the sheet (materials.ts)
        j4, w4 = four(w)
        for region, s in (('arm', tri_arm), ('head', tri_head), ('body', ~tri_arm & ~tri_head)):
            if not s.any():
                continue
            vi, ui, nn = t[s].ravel(), tu[s].ravel(), nc[s].reshape(-1, 3)
            key = np.concatenate([vi[:, None], ui[:, None], np.round(nn * 200).astype(int)], 1)
            _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
            a, u = vi[first], ui[first]
            pr = prims.setdefault((mat, region), GL.Prim(mat, region + ('' if level is None else '~' + level)))
            use = {k: (d[a], dn[a]) for k, (d, dn) in morphs.items()} if region == 'head' else {}
            tan = GL.tangents(v[a], nn[first], uv[u], inv.reshape(-1, 3)) if hair else None
            pr.add(v[a], nn[first], np.stack([uv[u][:, 0], 1 - uv[u][:, 1]], 1), c[a], j4[a], w4[a], inv.reshape(-1, 3), use, tan)
    return [p.done() for _, p in sorted(prims.items())]


# ---------------------------------------------------------------------------
# The rig the game drives.
# ---------------------------------------------------------------------------

def rig_data(body, joints):
    s = body.seat
    r3 = lambda a: [round(float(x), 4) for x in np.asarray(a).ravel()]
    P = s.P
    # Gestures were written for heads of natural size: how much bigger this one is.
    out = dict(grown=round(float(np.mean(body.spec['props'].get('head', 1.0))) / 1.02, 3), joints={k: r3(v) for k, v in joints.items()}, control={k: r3(v) for k, v in s.control.items()}, arms={}, fingers={}, springs={}, eyes={})
    for h in ('l', 'r'):
        a = s.arms[h]
        out['arms'][h] = dict(l1=round(float(a['l1']), 4), l2=round(float(a['l2']), 4), elbow=r3(a['elbow']), wrist=r3(a['wrist']))
        C_ = s.control[f'hand{h.upper()}']
        across, palm = C_ @ [1.0, 0, 0], C_ @ [0, 0, -1.0]
        centre = (P[f'hand_{h}'] + P[f'middle_01_{h}'] + P[f'ring_01_{h}']) / 3 + palm * 0.9
        rows = {}
        for f in ('thumb', 'index', 'middle', 'ring', 'pinky'):
            pts = [P[f'{f}_0{k}_{h}'] for k in (1, 2, 3)] + [s.tail[f'{f}_03_{h}']]
            ax = []
            for k in range(3):
                d = pts[k + 1] - pts[k]
                d = d / np.linalg.norm(d)
                a_ = np.cross(d, centre - pts[k]) if f == 'thumb' else across - d * across.dot(d)
                ax.append(r3(a_ / np.linalg.norm(a_)))
            rows[f] = ax
        out['fingers'][h] = rows
        c, r = body.eye_ball(h)
        out['eyes'][h] = dict(c=r3(c), r=round(float(r), 4))
    ids, w, m, _ = body.anchor(0.0, 6.74)
    out['mouth'] = r3(m)
    out['nose'] = r3(body.anchor(0.0, 6.98)[2])
    out['crown'] = r3(body.v[body.vg['body']][np.argmax(body.v[body.vg['body']][:, 1])])
    for k, sp in body.springs.items():
        out['springs'][k] = dict(parent=sp['parent'], p=r3(sp['points'][0]), L=round(float(np.linalg.norm(sp['points'][1] - sp['points'][0])), 3), k=sp['stiff'], c=sp['damp'], gain=sp.get('gain', 1.4), limit=sp.get('limit', 0.6))
    return out


def paint(name, T, base):
    """The skin and eye pictures of one person."""
    spec = C.CAST[name]
    K.bake(T, dict(spec['skin'], brows=spec['brow'], form=spec['form']), base)
    FT.eye_texture(spec['eyes'], base + '_eye.png', 512)


#: How much hair the simpler bodies have (detail.mjs picks by name).
GRADES = {'': 1.0, '.lite': 0.30, '.mini': 0.07}


#: Long hair keeps something back for the clothes.
FULL = {'lucien': 0.72}


def fur(name, body, much):
    """Hair, beard and brows."""
    rng = np.random.default_rng(7)
    parts = hair_rig(name, body, HR.build(name, body, rng, much), body.names) + [FT.brows(body, rng, much)]
    for p in parts:
        if not hasattr(p, 'bones'):
            p.bones = body.names
    return parts


#: What the clothes of a person are made with: when one of these changes they are cut and solved again.
TAILOR = ('wear_common.py', 'trims.py', 'sew.py', 'solve.py', 'cloth.py', 'parts.py', 'outfits.py', 'footwear.py')


def wardrobe(name, body, latest=False):
    """A person's clothes, laid flat on their sheet; the faces of the skin that still show; the sheet's side; their springs."""
    own = f'wear_{name}.py'
    key = name + '-' + stage.digest(body.v, body.spec['props'], files=(*TAILOR, *([own] if os.path.exists(os.path.join(HERE, own)) else [])))
    last = os.path.join(stage.CACHE, 'clothes', name + '.last')
    if latest and os.path.exists(last):
        key = open(last).read()

    def make():
        body.springs = {}
        parts, keep = OF.build(name, body, np.random.default_rng(7))
        for p in parts:
            if not hasattr(p, 'bones'):
                p.bones = body.names
            if (p.mat in MERGED or p.mat == 'trim' or p.bone) and p.mat not in ('brow', 'lash', 'copper'):
                outward(p)
        garments = [p.garment for p in parts if hasattr(p, 'garment')]
        side = SW.pattern(garments, 1.0) if garments else 0
        for p in parts:
            if hasattr(p, 'garment'):
                p.uv, p.fuv = p.garment.uv, p.garment.fuv
        return parts, body.shown(keep), side, body.springs

    out = stage.kept('clothes', key, make)
    with open(last, 'w') as f:
        f.write(key)
    return out


def export(name, T, repaint):
    t0 = time.time()
    quick = '--head' in sys.argv
    spec = C.CAST[name]
    B.reset()
    body = F.Body(spec)
    rng = np.random.default_rng(7)
    os.makedirs(WORK, exist_ok=True)
    base = os.path.join(WORK, name)
    if repaint or not os.path.exists(base + '_eye.png'):
        paint(name, T(), base)
    t1 = time.time()
    clothes, shown, side, body.springs = wardrobe(name, body, quick)
    hair = fur(name, body, FULL.get(name, 1.0))
    t2 = time.time()
    skin = F.fine_skin(body, shown, refine)
    head = [skin, FT.eyes(body), FT.lashes(body, rng), *FT.teeth(body, {(1, -1)} if name == 'brick' else ())] + hair
    for p in head:
        if not hasattr(p, 'bones'):
            p.bones = body.names
        if (p.mat in MERGED or p.mat == 'eye' or p.bone) and p.mat not in ('brow', 'lash', 'copper') and not getattr(p, 'hollow', False):
            outward(p)
    parts = head + clothes
    G_ = [p.garment for p in clothes if hasattr(p, 'garment')]
    before = os.path.join(stage.CACHE, 'clothes', name + '.shade')
    if '--flat' in sys.argv:
        ao = [np.ones(len(p.v)) * 0.9 for p in parts]
    elif quick and os.path.exists(before):
        with open(before, 'rb') as f:
            ao = shade_head(head, clothes) + pickle.load(f)
    else:
        ao = shade(parts, samples=8 if '--draft' in sys.argv else 40)
        with open(before, 'wb') as f:
            pickle.dump(ao[len(head):], f)
        if G_:
            picture, _ = BK.sheet(G_, [a for p, a in zip(clothes, ao[len(head):]) if hasattr(p, 'garment')], 1024 if '--draft' in sys.argv else 2048)
            Image.fromarray(picture).save(base + '_cloth.png')
    t3 = time.time()
    joints = {k: body.seat.P[k] for k in body.seat.order if k in body.names or k in ('pelvis',)}
    for h in ('l', 'r'):
        joints[f'eye_{h}'] = body.eye_ball(h)[0]
    for k, sp in body.springs.items():
        joints[k] = sp['points'][0]
    hd = HR.Head(body)
    skull = (np.asarray(hd.c, float), float(hd.r))
    say = lambda ps, sh, level=None: flatten(ps, sh, joints, HR.COLORS[name][0], skull, COMB[name], level, side)
    is_cloth = lambda p: hasattr(p, 'garment') or hasattr(p, 'lod')
    shade_of = dict(zip(map(id, parts), ao))
    is_hair = lambda p: p.mat in ('hair', 'hair2', 'brow')
    rest = [p for p in parts if not is_cloth(p) and not is_hair(p)]
    prims = say(rest, [shade_of[id(p)] for p in rest])
    # Hair cannot be thinned out by a machine without fraying, nor cloth without its edges going ragged: every body gets its own.
    for level, much in GRADES.items():
        own = [p for p in (fur(name, body, much) if level else hair) if is_hair(p)]
        prims += say(own, shade_head(own, [skin, *clothes], samples=8) if level else [shade_of[id(p)] for p in own], level)
        cloth = [(p, p.lod.get(level, p) if hasattr(p, 'lod') else p) for p in clothes if is_cloth(p)]
        prims += say([q for _, q in cloth], [shade_of[id(p)] if q is p else nearby(p, shade_of[id(p)], q) for p, q in cloth], level)
    GL.write(base + '.glb', prims, joints)
    with open(base + '_rig.json', 'w') as f:
        json.dump(dict(id=name, ways=C.WAYS[name], hair=HR.COLORS[name], skin=spec['skin']['skin'], brow=spec['brow']['color'], **({'cloth': dict(side=round(float(side), 2), scale={g.mat: g.scale for g in G_ if g.scale != 1})} if G_ else {}), **rig_data(body, joints)), f)
    print(f'{name}: paint {t1 - t0:.0f}s dress {t2 - t1:.0f}s shade {t3 - t2:.0f}s write {time.time() - t3:.0f}s;', sum(len(p.t) for p in prims), 'triangles,', sum(p.count for p in prims), 'vertices,', len(prims), 'draws')
    for p in prims:
        print('   ', f'{p.mat}@{p.region}', len(p.t), sorted(p.m) if p.m else '')


def join_rigs():
    # Whoever was not built this time keeps what they had.
    path = os.path.join(GAME, 'rigs.json')
    out = json.load(open(path)) if os.path.exists(path) else {}
    for n, tok in TOKEN.items():
        f = os.path.join(WORK, n + '_rig.json')
        if os.path.exists(f):
            out[tok] = json.load(open(f))
        out[tok]['ways'] = C.WAYS[n]
    os.makedirs(GAME, exist_ok=True)
    with open(os.path.join(GAME, 'rigs.json'), 'w') as f:
        json.dump(out, f, separators=(',', ':'))


if __name__ == '__main__':
    who = [a for a in sys.argv[1:] if not a.startswith('--')] or list(C.CAST)
    texels = []

    def T():
        if not texels:
            texels.append(K.Texels(1024 if '--small' in sys.argv else 2048))
        return texels[0]

    for n in who:
        export(n, T, '--repaint' in sys.argv)
    if '--no-join' not in sys.argv:
        join_rigs()
