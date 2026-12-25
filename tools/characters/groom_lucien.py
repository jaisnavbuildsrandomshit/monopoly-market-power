"""Lucien's hair: dark waves to the shoulders, parted on his left, layered, tucked behind the right ear; a fine moustache and a
small pointed beard of real hairs."""
import numpy as np

import headform as HF
from faceshapes import Shapes, depth
from locks import Envelope, Tress, dress, soft, taper, unit
from parts import spline

rad = np.radians
PART = 14.0  # where it is parted, in degrees from the front toward his left
WAVE = 0.60  # from one wave to the next


def shape(p):
    d = HF.ell(p, (0, 7.640, 0.43), (0.870, 1.010, 1.090))
    d = HF.smin(d, HF.ell(p, (0, 6.90, 0.16), (0.960, 1.10, 0.840)), 0.40)
    return HF.smin(d, HF.ell(p, (0, 6.05, -0.02), (1.030, 0.62, 0.730)), 0.36)


def stream(env, side, near, far, low):
    """Hair from the parting to one side: q runs from the front (0) to the crown and the nape (1); it sweeps over the head first,
    then falls in waves that neighbours share. `near`, `far`: where it ends up, in degrees."""
    def field(q, t, lift):
        q, t = np.broadcast_arrays(np.asarray(q, float), np.asarray(t, float))
        s0 = 0.685 * (1 - np.clip(q, 0, 1) ** 0.85)
        s1 = env.s_of(low(q))
        end = near + (far - near) * np.clip(q, 0, 1.05) ** 0.9
        over = soft(0.0, 0.46 - 0.34 * np.clip(q, 0, 1), t) ** (0.80 + 0.20 * q)
        s = s0 + (s1 - s0) * (0.30 * t + 0.70 * t ** 1.7)
        fall = soft(0.95, 1.9, s)
        ph = 2 * np.pi * s / WAVE + 1.1 * np.sin(end / 38.0) + side * 0.6
        phi = side * (PART * side + (end - PART * side) * over) + side * (0.080 + 0.050 * fall) * fall * np.degrees(np.sin(ph))
        rise = 0.075 * np.sin(np.pi * np.clip((s - s0) / 0.75, 0, 1)) * (1 - 0.6 * np.clip(q, 0, 1)) - 0.050 * soft(0.030, 0.0, t)  # stands up from the parting
        return env.at(rad(phi), s, lift + rise + (0.028 + 0.042 * fall) * np.cos(ph) * soft(0.65, 1.2, s) + 0.05 * soft(0.88, 1.0, t))
    return field


def build(body, rng, grade=1.0):
    env = Envelope(shape, 7.45, 0.34, tilt=0.10)
    hair = Tress()
    # Lower layers first: they fill the back, and give the ends their steps.
    left_low = lambda q: 5.95 - 0.18 * q
    right_low = lambda q: 6.00 - 0.20 * q
    wide = lambda t: 0.052 + 0.030 * soft(0.1, 0.5, t)
    for side, near, far, low in ((1, 66, 186, left_low), (-1, 112, 186, right_low)):
        f = stream(env, side, near, far, low)
        dress(hair, lambda q, t, lift, f=f: f(q, t, lift - 0.045), rng, grade, wide, broad=15, medium=14, fine=0, stray=0, steps=17, shade=(0.40, 0.80), ends=0.06, rows=20, columns=20, thick=0.026, dark=1.0, rooted=False)
        g = stream(env, side, near - 2, far, lambda q, low=low: low(q) + 0.20)
        dress(hair, g, rng, grade, wide, broad=23, medium=32, fine=26, stray=8, steps=18, shade=(0.56, 1.0), ends=0.15, wander=0.018, body=False, tip=0.62, rooted=False)
        # The edge toward the face is not cut with a knife: fine hairs of different length lie along it and leave it.
        dress(hair, lambda q, t, lift, g=g: g(0.055 * q - 0.012 - 0.030 * q * t, t, lift + 0.004), rng, grade, 0.030, broad=0, medium=0, fine=34, stray=6, steps=18, shade=(0.62, 1.0), ends=0.22, starts=0.12, wander=0.10, body=False, rooted=False)
    # One lock falls forward on his left; short hairs at the temple run back over the ear.
    g = stream(env, 1, 56, 66, lambda q: 6.42 + 0.2 * q)
    dress(hair, lambda q, t, lift: g(q * 0.25, t, lift + 0.012), rng, grade, wide, broad=4, medium=6, fine=4, stray=2, steps=17, shade=(0.60, 1.0), ends=0.10, body=False)
    parts = [hair.part(body, 'hair')]
    return parts + whiskers(body, rng, grade)


