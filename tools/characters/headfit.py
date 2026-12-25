"""Draws the base mesh onto a head's design (headform.py), so that its good points stay (clean loops round the eyes and
the mouth, skin weights, texture layout) and its own anatomy goes.

The loops of the lids and the lips are laid exactly along the design's curves; a smooth warp carries the rest near its
place; then the skin is drawn onto the design and evened out until, once subdivided, it lies on it.
"""
from collections import defaultdict
from functools import lru_cache

import numpy as np
from scipy import sparse
from scipy.interpolate import RBFInterpolator

import headform as HF
import human as H
import stage

# One vertex on each loop, from the opening outward (negative: inward, over the edge and into the lining).
EYE = {-1: 7774, 0: 7748, 1: 13352, 2: 6785, 3: 11465, 4: 6787, 5: 6789, 6: 11515, 7: 6874, 8: 6930, 9: 6947, 10: 6953}
EYE_IN = [7800, 7826, 7852, 7878, 7925, 7951, 7977, 8003, 8030]
MOUTH = {-2: 520, -1: 474, 0: 468, 1: 509, 2: 467, 3: 466, 4: 455, 5: 362, 6: 5342}
MOUTH_IN = [537, 554, 571, 588, 605, 622, 639, 656, 673, 690]


@lru_cache(None)
def topology():
    """Neighbours, faces round an edge, and the body's faces, of the base mesh's skin."""
    v, _, faces, _, g = H.base_mesh()
    body = [tuple(q) for q, x in zip(faces, g) if x == 'body']
    adj, ef = defaultdict(set), defaultdict(set)
    for i, q in enumerate(body):
        for a, b in zip(q, (*q[1:], q[0])):
            adj[a].add(b)
            adj[b].add(a)
            ef[frozenset((a, b))].add(i)
    return body, adj, ef


def loop(a):
    """The closed edge loop through a vertex that runs most nearly sideways there."""
    v = H.base_mesh()[0]
    _, adj, ef = topology()
    b = max(adj[a], key=lambda k: abs((v[k] - v[a])[0]) / np.linalg.norm(v[k] - v[a]))
    out = [a, b]
    while True:
        side = ef[frozenset(out[-2:])]
        c = next(k for k in adj[out[-1]] if k != out[-2] and not (ef[frozenset((out[-1], k))] & side))
        if c == a:
            return np.array(out)
        out.append(c)


@lru_cache(None)
def mirror():
    """The vertex on the other side of the face for every vertex of the skin (and of the eyes, teeth and tongue)."""
    from scipy.spatial import cKDTree
    v = H.base_mesh()[0]
    out = np.arange(len(v))
    d, i = cKDTree(v).query(v * [-1, 1, 1])
    out[d < 0.004] = i[d < 0.004]
    return out


@lru_cache(None)
def neighbours():
    """The average of the points next to each, as weights."""
    n = len(H.base_mesh()[0])
    _, _, ef = topology()
    e = np.array([tuple(x) for x in ef])
    m = sparse.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr()
    return sparse.diags(1 / np.maximum(np.asarray(m.sum(1)).ravel(), 1)) @ m


@lru_cache(None)
def limit():
    """Where a vertex of a subdivided surface ends up, as weights of the vertices round it (Catmull–Clark's limit rule)."""
    n = len(H.base_mesh()[0])
    body, adj, _ = topology()
    r, c, w = [], [], []
    face = defaultdict(list)
    for q in body:
        for k in q:
            face[k].append(q)
    for a, fs in face.items():
        m = len(fs)
        k = 1 / (m * (m + 5))
        r.append(a), c.append(a), w.append(m * m * k)
        for b in adj[a]:
            r.append(a), c.append(b), w.append(4 * k)
        for q in fs:
            j = q.index(a)
            r.append(a), c.append(q[(j + 2) % 4]), w.append(k)
    m = sparse.coo_matrix((w, (r, c)), shape=(n, n)).tocsr()
    rest = np.asarray(m.sum(1)).ravel() == 0
    return m + sparse.diags(rest.astype(float))


# ---------------------------------------------------------------------------

