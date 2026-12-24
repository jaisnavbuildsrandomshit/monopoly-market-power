"""Pictures that light up, lie on tables or hang in the casino. Drawn in code; the names on the machines are ours."""
import math, os, random
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
OUT, F = os.path.join(HERE, '.cache', 'prints'), os.path.join(HERE, '.cache', 'fonts')
os.makedirs(OUT, exist_ok=True)
font = lambda n, s: ImageFont.truetype(os.path.join(F, n + '.ttf'), int(s))
hexa = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
mix = lambda a, b, t: tuple(int(x + (y - x) * t) for x, y in zip(hexa(a), hexa(b)))


def centre(d, xy, t, f, fill, **k):
    d.text(xy, t, font=f, fill=fill, anchor='mm', **k)


def fit(d, xy, t, name, size, width, fill, **k):
    f = font(name, size)
    while d.textlength(t, font=f) > width and size > 8:
        size -= 2
        f = font(name, size)
    centre(d, xy, t, f, fill, **k)


def glow(im, r=14, k=0.8):
    """Lit things bleed a little."""
    from PIL import ImageChops
    return ImageChops.add(im, im.filter(ImageFilter.GaussianBlur(r)).point(lambda v: int(v * k)))


# ---------------------------------------------------------------------------
# Machines.
# ---------------------------------------------------------------------------

THEMES = [  # name, light colour, deep colour, second colour
    ('BULL RUN', '#ffc93a', '#7a0c18', '#ff5a2a'),
    ('HIGH TIDE', '#4df0ff', '#06264e', '#2a7bff'),
    ('LUCKY TAX', '#ff66c4', '#3a0850', '#b05cff'),
    ('FREE LUNCH', '#8dff5a', '#063d22', '#ffd23a'),
    ('GOLDEN GOOSE', '#ffe08a', '#5a2a04', '#ff9a1a'),
    ('SUPPLY SHOCK', '#ff7a4a', '#2a0a4a', '#ffd84a'),
]


def symbol(d, s, cx, cy, u):
    if s == '7':
        centre(d, (cx, cy), '7', font('limelight-400', u * 1.9), '#e0142c', stroke_width=max(2, int(u * 0.06)), stroke_fill='#ffd36a')
    elif s == 'bar':
        for k in (-1, 0, 1):
            d.rounded_rectangle((cx - u * 0.9, cy + k * u * 0.46 - u * 0.2, cx + u * 0.9, cy + k * u * 0.46 + u * 0.2), u * 0.1, fill='#15101a', outline='#e8b04a', width=2)
            centre(d, (cx, cy + k * u * 0.46), 'BAR', font('oswald-700', u * 0.32), '#ffd98a')
    elif s == 'gem':
        p = [(cx, cy - u * 0.75), (cx + u * 0.8, cy - u * 0.2), (cx, cy + u * 0.85), (cx - u * 0.8, cy - u * 0.2)]
        d.polygon(p, fill='#2a7bff', outline='#dff2ff')
        d.polygon([p[0], (cx + u * 0.3, cy - u * 0.2), p[2], (cx - u * 0.3, cy - u * 0.2)], fill='#7fc0ff')
    elif s == 'cherry':
        d.line((cx - u * 0.3, cy + u * 0.2, cx + u * 0.15, cy - u * 0.75), fill='#2f7a2a', width=max(2, int(u * 0.1)))
        d.line((cx + u * 0.45, cy + u * 0.1, cx + u * 0.15, cy - u * 0.75), fill='#2f7a2a', width=max(2, int(u * 0.1)))
        for x, y in ((-0.35, 0.4), (0.45, 0.25)):
            d.ellipse((cx + (x - 0.4) * u, cy + (y - 0.4) * u, cx + (x + 0.4) * u, cy + (y + 0.4) * u), fill='#d0122a', outline='#6a0410')
            d.ellipse((cx + (x - 0.22) * u, cy + (y - 0.25) * u, cx + (x - 0.05) * u, cy + (y - 0.08) * u), fill='#ffb0b0')
    elif s == 'bell':
        d.pieslice((cx - u * 0.6, cy - u * 0.75, cx + u * 0.6, cy + u * 0.75), 180, 360, fill='#ffc02a')
        d.polygon([(cx - u * 0.6, cy), (cx + u * 0.6, cy), (cx + u * 0.85, cy + u * 0.45), (cx - u * 0.85, cy + u * 0.45)], fill='#ffc02a')
        d.ellipse((cx - u * 0.18, cy + u * 0.4, cx + u * 0.18, cy + u * 0.75), fill='#a86a08')
    else:
        d.ellipse((cx - u * 0.7, cy - u * 0.7, cx + u * 0.7, cy + u * 0.7), fill='#ffb01a', outline='#8a5206', width=max(2, int(u * 0.1)))
        centre(d, (cx, cy), '$', font('playfair-display-sc-900', u * 1.0), '#7a4404')


