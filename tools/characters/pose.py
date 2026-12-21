"""Turns a standing MakeHuman shape into a seated player in game space, with the skeleton the game drives.

Game space: 1 unit = 2 cm, y up, the player faces −z, the origin is on the floor under the seat. The bind
pose is the pose the characters hold most of the time (hands on the felt), solved with the same two-bone
arm IK as game/src/three/characters/rig.ts, so clothes are fitted, creased and weighted in that pose.
"""
import numpy as np

import human as H

UNIT = 5.0  # game units per decimetre
HIPS_Y = 26.0
REST = {'r': np.array([10.5, 40.9, -15.0]), 'l': np.array([-10.5, 40.9, -15.0])}
FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky']


def unit(v):
    return v / max(np.linalg.norm(v), 1e-12)


def rot(axis, a):
    x, y, z = unit(np.asarray(axis, float))
    c, s = np.cos(a), np.sin(a)
    C = 1 - c
    return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])


def euler_xyz(x, y, z):
    return rot([1, 0, 0], x) @ rot([0, 1, 0], y) @ rot([0, 0, 1], z)


def frame(frm, to, side):
    """The basis solveArm() gives a bone: −y from joint to joint, z toward `side`. Columns are the axes."""
    y = unit(frm - to)
    x = unit(np.cross(y, side))
    z = np.cross(x, y)
    return np.stack([x, y, z], 1)