def _depth(head, x, y, z0=2.1):
    """The skin's z straight behind a point seen from the front."""
    p = np.stack([x, y, np.full(len(x), z0)], 1).astype(np.float32)
    for _ in range(60):
        p[:, 2] -= np.clip(head(p), -0.03, 0.2) * 0.8
    return p[:, 2]


def eye_targets(head):
    """Limit positions for the loops of the left eye: (indices, points). x > 0."""
    e = head.f['eye']
    n = H.base_mesh()[0]
    half, r, thick = e['half'], e['r'], e['thick']
    c = np.array([e['x'], e['y'], e['z']])
    cs, sn = np.cos(e['tilt']), np.sin(e['tilt'])
    world = lambda q: np.stack([q[:, 0] * cs - q[:, 1] * sn, q[:, 0] * sn + q[:, 1] * cs, q[:, 2]], 1) + c
    # The margin as a closed curve, finely sampled, with its outward direction.
    t = np.linspace(-1, 1, 400) * half
    up, low = np.stack([t, head.lid_up(t)], 1), np.stack([t, head.lid_low(t)], 1)
    ring = np.concatenate([up[:-1], low[::-1][:-1]])
    for _ in range(14):  # soft corners
        ring = 0.25 * np.roll(ring, 1, 0) + 0.5 * ring + 0.25 * np.roll(ring, -1, 0)
    d = np.roll(ring, -1, 0) - np.roll(ring, 1, 0)
    out = np.stack([-d[:, 1], d[:, 0]], 1) / np.linalg.norm(d, axis=1, keepdims=True)
    if (out * ring).sum() < 0:
        out = -out
    ids, pts = [], []
    # How far each loop lies outside the margin, and how far in front of the ball (None: on the design's skin).
    lay = {-1: (0.000, 0.004), 0: (0.000, 0.35 * thick), 1: (0.0015, 0.70 * thick), 2: (0.007, None), 3: (0.016, None), 4: (0.027, None), 5: (0.040, None), 6: (0.055, None), 7: (0.074, None)}
    # Where along the margin each column sits: by its place on the base's own margin.
    L0 = loop(EYE[0])
    q = n[L0][:, :2]
    a0, a1 = np.argmin(q[:, 0]), np.argmax(q[:, 0])
    span = (q[:, 0] - q[a0, 0]) / (q[a1, 0] - q[a0, 0])
    mid = q[a0, 1] + (q[a1, 1] - q[a0, 1]) * span
    m = len(ring) // 2
    want = np.where(q[:, 1] >= mid, span * (m - 1), 2 * m - 1 - span * (m - 1)).astype(int) % len(ring)
    # Even the columns out along the curve: the base crowds them into the corners.
    order = np.argsort(want)
    even = np.linspace(0, len(ring), len(order), endpoint=False)
    s = np.empty(len(order))
    s[order] = 0.55 * want[order] + 0.45 * (even - even[0] + want[order][0])
    s = s.astype(int) % len(ring)
    column = {}
    for i, k in zip(L0, s):
        column[int(i)] = int(k)
    _, adj, _ = topology()
    prev, col = L0, column
    for k in range(-1, 8):
        L = loop(EYE[k])
        if k == 0:
            here = column
        else:
            ref = L0 if k == -1 else prev
            rc = column if k == -1 else col
            refs = set(int(i) for i in ref)
            here = {int(i): rc[next(int(b) for b in adj[int(i)] if int(b) in refs)] for i in L}
        if k >= 0:
            prev, col = L, here
        j = np.array([here[int(i)] for i in L])
        h, lift = lay[k]
        flat = ring[j] + out[j] * h
        if lift is None:
            w = world(np.concatenate([flat, np.zeros((len(flat), 1))], 1))
            w[:, 2] = _depth(head, w[:, 0], w[:, 1])
        else:
            z = np.sqrt(np.clip((r + lift) ** 2 - (flat ** 2).sum(1), 1e-4, None))
            w = world(np.concatenate([flat, z[:, None]], 1))
        ids.append(L)
        pts.append(w)
    return ids, pts


