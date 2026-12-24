"""Pictures that light up or hang in the bar: slot screens, the market on television, bottle labels, posters. Drawn in code."""
import math, os, random, sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '.cache', 'prints'); F = os.path.join(HERE, '.cache', 'fonts')
os.makedirs(OUT, exist_ok=True)
font = lambda n, s: ImageFont.truetype(os.path.join(F, n + '.ttf'), s)
def centre(d, xy, t, f, fill, **k): d.text(xy, t, font=f, fill=fill, anchor='mm', **k)

def slot(k):
    a, b = (('#ffcf5a', '#7a1020'), ('#5ff0e0', '#0b2a4a'), ('#ff6fb0', '#2a0b46'))[k]
    im = Image.new('RGB', (512, 768), b); d = ImageDraw.Draw(im); r = random.Random(k)
    for y in range(768):
        t = abs(y - 384) / 384; c = Image.new('RGB', (1, 1), b).getpixel((0, 0)); d.line((0, y, 512, y), fill=tuple(int(v * (1.25 - 0.75 * t)) for v in c))
    centre(d, (256, 70), ('BULL RUN', 'HIGH TIDE', 'LUCKY TAX')[k], font('oswald-700', 74), a)
    d.rounded_rectangle((26, 130, 486, 560), 18, fill='#b9a988')
    for y in range(130, 560):
        t = abs(((y - 130) % 143) / 143 - 0.5) * 2; d.line((30, y, 482, y), fill=tuple(int(v * (1.12 - 0.5 * t ** 3)) for v in (190, 174, 142)))
    for i in range(3):
        x = 26 + 153 * i
        if i: d.line((x, 130, x, 560), fill='#2a1a10', width=6)
        for j in range(3):
            cx, cy = x + 77, 205 + 140 * j; s = r.choice('7B$OX'); col = {'7': '#d0142a', 'B': '#1a1410', '$': '#0f7a3c', 'O': '#e08a12', 'X': '#6a2bd0'}[s]
            if s == 'B': d.rounded_rectangle((cx - 62, cy - 26, cx + 62, cy + 26), 8, fill=col); centre(d, (cx, cy), 'BAR', font('oswald-700', 40), '#ffd68a')
            elif s == 'O': d.ellipse((cx - 44, cy - 44, cx + 44, cy + 44), fill=col, outline='#7a4a08', width=5)
            elif s == 'X': d.polygon([(cx, cy - 52), (cx + 48, cy - 8), (cx, cy + 52), (cx - 48, cy - 8)], fill=col, outline='#2a0b60')
            else: centre(d, (cx, cy), s, font('oswald-700', 118), col, stroke_width=3, stroke_fill='#3a1408')
    d.line((26, 345, 486, 345), fill='#ff3040', width=4)
    d.rounded_rectangle((26, 590, 486, 740), 14, fill='#120a0a', outline=a, width=4)
    for i, (t, v) in enumerate((('CREDIT', '1,250'), ('BET', '5'), ('WIN', '0'))): centre(d, (105 + 151 * i, 630), t, font('oswald-400', 26), '#c9b9a5'); centre(d, (105 + 151 * i, 688), v, font('oswald-700', 50), '#ff5140')
    im.save(f'{OUT}/slot{k}.png')

def tv():
    im = Image.new('RGB', (640, 480), '#04110d'); d = ImageDraw.Draw(im); r = random.Random(5); p = 240
    for y in range(60, 460, 50): d.line((0, y, 640, y), fill='#0d3027')
    for x in range(0, 640, 22):
        q = max(110, min(420, p + r.gauss(1.5, 26))); up = q < p; c = '#28e08a' if up else '#ff4a3a'
        d.line((x + 10, min(p, q) - r.uniform(4, 26), x + 10, max(p, q) + r.uniform(4, 26)), fill=c, width=3); d.rectangle((x + 3, min(p, q), x + 17, max(p, q) + 2), fill=c); p = q
    d.rectangle((0, 0, 640, 52), fill='#9a1420'); d.text((16, 6), 'LATE MARKETS', font=font('oswald-700', 32), fill='#fff'); d.text((500, 10), '02:47', font=font('oswald-400', 28), fill='#ffd9d0')
    im.save(f'{OUT}/tv.png')

def label(k):
    r = random.Random(k); w, ink = r.choice((('#efe3c6', '#2a1710'), ('#1a1512', '#d8b46a'), ('#7a1a1f', '#f2dfb8'), ('#20382c', '#e7d9ae'), ('#d9c08a', '#3a1c10'), ('#26324a', '#e9e2cf')))
    im = Image.new('RGB', (512, 256), w); d = ImageDraw.Draw(im)
    n = ('OLD LIABILITY', 'SUNK COST', 'DEAD WEIGHT', 'LOSS LEADER', 'HARD CASH', 'BLACK SWAN', 'LAST RESORT', 'FREE RIDER')[k % 8]
    d.rectangle((10, 10, 501, 245), outline=ink, width=4); centre(d, (256, 100), n, font('oswald-700', 62), ink); centre(d, (256, 170), r.choice(('Straight Rye', 'Dark Rum', 'Dry Gin', 'Blended Malt', 'Bitter')), font('yellowtail-400', 48), ink); centre(d, (256, 218), 'BOTTLED AT A LOSS', font('oswald-400', 20), ink)
    im.save(f'{OUT}/label{k}.png')

def poster(k):
    im = Image.new('RGB', (600, 850), ('#1b120d', '#c8a86a', '#101a1e', '#5a1218')[k]); d = ImageDraw.Draw(im); ink = ('#e2b45c', '#20140c', '#d9e6e2', '#f0d9b0')[k]
    if k == 0: centre(d, (300, 150), 'TONIGHT', font('oswald-700', 120), ink); centre(d, (300, 420), 'The Invisible Hands', font('yellowtail-400', 78), '#f3e7cf'); centre(d, (300, 700), 'LIVE UNTIL THE MONEY RUNS OUT', font('oswald-400', 34), ink)
    if k == 1: centre(d, (300, 200), 'NO CREDIT', font('oswald-700', 130), ink); centre(d, (300, 380), 'NO REFUNDS', font('oswald-700', 118), ink); centre(d, (300, 620), 'ask about our interest rates', font('yellowtail-400', 52), ink)
    if k == 2:
        for i in range(14): h = 60 + 420 * (0.5 + 0.5 * math.sin(i * 0.9)) ** 1.5; d.rectangle((60 + i * 35, 700 - h, 60 + i * 35 + 22, 700), fill='#c8452e' if i % 3 else ink)
        centre(d, (300, 90), 'BUY LOW', font('oswald-700', 100), ink); centre(d, (300, 780), 'drink slowly', font('yellowtail-400', 60), ink)
    if k == 3: d.ellipse((130, 170, 470, 510), outline=ink, width=14); centre(d, (300, 340), '88', font('oswald-700', 210), ink); centre(d, (300, 660), 'HIGH DEMAND', font('oswald-700', 84), ink); centre(d, (300, 745), 'open late since last crash', font('yellowtail-400', 44), ink)
    im.filter(ImageFilter.GaussianBlur(0.6)).save(f'{OUT}/poster{k}.png')
for k in range(3): slot(k)
for k in range(8): label(k)
for k in range(4): poster(k)
tv()
