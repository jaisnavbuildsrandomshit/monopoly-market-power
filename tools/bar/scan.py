"""Packs scanned materials for the game (all CC0, Poly Haven).
<name>.n.webp  normal x, y and roughness in one picture; <name>.d.webp  its colour, or for dyeable cloth a grey that only holds the light and dark of the weave."""
import os, sys
import numpy as np
from PIL import Image
from scipy.ndimage import uniform_filter
HERE = os.path.dirname(os.path.abspath(__file__)); TEX = os.path.join(HERE, '.cache', 'tex'); OUT = os.path.join(HERE, '../../game/src/assets/scan')
os.makedirs(OUT, exist_ok=True)
#        name        source                    size  dyeable
LIST = [('wool', 'caban', 768, 1), ('satin', 'crepe_satin', 768, 1), ('shearling', 'curly_teddy_natural', 768, 1), ('herringbone', 'poly_wool_herringbone', 768, 1), ('linen', 'rough_linen', 768, 1), ('velvet', 'velour_velvet', 768, 1), ('cotton', 'terlenka', 768, 1), ('leather', 'brown_leather', 1024, 1), ('corduroy', 'ribbed_corduroy', 512, 1), ('damask', 'floral_jacquard', 768, 1),
        ('walnut', 'black_walnut_veneer_01', 1024, 0), ('cherry', 'lacquered_cherry_wood', 1024, 0), ('ebony', 'flamed_black_veneer', 1024, 0)]
for name, src, n, dye in LIST:
    if len(sys.argv) > 1 and name not in sys.argv[1:]:
        continue
    g = lambda k, m: np.asarray(Image.open(f'{TEX}/{src}/{k}.jpg').convert(m).resize((n, n), Image.LANCZOS), np.float32) / 255
    nm, ro = g('normal', 'RGB'), g('rough', 'L')
    out = np.stack([nm[..., 0], nm[..., 1], ro], -1)
    Image.fromarray((out * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/{name}.n.webp', quality=84, method=6)
    if dye:
        c = np.asarray(Image.open(f'{TEX}/{src}/color.jpg').convert('RGB').resize((n, n), Image.LANCZOS), np.float32) / 255
        lin = (c ** 2.2) @ np.array([0.3, 0.55, 0.15], np.float32)
        a = lin / uniform_filter(lin, n // 3, mode='wrap')
        a = np.clip(a / a.mean() * 0.5, 0, 1)
        Image.fromarray((a ** (1 / 2.2) * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/{name}.d.webp', quality=78, method=6)
    else:
        Image.open(f'{TEX}/{src}/color.jpg').convert('RGB').resize((n, n), Image.LANCZOS).save(f'{OUT}/{name}.d.webp', quality=82, method=6)
print({f: os.path.getsize(os.path.join(OUT, f)) // 1024 for f in sorted(os.listdir(OUT))}, 'KB')
