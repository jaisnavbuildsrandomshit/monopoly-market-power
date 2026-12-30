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
    line=[(0.430, 6.86, 0.58), (0.100, 6.435, 1.235), 0.085, 0.075, 0.16],  # the edge of the jaw, from its corner to the chin
    muzzle=[(0, 6.700, 1.130), (0.270, 0.200, 0.330), 0.22],  # the round column behind the lips
    hollow=[(0.620, 6.880, 1.120), (0.220, 0.200, 0.300), 0.20, 0.0],  # under the cheekbone; the last number is how deep
    cleft=0.0,  # a dimple in the chin
    throat=0.0,  # an Adam's apple
    neck=[(0, 5.55, -0.02), (0, 6.80, 0.30), 0.315, 0.330],
    melt=0.34,
    nose=dict(root=7.380, rz=1.330, tip=(7.005, 1.612), bridge=(0.040, 0.048), ball=0.080, wing=(0.082, 6.976, 1.500), wr=(0.042, 0.039, 0.058), k=0.105, hump=0.0),
    eye=dict(x=0.322, y=7.355, z=1.150, r=0.222, half=0.176, tilt=0.075, up=(-0.034, 0.04, 0.068, 0.058, -0.008), low=(-0.038, -0.074, -0.086, -0.076, -0.018), thick=0.026, crease=0.040, fold=0.012),
    mouth=dict(y=6.690, half=0.205, bow=0.012, up=0.062, low=0.070, full=0.034, corner=0.010, z=0.0),
    ear=dict(y=7.130, z=0.440, size=(1.0, 0.92, 0.92), off=0.0, lean=0.06),
)


def form(**kw):
    out = {k: (dict(v) if isinstance(v, dict) else v) for k, v in BASE.items()}
    for k, v in kw.items():
        out[k] = {**out[k], **v} if isinstance(v, dict) else v
    return out