def ik(S, l1, l2, target, pole):
    d = target - S
    L = np.clip(np.linalg.norm(d), abs(l1 - l2) + 0.01, (l1 + l2) * 0.999)
    d = unit(d)
    bend = pole - S
    bend = unit(bend - d * bend.dot(d))
    a = np.arccos(np.clip((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1))
    E = S + d * np.cos(a) * l1 + bend * np.sin(a) * l1
    return E, S + d * L, bend


def to_game(p):
    p = np.asarray(p, float)
    return np.stack([-p[..., 0], p[..., 1], -p[..., 2]], -1) * UNIT


def twist_weights(names, w, J, v):
    """Splits the forearm's weight over three bones along its length, so the wrist can turn without pinching."""
    names = list(names)
    for s in ('l', 'r'):
        i = names.index(f'lowerarm_{s}')
        a, b = J[f'lowerarm_{s}'][0], J[f'hand_{s}'][0]
        ax = b - a
        t = np.clip(((v - a) @ ax) / ax.dot(ax), 0, 1)
        k = np.stack([np.clip(1 - t / 0.42, 0, 1), np.clip(1 - np.abs(t - 0.45) / 0.42, 0, 1), np.clip((t - 0.45) / 0.42, 0, 1)], 1)
        k /= k.sum(1, keepdims=True)
        base = w[:, i].copy()
        w = np.concatenate([w, (base * k[:, 1])[:, None], (base * k[:, 2])[:, None]], 1)
        w[:, i] = base * k[:, 0]
        names += [f'foretw1_{s}', f'foretw2_{s}']
        # The top of the upper arm turns less than the elbow does, so a sleeve never wrings at the shoulder.
        i = names.index(f'upperarm_{s}')
        a, b = J[f'upperarm_{s}'][0], J[f'lowerarm_{s}'][0]
        ax = b - a
        t = np.clip(1 - np.clip(((v - a) @ ax) / ax.dot(ax), 0, 1) / 0.6, 0, 1)
        base = w[:, i].copy()
        w = np.concatenate([w, (base * t)[:, None]], 1)
        w[:, i] = base * (1 - t)
        names += [f'armtw_{s}']
    return names, w


class Seated:
    """Holds the posed mesh, joints and everything the game needs to drive the skeleton."""

    def __init__(self, v, hips_y=HIPS_Y, splay=0.16, rest=REST):
        self.standing = v
        J = H.joints(v)
        names, w = H.rig_weights()
        names, w = twist_weights(names, w.copy(), J, v)
        self.names, self.w = names, w
        off = np.array([0, hips_y, 0]) - to_game(J['pelvis'][0]) * [0, 1, 1]
        self.offset = off
        P = {k: to_game(a[0]) + off for k, a in J.items()}
        T = {k: to_game(a[1]) + off for k, a in J.items()}
        X = to_game(v) + off
        parent = {k: b.get('parent') or None for k, b in H.rig().items()}
        for s in ('l', 'r'):
            parent[f'foretw1_{s}'] = parent[f'foretw2_{s}'] = f'lowerarm_{s}'
            P[f'foretw1_{s}'] = P[f'lowerarm_{s}'] * 0.55 + P[f'hand_{s}'] * 0.45
            P[f'foretw2_{s}'] = P[f'lowerarm_{s}'] * 0.13 + P[f'hand_{s}'] * 0.87
            parent[f'armtw_{s}'] = parent[f'upperarm_{s}']
            P[f'armtw_{s}'] = P[f'upperarm_{s}'].copy()
        parent.pop('Root', None)
        for k in list(parent):
            if parent[k] == 'Root':
                parent[k] = None
        self.parent = parent

        R = {k: np.eye(3) for k in names}
        N = {}
        control = {}
        order = self._order(parent)
        self.order = order
        arms = {}
        for s in ('l', 'r'):
            S, E, W = P[f'upperarm_{s}'], P[f'lowerarm_{s}'], P[f'hand_{s}']
            l1, l2 = np.linalg.norm(E - S), np.linalg.norm(W - E)
            d = unit(W - S)
            bend = unit((E - S) - d * (E - S).dot(d))
            F_arm, F_fore = frame(S, E, bend), frame(E, W, bend)
            knuckles = (P[f'index_01_{s}'] + P[f'pinky_01_{s}']) / 2
            y = unit(W - knuckles)
            across = P[f'index_01_{s}'] - P[f'pinky_01_{s}']
            x = across if s == 'r' else -across
            x = unit(x - y * x.dot(y))
            F_hand = np.stack([x, y, np.cross(x, y)], 1)
            sign = 1 if s == 'r' else -1
            E2, W2, bend2 = ik(S, l1, l2, rest[s], np.array([sign * 22.0, 30.0, 6.0]))
            C_arm, C_fore = frame(S, E2, bend2), frame(E2, W2, bend2)
            C_hand = euler_xyz(np.pi / 2, np.pi, 0)
            R[f'upperarm_{s}'] = R[f'armtw_{s}'] = C_arm @ F_arm.T
            R[f'lowerarm_{s}'] = C_fore @ F_fore.T
            R[f'hand_{s}'] = C_hand @ F_hand.T
            control[f'arm{s.upper()}'] = C_arm
            control[f'fore{s.upper()}'] = C_fore
            control[f'hand{s.upper()}'] = C_hand
            arms[s] = dict(l1=l1, l2=l2, elbow=E2, wrist=W2, axis=unit(W2 - E2))
            q = R[f'lowerarm_{s}'].T @ R[f'hand_{s}']
            tw = self._twist(q, unit(W - E))
            R[f'foretw1_{s}'] = R[f'lowerarm_{s}'] @ rot(W - E, tw * 0.45)
            R[f'foretw2_{s}'] = R[f'lowerarm_{s}'] @ rot(W - E, tw * 0.88)
            for f in FINGERS:
                for k in ('01', '02', '03'):
                    R[f'{f}_{k}_{s}'] = R[f'hand_{s}']
            # Legs: thighs forward with a little splay, shins straight down, feet flat.
            H0, K0, A0 = P[f'thigh_{s}'], P[f'calf_{s}'], P[f'foot_{s}']

            def leg(a, b):
                y = unit(a - b)
                x = unit(np.array([1.0, 0, 0]) - y * y[0])
                return np.stack([x, y, np.cross(x, y)], 1)

            C_thigh = rot([0, 1, 0], -sign * splay) @ rot([1, 0, 0], np.pi / 2)
            # Long shins tuck back under the chair, so every foot rests on the floor.
            knee_y = hips_y + (H0 - P['pelvis'])[1]
            ankle = abs(A0[1] - X[:, 1].min()) if False else (A0[1] - X[H.vertex_groups()['body']][:, 1].min())
            tuck = np.arccos(np.clip((knee_y - ankle) / np.linalg.norm(K0 - A0), -1, 1)) if knee_y - ankle < np.linalg.norm(K0 - A0) else 0.0
            C_shin = rot([0, 1, 0], -sign * splay) @ rot([1, 0, 0], -tuck)
            C_foot = rot([0, 1, 0], -sign * splay)
            R[f'thigh_{s}'] = C_thigh @ leg(H0, K0).T
            R[f'calf_{s}'] = C_shin @ leg(K0, A0).T
            R[f'foot_{s}'] = R[f'ball_{s}'] = C_foot
            control[f'thigh{s.upper()}'] = C_thigh
            control[f'shin{s.upper()}'] = C_shin
        for k in order:
            p = parent[k]
            N[k] = P[k].copy() if p is None else N[p] + R[p] @ (P[k] - P[p])
        self.R, self.P0, self.P = R, P, N
        self.tail = {k: N[k] + R[k] @ (T[k] - P[k]) for k in T if k in N}
        self.control, self.arms = control, arms
        self.X0 = X
        self.v = self.skin(X)

    @staticmethod
    def _order(parent):
        out = []

        def go(k):
            out.append(k)
            for c, p in parent.items():
                if p == k:
                    go(c)

        for k, p in parent.items():
            if p is None:
                go(k)
        return out

    @staticmethod
    def _twist(m, axis):
        """Signed rotation of matrix m about an axis (the twist part of a swing–twist split)."""
        w = np.sqrt(max(0.0, 1 + np.trace(m))) / 2
        if w < 1e-6:
            return np.pi
        q = np.array([m[2, 1] - m[1, 2], m[0, 2] - m[2, 0], m[1, 0] - m[0, 1]]) / (4 * w)
        a = 2 * np.arctan2(q.dot(axis), w)
        return (a + np.pi) % (2 * np.pi) - np.pi

    def skin(self, X, w=None):
        w = self.w if w is None else w
        out = np.zeros_like(X)
        for j, k in enumerate(self.names):
            wi = w[:, j]
            m = wi > 1e-6
            if k == 'Root' or not m.any():
                continue
            out[m] += wi[m, None] * ((X[m] - self.P0[k]) @ self.R[k].T + self.P[k])
        return out

    def head_delta(self, d):
        """A face shape's offsets (standing space, already scaled with the head) in game space."""
        return np.stack([-d[:, 0], d[:, 1], -d[:, 2]], -1) * UNIT
