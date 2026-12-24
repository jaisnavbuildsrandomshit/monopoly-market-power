"""The six regulars as numbers: body, face, complexion. Our own designs, nobody's likeness; every one is a grown adult.

Ages follow MakeHuman's scale (0.5 is 25 years, 1.0 is 90), so nobody here is under about 30. Proportions are
natural: what sets them apart is bone, build, complexion and dress, the way it is with real people.
"""


def pair(name, w):
    """The same target on both sides of the face."""
    return [(name.replace('@', 'l'), w), (name.replace('@', 'r'), w)]


# Clothes are cut over this shape, so it is kept plain.
SOFT = [('breast/nipple-point-decr', 1.0), ('breast/nipple-size-decr', 1.0)]

CAST = {
    # Captain Zara Quill, about 34: flies anything, insures nothing. A scar through one eyebrow.
    'zara': dict(
        macro=dict(gender=0.0, age=0.565, muscle=0.66, weight=0.45, height=0.60, proportions=0.80, cupsize=0.22, firmness=0.7),
        race={'african': 0.86, 'caucasian': 0.14},
        details=[('head/head-oval', 0.30), ('forehead/forehead-scale-vert-decr', 0.20), ('chin/chin-prominent-incr', 0.20), *pair('cheek/@-cheek-bones-incr', 0.55), *pair('cheek/@-cheek-volume-decr', 0.15),
                 ('mouth/mouth-upperlip-volume-incr', 0.15), ('mouth/mouth-angles-up', 0.15), ('nose/nose-scale-horiz-decr', 0.30), ('nose/nose-point-width-decr', 0.15),
                 *pair('eyes/@-eye-bag-decr', 0.7), *pair('eyes/@-eye-scale-incr', 0.25), *pair('eyes/@-eye-corner2-up', 0.25), ('neck/neck-scale-vert-incr', 0.35), ('neck/neck-scale-horiz-decr', 0.20), *SOFT],
        style=dict(eye=1.06, tilt=0.035, nose=0.94, jaw=0.985, chin=0.97, lift=(0.008, 0.008, 0.002), hollow=0.010, bone=0.008, cheek=0.004, clean=0.75),
        rest=dict(smile=0.08, smirk=0.16, open=-0.03),
        props={'head': 1.03}, scale=1.0, eyes=dict(iris='#4a2a12', inner='#7a4a1e'),
        skin=dict(photo='young_african_female', skin='#7a4a33', lipstick=('#7a3a36', 0.45), blush=0.35, shadow=('#4a2618', 0.40), liner=0.55, scalp='#1c1210', fade=True, scar=True, freckles=0.0, nails='#5a3026', gloss=0.55),
        brow=dict(color='#120b09', width=0.034, path=[(0.105, 7.462), (0.26, 7.498), (0.41, 7.520), (0.550, 7.468)], gap=(0.56, 0.64), n=230),
        lashes=0.65),
    # Ruby Kwan, about 36: retired jewel thief, allegedly. A blade-cut bob with one red streak.
    'ruby': dict(
        macro=dict(gender=0.0, age=0.575, muscle=0.52, weight=0.45, height=0.62, proportions=0.88, cupsize=0.24, firmness=0.7),
        race={'asian': 0.95, 'caucasian': 0.05},
        details=[('head/head-oval', 0.30), ('forehead/forehead-scale-vert-decr', 0.25), ('chin/chin-triangle', 0.22), ('chin/chin-prominent-incr', 0.15), *pair('cheek/@-cheek-bones-incr', 0.45),
                 ('mouth/mouth-upperlip-volume-incr', 0.30), ('mouth/mouth-lowerlip-volume-incr', 0.15), ('mouth/mouth-cupidsbow-incr', 0.30), ('nose/nose-scale-horiz-decr', 0.35), ('nose/nose-point-width-decr', 0.25), ('nose/nose-greek-incr', 0.15),
                 *pair('eyes/@-eye-bag-decr', 0.8), *pair('eyes/@-eye-scale-incr', 0.30), *pair('eyes/@-eye-corner2-up', 0.35), ('neck/neck-scale-vert-incr', 0.50), ('neck/neck-scale-horiz-decr', 0.35), ('torso/measure-waist-circ-decr', 0.25), *SOFT],
        style=dict(eye=1.07, tilt=0.055, nose=0.92, jaw=0.965, chin=0.93, lips=0.003, lift=(0.010, 0.010, 0.003), hollow=0.008, bone=0.006, cheek=0.006, clean=0.85),
        rest=dict(smile=0.05, smirk=0.14, open=-0.03, blinkL=0.04, blinkR=0.04),
        props={'head': 1.02}, scale=1.0, eyes=dict(iris='#2c170b', inner='#5a341a'),
        skin=dict(photo='young_asian_female', skin='#e3b796', lipstick=('#a80f24', 0.92), blush=0.40, shadow=('#6a2f26', 0.50), liner=0.95, wing=1.0, nails='#a80f24', scalp='#0c0908', mole=[0.255, 6.80, 1.46], gloss=0.5),
        brow=dict(color='#17110f', width=0.027, path=[(0.105, 7.468), (0.24, 7.498), (0.40, 7.525), (0.545, 7.482)], n=260),
        lashes=0.9),
    # Brick Hollister, about 46: eleven rounds with the champ, now eleven vaults of gold.
    'brick': dict(wide=0.6, 
        macro=dict(gender=1.0, age=0.655, muscle=0.94, weight=0.78, height=0.74, proportions=0.62),
        race={'caucasian': 1.0},
        details=[('head/head-square', 0.45), ('chin/chin-width-incr', 0.35), ('chin/chin-prominent-incr', 0.25), ('chin/chin-jaw-drop-incr', 0.15), *pair('cheek/@-cheek-bones-incr', 0.30),
                 ('nose/nose-hump-incr', 0.55), ('nose/nose-scale-horiz-incr', 0.35), ('nose/nose-flaring-incr', 0.25), ('nose/nose-compression-compress', 0.15), ('eyebrows/eyebrows-trans-forward', 0.45), ('eyebrows/eyebrows-trans-down', 0.20), ('neck/neck-scale-horiz-incr', 0.55), ('neck/neck-scale-depth-incr', 0.35), ('neck/neck-scale-vert-decr', 0.20)],
        style=dict(eye=1.0, nose=1.03, jaw=1.01, brow=-0.012, clean=0.15),
        rest=dict(squint=0.10, smile=0.08, open=-0.03),
        props={'head': 1.0, 'hand_l': 1.06, 'hand_r': 1.06}, scale=1.05, eyes=dict(iris='#3f6076', inner='#7a93a0'),
        skin=dict(photo='middleage_caucasian_male', skin='#c98f72', lips='#9a5a4c', blush=0.85, nose_red=0.8, age=0.6, freckles=0.5, stubble=0.6, stubble_color='#7a3a18', scalp='#8a5a44', scalp_amt=0.25, scar2=True),
        brow=dict(color='#7a3a18', width=0.050, path=[(0.090, 7.425), (0.26, 7.462), (0.42, 7.485), (0.560, 7.428)], n=260),
        lashes=0.12),
    # Dr. Vik Ohm, about 40: inventor. The hair is load-bearing.
    'vik': dict(wide=0.9, 
        macro=dict(gender=1.0, age=0.61, muscle=0.40, weight=0.36, height=0.72, proportions=0.70),
        race={'caucasian': 0.58, 'african': 0.17, 'asian': 0.25},
        details=[('head/head-oval', 0.45), ('head/head-scale-vert-incr', 0.15), ('forehead/forehead-scale-vert-incr', 0.15), ('chin/chin-triangle', 0.25), ('chin/chin-prominent-incr', 0.20), *pair('cheek/@-cheek-bones-incr', 0.55), *pair('cheek/@-cheek-volume-decr', 0.50),
                 ('nose/nose-scale-vert-incr', 0.20), ('nose/nose-hump-incr', 0.25), ('nose/nose-scale-depth-incr', 0.20), ('mouth/mouth-angles-up', 0.20), *pair('eyes/@-eye-scale-incr', 0.25), ('neck/neck-scale-vert-incr', 0.50), ('neck/neck-scale-horiz-decr', 0.20)],
        style=dict(eye=1.04, nose=0.98, jaw=0.98, chin=0.96, hollow=0.012, bone=0.008, clean=0.25),
        rest=dict(wide=0.10, smile=0.12, open=-0.03),
        props={'head': 1.02, 'hand_l': 1.03, 'hand_r': 1.03}, scale=1.0, eyes=dict(iris='#4a4a22', inner='#8a7a3a'),
        skin=dict(photo='middleage_caucasian_male', skin='#a87353', lips='#80493c', blush=0.35, nose_red=0.3, age=0.25, stubble=0.8, stubble_color='#1f1815', scalp='#0e0a08', tired=0.7),
        brow=dict(color='#17110f', width=0.044, path=[(0.092, 7.470), (0.26, 7.512), (0.42, 7.530), (0.565, 7.462)], n=280),
        lashes=0.18),
    # Odile Frost, about 45: countess of compound interest. She has never once raised her voice.
    'odile': dict(
        macro=dict(gender=0.0, age=0.625, muscle=0.50, weight=0.42, height=0.68, proportions=0.90, cupsize=0.24, firmness=0.7),
        race={'caucasian': 0.94, 'asian': 0.06},
        details=[('head/head-oval', 0.45), ('forehead/forehead-scale-vert-decr', 0.12), ('chin/chin-triangle', 0.15), ('chin/chin-prominent-incr', 0.25), *pair('cheek/@-cheek-bones-incr', 0.70), *pair('cheek/@-cheek-volume-decr', 0.40),
                 ('nose/nose-scale-horiz-decr', 0.35), ('nose/nose-greek-incr', 0.40), ('nose/nose-point-width-decr', 0.20), ('mouth/mouth-cupidsbow-incr', 0.30), ('mouth/mouth-upperlip-volume-incr', 0.12),
                 *pair('eyes/@-eye-bag-decr', 0.6), *pair('eyes/@-eye-scale-incr', 0.25), *pair('eyes/@-eye-corner2-up', 0.25), ('eyebrows/eyebrows-angle-up', 0.20), ('eyebrows/eyebrows-trans-up', 0.20), ('neck/neck-scale-vert-incr', 0.65), ('neck/neck-scale-horiz-decr', 0.40), *SOFT],
        style=dict(eye=1.05, tilt=0.035, nose=0.93, jaw=0.965, chin=0.94, lift=(0.006, 0.006, 0.0), hollow=0.014, bone=0.010, clean=0.65),
        rest=dict(blinkL=0.07, blinkR=0.07, open=-0.03, smile=0.02),
        props={'head': 1.02}, scale=1.0, eyes=dict(iris='#4c6c86', inner='#9db4c0'),
        skin=dict(photo='middleage_caucasian_female', skin='#e8c3ae', lipstick=('#6a1430', 0.88), blush=0.35, shadow=('#4a4a62', 0.50), liner=0.8, wing=0.5, nails='#8d95a8', scalp='#7d746c', mole=[0.30, 6.90, 1.44], age=0.12, gloss=0.35),
        brow=dict(color='#6a5a50', width=0.023, path=[(0.110, 7.478), (0.25, 7.516), (0.41, 7.545), (0.560, 7.492)], n=200),
        lashes=0.75),
    # Prince Lucien Vale, about 34: heir to a country that was repossessed.
    'lucien': dict(wide=0.8, 
        macro=dict(gender=1.0, age=0.57, muscle=0.66, weight=0.44, height=0.78, proportions=0.86),
        race={'caucasian': 0.90, 'african': 0.10},
        details=[('head/head-oval', 0.35), ('forehead/forehead-scale-vert-decr', 0.15), ('nose/nose-scale-horiz-decr', 0.25), ('nose/nose-greek-incr', 0.35), ('chin/chin-prominent-incr', 0.30), *pair('cheek/@-cheek-bones-incr', 0.60), *pair('cheek/@-cheek-volume-decr', 0.40),
                 ('eyebrows/eyebrows-angle-up', 0.15), *pair('eyes/@-eye-scale-incr', 0.25), *pair('eyes/@-eye-corner2-up', 0.15), ('mouth/mouth-lowerlip-volume-incr', 0.15), ('neck/neck-scale-vert-incr', 0.35)],
        style=dict(eye=1.04, tilt=0.020, nose=0.95, jaw=0.99, chin=0.98, hollow=0.010, bone=0.008, brow=-0.006, clean=0.55),
        rest=dict(blinkL=0.06, blinkR=0.06, smirk=0.24, open=-0.03),
        props={'head': 1.01, 'hand_l': 1.0, 'hand_r': 1.0}, scale=1.03, eyes=dict(iris='#3a4a34', inner='#7a7a52'),
        skin=dict(photo='young_caucasian_male', skin='#cf9f80', lips='#9a5a50', blush=0.30, nose_red=0.15, stubble=0.7, stubble_color='#1a1412', goatee=True, scalp='#0c0908'),
        brow=dict(color='#17110f', width=0.036, path=[(0.095, 7.450), (0.27, 7.492), (0.43, 7.518), (0.570, 7.460)], n=260),
        lashes=0.30),
}

for _n, _low in (('zara', 0.10), ('ruby', 0.18), ('vik', -0.02), ('odile', 0.06), ('lucien', 0.08)):
    CAST[_n]['skin']['hair_low'] = _low
    CAST[_n]['skin']['scalp_edge'] = (-0.030, 0.050)