FORMS = {
    # A heart: wide at the cheekbones, a firm little chin, round high cheeks, a mouth about to laugh.
    'zara': form(
        skull=[(0, 7.650, 0.47), (0.748, 0.855, 0.930)],
        face=[(0, 7.26, 0.80), (0.665, 0.70, 0.660)],
        jaw=[(0, 6.88, 0.92), (0.455, 0.48, 0.550)],
        chin=[(0, 6.470, 1.255), (0.150, 0.150, 0.175)],
        corner=[(0.395, 6.88, 0.58), (0.125, 0.22, 0.26)],
        cheek=[(0.365, 7.020, 1.085), (0.275, 0.235, 0.285)],
        bone=[(0.520, 7.160, 0.88), (0.160, 0.130, 0.280)],
        line=[(0.420, 6.83, 0.60), (0.085, 6.425, 1.240), 0.080, 0.080, 0.16],
        muzzle=[(0, 6.700, 1.155), (0.275, 0.200, 0.330), 0.22],
        neck=[(0, 5.55, 0.00), (0, 6.80, 0.30), 0.335, 0.345],
        nose=dict(root=7.365, rz=1.325, tip=(7.005, 1.590), bridge=(0.050, 0.062), ball=0.098, wing=(0.112, 6.984, 1.475), wr=(0.056, 0.047, 0.064), k=0.105, hole=0.34, kw=0.078),
        eye=dict(x=0.326, y=7.350, z=1.155, r=0.226, half=0.18, tilt=0.060, up=(-0.032, 0.044, 0.074, 0.062, -0.006), low=(-0.038, -0.066, -0.076, -0.068, -0.016), thick=0.027, crease=0.036, fold=0.010),
        mouth=dict(y=6.685, half=0.236, bow=0.017, up=0.084, low=0.100, full=0.050, corner=0.016),
        ear=dict(y=7.120, z=0.430, size=(1.0, 0.92, 0.92), off=0.0, lean=0.06),
    ),
    # A soft drop: a wide smooth forehead, quiet cheekbones, a small round nose, a small full mouth.
    'ruby': form(
        jaw=[(0, 6.87, 0.92), (0.462, 0.50, 0.545)],
        chin=[(0, 6.470, 1.250), (0.145, 0.150, 0.170)],
        cheek=[(0.345, 6.985, 1.055), (0.260, 0.255, 0.285)],
        bone=[(0.505, 7.150, 0.87), (0.150, 0.130, 0.275)],
        nose=dict(root=7.360, rz=1.318, tip=(7.000, 1.578), bridge=(0.040, 0.047), ball=0.074, wing=(0.074, 6.976, 1.482), wr=(0.036, 0.034, 0.050), k=0.105, kw=0.080, hole=0.16),
        socket=[(0.345, 7.330, 1.660), (0.260, 0.150, 0.270), 0.17],
        eye=dict(x=0.322, y=7.350, z=1.150, r=0.222, half=0.178, tilt=0.095, up=(-0.044, 0.034, 0.062, 0.058, -0.002), low=(-0.042, -0.070, -0.080, -0.068, -0.012), thick=0.028, crease=0.024, fold=0.007),
        mouth=dict(y=6.678, half=0.198, bow=0.014, up=0.066, low=0.078, full=0.042, corner=0.008),
    ),
    # A block: a square jaw, a nose that was broken once, a strong brow over small kind eyes.
    'brick': form(
        skull=[(0, 7.62, 0.44), (0.765, 0.830, 0.930)],
        face=[(0, 7.22, 0.80), (0.700, 0.74, 0.660)],
        jaw=[(0, 6.84, 0.90), (0.665, 0.52, 0.580)],
        chin=[(0, 6.46, 1.260), (0.260, 0.180, 0.220)],
        corner=[(0.500, 6.84, 0.66), (0.200, 0.29, 0.32)],
        cheek=[(0.400, 6.990, 1.100), (0.270, 0.220, 0.280)],
        bone=[(0.590, 7.130, 0.92), (0.160, 0.120, 0.260)],
        brow=[(0.285, 7.535, 1.185), (0.320, 0.145, 0.250)],
        line=[(0.560, 6.74, 0.66), (0.170, 6.400, 1.250), 0.120, 0.120, 0.18],
        neck=[(0, 5.55, 0.05), (0, 6.75, 0.28), 0.560, 0.540],
        nose=dict(root=7.360, rz=1.420, tip=(6.960, 1.690), bridge=(0.082, 0.104), ball=0.134, wing=(0.146, 6.945, 1.530), wr=(0.070, 0.060, 0.088), k=0.11, hump=0.040, bend=(0.030, 7.140, 0.150)),
        eye=dict(x=0.322, y=7.315, z=1.180, r=0.194, half=0.15, tilt=-0.02, up=(-0.014, 0.036, 0.052, 0.038, -0.012), low=(-0.02, -0.052, -0.064, -0.056, -0.016), thick=0.030, crease=0.030, fold=0.014),
        mouth=dict(y=6.680, half=0.235, bow=0.004, up=0.040, low=0.052, full=0.024, corner=0.0),
        ear=dict(y=7.110, z=0.420, size=(1.10, 1.05, 1.05), off=0.05),
    ),
    # Long and lively: a high narrow head, a long nose with a bump, a wide friendly mouth, ears that stand out.
    'vik': form(
        skull=[(0, 7.680, 0.46), (0.700, 0.870, 0.915)],
        face=[(0, 7.28, 0.80), (0.600, 0.78, 0.660)],
        jaw=[(0, 6.84, 0.92), (0.445, 0.54, 0.560)],
        chin=[(0, 6.430, 1.275), (0.160, 0.170, 0.180)],
        corner=[(0.385, 6.86, 0.58), (0.130, 0.24, 0.27)],
        cheek=[(0.352, 7.035, 1.082), (0.252, 0.212, 0.284)],
        bone=[(0.490, 7.170, 0.90), (0.145, 0.120, 0.270)],
        brow=[(0.290, 7.590, 1.140), (0.290, 0.120, 0.230)],
        line=[(0.415, 6.78, 0.62), (0.110, 6.375, 1.265), 0.085, 0.085, 0.15],
        muzzle=[(0, 6.680, 1.140), (0.300, 0.200, 0.320), 0.22],
        hollow=[(0.500, 6.870, 1.080), (0.230, 0.210, 0.340), 0.20, 0.008],
        neck=[(0, 5.55, 0.00), (0, 6.75, 0.30), 0.345, 0.350],
        nose=dict(root=7.390, rz=1.385, tip=(6.935, 1.735), bridge=(0.056, 0.070), ball=0.096, wing=(0.100, 6.925, 1.545), wr=(0.048, 0.044, 0.068), k=0.105, hump=0.040, hole=0.40),
        eye=dict(x=0.318, y=7.355, z=1.150, r=0.228, half=0.18, tilt=0.014, up=(-0.024, 0.056, 0.084, 0.067, -0.012), low=(-0.032, -0.07, -0.084, -0.074, -0.02), thick=0.026, crease=0.036, fold=0.012),
        mouth=dict(y=6.658, half=0.256, bow=0.009, up=0.046, low=0.060, full=0.031, corner=0.034),
        ear=dict(y=7.130, z=0.430, size=(1.15, 1.08, 1.05), off=0.42, lean=0.05),
    ),
    # A long oval: high cheekbones in one clean plane, heavy lids, a straight fine nose.
    'odile': form(
        skull=[(0, 7.675, 0.46), (0.695, 0.885, 0.925)],
        face=[(0, 7.28, 0.80), (0.605, 0.76, 0.655)],
        jaw=[(0, 6.85, 0.92), (0.430, 0.53, 0.545)],
        chin=[(0, 6.440, 1.265), (0.135, 0.155, 0.165)],
        corner=[(0.375, 6.88, 0.57), (0.120, 0.23, 0.26)],
        cheek=[(0.345, 7.060, 1.070), (0.225, 0.180, 0.260)],
        bone=[(0.505, 7.155, 0.92), (0.150, 0.105, 0.285)],
        brow=[(0.300, 7.590, 1.120), (0.280, 0.110, 0.205)],
        line=[(0.400, 6.80, 0.60), (0.085, 6.390, 1.250), 0.075, 0.072, 0.14],
        muzzle=[(0, 6.690, 1.125), (0.250, 0.200, 0.325), 0.22],
        hollow=[(0.480, 6.880, 1.080), (0.230, 0.210, 0.340), 0.20, 0.020],
        neck=[(0, 5.55, -0.02), (0, 6.80, 0.30), 0.300, 0.315],
        nose=dict(root=7.420, rz=1.360, tip=(6.980, 1.640), bridge=(0.046, 0.054), ball=0.076, wing=(0.078, 6.962, 1.515), wr=(0.038, 0.036, 0.056), k=0.095, hole=0.28),
        eye=dict(x=0.318, y=7.350, z=1.145, r=0.22, half=0.176, tilt=0.080, up=(-0.032, 0.026, 0.046, 0.038, -0.006), low=(-0.038, -0.066, -0.078, -0.068, -0.014), thick=0.030, crease=0.048, fold=0.014),
        mouth=dict(y=6.670, half=0.198, bow=0.014, up=0.054, low=0.064, full=0.034, corner=0.010),
        ear=dict(y=7.130, z=0.430, size=(0.95, 0.92, 0.92), off=0.0, lean=0.06),
    ),
    # Forty, and he lives off his charm: a jaw with a corner, a broad chin with a dimple, clear cheekbones, a nose that has been
    # somewhere, heavy relaxed lids, half a smile.
    'lucien': form(
        skull=[(0, 7.655, 0.46), (0.735, 0.860, 0.930)],
        face=[(0, 7.24, 0.80), (0.645, 0.76, 0.660)],
        jaw=[(0, 6.83, 0.92), (0.540, 0.53, 0.565)],
        chin=[(0, 6.430, 1.275), (0.215, 0.172, 0.195)],
        corner=[(0.455, 6.79, 0.64), (0.160, 0.24, 0.29)],
        cheek=[(0.365, 7.030, 1.082), (0.232, 0.176, 0.265)],
        bone=[(0.535, 7.150, 0.91), (0.155, 0.112, 0.280)],
        brow=[(0.300, 7.545, 1.172), (0.320, 0.130, 0.240)],
        line=[(0.495, 6.71, 0.66), (0.160, 6.372, 1.262), 0.100, 0.102, 0.15],
        muzzle=[(0, 6.680, 1.140), (0.280, 0.205, 0.330), 0.22],
        hollow=[(0.530, 6.880, 1.080), (0.230, 0.200, 0.330), 0.20, 0.032],
        cleft=0.024,
        neck=[(0, 5.55, 0.00), (0, 6.75, 0.30), 0.420, 0.410],
        nose=dict(root=7.390, rz=1.392, tip=(6.940, 1.690), bridge=(0.058, 0.072), ball=0.092, wing=(0.098, 6.930, 1.535), wr=(0.048, 0.044, 0.066), k=0.10, hump=0.030, hole=0.36, bend=(0.012, 7.150, 0.130)),
        eye=dict(x=0.318, y=7.325, z=1.158, r=0.206, half=0.168, tilt=0.000, up=(-0.026, 0.020, 0.034, 0.026, -0.018), low=(-0.036, -0.062, -0.074, -0.066, -0.024), thick=0.032, crease=0.044, fold=0.016),
        mouth=dict(y=6.660, half=0.224, bow=0.010, up=0.046, low=0.066, full=0.034, corner=0.012),
        ear=dict(y=7.110, z=0.430, size=(1.04, 1.0, 1.02), off=0.04, lean=0.06),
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
        a, b, ra, rb, kj = f['line']
        d = smin(d, cone(q, a, b, ra, rb), kj)
        c, r, km = f['muzzle']
        d = smin(d, ell(q, c, r), km)
        c, r, kh, deep = f['hollow']
        if deep:
            d = d + deep * np.exp(-(((q - np.asarray(c, np.float32)) / np.asarray(r, np.float32)) ** 2).sum(-1))
        if f['cleft']:
            c, r = f['chin']
            d = d + f['cleft'] * np.exp(-(q[..., 0] / 0.030) ** 2 - ((q[..., 1] - c[1] - 0.01) / 0.055) ** 2) * soft(c[2], c[2] + r[2], q[..., 2])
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
        b = smin(b, ell(q, n['wing'], n['wr']), n.get('kw', 0.070))
        d = smin(d, b, n['k'])
        # Nostrils: two soft dimples under the tip, no more than a hint of them on a small nose.
        x, y, z = n['wing']
        h = n.get('hole', 1.0)
        if h:
            d = smax(d, -ell(q, (x * 0.56, y - n['wr'][1] * 1.02, z + 0.030), (x * 0.38 * h, 0.042 * h, 0.055 * h)), 0.055)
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
        away = np.sqrt((l[..., 0] / (e['half'] * np.where(l[..., 0] > 0, 1.95, 1.55))) ** 2 + (l[..., 1] / (e['half'] * 1.25)) ** 2)
        coat = coat + 0.10 * np.clip(away - 0.75, 0, None) + 0.22 * np.clip(0.30 - l[..., 2] / e['r'], 0, 1.5) ** 2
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
            t = xx / m['half']
            above = yy > line
            # Height within a lip: 0 where the lips meet, 1 at the edge of the red. Shut, they press against each other: only a
            # narrow crease lies between them. Near the corners they thin out to nothing.
            u = np.where(above, (yy - line) / np.maximum(top - line, 0.013), (line - yy) / np.maximum(line - bot, 0.013))
            peak = np.where(above, 0.42, 0.46)
            swell = np.where(u < peak, 1 - 0.48 * (1 - u / peak) ** 2, 0.5 + 0.5 * np.cos(np.pi * np.clip((u - peak) / (1.42 - peak), 0, 1)))
            side = soft(1.02, 0.30, t)
            middle = 1 + np.where(above, 0.22, 0.12) * np.exp(-(xx / (0.30 * m['half'])) ** 2)  # the bow above, the cushion below
            puff = swell * m['full'] * side * middle * np.where(above, 0.82, 1.12)
            part = 0.012 * np.exp(-((yy - line) / 0.0065) ** 2) * soft(1.04, 0.62, t)
            # The corner: a soft pit with a soft mound round it, never a pinched point.
            r = np.hypot((xx - m['half'] * 1.02) / 1.15, yy - m['y'] - m['corner'])
            tuck = 0.0045 * np.exp(-(r / 0.024) ** 2) - 0.009 * np.exp(-((r - 0.064) / 0.036) ** 2) * soft(0.75, 1.1, t)
            under = 0.016 * np.exp(-(xx / (m['half'] * 0.70)) ** 2 - ((yy - m['y'] + m['low'] + 0.050) / 0.034) ** 2)
            groove = 0.006 * np.exp(-(xx / 0.046) ** 2) * soft(m['y'] + m['up'] - 0.01, m['y'] + m['up'] + 0.05, yy) * soft(m['y'] + m['up'] + 0.17, m['y'] + m['up'] + 0.07, yy)
            dd = d[near] - puff + part + tuck + under + groove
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
