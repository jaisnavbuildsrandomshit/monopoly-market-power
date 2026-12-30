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


def relax(v, mask, rounds, k=0.6):
    """Smooths the skin where the mask says so: every point drifts toward the average of its neighbours."""
    from headfit import neighbours
    on = np.zeros(len(v), bool)
    on[H.vertex_groups()['body']] = True
    w = (mask * on * k)[:, None]
    v = v.copy()
    for _ in range(rounds):
        v += w * (neighbours() @ v - v)
    return v
