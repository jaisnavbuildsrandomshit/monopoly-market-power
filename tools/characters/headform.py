"""The six heads as sculptures: a stylised skull described by a few soft masses, and the features set into it as clean
curves (lids, lips, brows, ears). Everything is a signed distance in the neutral head's own space (decimetres, y up,
facing +z, x toward the character's left), so it can be looked at at once (preview.py) and the base mesh can be drawn
onto it (headfit.py).

One skull is shared by all; a person is a handful of numbers on top of it (FORMS).
"""
import numpy as np


# ---------------------------------------------------------------------------
# Distances.
# ---------------------------------------------------------------------------

def ell(p, c, r):
    """An ellipsoid (a good enough distance near its surface)."""
    q = (p - np.asarray(c, np.float32)) / np.asarray(r, np.float32)
    k0 = np.linalg.norm(q, axis=-1)
    k1 = np.linalg.norm(q / np.asarray(r, np.float32), axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def cone(p, a, b, ra, rb):
    """A capsule with a different radius at each end."""
    a, b = np.asarray(a, np.float32), np.asarray(b, np.float32)
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)


def smin(a, b, k):
    """The union of two shapes, melted together over k."""
    h = np.clip(k - np.abs(a - b), 0, None) / k
    return np.minimum(a, b) - h * h * h * k / 6


def smax(a, b, k):
    return -smin(-a, -b, k)


def soft(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def curve(xs, ys):
    """A smooth line through points without overshoot (monotone cubic)."""
    xs, ys = np.asarray(xs, float), np.asarray(ys, float)
    h = np.diff(xs)
    d = np.diff(ys) / h
    m = np.zeros(len(xs))
    m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(xs) - 1):
        if d[i - 1] * d[i] > 0:
            w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
            m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])

    def f(x):
        x = np.asarray(x)
        i = np.clip(np.searchsorted(xs, x) - 1, 0, len(xs) - 2)
        t = np.clip((x - xs[i]) / h[i], 0, 1)
        t2, t3 = t * t, t * t * t
        return ((2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (3 * t2 - 2 * t3) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1]).astype(np.float32)
    return f


# ---------------------------------------------------------------------------
# The skull they share, and how each person departs from it.
# ---------------------------------------------------------------------------

BASE = dict(
    skull=[(0, 7.655, 0.47), (0.745, 0.865, 0.930)],
    face=[(0, 7.30, 0.80), (0.640, 0.72, 0.655)],  # the plane of the face, from brow to cheek
    jaw=[(0, 6.88, 0.93), (0.475, 0.50, 0.545)],  # the lower face
    chin=[(0, 6.490, 1.265), (0.165, 0.150, 0.170)],
    corner=[(0.400, 6.90, 0.56), (0.130, 0.24, 0.26)],  # of the jaw
    cheek=[(0.345, 6.990, 1.060), (0.270, 0.270, 0.290)],  # the apple
    bone=[(0.500, 7.160, 0.86), (0.150, 0.140, 0.280)],  # the cheekbone
    brow=[(0.300, 7.560, 1.130), (0.280, 0.120, 0.210)],  # what the eyebrows sit on
    socket=[(0.345, 7.330, 1.640), (0.270, 0.170, 0.270), 0.16],
    temple=0.0,
    neck=[(0, 5.55, -0.02), (0, 6.80, 0.30), 0.315, 0.330],
    melt=0.34,
    nose=dict(root=7.380, rz=1.330, tip=(7.005, 1.612), bridge=(0.040, 0.048), ball=0.080, wing=(0.082, 6.976, 1.500), wr=(0.042, 0.039, 0.058), k=0.105, hump=0.0),
    eye=dict(x=0.322, y=7.355, z=1.150, r=0.215, half=0.170, tilt=0.075, up=(-0.032, 0.030, 0.058, 0.050, -0.010), low=(-0.038, -0.070, -0.082, -0.072, -0.018), thick=0.026, crease=0.040, fold=0.012),
    mouth=dict(y=6.690, half=0.205, bow=0.012, up=0.062, low=0.070, full=0.034, corner=0.010, z=0.0),
    ear=dict(y=7.130, z=0.440, size=(1.0, 0.92, 0.92), off=0.0, lean=0.06),
)


def form(**kw):
    out = {k: (dict(v) if isinstance(v, dict) else v) for k, v in BASE.items()}
    for k, v in kw.items():
        out[k] = {**out[k], **v} if isinstance(v, dict) else v
    return out


