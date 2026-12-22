"""The human base: MakeHuman's CC0 mesh (hm08), shape targets, rig and skin weights, in plain numpy.

Everything read here is CC0 data from https://github.com/makehumancommunity/mpfb2 (src/mpfb/data).
Point MPFB_DATA at that folder. Coordinates stay MakeHuman's: decimetres, y up, facing +z.
"""
import gzip
import itertools
import json
import os
from functools import lru_cache

import numpy as np

DATA = os.environ.get('MPFB_DATA', '/home/user/makehumancommunity/mpfb2/src/mpfb/data')
TARGETS = os.path.join(DATA, 'targets')


@lru_cache(None)
def base_mesh():
    verts, uvs, faces, face_uvs, groups = [], [], [], [], []
    g = None
    with open(os.path.join(DATA, '3dobjs/base.obj')) as f:
        for line in f:
            if line.startswith('v '):
                verts.append([float(x) for x in line.split()[1:4]])
            elif line.startswith('vt '):
                uvs.append([float(x) for x in line.split()[1:3]])
            elif line.startswith('g '):
                g = line.split()[1]
            elif line.startswith('f '):
                parts = [p.split('/') for p in line.split()[1:]]
                faces.append([int(p[0]) - 1 for p in parts])
                face_uvs.append([int(p[1]) - 1 for p in parts])
                groups.append(g)
    return np.array(verts), np.array(uvs), faces, face_uvs, np.array(groups)


@lru_cache(None)
def vertex_groups():
    raw = json.load(open(os.path.join(DATA, 'mesh_metadata/basemesh_vertex_groups.json')))
    return {k: np.concatenate([np.arange(a, b + 1) for a, b in v]) if v else np.array([], int) for k, v in raw.items()}


@lru_cache(None)
def target(name):
    path = os.path.join(TARGETS, name + '.target.gz')
    idx, off = [], []
    with gzip.open(path, 'rt') as f:
        for line in f:
            if line.startswith('#') or not line.strip():
                continue
            p = line.split()
            idx.append(int(p[0]))
            off.append([float(p[1]), float(p[2]), float(p[3])])
    return np.array(idx, int), np.array(off, float).reshape(-1, 3)


_MACRO = json.load(open(os.path.join(TARGETS, 'macrodetails/macro.json')))


def _parts(key, value):
    for p in _MACRO['macrotargets'][key]['parts']:
        if p['lowest'] <= value <= p['highest']:
            hi = min(1.0, max(0.0, (value - p['lowest']) / (p['highest'] - p['lowest'])))
            return [(p['low'], 1 - hi), (p['high'], hi)]
    return [('', 1.0)]  # the neutral gap in the middle of height and proportions


def macro_targets(gender=0.5, age=0.5, muscle=0.5, weight=0.5, proportions=0.5, height=0.5, cupsize=0.5, firmness=0.5, race=None):
    race = race or {'caucasian': 1.0}
    v = dict(gender=gender, age=age, muscle=muscle, weight=weight, proportions=proportions, height=height, cupsize=cupsize, firmness=firmness)
    parts = {k: _parts(k, x) for k, x in v.items()}
    parts['race'] = list(race.items())
    combos = {
        'macrodetails/': ['race', 'gender', 'age'],
        'macrodetails/universal-': ['gender', 'age', 'muscle', 'weight'],
        'macrodetails/proportions/': ['gender', 'age', 'muscle', 'weight', 'proportions'],
        'macrodetails/height/': ['gender', 'age', 'muscle', 'weight', 'height'],
        'breast/': ['gender', 'age', 'muscle', 'weight', 'cupsize', 'firmness'],
    }
    out = []
    for prefix, keys in combos.items():
        for combo in itertools.product(*[parts[k] for k in keys]):
            names = [c[0] for c in combo]
            w = float(np.prod([c[1] for c in combo]))
            if w < 1e-4 or '' in names:
                continue
            name = prefix + '-'.join(names)
            if os.path.exists(os.path.join(TARGETS, name + '.target.gz')):
                out.append((name, w))
    return out