def _lid_corner(head, t):
    """A corner of the left eye: −1 by the nose, 1 at the temple."""
    e = head.f['eye']
    x = t * e['half']
    y = (float(head.lid_up(np.float32(x))) + float(head.lid_low(np.float32(x)))) / 2
    z = np.sqrt(max(e['r'] ** 2 - x * x - y * y, 1e-4))
    c, s = np.cos(e['tilt']), np.sin(e['tilt'])
    return np.array([e['x'] + x * c - y * s, e['y'] + x * s + y * c, e['z'] + z])


def mouth_targets(head):
    """Limit positions for the loops of the lips."""
    m = head.f['mouth']
    n = H.base_mesh()[0]
    # Height within a lip: 0 where the lips meet, 1 at the edge of the red.
    lay = {-1: 0.0, 0: 0.018, 1: 0.30, 2: 0.64, 3: 0.90, 4: 1.03}
    beyond = {5: 0.024, 6: 0.056}  # and how far outside the red
    ids, pts = [], []

    def contour(t, upper):
        x = np.sign(t) * np.abs(t) ** 0.92 * m['half']
        ax = np.minimum(np.abs(x), m['half'])
        return x, head.lip_line(ax), np.where(upper, head.lip_top(ax), head.lip_low(ax))

    for k in (*lay, *beyond):
        L = loop(MOUTH[k])
        q = n[L]
        t = q[:, 0] / np.abs(q[:, 0]).max()
        yc = q[np.argmax(np.abs(q[:, 0])), 1]
        # The loop's lower half lies below the line between its corners.
        upper = q[:, 1] > np.interp(np.abs(t), [0, 1], [(q[np.abs(t) < 0.1][:, 1]).mean(), yc])
        if k in lay:
            u = lay[k]
            x, line, edge = contour(t, upper)
            x = x * (0.93 + 0.07 * u)
            y = line + (edge - line) * u + np.where(upper, 1, -1) * 0.016 * u * HF.soft(0.75, 1.0, np.abs(t)) * (np.abs(t) < 0.999)
        else:
            x, _, y = contour(t, upper)
            tt = np.clip(t + 0.02, -1, 1), np.clip(t - 0.02, -1, 1)
            (x1, _, y1), (x0, _, y0) = contour(tt[0], upper), contour(tt[1], upper)
            nx, ny = -(y1 - y0), x1 - x0
            f = np.where(upper, 1, -1) / np.maximum(np.hypot(nx, ny), 1e-6)
            turn = HF.soft(0.80, 1.0, np.abs(t))  # round the corner of the mouth
            # Over the dip in the middle of the lip they would all crowd together: there they go straight up.
            nx, ny = nx * f * (1 - turn) * HF.soft(0.0, 0.34, np.abs(t)) + np.sign(t) * turn, ny * f * (1 - turn)
            ln = np.maximum(np.hypot(nx, ny), 1e-6)
            x, y = x + nx / ln * beyond[k], y + ny / ln * beyond[k]
        z = _depth(head, x, y)
        if k == -1:  # just out of sight; at the corners they stay at the surface, or there would be a black pit
            z = z - 0.002 - 0.010 * HF.soft(1.0, 0.55, np.abs(t))
        ids.append(L)
        pts.append(np.stack([x, y, z], 1))
    return ids, pts


EAR = np.array([0.705, 7.090, 0.490])  # where the base's ear grows out of the head


def ear_place(head):
    """Carries the base's (left) ear to its place on the design: size, and how far it stands off."""
    e = head.f['ear']
    q = np.array([[1.3, e['y'], e['z']]], np.float32)
    for _ in range(60):
        q[:, 0] -= np.clip(head(q), -0.05, 0.2) * 0.8
    root = np.array([q[0, 0] - 0.012, e['y'], e['z']])
    a, b = e.get('off', 0.0), e.get('lean', 0.0)

    def f(p):
        d = (p - EAR) * e['size']
        # Turned forward about its front edge, and tipped back a little.
        x, z = d[:, 0], d[:, 2] - 0.13
        x, z = x * np.cos(a) - z * np.sin(a), x * np.sin(a) + z * np.cos(a) + 0.13
        y, z = d[:, 1] * np.cos(b) + z * np.sin(b), z * np.cos(b) - d[:, 1] * np.sin(b)
        return root + np.stack([x, y, z], 1)
    return f


