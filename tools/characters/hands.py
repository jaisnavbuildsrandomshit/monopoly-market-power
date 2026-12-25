"""Hands: the base mesh's bones, drawn the way an animator would. Works on the standing shape (decimetres), helper points included."""
import numpy as np

import human as H

FINGERS = ('thumb', 'index', 'middle', 'ring', 'pinky')
# How thick a finger is from knuckle to tip, how much longer than life, and the same for the thumb.
KINDS = dict(
    slender=dict(taper=[1.00, 0.95, 0.90, 0.88, 0.80, 0.70], thumb=[1.0, 0.98, 0.94, 0.95, 0.86, 0.74], long=1.10, palm=0.97, knuckle=0.0),
    long=dict(taper=[1.00, 0.94, 0.95, 0.88, 0.90, 0.80], thumb=[1.0, 0.96, 0.98, 0.92, 0.90, 0.80], long=1.16, palm=0.95, knuckle=0.030),
    fine=dict(taper=[1.02, 0.99, 0.97, 0.94, 0.90, 0.80], thumb=[1.0, 1.0, 0.98, 0.98, 0.92, 0.82], long=1.06, palm=1.0, knuckle=0.012),
    mitts=dict(taper=[1.12, 1.14, 1.12, 1.12, 1.10, 1.04], thumb=[1.08, 1.14, 1.12, 1.14, 1.12, 1.04], long=0.98, palm=1.08, knuckle=0.020),
)


def shape(kind):
    """A function for cast.py's `sculpt`."""
    k = KINDS[kind]

    def go(v):
        names, w = H.rig_weights()
        J = H.joints(v)
        out = v.copy()
        for s in ('l', 'r'):
            for f in FINGERS:
                ids = [names.index(f'{f}_0{i}_{s}') for i in (1, 2, 3)]
                near = w[:, ids].sum(1)
                on = np.nonzero(near > 0.02)[0]
                P = np.array([J[f'{f}_01_{s}'][0], J[f'{f}_02_{s}'][0], J[f'{f}_03_{s}'][0], J[f'{f}_03_{s}'][1]])
                seg = np.diff(P, axis=0)
                L = np.linalg.norm(seg, axis=1)
                at = np.r_[0, np.cumsum(L)]
                x = v[on]
                best, foot, t = np.full(len(on), 1e9), np.zeros((len(on), 3)), np.zeros(len(on))
                for i in range(3):
                    u = np.clip((x - P[i]) @ seg[i] / (L[i] ** 2), 0 if i else -0.6, 1 if i < 2 else 1.4)
                    q = P[i] + u[:, None] * seg[i]
                    d = np.linalg.norm(x - q, axis=1)
                    m = d < best
                    best[m], foot[m], t[m] = d[m], q[m], (at[i] + u[m] * L[i]) / at[-1]
                prof = np.interp(t, np.linspace(0, 1, 6), k['thumb' if f == 'thumb' else 'taper'])
                # Joints stand out a little where bones meet.
                bump = sum(np.exp(-((t - at[i] / at[-1]) / 0.07) ** 2) for i in (1, 2)) * k['knuckle']
                stretch = (foot - P[0]) * (k['long'] - 1) * np.clip(t, 0, 1)[:, None] ** 0.5
                new = foot + stretch + (x - foot) * (prof + bump)[:, None]
                out[on] += (new - x) * near[on, None]
            # The palm.
            h = names.index(f'hand_{s}')
            on = np.nonzero(w[:, h] > 0.02)[0]
            a, b = J[f'hand_{s}'][0], J[f'middle_01_{s}'][0]
            d = (b - a) / np.linalg.norm(b - a)
            u = (v[on] - a) @ d / np.linalg.norm(b - a)
            q = a + np.outer(u * np.linalg.norm(b - a), d)
            m = np.clip(u / 0.5, 0, 1) * w[on, h]
            out[on] += (v[on] - q) * ((k['palm'] - 1) * m)[:, None]
        return out

    return go
