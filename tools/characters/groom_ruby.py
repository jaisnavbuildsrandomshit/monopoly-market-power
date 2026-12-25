"""Ruby's bob: one flowing polished surface, cut on a clean diagonal that rises from the chin to the nape, its ends rolled
under; a slightly arched fringe that parts into a few soft points; one dark red strand."""
import numpy as np

import headform as HF
from locks import Envelope, Tress, soft, spread, taper

#: Where the hair ends, by direction (degrees from the front): the fringe, a quick sweep beside the eyes, then the long line.
LINE = HF.curve([0, 16, 32, 41, 47, 52, 57, 64, 90, 130, 180], [7.655, 7.640, 7.585, 7.50, 7.28, 6.86, 6.50, 6.360, 6.440, 6.560, 6.640])
ends = lambda phi: LINE(np.abs(np.degrees(phi))).astype(float)
FALL = 0.075  # over this height the ends curl under


def shape(p):
    d = HF.ell(p, (0, 7.625, 0.445), (0.850, 0.985, 1.075))
    d = HF.smin(d, HF.ell(p, (0, 7.05, 0.30), (0.900, 1.02, 0.900)), 0.34)
    return HF.smin(d, HF.ell(p, (0, 6.72, 0.24), (0.840, 0.90, 0.780)), 0.30)