def shape(macro, details=()):
    """Vertices for macro settings plus detail targets given as (name, weight); weights may go past 1."""
    v = base_mesh()[0].copy()
    for name, w in list(macro_targets(**macro)) + list(details):
        i, off = target(name)
        v[i] += off * w
    return v


def expression_delta(unit, race='caucasian'):
    d = np.zeros((len(base_mesh()[0]), 3))
    i, off = target(f'expression/units/{race}/{unit}')
    d[i] = off
    return d


@lru_cache(None)
def rig():
    r = json.load(open(os.path.join(DATA, 'rigs/standard/rig.game_engine.json')))
    return r.get('bones', r)


@lru_cache(None)
def rig_weights():
    """Dense vertex × bone weights for the whole base mesh, helpers included."""
    raw = json.load(open(os.path.join(DATA, 'rigs/standard/weights.game_engine.json')))['weights']
    names = list(rig().keys())
    w = np.zeros((len(base_mesh()[0]), len(names)))
    for b, pairs in raw.items():
        j = names.index(b)
        for i, x in pairs:
            w[i, j] += x
    s = w.sum(1, keepdims=True)
    return names, np.divide(w, s, out=np.zeros_like(w), where=s > 0)


def joints(verts):
    """World position of each bone's head and tail for a given shape."""
    vg = vertex_groups()
    out = {}
    for name, b in rig().items():
        pos = []
        for end in ('head', 'tail'):
            e = b[end]
            if e.get('strategy') == 'CUBE':
                pos.append(verts[vg[e['cube_name']]].mean(0))
            elif e.get('strategy') == 'VERTEX':
                pos.append(verts[e['vertex_index']])
            elif e.get('strategy') == 'MEAN':
                pos.append(verts[e['vertex_indices']].mean(0))
            else:
                d = e['default_position']
                pos.append(np.array([d[0], d[2], -d[1]]) * 10)
        out[name] = (pos[0], pos[1])
    return out


@lru_cache(None)
def lid_line(side='l', upper=True):
    """The lash strip's root and tip edges as vertex indices, ordered from the inner corner outward."""
    v, _, faces, _, g = base_mesh()
    name = f"helper-{side}-eyelashes-{'2' if upper else '1'}"
    fs = [faces[i] for i in range(len(faces)) if g[i] == name]
    edges, uses = {}, {}
    for f in fs:
        for a, b in zip(f, (*f[1:], f[0])):
            edges[frozenset((a, b))] = edges.get(frozenset((a, b)), 0) + 1
        for a in f:
            uses[a] = uses.get(a, 0) + 1
    nxt = {}
    for e, n in edges.items():
        if n == 1:
            a, b = tuple(e)
            nxt.setdefault(a, []).append(b)
            nxt.setdefault(b, []).append(a)
    start = next(k for k, n in uses.items() if n == 1)
    loop, prev, cur = [start], None, start
    while True:
        step = [k for k in nxt[cur] if k != prev][0]
        if step == start:
            break
        loop.append(step)
        prev, cur = cur, step
    corners = [i for i, k in enumerate(loop) if uses[k] == 1]
    sides = []
    for a, b in zip(corners, (*corners[1:], corners[0] + len(loop))):
        sides.append([loop[i % len(loop)] for i in range(a, b + 1)])
    eye = v[vertex_groups()[f'helper-{side}-eye']]
    c = (eye.min(0) + eye.max(0)) / 2
    long = sorted(sides, key=len)[-2:]
    long.sort(key=lambda s: np.linalg.norm(v[s] - c, axis=1).mean())
    out = []
    for s in long:
        out.append(np.array(s if abs(v[s[0]][0]) < abs(v[s[-1]][0]) else s[::-1]))
    return out[0], out[1]