def slot(k):
    """The main screen: name, reels, meters."""
    name, light, deep, second = THEMES[k]
    w, h = 640, 900
    im = Image.new('RGB', (w, h), deep)
    d, r = ImageDraw.Draw(im), random.Random(k + 3)
    for a in range(0, 360, 10):  # rays behind everything
        d.pieslice((-500, -300, w + 500, 1300), a, a + 5, fill=mix(deep, second, 0.34))
    fit(d, (w / 2, 92), name, 'limelight-400', 104, 590, light, stroke_width=4, stroke_fill='#1a0408')
    d.rounded_rectangle((28, 176, w - 28, 676), 26, fill=light)
    d.rounded_rectangle((38, 186, w - 38, 666), 20, fill='#1a0c08')
    for i in range(3):
        x0 = 46 + i * 184
        for y in range(194, 658):
            t = abs((y - 426) / 232)
            c = int(250 * (1 - 0.62 * t ** 2.4))
            d.line((x0, y, x0 + 176, y), fill=(c, int(c * 0.96), int(c * 0.86)))
        for j in range(3):
            symbol(d, r.choice(('7', 'bar', 'gem', 'cherry', 'bell', 'coin')) if j != 1 else ('7', '7', r.choice(('7', 'bell')))[i], x0 + 88, 270 + j * 156, 60)
    d.line((40, 426, w - 40, 426), fill='#ff2a3a', width=5)
    d.rounded_rectangle((28, 700, w - 28, 874), 20, fill='#0c0608', outline=light, width=5)
    for i, (t, v) in enumerate((('CREDIT', f'{r.randrange(8, 99) * 25:,}'), ('BET', '25'), ('WIN', f'{r.randrange(2, 40) * 50:,}'))):
        x = 130 + i * 190
        centre(d, (x, 740), t, font('oswald-500', 32), light)
        centre(d, (x, 816), v, font('oswald-700', 64), '#ffffff')
    glow(im, 16, 0.4).save(f'{OUT}/slot{k}.png')


def topper(k):
    """The box on top of the machine."""
    name, light, deep, second = THEMES[k]
    w, h = 640, 420
    im = Image.new('RGB', (w, h), deep)
    d, r = ImageDraw.Draw(im), random.Random(k + 40)
    for a in range(0, 360, 12):
        d.pieslice((-300, -300, w + 300, h + 300), a, a + 6, fill=mix(deep, second, 0.55))
    for _ in range(14):
        symbol(d, r.choice(('coin', 'gem', 'coin')), r.randrange(20, w - 20), r.randrange(210, h), r.randrange(24, 46))
    fit(d, (w / 2, 110), name, 'limelight-400', 120, 600, '#ffffff', stroke_width=7, stroke_fill=mix(deep, '#000000', 0.5))
    fit(d, (w / 2, 250), f'${r.randrange(11, 98)},{r.randrange(100, 999)}', 'oswald-700', 130, 560, light, stroke_width=6, stroke_fill='#120408')
    glow(im, 18, 0.5).save(f'{OUT}/topper{k}.png')