def build(body, rng, grade=1.0):
    env = Envelope(shape, 7.45, 0.36, tilt=0.12)
    rad = np.radians
    hair, streak = Tress(), Tress()
    reach = lambda P: np.clip(np.linalg.norm(P[..., [0, 2]] - [0, 0.36], axis=-1) / 0.9, 0.18, 1.0)  # locks run together at the crown
    under = lambda s, deep: deep * np.exp(-(np.maximum(s[..., -1:] - s, 0) / FALL) ** 1.3)

    # The surface itself, with a clean edge: it is what is cut. The locks on it end just inside.
    n = max(28, int(150 * grade))
    phi = np.unique(np.round(np.concatenate([np.linspace(-180, 180, int(n * 0.6)), np.linspace(-62, -38, max(5, int(n * 0.11))), np.linspace(38, 62, max(5, int(n * 0.11))), np.linspace(-37, 37, max(6, int(n * 0.22)))]), 4))
    phi = rad(phi)
    end = env.s_of(ends(phi))
    t = np.concatenate([np.linspace(0, 0.80, max(5, int(14 * grade ** 0.5)), endpoint=False), np.linspace(0.80, 1, max(4, int(8 * grade ** 0.5)))])
    Sg = 0.03 + (end[None] - 0.03) * t[:, None]
    waves = [(rng.uniform(0, 6.28), k, a) for k, a in ((23, 0.0065), (41, 0.0040), (67, 0.0022))]
    lift = sum(a * np.sin(k * phi + ph + 0.9 * np.sin(2.3 * t[:, None] + ph)) for ph, k, a in waves) * soft(0, 0.25, t)[:, None] - under(Sg.T, 0.055).T
    Ph = np.broadcast_to(phi, Sg.shape)
    P, N = env.at(Ph, Sg, lift)
    I, _ = env.at(Ph, np.minimum(Sg, Sg[-1] - 0.012), lift - 0.055 * (0.35 + 0.65 * soft(0.1, 0.5, t))[:, None])
    hair.skin(P, N, (0.70 + 0.30 * soft(0.05, 0.55, t))[:, None], 60, inside=I)

    def lay(to, phi, y1, s0, up, half, m, cross, strands, tip, drift, arch=0.20, shade=(0.80, 1.0), late=0.72):
        k = len(phi)
        t = np.linspace(0, 1, m) ** 0.90
        s = s0[:, None] + (env.s_of(y1) - s0)[:, None] * t
        a = phi[:, None] + drift[:, None] * (1 - t) ** 1.5 + 0.016 * np.sin(2.6 * t + rng.uniform(0, 6, (k, 1))) * t * (1 - t)
        P, N = env.at(a, s, up[:, None] + 0.010 * np.sin(np.pi * np.clip(t * 1.1, 0, 1)) - under(s, 0.055))
        W = half[:, None] * reach(P) * (1 - (1 - tip[:, None]) * soft(late, 1.0, t) ** 1.3) * (0.15 + 0.85 * soft(0.0, 0.22, t))
        to.locks(P, N, W, rng, arch, cross, shade=(shade[0] + (shade[1] - shade[0]) * soft(0.0, 0.5, t)) * rng.uniform(0.92, 1.0, (k, 1)), strands=strands)

    side = lambda a: ~((np.abs(np.degrees(a)) > 40.5) & (np.abs(np.degrees(a)) < 49.5))  # nothing hangs before the eyes
    front = lambda a: np.abs(np.degrees(a)) < 41
    # Broad locks first: they give the polished surface its long soft facets.
    a = spread(int(64 * grade ** 0.7), rng, -np.pi, np.pi)
    a = a[side(a)]
    k = len(a)
    lay(hair, a, ends(a) + rng.uniform(0.004, 0.012, k), rng.uniform(0.04, 0.12, k), rng.uniform(0.004, 0.008, k), rng.uniform(0.055, 0.080, k) * (1 if grade > 0.6 else 1.35), 8 if grade < 0.6 else 14, 3 if grade < 0.6 else 5, 9, np.full(k, 0.70), rng.normal(0, 0.025, k))
    if grade > 0.2:  # then fine ones that end somewhere above it
        a = spread(int(130 * grade), rng, -np.pi, np.pi, 0.6)
        a = a[side(a)]
        k = len(a)
        lay(hair, a, ends(a) + rng.uniform(0.012, 0.16, k), rng.uniform(0.05, 0.30, k), rng.uniform(0.006, 0.010, k), rng.uniform(0.014, 0.028, k), 12, 3, 5, np.full(k, 0.05), rng.normal(0, 0.035, k))
        # Here and there the edge parts into a soft point: two or three locks that lean together.
        for deg, size in ((-31, 1.0), (-13.5, 0.75), (3.5, 0.9), (19, 0.7), (33.5, 1.0), (-76, 0.8), (-112, 0.7), (84, 0.8), (128, 0.7), (163, 0.6), (-150, 0.7)):
            k = 3
            a = rad(deg + np.array([-1.7, 0.1, 1.9]) * size * (1 if abs(deg) < 40 else 1.4))
            lean = rad(np.array([1.5, 0.0, -1.7]) * size)
            y1 = ends(a) - size * np.array([0.022, 0.040, 0.026])
            lay(hair, a + lean, y1, np.full(k, 0.25), np.array([0.007, 0.010, 0.008]), np.array([0.034, 0.042, 0.034]) * size, 18, 3, 6, np.full(k, 0.10), -lean * 0.9, late=0.86)
    # One dark red strand, from the parting down beside the left eye to the chin: five locks that lie together.
    deg = np.array([53.8, 56.4, 59.0, 61.5, 64.2])
    k = len(deg)
    lay(streak, rad(deg), ends(rad(deg)) + np.array([0.012, 0.0, -0.012, 0.004, 0.016]), np.full(k, 0.09), np.array([0.015, 0.020, 0.023, 0.019, 0.014]), np.array([0.030, 0.036, 0.038, 0.034, 0.028]) * 1.25, 9 if grade < 0.6 else 18, 5, 8, np.array([0.3, 0.4, 0.45, 0.4, 0.3]), np.full(k, -0.10), 0.24, (0.72, 1.0))
    if grade > 0.6:  # hairs of their own mind
        a = rng.uniform(-np.pi, np.pi, 34)
        a = a[side(a)]
        k = len(a)
        t = np.linspace(0, 1, 9)
        s0 = rng.uniform(0.2, 0.7, k)
        s = s0[:, None] + (env.s_of(ends(a) + rng.uniform(-0.06, 0.03, k)) - s0)[:, None] * t
        P, N = env.at(a[:, None] + rng.normal(0, 0.05, (k, 1)) * t, s, 0.012 + rng.uniform(0.010, 0.038, (k, 1)) * np.sin(np.pi * t * 0.8))
        hair.locks(P, N, 0.0045 * (1 - 0.8 * t), rng, 0.5, 3, strands=2, shade=0.95)
    return [hair.part(body, 'hair'), streak.part(body, 'hair_streak', 'hair2')]


def shadow(P):
    """The shade the bob keeps on the skin beside it (complexion.py paints it in): soft, and deepest right under the fringe."""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    d = y - LINE(np.degrees(np.arctan2(np.abs(x), z - 0.36)))
    return (0.55 * soft(-0.22, 0.02, d) + 0.45 * soft(-0.075, 0.01, d)) * soft(6.2, 6.5, y)


def scalp(P):
    """How far above the hairline a point of the head lies (the bob hides it)."""
    turn = np.degrees(np.arctan2(np.abs(P[:, 0]), P[:, 2] - 0.35))
    return P[:, 1] - np.interp(turn, [0, 30, 52, 66, 84, 110, 180], [7.98, 7.92, 7.66, 7.40, 7.15, 6.98, 6.70])
