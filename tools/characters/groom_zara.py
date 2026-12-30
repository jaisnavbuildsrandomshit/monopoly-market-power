"""Zara's crest: thick, soft, swept from her left over the top of her head and down on her right in flat overlapping locks,
platinum with dark roots; the sides are cropped close (complexion.py paints them)."""
import numpy as np

from locks import Tress, dress, onto, soft, unit

MIDDLE = 7.62  # she wears it round this height


def sweep(skull, x0, high, end):
    """One layer: q runs from her forehead (0) to the back of the crown (1). It rises where it grows, goes over the top and hangs
    down as far as `end` (degrees from straight up); `x0` is where it grows, `high` how far it stands off the head."""
    def field(q, t, lift):
        q, t, lift = np.broadcast_arrays(np.asarray(q, float), np.asarray(t, float), np.asarray(lift, float))
        z0 = 1.13 - 1.50 * q
        front, back = soft(0.50, 1.12, z0), soft(0.10, -0.36, z0)
        xr = x0 * (1 - 0.35 * front - 0.25 * back)
        root, _ = onto(skull, np.stack([xr, np.full_like(xr, 8.45), z0], -1), 0.0, 24)
        a0 = np.degrees(np.arctan2(root[..., 0], root[..., 1] - MIDDLE))
        a1 = -end - 6.0 * np.sin(5.0 * q + 0.6) + 10.0 * back
        a = np.radians(a0 + (a1 - a0) * (0.30 * t + 0.70 * t ** 1.5))
        rise = high * (0.90 + 0.10 * np.sin(7.0 * q + 1.0)) * soft(0.0, 0.34, t) * (1 - 0.40 * soft(0.45, 1.0, t)) + 0.030 * soft(0.72, 1.0, t)
        drift = (0.17 * front - 0.10 * back) * t ** 1.2 + 0.040 * np.sin(2 * np.pi * (0.95 * t + 0.8 * q)) * soft(0.05, 0.5, t)  # a wave that neighbours share
        z = z0 + drift
        P, N = onto(skull, np.stack([np.sin(a) * 0.95, MIDDLE + np.cos(a) * 1.05, z], -1), rise + lift, 14)
        P[..., 2] = 0.35 * P[..., 2] + 0.65 * z
        return P, N
    return field


def quiff(skull):
    """The front of the crest is closed by hair that grows along the forehead, from her left (0) to her right (1), and falls the
    same way: what grows further right lies further in."""
    def field(q, t, lift):
        q, t, lift = np.broadcast_arrays(np.asarray(q, float), np.asarray(t, float), np.asarray(lift, float))
        xr = 0.27 - 0.56 * q
        z0 = 1.150 - 0.30 * np.abs(xr) ** 1.5
        root, _ = onto(skull, np.stack([xr, np.full_like(xr, 8.45), z0], -1), 0.0, 24)
        a0 = np.degrees(np.arctan2(root[..., 0], root[..., 1] - MIDDLE))
        a1 = -88.0 + 8.0 * q
        a = np.radians(a0 + (a1 - a0) * (0.26 * t + 0.74 * t ** 1.45))
        rise = (0.330 - 0.250 * q) * soft(0.0, 0.42, t) * (1 - 0.42 * soft(0.45, 1.0, t)) + 0.030 * soft(0.72, 1.0, t)
        z = z0 + 0.190 * t ** 1.1 * (1 - 0.25 * q) + 0.030 * np.sin(2 * np.pi * (0.95 * t + 0.25 * q)) * soft(0.05, 0.5, t)
        P, N = onto(skull, np.stack([np.sin(a) * 0.95, MIDDLE + np.cos(a) * 1.05, z], -1), rise, 14)
        P[..., 2] = 0.30 * P[..., 2] + 0.70 * z
        N = unit(0.35 * N + np.array([0, 0, 1.0]))
        return P + N * lift[..., None], N
    return field


def build(body, rng, grade=1.0):
    head = body.design
    skull = lambda p: head.masses(np.concatenate([np.abs(p[..., :1]), p[..., 1:]], -1))
    hair = Tress()
    # What it grows out of: a low dark bed on top of the head, so that no skin shows between the roots.
    x, z = np.meshgrid(np.linspace(-0.47, 0.46, 15 if grade > 0.6 else 8), np.linspace(1.16, -0.44, 15 if grade > 0.6 else 8))
    out = np.maximum(np.abs(x + 0.005) / 0.465, np.abs(z - 0.36) / 0.80)
    P, N = onto(skull, np.stack([x, np.full_like(x, 8.45), z], -1), 0.0, 24)
    P = P + N * (0.040 * soft(1.0, 0.55, out) - 0.030 * soft(0.80, 1.0, out))[..., None]
    hair.skin(P, N, 0.5, 60, reach=0.1)
    wide = lambda t: 0.070 + 0.030 * soft(0.05, 0.45, t)
    for x0, high, end, kw in (
            (-0.24, 0.085, 82, dict(broad=11, medium=8, fine=0, stray=0, shade=(0.40, 0.78), steps=12, dark=0.6)),
            (0.06, 0.190, 92, dict(broad=13, medium=14, fine=8, stray=0, shade=(0.52, 0.92), steps=14, dark=0.4)),
            (0.39, 0.300, 86, dict(broad=15, medium=30, fine=44, stray=9, shade=(0.62, 1.0), steps=17))):
        dress(hair, sweep(skull, x0, high, end), rng, grade, wide, **{**dict(ends=0.18, thick=0.05, arch=0.26, rows=14, columns=18, wander=0.022, tip=0.60), **kw})
    dress(hair, quiff(skull), rng, grade, wide, broad=11, medium=18, fine=20, stray=4, steps=16, shade=(0.60, 1.0), ends=0.20, thick=0.05, arch=0.24, rows=14, columns=12, wander=0.022, tip=0.60)
    return [hair.part(body, 'hair')]


def scalp(P):
    """How far above the hairline a point of the head lies: rounded in front, a clean line round the ear."""
    turn = np.degrees(np.arctan2(np.abs(P[:, 0]), P[:, 2] - 0.35))
    return P[:, 1] - np.interp(turn, [0, 18, 34, 46, 56, 66, 80, 100, 138, 180], [8.04, 8.02, 7.94, 7.80, 7.52, 7.24, 7.06, 7.02, 6.76, 6.68])