def jackpot():
    im = Image.new('RGB', (2048, 420), '#160206')
    d = ImageDraw.Draw(im)
    for x in range(0, 2048, 16):
        for y in range(0, 420, 16):
            d.ellipse((x + 5, y + 5, x + 10, y + 10), fill='#3a060c')
    centre(d, (1024, 110), 'MARKET CRASH JACKPOT', font('limelight-400', 128), '#ffc24a')
    centre(d, (1024, 290), '$1,284,550', font('oswald-700', 220), '#ff3a2a')
    d.rectangle((6, 6, 2041, 413), outline='#ffb03a', width=12)
    glow(im, 20, 0.6).save(f'{OUT}/jackpot.png')


# ---------------------------------------------------------------------------
# Tables.
# ---------------------------------------------------------------------------

RED = {1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36}
WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26]


def felt(w, h, color, seed=1):
    r = random.Random(seed)
    im = Image.new('RGB', (w, h), color)
    p = im.load()
    c = hexa(color)
    for y in range(h):
        for x in range(w):
            n = r.uniform(0.92, 1.06)
            p[x, y] = tuple(min(255, int(v * n)) for v in c)
    return im


def roulette():
    w, h = 1536, 768
    im = felt(w, h, '#0b4a2e')
    d, ink = ImageDraw.Draw(im), '#e9dfc4'
    x0, y0, cw, ch = 330, 110, 88, 128
    d.rounded_rectangle((x0 - 100, y0, x0, y0 + ch * 3), 40, outline=ink, width=5, fill='#0e6a3c')
    centre(d, (x0 - 50, y0 + ch * 1.5), '0', font('playfair-display-sc-900', 70), ink)
    for n in range(1, 37):
        x, y = x0 + (n - 1) // 3 * cw, y0 + (2 - (n - 1) % 3) * ch
        d.rectangle((x, y, x + cw, y + ch), outline=ink, width=4)
        d.ellipse((x + 10, y + 18, x + cw - 10, y + ch - 18), fill='#b0141f' if n in RED else '#14100e')
        centre(d, (x + cw / 2, y + ch / 2), str(n), font('playfair-display-sc-900', 46), ink)
    for k in range(3):
        d.rectangle((x0 + 12 * cw, y0 + k * ch, x0 + 13 * cw, y0 + (k + 1) * ch), outline=ink, width=4)
        centre(d, (x0 + 12.5 * cw, y0 + (k + 0.5) * ch), '2:1', font('playfair-display-sc-700', 34), ink)
        d.rectangle((x0 + k * 4 * cw, y0 + 3 * ch, x0 + (k + 1) * 4 * cw, y0 + 3 * ch + 80), outline=ink, width=4)
        centre(d, (x0 + (k * 4 + 2) * cw, y0 + 3 * ch + 40), ('1st 12', '2nd 12', '3rd 12')[k], font('playfair-display-sc-700', 48), ink)
    for k, t in enumerate(('1-18', 'EVEN', None, None, 'ODD', '19-36')):
        x = x0 + k * 2 * cw
        d.rectangle((x, y0 + 3 * ch + 80, x + 2 * cw, y0 + 3 * ch + 160), outline=ink, width=4)
        if t:
            centre(d, (x + cw, y0 + 3 * ch + 120), t, font('playfair-display-sc-700', 46), ink)
        else:
            d.polygon([(x + cw, y0 + 3 * ch + 88), (x + 2 * cw - 18, y0 + 3 * ch + 120), (x + cw, y0 + 3 * ch + 152), (x + 18, y0 + 3 * ch + 120)], fill=('#b0141f', '#14100e')[k - 2], outline=ink)
    im.save(f'{OUT}/roulette.png')
    # The wheel from above: pockets, numbers, cone.
    s = 1024
    im = Image.new('RGB', (s, s), '#2a120a')
    d = ImageDraw.Draw(im)
    step = 360 / 37
    d.ellipse((60, 60, s - 60, s - 60), fill='#c79a4a')
    for i, n in enumerate(WHEEL):
        a = i * step - 90 - step / 2
        d.pieslice((72, 72, s - 72, s - 72), a, a + step, fill='#0c6a3a' if n == 0 else '#a8121c' if n in RED else '#120e0c', outline='#d8b060', width=2)
    for i, n in enumerate(WHEEL):
        a = math.radians(i * step - 90)
        t = Image.new('L', (90, 60), 0)
        centre(ImageDraw.Draw(t), (45, 30), str(n), font('oswald-700', 40), 255)
        t = t.rotate(-i * step, expand=True, resample=Image.BICUBIC)
        im.paste('#f4ead2', (int(s / 2 + 400 * math.cos(a) - t.width / 2), int(s / 2 + 400 * math.sin(a) - t.height / 2)), t)
    d.ellipse((s / 2 - 250, s / 2 - 250, s / 2 + 250, s / 2 + 250), fill='#5a2a14', outline='#d8b060', width=10)
    for k in range(16):
        a = k * math.pi / 8
        d.line((s / 2, s / 2, s / 2 + 240 * math.cos(a), s / 2 + 240 * math.sin(a)), fill='#7a4020', width=6)
    im.save(f'{OUT}/wheel.png')


