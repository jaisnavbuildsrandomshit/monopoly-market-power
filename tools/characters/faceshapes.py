"""The fourteen face shapes, designed: each says where a point of the face goes, as a formula over the head's own space
(headform.py), so that skin, lashes, brows and teeth all move together. Lids slide down over the ball, the lips along
the arc of the teeth, the jaw swings about its hinge.
"""
import numpy as np

import headform as HF

soft = HF.soft
NAMES = ['blinkL', 'blinkR', 'wide', 'squint', 'browUpL', 'browUpR', 'browDown', 'browSad', 'smile', 'smirk', 'frown', 'open', 'pucker', 'grin']


def gauss(x, y, c, r):
    return np.exp(-((x - c[0]) / r[0]) ** 2 - ((y - c[1]) / r[1]) ** 2)


class Shapes:
    """`low` tells for each point whether it hangs on the lower lip and the jaw (1), the upper (0), or is in between; None
    works it out from where the point is. `lid` does the same for the lids: 1 upper, −1 lower."""

    def __init__(self, head):
        self.h = head

    # ---- which lip, which lid ------------------------------------------------------------------------------------

    def lower(self, p):
        m = self.h.f['mouth']
        x, y = np.abs(p[:, 0]), p[:, 1]
        t = np.clip((x - m['half'] * 0.98) / (0.35 * m['half']), 0, 1)
        d = y - self.h.lip_line(np.minimum(x, m['half']))
        return soft(0.10 * t + 0.002, -0.10 * t - 0.002, d)

    def upper_lid(self, p):
        l = self.h.eye_local(np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1))
        e = self.h.f['eye']
        a, b = float(self.h.lid_up(np.float32(-e['half']))), float(self.h.lid_up(np.float32(e['half'])))
        return np.where(l[:, 1] > np.interp(l[:, 0], [-e['half'], e['half']], [a, b]) - 0.002, 1, -1)

    # ---- lids ----------------------------------------------------------------------------------------------------

    def lids(self, p, lid, up_to, low_to, side):
        """Moves the margins of one eye to new heights (functions of the place along it); the lids slide over the ball."""
        e = self.h.f['eye']
        q = p * [side, 1, 1]
        l = self.h.eye_local(q).astype(float)
        x, y = l[:, 0], l[:, 1]
        half, r = e['half'], e['r']
        xc = np.clip(x, -half * 0.995, half * 0.995)
        up, low = self.h.lid_up(xc).astype(float), self.h.lid_low(xc).astype(float)
        a, b = up_to(xc, up, low), low_to(xc, up, low)
        near = np.where(x > 0, soft(1.65, 1.0, x / half), soft(1.28, 0.98, -x / half)) * soft(0.05, 0.45, l[:, 2] / r)
        top, bottom = up + 0.62 * r, low - 0.50 * r
        yu = np.where(y > up, a + (y - up) * (top - a) / (top - up), a + (y - up))
        yl = np.where(y < low, b + (y - low) * (b - bottom) / (low - bottom), b + (y - low))
        y2 = np.where(lid > 0, np.where(y < top, yu, y), np.where(y > bottom, yl, y))
        u = np.clip(np.where(lid > 0, (y2 - a) / np.maximum(top - a, 1e-3), (b - y2) / np.maximum(b - bottom, 1e-3)), 0, 1)
        far = np.linalg.norm(l, axis=1)
        snug = np.minimum(far, r + 1.1 * e['thick'])
        rho = snug + (far - snug) * soft(0.30, 1.0, u)
        z2 = np.sqrt(np.maximum(rho ** 2 - x ** 2 - y2 ** 2, 0))
        ok = rho ** 2 - x ** 2 - y2 ** 2 > (0.25 * r) ** 2
        d = np.stack([np.zeros_like(x), (y2 - y) * near, np.where(ok, z2 - l[:, 2], 0) * near], 1)
        c, s = np.cos(e['tilt']), np.sin(e['tilt'])
        out = np.stack([d[:, 0] * c - d[:, 1] * s, d[:, 0] * s + d[:, 1] * c, d[:, 2]], 1)
        return out * [side, 1, 1] * (p[:, 0] * side > 0)[:, None]

    def blink(self, p, lid, side):
        shut = lambda x, up, low: low + 0.14 * (up - low)
        return self.lids(p, lid, lambda x, u, l: shut(x, u, l) + 0.002, lambda x, u, l: shut(x, u, l) - 0.002, side)

    def wide(self, p, lid):
        f = lambda s: self.lids(p, lid, lambda x, u, l: u + 0.34 * (u - l), lambda x, u, l: l - 0.10 * (u - l), s)
        return f(1) + f(-1)

    def squint(self, p, lid):
        f = lambda s: self.lids(p, lid, lambda x, u, l: u - 0.10 * (u - l), lambda x, u, l: l + 0.34 * (u - l), s)
        d = f(1) + f(-1)
        e = self.h.f['eye']
        k = gauss(np.abs(p[:, 0]), p[:, 1], (e['x'] + 0.05, e['y'] - 0.27), (0.26, 0.12)) * soft(0.7, 1.0, p[:, 2])
        d[:, 1] += 0.035 * k
        d[:, 2] += 0.022 * k
        return d

    # ---- brows ---------------------------------------------------------------------------------------------------

    def _brow(self, p):
        e = self.h.f['eye']
        x, y = np.abs(p[:, 0]), p[:, 1]
        c = e['y'] + 0.205
        front = soft(0.55, 0.95, p[:, 2])
        dy = y - c
        fall = np.where(dy > 0, np.exp(-(dy / 0.26) ** 2), np.exp(-(dy / 0.095) ** 2))
        whole = np.exp(-(np.maximum(np.abs(x - 0.34) - 0.12, 0) / 0.20) ** 2) * fall * front
        inner = np.exp(-((x - 0.13) / 0.14) ** 2) * fall * front
        outer = np.exp(-((x - 0.58) / 0.16) ** 2) * fall * front
        return whole, inner, outer

    def _slide(self, p, d):
        """Keeps the skin at its height over the bone while it slides."""
        m = (np.abs(d).sum(1) > 1e-4) & (p[:, 2] > 0.8)
        if m.any():
            q = p[m] + d[m]
            z0, z1 = depth(self.h, p[m, 0], p[m, 1]), depth(self.h, q[:, 0], q[:, 1])
            d[m, 2] += np.clip(z1 - z0, -0.08, 0.08)
        return d

    def brow_up(self, p, side):
        whole, inner, _ = self._brow(p)
        d = np.zeros_like(p)
        d[:, 1] = (0.105 * whole + 0.015 * inner) * soft(-0.05, 0.05, p[:, 0] * side)
        return self._slide(p, d)

    def brow_down(self, p):
        whole, inner, _ = self._brow(p)
        d = np.zeros_like(p)
        d[:, 1] = -0.046 * whole - 0.050 * inner
        d[:, 0] = -np.sign(p[:, 0]) * 0.036 * inner * soft(0.0, 0.10, np.abs(p[:, 0]))
        d = self._slide(p, d)
        d[:, 2] += 0.018 * inner
        return d

    def brow_sad(self, p):
        _, inner, outer = self._brow(p)
        d = np.zeros_like(p)
        d[:, 1] = 0.125 * inner - 0.055 * outer
        d[:, 0] = -np.sign(p[:, 0]) * 0.022 * inner * soft(0.0, 0.10, np.abs(p[:, 0]))
        return self._slide(p, d)

    # ---- mouth ---------------------------------------------------------------------------------------------------

    def _mouth(self, p, reach=0.30):
        """Place along the lips (0 middle … 1 corner), and how much a point belongs to the mouth."""
        m = self.h.f['mouth']
        x, y = np.abs(p[:, 0]), p[:, 1]
        xc = np.minimum(x, m['half'])
        off = np.hypot(np.maximum(x - m['half'], 0), np.maximum(np.maximum(y - self.h.lip_top(xc), self.h.lip_low(xc) - y), 0))
        front = soft(0.85, 1.15, p[:, 2])
        return np.minimum(x / m['half'], 1.0), soft(reach, 0.0, off) * front, off

    def _cheek(self, p):
        e, m = self.h.f['eye'], self.h.f['mouth']
        y = e['y'] - 0.36
        return gauss(np.abs(p[:, 0]), p[:, 1], (e['x'] + 0.075, y), (0.21, 0.17)) * soft(0.6, 1.0, p[:, 2])

    def smile(self, p):
        t, w, _ = self._mouth(p, 0.36)
        s = np.sign(p[:, 0]) * soft(0.0, 0.03, np.abs(p[:, 0]))
        c = self._cheek(p)
        d = np.zeros_like(p)
        d[:, 0] = s * (0.058 * t ** 1.2 * w + 0.014 * c)
        d[:, 1] = (0.074 * t ** 1.8 - 0.010 * (1 - t * t)) * w + 0.040 * c
        d[:, 2] = -0.050 * t * t * w + 0.034 * c
        return d

    def smirk(self, p):
        """One corner up, on the character's right."""
        side = soft(0.10, -0.10, p[:, 0])
        d = self.smile(p) * (1.12 * side)[:, None]
        t, w, _ = self._mouth(p, 0.24)
        d[:, 0] -= 0.012 * w * (1 - t * t)
        return d

    def frown(self, p):
        t, w, _ = self._mouth(p, 0.30)
        m = self.h.f['mouth']
        d = np.zeros_like(p)
        d[:, 1] = (-0.052 * t ** 1.7 + 0.012 * (1 - t * t)) * w
        d[:, 0] = np.sign(p[:, 0]) * 0.010 * t * t * w
        d[:, 2] = -0.012 * t * t * w
        chin = gauss(p[:, 0], p[:, 1], (0, m['y'] - 0.20), (0.15, 0.09)) * soft(1.0, 1.2, p[:, 2])
        d[:, 1] += 0.014 * chin
        d[:, 2] += 0.012 * chin
        return d

    def jaw(self, p, low):
        """How much of the jaw's swing a point takes."""
        m = self.h.f['mouth']
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        cheek = soft(m['y'] + 0.33, m['y'] - 0.10, y)
        k = soft(m['half'] * 0.95, m['half'] + 0.16, x)
        # Both lips meet halfway in the corners, so that the opening is round.
        c = np.sqrt(np.clip(1 - np.minimum(x / m['half'], 1) ** 2.6, 0, 1))
        c = 1 - (1 - c) * soft(0.20, 0.0, self._mouth(p)[2]) * soft(0.85, 1.15, z)
        w = (0.5 + (low - 0.5) * c) * (1 - k) + cheek * (0.35 + 0.65 * low) * k
        chin = self.h.f['chin'][0][1] - self.h.f['chin'][1][1]
        throat = soft(chin - 0.42, chin - 0.02, y)
        back = soft(0.30, 0.85, z)
        return w * throat * back

    def swing(self, p, w, angle=0.235):
        pivot = np.array([0, self.h.f['ear']['y'] - 0.02, self.h.f['ear']['z'] + 0.02])
        a = angle * w
        q = p - pivot
        c, s = np.cos(a), np.sin(a)
        return np.stack([np.zeros(len(p)), q[:, 1] * c - q[:, 2] * s - q[:, 1], q[:, 1] * s + q[:, 2] * c - q[:, 2]], 1)

    def open(self, p, low):
        t, w, _ = self._mouth(p, 0.20)
        d = self.swing(p, self.jaw(p, low))
        s = np.sign(p[:, 0])
        d[:, 0] -= s * 0.030 * t ** 2 * w  # an open mouth is rounder
        d[:, 1] += 0.012 * (1 - low) * (1 - t * t) * w
        return d

    def pucker(self, p, low):
        t, w, off = self._mouth(p, 0.20)
        m = self.h.f['mouth']
        d = np.zeros_like(p)
        d[:, 0] = -0.36 * np.clip(p[:, 0], -m['half'] * 1.1, m['half'] * 1.1) * w
        d[:, 1] = 0.10 * (p[:, 1] - m['y']) * soft(0.10, 0.0, off) * w
        d[:, 2] = (0.075 * (1 - 0.35 * t * t)) * w
        return d

    def grin(self, p, low):
        t, w, _ = self._mouth(p, 0.26)
        m = self.h.f['mouth']
        lift = soft(m['y'] + m['up'] + 0.15, m['y'] + m['up'] * 0.4, p[:, 1])
        drop = soft(m['y'] - m['low'] - 0.14, m['y'] - m['low'] * 0.4, p[:, 1])
        mid = 1 - t ** 2.6
        d = np.zeros_like(p)
        d[:, 0] = np.sign(p[:, 0]) * 0.024 * t * w
        d[:, 1] = (0.060 * mid * lift * (1 - low) - 0.026 * mid * drop * low) * w
        d[:, 2] = -0.014 * w
        return d

    # ---- all of them ---------------------------------------------------------------------------------------------

    def all(self, p, low=None, lid=None, names=NAMES):
        p = np.asarray(p, float)
        low = self.lower(p) if low is None else low
        lid = self.upper_lid(p) if lid is None else lid
        do = dict(blinkL=lambda: self.blink(p, lid, 1), blinkR=lambda: self.blink(p, lid, -1), wide=lambda: self.wide(p, lid), squint=lambda: self.squint(p, lid),
                  browUpL=lambda: self.brow_up(p, 1), browUpR=lambda: self.brow_up(p, -1), browDown=lambda: self.brow_down(p), browSad=lambda: self.brow_sad(p),
                  smile=lambda: self.smile(p), smirk=lambda: self.smirk(p), frown=lambda: self.frown(p), open=lambda: self.open(p, low), pucker=lambda: self.pucker(p, low), grin=lambda: self.grin(p, low))
        return {k: do[k]() for k in names}


def depth(head, x, y, z0=2.1):
    """The skin's z straight behind a point seen from the front, leaving out the finer features."""
    p = np.stack([np.abs(x), y, np.full(len(x), z0)], 1).astype(np.float32)
    for _ in range(50):
        p[:, 2] -= np.clip(head.masses(p), -0.03, 0.2) * 0.8
    return p[:, 2].astype(float)