# Points the base's face is carried by, besides the loops of the eyes and mouth: neutral → where the design has them.
def _marks(head):
    f = head.f
    nz, (ty, tz) = f['nose'], f['nose']['tip']
    pairs = []

    def put(a, b, both=True):
        pairs.append((a, b))
        if both and abs(a[0]) > 1e-3:
            pairs.append(((-a[0], *a[1:]), (-b[0], *b[1:])))

    front = lambda x, y: (x, y, float(_depth(head, np.array([x]), np.array([y]))[0]))
    chin = f['chin'][0][1] - f['chin'][1][1]
    crown = f['skull'][0][1] + f['skull'][1][1]
    put((0, 6.930, 1.681), front(0, ty))
    put((0, 6.805, 1.573), front(0, ty - nz['ball'] * 1.05))
    put((0.165, 6.885, 1.500), front(nz['wing'][0] + nz['wr'][0] * 0.95, nz['wing'][1] + 0.01))
    put((0.12, 6.96, 1.56), front(nz['wing'][0] * 0.9, nz['wing'][1] + 0.050))
    put((0, 7.28, 1.515), front(0, nz['root'] - 0.03))
    put((0, 7.10, 1.59), front(0, (nz['root'] + ty) / 2))
    put((0, 6.33, 1.44), front(0, chin + 0.09))
    put((0, 6.44, 1.45), front(0, f['mouth']['y'] - f['mouth']['low'] - 0.055))
    put((0, 7.62, 1.46), front(0, 7.62))
    put((0, 8.00, 1.27), front(0, 7.98))
    put((0, 8.49, 0.30), (0, crown, f['skull'][0][2] - 0.08))
    put((0, 7.60, -0.39), (0, 7.60, f['skull'][0][2] - f['skull'][1][2]))
    for y in (7.30, 7.70, 8.10):  # the sides of the skull, just in front of the ears
        q = np.array([[1.3, y, 0.62]], np.float32)
        for _ in range(60):
            q[:, 0] -= np.clip(head(q), -0.05, 0.2) * 0.8
        b = H.base_mesh()[0][H.vertex_groups()['body']]
        near = b[(np.abs(b[:, 1] - y) < 0.10) & (np.abs(b[:, 2] - 0.62) < 0.12) & (b[:, 0] > 0.4)]
        put((near[:, 0].mean(), y, 0.62), (float(q[0, 0]), y, 0.62))
    for x, y in ((0.36, 6.42), (0.55, 6.62)):  # along the jaw
        q = np.array([[x * 1.6, y - 0.15, 1.35 - x]], np.float32)
        aim = np.array([0, 6.95, 0.75]) - q[0]
        aim = (aim / np.linalg.norm(aim)).astype(np.float32)
        for _ in range(60):
            q += np.clip(head(q), -0.05, 0.2)[:, None] * 0.8 * aim
        b = H.base_mesh()[0][H.vertex_groups()['body']]
        s = np.array([[x * 1.6, y - 0.15, 1.35 - x]])
        k = np.argmin(np.linalg.norm(np.cross(b - s, aim), axis=1) + 10 * (np.linalg.norm(b - s, axis=1) > 0.75))
        put(tuple(b[k]), tuple(q[0]))
    ear = ear_place(head)
    for d in ((0, 0.30, 0), (0, -0.30, 0), (0, 0, 0.17), (0, 0, -0.17), (0.10, 0, 0)):
        q = EAR + np.array(d)
        put(tuple(q), tuple(ear(q[None])[0]))
    for x, y, z in ((0, 5.6, 0.55), (0.5, 5.6, 0.0), (0, 5.6, -0.45)):
        put((x, y, z), (x, y, z))
    a, b = zip(*pairs)
    return np.array(a, float), np.array(b, float)