def arc_text(im, t, cx, cy, r, mid, name, size, fill):
    """Text along a circle, readable from outside its lower half."""
    f = font(name, size)
    d0 = ImageDraw.Draw(im)
    total = sum(d0.textlength(c, font=f) for c in t) / r
    a = mid + total / 2
    for c in t:
        w = d0.textlength(c, font=f) / r
        a -= w / 2
        g = Image.new('L', (size * 2, size * 2), 0)
        centre(ImageDraw.Draw(g), (size, size), c, f, 255)
        g = g.rotate(90 - math.degrees(a), resample=Image.BICUBIC)
        im.paste(fill, (int(cx + r * math.cos(a) - size), int(cy + r * math.sin(a) - size)), g)
        a -= w / 2


def blackjack(name, color):
    """A half round: the dealer stands along the top edge."""
    w, h = 1536, 900
    im = felt(w, h, color, 5)
    d, ink = ImageDraw.Draw(im), '#ead9a8'
    cx, cy = w / 2, 40
    for rr, t in ((400, 4), (500, 4)):
        d.arc((cx - rr, cy - rr, cx + rr, cy + rr), 12, 168, fill=ink, width=t)
    arc_text(im, 'BLACKJACK PAYS 3 TO 2', cx, cy, 450, math.pi / 2, 'playfair-display-sc-900', 64, ink)
    arc_text(im, 'the house regrets nothing', cx, cy, 330, math.pi / 2, 'playfair-display-sc-700', 40, '#c9a04a')
    for k in range(6):
        a = math.radians(24 + k * 26.4)
        x, y = cx + 640 * math.cos(a), cy + 640 * math.sin(a)
        d.ellipse((x - 62, y - 62, x + 62, y + 62), outline=ink, width=5)
        d.ellipse((x - 52, y - 52, x + 52, y + 52), outline='#c9a04a', width=3)
    im.save(f'{OUT}/{name}.png')


def craps():
    w, h = 1536, 640
    im = felt(w, h, '#101c4a', 8)
    d, ink = ImageDraw.Draw(im), '#f0e4c4'
    d.rounded_rectangle((60, 60, w - 60, h - 60), 60, outline=ink, width=6)
    for k, t in enumerate(('4', '5', 'SIX', '8', 'NINE', '10')):
        x = 260 + k * 170
        d.rectangle((x, 90, x + 170, 250), outline=ink, width=5)
        centre(d, (x + 85, 170), t, font('playfair-display-sc-900', 76), '#ffcf4a')
    for y, t, c in ((250, 'COME', '#ff5a4a'), (380, 'FIELD', '#ffcf4a'), (470, 'PASS LINE', ink)):
        d.rectangle((260, y, 1280, y + (130 if y == 250 else 90)), outline=ink, width=5)
        centre(d, (770, y + (65 if y == 250 else 45)), t, font('playfair-display-sc-900', 84 if y == 250 else 62), c)
    im.save(f'{OUT}/craps.png')


