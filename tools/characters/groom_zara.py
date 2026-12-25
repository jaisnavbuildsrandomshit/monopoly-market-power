"""Zara's crest: soft twisted locks, rooted along the top of her head and swept over to her right, platinum with dark roots; the
sides are cropped close (complexion.py paints them)."""
import numpy as np

import headform as HF
from locks import Tress, onto, ropes, soft, spread, unit


def build(body, rng, grade=1.0):
    head = body.design
    skull = lambda p: head.masses(np.concatenate([np.abs(p[..., :1]), p[..., 1:]], -1))
    hair = Tress()
    # What the locks grow out of: a low dark bed on top of the head, so that no skin shows between their roots.
    x, z = np.meshgrid(np.linspace(-0.47, 0.44, 15 if grade > 0.6 else 8), np.linspace(1.16, -0.44, 15 if grade > 0.6 else 8))
    out = np.maximum(np.abs(x + 0.015) / 0.455, np.abs(z - 0.36) / 0.80)
    P, N = onto(skull, np.stack([x, np.full_like(x, 8.45), z], -1), 0.0, 24)
    P = P + N * (0.040 * soft(1.0, 0.55, out) - 0.030 * soft(0.80, 1.0, out))[..., None]
    hair.skin(P, N, 0.5, 60, reach=0.1)

    m = 15 if grade > 0.6 else 9 if grade > 0.2 else 6
    t = np.linspace(0, 1, m)
    C = np.array([0, 7.62])
    for layer, (count, x0, high, end, size) in enumerate((
            (17, -0.33, 0.085, 82, 0.060), (17, -0.15, 0.155, 90, 0.064), (18, 0.05, 0.225, 93, 0.066), (18, 0.24, 0.290, 90, 0.066), (15, 0.38, 0.330, 80, 0.062))):
        n = max(4, int(count * min(1, grade ** 0.8)))
        big = min(1.7, (count / n) ** 0.7)
        z0 = spread(n, rng, 1.12, -0.36, 0.30)
        front = soft(0.55, 1.12, z0)
        back = soft(0.10, -0.36, z0)
        xr = x0 * (1 - 0.35 * front - 0.25 * back) + rng.uniform(-0.05, 0.05, n)
        root, up = onto(skull, np.stack([xr, np.full(n, 8.45), z0], 1), 0.0, 24)
        # Each goes round the head from where it grows to where it hangs, first up, then over and down.
        a0 = np.degrees(np.arctan2(root[:, 0], root[:, 1] - C[1]))
        a1 = -(end + rng.uniform(-13, 11, n)) * (1 - 0.10 * back)
        sweep = 0.30 * t + 0.70 * t ** 1.5
        a = np.radians(a0[:, None] + (a1 - a0)[:, None] * sweep)
        rise = high * rng.uniform(0.85, 1.18, n)[:, None] * (soft(0.0, 0.32, t) * (1 - 0.42 * soft(0.45, 1.0, t))) + 0.045 * (t > 0) * soft(0, 0.1, t) + 0.035 * soft(0.75, 1.0, t)
        drift = (0.16 * front - 0.10 * back + rng.normal(0, 0.045, n))[:, None] * t ** 1.2 + 0.030 * np.sin(np.pi * 2 * t * rng.uniform(0.7, 1.2, (n, 1)) + rng.uniform(0, 6, (n, 1))) * soft(0.1, 0.5, t)
        guess = np.stack([np.sin(a) * 0.95, C[1] + np.cos(a) * 1.05, z0[:, None] + drift], -1)
        P, N = onto(skull, guess, rise, 14)
        P[:, 0] = root - up * 0.02
        P[..., 2] = 0.35 * P[..., 2] + 0.65 * (z0[:, None] + drift)
        P[:, :, 1] += 0.012 * np.sin(np.pi * 3 * t + rng.uniform(0, 6, (n, 1))) * soft(0.2, 0.6, t)
        r = size * 0.5 * big * rng.uniform(0.85, 1.15, (n, 1)) * (0.62 + 0.38 * soft(0.0, 0.25, t)) * np.sqrt(np.clip(1 - np.clip((t - 0.72) / 0.29, 0, 1) ** 2.2, 0.02, 1))
        ropes(hair, P, N, r, rng, turns=4.2, sides=7 if grade > 0.6 else 5 if grade > 0.2 else 4, shade=(0.62 + 0.10 * layer / 4 + 0.30 * soft(0.0, 0.6, t)) * rng.uniform(0.86, 1.0, (n, 1)), strands=2)
    return [hair.part(body, 'hair')]


def scalp(P):
    """How far above the hairline a point of the head lies: rounded in front, a clean line round the ear."""
    turn = np.degrees(np.arctan2(np.abs(P[:, 0]), P[:, 2] - 0.35))
    return P[:, 1] - np.interp(turn, [0, 18, 34, 46, 56, 66, 80, 100, 138, 180], [8.04, 8.02, 7.94, 7.80, 7.52, 7.24, 7.06, 7.02, 6.76, 6.68])
