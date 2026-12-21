"""The six high rollers as numbers: body shape, face, caricature. Our own designs, all adults."""

F = 'forehead/'
CAST = {
    'vivienne': dict(
        macro=dict(gender=0.0, age=0.60, muscle=0.55, weight=0.44, height=0.65, proportions=1.0, cupsize=0.72, firmness=0.8),
        race={'caucasian': 0.8, 'asian': 0.2},
        details=[('head/head-oval', 0.6), ('chin/chin-triangle', 0.5), ('chin/chin-width-decr', 0.5), ('cheek/l-cheek-bones-incr', 0.9), ('cheek/r-cheek-bones-incr', 0.9), ('cheek/l-cheek-volume-decr', 0.4), ('cheek/r-cheek-volume-decr', 0.4),
                 ('mouth/mouth-upperlip-volume-incr', 1.0), ('mouth/mouth-lowerlip-volume-incr', 1.1), ('mouth/mouth-cupidsbow-incr', 0.8), ('mouth/mouth-scale-horiz-incr', 0.25), ('mouth/mouth-angles-up', 0.4),
                 ('nose/nose-scale-horiz-decr', 0.7), ('nose/nose-point-width-decr', 0.6), ('nose/nose-curve-concave', 0.3), ('nose/nose-point-up', 0.4), ('nose/nose-scale-vert-decr', 0.3),
                 ('eyes/l-eye-scale-incr', 1.0), ('eyes/r-eye-scale-incr', 1.0), ('eyes/l-eye-corner2-up', 0.7), ('eyes/r-eye-corner2-up', 0.7), ('eyebrows/eyebrows-angle-up', 0.5), ('eyebrows/eyebrows-trans-up', 0.4),
                 ('neck/neck-scale-vert-incr', 0.8), ('neck/neck-scale-horiz-decr', 0.5), ('neck/neck-scale-depth-decr', 0.4),
                 ('torso/measure-waist-circ-decr', 0.6), ('torso/measure-hips-circ-incr', 0.35), ('torso/torso-scale-horiz-decr', 0.1)],
        props={'head': 1.22, 'hand_l': 0.98, 'hand_r': 0.98}, skin='#eab99c', eyes='#3f8f5e', scale=1.0),
    'lou': dict(
        macro=dict(gender=1.0, age=0.78, muscle=0.55, weight=1.0, height=0.55, proportions=0.3),
        race={'caucasian': 1.0},
        details=[('stomach/stomach-pregnant-incr', 0.8), ('neck/neck-double-incr', 1.4), ('neck/neck-scale-horiz-incr', 1.0), ('neck/neck-scale-depth-incr', 0.8), ('neck/neck-scale-vert-decr', 1.0),
                 ('head/head-fat-incr', 1.1), ('head/head-scale-horiz-incr', 0.3), ('head/head-square', 0.5), ('cheek/l-cheek-volume-incr', 1.4), ('cheek/r-cheek-volume-incr', 1.4), ('cheek/l-cheek-trans-down', 0.8), ('cheek/r-cheek-trans-down', 0.8),
                 ('nose/nose-volume-incr', 1.6), ('nose/nose-scale-horiz-incr', 1.3), ('nose/nose-point-width-incr', 1.4), ('nose/nose-flaring-incr', 0.8), ('nose/nose-width2-incr', 1.0), ('nose/nose-hump-incr', 0.5),
                 ('chin/chin-width-incr', 1.0), ('chin/chin-jaw-drop-incr', 0.8), ('chin/chin-prominent-incr', 0.3), ('mouth/mouth-scale-horiz-incr', 0.9), ('mouth/mouth-lowerlip-volume-incr', 0.6),
                 ('eyes/l-eye-bag-incr', 1.2), ('eyes/r-eye-bag-incr', 1.2), ('eyes/l-eye-scale-incr', 0.4), ('eyes/r-eye-scale-incr', 0.4), ('eyebrows/eyebrows-trans-forward', 1.0), ('eyebrows/eyebrows-angle-down', 0.4),
                 ('ears/l-ear-scale-incr', 0.8), ('ears/r-ear-scale-incr', 0.8), ('ears/l-ear-lobe-incr', 1.0), ('ears/r-ear-lobe-incr', 1.0)],
        props={'head': 1.12, 'hand_l': 1.18, 'hand_r': 1.18}, skin='#d99b78', eyes='#5a3a22', scale=1.06),
    'jet': dict(
        macro=dict(gender=1.0, age=0.52, muscle=0.35, weight=0.12, height=0.75, proportions=0.4),
        race={'african': 1.0},
        details=[('head/head-oval', 0.4), ('head/head-scale-vert-incr', 0.5), ('neck/neck-scale-vert-incr', 1.0), ('neck/neck-scale-horiz-decr', 0.8), ('chin/chin-prominent-incr', 0.5), ('chin/chin-triangle', 0.5), ('chin/chin-height-incr', 0.3),
                 ('mouth/mouth-scale-horiz-incr', 1.1), ('mouth/mouth-upperlip-volume-incr', 0.4), ('mouth/mouth-lowerlip-volume-incr', 0.4), ('mouth/mouth-angles-up', 0.7), ('cheek/l-cheek-bones-incr', 0.8), ('cheek/r-cheek-bones-incr', 0.8),
                 ('eyes/l-eye-scale-incr', 1.6), ('eyes/r-eye-scale-incr', 1.6), ('eyebrows/eyebrows-trans-up', 0.9), ('ears/l-ear-wing-incr', 1.6), ('ears/r-ear-wing-incr', 1.6), ('ears/l-ear-scale-incr', 0.8), ('ears/r-ear-scale-incr', 0.8),
                 ('nose/nose-scale-horiz-incr', 0.3), ('nose/nose-point-up', 0.3)],
        props={'head': 1.34, 'hand_l': 1.16, 'hand_r': 1.16}, skin='#8a5638', eyes='#4a2c16', scale=1.0),
    'ida': dict(
        macro=dict(gender=0.0, age=0.70, muscle=0.45, weight=0.42, height=0.5, proportions=0.6, cupsize=0.45, firmness=0.5),
        race={'caucasian': 1.0},
        details=[('head/head-round', 0.7), ('nose/nose-scale-depth-incr', 0.9), ('nose/nose-point-up', 1.0), ('nose/nose-scale-horiz-decr', 0.3), ('nose/nose-curve-concave', 0.8), ('mouth/mouth-scale-horiz-incr', 0.9), ('mouth/mouth-angles-up', 0.9), ('mouth/mouth-dimples-in', 0.8),
                 ('eyes/l-eye-scale-incr', 1.9), ('eyes/r-eye-scale-incr', 1.9), ('eyebrows/eyebrows-trans-up', 1.0), ('chin/chin-triangle', 0.6), ('chin/chin-height-decr', 0.4), ('cheek/l-cheek-volume-incr', 0.7), ('cheek/r-cheek-volume-incr', 0.7), ('ears/l-ear-wing-incr', 1.2), ('ears/r-ear-wing-incr', 1.2),
                 ('neck/neck-scale-vert-incr', 0.4)],
        props={'head': 1.32, 'hand_l': 1.08, 'hand_r': 1.08}, skin='#efc7ae', eyes='#3f78b8', scale=0.97),
    'agatha': dict(
        macro=dict(gender=0.0, age=1.0, muscle=0.25, weight=0.5, height=0.15, proportions=0.2, cupsize=0.6, firmness=0.0),
        race={'caucasian': 1.0},
        details=[('head/head-age-incr', 1.0), ('nose/nose-point-down', 1.2), ('nose/nose-hump-incr', 1.1), ('nose/nose-scale-depth-incr', 0.8), ('nose/nose-scale-vert-incr', 0.7), ('chin/chin-prognathism-incr', 0.9), ('chin/chin-prominent-incr', 1.4), ('chin/chin-triangle', 0.4),
                 ('mouth/mouth-scale-horiz-decr', 0.5), ('mouth/mouth-upperlip-volume-decr', 0.8), ('mouth/mouth-angles-down', 0.5), ('mouth/mouth-laugh-lines-in', 1.0), ('cheek/l-cheek-volume-decr', 0.4), ('cheek/r-cheek-volume-decr', 0.4), ('cheek/l-cheek-bones-incr', 1.0), ('cheek/r-cheek-bones-incr', 1.0), ('cheek/l-cheek-trans-down', 0.6), ('cheek/r-cheek-trans-down', 0.6),
                 ('eyes/l-eye-bag-incr', 1.4), ('eyes/r-eye-bag-incr', 1.4), ('eyes/l-eye-scale-incr', 1.0), ('eyes/r-eye-scale-incr', 1.0), ('eyebrows/eyebrows-trans-up', 0.8), ('eyebrows/eyebrows-angle-up', 0.8), ('neck/neck-double-incr', 0.5), ('ears/l-ear-lobe-incr', 1.5), ('ears/r-ear-lobe-incr', 1.5), ('ears/l-ear-scale-incr', 1.0), ('ears/r-ear-scale-incr', 1.0)],
        props={'head': 1.42, 'hand_l': 1.12, 'hand_r': 1.12, 'spine_01': 0.95}, skin='#ecc6b4', eyes='#6f86a8', scale=0.86),
    'percival': dict(
        macro=dict(gender=1.0, age=0.68, muscle=0.42, weight=0.28, height=0.85, proportions=0.7),
        race={'caucasian': 1.0},
        details=[('head/head-rectangular', 0.7), ('head/head-scale-vert-incr', 0.8), ('nose/nose-scale-vert-incr', 1.2), ('nose/nose-scale-depth-incr', 1.2), ('nose/nose-hump-incr', 0.9), ('nose/nose-scale-horiz-decr', 0.6), ('nose/nose-point-down', 0.4), ('nose/nose-greek-incr', 0.6),
                 ('chin/chin-prominent-incr', 1.2), ('chin/chin-height-incr', 0.7), ('chin/chin-cleft-incr', 1.0), ('chin/chin-width-decr', 0.3), ('mouth/mouth-scale-horiz-decr', 0.3), ('mouth/mouth-angles-down', 0.3), ('cheek/l-cheek-bones-incr', 1.3), ('cheek/r-cheek-bones-incr', 1.3), ('cheek/l-cheek-volume-decr', 1.0), ('cheek/r-cheek-volume-decr', 1.0),
                 ('eyebrows/eyebrows-trans-up', 1.0), ('eyebrows/eyebrows-angle-up', 1.0), ('eyes/l-eye-scale-incr', 0.5), ('eyes/r-eye-scale-incr', 0.5), ('eyes/l-eye-bag-incr', 0.6), ('eyes/r-eye-bag-incr', 0.6), ('forehead/forehead-scale-vert-incr', 0.6), ('neck/neck-scale-vert-incr', 1.2), ('neck/neck-scale-horiz-decr', 0.4)],
        props={'head': 1.26, 'hand_l': 1.12, 'hand_r': 1.12}, skin='#e9bfa6', eyes='#6c5a8a', scale=1.03),
}
