"""The six high rollers as numbers: body, face, complexion. Our own designs; every one is an adult.

Ages follow MakeHuman's scale (0.5 is 25 years, 1.0 is 90), so nobody here is under about 28.
"""


def pair(name, w):
    """The same target on both sides of the face."""
    return [(name.replace('@', 'l'), w), (name.replace('@', 'r'), w)]


CAST = {
    # Vivienne Von Carat, about 33: full evening glam. Cat-eye liner, soft straight brows, glossy red lips.
    'vivienne': dict(
        macro=dict(gender=0.0, age=0.55, muscle=0.58, weight=0.46, height=0.62, proportions=1.0, cupsize=0.6, firmness=0.8),
        race={'asian': 0.85, 'caucasian': 0.15},
        details=[('head/head-oval', 0.30), ('forehead/forehead-scale-vert-decr', 0.55), ('chin/chin-triangle', 0.25), ('chin/chin-width-decr', 0.20), ('chin/chin-prominent-incr', 0.25), ('chin/chin-height-decr', 0.35), *pair('cheek/@-cheek-bones-incr', 0.45),
                 ('mouth/mouth-upperlip-volume-incr', 0.50), ('mouth/mouth-lowerlip-volume-incr', 0.12), ('mouth/mouth-lowerlip-width-incr', 0.55), ('mouth/mouth-cupidsbow-incr', 0.30),
                 ('nose/nose-scale-horiz-decr', 0.75), ('nose/nose-point-width-decr', 0.55), ('nose/nose-point-up', 0.35), ('nose/nose-greek-incr', 0.35), ('nose/nose-scale-vert-decr', 0.15),
                 *pair('eyes/@-eye-bag-decr', 0.9), *pair('eyes/@-eye-scale-incr', 0.9), *pair('eyes/@-eye-corner2-up', 0.5), ('eyebrows/eyebrows-trans-up', 0.35), ('eyebrows/eyebrows-trans-backward', 0.3),
                 ('neck/neck-scale-vert-incr', 0.55), ('neck/neck-scale-horiz-decr', 0.5), ('torso/measure-waist-circ-decr', 0.4)],
        style=dict(eye=1.30, tilt=0.100, spread=-0.012, nose=0.80, mouth=(0.99, 1.0), jaw=0.94, chin=0.86, lips=0.015, lift=(0.035, 0.035, 0.010), hollow=0.018, bone=0.012, cheek=0.030, brow=-0.012, width=0.955, clean=1.0),
        rest=dict(smile=0.09, open=-0.03, wide=0.18),
        props={'head': 1.25, 'hand_l': 1.0, 'hand_r': 1.0}, scale=1.0, eyes=('#2f190d', '#74441f'),
        skin=dict(skin='#eebb9f', clean=1.0, lipstick='#930c22', lip_center='#cb2a40', gloss=0.6, lip_rough=0.30, overline=0.2, shadow=('#a86a4c', '#3a1c16', 0.62), shimmer='#f0c9a0', wing=1.0, glow=0.9, contour=0.55, mole=[0.265, 6.86, 1.47], tired=0.0, blush=1.25, rouge_soft=('#e07f7c', 0.30), blush_lift=1.0, nose_red=0.15, pores=0.2, nails='#9c1029', scalp='#1a100c', scalp_amt=1.0),
        brow=dict(color='#4a3329', width=0.025, path=[(0.125, 7.492), (0.27, 7.500), (0.42, 7.499), (0.590, 7.452)], n=430, thick=0.20),
        lashes=1.0),
    # Jet Moonshot, about 29: quick grin, sharp jaw, trainers at a black-tie table.
    'jet': dict(
        macro=dict(gender=1.0, age=0.53, muscle=0.66, weight=0.40, height=0.72, proportions=0.9),
        race={'african': 0.85, 'caucasian': 0.15},
        details=[('head/head-oval', 0.35), ('chin/chin-prominent-incr', 0.3), ('chin/chin-width-decr', 0.1), ('chin/chin-jaw-drop-incr', 0.25), *pair('cheek/@-cheek-bones-incr', 0.6), *pair('cheek/@-cheek-volume-decr', 0.3),
                 ('mouth/mouth-scale-horiz-incr', 0.4), ('mouth/mouth-angles-up', 0.5), ('nose/nose-scale-horiz-decr', 0.35), ('nose/nose-point-width-decr', 0.3),
                 *pair('eyes/@-eye-scale-incr', 1.0), ('eyebrows/eyebrows-trans-up', 0.15), ('neck/neck-scale-vert-incr', 0.3)],
        style=dict(eye=1.22, tilt=0.045, spread=-0.004, nose=0.93, mouth=(1.0, 1.0), jaw=0.98, hollow=0.022, bone=0.016, brow=-0.022, width=0.965, clean=0.7),
        rest=dict(smile=0.14, wide=0.05, open=-0.03),
        props={'head': 1.24, 'hand_l': 1.04, 'hand_r': 1.04}, scale=1.0, eyes=('#2f1b0d', '#7a4d24'),
        skin=dict(skin='#8f5b3c', lips='#7c4338', blush=0.35, nose_red=0.15, clean=0.95, pores=0.3, stubble=0.3, stubble_color='#120c0a', tired=0.2, scalp='#120b08', fade=True, shine=1.1),
        brow=dict(color='#120c0a', width=0.032, path=[(0.115, 7.470), (0.28, 7.505), (0.43, 7.512), (0.57, 7.460)], n=360, thick=0.34, feather=0.50, spread=1.2, front=0.16),
        lashes=0.20),
    # Big Lou Bullion, about 40: broad as a vault door, square jaw, silver at the temples.
    'lou': dict(
        macro=dict(gender=1.0, age=0.60, muscle=0.92, weight=0.80, height=0.70, proportions=0.75),
        race={'caucasian': 1.0},
        details=[('head/head-square', 0.55), ('chin/chin-width-incr', 0.55), ('chin/chin-prominent-incr', 0.5), ('chin/chin-jaw-drop-incr', 0.5), ('chin/chin-cleft-incr', 0.6), *pair('cheek/@-cheek-bones-incr', 0.5),
                 ('nose/nose-hump-incr', 0.35), ('nose/nose-scale-depth-incr', 0.15), ('mouth/mouth-scale-horiz-incr', 0.3), ('eyebrows/eyebrows-trans-forward', 0.5),
                 *pair('eyes/@-eye-scale-incr', 0.75), ('neck/neck-scale-horiz-incr', 0.6), ('neck/neck-scale-depth-incr', 0.4)],
        style=dict(eye=1.18, tilt=0.02, spread=-0.004, mouth=(1.03, 1.0), jaw=1.02, hollow=0.016, bone=0.010, brow=-0.024, width=0.975, clean=0.45),
        rest=dict(blinkL=0.03, blinkR=0.03, squint=0.06, smirk=0.18, open=-0.03),
        props={'head': 1.20, 'hand_l': 1.12, 'hand_r': 1.12}, scale=1.05, eyes=('#33200f', '#805a30'),
        skin=dict(skin='#d29a75', lips='#9c5a50', blush=0.6, nose_red=0.3, clean=0.85, pores=0.4, stubble=0.85, stubble_color='#241c18', tired=0.25, age=0.14, veins=0.2, scalp='#241c18'),
        brow=dict(color='#1d1512', width=0.037, path=[(0.105, 7.450), (0.28, 7.485), (0.44, 7.490), (0.575, 7.440)], n=420, thick=0.42, feather=0.50, spread=1.2, front=0.16),
        lashes=0.16),
    # Professor Ida Sprocket, about 32: copper curls, freckles, grease on her sleeve.
    'ida': dict(
        macro=dict(gender=0.0, age=0.55, muscle=0.55, weight=0.47, height=0.5, proportions=0.95, cupsize=0.45, firmness=0.7),
        race={'caucasian': 0.6, 'asian': 0.4},
        details=[('head/head-oval', 0.20), ('forehead/forehead-scale-vert-decr', 0.55), ('chin/chin-triangle', 0.25), ('chin/chin-width-decr', 0.15), ('chin/chin-height-decr', 0.40), *pair('cheek/@-cheek-bones-incr', 0.45),
                 ('nose/nose-point-up', 0.5), ('nose/nose-scale-horiz-decr', 0.65), ('nose/nose-point-width-decr', 0.45), ('nose/nose-curve-concave', 0.2), ('nose/nose-scale-vert-decr', 0.15),
                 ('mouth/mouth-angles-up', 0.10), ('mouth/mouth-upperlip-volume-incr', 0.45), ('mouth/mouth-lowerlip-volume-incr', 0.12), ('mouth/mouth-lowerlip-width-incr', 0.55), ('mouth/mouth-cupidsbow-incr', 0.15),
                 *pair('eyes/@-eye-bag-decr', 0.9), *pair('eyes/@-eye-scale-incr', 1.0), *pair('eyes/@-eye-corner2-up', 0.3), ('eyebrows/eyebrows-trans-up', 0.4), ('eyebrows/eyebrows-trans-backward', 0.3), ('neck/neck-scale-vert-incr', 0.45), ('neck/neck-scale-horiz-decr', 0.4)],
        style=dict(eye=1.31, tilt=0.070, spread=-0.010, nose=0.82, mouth=(1.01, 1.0), jaw=0.95, chin=0.88, lips=0.013, lift=(0.035, 0.035, 0.010), hollow=0.010, bone=0.010, cheek=0.036, brow=-0.004, width=0.960, clean=1.0),
        rest=dict(smile=0.26, open=-0.03, wide=0.18),
        props={'head': 1.26, 'hand_l': 1.0, 'hand_r': 1.0}, scale=0.98, eyes=('#2c6152', '#7da36c'),
        skin=dict(skin='#f2c0a6', clean=0.95, lipstick='#b2443f', lip_center='#dd7f70', gloss=0.6, lip_rough=0.32, overline=0.15, shadow=('#c08058', '#6a3420', 0.5), shimmer='#ffd9a8', wing=0.8, glow=0.8, contour=0.42, blush=1.45, rouge_soft=('#e8897c', 0.28), blush_lift=0.7, nose_red=0.35, pores=0.2, freckles=0.6, tired=0.0, scalp='#7a3a1c'),
        brow=dict(color='#8a4a26', width=0.027, path=[(0.125, 7.492), (0.27, 7.505), (0.42, 7.507), (0.585, 7.458)], n=430, thick=0.21),
        lashes=0.85),
    # Dame Agatha Pennywhistle, about 38: an heiress with a lilac ponytail and an iron grip on her purse.
    'agatha': dict(
        macro=dict(gender=0.0, age=0.575, muscle=0.55, weight=0.45, height=0.45, proportions=0.95, cupsize=0.5, firmness=0.75),
        race={'asian': 0.65, 'caucasian': 0.35},
        details=[('head/head-oval', 0.40), ('forehead/forehead-scale-vert-decr', 0.55), ('chin/chin-triangle', 0.25), ('chin/chin-width-decr', 0.25), ('chin/chin-prominent-incr', 0.30), ('chin/chin-height-decr', 0.30), *pair('cheek/@-cheek-bones-incr', 0.7), *pair('cheek/@-cheek-volume-decr', 0.1),
                 ('nose/nose-scale-horiz-decr', 0.75), ('nose/nose-point-width-decr', 0.5), ('nose/nose-greek-incr', 0.45), ('nose/nose-point-up', 0.2), ('mouth/mouth-angles-up', 0.05), ('mouth/mouth-cupidsbow-incr', 0.35), ('mouth/mouth-lowerlip-volume-incr', 0.12), ('mouth/mouth-lowerlip-width-incr', 0.55), ('mouth/mouth-upperlip-volume-incr', 0.45),
                 *pair('eyes/@-eye-bag-decr', 0.9), *pair('eyes/@-eye-scale-incr', 0.8), *pair('eyes/@-eye-corner2-up', 0.55), ('eyebrows/eyebrows-angle-up', 0.3), ('eyebrows/eyebrows-trans-up', 0.45), ('eyebrows/eyebrows-trans-backward', 0.3), ('neck/neck-scale-vert-incr', 0.65), ('neck/neck-scale-horiz-decr', 0.5)],
        style=dict(eye=1.29, tilt=0.115, spread=-0.012, nose=0.80, mouth=(0.97, 1.0), jaw=0.93, chin=0.85, lips=0.015, lift=(0.030, 0.030, 0.008), hollow=0.024, bone=0.016, cheek=0.024, brow=-0.012, width=0.950, clean=1.0),
        rest=dict(blinkL=0.02, blinkR=0.02, smile=0.08, open=-0.03, wide=0.13),
        props={'head': 1.26, 'hand_l': 0.98, 'hand_r': 0.98}, scale=0.96, eyes=('#465a94', '#8fa4d2'),
        skin=dict(skin='#f2c8b6', clean=1.0, lipstick='#7d1c44', lip_center='#bb4a75', gloss=0.55, lip_rough=0.32, overline=0.2, shadow=('#a384c0', '#43264e', 0.6), shimmer='#eed9ff', wing=1.0, glow=0.9, contour=0.58, tired=0.0, blush=1.2, rouge_soft=('#dd7f92', 0.30), blush_lift=1.0, nose_red=0.15, pores=0.2, nails='#8f2350', scalp='#8e7cb8'),
        brow=dict(color='#6d5878', width=0.024, path=[(0.125, 7.492), (0.27, 7.506), (0.42, 7.510), (0.595, 7.462)], n=420, thick=0.20),
        lashes=1.0),
    # Lord Percival Swank, about 35: cheekbones first, title second.
    'percival': dict(
        macro=dict(gender=1.0, age=0.545, muscle=0.62, weight=0.42, height=0.72, proportions=0.95),
        race={'caucasian': 1.0},
        details=[('head/head-oval', 0.4), ('head/head-scale-vert-decr', 0.55), ('forehead/forehead-scale-vert-decr', 0.6), ('nose/nose-scale-horiz-decr', 0.45), ('nose/nose-greek-incr', 0.4), ('nose/nose-scale-depth-incr', 0.15), ('chin/chin-prominent-incr', 0.55), ('chin/chin-cleft-incr', 0.6),
                 *pair('cheek/@-cheek-bones-incr', 1.0), *pair('cheek/@-cheek-volume-decr', 0.75), ('eyebrows/eyebrows-angle-up', 0.4), ('eyebrows/eyebrows-trans-up', 0.2), *pair('eyes/@-eye-scale-incr', 0.8), ('mouth/mouth-lowerlip-volume-incr', 0.25), ('neck/neck-scale-vert-incr', 0.5)],
        style=dict(eye=1.13, tilt=0.050, spread=-0.006, nose=0.93, mouth=(1.03, 1.0), jaw=0.99, hollow=0.016, bone=0.010, brow=-0.030, width=0.955, clean=0.7),
        rest=dict(blinkL=0.05, blinkR=0.05, squint=0.16, smirk=0.26, open=-0.03),
        props={'head': 1.22, 'hand_l': 1.03, 'hand_r': 1.03}, scale=1.02, eyes=('#50608a', '#8fa2c6'),
        skin=dict(skin='#e3b595', lips='#ad665d', blush=0.6, nose_red=0.2, clean=0.95, pores=0.3, stubble=0.12, stubble_color='#6a6a72', contour=0.22, tired=0.15, scalp='#a8a4a0'),
        brow=dict(color='#5b5450', width=0.028, path=[(0.115, 7.468), (0.28, 7.508), (0.43, 7.522), (0.575, 7.466)], n=360, thick=0.33, feather=0.50, spread=1.2, front=0.16),
        lashes=0.20),
}

for _n, _low in (('vivienne', 0.20), ('ida', 0.10), ('agatha', 0.18)):
    CAST[_n]['skin']['hair_low'] = _low
    CAST[_n]['skin']['scalp_edge'] = (-0.018, 0.028)
    CAST[_n]['skin']['scalp_noise'] = 0.012

for _n, _low in (('lou', 0.14), ('percival', 0.18), ('jet', 0.10)):
    CAST[_n]['skin']['hair_low'] = _low
CAST['agatha']['skin']['scalp_edge'] = (0.020, 0.070)

for _c in CAST.values():
    _c['skin']['brow'] = (_c['brow']['color'], _c['brow']['width'], _c['brow']['path'])