@lru_cache(None)
def zones():
    """What is what on the base's head: masks over all vertices."""
    v = H.base_mesh()[0]
    body = np.zeros(len(v), bool)
    body[H.vertex_groups()['body']] = True
    import skin as K
    _, lab = K.layout()
    _, _, faces, fuv, g = H.base_mesh()
    ear, lining = np.zeros(len(v), bool), np.zeros(len(v), bool)
    for q, u, x in zip(faces, fuv, g):
        if x == 'body':
            for a, b in zip(q, u):
                if lab[b] == 'mouth':
                    lining[a] = True
    ear = body & (np.abs(v[:, 0]) > 0.60) & (((v[:, 2] - EAR[2]) / 0.160) ** 2 + ((v[:, 1] - EAR[1]) / 0.290) ** 2 < 1)
    for i in EYE_IN:
        L = loop(i)
        lining[L] = lining[mirror()[L]] = True
    for i in MOUTH_IN + [MOUTH[-2]]:
        lining[loop(i)] = True
    # Whatever is behind the last loop of the socket, and up the nose.
    ball = np.zeros(len(v), bool)
    for s in (1, -1):
        ball |= np.linalg.norm(v - [s * 0.3077, 7.284, 1.24], axis=1) < 0.20
    lining |= body & ball & (v[:, 2] < 1.20)
    return dict(body=body, ear=ear & body, lining=lining & body)


def fit(name, rounds=70):
    """The base mesh in the shape of a design: positions for every vertex (only the head's are changed), and the design."""
    head = HF.Head(HF.FORMS[name])
    return stage.kept('fit', stage.digest(head.f, rounds, files=('headform.py', 'headfit.py')), lambda: _fit(head, rounds)), head


