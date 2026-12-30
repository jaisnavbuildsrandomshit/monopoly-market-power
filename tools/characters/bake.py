"""One picture for all of a person's clothes: red and green are the surface's fine shape (the normal's x and y against the
calm form underneath), blue is the shade that lies in folds, under collars and beside seams. Where there is needlework, a fourth channel says so (one
half where metal thread lies, one elsewhere).

The dense garments already carry their flat pattern, so nothing has to be ray traced onto the sheet: every little face is
drawn straight into its place. Seams, hems, stitches and puckers are painted as height in the same flat space.
"""
import numpy as np
from scipy import ndimage

import needle
from cloth import soft
from sew import normals

# How each garment is sewn, in game units (a unit is two centimetres): the groove of a seam, stitches beside an edge.
SEWN = dict(
    default=dict(seam=0.05, wide=0.07, stitch=0.34, thread=0.020, pucker=0.012, beside=0.0),
    shirt=dict(seam=0.05, wide=0.06, stitch=0.0, thread=0.016, pucker=0.022, beside=0.16),
    collar=dict(seam=0.0, wide=0.06, stitch=0.30, thread=0.020, pucker=0.010, beside=0.0),
    lining=dict(seam=0.0, wide=0.06, stitch=0.0, thread=0.0, pucker=0.0, beside=0.0),
    cuff=dict(seam=0.0, wide=0.06, stitch=0.30, thread=0.018, pucker=0.012, beside=0.0),
    vest=dict(seam=0.055, wide=0.07, stitch=0.0, thread=0.0, pucker=0.006, beside=0.0),
    jacket=dict(seam=0.045, wide=0.06, stitch=0.0, thread=0.0, pucker=0.012, beside=0.0),
    lapel=dict(seam=0.0, wide=0.06, stitch=0.0, thread=0.0, pucker=0.0, beside=0.0),
    glove=dict(seam=0.045, wide=0.055, stitch=0.0, thread=0.018, pucker=0.014, beside=0.11),
    silk=dict(seam=0.005, wide=0.06, stitch=0.0, thread=0.0, pucker=0.003, beside=0.0),
    garter=dict(seam=0.0, wide=0.06, stitch=0.14, thread=0.026, pucker=0.0, beside=0.0),
    placket=dict(seam=0.0, wide=0.06, stitch=0.10, thread=0.018, pucker=0.008, beside=0.0),
    patch=dict(seam=0.0, wide=0.06, stitch=0.17, thread=0.030, pucker=0.012, beside=0.0),
    badge=dict(seam=0.0, wide=0.06, stitch=0.09, thread=0.034, pucker=0.004, beside=0.0),
    coat=dict(seam=0.075, wide=0.075, stitch=0.26, thread=0.026, pucker=0.016, beside=0.17),
    welt=dict(seam=0.0, wide=0.06, stitch=0.0, thread=0.0, pucker=0.0, beside=0.0),
    square=dict(seam=0.0, wide=0.06, stitch=0.12, thread=0.014, pucker=0.01, beside=0.0),
    trousers=dict(seam=0.05, wide=0.07, stitch=0.0, thread=0.0, pucker=0.012, beside=0.0),
)


def _faces(g):
    """All faces as quads (triangles repeat a corner, larger ones are fanned): point ids and uv ids."""
    q, r = [], []
    for f, u in zip(g.f, g.fuv):
        if len(f) == 4:
            q.append(f); r.append(u)
        else:
            for j in range(1, len(f) - 1):
                q.append((f[0], f[j], f[j + 1], f[j + 1])); r.append((u[0], u[j], u[j + 1], u[j + 1]))
    return np.array(q), np.array(r)


def _tangents(P, q, U, r, n):
    """For every uv corner: the directions in which u and (downward) v grow, on the calm form."""
    e1, e2 = P[q[:, 1]] - P[q[:, 0]], P[q[:, 2]] - P[q[:, 0]]
    d1, d2 = U[r[:, 1]] - U[r[:, 0]], U[r[:, 2]] - U[r[:, 0]]
    det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]
    k = np.where(np.abs(det) < 1e-14, 0, 1 / np.where(det == 0, 1, det))[:, None]
    T, B = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) * k, (e2 * d1[:, :1] - e1 * d2[:, :1]) * k
    a = np.abs(det)[:, None]
    ut, ub = np.zeros((len(U), 3)), np.zeros((len(U), 3))
    for j in range(4):
        np.add.at(ut, r[:, j], T * a)
        np.add.at(ub, r[:, j], B * a)
    return ut, ub


