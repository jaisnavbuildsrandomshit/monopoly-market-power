"""The six regulars as numbers: body, face, complexion. Our own designs, nobody's likeness; every one is a grown adult.

Ages follow MakeHuman's scale (0.5 is 25 years, 1.0 is 90), so nobody here is under about 30. They are built like the
people of an animated film: real bones under clear, simple shapes, heads and hands a good quarter bigger than life so
that a face reads across the table, large eyes, and one shape that is only theirs (a square, a long oval, a blade).
"""

import hands


def pair(name, w):
    """The same target on both sides of the face."""
    return [(name.replace('@', 'l'), w), (name.replace('@', 'r'), w)]


# Clothes are cut over this shape, so it is kept plain.
SOFT = [('breast/nipple-point-decr', 1.0), ('breast/nipple-size-decr', 1.0)]

CAST = {
    # Captain Zara Quill, about 34: flies anything, insures nothing. A scar through one eyebrow.
    'zara': dict(
        macro=dict(gender=0.0, age=0.565, muscle=0.68, weight=0.46, height=0.58, proportions=0.85, cupsize=0.22, firmness=0.7),
        race={'african': 0.86, 'caucasian': 0.14},
        details=[('head/head-oval', 0.30), ('forehead/forehead-scale-vert-decr', 0.40), ('chin/chin-prominent-incr', 0.30), ('chin/chin-height-decr', 0.15), *pair('cheek/@-cheek-bones-incr', 0.75),
                 ('mouth/mouth-cupidsbow-incr', 0.30), ('mouth/mouth-angles-up', 0.30), ('nose/nose-scale-horiz-decr', 0.25), ('nose/nose-point-width-decr', 0.10), ('nose/nose-point-up', 0.12),
                 *pair('eyes/@-eye-bag-decr', 0.9), *pair('eyes/@-eye-scale-incr', 0.85), *pair('eyes/@-eye-corner2-up', 0.30), ('eyebrows/eyebrows-trans-up', 0.25), ('neck/neck-scale-vert-incr', 0.45), ('neck/neck-scale-horiz-decr', 0.25), *SOFT],
        style=dict(eye=1.34, tilt=0.070, spread=0.004, nose=0.94, mouth=(0.98, 1.04), jaw=0.955, chin=0.90, lips=0.006, lift=(0.022, 0.026, 0.008), hollow=0.016, bone=0.018, cheek=0.022, width=0.965, clean=1.0),
        rest=dict(smile=0.10, smirk=0.18, open=-0.03, blinkL=0.16, blinkR=0.16),
        sculpt=hands.shape('fine'),
        props={'head': 1.27, 'hand_l': 1.16, 'hand_r': 1.16}, scale=1.0, eyes=dict(iris='#5a2a0c', inner='#c07a26'),
        skin=dict(skin='#7c4a2f', lipstick=('#8a3430', 0.80), blush=0.60, shadow=('#a8622a', 0.45), liner=0.85, wing=0.6, scalp='#2a1a15', fade=True, scar=True, nails='#d9622b', gloss=0.6),
        brow=dict(color='#1c110d', width=0.050, path=[(0.105, 7.470), (0.27, 7.512), (0.42, 7.538), (0.585, 7.470)], thick=0.42, front=0.56, gap=(0.62, 0.68)),
        lashes=0.75),
    # Ruby Kwan, about 36: retired jewel thief, allegedly. A blade-cut bob with one red streak.
    'ruby': dict(
        macro=dict(gender=0.0, age=0.575, muscle=0.54, weight=0.52, height=0.62, proportions=0.90, cupsize=0.24, firmness=0.7),
        race={'asian': 0.95, 'caucasian': 0.05},
        details=[('head/head-oval', 0.32), ('forehead/forehead-scale-vert-decr', 0.45), ('chin/chin-triangle', 0.32), ('chin/chin-width-decr', 0.18), ('chin/chin-prominent-incr', 0.22), ('chin/chin-height-decr', 0.18), *pair('cheek/@-cheek-bones-incr', 0.55),
                 ('mouth/mouth-upperlip-volume-incr', 0.42), ('mouth/mouth-lowerlip-width-incr', 0.30), ('mouth/mouth-cupidsbow-incr', 0.42), ('nose/nose-scale-horiz-decr', 0.60), ('nose/nose-point-width-decr', 0.42), ('nose/nose-point-up', 0.18), ('nose/nose-greek-incr', 0.25),
                 *pair('eyes/@-eye-bag-decr', 0.9), *pair('eyes/@-eye-scale-incr', 0.75), *pair('eyes/@-eye-corner2-up', 0.50), ('eyebrows/eyebrows-trans-up', 0.30),
                 ('neck/neck-scale-vert-incr', 0.65), ('neck/neck-scale-horiz-decr', 0.45), ('torso/measure-waist-circ-decr', 0.45), *SOFT],
        style=dict(eye=1.32, tilt=0.105, spread=0.0, nose=0.84, mouth=(0.98, 1.04), jaw=0.94, chin=0.86, lips=0.013, lift=(0.026, 0.026, 0.008), hollow=0.018, bone=0.014, cheek=0.018, width=0.955, clean=1.0),
        rest=dict(smile=0.06, smirk=0.16, open=-0.03, blinkL=0.12, blinkR=0.12),
        sculpt=hands.shape('slender'),
        props={'head': 1.27, 'hand_l': 1.18, 'hand_r': 1.18}, scale=1.0, eyes=dict(deep=True, iris='#1c0c07', inner='#64301a'),
        skin=dict(skin='#efc9b0', lipstick=('#b8142a', 0.95), blush=0.55, shadow=('#a8504a', 0.42), liner=1.0, wing=1.0, nails='#c0142a', scalp='#121014', mole=[-0.262, 6.835], gloss=0.6),
        form='ruby', lash=dict(line=1.0, flick=1.0, length=0.62, lower=0.35),
        brow=dict(color='#231a1a', width=0.024, path=[(0.130, 7.522), (0.27, 7.558), (0.42, 7.578), (0.605, 7.528)], profile=(0.45, 0.85, 1.0, 0.72, 0.03))),
    # Brick Hollister, about 46: eleven rounds with the champ, now eleven vaults of gold.
    'brick': dict(wide=0.8,
        macro=dict(gender=1.0, age=0.645, muscle=1.0, weight=0.84, height=0.74, proportions=0.60),
        race={'caucasian': 1.0},
        details=[('head/head-square', 0.65), ('chin/chin-width-incr', 0.55), ('chin/chin-prominent-incr', 0.38), ('chin/chin-jaw-drop-incr', 0.28), *pair('cheek/@-cheek-bones-incr', 0.55),
                 ('nose/nose-hump-incr', 0.75), ('nose/nose-scale-horiz-incr', 0.50), ('nose/nose-flaring-incr', 0.50), ('eyebrows/eyebrows-trans-forward', 0.75), ('eyebrows/eyebrows-trans-down', 0.30),
                 *pair('eyes/@-eye-scale-incr', 0.55), ('neck/neck-scale-horiz-incr', 0.85), ('neck/neck-scale-depth-incr', 0.55), ('neck/neck-scale-vert-decr', 0.35)],
        style=dict(eye=1.20, tilt=-0.015, nose=1.12, mouth=(1.05, 1.0), jaw=1.04, hollow=0.010, bone=0.012, brow=-0.024, clean=0.6),
        rest=dict(squint=0.10, smile=0.10, open=-0.03, blinkL=0.08, blinkR=0.08),
        sculpt=hands.shape('mitts'),
        props={'head': 1.19, 'hand_l': 1.24, 'hand_r': 1.24, 'lowerarm_l': 1.08, 'lowerarm_r': 1.08}, scale=1.07, eyes=dict(deep=True, iris='#1d5f92', inner='#8fd0ee'),
        skin=dict(skin='#e2a886', lips='#b0604e', blush=1.0, nose_red=1.0, freckles=0.42, beard='#9a4a22',
            lines=[([(0.500, 7.335), (0.565, 7.365), (0.615, 7.372)], 0.012, 0.007), ([(0.500, 7.290), (0.568, 7.290), (0.620, 7.272)], 0.012, 0.007)],
            lines1=[([(-0.34, 7.790), (-0.16, 7.822), (0.16, 7.822), (0.34, 7.790)], 0.018, 0.006)], scars=[([(-0.300, 7.640), (-0.345, 7.440)], 0.012)]),
        form='brick', lash=dict(line=0.0, flick=0.0, length=0.10, lower=0.0),
        brow=dict(color='#8a3e18', width=0.050, path=[(0.105, 7.480), (0.27, 7.525), (0.43, 7.545), (0.610, 7.480)], profile=(0.80, 1.0, 1.0, 0.80, 0.10), long=1.9, raise_=0.02)),
    # Dr. Vik Ohm, about 40: inventor. The hair is load-bearing.
    'vik': dict(wide=1.1,
        macro=dict(gender=1.0, age=0.60, muscle=0.38, weight=0.34, height=0.72, proportions=0.74),
        race={'caucasian': 0.60, 'african': 0.18, 'asian': 0.22},
        details=[('head/head-oval', 0.55), ('head/head-scale-vert-incr', 0.35), ('forehead/forehead-scale-vert-incr', 0.30), ('chin/chin-triangle', 0.42), ('chin/chin-prominent-incr', 0.30), *pair('cheek/@-cheek-bones-incr', 0.75), *pair('cheek/@-cheek-volume-decr', 0.65),
                 ('nose/nose-scale-vert-incr', 0.35), ('nose/nose-scale-horiz-decr', 0.20), ('nose/nose-hump-incr', 0.32), ('nose/nose-scale-depth-incr', 0.38), ('mouth/mouth-scale-horiz-incr', 0.42), ('mouth/mouth-angles-up', 0.42),
                 *pair('eyes/@-eye-scale-incr', 0.90), ('eyebrows/eyebrows-trans-up', 0.35), ('neck/neck-scale-vert-incr', 0.90), ('neck/neck-scale-horiz-decr', 0.38)],
        style=dict(eye=1.32, tilt=0.015, spread=0.006, nose=1.0, mouth=(1.06, 1.0), jaw=0.95, chin=0.90, hollow=0.028, bone=0.018, brow=0.010, width=0.95, clean=0.8),
        rest=dict(wide=0.10, smile=0.20, open=-0.03),
        sculpt=hands.shape('long'),
        props={'head': 1.26, 'hand_l': 1.14, 'hand_r': 1.14}, scale=1.0, eyes=dict(iris='#33561f', inner='#a8d060'),
        skin=dict(skin='#b27c55', lips='#904e40', blush=0.55, nose_red=0.6, age=0.35, stubble=0.7, stubble_color='#3a2e30', scalp='#1c1418', tired=0.6, gaunt=0.5),
        brow=dict(color='#1d1518', width=0.050, path=[(0.100, 7.495), (0.27, 7.562), (0.43, 7.580), (0.585, 7.475)], thick=0.55, front=0.62),
        lashes=0.14),
    # Odile Frost, about 45: countess of compound interest. She has never once raised her voice.
    'odile': dict(
        macro=dict(gender=0.0, age=0.62, muscle=0.50, weight=0.42, height=0.68, proportions=0.92, cupsize=0.24, firmness=0.7),
        race={'caucasian': 0.93, 'asian': 0.07},
        details=[('head/head-oval', 0.55), ('forehead/forehead-scale-vert-decr', 0.25), ('chin/chin-triangle', 0.28), ('chin/chin-width-decr', 0.20), ('chin/chin-prominent-incr', 0.36), *pair('cheek/@-cheek-bones-incr', 0.95), *pair('cheek/@-cheek-volume-decr', 0.45),
                 ('nose/nose-scale-horiz-decr', 0.55), ('nose/nose-greek-incr', 0.62), ('nose/nose-point-width-decr', 0.38), ('mouth/mouth-cupidsbow-incr', 0.50), ('mouth/mouth-upperlip-volume-incr', 0.25), ('mouth/mouth-scale-horiz-decr', 0.15),
                 *pair('eyes/@-eye-bag-decr', 0.8), *pair('eyes/@-eye-scale-incr', 0.70), *pair('eyes/@-eye-corner2-up', 0.45), ('eyebrows/eyebrows-angle-up', 0.35), ('eyebrows/eyebrows-trans-up', 0.45), ('neck/neck-scale-vert-incr', 0.90), ('neck/neck-scale-horiz-decr', 0.55), *SOFT],
        style=dict(eye=1.26, tilt=0.080, nose=0.86, mouth=(0.95, 1.04), jaw=0.93, chin=0.87, lips=0.010, lift=(0.016, 0.016, 0.004), hollow=0.030, bone=0.022, cheek=0.006, brow=0.004, width=0.94, clean=1.0),
        rest=dict(blinkL=0.22, blinkR=0.22, open=-0.03, smile=0.02),
        sculpt=hands.shape('slender'),
        props={'head': 1.25, 'hand_l': 1.16, 'hand_r': 1.16}, scale=1.0, eyes=dict(iris='#2f5f9a', inner='#a4d4ee'),
        skin=dict(skin='#f0cfc0', lipstick=('#6a1640', 0.92), blush=0.50, shadow=('#5a6aa0', 0.62), liner=0.95, wing=0.8, nails='#9aa6bc', scalp='#8a8c98', mole=[0.30, 6.90, 1.44], age=0.20, gloss=0.45, gaunt=0.5),
        brow=dict(color='#5c5a66', width=0.033, path=[(0.115, 7.492), (0.26, 7.548), (0.42, 7.585), (0.600, 7.515)], thick=0.32, front=0.52),
        lashes=0.9),
    # Prince Lucien Vale, about 34: heir to a country that was repossessed.
    'lucien': dict(wide=0.9,
        macro=dict(gender=1.0, age=0.57, muscle=0.66, weight=0.43, height=0.78, proportions=0.90),
        race={'caucasian': 0.90, 'african': 0.10},
        details=[('head/head-oval', 0.55), ('forehead/forehead-scale-vert-decr', 0.30), ('nose/nose-scale-horiz-decr', 0.38), ('nose/nose-greek-incr', 0.50), ('chin/chin-prominent-incr', 0.50), ('chin/chin-triangle', 0.28), ('chin/chin-jaw-drop-decr', 0.15),
                 *pair('cheek/@-cheek-bones-incr', 0.90), *pair('cheek/@-cheek-volume-decr', 0.55), ('eyebrows/eyebrows-angle-up', 0.38), *pair('eyes/@-eye-scale-incr', 0.75), *pair('eyes/@-eye-corner2-up', 0.28), ('mouth/mouth-lowerlip-volume-incr', 0.22), ('neck/neck-scale-vert-incr', 0.55)],
        style=dict(eye=1.24, tilt=0.065, nose=0.95, jaw=0.965, chin=0.92, hollow=0.030, bone=0.022, brow=-0.018, width=0.945, clean=0.9),
        rest=dict(blinkL=0.18, blinkR=0.18, smirk=0.30, open=-0.03),
        sculpt=hands.shape('fine'),
        props={'head': 1.24, 'hand_l': 1.12, 'hand_r': 1.12}, scale=1.03, eyes=dict(iris='#2c4a2c', inner='#94b060'),
        skin=dict(skin='#d5a27e', lips='#a3594c', blush=0.45, nose_red=0.25, stubble=0.45, stubble_color='#2a2022', scalp='#161214', liner=0.35),
        brow=dict(color='#1c1517', width=0.041, path=[(0.105, 7.450), (0.28, 7.508), (0.44, 7.548), (0.590, 7.480)], thick=0.46, front=0.46),
        lashes=0.30),
}

for _n, _low in (('zara', 0.10), ('ruby', 0.18), ('vik', -0.04), ('odile', 0.10), ('lucien', 0.14)):
    CAST[_n]['skin']['hair_low'] = _low
    CAST[_n]['skin']['scalp_edge'] = (-0.020, 0.030)