def _fit(head, rounds):
    n, mir = H.base_mesh()[0], mirror()
    z = zones()
    ids, pts = eye_targets(head)
    mi, mp = mouth_targets(head)
    pin, at = [], []
    for i, p in zip(ids, pts):
        pin += [i, mir[i]]
        at += [p, p * [-1, 1, 1]]
    pin, at = np.concatenate(pin + mi), np.concatenate(at + mp)
    # The outer loops need not be exact: held there themselves, they leave the inner ones room to settle.
    loose = np.zeros(len(n), bool)
    for i in [EYE[k] for k in EYE if k >= 4]:
        loose[loop(i)] = loose[mir[loop(i)]] = True
    for i in (MOUTH[5], MOUTH[6]):
        loose[loop(i)] = True
    a, b = _marks(head)
    use = np.r_[np.arange(0, len(pin), 2)]
    A, B_ = np.concatenate([a, n[pin][use]]), np.concatenate([b, at[use]])
    _, first = np.unique(np.round(A, 4), axis=0, return_index=True)
    near = (n[:, 1] > 5.6)
    v = n.copy()
    v[near] = RBFInterpolator(A[first], B_[first], kernel='thin_plate_spline', smoothing=2e-4)(n[near])
    # The skin that lies on the design: all of the head but ears and linings, fading out down the neck.
    skin = z['body'] & (n[:, 1] > 5.9) & ~z['ear'] & ~z['lining']
    neck = HF.soft(5.90, 6.25, n[:, 1]) * skin
    W, L_ = neighbours(), limit()
    ears = np.where(z['ear'] & (n[:, 0] > 0))[0]
    calm = n.copy()
    for _ in range(3):  # fewer, softer folds
        calm = np.where(z['ear'][:, None], 0.5 * calm + 0.5 * (W @ calm), calm)
    v[ears] = ear_place(head)(calm[ears])
    v[mir[ears]] = v[ears] * [-1, 1, 1]
    held = np.zeros(len(n), bool)
    held[pin] = True
    goal = np.zeros_like(n)
    goal[pin] = at
    free = skin & ~held
    near_ear = np.asarray((neighbours() @ z['ear'].astype(float)) > 0).ravel()
    for step in range(rounds):
        x = L_ @ v  # where the surface really is
        if step % 2 == 0 or step > rounds - 12:
            p = x[free].astype(np.float32)
            d = head(p)
            g = head.grad(p)
            g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-6)
            v[free] -= g * (np.clip(d, -0.2, 0.2) * neck[free])[:, None] * 0.9
        v[held] += np.where(loose[:, None], goal - v, goal - x)[held] * 0.8
        if step < rounds - 14:  # even the points out, along the surface only
            s = W @ v - v
            p = v[free].astype(np.float32)
            g = head.grad(p)
            g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-6)
            t = s[free] - (s[free] * g).sum(1, keepdims=True) * g
            v[free] += t * 0.45 * (neck[free] * ~near_ear[free])[:, None]
        v = np.where((mir != np.arange(len(n)))[:, None], (v + v[mir] * [-1, 1, 1]) / 2, v)
        v[np.abs(n[:, 0]) < 1e-4, 0] = 0
    lips = head.f['mouth']  # the corners of the mouth: many short loops meet there, so they are eased into one soft dimple
    d = np.linalg.norm((v - [lips['half'], lips['y'] + lips['corner'], _depth(head, np.array([lips['half']]), np.array([lips['y'] + lips['corner']]))[0]]) * [1, 1, 0.6], axis=1)
    c = np.exp(-(d / 0.034) ** 2) * skin
    c = np.maximum(c, c[mir])
    for t in (-1, 1):  # and round the corners of the eyes the loops are spaced evenly
        q = _lid_corner(head, t)
        d = np.linalg.norm((v - q) * [1, 1, 0.7], axis=1)
        k = HF.soft(0.035, 0.070, d) * HF.soft(0.20, 0.13, d) * skin
        k = np.maximum(k, k[mir])
        for i in [EYE[j] for j in range(-1, 5)]:
            k[loop(i)] = k[mir[loop(i)]] = 0
        c = np.maximum(c, k)
    for _ in range(14):
        v += (W @ v - v) * (0.55 * c)[:, None]
    # Under the chin the designed head meets a neck that is the body's own: between the two the skin simply spans.
    c = HF.soft(5.62, 5.90, n[:, 1]) * HF.soft(6.180, 6.135, n[:, 1]) * HF.soft(0.20, 0.50, n[:, 2]) * z['body'] * ~z['lining']
    for _ in range(90):
        v += (W @ v - v) * (0.6 * c)[:, None]
    # Where the skin still laps over itself (tight corners, the wings of a big nose) it is combed flat.
    exact = np.zeros(len(n), bool)
    for i in [EYE[k] for k in (-1, 0, 1, 2)]:
        exact[loop(i)] = exact[mir[loop(i)]] = True
    for i in [MOUTH[k] for k in (-1, 0, 1)]:  # (the very corners of the mouth may give way)
        exact[loop(i)[np.abs(v[loop(i)][:, 0]) < 0.90 * lips['half']]] = True
    for _ in range(60):
        b = flips(v, head)
        if not len(b):
            break
        m = np.zeros(len(n))
        m[np.unique(b)] = 1
        m = np.maximum(m, 0.6 * (np.asarray(W @ m) > 0)) * skin * ~exact
        i = np.where(m > 0)[0]
        v[i] += (W @ v - v)[i] * (0.5 * m[i])[:, None]
        p = v[i].astype(np.float32)
        g = head.grad(p)
        g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-6)
        v[i] -= g * (np.clip(head(p), -0.05, 0.05) * neck[i])[:, None]
        v = np.where((mir != np.arange(len(n)))[:, None], (v + v[mir] * [-1, 1, 1]) / 2, v)
    # The lining of the socket hugs the ball; the ball, the teeth and the tongue follow.
    e = head.f['eye']
    vg = H.vertex_groups()
    for s, side in ((1, 'l'), (-1, 'r')):
        i = vg[f'helper-{side}-eye']
        c0 = (n[i].min(0) + n[i].max(0)) / 2
        r0 = np.ptp(n[i][:, 0]) / 2
        c = np.array([s * e['x'], e['y'], e['z']])
        v[i] = c + (n[i] - c0) * e['r'] / r0
        for k, j in enumerate(EYE_IN):
            L = loop(j)
            L = L if s > 0 else mir[L]
            q = n[L] - c0
            q = q / np.linalg.norm(q, axis=1, keepdims=True)
            v[L] = c + q * e['r'] * (1.05 if k < 5 else 1.0)
    if head.f['nose'].get('bend'):  # a nose that was broken once: its bridge leans over and comes back
        amount, at, over = head.f['nose']['bend']
        w = HF.soft(0.36, 0.04, np.abs(v[:, 0])) * HF.soft(1.20, 1.45, v[:, 2]) * np.exp(-((v[:, 1] - at) / over) ** 2)
        v[:, 0] += amount * w * z['body']
    return v