def whiskers(body, rng, grade):
    """The moustache: two fine wings with a gap between; the beard: a tuft under the lip and a point on the chin."""
    head, sh = body.design, Shapes(body.design)
    m = head.f['mouth']
    names = ('open', 'smile', 'smirk', 'frown', 'pucker', 'grin')
    out = Tress()

    def lay(xy, d, long, half, up, upper, k=5, droop=0.0):
        """Hairs from points on the skin, each with its own direction in the picture plane."""
        n = len(xy)
        q = np.linspace(0, 1, k)
        P2 = xy[:, None] + d[:, None] * (long[:, None] * q)[..., None]
        z = depth(head, P2[..., 0].ravel(), P2[..., 1].ravel()).reshape(n, k)
        P = np.concatenate([P2, (np.maximum(z, z[:, :1] - 0.03 - 0.10 * droop) + up * (0.25 + np.sin(np.pi * (0.08 + 0.75 * q))))[..., None]], -1)
        roots = P[:, 0]
        dd = sh.all(roots, np.full(n, 0.0 if upper else 1.0), None, names)
        w = sh.jaw(roots, np.full(n, 0.0 if upper else 1.0))
        out.locks(P, np.broadcast_to([0, 0, 1.0], P.shape), half[:, None] * taper(q, 0.2, 0.35, 0.03, 0.5), rng, 0.5, 3, shade=(0.66 + 0.34 * q) * rng.uniform(0.82, 1.0, (n, 1)), strands=4,
                  moves=lambda i, X: {**{a: dd[a][i] for a in names if a != 'open'}, 'open': sh.swing(X, w[i]) if not upper else dd['open'][i]})

    def felt(mid, half, upper):
        """A thin solid form under the hairs, so that no skin shows between them: along a line, so wide."""
        c = np.linspace(-1, 1, 5)
        tan = unit(np.gradient(mid, axis=0))
        xy = mid[:, None] + np.stack([-tan[:, 1], tan[:, 0]], 1)[:, None] * (c * half[:, None])[..., None]
        z = depth(head, xy[..., 0].ravel(), xy[..., 1].ravel()).reshape(xy.shape[:2])
        P = np.concatenate([xy, (z + 0.014 * (1 - c ** 2) - 0.004 * c ** 2)[..., None]], -1)

        def go(X):
            low = np.full(len(X), 0.0 if upper else 1.0)
            return sh.all(X, low, None, names)
        out.skin(P, np.broadcast_to([0, 0, 1.0], P.shape), 0.60, 12, 0.3, moves=go)

    few = lambda n: max(6, int(n * min(1, grade)))
    big = min(1.8, grade ** -0.45)
    top = m['y'] + m['up']
    for s in (1, -1):
        path = spline(np.array([(0.030, top + 0.062, 0), (0.10, top + 0.060, 0), (0.19, top + 0.032, 0), (0.262, top - 0.022, 0), (0.310, top - 0.040, 0)]), 40)[:, :2]
        u = np.linspace(0, 1, 40)
        felt(path[2:37:3] * [s, 1], (0.021 * (1 - 0.80 * soft(0.30, 1.0, u)) * soft(-0.08, 0.15, u))[2:37:3], True)
        n = few(115)
        t = rng.uniform(0, 1, n) ** 0.85
        x = t * 39
        i = np.minimum(x.astype(int), 38)
        at = path[i] + (path[i + 1] - path[i]) * (x - i)[:, None]
        tan = unit(path[np.minimum(i + 2, 39)] - path[np.maximum(i - 1, 0)])
        nor = np.stack([-tan[:, 1], tan[:, 0]], 1)
        thick = 0.026 * (1 - 0.72 * soft(0.35, 1.0, t)) * soft(-0.05, 0.12, t)
        o = rng.uniform(-1, 1, n)
        lean = -0.55 * (1 - soft(0.0, 0.45, t)) + 0.12 * o
        d = tan * np.cos(lean)[:, None] + nor * np.sin(lean)[:, None]
        lay((at + nor * (o * thick)[:, None]) * [s, 1], d * [s, 1], rng.uniform(0.060, 0.105, n), rng.uniform(0.0072, 0.0112, n) * big, 0.018, True)
    y = m['y'] - m['low']
    felt(np.stack([np.zeros(8), np.linspace(y - 0.018, y - 0.085, 8)], 1), 0.030 * soft(1.25, 0.2, np.linspace(0, 1, 8)), False)
    n = few(42)  # under the lip
    x = rng.normal(0, 0.030, n)
    lay(np.stack([x, y - 0.022 - rng.uniform(0, 0.055, n)], 1), unit(np.stack([-x * 6, -np.ones(n)], 1)), rng.uniform(0.05, 0.085, n), rng.uniform(0.0045, 0.007, n) * big, 0.016, False)
    chin = head.f['chin'][0][1]
    felt(np.stack([np.zeros(10), np.linspace(chin + 0.075, chin - 0.045, 10)], 1), 0.105 * soft(1.5, 0.1, np.linspace(0, 1, 10)) * soft(-0.25, 0.2, np.linspace(0, 1, 10)), False)
    n = few(135)  # the point on the chin
    u = np.sqrt(rng.random(n))
    a = rng.uniform(-1, 1, n)
    x = a * 0.115 * (0.45 + 0.55 * u)
    y0 = chin + 0.055 - 0.115 * (1 - u) - 0.4 * np.abs(x) ** 1.2 * (1 - u)
    lay(np.stack([x, y0], 1), unit(np.stack([-x * 3.2, -np.ones(n)], 1)), rng.uniform(0.12, 0.24, n) * (1 - 0.45 * np.abs(a)), rng.uniform(0.0100, 0.0170, n) * big, 0.034, False, 6, 0.3)
    return [out.part(body, 'goatee')]


