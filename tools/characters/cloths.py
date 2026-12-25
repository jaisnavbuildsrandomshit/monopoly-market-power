"""What the clothes are made of. PREVIEW: Blender's stand-ins for the game's cloth shaders (materials.ts), per person and dye region."""

SATIN = {'rough': 0.32, 'Anisotropic': 0.6, 'Sheen Weight': 0.15}
VELVET = {'rough': 0.9, 'Sheen Weight': 1.0, 'Sheen Roughness': 0.35}
LEATHER = {'rough': 0.42, 'Coat Weight': 0.25, 'Coat Roughness': 0.3}
LINEN = {'rough': 0.85, 'Sheen Weight': 0.2}
WOOL = {'rough': 0.9, 'Sheen Weight': 0.5, 'Sheen Roughness': 0.5}

PREVIEW = {
    'ruby': dict(main=SATIN, lapel=VELVET, glove=LEATHER, accent=SATIN),
    'brick': dict(main=WOOL, second=LINEN, lapel=LEATHER, accent=SATIN, trousers=WOOL),
}
