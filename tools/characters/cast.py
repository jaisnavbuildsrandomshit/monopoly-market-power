"""The six regulars as numbers: body, complexion, brows and lashes. Their heads are designed in headform.py (`form`).
Our own designs, nobody's likeness; every one is a grown adult.

Ages follow MakeHuman's scale (0.5 is 25 years, 1.0 is 90), so nobody here is under about 30. They are built like the
people of an animated film: real bones under clear, simple shapes, heads and hands a good quarter bigger than life so
that a face reads across the table, large eyes, and one shape that is only theirs (a square, a long oval, a blade).

Points on a face (brows, scars, lines, a mole) are given on the design's own axes: x toward the character's left, y up,
in decimetres; eyes lie near y = 7.35, the mouth near 6.68.
"""

import hands

# Clothes are cut over this shape, so it is kept plain.
SOFT = [('breast/nipple-point-decr', 1.0), ('breast/nipple-size-decr', 1.0)]

CAST = {
    # Captain Zara Quill, about 34: flies anything, insures nothing. A scar through one eyebrow.
    'zara': dict(
        macro=dict(gender=0.0, age=0.565, muscle=0.68, weight=0.46, height=0.58, proportions=0.85, cupsize=0.22, firmness=0.7),
        race={'african': 0.86, 'caucasian': 0.14},
        details=[('neck/neck-scale-vert-incr', 0.45), ('neck/neck-scale-horiz-decr', 0.25), *SOFT],
        sculpt=hands.shape('fine'), props={'head': 1.27, 'hand_l': 1.16, 'hand_r': 1.16}, scale=1.0,
        form='zara', eyes=dict(iris='#5a2a0c', inner='#d08a30'),
        lash=dict(line=0.8, flick=0.55, length=0.55, lower=0.35),
        skin=dict(skin='#7e4a30', lipstick=('#86303c', 0.74), blush=0.75, shadow=('#9a5426', 0.40), liner=0.8, wing=0.45, scalp='#2a1a15', fade=True, nails='#d9622b', gloss=0.7,
            scars=[([(0.452, 7.665), (0.470, 7.545), (0.478, 7.470)], 0.010)]),
        brow=dict(color='#1c110d', width=0.027, path=[(0.122, 7.516), (0.27, 7.560), (0.43, 7.586), (0.615, 7.522)], profile=(0.34, 0.86, 1.0, 0.72, 0.04), long=1.45, gap=(0.70, 0.745))),
    # Ruby Kwan, about 36: retired jewel thief, allegedly. A blade-cut bob with one red streak.
    'ruby': dict(
        macro=dict(gender=0.0, age=0.575, muscle=0.54, weight=0.52, height=0.62, proportions=0.90, cupsize=0.24, firmness=0.7),
        race={'asian': 0.95, 'caucasian': 0.05},
        details=[('neck/neck-scale-vert-incr', 0.65), ('neck/neck-scale-horiz-decr', 0.45), ('torso/measure-waist-circ-decr', 0.45), *SOFT],
        sculpt=hands.shape('slender'), props={'head': 1.27, 'hand_l': 1.18, 'hand_r': 1.18}, scale=1.0,
        form='ruby', eyes=dict(iris='#1c0c07', inner='#64301a'),
        lash=dict(line=1.0, flick=1.0, length=0.62, lower=0.35),
        skin=dict(skin='#efc9b0', lipstick=('#b8142a', 0.95), blush=0.55, shadow=('#a8504a', 0.42), liner=1.0, wing=1.0, nails='#c0142a', scalp='#121014', mole=[-0.262, 6.835], gloss=0.6),
        brow=dict(color='#231a1a', width=0.024, path=[(0.130, 7.522), (0.27, 7.558), (0.42, 7.578), (0.605, 7.528)], profile=(0.45, 0.85, 1.0, 0.72, 0.03))),
    # Brick Hollister, about 46: eleven rounds with the champ, now eleven vaults of gold.
    'brick': dict(wide=0.8,
        macro=dict(gender=1.0, age=0.645, muscle=1.0, weight=0.84, height=0.74, proportions=0.60),
        race={'caucasian': 1.0},
        details=[('neck/neck-scale-horiz-incr', 0.85), ('neck/neck-scale-depth-incr', 0.55), ('neck/neck-scale-vert-decr', 0.35)],
        sculpt=hands.shape('mitts'), props={'head': 1.19, 'hand_l': 1.24, 'hand_r': 1.24, 'lowerarm_l': 1.08, 'lowerarm_r': 1.08}, scale=1.07,
        form='brick', eyes=dict(iris='#1d5f92', inner='#8fd0ee'),
        lash=dict(line=0.0, flick=0.0, length=0.10, lower=0.0),
        skin=dict(skin='#e2a886', lips='#b0604e', blush=1.0, nose_red=1.0, freckles=0.42, beard='#9a4a22',
            lines=[([(0.500, 7.335), (0.565, 7.365), (0.615, 7.372)], 0.012, 0.007), ([(0.500, 7.290), (0.568, 7.290), (0.620, 7.272)], 0.012, 0.007)],
            lines1=[([(-0.34, 7.790), (-0.16, 7.822), (0.16, 7.822), (0.34, 7.790)], 0.018, 0.006)], scars=[([(-0.300, 7.640), (-0.345, 7.440)], 0.012)]),
        brow=dict(color='#8a3e18', width=0.050, path=[(0.105, 7.480), (0.27, 7.525), (0.43, 7.545), (0.610, 7.480)], profile=(0.80, 1.0, 1.0, 0.80, 0.10), long=2.1, wild=0.35)),
    # Dr. Vik Ohm, about 40: inventor. The hair is load-bearing.
    'vik': dict(wide=1.1,
        macro=dict(gender=1.0, age=0.60, muscle=0.38, weight=0.34, height=0.72, proportions=0.74),
        race={'caucasian': 0.60, 'african': 0.18, 'asian': 0.22},
        details=[('neck/neck-scale-vert-incr', 0.90), ('neck/neck-scale-horiz-decr', 0.38)],
        sculpt=hands.shape('long'), props={'head': 1.26, 'hand_l': 1.14, 'hand_r': 1.14}, scale=1.0,
        form='vik', eyes=dict(iris='#2c5a24', inner='#9ad060'),
        lash=dict(line=0.22, flick=0.0, length=0.12, lower=0.0),
        skin=dict(skin='#bd8a62', lips='#a5604f', blush=0.80, nose_red=0.7, stubble=0.34, stubble_color='#3a2e30', scalp='#1c1418'),
        brow=dict(color='#1d1518', width=0.043, path=[(0.120, 7.700), (0.27, 7.752), (0.43, 7.762), (0.600, 7.676)], profile=(0.50, 0.95, 1.0, 0.78, 0.10), long=1.8, wild=0.45)),
    # Odile Frost, about 45: countess of compound interest. She has never once raised her voice.
    'odile': dict(
        macro=dict(gender=0.0, age=0.62, muscle=0.50, weight=0.42, height=0.68, proportions=0.92, cupsize=0.24, firmness=0.7),
        race={'caucasian': 0.93, 'asian': 0.07},
        details=[('neck/neck-scale-vert-incr', 0.90), ('neck/neck-scale-horiz-decr', 0.55), *SOFT],
        sculpt=hands.shape('slender'), props={'head': 1.25, 'hand_l': 1.16, 'hand_r': 1.16}, scale=1.0,
        form='odile', eyes=dict(iris='#2f5f9a', inner='#a4d4ee'),
        lash=dict(line=0.9, flick=0.7, length=0.60, lower=0.25),
        skin=dict(skin='#eecfc2', lipstick=('#6a1640', 0.92), blush=0.36, shadow=('#5a6aa0', 0.50), liner=0.9, wing=0.7, nails='#9aa6bc', scalp='#a5a4ae', gloss=0.5,
            lines=[([(0.520, 7.350), (0.580, 7.375), (0.625, 7.382)], 0.010, 0.004)]),
        brow=dict(color='#5c5a66', width=0.020, path=[(0.120, 7.568), (0.27, 7.632), (0.43, 7.668), (0.620, 7.592)], profile=(0.55, 0.9, 1.0, 0.72, 0.03))),
    # Prince Lucien Vale, about 40: heir to a country that was repossessed.
    'lucien': dict(wide=0.9,
        macro=dict(gender=1.0, age=0.57, muscle=0.66, weight=0.43, height=0.78, proportions=0.90),
        race={'caucasian': 0.90, 'african': 0.10},
        details=[('neck/neck-scale-vert-incr', 0.55)],
        sculpt=hands.shape('fine'), props={'head': 1.24, 'hand_l': 1.12, 'hand_r': 1.12}, scale=1.03,
        form='lucien', eyes=dict(iris='#2c4a2c', inner='#94b060'),
        lash=dict(line=0.50, flick=0.0, length=0.12, lower=0.0),
        skin=dict(skin='#d9a982', lips='#a85f50', blush=0.45, nose_red=0.3, stubble=0.70, stubble_color='#2a2022', scalp='#161214', liner=0.30,
            lines=[([(0.132, 6.985), (0.205, 6.900), (0.268, 6.775)], 0.020, 0.006), ([(0.500, 7.345), (0.562, 7.368), (0.612, 7.378)], 0.009, 0.0035), ([(0.500, 7.312), (0.565, 7.314), (0.610, 7.308)], 0.008, 0.003)]),
        brow=dict(color='#1c1517', width=0.040, path=[(0.112, 7.478), (0.28, 7.532), (0.44, 7.556), (0.612, 7.480)], profile=(0.46, 0.92, 1.0, 0.72, 0.05), long=1.6, wild=0.10)),
}


