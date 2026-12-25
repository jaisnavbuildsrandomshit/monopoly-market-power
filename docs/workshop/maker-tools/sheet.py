"""sheet.py name old new k: one person, before and after: from in front, a little aside, and from the chair across the table → sheets/<name>.png"""
import sys
from PIL import Image, ImageDraw, ImageFont
M = '/tmp/claude-0/s/224672341339/scratchpad/maker/'
name, old, new, k = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4])
H = 540
o = Image.new('RGB', (1600, 2 * H + 8), '#0b0807')
d = ImageDraw.Draw(o)
for r, (p, t) in enumerate(((old, 'before'), (new, 'now'))):
    y = r * (H + 8)
    x = 0
    for q in ('front', 'q'):
        im = Image.open(f'{M}pics/{p}-{k}-{q}.png').convert('RGB')
        w = round(im.width * H / im.height)
        o.paste(im.resize((w, H), Image.LANCZOS), (x, y)); x += w + 4
    im = Image.open(f'{M}pics/{p}-seat.png').convert('RGB')
    w = 1600 - x
    cw = round(w * 560 / H)
    x0 = {1: 0, 2: 800 - cw // 2, 3: 1600 - cw}[k]
    o.paste(im.crop((x0, 0, x0 + cw, 560)).resize((w, H), Image.LANCZOS), (x, y))
    d.text((10, y + 8), f'{name}: {t}', fill='#efe2c2', stroke_width=2, stroke_fill='#000')
o.save(f'{M}sheets/{name}.png')
print(o.size)