def chips():
    """The side of a stack, eight chips high, once round; one picture per colour."""
    for k, (a, b) in enumerate((('#a81420', '#f0e6d8'), ('#16181c', '#e8c25a'), ('#1a4a9a', '#f0e6d8'), ('#12663a', '#f0e6d8'), ('#6a2a8a', '#f0d070'), ('#d8d0c4', '#a81420'))):
        im = Image.new('RGB', (512, 256), a)
        d, r = ImageDraw.Draw(im), random.Random(k)
        for j in range(8):
            y, s = j * 32, r.randrange(64)
            for i in range(8):
                d.rectangle((s + i * 64 - 10, y, s + i * 64 + 10, y + 31), fill=b)
            d.line((0, y, 512, y), fill=mix(a, '#000000', 0.7), width=4)
        im.save(f'{OUT}/chip{k}.png')
        im = Image.new('RGB', (256, 256), a)
        d = ImageDraw.Draw(im)
        for i in range(8):
            d.pieslice((0, 0, 256, 256), i * 45, i * 45 + 16, fill=b)
        d.ellipse((34, 34, 222, 222), fill=a, outline=b, width=5)
        centre(d, (128, 128), ('5', '100', '10', '25', '500', '1')[k], font('playfair-display-sc-900', 84), b)
        im.save(f'{OUT}/chiptop{k}.png')


def cards():
    for k, (t, s, c) in enumerate((('A', 'spade', '#17120f'), ('K', 'heart', '#c01424'), ('10', 'club', '#17120f'), ('Q', 'diamond', '#c01424'))):
        im = Image.new('RGB', (250, 350), '#f6f1e6')
        d = ImageDraw.Draw(im)

        def suit(cx, cy, u):
            if s == 'diamond':
                d.polygon([(cx, cy - u), (cx + u * 0.75, cy), (cx, cy + u), (cx - u * 0.75, cy)], fill=c)
            elif s == 'club':
                for x, y in ((0, -0.45), (-0.45, 0.2), (0.45, 0.2)):
                    d.ellipse((cx + (x - 0.42) * u, cy + (y - 0.42) * u, cx + (x + 0.42) * u, cy + (y + 0.42) * u), fill=c)
                d.polygon([(cx, cy), (cx + u * 0.3, cy + u), (cx - u * 0.3, cy + u)], fill=c)
            else:
                e = 1 if s == 'heart' else -1
                for x in (-0.4, 0.4):
                    d.ellipse((cx + (x - 0.42) * u, cy + (-0.3 * e - 0.42) * u, cx + (x + 0.42) * u, cy + (-0.3 * e + 0.42) * u), fill=c)
                d.polygon([(cx - u * 0.8, cy - 0.12 * e * u), (cx + u * 0.8, cy - 0.12 * e * u), (cx, cy + u * e)], fill=c)
                if e < 0:
                    d.polygon([(cx, cy), (cx + u * 0.3, cy + u), (cx - u * 0.3, cy + u)], fill=c)
        suit(125, 190, 72)
        d.text((16, 8), t, font=font('playfair-display-sc-900', 70), fill=c)
        im.save(f'{OUT}/card{k}.png')
    im = Image.new('RGB', (250, 350), '#f6f1e6')
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((14, 14, 236, 336), 10, fill='#8e1420')
    for i in range(-20, 40):
        d.line((14, i * 22, 236, i * 22 + 222), fill='#c9a04a', width=2)
        d.line((14, i * 22 + 222, 236, i * 22), fill='#c9a04a', width=2)
    d.rectangle((0, 0, 13, 350), fill='#f6f1e6'); d.rectangle((237, 0, 250, 350), fill='#f6f1e6'); d.rectangle((0, 0, 250, 13), fill='#f6f1e6'); d.rectangle((0, 337, 250, 350), fill='#f6f1e6')
    im.save(f'{OUT}/card4.png')


