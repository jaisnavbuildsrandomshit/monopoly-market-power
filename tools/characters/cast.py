"""The six high rollers as numbers: body, face, complexion. Our own designs; every one is a grown adult.

Ages follow MakeHuman's scale (0.5 is 25 years, 1.0 is 90), so nobody here is under about 30.
"""


def pair(name, w):
    """The same target on both sides of the face."""
    return [(name.replace('@', 'l'), w), (name.replace('@', 'r'), w)]


CAST = {
    # Captain Zara Quill, about 32: flies anything, insures nothing. A scar through one eyebrow.
    'zara': dict(
        macro=dict(gender=0.0, age=0.555, muscle=0.72, weight=0.46, height=0.55, proportions=0.95, cupsize=0.40, firmness=0.8),
        race={'african': 0.85, 'caucasian': 0.15},
        details=[('head/head-oval', 0.30), ('forehead/forehead-scale-vert-decr', 0.45), ('chin/chin-prominent-incr', 0.35), ('chin/chin-height-decr', 0.20), *pair('cheek/@-cheek-bones-incr', 0.75),
                 ('mouth/mouth-upperlip-volume-incr', 0.30), ('mouth/mouth-scale-horiz-incr', 0.25), ('mouth/mouth-angles-up', 0.35),
                 ('nose/nose-scale-horiz-decr', 0.45), ('nose/nose-point-width-decr', 0.30), ('nose/nose-point-up', 0.2),
                 *pair('eyes/@-eye-bag-decr', 0.9), *pair('eyes/@-eye-scale-incr', 1.0), *pair('eyes/@-eye-corner2-up', 0.35), ('eyebrows/eyebrows-trans-up', 0.3), ('neck/neck-scale-vert-incr', 0.45), ('neck/neck-scale-horiz-decr', 0.25)],
        style=dict(eye=1.34, tilt=0.085, spread=-0.006, nose=0.84, mouth=(1.04, 1.0), jaw=0.98, chin=0.92, lips=0.012, lift=(0.030, 0.030, 0.008), hollow=0.024, bone=0.020, cheek=0.018, brow=-0.010, width=0.965, clean=1.0),
        rest=dict(smile=0.10, smirk=0.18, open=-0.03, wide=0.10),
        props={'head': 1.33, 'hand_l': 1.06, 'hand_r': 1.06}, scale=1.0, eyes=('#b8661a', '#ffc24a'),
        skin=dict(skin='#7d4426', lipstick='#a8433a', blush=0.7, blush_color='#b0452f', shadow=('#c9762e', '#8a4a22', 0.75), wing=0.7, nails='#ff7a2e', scalp='#2a1a16', fade=True, hatch=0.0, scar=True),
        brow=dict(color='#1c100d', width=0.036, path=[(0.115, 7.470), (0.28, 7.515), (0.43, 7.540), (0.590, 7.470)], thick=0.30, front=0.30, gap=(0.56, 0.66)),
        lashes=0.75),
    # Ruby Kwan, about 34: retired jewel thief, allegedly. A blade-cut bob with one red streak.
    'ruby': dict(
        macro=dict(gender=0.0, age=0.56, muscle=0.56, weight=0.45, height=0.62, proportions=1.0, cupsize=0.42, firmness=0.8),
        race={'asian': 0.95, 'caucasian': 0.05},
        details=[('head/head-oval', 0.35), ('forehead/forehead-scale-vert-decr', 0.55), ('chin/chin-triangle', 0.35), ('chin/chin-width-decr', 0.25), ('chin/chin-prominent-incr', 0.25), ('chin/chin-height-decr', 0.30), *pair('cheek/@-cheek-bones-incr', 0.55),
                 ('mouth/mouth-upperlip-volume-incr', 0.45), ('mouth/mouth-lowerlip-width-incr', 0.45), ('mouth/mouth-cupidsbow-incr', 0.45),
                 ('nose/nose-scale-horiz-decr', 0.75), ('nose/nose-point-width-decr', 0.55), ('nose/nose-point-up', 0.30), ('nose/nose-greek-incr', 0.30),
                 *pair('eyes/@-eye-bag-decr', 0.9), *pair('eyes/@-eye-scale-incr', 0.85), *pair('eyes/@-eye-corner2-up', 0.6), ('eyebrows/eyebrows-trans-up', 0.35), ('eyebrows/eyebrows-trans-backward', 0.3),
                 ('neck/neck-scale-vert-incr', 0.75), ('neck/neck-scale-horiz-decr', 0.5), ('torso/measure-waist-circ-decr', 0.3)],
        style=dict(eye=1.33, tilt=0.130, spread=-0.010, nose=0.78, mouth=(0.95, 1.0), jaw=0.93, chin=0.82, lips=0.014, lift=(0.032, 0.032, 0.010), hollow=0.020, bone=0.014, cheek=0.020, brow=-0.010, width=0.950, clean=1.0),
        rest=dict(smile=0.06, smirk=0.16, open=-0.03, wide=0.06, blinkL=0.03, blinkR=0.03),
        props={'head': 1.33, 'hand_l': 1.0, 'hand_r': 1.0}, scale=1.0, eyes=('#8a3d10', '#ffab3d'),
        skin=dict(skin='#f3c3a0', lipstick='#d3122f', blush=0.75, blush_color='#e8705c', shadow=('#e05a2c', '#a81f2c', 0.85), wing=1.0, nails='#d3122f', scalp='#0f0c14', hatch=0.0, mole=[0.255, 6.80, 1.46]),
        brow=dict(color='#15101a', width=0.029, path=[(0.120, 7.478), (0.27, 7.520), (0.43, 7.552), (0.610, 7.500)], thick=0.26, front=0.36),
        lashes=1.0),
    # Brick Hollister, about 45: eleven rounds with the champ, now eleven vaults of gold.
    'brick': dict(
        macro=dict(gender=1.0, age=0.64, muscle=1.0, weight=0.86, height=0.74, proportions=0.6),
        race={'caucasian': 1.0},
        details=[('head/head-square', 0.70), ('chin/chin-width-incr', 0.6), ('chin/chin-prominent-incr', 0.4), ('chin/chin-jaw-drop-incr', 0.3), *pair('cheek/@-cheek-bones-incr', 0.6),
                 ('nose/nose-hump-incr', 0.75), ('nose/nose-scale-horiz-incr', 0.45), ('nose/nose-flaring-incr', 0.5), ('eyebrows/eyebrows-trans-forward', 0.8), ('eyebrows/eyebrows-trans-down', 0.35),
                 *pair('eyes/@-eye-scale-incr', 0.6), ('neck/neck-scale-horiz-incr', 0.9), ('neck/neck-scale-depth-incr', 0.6), ('neck/neck-scale-vert-decr', 0.4)],
        style=dict(eye=1.20, tilt=-0.015, spread=0.0, nose=1.10, mouth=(1.05, 1.0), jaw=1.04, hollow=0.010, bone=0.012, brow=-0.030, width=1.0, clean=0.5),
        rest=dict(squint=0.10, smile=0.10, open=-0.03),
        props={'head': 1.22, 'hand_l': 1.30, 'hand_r': 1.30, 'lowerarm_l': 1.10, 'lowerarm_r': 1.10}, scale=1.10, eyes=('#2f6f8e', '#8fd8ec'),
        skin=dict(skin='#e39a70', lips='#a8503f', blush=0.9, blush_color='#cf4f38', nose_red=0.9, hatch=0.9, age=0.75, freckles=0.5, stubble=1.0, stubble_color='#a8441a', jaw_line=0.0),
        brow=dict(color='#a03d12', width=0.056, path=[(0.095, 7.420), (0.27, 7.470), (0.44, 7.500), (0.590, 7.430)], thick=0.55, front=0.75),
        lashes=0.10),
    # Dr. Vik Ohm, about 38: inventor. The hair is load-bearing.
    'vik': dict(
        macro=dict(gender=1.0, age=0.59, muscle=0.36, weight=0.34, height=0.70, proportions=0.75),
        race={'caucasian': 0.62, 'african': 0.18, 'asian': 0.20},
        details=[('head/head-oval', 0.55), ('head/head-scale-vert-incr', 0.35), ('forehead/forehead-scale-vert-incr', 0.35), ('chin/chin-triangle', 0.45), ('chin/chin-prominent-incr', 0.30), *pair('cheek/@-cheek-bones-incr', 0.8), *pair('cheek/@-cheek-volume-decr', 0.7),
                 ('nose/nose-scale-vert-incr', 0.35), ('nose/nose-scale-horiz-decr', 0.25), ('nose/nose-hump-incr', 0.30), ('nose/nose-scale-depth-incr', 0.35), ('mouth/mouth-scale-horiz-incr', 0.45), ('mouth/mouth-angles-up', 0.45),
                 *pair('eyes/@-eye-scale-incr', 1.0), ('eyebrows/eyebrows-trans-up', 0.4), ('neck/neck-scale-vert-incr', 0.95), ('neck/neck-scale-horiz-decr', 0.4)],
        style=dict(eye=1.34, tilt=0.020, spread=0.006, nose=0.96, mouth=(1.06, 1.0), jaw=0.94, chin=0.88, hollow=0.030, bone=0.018, brow=0.012, width=0.945, clean=0.7),
        rest=dict(wide=0.32, smile=0.22, open=-0.03),
        props={'head': 1.30, 'hand_l': 1.14, 'hand_r': 1.14}, scale=1.0, eyes=('#3c6a2a', '#b6e86a'),
        skin=dict(skin='#b5764a', lips='#8f4a3a', blush=0.45, blush_color='#b04a34', nose_red=0.4, hatch=0.7, age=0.15, stubble=0.65, stubble_color='#4a3a3c', scalp='#1a1420', tired=0.8),
        brow=dict(color='#17121c', width=0.050, path=[(0.105, 7.505), (0.27, 7.575), (0.43, 7.590), (0.590, 7.480)], thick=0.48, front=0.60),
        lashes=0.14),
    # Odile Frost, about 42: countess of compound interest. She has never once raised her voice.
    'odile': dict(
        macro=dict(gender=0.0, age=0.60, muscle=0.52, weight=0.42, height=0.66, proportions=1.0, cupsize=0.40, firmness=0.75),
        race={'caucasian': 0.92, 'asian': 0.08},
        details=[('head/head-oval', 0.55), ('forehead/forehead-scale-vert-decr', 0.30), ('chin/chin-triangle', 0.30), ('chin/chin-width-decr', 0.25), ('chin/chin-prominent-incr', 0.40), *pair('cheek/@-cheek-bones-incr', 1.0), *pair('cheek/@-cheek-volume-decr', 0.45),
                 ('nose/nose-scale-horiz-decr', 0.65), ('nose/nose-greek-incr', 0.70), ('nose/nose-point-width-decr', 0.45), ('nose/nose-scale-vert-incr', 0.10), ('mouth/mouth-cupidsbow-incr', 0.55), ('mouth/mouth-upperlip-volume-incr', 0.30), ('mouth/mouth-scale-horiz-decr', 0.25),
                 *pair('eyes/@-eye-bag-decr', 0.8), *pair('eyes/@-eye-scale-incr', 0.75), *pair('eyes/@-eye-corner2-up', 0.5), ('eyebrows/eyebrows-angle-up', 0.4), ('eyebrows/eyebrows-trans-up', 0.55), ('neck/neck-scale-vert-incr', 1.0), ('neck/neck-scale-horiz-decr', 0.6)],
        style=dict(eye=1.25, tilt=0.095, spread=-0.004, nose=0.82, mouth=(0.92, 1.0), jaw=0.92, chin=0.84, lips=0.010, lift=(0.018, 0.018, 0.004), hollow=0.034, bone=0.024, cheek=0.004, brow=0.004, width=0.935, clean=1.0),
        rest=dict(blinkL=0.10, blinkR=0.10, open=-0.03, smile=0.02),
        props={'head': 1.30, 'hand_l': 1.0, 'hand_r': 1.0}, scale=1.0, eyes=('#3f74c4', '#b9ecff'),
        skin=dict(skin='#f4d3c4', lipstick='#6a1a4a', blush=0.55, blush_color='#d06a7c', shadow=('#6f9fe0', '#3a4a96', 0.85), wing=0.9, nails='#c9d6ee', scalp='#8e98b4', hatch=0.0, mole=[0.30, 6.90, 1.44], gaunt=0.5),
        brow=dict(color='#59607c', width=0.023, path=[(0.125, 7.500), (0.27, 7.565), (0.43, 7.605), (0.620, 7.530)], thick=0.22, front=0.45),
        lashes=0.9),
    # Prince Lucien Vale, about 33: heir to a country that was repossessed.
    'lucien': dict(
        macro=dict(gender=1.0, age=0.56, muscle=0.66, weight=0.42, height=0.78, proportions=0.95),
        race={'caucasian': 0.9, 'african': 0.1},
        details=[('head/head-oval', 0.45), ('head/head-scale-vert-decr', 0.35), ('forehead/forehead-scale-vert-decr', 0.45), ('nose/nose-scale-horiz-decr', 0.45), ('nose/nose-greek-incr', 0.55), ('chin/chin-prominent-incr', 0.45), ('chin/chin-triangle', 0.2),
                 *pair('cheek/@-cheek-bones-incr', 1.0), *pair('cheek/@-cheek-volume-decr', 0.6), ('eyebrows/eyebrows-angle-up', 0.45), ('eyebrows/eyebrows-trans-up', 0.2), *pair('eyes/@-eye-scale-incr', 0.9), *pair('eyes/@-eye-corner2-up', 0.3), ('mouth/mouth-lowerlip-volume-incr', 0.25), ('neck/neck-scale-vert-incr', 0.6)],
        style=dict(eye=1.24, tilt=0.070, spread=-0.004, nose=0.90, mouth=(1.0, 1.0), jaw=0.97, chin=0.95, hollow=0.026, bone=0.018, brow=-0.020, width=0.955, clean=0.85),
        rest=dict(blinkL=0.08, blinkR=0.08, smirk=0.30, open=-0.03),
        props={'head': 1.28, 'hand_l': 1.05, 'hand_r': 1.05}, scale=1.04, eyes=('#6a2f9e', '#c79bff'),
        skin=dict(skin='#d9a07a', lips='#a5564c', blush=0.45, blush_color='#c25a44', nose_red=0.2, hatch=0.55, stubble=0.0, stubble_color='#120e18', scalp='#120e18', goatee=True, liner=0.5),
        brow=dict(color='#120e18', width=0.040, path=[(0.110, 7.450), (0.28, 7.515), (0.44, 7.560), (0.600, 7.490)], thick=0.38, front=0.40),
        lashes=0.30),
}

for _n, _low in (('zara', 0.10), ('ruby', 0.18), ('vik', -0.04), ('odile', 0.10), ('lucien', 0.14)):
    CAST[_n]['skin']['hair_low'] = _low
    CAST[_n]['skin']['scalp_edge'] = (-0.010, 0.020)
