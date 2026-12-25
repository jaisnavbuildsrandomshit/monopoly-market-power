"""The painted face of a designed head (headform.py): colour, roughness and fine relief for every texel, placed by the
design's own curves. Clean and soft: zones of colour as a portrait painter lays them, lips with a gentle edge, the line of
the lids, brows shaded in under their hairs, a hairline that thins out. No contouring, no folds, no pores.
"""
import importlib.util

import numpy as np
from scipy import ndimage

import features as FT
import headfit as HT
import headform as HF
import skin as K

soft, lin, hexrgb = HF.soft, K.lin, K.hexrgb


def g2(x, y, cx, cy, rx, ry):
    return np.exp(-((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2)


def hidden(head, p, n, reach):
    """How much of the sky a point sees close by (1 all, 0 none), from the distance field itself."""
    out = np.ones(len(p), np.float32)
    for k, w in ((0.3, 0.5), (0.65, 0.6), (1.0, 0.5)):
        d = reach * k
        out -= w * np.clip(d - head((p + n * d).astype(np.float32)), 0, d) / d
    return np.clip(out, 0, 1)


def paint(T, c, col, rough, height):
    """Paints the head over a body that is already painted (skin.py). Arrays are changed in place."""
    fitted, head = HT.fit(c['form'])
    hair = importlib.import_module(f"groom_{c['form']}") if importlib.util.find_spec(f"groom_{c['form']}") else None
    f = head.f
    e, m = f['eye'], f['mouth']
    at = HT.limit() @ fitted
    neutral = T.p
    on = neutral[..., 1] > 5.72
    P = T.at(at)[on]
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    ax = np.abs(x)
    n0 = neutral[on]
    fade = soft(5.74, 6.10, n0[:, 1])
    k = T.n / 1024
    want = lin(hexrgb(c['skin']))
    C = np.empty((len(P), 3), np.float32)
    C[:] = want
    R = np.full(len(P), 0.56, np.float32)
    Hh = np.zeros(len(P), np.float32)
    dark = float(want.mean()) < 0.16
    zone = HT.zones()
    ear = T.at(zone['ear'].astype(np.float32))[on]
    lining = T.at(zone['lining'].astype(np.float32))[on]
    front = soft(0.75, 1.10, z) * (1 - np.clip(ear, 0, 1))

    def mul(mask, factor):
        nonlocal C
        C = C * (1 + np.clip(mask, 0, 1)[:, None] * (np.asarray(factor, np.float32) - 1))

    def tint(mask, color, amount=1.0):
        nonlocal C
        a = np.clip(mask * amount, 0, 1)[:, None]
        C = C * (1 - a) + (lin(hexrgb(color)) if isinstance(color, str) else np.asarray(color, np.float32)) * a

    def stain(mask, color, amount):
        """A wash: the skin's own light and dark shows through."""
        nonlocal C
        a = np.clip(mask * amount, 0, 1)[:, None]
        own = (C @ np.array([0.3, 0.55, 0.15], np.float32))[:, None] / float(want @ np.array([0.3, 0.55, 0.15], np.float32))
        C = C * (1 - a) + lin(hexrgb(color)) * np.clip(own, 0.4, 1.4) * a

    # ---- zones ------------------------------------------------------------------------------------------------------
    red = np.array([1.12, 0.74, 0.66] if not dark else [1.20, 0.82, 0.72], np.float32)
    ey, my, ny = e['y'], m['y'], f['nose']['tip'][0]
    b = c.get('blush', 0.5)
    mul(soft(ey + 0.16, ey + 0.62, y) * soft(0.2, 1.0, z) * 0.8, [1.05, 1.03, 0.94])  # a golden forehead
    mul(soft(my + 0.10, my - 0.26, y) * soft(0.1, 0.9, z) * 0.8, [0.93, 0.95, 0.985])  # a cooler jaw
    mul(soft(0.42, 0.68, ax) * soft(ey - 0.25, ey + 0.1, y) * front * 0.5, [0.95, 0.96, 1.0])  # and temples
    mul(g2(ax, y, e['x'] + 0.105, ey - 0.345, 0.19, 0.125) * front * 0.90 * b, red)  # cheeks
    mul(g2(ax, y, e['x'] + 0.105, ey - 0.345, 0.30, 0.21) * front * 0.45 * b, red)
    mul(g2(x, y, 0, ny - 0.005, 0.105, 0.085) * front * (0.35 + 0.65 * c.get('nose_red', 0.3)), red)  # nose
    mul(g2(x, y, 0, my - 0.225, 0.13, 0.07) * front * 0.40 * b, red)  # chin
    mul(np.clip(ear, 0, 1) * 0.75, red)
    mul(g2(ax, y, e['x'], ey + 0.02, e['half'] * 1.35, 0.13) * front * 0.42, [0.97, 0.83, 0.82])  # thin skin round the eyes
    mul(g2(x, y, 0, (ey + ny) / 2, 0.05, 0.22) * front * 0.45, [1.05, 1.05, 1.04])  # the bridge catches light
    if c.get('freckles'):
        zone_ = np.clip(g2(ax, y, e['x'] + 0.03, ey - 0.25, 0.30, 0.16) + 0.8 * g2(x, y, 0, ny + 0.10, 0.16, 0.12) + 0.45 * soft(ey + 0.25, ey + 0.8, y), 0, 1) * soft(0.0, 0.6, z)
        d, r = K.kept(neutral, 'cells16-41', lambda: K.cells(neutral, 16, 41))
        d, r = d[on], r[on]
        size = 0.16 + 0.22 * (r * 7 % 1)
        mul(soft(size, size * 0.35, d) * soft(1.0, 0.75, r / np.maximum(c['freckles'] * zone_, 1e-3)) * 0.75, [0.74, 0.55, 0.45])

    # ---- shade that belongs to the skin: in corners and folds, close by only, red before it is dark -------------------
    skin = (lining < 0.5) & (ear < 0.5) & (y > 5.9)
    occ = np.ones(len(P), np.float32)
    idx = np.where(skin & (z > 0.2))[0]
    q = P[idx].astype(np.float32)
    for _ in range(2):  # the texture's points lie on flat faces: onto the round surface first
        nn = head.grad(q)
        nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-6)
        q = q - nn * np.clip(head(q), -0.05, 0.05)[:, None]
    occ[idx] = 1 - (1 - hidden(head, q, nn, 0.075)) * soft(0.2, 0.5, q[:, 2])
    C *= np.clip(occ, 0.05, 1)[:, None] ** np.array([0.40, 0.85, 0.95], np.float32)
    nostril = f['nose']['wing']
    hole = f['nose'].get('hole', 1.0)
    mul(g2(ax, y, nostril[0] * 0.56, nostril[1] - f['nose']['wr'][1] * 1.02, nostril[0] * 0.30 * hole, 0.030 * hole) * front * (nn_down(P, idx, nn, len(P)) > 0.2) * (0.35 + 0.65 * hole), [0.42, 0.24, 0.22])

    # ---- lips -------------------------------------------------------------------------------------------------------
    xm = np.minimum(ax, m['half'])
    line, top, low = head.lip_line(xm), head.lip_top(xm), head.lip_low(xm)
    up = y > line
    u = np.where(up, (y - line) / np.maximum(top - line, 0.004), (line - y) / np.maximum(line - low, 0.004))
    edge = np.maximum(np.maximum(y - top, low - y), ax - m['half'] * 1.005)
    s_ = c.get('lip_edge', 0.011)
    lips = soft(s_, -s_ * 0.8, edge) * (z > 1.0) * (1 - np.clip(ear, 0, 1))
    inner = T.at(np.isin(np.arange(len(at)), np.concatenate([HT.loop(i) for i in (HT.MOUTH[-2], HT.MOUTH[-1])])).astype(np.float32))[on]
    lips = np.maximum(lips, inner * (z > 1.0))
    if c.get('lipstick'):
        color, amount = c['lipstick']
        stain(lips, color, amount)
    else:
        stain(lips, c.get('lips', '#a86a5c'), 0.70)
    mul(lips * up * 0.55, [0.80, 0.72, 0.74])  # the upper lip lies in its own shade
    mul(lips * ~up * g2(ax, u, 0, 0.42, 0.55 * m['half'], 0.26) * 0.8, [1.22, 1.18, 1.18])
    mul(soft(0.016, 0.0, np.abs(y - line)) * lips * soft(m['half'] * 1.02, m['half'] * 0.90, ax) * 0.80, [0.42, 0.26, 0.27])
    mul(g2(ax, y, m['half'] * 1.01, my + m['corner'], 0.030, 0.026) * front * 0.40, [0.70, 0.52, 0.50])
    gloss = c.get('gloss', 0.0)
    R = R * (1 - lips) + lips * (0.40 - 0.18 * gloss)
    crease = np.clip(K.kept(neutral, 'lipcrease', lambda: K.noise(neutral * np.array([1, 0.12, 0.3], np.float32), 52, 71))[on], 0, 1)
    Hh -= lips * crease * 0.0011

    # ---- lids -------------------------------------------------------------------------------------------------------
    l = head.eye_local(np.stack([ax, y, z], 1).astype(np.float32))
    lx, ly = l[:, 0], l[:, 1]
    xe = np.clip(lx, -e['half'], e['half'])
    lu, ll = head.lid_up(xe), head.lid_low(xe)
    t = lx / e['half']
    eye = (l[:, 2] > 0) & (np.abs(t) < 2.2)
    over = np.hypot(np.maximum(np.abs(lx) - e['half'], 0), np.maximum(ly - lu, 0))
    under = np.hypot(np.maximum(np.abs(lx) - e['half'], 0), np.maximum(ll - ly, 0))
    is_up = ly > (lu + ll) / 2
    if c.get('shadow'):
        color, amount = c['shadow']
        stain(eye * is_up * soft(0.13, 0.015, over) * (0.55 + 0.45 * soft(-0.6, 0.9, t)), color, amount)
        stain(eye * ~is_up * soft(0.045, 0.0, under) * soft(-0.3, 0.9, t), color, amount * 0.6)
    draw = c.get('liner', 0.0)
    ink = '#0e0809' if draw else '#3a1d16'
    w = (0.008 + 0.012 * soft(-0.8, 0.9, t)) * (0.6 + 0.9 * draw)
    tint(eye * is_up * soft(w * 1.6, w * 0.6, over) * soft(-1.15, -0.85, t), ink, max(0.55, 0.96 * draw))
    if c.get('wing'):  # one precise stroke past the corner
        a0 = np.array([e['half'] * 0.94, float(head.lid_up(np.float32(e['half'] * 0.94)))])
        a1 = a0 + np.array([0.105, 0.060]) * c['wing']
        ab = a1 - a0
        tt = np.clip(((lx - a0[0]) * ab[0] + (ly - a0[1]) * ab[1]) / (ab @ ab), 0, 1)
        d = np.hypot(lx - a0[0] - tt * ab[0], ly - a0[1] - tt * ab[1])
        w = 0.015 * (1 - tt) ** 0.8 + 0.0012
        tint((l[:, 2] > -0.02) * soft(w * 1.25, w * 0.75, d), ink, 0.97)
    tint(eye * ~is_up * soft(0.013, 0.002, under) * soft(-0.5, 0.8, t), '#3a1c16', 0.30 + 0.35 * draw)
    # The wet rim inside the edge, and the pink corner by the nose.
    rim = T.at(np.isin(np.arange(len(at)), np.concatenate([np.r_[HT.loop(HT.EYE[i]), HT.mirror()[HT.loop(HT.EYE[i])]] for i in (-1, 0)])).astype(np.float32))[on]
    tint(np.clip(rim * 1.4 - 0.2, 0, 1) * ~is_up, '#c98a80' if not dark else '#9a5a50', 0.55)
    R = R * (1 - rim * 0.6) + 0.20 * rim * 0.6
    tint(g2(lx, ly, -e['half'] * 0.97, (float(head.lid_up(np.float32(-e['half']))) + float(head.lid_low(np.float32(-e['half'])))) / 2, 0.022, 0.018) * (l[:, 2] > 0), '#c4746c', 0.75)
    R -= 0.07 * eye * soft(0.10, 0.0, over)

    # ---- brows, shaded in ----------------------------------------------------------------------------------------------
    if c.get('brows'):
        spec = c['brows']
        mid, half = FT.brow_shape(spec)
        ts = np.linspace(0, 1, 160)
        M, hw = mid(ts), half(ts)
        near = np.where((ax < M[:, 0].max() + 0.1) & (np.abs(y - M[:, 1].mean()) < 0.2) & (z > 0.6))[0]
        for s in (1, -1):
            i = near[x[near] * s > 0]
            dd = np.hypot(ax[i][:, None] - M[None, :, 0], y[i][:, None] - M[None, :, 1])
            j = dd.argmin(1)
            a = soft(1.10, 0.35, dd[np.arange(len(i)), j] / np.maximum(hw[j], 0.004)) * soft(0.0, 0.10, ts[j])
            if spec.get('gap') and s > 0:
                a = a * (1 - soft(spec['gap'][0] - 0.02, spec['gap'][0], ts[j]) * soft(spec['gap'][1] + 0.02, spec['gap'][1], ts[j]))
            mask = np.zeros(len(P), np.float32)
            mask[i] = a
            tint(mask, spec['color'], spec.get('under', 0.55))

    # ---- marks -------------------------------------------------------------------------------------------------------
    if c.get('mole'):
        q = c['mole']
        d = np.hypot(x - q[0], y - q[1])
        mk = soft(0.019, 0.010, d) * (z > 0.9)
        tint(mk, '#2a1510', 0.92)
        Hh += mk * 0.004

    def groove(pts, width, deep, both=True, stain_=0.28):
        """One clean line, cut soft."""
        nonlocal Hh
        pts = np.asarray(pts, float)
        for s in ((1, -1) if both else (1,)):
            q0 = pts * [s, 1]
            best, along = np.full(len(P), 9.0), np.zeros(len(P))
            for j in range(len(q0) - 1):
                ab = q0[j + 1] - q0[j]
                tt = np.clip(((x - q0[j, 0]) * ab[0] + (y - q0[j, 1]) * ab[1]) / (ab @ ab), 0, 1)
                d = np.hypot(x - q0[j, 0] - tt * ab[0], y - q0[j, 1] - tt * ab[1])
                near_ = d < best
                best = np.where(near_, d, best)
                along = np.where(near_, (j + tt) / (len(q0) - 1), along)
            ww = width * np.sin(np.pi * np.clip(along, 0.03, 0.97)) ** 0.6
            mk = np.exp(-(best / np.maximum(ww, 1e-4)) ** 2) * (z > 0.35)
            Hh -= mk * deep
            mul(mk * stain_, [0.74, 0.56, 0.52])

    for pts, width, deep in c.get('lines', ()):
        groove(pts, width, deep)
    for pts, width, deep in c.get('lines1', ()):
        groove(pts, width, deep, False)
    for pts, width in c.get('scars', ()):  # healed: paler, a little sunk, one side only
        pts = np.asarray(pts, float)
        for j in range(len(pts) - 1):
            ab = pts[j + 1] - pts[j]
            tt = np.clip(((x - pts[j, 0]) * ab[0] + (y - pts[j, 1]) * ab[1]) / (ab @ ab), 0, 1)
            d = np.hypot(x - pts[j, 0] - tt * ab[0], y - pts[j, 1] - tt * ab[1])
            mk = np.exp(-(d / width) ** 2) * (z > 0.35)
            tint(mk, want * np.array([1.30, 1.12, 1.08], np.float32), 0.75)
            Hh -= mk * 0.004

    # ---- the shine: forehead, nose, cheekbones, chin -------------------------------------------------------------------
    shine = np.clip(g2(x, y, 0, ey + 0.42, 0.42, 0.24) + g2(x, y, 0, ny + 0.10, 0.09, 0.26) * 1.1 + 0.8 * g2(ax, y, e['x'] + 0.13, ey - 0.20, 0.14, 0.09) + 0.6 * g2(x, y, 0, my - 0.22, 0.12, 0.07), 0, 1) * front
    R -= 0.15 * shine * c.get('shine', 1.0) * (1 - lips)

    # ---- where hair grows ------------------------------------------------------------------------------------------------
    grain = K.kept(neutral, 'hairedge2', lambda: K.noise(neutral * np.array([26, 3.2, 14], np.float32), 1, 83))[on]
    if c.get('scalp'):
        above = hair.scalp(P) if hasattr(hair, 'scalp') else K.hairline(n0, c.get('hair_low', 0))
        s = soft(-0.075, 0.065, above + 0.022 * grain + 0.018 * np.clip(K.kept(neutral, 'hairfine', lambda: K.noise(neutral * np.array([60, 5, 30], np.float32), 1, 29))[on], -1, 1)) * np.maximum(soft(6.75, 7.0, y), soft(0.45, 0.2, z))
        if c.get('fade'):
            s = s * (0.35 + 0.65 * soft(6.90, 7.60, n0[:, 1]))
        tint(s * (1 - np.clip(ear, 0, 1)), c['scalp'], c.get('scalp_amt', 0.96))
        R += s * 0.14
    if c.get('beard'):  # the skin under a beard, and the short hairs that thin out round it
        d = hair.edge(head, P)
        s = soft(-0.05, 0.045, d + 0.030 * grain) * (1 - lips)
        stain(s, c['beard'], 0.85)
        R += 0.12 * s

    if c.get('stubble'):  # a day's growth: a cool shade with a grain in it, thinning out toward the cheek
        turn = np.degrees(np.arctan2(ax, z - 0.40))
        line_ = np.interp(turn, [0, 14, 26, 42, 60, 78, 92], [my - 0.115, my - 0.075, my + 0.045, my + 0.175, my + 0.300, my + 0.420, my + 0.520])
        jaw = soft(0.05, -0.05, y - line_ - 0.03 * grain) * soft(0.42, 0.56, z) * soft(5.95, 6.25, y)
        upper = g2(x, y, 0, my + m['up'] + 0.065, m['half'] * 1.15, 0.050) * front
        side = g2(ax, y, m['half'] * 1.18, my - 0.01, 0.075, 0.12) * front
        fine = 0.5 + 0.5 * np.clip(K.kept(neutral, 'stubble', lambda: K.noise(neutral * np.array([1, 0.55, 1], np.float32), 78, 19))[on] * 2.2, -1, 1)
        s = np.clip(np.maximum(np.maximum(jaw, upper), side), 0, 1) * (1 - lips) * (1 - np.clip(ear, 0, 1))
        stain(s * (0.55 + 0.65 * fine), c.get('stubble_color', '#2a2320'), 0.40 * c['stubble'])
        R += 0.10 * s

    if hasattr(hair, 'shadow'):
        s = np.clip(hair.shadow(P), 0, 1) * (1 - np.clip(ear, 0, 1) * 0.5)
        C *= 1 - s[:, None] * (1 - np.array([0.74, 0.58, 0.56], np.float32))

    # ---- inside the mouth ------------------------------------------------------------------------------------------------
    mouth_in = T.at(np.isin(np.arange(len(at)), np.concatenate([HT.loop(i) for i in HT.MOUTH_IN])).astype(np.float32))[on]
    back = soft(1.45, 0.9, z)
    a = np.clip(mouth_in * 1.3, 0, 1)
    tint(a, lin(hexrgb('#7c3336')) * 0.8, 1.0)
    mul(a * back, [0.10, 0.06, 0.06])
    R = R * (1 - a) + (0.35 + 0.5 * back) * a

    fa = fade[:, None]
    col[on] = col[on] * (1 - fa) + np.clip(C, 0, 1) * fa
    rough[on] = rough[on] * (1 - fade) + np.clip(R, 0.16, 0.95) * fade
    height[on] = height[on] * (1 - fade) + (height[on] * 0.6 + Hh) * fade


def nn_down(P, idx, nn, n):
    """How far each point faces down."""
    out = np.zeros(n, np.float32)
    out[idx] = -nn[:, 1]
    return out