# Colourways: main, second, lapel, accent, trim, trousers, glove. The first is the character's own.
WAYS = {
    'zara': [('#7c4120', '#1b5a68', '#e6d3ae', '#34323a', '#dca744', '#2a2830', '#33211a'), ('#2a4272', '#e8b42e', '#ead9b8', '#1c2338', '#dca744', '#2b2a30', '#202c48'), ('#8c2c28', '#f0e4ce', '#e4cfa8', '#3c1b18', '#dca744', '#282830', '#401d1b'), ('#406c4c', '#dc5480', '#ead9b8', '#273220', '#ced4dc', '#2b2e35', '#2d3b2b')],
    'ruby': [('#a80f2a', '#1d181c', '#17141a', '#dca744', '#e8b24a', '#1b181d', '#17141a'), ('#211c26', '#c21b2e', '#a5142a', '#c21b2e', '#e8b24a', '#1b181d', '#17141a'), ('#0f6a5c', '#1d181c', '#14181a', '#dca744', '#e8b24a', '#15191b', '#14181a'), ('#efe4d0', '#c21b2e', '#17141a', '#c21b2e', '#d8dbe2', '#1b181d', '#a5142a')],
    'brick': [('#d2962c', '#f4ecda', '#4c2d1d', '#b2501e', '#e8b24a', '#3b3138', '#4c2d1d'), ('#902c3a', '#f4ecda', '#2c1b20', '#b2501e', '#e8b24a', '#2c2630', '#2c1b20'), ('#306c54', '#f2e0c2', '#1d2c27', '#b2501e', '#e8b24a', '#282830', '#1d2c27'), ('#383c4a', '#88b6d6', '#181820', '#b2501e', '#ced4dc', '#1f1f27', '#181820')],
    'vik': [('#165f5c', '#f3e9d4', '#13524f', '#ce327a', '#e2ad47', '#36334c', '#6b3f22'), ('#ddd3bd', '#414852', '#cfc4ab', '#3068c6', '#e2ad47', '#3b3b4a', '#8a5a34'), ('#584290', '#f6eedc', '#4b377e', '#64c65c', '#ced4dc', '#2a263c', '#3a2620'), ('#b8562a', '#f2ebda', '#a04822', '#1e827b', '#e2ad47', '#2f2c33', '#4a2a1a')],
    'odile': [('#141c4a', '#cfdaee', '#a9c1e8', '#cfdaee', '#d4dcea', '#141c4a', '#b9c5dc'), ('#e1e5f0', '#243880', '#9ab6de', '#243880', '#9aa8c6', '#e1e5f0', '#243880'), ('#5c2662', '#eed4e2', '#d9b3d3', '#eed4e2', '#d4dcea', '#5c2662', '#d2b2c6'), ('#1b1c26', '#d1a44e', '#90263a', '#d1a44e', '#e2ad47', '#1b1c26', '#90263a')],
    'lucien': [('#43203f', '#f3ead8', '#2a1129', '#f1e5c8', '#e8b24a', '#282238', '#dcd4c0'), ('#a52638', '#f8f1e2', '#501222', '#f1e5c8', '#e8b24a', '#262028', '#dcd4c0'), ('#f1e8d4', '#f8f1e2', '#316a8c', '#316a8c', '#e8b24a', '#2e3646', '#dcd4c0'), ('#235248', '#f8f1e2', '#122621', '#c44a2e', '#d4dcea', '#1a1f22', '#dcd4c0')],
}