FORMS = {
    'ruby': form(),
    'brick': form(
        skull=[(0, 7.62, 0.44), (0.765, 0.830, 0.930)],
        face=[(0, 7.22, 0.80), (0.700, 0.74, 0.660)],
        jaw=[(0, 6.84, 0.90), (0.665, 0.52, 0.580)],
        chin=[(0, 6.46, 1.260), (0.260, 0.180, 0.220)],
        corner=[(0.500, 6.84, 0.66), (0.200, 0.29, 0.32)],
        cheek=[(0.400, 6.990, 1.100), (0.270, 0.220, 0.280)],
        bone=[(0.590, 7.130, 0.92), (0.160, 0.120, 0.260)],
        brow=[(0.300, 7.535, 1.185), (0.350, 0.150, 0.255)],
        neck=[(0, 5.55, 0.05), (0, 6.75, 0.28), 0.560, 0.540],
        nose=dict(root=7.360, rz=1.420, tip=(6.960, 1.690), bridge=(0.082, 0.104), ball=0.134, wing=(0.146, 6.945, 1.530), wr=(0.070, 0.060, 0.088), k=0.11, hump=0.040, bend=(0.030, 7.140, 0.150)),
        eye=dict(x=0.322, y=7.315, z=1.180, r=0.190, half=0.145, tilt=-0.02, up=(-0.014, 0.032, 0.046, 0.034, -0.012), low=(-0.020, -0.050, -0.062, -0.054, -0.016), thick=0.030, crease=0.030, fold=0.014),
        mouth=dict(y=6.680, half=0.235, bow=0.004, up=0.040, low=0.052, full=0.024, corner=0.0),
        ear=dict(y=7.110, z=0.420, size=(1.10, 1.05, 1.05), off=0.05),
    ),
}