#: Where the hair's edge crosses the skin, by direction (degrees from the front toward his left).
EDGE = HF.curve([-100, -76, -60, -44, -28, -12, 2, 11, 15, 20, 28, 36, 44, 52, 60, 68, 80], [7.33, 7.47, 7.57, 7.67, 7.77, 7.87, 7.94, 8.01, 8.01, 7.92, 7.81, 7.69, 7.59, 7.41, 6.97, 6.75, 6.60])


def shadow(P):
    """The shade the hair keeps on the brow and the temples under its edge (complexion.py paints it in)."""
    d = P[:, 1] - EDGE(np.clip(np.degrees(np.arctan2(P[:, 0], P[:, 2] - 0.35)), -99, 79))
    return (0.45 * soft(-0.24, 0.02, d) + 0.55 * soft(-0.075, 0.01, d)) * soft(6.4, 6.8, P[:, 1])


def scalp(P):
    """How far above the hairline a point of the head lies."""
    turn = np.degrees(np.arctan2(P[:, 0], P[:, 2] - 0.35))
    line = np.interp(np.abs(turn), [0, 18, 36, 50, 62, 78, 100, 138, 180], [8.06, 8.03, 7.95, 7.72, 7.42, 7.20, 7.05, 6.72, 6.60])
    return P[:, 1] - line + 0.085 * np.exp(-((turn - PART) / 6.5) ** 2)  # it comes to a small point where it is parted
