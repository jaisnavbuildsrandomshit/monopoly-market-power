"""Measures each finished head so hats, glasses and necklaces fit: writes game/src/assets/characters/fit.json.

Everything is relative to the head bone's joint in the bind pose, in game units (x right, y up, −z forward).
"""
import json
import os
import sys

import numpy as np

import bpy  # noqa: F401  (makes mathutils importable)
import cast as C
import face as F
import hair as HR

OUT = os.path.join(os.path.dirname(__file__), '../../game/src/assets/characters/fit.json')


def measure(name):
    body = F.Body(C.CAST[name])
    o = body.seat.P['head']
    n, v = body.neutral, body.v
    rel = lambda p: [round(float(x), 2) for x in (np.asarray(p) - o)]
    eye = {s: body.eye_ball(s) for s in 'lr'}
    at = lambda x, y: body.anchor(x, y)[2]
    skin = body.vg['body']
    head = skin[(n[skin][:, 1] > 6.9) & (np.abs(n[skin][:, 0]) < 0.95)]
    q = v[head]
    hd = HR.Head(body, np.random.default_rng(1))
    ears = {}
    for s, k in (('l', 1), ('r', -1)):
        i = skin[np.argsort(np.linalg.norm(n[skin] - [k * 0.80, 7.14, 0.32], axis=1))[:6]]
        ears[s] = v[i].mean(0)
    ring = skin[(np.abs(n[skin][:, 1] - 6.12) < 0.09) & (np.abs(n[skin][:, 0]) < 0.75) & (np.abs(n[skin][:, 2] - 0.2) < 0.9)]
    neck = v[ring]
    nc = (neck.min(0) + neck.max(0)) / 2
    brow = at(0.0, 7.62)
    return {
        'headCenter': rel(hd.c), 'headRadius': round(float(hd.r), 2), 'crown': rel([0, q[:, 1].max(), hd.c[2]]),
        'width': round(float(np.ptp(q[np.abs(q[:, 1] - hd.c[1]) < 1.0][:, 0])), 2), 'depth': round(float(np.ptp(q[:, 2])), 2),
        'eyeL': rel(eye['l'][0]), 'eyeR': rel(eye['r'][0]), 'eyeRadius': round(float((eye['l'][1] + eye['r'][1]) / 2), 2),
        'noseBridge': rel(at(0.0, 7.26)), 'noseTip': rel(at(0.0, 6.95)), 'mouth': rel(at(0.0, 6.745)), 'chin': rel(at(0.0, 6.52)),
        'forehead': rel(brow), 'hairline': rel(at(0.0, 7.95)), 'earL': rel(ears['l']), 'earR': rel(ears['r']),
        'neckCenter': rel(nc), 'neckRadiusX': round(float(np.ptp(neck[:, 0]) / 2), 2), 'neckRadiusZ': round(float(np.ptp(neck[:, 2]) / 2), 2),
    }


if __name__ == '__main__':
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    names = sys.argv[1:] or list(C.CAST)
    TOKEN = dict(vivienne='diamond', jet='rocket', lou='bars', ida='gear', agatha='piggy', percival='crown')
    data = {TOKEN[k]: measure(k) for k in names}
    json.dump(data, open(OUT, 'w'), indent=1)
    print(json.dumps(data['diamond']) if 'diamond' in data else 'ok')