class Head:
    """One person's head as a distance field, with the curves of the eyes and the mouth."""

    def __init__(self, f):
        self.f = f
        e, m = f['eye'], f['mouth']
        t = np.array([-1.0, -0.5, 0.0, 0.5, 1.0])
        self.lid_up, self.lid_low = curve(t * e['half'], e['up']), curve(t * e['half'], e['low'])
        h = m['half']
        self.lip_line = curve([0, 0.14 * h, 0.45 * h, 0.80 * h, h], [m['y'] - 0.004, m['y'], m['y'] + 0.003, m['y'] - 0.001 + 0.4 * m['corner'], m['y'] + m['corner']])
        self.lip_top = curve([0, 0.20 * h, 0.55 * h, 0.85 * h, h], [m['y'] + m['up'] - m['bow'], m['y'] + m['up'], m['y'] + 0.70 * m['up'], m['y'] + 0.24 * m['up'], m['y'] + m['corner']])
        self.lip_low = curve([0, 0.30 * h, 0.62 * h, 0.88 * h, h], [m['y'] - m['low'], m['y'] - 0.95 * m['low'], m['y'] - 0.62 * m['low'], m['y'] - 0.18 * m['low'], m['y'] + m['corner']])

    # ---- parts -------------------------------------------------------------------------------------------------

    def eye_local(self, p):
        """A point in front of the left eye, in the eye's own turned frame (mirrored for the right eye)."""
        e = self.f['eye']
        q = p - np.array([e['x'], e['y'], e['z']], np.float32)
        c, s = np.cos(e['tilt']), np.sin(e['tilt'])
        return np.stack([q[..., 0] * c + q[..., 1] * s, q[..., 1] * c - q[..., 0] * s, q[..., 2]], -1)

    def masses(self, q):
        """The head without features. q has x ≥ 0."""
        f, k = self.f, self.f['melt']
        d = ell(q, *f['skull'])
        d = smin(d, ell(q, *f['face']), k)
        d = smin(d, ell(q, *f['jaw']), k)
        d = smin(d, ell(q, *f['corner']), k * 0.9)
        d = smin(d, ell(q, *f['chin']), k * 0.75)
        d = smin(d, ell(q, *f['cheek']), k * 0.8)
        d = smin(d, ell(q, *f['bone']), k * 0.8)
        d = smin(d, ell(q, *f['brow']), k * 0.7)
        c, r, ks = f['socket']
        d = smax(d, -ell(q, c, r), ks)
        return d

    def nose(self, q, d):
        n = self.f['nose']
        ty, tz = n['tip']
        root = (0, n['root'], n['rz'])
        mid = (0, ty + (n['root'] - ty) * 0.45, n['rz'] + (tz - n['rz']) * 0.50 + n['hump'])
        b = smin(cone(q, root, mid, n['bridge'][0], n['bridge'][1]), cone(q, mid, (0, ty + 0.01, tz - n['ball'] * 0.95), n['bridge'][1], n['ball'] * 0.80), 0.05)
        b = smin(b, ell(q, (0, ty, tz - n['ball']), (n['ball'] * 1.02, n['ball'] * 0.92, n['ball'])), 0.05)
        b = smin(b, ell(q, n['wing'], n['wr']), 0.070)
        d = smin(d, b, n['k'])
        # Nostrils: two soft dimples under the tip.
        x, y, z = n['wing']
        d = smax(d, -ell(q, (x * 0.56, y - n['wr'][1] * 0.95, z + 0.045), (x * 0.36, 0.040, 0.048)), 0.030)
        return d

    def __call__(self, p):
        """Distance to the skin (without the eyeballs)."""
        p = np.asarray(p, np.float32)
        q = p.copy()
        q[..., 0] = np.abs(q[..., 0])
        f, e, m = self.f, self.f['eye'], self.f['mouth']
        d = self.masses(np.stack([np.sqrt(q[..., 0] ** 2 + 0.0016), q[..., 1], q[..., 2]], -1))
        d = self.nose(q, d)
        a, b, ra, rb = f['neck']
        d = smin(d, cone(q, a, b, ra, rb), 0.16)
        # The lids lie on the eyeball like a coat, and melt into the socket.
        l = self.eye_local(q)
        r = np.linalg.norm(l, axis=-1)
        front = l[..., 2] > 0
        coat = r - (e['r'] + e['thick'] * (0.45 + 0.55 * soft(-0.30, 0.25, l[..., 1] / e['half'])))
        away = np.sqrt((l[..., 0] / (e['half'] * 1.55)) ** 2 + (l[..., 1] / (e['half'] * 1.25)) ** 2)
        coat = coat + 0.10 * np.clip(away - 0.75, 0, None) + 0.35 * soft(0.10, -0.45, l[..., 2] / e['r'])
        d = smin(d, coat, 0.11)
        up, low = self.lid_up(l[..., 0]), self.lid_low(l[..., 0])
        inside = np.abs(l[..., 0]) < e['half']
        # One clean fold above the upper lid.
        over = l[..., 1] - up - e['crease']
        w = soft(1.05, 0.75, np.abs(l[..., 0]) / e['half']) * front
        d = d + e['fold'] * w * np.exp(-(over / 0.017) ** 2) - e['fold'] * 0.5 * w * np.exp(-((over + 0.030) / 0.022) ** 2)
        gap = np.maximum(l[..., 1] - up, low - l[..., 1])
        gap = np.where(inside, gap, np.maximum(gap, np.abs(l[..., 0]) - e['half']))
        d = smax(d, -np.where(front, gap, 1.0), 0.016)
        # The lips: two cushions either side of the line where they meet.
        x, y = q[..., 0], q[..., 1]
        near = (x < m['half'] * 1.9) & (np.abs(y - m['y']) < 0.25) & (q[..., 2] > 1.0)
        if near.any():
            xx, yy = x[near], y[near]
            line, top, bot = self.lip_line(xx), self.lip_top(xx), self.lip_low(xx)
            u = np.where(yy > line, (yy - line) / np.maximum(top - line, 1e-3), (line - yy) / np.maximum(line - bot, 1e-3))
            side = soft(1.0, 0.55, xx / m['half'])
            puff = np.where(u < 1, np.clip(np.sin(np.pi * np.clip(u, 0, 1) ** 0.62), 0, 1) ** 0.8, 0) * (xx < m['half']) * m['full'] * (0.30 + 0.70 * side) * np.where(yy > line, 0.85, 1.1)
            rim = 0.35 * m['full'] * np.exp(-((u - 1.0) / 0.22) ** 2) * side
            part = 0.020 * np.exp(-((yy - line) / 0.012) ** 2) * soft(1.02, 0.86, xx / m['half'])
            tuck = 0.010 * np.exp(-((xx - m['half'] * 1.0) / 0.035) ** 2 - ((yy - m['y'] - m['corner']) / 0.030) ** 2)
            under = 0.018 * np.exp(-(xx / (m['half'] * 0.75)) ** 2 - ((yy - m['y'] + m['low'] + 0.052) / 0.035) ** 2)
            groove = 0.010 * np.exp(-(xx / 0.030) ** 2) * soft(m['y'] + m['up'] - 0.02, m['y'] + m['up'] + 0.05, yy) * soft(m['y'] + m['up'] + 0.17, m['y'] + m['up'] + 0.08, yy)
            dd = d[near]
            dd = dd - puff - rim + part + tuck + under + groove
            d[near] = dd
        return d

    def ball(self, p):
        q = np.asarray(p, np.float32).copy()
        q[..., 0] = np.abs(q[..., 0])
        e = self.f['eye']
        return np.linalg.norm(q - np.array([e['x'], e['y'], e['z']], np.float32), axis=-1) - e['r']

    def grad(self, p, h=0.004, f=None):
        f = f or self
        g = np.stack([f(p + np.eye(3, dtype=np.float32)[k] * h) - f(p - np.eye(3, dtype=np.float32)[k] * h) for k in range(3)], -1)
        return g / (2 * h)