def money_wheel():
    s, n = 1536, 54
    im = Image.new('RGB', (s, s), '#1a0a08')
    d, r = ImageDraw.Draw(im), random.Random(2)
    pays = (['1'] * 24 + ['2'] * 15 + ['5'] * 7 + ['10'] * 4 + ['20'] * 2 + ['40'] * 2)
    r.shuffle(pays)
    col = {'1': '#c99a3a', '2': '#a8121c', '5': '#12663a', '10': '#1a3a9a', '20': '#6a1a8a', '40': '#17120f'}
    for i, p in enumerate(pays):
        a = i * 360 / n
        d.pieslice((30, 30, s - 30, s - 30), a - 90, a - 90 + 360 / n, fill=col[p], outline='#f0d08a', width=4)
        t = Image.new('L', (150, 90), 0)
        centre(ImageDraw.Draw(t), (75, 45), '$' + p, font('playfair-display-sc-900', 62), 255)
        b = a + 180 / n
        t = t.rotate(-b + 90, expand=True, resample=Image.BICUBIC)
        q = math.radians(b - 90)
        im.paste('#fff4d8', (int(s / 2 + 610 * math.cos(q) - t.width / 2), int(s / 2 + 610 * math.sin(q) - t.height / 2)), t)
    d.ellipse((s / 2 - 470, s / 2 - 470, s / 2 + 470, s / 2 + 470), fill='#6a0c18', outline='#e8b85a', width=16)
    for k in range(24):
        a = k * math.pi / 12
        d.polygon([(s / 2 + 90 * math.cos(a - 0.4), s / 2 + 90 * math.sin(a - 0.4)), (s / 2 + (440 if k % 2 else 340) * math.cos(a), s / 2 + (440 if k % 2 else 340) * math.sin(a)), (s / 2 + 90 * math.cos(a + 0.4), s / 2 + 90 * math.sin(a + 0.4))], fill='#d8a040' if k % 2 else '#a87420')
    d.ellipse((s / 2 - 130, s / 2 - 130, s / 2 + 130, s / 2 + 130), fill='#e8b85a', outline='#7a4a10', width=8)
    im.save(f'{OUT}/moneywheel.png')


# ---------------------------------------------------------------------------
# The room.
# ---------------------------------------------------------------------------