def _draw(size, U, r, values, acc, weight):
    """Splats bilinear quads. U in pixels; values: (corners array index → channels) already per face corner."""
    p = U[r]
    span = np.maximum(np.linalg.norm(p[:, 1] - p[:, 0], axis=1), np.linalg.norm(p[:, 2] - p[:, 3], axis=1))
    rise = np.maximum(np.linalg.norm(p[:, 3] - p[:, 0], axis=1), np.linalg.norm(p[:, 2] - p[:, 1], axis=1))
    k = np.clip(np.ceil(np.maximum(span, rise) * 1.6).astype(int) + 1, 2, 60)
    k = np.array([2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 60])[np.searchsorted([2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 60], k)]
    for m in np.unique(k):
        on = np.nonzero(k == m)[0]
        t = (np.arange(m) + 0.5) / m
        s, v = (x.ravel() for x in np.meshgrid(t, t))
        w = np.stack([(1 - s) * (1 - v), s * (1 - v), s * v, (1 - s) * v], 0)  # 4 × m²
        for lo in range(0, len(on), max(1, 2_000_000 // (m * m))):
            i = on[lo:lo + max(1, 2_000_000 // (m * m))]
            at = np.einsum('ak,iac->ikc', w, p[i])
            xy = np.floor(at).astype(int)
            ok = ((xy >= 0) & (xy < size)).all(-1)
            idx = (xy[..., 1] * size + xy[..., 0])[ok]
            val = np.einsum('ak,iac->ikc', w, values[i])[ok]
            weight += np.bincount(idx, minlength=size * size)
            for c in range(val.shape[1]):
                acc[:, c] += np.bincount(idx, val[:, c], size * size)


def _polyline(size, pts, at0=0.0, arc=None, img=None):
    """Marks a line's pixels, remembering how far along it each lies."""
    d = np.linalg.norm(np.diff(pts, axis=0), axis=1)
    L = np.r_[0, np.cumsum(d)]
    n = max(2, int(L[-1] * 2))
    s = np.linspace(0, L[-1], n)
    x, y = np.interp(s, L, pts[:, 0]), np.interp(s, L, pts[:, 1])
    i, j = np.clip(y.astype(int), 0, size - 1), np.clip(x.astype(int), 0, size - 1)
    img[i, j] = True
    arc[i, j] = at0 + s
    return at0 + L[-1]


def sheet(garments, shade, size=2048):
    """`shade`: for each garment, 0 … 1 per point. Returns the picture as uint8 (size, size, 3 or 4)."""
    acc, weight = np.zeros((size * size, 5)), np.zeros(size * size)
    per = np.zeros(size * size)  # pixels per game unit, by place
    who = np.zeros(size * size)
    seams, arc_s = np.zeros((size, size), bool), np.zeros((size, size))
    edges, arc_e = np.zeros((size, size), bool), np.zeros((size, size))
    count = 0
    for gi, g in enumerate(garments):
        q, r = _faces(g)
        U = np.stack([g.uv[:, 0], 1 - g.uv[:, 1]], 1) * size
        F = g.calm_form()
        N, S = normals(g.v, g.f), normals(F, g.f)
        T, B = _tangents(F, q, U, r, len(g.v))
        t, b, s, n = T[r], B[r], S[q], N[q]  # faces × 4 × 3
        # Perpendicular to the calm normal, the way the shader builds its frame.
        unit = lambda a: a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-12)
        t = unit(t - s * (t * s).sum(-1, keepdims=True))
        b = unit(b - s * (b * s).sum(-1, keepdims=True))
        val = np.stack([(n * t).sum(-1), (n * b).sum(-1), (n * s).sum(-1), shade[gi][q], np.full(q.shape, float(gi + 1))], -1)
        before = weight.copy()
        _draw(size, U, r, val, acc, weight)
        per[weight > before] = size / g.side * g.scale
        who[weight > before] = gi + 1
        # Its seams and edges as lines on the sheet.
        first, pairs, quiet = {}, [], getattr(g, 'quiet', ())
        for fi, (f, u) in enumerate(zip(g.f, g.fuv)):
            for j in range(len(f)):
                a, c = f[j], f[(j + 1) % len(f)]
                k = (a, c) if a < c else (c, a)
                e = (u[j], u[(j + 1) % len(f)]) if a < c else (u[(j + 1) % len(f)], u[j])
                if k in first:
                    o, was = first.pop(k)
                    if o != e and tuple(sorted((int(g.tag[was]), int(g.tag[fi])))) not in quiet:
                        pairs += [o, e]
                else:
                    first[k] = (e, fi)
        style = SEWN.get(g.name, SEWN['default'])
        if style['seam'] or style['beside']:
            for a, c in pairs:
                pa, pc = U[a], U[c]
                m = max(2, int(np.linalg.norm(pc - pa) * 2))
                x = pa + (pc - pa) * np.linspace(0, 1, m)[:, None]
                i, j = np.clip(x[:, 1].astype(int), 0, size - 1), np.clip(x[:, 0].astype(int), 0, size - 1)
                seams[i, j] = True
                arc_s[i, j] = (g.v[:, 1].max() * 0 + x[:, 1] + x[:, 0] * 0.35)
        if style['stitch']:
            uv_of = {}
            for f, u in zip(g.f, g.fuv):
                for a, c in zip(f, u):
                    uv_of.setdefault(a, []).append(c)
            for kind, ids, closed in g.marks:
                if kind != 'edge':
                    continue
                run = []
                for a in ids:
                    opts = uv_of.get(a)
                    if not opts:
                        continue
                    pick = opts[0] if not run else min(opts, key=lambda c: np.sum((U[c] - run[-1]) ** 2))
                    if run and np.linalg.norm(U[pick] - run[-1]) > size * 0.06:  # over a seam: a new piece
                        if len(run) > 2:
                            count = _polyline(size, np.array(run), count, arc_e, edges)
                        run = []
                    run.append(U[pick])
                if len(run) > 2:
                    count = _polyline(size, np.array(run), count, arc_e, edges)
    on = weight > 0
    a = acc / np.maximum(weight, 1e-9)[:, None]
    on, per, who = on.reshape(size, size), per.reshape(size, size), who.reshape(size, size).astype(int)
    img = a.reshape(size, size, 5)
    # Small holes between splats, then a border round every panel.
    miss = ndimage.distance_transform_edt(~on, return_distances=False, return_indices=True)
    img, per, who = img[tuple(miss)], per[tuple(miss)], who[tuple(miss)]

    # What the needle did.
    get = lambda key: np.array([0.0] + [SEWN.get(g.name, SEWN['default'])[key] for g in garments])[who]
    h = np.zeros((size, size))
    if seams.any():
        d, idx = ndimage.distance_transform_edt(~seams, return_indices=True)
        d = d / per
        run = arc_s[tuple(idx)] / per
        deep, wide = get('seam'), get('wide')
        h += -deep * np.exp(-(d / np.maximum(wide, 1e-3)) ** 2) + deep * 0.35 * np.exp(-((d - 0.24) / 0.16) ** 2)
        h += get('pucker') * np.sin(run * 7.0 + 2.2 * np.sin(run * 1.7)) * np.exp(-d / 0.30)
        off = get('beside')
        dash = soft(-0.15, 0.25, np.cos(run * 2 * np.pi / 0.30))
        h += (off > 0) * (get('thread') * dash - 0.010) * np.exp(-((d - off) / 0.040) ** 2)
    if edges.any():
        d, idx = ndimage.distance_transform_edt(~edges, return_indices=True)
        d = d / per
        run = arc_e[tuple(idx)] / per
        off, th = get('stitch'), get('thread')
        dash = soft(-0.15, 0.25, np.cos(run * 2 * np.pi / 0.34))
        h += (off > 0) * ((th * 1.3 * dash - 0.012) * np.exp(-((d - off) / 0.045) ** 2) + get('pucker') * np.sin(run * 6.0 + 1.9 * np.sin(run * 1.3)) * np.exp(-((d - off * 0.6) / 0.30) ** 2))
    # And what was embroidered, burnt or rubbed on (needle.py).
    page = needle.Page(on, per, garments, size)
    for g in garments:
        for do, how in getattr(g, 'work', ()):
            do(page, g, *how)
    h = h * (1 - page.thread) + page.h
    h = ndimage.gaussian_filter(h, 0.6)
    gy, gx = np.gradient(h)
    nx, ny, nz = img[..., 0] - gx * per, img[..., 1] - gy * per, np.maximum(img[..., 2], 0.15)
    ln = np.sqrt(nx ** 2 + ny ** 2 + nz ** 2)
    nx, ny = nx / ln, ny / ln
    low = ndimage.gaussian_filter(h, 3.0) - h
    sh = np.clip(img[..., 3] * np.clip(1 - 7.0 * np.maximum(low, 0) + 2.0 * np.minimum(low, 0) * -1, 0.35, 1.12), 0.20, 1)  # nothing on a lit figure is black
    sh = sh * page.shade
    out = np.stack([nx * 0.5 + 0.5, ny * 0.5 + 0.5, sh], -1)
    if page.thread.any():  # never quite clear, or a picture would forget what is under it
        out = np.concatenate([out, 1 - 0.5 * page.thread[..., None]], -1)
    return (np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8), on
