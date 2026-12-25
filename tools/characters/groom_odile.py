"""Odile's hair: silver-white, one great wave from the forehead that swings up, over and back into a smooth roll on top; the
sides swept back into a second, upright roll behind; five pearl pins."""
import numpy as np

import headform as HF
from locks import Sheet, Tress, dress, onto, soft, taper, unit
from parts import Part, ellipsoid

#: The front, from her right temple to her left: up and forward, over the crest, a dip, and on to the roll.
FRONT = [
    [(-0.615, 7.70, 0.83), (-0.735, 7.86, 0.74), (-0.790, 8.06, 0.50), (-0.700, 8.24, 0.20), (-0.500, 8.42, -0.08), (-0.300, 8.55, -0.26)],
    [(-0.500, 7.86, 1.04), (-0.655, 8.06, 1.02), (-0.740, 8.30, 0.78), (-0.640, 8.42, 0.42), (-0.440, 8.56, 0.08), (-0.240, 8.68, -0.18)],
    [(-0.270, 7.98, 1.19), (-0.420, 8.24, 1.26), (-0.520, 8.52, 1.04), (-0.400, 8.60, 0.62), (-0.240, 8.68, 0.22), (-0.120, 8.77, -0.12)],
    [(0.000, 8.03, 1.24), (-0.080, 8.34, 1.36), (-0.170, 8.68, 1.18), (-0.080, 8.72, 0.72), (0.000, 8.74, 0.28), (0.020, 8.81, -0.10)],
    [(0.270, 7.98, 1.19), (0.270, 8.30, 1.32), (0.200, 8.66, 1.18), (0.240, 8.74, 0.74), (0.240, 8.74, 0.28), (0.160, 8.80, -0.10)],
    [(0.500, 7.86, 1.04), (0.600, 8.14, 1.10), (0.590, 8.48, 0.94), (0.550, 8.60, 0.54), (0.430, 8.66, 0.16), (0.260, 8.72, -0.16)],
    [(0.615, 7.70, 0.83), (0.760, 7.92, 0.78), (0.830, 8.18, 0.54), (0.740, 8.36, 0.20), (0.530, 8.48, -0.08), (0.300, 8.57, -0.26)],
]
#: One side, from the temple over the ear to the nape, back to the middle of the head.
SIDE = [
    [(0.550, 7.88, 0.94), (0.715, 8.10, 0.70), (0.735, 8.36, 0.28), (0.600, 8.52, -0.08), (0.340, 8.60, -0.34), (0.080, 8.60, -0.46)],
    [(0.625, 7.70, 0.82), (0.765, 7.82, 0.60), (0.810, 8.00, 0.22), (0.670, 8.16, -0.18), (0.385, 8.28, -0.50), (0.070, 8.32, -0.62)],
    [(0.690, 7.52, 0.72), (0.785, 7.62, 0.48), (0.815, 7.78, 0.10), (0.650, 7.94, -0.28), (0.360, 8.06, -0.58), (0.060, 8.10, -0.70)],
    [(0.715, 7.33, 0.50), (0.775, 7.42, 0.26), (0.750, 7.58, -0.06), (0.570, 7.74, -0.38), (0.300, 7.84, -0.62), (0.040, 7.88, -0.74)],
    [(0.640, 7.02, 0.14), (0.665, 7.18, -0.04), (0.600, 7.36, -0.26), (0.430, 7.52, -0.50), (0.220, 7.60, -0.67), (0.030, 7.62, -0.75)],
    [(0.400, 6.70, -0.10), (0.420, 6.88, -0.26), (0.370, 7.08, -0.44), (0.260, 7.24, -0.60), (0.130, 7.32, -0.70), (0.020, 7.34, -0.75)],
    [(0.000, 6.56, -0.22), (0.020, 6.72, -0.36), (0.030, 6.90, -0.52), (0.030, 7.04, -0.63), (0.020, 7.12, -0.69), (0.010, 7.16, -0.72)],
]


_FRONT = Sheet(FRONT)
#: The hairline: its height by direction (degrees from the front).
LINE = HF.curve([0, 18, 36, 52, 62, 78, 108, 138, 180], [8.045, 8.00, 7.88, 7.72, 7.54, 7.34, 7.03, 6.71, 6.57])


def roll(axis, radius, a0, a1, across, up, n=9):
    """Hair wound round an axis: guide lines are arcs, from the angle a0 to a1; `radius` by place along the axis."""
    axis = np.asarray(axis, float)
    across, up = np.asarray(across, float), np.asarray(up, float)
    a = np.radians(np.linspace(a0, a1, n))
    return [[tuple(p + (across * np.cos(x) + up * np.sin(x)) * r * (1 - 0.22 * k / n)) for k, x in enumerate(a)] for p, r in zip(axis, radius)]


def swell(q, t, lift):
    """The great wave: the front sheet swings to her right and back to her left on its way, and rises and dips with it; ridge and
    valley run slantwise across, so that the S shows from in front."""
    q, t = np.broadcast_arrays(np.asarray(q, float), np.asarray(t, float))
    calm = soft(0.02, 0.22, t) * soft(1.0, 0.80, t)
    edge = soft(0.0, 0.18, q) * soft(1.0, 0.82, q)
    ph = 2 * np.pi * (1.30 * t + 0.42 * q)
    return _FRONT.at(q - 0.128 * np.sin(ph - 0.3) * calm * edge, t, lift + 0.082 * np.sin(ph + 1.25) * calm * (0.35 + 0.65 * edge))