def carpet():
    """Casino carpet: gold fans over burgundy and night blue. Repeats every way."""
    s, u = 1536, 256
    im = Image.new('RGB', (s, s), '#4a0a16')
    d = ImageDraw.Draw(im)
    for row in range(-1, s // (u // 2) + 2):
        for i in range(-1, s // u + 2):
            x, y = i * u + (u / 2 if row % 2 else 0), row * u / 2
            base = ('#5c0d1c', '#12163c', '#6a1020', '#0f2a34')[(row % 4)]
            d.pieslice((x - u / 2, y, x + u / 2, y + u), 180, 360, fill=base)
            for q, c in ((0.98, '#c8963a'), (0.80, '#7a1a26'), (0.62, '#c8963a'), (0.42, '#a87428'), (0.2, '#e0b45a')):
                d.arc((x - u / 2 * q, y + u / 2 - u / 2 * q, x + u / 2 * q, y + u / 2 + u / 2 * q), 180, 360, fill=c, width=7 if q > 0.5 else 5)
            for k in range(1, 8):
                a = math.pi + k * math.pi / 8
                d.line((x + u * 0.12 * math.cos(a), y + u / 2 + u * 0.12 * math.sin(a), x + u * 0.29 * math.cos(a), y + u / 2 + u * 0.29 * math.sin(a)), fill='#d8a848', width=4)
                d.ellipse((x + u * 0.36 * math.cos(a) - 7, y + u / 2 + u * 0.36 * math.sin(a) - 7, x + u * 0.36 * math.cos(a) + 7, y + u / 2 + u * 0.36 * math.sin(a) + 7), fill='#e8c878' if k % 2 else '#b02a34')
    r = random.Random(3)
    p = im.load()
    for y in range(s):  # tufts
        for x in range(s):
            n = r.uniform(0.80, 1.12) * (0.92 + 0.08 * ((x + y) % 4 < 2))
            p[x, y] = tuple(min(255, int(v * n)) for v in p[x, y])
    im.save(f'{OUT}/carpet.png')


def label(k):
    r = random.Random(k)
    w, ink = r.choice((('#efe3c6', '#2a1710'), ('#1a1512', '#d8b46a'), ('#7a1a1f', '#f2dfb8'), ('#20382c', '#e7d9ae'), ('#d9c08a', '#3a1c10'), ('#26324a', '#e9e2cf')))
    im = Image.new('RGB', (512, 256), w)
    d = ImageDraw.Draw(im)
    n = ('OLD LIABILITY', 'SUNK COST', 'DEAD WEIGHT', 'LOSS LEADER', 'HARD CASH', 'BLACK SWAN', 'LAST RESORT', 'FREE RIDER')[k % 8]
    d.rectangle((10, 10, 501, 245), outline=ink, width=4)
    centre(d, (256, 100), n, font('oswald-700', 62), ink)
    centre(d, (256, 170), r.choice(('Straight Rye', 'Dark Rum', 'Dry Gin', 'Blended Malt', 'Brut')), font('yellowtail-400', 48), ink)
    centre(d, (256, 218), 'BOTTLED AT A LOSS', font('oswald-400', 20), ink)
    im.save(f'{OUT}/label{k}.png')


def poster(k):
    """Framed pictures of past glories, in black and gold."""
    im = Image.new('RGB', (600, 850), ('#120c0e', '#1a0810', '#0c1220', '#14100a')[k])
    d, ink = ImageDraw.Draw(im), '#e2b45c'
    d.rectangle((24, 24, 576, 826), outline=ink, width=6)
    d.rectangle((38, 38, 562, 812), outline=ink, width=2)
    if k == 0:
        for a in range(0, 180, 9):
            d.pieslice((-60, 170, 660, 890), 180 + a, 184 + a, fill='#4a3414')
        d.pieslice((160, 390, 440, 670), 180, 360, fill='#a8121c', outline=ink, width=6)
        centre(d, (300, 130), 'HIGH', font('limelight-400', 130), ink); centre(d, (300, 250), 'DEMAND', font('limelight-400', 112), ink); centre(d, (300, 740), 'the house always clears', font('yellowtail-400', 48), '#f3e7cf')
    if k == 1:
        symbol(d, 'gem', 300, 380, 190); centre(d, (300, 130), 'DIAMOND', font('limelight-400', 100), ink); centre(d, (300, 700), 'NIGHTLY', font('limelight-400', 100), ink)
    if k == 2:
        for i in range(12):
            h = 70 + 400 * (0.5 + 0.5 * math.sin(i * 0.95)) ** 1.5
            d.rectangle((84 + i * 37, 650 - h, 84 + i * 37 + 24, 650), fill=ink if i % 3 else '#c8452e')
        centre(d, (300, 110), 'BUY LOW', font('limelight-400', 96), ink); centre(d, (300, 740), 'play high', font('yellowtail-400', 72), '#f3e7cf')
    if k == 3:
        symbol(d, '7', 300, 390, 200); centre(d, (300, 130), 'LUCKY', font('limelight-400', 120), ink); centre(d, (300, 730), 'since the last crash', font('yellowtail-400', 54), '#f3e7cf')
    im.filter(ImageFilter.GaussianBlur(0.6)).save(f'{OUT}/poster{k}.png')


if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    jobs = [(slot, k) for k in range(6)] + [(topper, k) for k in range(6)] + [(label, k) for k in range(8)] + [(poster, k) for k in range(4)]
    with ProcessPoolExecutor(3) as ex:
        w = [ex.submit(f, k) for f, k in jobs] + [ex.submit(f) for f in (jackpot, roulette, craps, chips, cards, money_wheel, carpet)] + [ex.submit(blackjack, 'blackjack', '#0b4a2e'), ex.submit(blackjack, 'blackjack2', '#5a0c18')]
        for x in w:
            x.result()
    print(len(w), 'pictures')