def sides(v):
    """Which lip and which lid every vertex of the skin hangs on, read off the loops (faceshapes.py): `low`, `lid`."""
    n, mir = H.base_mesh()[0], mirror()
    low, lid = np.full(len(v), np.nan), np.full(len(v), np.nan)
    for i in (*MOUTH.values(), *MOUTH_IN):
        L = loop(i)
        q = n[L]
        t = np.abs(q[:, 0]) / np.abs(q[:, 0]).max()
        ends = q[t > 0.97][:, 1].mean()
        line = np.interp(t, [0, 1], [(q[t < 0.1][:, 1].min() + q[t < 0.1][:, 1].max()) / 2, ends])
        d = q[:, 1] - line
        low[L] = np.where(t > 0.985, 0.5, (d < 0).astype(float))
    for i in (*EYE.values(), *EYE_IN):
        L = loop(i)
        q = n[L]
        a, b = q[np.argmin(q[:, 0])], q[np.argmax(q[:, 0])]
        up = np.where(q[:, 1] >= np.interp(q[:, 0], [a[0], b[0]], [a[1], b[1]]) - 1e-6, 1.0, -1.0)
        lid[L] = up
        lid[mir[L]] = up
    return low, lid


def shapes(v, head):
    """The face shapes of a fitted head, for every vertex: offsets of the control points whose surface makes the move."""
    return stage.kept('shapes', stage.digest(v, head.f, files=('headform.py', 'headfit.py', 'faceshapes.py')), lambda: _shapes(v, head))


def _shapes(v, head):
    import faceshapes as FS
    names = FS.NAMES
    sh = FS.Shapes(head)
    n, z = H.base_mesh()[0], zones()
    skin = z['body'] & (n[:, 1] > 5.7)
    low, lid = sides(v)
    at = v.copy()
    lm = limit()
    at[skin] = (lm @ v)[skin]
    x = at[skin]
    lo, li = low[skin], lid[skin]
    lo = np.where(np.isnan(lo), sh.lower(x), lo)
    li = np.where(np.isnan(li), sh.upper_lid(x), li)
    out = {}
    for k, d in sh.all(x, lo, li, names).items():
        want = np.zeros_like(v)
        want[skin] = d
        want[z['ear']] = 0
        c = want.copy()
        for _ in range(6):
            c[skin] += 0.8 * (want - lm @ c)[skin]
        out[k] = c
    # Teeth and tongue: the lower ones swing with the jaw.
    if 'open' in out:
        vg = H.vertex_groups()
        for g, w in (('helper-lower-teeth', 1.0), ('helper-tongue', 0.9)):
            out['open'][vg[g]] = sh.swing(v[vg[g]], np.full(len(vg[g]), w))
    return out


def flips(v, head):
    """Faces of the finished skin that look the wrong way: there should be none."""
    body, _, _ = topology()
    z = zones()
    n = H.base_mesh()[0]
    x = limit() @ v
    q = np.array(body)
    q = q[(n[q][:, :, 1].min(1) > 6.2) & ~z['lining'][q].any(1) & ~z['ear'][q].any(1)]
    a = np.cross(x[q[:, 2]] - x[q[:, 0]], x[q[:, 3]] - x[q[:, 1]])
    g = head.grad(x[q].mean(1).astype(np.float32))
    bad = (a * g).sum(1) / np.maximum(np.linalg.norm(a, axis=1) * np.linalg.norm(g, axis=1), 1e-9) < 0.1
    return q[bad]


if __name__ == '__main__':
    import sys
    for k in sys.argv[1:]:
        v, _ = fit(k)
        b = flips(v, _)
        print(k, len(b), 'faces turned over', np.round(H.base_mesh()[0][b].mean(1)[:8], 2).tolist())