def first_hairs(hair, skull, rng, grade):
    """The hairline is no edge: short fine hairs grow out of the skin just before it and lie back into the wave."""
    n = int(420 * min(1, grade)) if grade > 0.2 else 0
    if not n:
        return
    turn = np.radians(rng.uniform(-104, 104, n))
    y = LINE(np.degrees(np.abs(turn))) + 0.050 - 0.085 * rng.random(n) ** 1.8
    guess = np.stack([0.75 * np.sin(turn), y, 0.35 + 0.85 * np.cos(turn)], 1)
    root, up = onto(skull, guess, 0.0, 24)
    # Up and back, and in the direction the wave sets out.
    go = unit(np.stack([0.25 * np.sin(turn) - 0.30 * np.cos(turn) ** 2, np.cos(turn * 0.72), -0.55 * np.abs(np.sin(turn)) - 0.10], 1) + 0.12 * rng.normal(0, 1, (n, 3)))
    t = np.linspace(0, 1, 5)
    long = rng.uniform(0.13, 0.26, n)[:, None, None]
    P = root[:, None] + go[:, None] * (t[:, None] * long)
    Q, N = onto(skull, P, 0.003 + 0.055 * t ** 1.4, 10)
    Q[:, 0] = root - up * 0.008
    hair.locks(Q, N, rng.uniform(0.0022, 0.0048, (n, 1)) * min(2.2, grade ** -0.6) * taper(t, 0.5, 0.5, 0.05, 0.12), rng, 0.4, 3, shade=0.72 + 0.28 * t, strands=2)


def build(body, rng, grade=1.0):
    head = body.design
    skull = lambda p: head.masses(np.concatenate([np.abs(p[..., :1]), p[..., 1:]], -1))
    hair = Tress()
    # A bed under it all.
    c = np.array([0, 7.55, 0.42])
    a, b = np.meshgrid(np.linspace(-np.pi, np.pi, 33 if grade > 0.6 else 17), np.linspace(0.02, 1, 12 if grade > 0.6 else 7))
    low = np.radians(np.interp(np.degrees(np.abs(a)), [0, 30, 52, 66, 84, 100, 130, 180], [54, 54, 60, 74, 82, 98, 118, 128])) * b
    d = np.stack([np.sin(low) * np.sin(a), np.cos(low), np.sin(low) * np.cos(a)], -1)
    P, N = onto(skull, c + d, 0.0, 20)
    hair.skin(P + N * (0.060 * soft(1.0, 0.75, b) - 0.02 * soft(0.9, 1.0, b))[..., None], N, 0.62, 60)

    flat = lambda t: 0.048 + 0.020 * np.sin(np.pi * np.clip(t, 0, 1))
    form = lambda g, **kw: dress(hair, Sheet(g).at if 'field' not in kw else kw.pop('field'), rng, grade, flat, **{**dict(shade=(0.80, 1.0), ends=0.03, thick=0.05, arch=0.16), **kw})
    for s in (-1, 1):
        g = [[(x * s, y, z) for x, y, z in q] for q in SIDE]
        form(g if s > 0 else g[::-1], broad=24, medium=34, fine=30, stray=7, steps=15, rows=13, columns=22)
    # The upright roll behind: her left side wrapped over the right.
    y = np.linspace(7.06, 8.56, 9)
    axis = np.stack([0.035 + 0 * y, y, -0.655 + 0.16 * np.clip((y - 7.6) / 0.9, 0, 1) ** 2 + 0.10 * np.clip((7.5 - y) / 0.4, 0, 1)], 1)
    form(roll(axis, 0.160 * np.sin(np.pi * np.linspace(0.02, 0.96, 9)) ** 0.45 + 0.012, 40, -235, (1, 0, 0), (0, 0, 1)), rooted=False, broad=15, medium=16, fine=10, stray=2, steps=13, rows=13, columns=14, thick=0.03)
    form(None, field=swell, broad=30, medium=42, fine=34, stray=8, steps=25, rows=22, columns=34, shade=(0.78, 1.0), starts=0.05)
    first_hairs(hair, skull, rng, grade)
    # The roll on top takes up the wave's ends.
    x = np.linspace(-0.40, 0.42, 9)
    axis = np.stack([x, 8.735 - 0.32 * np.abs(x) ** 1.7, -0.20 - 0.10 * np.abs(x)], 1)
    form(roll(axis, 0.165 * np.sin(np.pi * np.linspace(0.015, 0.985, 9)) ** 0.45 + 0.008, 165, -130, (0, 0, -1), (0, 1, 0)), rooted=False, broad=17, medium=20, fine=12, stray=3, steps=14, rows=14, columns=16, thick=0.03)
    parts = [hair.part(body, 'hair')]

    # Pearl pins: four in the dip of the wave, one below the roll.
    q, t = np.array([0.30, 0.43, 0.56, 0.69, 0.86]), np.array([0.62, 0.60, 0.59, 0.62, 0.66])
    P, N = swell(q, t, 0.052)
    for p, r in zip(P, (0.030, 0.037, 0.042, 0.037, 0.030)):
        v, f, uv = ellipsoid(p, (r, r, r), 14 if grade > 0.6 else 7, 9 if grade > 0.6 else 5)
        parts.append(Part('pin', body.to_game(v), f, 'pearl', uv, bone='head'))
    return parts


def shadow(P):
    """The soft shade under the front of the wave."""
    d = P[:, 1] - np.interp(np.abs(P[:, 0]), [0, 0.27, 0.50, 0.62, 0.70], [8.03, 7.98, 7.86, 7.70, 7.45])
    return soft(-0.16, 0.02, d) * soft(0.3, 0.6, P[:, 2]) * 0.7


def scalp(P):
    """How far above the hairline a point of the head lies."""
    turn = np.degrees(np.arctan2(np.abs(P[:, 0]), P[:, 2] - 0.35))
    return P[:, 1] - LINE(turn)
