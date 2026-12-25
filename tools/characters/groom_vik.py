"""Vik's hair: thick springy waves that stand up and back as if the lightning had only just left; dark, paler at the tips."""
import numpy as np

from locks import Tress, dress, onto, soft, tuft, unit
from parts import spline

# Where each tuft grows (degrees round from the front, degrees down from the crown), how long and how thick it is, and which way
# it goes: up, back, out. The big ones first; the hand that drew them was in no hurry to be fair.
TUFTS = [
    # along the forehead, thrown up and back
    (4, 50, 0.98, 0.205, (0.80, -0.42, 0.08), 1), (-22, 50, 0.92, 0.195, (0.82, -0.34, 0.28), -1), (30, 51, 0.94, 0.195, (0.76, -0.38, 0.32), 1),
    (-47, 53, 0.86, 0.185, (0.70, -0.40, 0.52), 1), (55, 54, 0.86, 0.185, (0.66, -0.44, 0.54), -1),
    # the temples and over the ears
    (-72, 60, 0.78, 0.170, (0.52, -0.52, 0.72), -1), (78, 61, 0.78, 0.170, (0.50, -0.54, 0.72), 1), (-98, 66, 0.68, 0.160, (0.34, -0.66, 0.72), 1), (103, 67, 0.68, 0.160, (0.34, -0.66, 0.72), -1),
    # the top
    (-8, 27, 1.10, 0.215, (0.95, -0.46, -0.10), -1), (40, 30, 1.06, 0.205, (0.90, -0.48, 0.24), 1), (-42, 30, 1.04, 0.205, (0.90, -0.44, 0.28), 1),
    (-85, 34, 0.96, 0.195, (0.80, -0.56, 0.46), -1), (88, 35, 0.98, 0.195, (0.78, -0.58, 0.46), 1), (180, 8, 1.10, 0.215, (0.90, -0.66, 0.0), 1), (20, 8, 1.12, 0.200, (0.98, -0.40, 0.10), -1),
    # the back
    (160, 36, 0.96, 0.200, (0.62, -0.88, 0.14), -1), (-158, 36, 0.96, 0.200, (0.62, -0.88, 0.14), 1), (-125, 48, 0.88, 0.185, (0.46, -0.80, 0.50), 1), (128, 48, 0.88, 0.185, (0.46, -0.80, 0.50), -1),
    (180, 58, 0.84, 0.195, (0.28, -1.0, 0.0), 1), (-148, 68, 0.72, 0.175, (0.10, -0.92, 0.36), -1), (150, 68, 0.72, 0.175, (0.10, -0.92, 0.36), 1),
    (-122, 84, 0.52, 0.145, (-0.05, -0.72, 0.52), 1), (124, 84, 0.52, 0.145, (-0.05, -0.72, 0.52), -1), (165, 90, 0.52, 0.155, (-0.22, -0.95, 0.05), 1), (-165, 92, 0.50, 0.155, (-0.24, -0.95, 0.05), -1),
    # short ones that fell out of line
    (17, 60, 0.50, 0.080, (0.55, 0.26, 0.25), 1), (-12, 60, 0.42, 0.072, (0.62, 0.26, -0.15), -1), (-60, 62, 0.44, 0.075, (0.35, 0.10, 0.80), 1),
]


def build(body, rng, grade=1.0):
    head = body.design
    skull = lambda p: head.masses(np.concatenate([np.abs(p[..., :1]), p[..., 1:]], -1))
    hair = Tress()
    c = np.array([0, 7.55, 0.42])
    # A close cap under it all.
    a, b = np.meshgrid(np.linspace(-np.pi, np.pi, 33 if grade > 0.6 else 17), np.linspace(0.02, 1, 12 if grade > 0.6 else 7))
    low = np.radians(np.interp(np.degrees(np.abs(a)), [0, 30, 52, 66, 84, 100, 130, 180], [58, 58, 64, 78, 84, 96, 112, 118])) * b
    d = np.stack([np.sin(low) * np.sin(a), np.cos(low), np.sin(low) * np.cos(a)], -1)
    P, N = onto(skull, c + d * 1.0, 0.0, 20)
    P = P + N * (0.045 * soft(1.0, 0.75, b) - 0.02 * soft(0.9, 1.0, b))[..., None]
    hair.skin(P, N, 0.40, 60, reach=0.3)
    for k, (turn, down, long, thick, way, bend) in enumerate(TUFTS):
        if grade < 0.2 and long < 0.6:
            continue
        s, e = np.radians(turn + rng.uniform(-3, 3)), np.radians(down)
        d = np.array([np.sin(e) * np.sin(s), np.cos(e), np.sin(e) * np.cos(s)])
        p, n = onto(skull, (c + d * 1.0)[None], 0.0, 20)
        p, n = p[0], n[0]
        out = unit(np.array([np.sin(s), 0, np.cos(s)]))
        go = unit(np.array([0, 1.0, 0]) * way[0] + np.array([0, 0, 1.0]) * way[1] + unit(np.array([np.sin(s), 0, 0.0001])) * abs(way[2]) + 0.25 * n)
        side = unit(np.cross(go, n + 1e-3)) * bend
        up = unit(np.cross(side, go))
        # An S: away from the head, over, and its tip flicks back.
        w = rng.uniform(0.85, 1.15)
        pts = [p - n * 0.10, p + n * 0.08 + go * 0.12 * long, p + n * 0.10 + go * 0.38 * long + side * 0.095 * w, p + n * 0.05 + go * 0.66 * long + side * 0.010 * w, p + go * 0.90 * long - side * 0.100 * w + up * 0.02, p + go * 1.05 * long - side * 0.075 * w + up * 0.07]
        C = spline(np.array(pts), 20)
        r = lambda t, R=thick: R * (0.80 + 0.20 * soft(0.0, 0.20, t)) * (1 - 0.97 * soft(0.34, 1.0, t) ** 1.25) + 0.004
        f = tuft(C, r, 0.72, out)
        dress(hair, f, rng, grade, lambda t, R=thick: R * 0.42 * (1 - 0.55 * soft(0.4, 1.0, t)), broad=10, medium=10, fine=7, stray=2, steps=11, lift=0.0, shade=(0.46, 1.0), ends=0.16, rows=9, columns=9, arch=0.42, wander=0.03, open_=True, tip=0.40)
    return [hair.part(body, 'hair')]


def scalp(P):
    """How far above the hairline a point of the head lies."""
    turn = np.degrees(np.arctan2(np.abs(P[:, 0]), P[:, 2] - 0.35))
    return P[:, 1] - np.interp(turn, [0, 14, 30, 44, 56, 70, 84, 104, 138, 180], [7.99, 8.03, 8.06, 7.92, 7.66, 7.38, 7.12, 7.02, 6.72, 6.62])
