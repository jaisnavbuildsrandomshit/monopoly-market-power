"""The six high rollers as numbers: body, face, complexion. Our own designs; every one is an adult.

Ages follow MakeHuman's scale (0.5 is 25 years, 1.0 is 90), so nobody here is under about 28.
"""


def pair(name, w):
    """The same target on both sides of the face."""
    return [(name.replace('@', 'l'), w), (name.replace('@', 'r'), w)]


CAST = {
    # Vivienne Von Carat, about 33: old-Hollywood glamour, almond eyes, high cheekbones.
    'vivienne': dict(
        macro=dict(gender=0.0, age=0.555, muscle=0.58, weight=0.46, height=0.62, proportions=1.0, cupsize=0.6, firmness=0.8),
        race={'caucasian': 0.75, 'asian': 0.25},
        details=[('head/head-oval', 0.5), ('chin/chin-triangle', 0.35), ('chin/chin-width-decr', 0.25), *pair('cheek/@-cheek-bones-incr', 0.7), *pair('cheek/@-cheek-volume-decr', 0.35),
                 ('mouth/mouth-upperlip-volume-incr', 0.75), ('mouth/mouth-lowerlip-volume-incr', 0.8), ('mouth/mouth-cupidsbow-incr', 0.6), ('mouth/mouth-angles-up', 0.35),
                 ('nose/nose-scale-horiz-decr', 0.55), ('nose/nose-point-width-decr', 0.5), ('nose/nose-point-up', 0.3), ('nose/nose-scale-depth-decr', 0.2),
                 *pair('eyes/@-eye-scale-incr', 1.35), *pair('eyes/@-eye-corner2-up', 0.7), ('eyebrows/eyebrows-angle-up', 0.4), ('eyebrows/eyebrows-trans-up', 0.35),
                 ('neck/neck-scale-vert-incr', 0.5), ('neck/neck-scale-horiz-decr', 0.4), ('torso/measure-waist-circ-decr', 0.4)],
        props={'head': 1.24, 'hand_l': 1.0, 'hand_r': 1.0}, scale=1.0, eyes=('#3f9a63', '#c9b04a'),
        skin=dict(skin='#ecbfa3', lipstick='#b01530', shadow=('#8a5a44', '#2b1614', 0.72), wing=0.95, contour=0.55, mole=[0.255, 6.865, 1.47], tired=0.05, blush=0.8, nose_red=0.4, pores=0.35, nails='#9c1029', scalp='#1a1216'),
        brow=dict(color='#1c1412', width=0.021, path=[(0.125, 7.455), (0.27, 7.525), (0.42, 7.570), (0.585, 7.500)], n=170, thick=0.42),
        lashes=1.0),
    # Jet Moonshot, about 29: quick grin, sharp jaw, trainers at a black-tie table.
    'jet': dict(
        macro=dict(gender=1.0, age=0.53, muscle=0.66, weight=0.40, height=0.72, proportions=0.9),
        race={'african': 0.85, 'caucasian': 0.15},
        details=[('head/head-oval', 0.35), ('chin/chin-prominent-incr', 0.3), ('chin/chin-width-decr', 0.1), ('chin/chin-jaw-drop-incr', 0.25), *pair('cheek/@-cheek-bones-incr', 0.6), *pair('cheek/@-cheek-volume-decr', 0.3),
                 ('mouth/mouth-scale-horiz-incr', 0.4), ('mouth/mouth-angles-up', 0.5), ('nose/nose-scale-horiz-decr', 0.35), ('nose/nose-point-width-decr', 0.3),
                 *pair('eyes/@-eye-scale-incr', 1.0), ('eyebrows/eyebrows-trans-up', 0.15), ('neck/neck-scale-vert-incr', 0.3)],
        props={'head': 1.24, 'hand_l': 1.04, 'hand_r': 1.04}, scale=1.0, eyes=('#5a3517', '#b07a34'),
        skin=dict(skin='#8f5b3c', lips='#7c4338', blush=0.35, nose_red=0.3, pores=0.55, stubble=0.35, stubble_color='#120c0a', tired=0.2, scalp='#120b08', fade=True, shine=1.1),
        brow=dict(color='#120c0a', width=0.032, path=[(0.115, 7.455), (0.28, 7.505), (0.43, 7.520), (0.57, 7.468)], n=210, thick=0.5),
        lashes=0.45),
    # Big Lou Bullion, about 40: broad as a vault door, square jaw, silver at the temples.
    'lou': dict(
        macro=dict(gender=1.0, age=0.60, muscle=0.92, weight=0.80, height=0.70, proportions=0.75),
        race={'caucasian': 1.0},
        details=[('head/head-square', 0.55), ('chin/chin-width-incr', 0.55), ('chin/chin-prominent-incr', 0.5), ('chin/chin-jaw-drop-incr', 0.5), ('chin/chin-cleft-incr', 0.6), *pair('cheek/@-cheek-bones-incr', 0.5),
                 ('nose/nose-hump-incr', 0.35), ('nose/nose-scale-depth-incr', 0.15), ('mouth/mouth-scale-horiz-incr', 0.3), ('eyebrows/eyebrows-trans-forward', 0.5),
                 *pair('eyes/@-eye-scale-incr', 0.75), ('neck/neck-scale-horiz-incr', 0.6), ('neck/neck-scale-depth-incr', 0.4)],
        props={'head': 1.20, 'hand_l': 1.12, 'hand_r': 1.12}, scale=1.05, eyes=('#6a4524', '#b98a42'),
        skin=dict(skin='#d9a07c', lips='#a35f55', blush=0.7, nose_red=0.6, pores=0.8, stubble=0.95, stubble_color='#241c18', tired=0.25, age=0.30, veins=0.4, scalp='#241c18'),
        brow=dict(color='#1d1512', width=0.043, path=[(0.105, 7.430), (0.28, 7.480), (0.44, 7.492), (0.575, 7.440)], n=250, thick=0.6),
        lashes=0.4),
    # Professor Ida Sprocket, about 32: copper curls, freckles, grease on her sleeve.
    'ida': dict(
        macro=dict(gender=0.0, age=0.55, muscle=0.55, weight=0.47, height=0.5, proportions=0.9, cupsize=0.45, firmness=0.7),
        race={'caucasian': 1.0},
        details=[('head/head-oval', 0.2), ('head/head-round', 0.2), ('chin/chin-triangle', 0.4), ('chin/chin-height-decr', 0.15), *pair('cheek/@-cheek-bones-incr', 0.5), *pair('cheek/@-cheek-volume-incr', 0.15),
                 ('nose/nose-point-up', 0.55), ('nose/nose-scale-horiz-decr', 0.45), ('nose/nose-point-width-decr', 0.25), ('nose/nose-curve-concave', 0.35),
                 ('mouth/mouth-scale-horiz-incr', 0.25), ('mouth/mouth-angles-up', 0.55), ('mouth/mouth-upperlip-volume-incr', 0.4), ('mouth/mouth-lowerlip-volume-incr', 0.45), ('mouth/mouth-dimples-in', 0.4),
                 *pair('eyes/@-eye-scale-incr', 1.55), ('eyebrows/eyebrows-trans-up', 0.35), ('neck/neck-scale-vert-incr', 0.3), ('neck/neck-scale-horiz-decr', 0.3)],
        props={'head': 1.26, 'hand_l': 1.0, 'hand_r': 1.0}, scale=0.98, eyes=('#3b7fc0', '#8fc3d8'),
        skin=dict(skin='#f0c9b0', lips='#c0635c', blush=1.0, nose_red=0.7, pores=0.4, freckles=0.75, tired=0.1, wing=0.0, scalp='#7a3a1c'),
        brow=dict(color='#8a4a22', width=0.025, path=[(0.120, 7.460), (0.28, 7.530), (0.43, 7.565), (0.59, 7.500)], n=170, thick=0.45),
        lashes=0.7),
    # Dame Agatha Pennywhistle, about 38: a sixties heiress, poised and terribly careful with money.
    'agatha': dict(
        macro=dict(gender=0.0, age=0.60, muscle=0.5, weight=0.45, height=0.35, proportions=0.85, cupsize=0.45, firmness=0.7),
        race={'caucasian': 0.9, 'asian': 0.1},
        details=[('head/head-oval', 0.6), ('chin/chin-triangle', 0.25), ('chin/chin-prominent-incr', 0.3), *pair('cheek/@-cheek-bones-incr', 0.95), *pair('cheek/@-cheek-volume-decr', 0.5),
                 ('nose/nose-scale-horiz-decr', 0.6), ('nose/nose-hump-incr', 0.2), ('nose/nose-point-width-decr', 0.4), ('mouth/mouth-scale-horiz-decr', 0.15), ('mouth/mouth-cupidsbow-incr', 0.7), ('mouth/mouth-lowerlip-volume-incr', 0.45), ('mouth/mouth-upperlip-volume-incr', 0.3),
                 *pair('eyes/@-eye-scale-incr', 1.2), *pair('eyes/@-eye-corner2-up', 0.45), ('eyebrows/eyebrows-angle-up', 0.8), ('eyebrows/eyebrows-trans-up', 0.6), ('neck/neck-scale-vert-incr', 0.6), ('neck/neck-scale-horiz-decr', 0.4)],
        props={'head': 1.27, 'hand_l': 0.98, 'hand_r': 0.98}, scale=0.94, eyes=('#6f86b8', '#a9b8d8'),
        skin=dict(skin='#f3d3c3', lipstick='#a8325e', lip_rough=0.32, shadow=('#8f78bd', '#3a2a4a', 0.62), wing=1.0, contour=0.4, tired=0.05, blush=0.7, nose_red=0.4, pores=0.35, age=0.10, nails='#a8325e', scalp='#8e7cb8'),
        brow=dict(color='#4a3a52', width=0.018, path=[(0.125, 7.460), (0.27, 7.550), (0.42, 7.605), (0.60, 7.515)], n=160, thick=0.40),
        lashes=0.95),
    # Lord Percival Swank, about 35: cheekbones first, title second.
    'percival': dict(
        macro=dict(gender=1.0, age=0.565, muscle=0.62, weight=0.40, height=0.80, proportions=0.95),
        race={'caucasian': 1.0},
        details=[('head/head-oval', 0.4), ('head/head-rectangular', 0.3), ('nose/nose-scale-horiz-decr', 0.45), ('nose/nose-greek-incr', 0.5), ('nose/nose-scale-depth-incr', 0.25), ('chin/chin-prominent-incr', 0.55), ('chin/chin-cleft-incr', 0.7), ('chin/chin-height-incr', 0.2),
                 *pair('cheek/@-cheek-bones-incr', 1.0), *pair('cheek/@-cheek-volume-decr', 0.75), ('eyebrows/eyebrows-angle-up', 0.4), ('eyebrows/eyebrows-trans-up', 0.2), *pair('eyes/@-eye-scale-incr', 0.8), ('mouth/mouth-lowerlip-volume-incr', 0.25), ('neck/neck-scale-vert-incr', 0.5)],
        props={'head': 1.22, 'hand_l': 1.03, 'hand_r': 1.03}, scale=1.02, eyes=('#6e63a8', '#a9a0d0'),
        skin=dict(skin='#ecc4aa', lips='#b9736c', blush=0.6, nose_red=0.35, pores=0.45, stubble=0.18, stubble_color='#6a6a72', contour=0.45, tired=0.15, scalp='#a8a4a0'),
        brow=dict(color='#5b5450', width=0.028, path=[(0.115, 7.455), (0.28, 7.525), (0.43, 7.553), (0.575, 7.490)], n=200, thick=0.48),
        lashes=0.45),
}

for _c in CAST.values():
    _c['skin']['brow'] = (_c['brow']['color'], _c['brow']['width'], _c['brow']['path'])
