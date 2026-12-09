/* world.js — the board itself, built to match the classic printed board.
   1 unit = 1 metre. Real layout, toy-box finish: chunky bevelled tiles,
   enamel colour inlays, a thick lacquered mount and a walnut desk. */

(function () {
  'use strict';

  const WORLD = (window.WORLD = {});

  /* ---------------- board contract (shared with every other file) ---------------- */
  const L = 26;
  const CW = 2.7;
  const EDGE = (L - 2 * CW) / 9;
  const HALF = L / 2;
  const INSET = HALF - CW;
  const RING = HALF - CW / 2;
  const TOP_Y = 0.55;

  /* ---------------- vertical stack (world.js internal) ---------------- */
  const DECK_Y = 0.03;            // top of the mounted board, under the tiles
  const FIELD_Y = 0.036;          // WORLD's decorative field; BRANDING's sits at 0.045
  const TILE_TOP = 0.535;         // flat top of every tile slab
  const FACE_Y = TILE_TOP + 0.002;
  const DESK_Y = -0.9;            // walnut desk surface
  const GAP = 0.07;               // groove between neighbouring tiles
  const BEV = 0.05;               // tile bevel
  const BAND_M = 0.07;            // margin around the colour band
  const BAND_D = 0.62;            // depth of the colour band / inlay
  const FRAME_OUT = 0.8;          // the painted edge sits this far outside the tile ring

  const C = {
    cream: 0xefe3c3,
    paper: 0xf2e7c9,
    ink: 0x16120e,
    field: 0xe3ead2,
    wood: 0x6e3f22,
    edge: 0xa31d23,
    gold: 0xd9a632,
    groove: 0x2c231b
  };

  // printed-ink group colours: deep and saturated so they survive ACES
  const GROUPS = {
    brown: 0x8a4424,
    sky: 0x4fbdf0,
    pink: 0xd6247f,
    orange: 0xf5850a,
    red: 0xdf1f26,
    yellow: 0xffcf0d,
    green: 0x0f9c4b,
    navy: 0x1449b0
  };

  const TILES = [
    { n: 'GO', t: 'go' },
    { n: 'Mediterranean Avenue', t: 'prop', g: 'brown' },
    { n: 'Community Chest', t: 'chest' },
    { n: 'Baltic Avenue', t: 'prop', g: 'brown' },
    { n: 'Income Tax', t: 'tax' },
    { n: 'Reading Railroad', t: 'rail' },
    { n: 'Oriental Avenue', t: 'prop', g: 'sky' },
    { n: 'Chance', t: 'chance' },
    { n: 'Vermont Avenue', t: 'prop', g: 'sky' },
    { n: 'Connecticut Avenue', t: 'prop', g: 'sky' },
    { n: 'In Jail / Just Visiting', t: 'jail' },
    { n: 'St. Charles Place', t: 'prop', g: 'pink' },
    { n: 'Electric Company', t: 'util' },
    { n: 'States Avenue', t: 'prop', g: 'pink' },
    { n: 'Virginia Avenue', t: 'prop', g: 'pink' },
    { n: 'Pennsylvania Railroad', t: 'rail' },
    { n: 'St. James Place', t: 'prop', g: 'orange' },
    { n: 'Community Chest', t: 'chest' },
    { n: 'Tennessee Avenue', t: 'prop', g: 'orange' },
    { n: 'New York Avenue', t: 'prop', g: 'orange' },
    { n: 'Free Parking', t: 'free' },
    { n: 'Kentucky Avenue', t: 'prop', g: 'red' },
    { n: 'Chance', t: 'chance' },
    { n: 'Indiana Avenue', t: 'prop', g: 'red' },
    { n: 'Illinois Avenue', t: 'prop', g: 'red' },
    { n: 'B. & O. Railroad', t: 'rail' },
    { n: 'Atlantic Avenue', t: 'prop', g: 'yellow' },
    { n: 'Ventnor Avenue', t: 'prop', g: 'yellow' },
    { n: 'Water Works', t: 'util' },
    { n: 'Marvin Gardens', t: 'prop', g: 'yellow' },
    { n: 'Go To Jail', t: 'gojail' },
    { n: 'Pacific Avenue', t: 'prop', g: 'green' },
    { n: 'North Carolina Avenue', t: 'prop', g: 'green' },
    { n: 'Community Chest', t: 'chest' },
    { n: 'Pennsylvania Avenue', t: 'prop', g: 'green' },
    { n: 'Short Line Railroad', t: 'rail' },
    { n: 'Chance', t: 'chance' },
    { n: 'Park Place', t: 'prop', g: 'navy' },
    { n: 'Luxury Tax', t: 'tax' },
    { n: 'Boardwalk', t: 'prop', g: 'navy' }
  ];
  // Printed prices, indexed like the ring; null denotes a non-purchasable space.
  const PRICES = [null,60,null,60,200,200,100,null,100,120,null,140,150,140,160,200,180,null,180,200,null,220,null,220,240,200,260,260,150,280,null,300,300,null,320,200,null,350,100,400];

  /* ---------------- layout ---------------- */
  // rotY orients each tile so it reads correctly from the middle of the board,
  // with the colour band / icon on the outer edge.
  const BOT = Math.PI, RIGHT = -Math.PI / 2, TOP = 0, LEFT = Math.PI / 2;

  function tileAt(i) {
    if (i === 0) return { pos: [RING, RING], rotY: BOT, w: CW, d: CW };
    if (i > 0 && i < 10) {
      return { pos: [INSET - EDGE * (i - 0.5), RING], rotY: BOT, w: EDGE, d: CW };
    }
    if (i === 10) return { pos: [-RING, RING], rotY: BOT, w: CW, d: CW };
    if (i > 10 && i < 20) {
      return { pos: [-RING, INSET - EDGE * (i - 10.5)], rotY: LEFT, w: EDGE, d: CW };
    }
    if (i === 20) return { pos: [-RING, -RING], rotY: TOP, w: CW, d: CW };
    if (i > 20 && i < 30) {
      return { pos: [-INSET + EDGE * (i - 20.5), -RING], rotY: TOP, w: EDGE, d: CW };
    }
    if (i === 30) return { pos: [RING, -RING], rotY: TOP, w: CW, d: CW };
    return { pos: [RING, -INSET + EDGE * (i - 30.5)], rotY: RIGHT, w: EDGE, d: CW };
  }
  WORLD.tileAt = tileAt;

  /* ---------------- small utilities ---------------- */
  // seeded so the printed paper looks identical on every load
  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hex(c) {
    return '#' + c.toString(16).padStart(6, '0');
  }

  function shade(c, k) {
    // k < 1 darkens, k > 1 lightens toward white (sRGB, for canvas use)
    let r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
    if (k <= 1) {
      r *= k; g *= k; b *= k;
    } else {
      const t = Math.min(1, k - 1);
      r += (255 - r) * t; g += (255 - g) * t; b += (255 - b) * t;
    }
    return 'rgb(' + Math.round(r) + ',' + Math.round(g) + ',' + Math.round(b) + ')';
  }

  const NAME_FONT = '"Franklin Gothic Demi", "Franklin Gothic Medium", "Arial Narrow", "Trebuchet MS", Arial, sans-serif';
  const HEAVY_FONT = 'Impact, "Arial Black", "Franklin Gothic Heavy", sans-serif';
  const INK = '#16120e';

  function setFont(ctx, weight, size, family, track) {
    ctx.font = weight + ' ' + Math.round(size) + 'px ' + family;
    if ('letterSpacing' in ctx) ctx.letterSpacing = (track === undefined ? 0 : track * size).toFixed(2) + 'px';
  }

  function wrapText(ctx, text, maxW) {
    const words = text.split(' ');
    const lines = [];
    let line = '';
    for (let i = 0; i < words.length; i++) {
      const test = line ? line + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxW && line) {
        lines.push(line);
        line = words[i];
      } else line = test;
    }
    if (line) lines.push(line);
    return lines;
  }

  // largest type size whose wrapped block fits the box
  function fitText(ctx, text, maxW, maxH, start, min, maxLines, weight, family, track, lh) {
    let size = start;
    let lines = [];
    for (; size >= min; size -= 2) {
      setFont(ctx, weight, size, family, track);
      lines = wrapText(ctx, text, maxW);
      let widest = 0;
      for (let i = 0; i < lines.length; i++) widest = Math.max(widest, ctx.measureText(lines[i]).width);
      if (lines.length <= maxLines && widest <= maxW && lines.length * size * lh <= maxH) break;
    }
    size = Math.max(size, min);
    setFont(ctx, weight, size, family, track);
    return { size: size, lines: lines };
  }

  function rrPath(ctx, x, y, w, h, r) {
    ENGINE.roundRect(ctx, x, y, w, h, Math.min(r, w / 2, h / 2));
  }

  /* ---------------- printed paper ---------------- */
  function paper(ctx, W, H, seed) {
    const R = rng(seed);
    ctx.fillStyle = '#f2e7c9';
    ctx.fillRect(0, 0, W, H);

    // soft mottling, like card stock under varnish
    for (let i = 0; i < 12; i++) {
      const x = R() * W, y = R() * H, r = (0.25 + R() * 0.45) * Math.max(W, H);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const light = R() > 0.5;
      g.addColorStop(0, light ? 'rgba(255,251,236,0.16)' : 'rgba(205,184,138,0.10)');
      g.addColorStop(1, light ? 'rgba(255,251,236,0)' : 'rgba(205,184,138,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    // fibre specks
    const n = Math.round(W * H / 420);
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = 'rgba(150,120,72,' + (R() * 0.07).toFixed(3) + ')';
      const s = 1 + R() * 2;
      ctx.fillRect(R() * W, R() * H, s, s);
    }

    // the printed sheet darkens a touch toward its cut edges
    const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.max(W, H) * 0.74);
    v.addColorStop(0, 'rgba(110,80,40,0)');
    v.addColorStop(1, 'rgba(110,80,40,0.17)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
  }

  // shared finishing for every tile face: printed keyline + inner-edge highlight
  function faceEdges(ctx, W, H) {
    const k = Math.max(3, Math.round(W * 0.006));
    ctx.strokeStyle = 'rgba(22,18,14,0.62)';
    ctx.lineWidth = k;
    ctx.strokeRect(k * 1.5, k * 1.5, W - k * 3, H - k * 3);

    // thin lit lip on the inner edge (canvas bottom faces the board centre)
    const g = ctx.createLinearGradient(0, H - k * 4, 0, H);
    g.addColorStop(0, 'rgba(255,253,244,0)');
    g.addColorStop(0.55, 'rgba(255,253,244,0.75)');
    g.addColorStop(1, 'rgba(255,253,244,0.15)');
    ctx.fillStyle = g;
    ctx.fillRect(0, H - k * 4, W, k * 4);
  }

  /* ---------------- little line-art glyphs (fallback art) ---------------- */
  function glyph(ctx, kind, W, cx, cy, s) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.lineWidth = s * 0.075;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1f1f1f';
    ctx.fillStyle = '#1f1f1f';

    if (kind === 'rail') {
      ctx.fillRect(-s * 0.5, -s * 0.05, s * 0.42, s * 0.3);
      ctx.fillRect(-s * 0.1, -s * 0.02, s * 0.55, s * 0.27);
      ctx.fillRect(s * 0.2, -s * 0.24, s * 0.2, s * 0.22);
      ctx.beginPath();
      ctx.arc(-s * 0.32, s * 0.32, s * 0.11, 0, Math.PI * 2);
      ctx.arc(-s * 0.02, s * 0.32, s * 0.11, 0, Math.PI * 2);
      ctx.arc(s * 0.34, s * 0.32, s * 0.1, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'water') {
      ctx.beginPath();
      ctx.moveTo(-s * 0.4, -s * 0.3);
      ctx.lineTo(-s * 0.4, s * 0.1);
      ctx.quadraticCurveTo(-s * 0.4, s * 0.34, 0, s * 0.34);
      ctx.quadraticCurveTo(s * 0.4, s * 0.34, s * 0.4, s * 0.1);
      ctx.lineTo(s * 0.4, -s * 0.3);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.5);
      ctx.quadraticCurveTo(s * 0.16, -s * 0.2, 0, -s * 0.1);
      ctx.quadraticCurveTo(-s * 0.16, -s * 0.2, 0, -s * 0.5);
      ctx.fill();
    } else if (kind === 'electric') {
      ctx.beginPath();
      ctx.arc(0, -s * 0.1, s * 0.28, Math.PI * 0.15, Math.PI * 0.85, true);
      ctx.stroke();
      ctx.fillRect(-s * 0.13, s * 0.16, s * 0.26, s * 0.1);
      ctx.fillRect(-s * 0.1, s * 0.28, s * 0.2, s * 0.08);
      ctx.beginPath();
      ctx.moveTo(-s * 0.16, -s * 0.02);
      ctx.lineTo(0, -s * 0.02);
      ctx.lineTo(-s * 0.06, s * 0.12);
      ctx.lineTo(s * 0.12, -s * 0.12);
      ctx.stroke();
    } else if (kind === 'tax') {
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.36);
      ctx.lineTo(s * 0.3, 0);
      ctx.lineTo(0, s * 0.36);
      ctx.lineTo(-s * 0.3, 0);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.1, -s * 0.1);
      ctx.lineTo(s * 0.1, s * 0.1);
      ctx.stroke();
    } else if (kind === 'chest') {
      ctx.fillRect(-s * 0.4, -s * 0.12, s * 0.8, s * 0.4);
      ctx.beginPath();
      ctx.moveTo(-s * 0.42, -s * 0.12);
      ctx.quadraticCurveTo(0, -s * 0.5, s * 0.42, -s * 0.12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#faf3e0';
      ctx.fillRect(-s * 0.07, -s * 0.16, s * 0.14, s * 0.2);
    } else if (kind === 'gojail') {
      ctx.beginPath();
      ctx.arc(0, -s * 0.02, s * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-s * 0.3, -s * 0.24, s * 0.6, s * 0.1);
      ctx.fillRect(-s * 0.04, -s * 0.36, s * 0.08, s * 0.12);
    }
    ctx.restore();
  }

  function iconFor(tile) {
    switch (tile.t) {
      case 'rail': return 'rail';
      case 'chance': return 'chance';
      case 'chest': return 'chest';
      case 'tax': return 'tax';
      case 'gojail': return 'gojail';
      case 'util': return tile.n === 'Water Works' ? 'water' : 'electric';
      default: return null;
    }
  }

  // medallion tint behind each icon so the art reads as printed colour, not a stamp
  const BADGE = {
    rail: 0xc9d3da,
    electric: 0xffd84a,
    water: 0x7cc8f0,
    tax: 0xf0d48a,
    chest: 0xf0a85a,
    gojail: 0xb9c9ea
  };

  // the three Chance squares print their "?" in different inks, like the real board
  const CHANCE_INK = { 7: [0xff5f9a, 0xc8145a], 22: [0x5aa6ff, 0x1652c0], 36: [0xffb347, 0xe86f0c] };

  function brandIcon(kind) {
    if (!(window.BRANDING && typeof BRANDING.iconTexture === 'function')) return null;
    try {
      const tex = BRANDING.iconTexture(kind);
      const img = tex && tex.image;
      return img && img.width ? img : null;
    } catch (e) {
      return null;
    }
  }

  function bigQuestion(ctx, cx, cy, size, inks) {
    ctx.save();
    setFont(ctx, '900', size, 'Georgia, "Times New Roman", serif', 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.fillStyle = 'rgba(60,30,10,0.22)';
    ctx.fillText('?', cx + size * 0.035, cy + size * 0.045);
    ctx.strokeStyle = INK;
    ctx.lineWidth = size * 0.075;
    ctx.strokeText('?', cx, cy);
    const g = ctx.createLinearGradient(0, cy - size * 0.45, 0, cy + size * 0.45);
    g.addColorStop(0, hex(inks[0]));
    g.addColorStop(0.6, hex(inks[1]));
    g.addColorStop(1, shade(inks[1], 0.78));
    ctx.fillStyle = g;
    ctx.fillText('?', cx, cy);
    ctx.restore();
  }

  function drawIcon(ctx, kind, cx, cy, size, index) {
    if (kind === 'chance') {
      bigQuestion(ctx, cx, cy + size * 0.02, size * 1.02, CHANCE_INK[index] || CHANCE_INK[7]);
      return;
    }
    const base = BADGE[kind] || 0xdddddd;
    const r = size * 0.47;

    ctx.save();
    // soft drop under the medallion
    ctx.fillStyle = 'rgba(70,45,20,0.18)';
    ctx.beginPath();
    ctx.arc(cx + r * 0.05, cy + r * 0.08, r, 0, Math.PI * 2);
    ctx.fill();

    const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
    g.addColorStop(0, shade(base, 1.45));
    g.addColorStop(0.65, hex(base));
    g.addColorStop(1, shade(base, 0.8));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(3, size * 0.028);
    ctx.strokeStyle = 'rgba(22,18,14,0.85)';
    ctx.stroke();
    // glossy rim highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = Math.max(2, size * 0.02);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.86, Math.PI * 1.1, Math.PI * 1.55);
    ctx.stroke();
    ctx.restore();

    const img = brandIcon(kind);
    if (img) {
      const s = size * 0.8;
      ctx.drawImage(img, cx - s / 2, cy - s / 2, s, s);
    } else {
      glyph(ctx, kind, 0, cx, cy, size * 0.62);
    }
  }

  /* ---------------- edge tile faces ---------------- */
  const texCache = {};

  function tileTexture(tile, index, fw, fd) {
    const key = tile.t === 'chance' ? 'chance' + index : tile.n;
    if (texCache[key]) return texCache[key];

    const Wp = 640;
    const Hp = Math.round(Wp * fd / fw);
    const tex = ENGINE.canvasTexture(Wp, Hp, function (ctx, W, H) {
      const k = W / fw;                       // px per world unit
      paper(ctx, W, H, 1013 + index * 71);

      const isProp = tile.t === 'prop';
      let areaTop, areaBot, maxLines, start;

      if (isProp) {
        // printed band (the enamel inlay sits on top of it in 3D)
        const bx = BAND_M * k, by = BAND_M * k, bw = W - 2 * BAND_M * k, bh = BAND_D * k;
        const col = GROUPS[tile.g];
        const g = ctx.createLinearGradient(0, by, 0, by + bh);
        g.addColorStop(0, shade(col, 1.18));
        g.addColorStop(0.45, hex(col));
        g.addColorStop(1, shade(col, 0.82));
        ctx.fillStyle = g;
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.max(4, W * 0.008);
        ctx.strokeRect(bx, by, bw, bh);

        areaTop = by + bh + H * 0.055;
        areaBot = H - H * 0.17;
        maxLines = 3;
        start = W * 0.165;
      } else {
        const kind = iconFor(tile);
        const iconTop = BAND_M * k * 0.7;
        const iconH = H * 0.47;
        if (kind) drawIcon(ctx, kind, W / 2, iconTop + iconH / 2, Math.min(iconH, W * 0.8), index);
        areaTop = iconTop + iconH + H * 0.03;
        areaBot = H - H * 0.17;
        maxLines = 2;
        start = W * 0.15;
      }

      // the name: big, heavy, tightly tracked
      const maxW = W * 0.88;
      const areaH = areaBot - areaTop;
      const fit = fitText(ctx, tile.n.toUpperCase(), maxW, areaH, Math.round(start), 26, maxLines,
        '700', NAME_FONT, -0.018, 0.98);
      const lh = fit.size * 0.98;
      const blockH = fit.lines.length * lh;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      let y = areaTop + Math.max(0, (areaH - blockH) * (isProp ? 0.4 : 0.3));
      fit.lines.forEach(function (ln) {
        ctx.fillStyle = 'rgba(255,250,235,0.5)';         // a hair of emboss
        ctx.fillText(ln, W / 2, y + Math.max(1, fit.size * 0.03));
        ctx.fillStyle = INK;
        ctx.fillText(ln, W / 2, y);
        y += lh;
      });

      if (PRICES[index] != null) {
        ctx.strokeStyle = 'rgba(22,18,14,0.55)';
        ctx.lineWidth = Math.max(2, W * 0.004);
        ctx.beginPath();
        ctx.moveTo(W * 0.24, H * 0.875);
        ctx.lineTo(W * 0.76, H * 0.875);
        ctx.stroke();
        setFont(ctx, '700', W * 0.105, NAME_FONT, 0.01);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = INK;
        ctx.fillText('$' + PRICES[index], W / 2, H * 0.93);
      }
      faceEdges(ctx, W, H);
    });
    texCache[key] = tex;
    return tex;
  }

  /* ---------------- corner faces ---------------- */
  // Each corner is printed diagonally, reading from the inner corner (board
  // centre) toward the outer corner, like the printed board. `outer` names the
  // canvas corner that faces the outside of the board.
  function cornerFrame(ctx, W, H, outer) {
    ctx.translate(W / 2, H / 2);
    ctx.rotate(outer === 'tl' ? -Math.PI / 4 : Math.PI / 4);
  }

  function heavyText(ctx, text, x, y, size, fill, opts) {
    opts = opts || {};
    setFont(ctx, '400', size, HEAVY_FONT, opts.track === undefined ? 0.01 : opts.track);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    if (opts.outline) {
      ctx.fillStyle = 'rgba(40,10,6,0.25)';
      ctx.fillText(text, x + size * 0.03, y + size * 0.04);
      ctx.strokeStyle = opts.outline;
      ctx.lineWidth = size * (opts.outlineW || 0.08);
      ctx.strokeText(text, x, y);
    }
    ctx.fillStyle = fill;
    ctx.fillText(text, x, y);
  }

  function drawGo(ctx, W, H) {
    ctx.save();
    cornerFrame(ctx, W, H, 'tl');
    ctx.translate(-W * 0.02, -W * 0.06);
    setFont(ctx, '700', W * 0.056, NAME_FONT, 0.01);
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('COLLECT $200.00', 0, -W * 0.29);
    ctx.fillText('SALARY AS YOU PASS', 0, -W * 0.225);

    const g = ctx.createLinearGradient(0, -W * 0.2, 0, W * 0.2);
    g.addColorStop(0, '#ff4a3d');
    g.addColorStop(0.55, '#e0202a');
    g.addColorStop(1, '#a8121b');
    heavyText(ctx, 'GO', 0, W * 0.03, W * 0.46, g, { outline: '#3d0708', outlineW: 0.07, track: 0.02 });
    ctx.restore();

    // big red arrow along the inner edge, pointing the direction of play
    ctx.save();
    const y = H * 0.855, x0 = W * 0.1, x1 = W * 0.9;
    const sh = H * 0.042, hh = H * 0.1, hl = W * 0.2;
    function arrowPath(ox, oy) {
      ctx.beginPath();
      ctx.moveTo(x0 + ox, y - sh + oy);
      ctx.lineTo(x1 - hl + ox, y - sh + oy);
      ctx.lineTo(x1 - hl + ox, y - hh + oy);
      ctx.lineTo(x1 + ox, y + oy);
      ctx.lineTo(x1 - hl + ox, y + hh + oy);
      ctx.lineTo(x1 - hl + ox, y + sh + oy);
      ctx.lineTo(x0 + ox, y + sh + oy);
      ctx.closePath();
    }
    ctx.fillStyle = 'rgba(60,15,8,0.25)';
    arrowPath(W * 0.008, H * 0.012);
    ctx.fill();
    const ag = ctx.createLinearGradient(0, y - hh, 0, y + hh);
    ag.addColorStop(0, '#ff5a47');
    ag.addColorStop(0.5, '#e0202a');
    ag.addColorStop(1, '#9e1019');
    ctx.fillStyle = ag;
    arrowPath(0, 0);
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.lineWidth = W * 0.012;
    ctx.strokeStyle = '#3d0708';
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,235,220,0.55)';
    ctx.fillRect(x0 + W * 0.02, y - sh + H * 0.01, x1 - hl - x0 - W * 0.02, H * 0.014);
    ctx.restore();
  }

  function drawJail(ctx, W, H) {
    // the inner square is the cell; the L-strip along the outer edges is Just Visiting
    const p = W * 0.03;
    const x0 = p, y0 = H * 0.34, x1 = W * 0.66, y1 = H - p;

    ctx.save();
    ctx.fillStyle = 'rgba(70,40,10,0.2)';
    ctx.fillRect(x0 + W * 0.01, y0 + H * 0.012, x1 - x0, y1 - y0);
    const og = ctx.createLinearGradient(0, y0, 0, y1);
    og.addColorStop(0, '#ffa63a');
    og.addColorStop(1, '#e8730f');
    ctx.fillStyle = og;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.lineWidth = W * 0.012;
    ctx.strokeStyle = INK;
    ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);

    heavyText(ctx, 'IN JAIL', (x0 + x1) / 2, y0 + H * 0.075, W * 0.105, INK, { track: 0.03 });

    // barred window
    const wx = x0 + W * 0.07, wy = y0 + H * 0.15, ww = (x1 - x0) - W * 0.14, wh = (y1 - y0) - H * 0.2;
    rrPath(ctx, wx, wy, ww, wh, W * 0.02);
    ctx.fillStyle = '#2b2420';
    ctx.fill();
    // a little silhouette behind the bars
    ctx.fillStyle = '#4a3c33';
    ctx.beginPath();
    ctx.arc(wx + ww / 2, wy + wh * 0.42, ww * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(wx + ww * 0.28, wy + wh * 0.62, ww * 0.44, wh * 0.38);
    const bars = 5;
    for (let i = 0; i < bars; i++) {
      const bx = wx + (i + 0.5) * (ww / bars) - W * 0.016;
      const bg = ctx.createLinearGradient(bx, 0, bx + W * 0.032, 0);
      bg.addColorStop(0, '#5d6670');
      bg.addColorStop(0.4, '#e6ecf1');
      bg.addColorStop(1, '#6d7680');
      ctx.fillStyle = bg;
      ctx.fillRect(bx, wy - H * 0.01, W * 0.032, wh + H * 0.02);
      ctx.strokeStyle = 'rgba(22,18,14,0.8)';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, wy - H * 0.01, W * 0.032, wh + H * 0.02);
    }
    ctx.fillStyle = '#8a939c';
    ctx.fillRect(wx - W * 0.01, wy + wh * 0.48, ww + W * 0.02, H * 0.022);
    ctx.restore();

    // JUST (top arm) / VISITING (right arm)
    heavyText(ctx, 'JUST', W * 0.33, H * 0.175, W * 0.14, INK, { track: 0.06 });
    ctx.save();
    ctx.translate(W * 0.83, (y0 + y1) / 2);
    ctx.rotate(Math.PI / 2);
    heavyText(ctx, 'VISITING', 0, 0, W * 0.112, INK, { track: 0.03 });
    ctx.restore();
  }

  function drawCar(ctx, s) {
    // chunky cartoon roadster, facing +x, centred on its wheel line
    ctx.lineJoin = 'round';
    ctx.lineWidth = s * 0.035;
    ctx.strokeStyle = INK;

    ctx.fillStyle = 'rgba(20,30,60,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, s * 0.2, s * 0.56, s * 0.07, 0, 0, Math.PI * 2);
    ctx.fill();

    // cabin
    ctx.beginPath();
    ctx.moveTo(-s * 0.26, -s * 0.06);
    ctx.quadraticCurveTo(-s * 0.2, -s * 0.36, s * 0.05, -s * 0.36);
    ctx.quadraticCurveTo(s * 0.22, -s * 0.36, s * 0.26, -s * 0.06);
    ctx.closePath();
    ctx.fillStyle = '#1c5fc4';
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#cfe8ff';
    ctx.beginPath();
    ctx.moveTo(-s * 0.18, -s * 0.09);
    ctx.quadraticCurveTo(-s * 0.14, -s * 0.29, -s * 0.03, -s * 0.29);
    ctx.lineTo(-s * 0.03, -s * 0.09);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(s * 0.02, -s * 0.09);
    ctx.lineTo(s * 0.02, -s * 0.29);
    ctx.quadraticCurveTo(s * 0.15, -s * 0.29, s * 0.19, -s * 0.09);
    ctx.closePath();
    ctx.fill();

    // body
    const bg = ctx.createLinearGradient(0, -s * 0.12, 0, s * 0.16);
    bg.addColorStop(0, '#4f93f0');
    bg.addColorStop(0.5, '#1f6ad6');
    bg.addColorStop(1, '#13469a');
    ctx.fillStyle = bg;
    rrPath(ctx, -s * 0.5, -s * 0.1, s * 1.0, s * 0.24, s * 0.1);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(-s * 0.4, -s * 0.07, s * 0.72, s * 0.03);
    // lamps
    ctx.fillStyle = '#ffe27a';
    ctx.beginPath();
    ctx.arc(s * 0.46, -s * 0.01, s * 0.04, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff4a3d';
    ctx.fillRect(-s * 0.5, -s * 0.04, s * 0.04, s * 0.06);

    // wheels
    [-0.28, 0.28].forEach(function (wx) {
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(wx * s, s * 0.15, s * 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d8dde3';
      ctx.beginPath();
      ctx.arc(wx * s, s * 0.15, s * 0.05, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawFree(ctx, W, H) {
    ctx.save();
    cornerFrame(ctx, W, H, 'tl');
    heavyText(ctx, 'FREE', 0, -W * 0.32, W * 0.18, '#d8262c', { outline: INK, outlineW: 0.06, track: 0.05 });
    ctx.save();
    ctx.translate(0, W * 0.02);
    drawCar(ctx, W * 0.46);
    ctx.restore();
    heavyText(ctx, 'PARKING', 0, W * 0.32, W * 0.15, INK, { track: 0.03 });
    ctx.restore();
  }

  function drawPoliceman(ctx, s) {
    // standing figure ~s tall, centred, pointing to the right
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = s * 0.03;

    ctx.fillStyle = 'rgba(20,30,60,0.2)';
    ctx.beginPath();
    ctx.ellipse(0, s * 0.5, s * 0.3, s * 0.05, 0, 0, Math.PI * 2);
    ctx.fill();

    const navy = '#1d3a7a';
    // legs
    ctx.fillStyle = '#16264f';
    rrPath(ctx, -s * 0.13, s * 0.18, s * 0.11, s * 0.3, s * 0.03);
    ctx.fill(); ctx.stroke();
    rrPath(ctx, s * 0.02, s * 0.18, s * 0.11, s * 0.3, s * 0.03);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK;
    ctx.fillRect(-s * 0.16, s * 0.45, s * 0.15, s * 0.05);
    ctx.fillRect(s * 0.01, s * 0.45, s * 0.15, s * 0.05);

    // body
    const bg = ctx.createLinearGradient(0, -s * 0.12, 0, s * 0.24);
    bg.addColorStop(0, '#3463b8');
    bg.addColorStop(1, navy);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(-s * 0.19, -s * 0.1);
    ctx.quadraticCurveTo(0, -s * 0.16, s * 0.19, -s * 0.1);
    ctx.lineTo(s * 0.16, s * 0.24);
    ctx.lineTo(-s * 0.16, s * 0.24);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // belt + buttons + badge
    ctx.fillStyle = INK;
    ctx.fillRect(-s * 0.165, s * 0.1, s * 0.33, s * 0.045);
    ctx.fillStyle = '#e8b21a';
    ctx.fillRect(-s * 0.025, s * 0.1, s * 0.05, s * 0.045);
    [-0.04, 0.03].forEach(function (yy) {
      ctx.beginPath();
      ctx.arc(0, yy * s, s * 0.016, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.beginPath();
    ctx.arc(-s * 0.09, -s * 0.03, s * 0.028, 0, Math.PI * 2);
    ctx.fill();

    // left arm on hip
    ctx.strokeStyle = navy;
    ctx.lineWidth = s * 0.08;
    ctx.beginPath();
    ctx.moveTo(-s * 0.17, -s * 0.06);
    ctx.lineTo(-s * 0.26, s * 0.05);
    ctx.lineTo(-s * 0.16, s * 0.11);
    ctx.stroke();

    // right arm pointing out
    ctx.beginPath();
    ctx.moveTo(s * 0.15, -s * 0.06);
    ctx.lineTo(s * 0.42, -s * 0.12);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = INK;
    ctx.lineWidth = s * 0.02;
    ctx.beginPath();
    ctx.arc(s * 0.45, -s * 0.125, s * 0.045, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s * 0.48, -s * 0.14);
    ctx.lineTo(s * 0.55, -s * 0.15);
    ctx.lineWidth = s * 0.03;
    ctx.stroke();

    // head
    ctx.fillStyle = '#f2c39a';
    ctx.lineWidth = s * 0.025;
    ctx.beginPath();
    ctx.arc(0, -s * 0.25, s * 0.11, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    // moustache + eyes
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(-s * 0.03, -s * 0.21, s * 0.035, s * 0.014, 0.25, 0, Math.PI * 2);
    ctx.ellipse(s * 0.03, -s * 0.21, s * 0.035, s * 0.014, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-s * 0.035, -s * 0.255, s * 0.012, 0, Math.PI * 2);
    ctx.arc(s * 0.035, -s * 0.255, s * 0.012, 0, Math.PI * 2);
    ctx.fill();

    // cap
    ctx.fillStyle = navy;
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.moveTo(-s * 0.13, -s * 0.31);
    ctx.lineTo(-s * 0.15, -s * 0.42);
    ctx.quadraticCurveTo(0, -s * 0.47, s * 0.15, -s * 0.42);
    ctx.lineTo(s * 0.13, -s * 0.31);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.31, s * 0.15, s * 0.03, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8b21a';
    ctx.beginPath();
    ctx.arc(0, -s * 0.38, s * 0.03, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawGoToJail(ctx, W, H) {
    ctx.save();
    cornerFrame(ctx, W, H, 'tr');
    heavyText(ctx, 'GO TO', 0, -W * 0.345, W * 0.16, INK, { track: 0.04 });
    ctx.save();
    ctx.translate(-W * 0.03, -W * 0.015);
    drawPoliceman(ctx, W * 0.47);
    ctx.restore();
    heavyText(ctx, 'JAIL', 0, W * 0.345, W * 0.2, '#d8262c', { outline: INK, outlineW: 0.06, track: 0.05 });
    ctx.restore();
  }

  function cornerTexture(tile, index) {
    const S = 768;
    return ENGINE.canvasTexture(S, S, function (ctx, W, H) {
      paper(ctx, W, H, 9001 + index * 13);
      if (tile.t === 'go') drawGo(ctx, W, H);
      else if (tile.t === 'jail') drawJail(ctx, W, H);
      else if (tile.t === 'free') drawFree(ctx, W, H);
      else if (tile.t === 'gojail') drawGoToJail(ctx, W, H);
      faceEdges(ctx, W, H);
    });
  }

  /* ---------------- highlight frame texture ---------------- */
  function ringTexture(fw, fd, pw, pd) {
    const Wp = 256;
    const Hp = Math.round(Wp * pd / pw);
    return ENGINE.canvasTexture(Wp, Hp, function (ctx, W, H) {
      ctx.clearRect(0, 0, W, H);
      const k = W / pw;
      const x = (pw - fw) / 2 * k, y = (pd - fd) / 2 * k;
      ctx.lineJoin = 'round';
      ctx.shadowColor = 'rgba(255,190,70,1)';
      ctx.shadowBlur = 0.22 * k;
      ctx.strokeStyle = 'rgba(255,205,90,0.9)';
      ctx.lineWidth = 0.08 * k;
      for (let i = 0; i < 2; i++) {
        rrPath(ctx, x, y, fw * k, fd * k, 0.08 * k);
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,240,190,1)';
      ctx.lineWidth = 0.03 * k;
      rrPath(ctx, x, y, fw * k, fd * k, 0.08 * k);
      ctx.stroke();
    });
  }

  /* ---------------- geometry helpers ---------------- */
  function roundedRectShape(w, h, r) {
    const s = new THREE.Shape();
    const x = -w / 2, y = -h / 2;
    r = Math.min(r, w / 2, h / 2);
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
    s.lineTo(x + w, y + h - r);
    s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
    s.lineTo(x + r, y + h);
    s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
    s.lineTo(x, y + r);
    s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
    return s;
  }

  // bevelled slab, flat top of size (w x d) at `top`, standing on `bottom`
  function slabGeometry(w, d, bottom, top, bev, corner, segs) {
    const bt = bev;
    const depth = Math.max(0.001, top - bottom - 2 * bt);
    const g = new THREE.ExtrudeGeometry(roundedRectShape(w, d, corner), {
      depth: depth,
      bevelEnabled: true,
      bevelThickness: bt,
      bevelSize: bev,
      bevelOffset: 0,
      bevelSegments: segs || 3,
      curveSegments: 3,
      steps: 1
    });
    g.rotateX(-Math.PI / 2);                    // extrusion now runs up +y
    g.computeBoundingBox();
    g.translate(0, bottom - g.boundingBox.min.y, 0);
    // planar UVs over the footprint (v = 1 at the outer edge, local -z)
    const pos = g.attributes.position, uv = g.attributes.uv;
    const bb = g.boundingBox;
    const sx = (bb.max.x - bb.min.x) || 1, sz = (bb.max.z - bb.min.z) || 1;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getX(i) - bb.min.x) / sx, 1 - (pos.getZ(i) - bb.min.z) / sz);
    }
    uv.needsUpdate = true;
    g.computeVertexNormals();
    return g;
  }

  // Sweep a 2D profile (outward offset o, height y, linear colour c) around a
  // rounded square of half-size A. Gives the mounted board its moulded,
  // painted edge with baked ambient occlusion in vertex colours.
  function sweepFrame(A, R, seg, prof) {
    const path = [];
    const corners = [[1, 1, 0], [-1, 1, Math.PI / 2], [-1, -1, Math.PI], [1, -1, Math.PI * 1.5]];
    corners.forEach(function (c) {
      const cx = c[0] * (A - R), cz = c[1] * (A - R);
      for (let s = 0; s <= seg; s++) {
        const a = c[2] + (s / seg) * Math.PI / 2;
        const nx = Math.cos(a), nz = Math.sin(a);
        path.push([cx + nx * R, cz + nz * R, nx, nz]);
      }
    });
    const N = path.length, P = prof.length;
    const pos = new Float32Array(N * P * 3);
    const col = new Float32Array(N * P * 3);
    for (let i = 0; i < N; i++) {
      const p = path[i];
      for (let j = 0; j < P; j++) {
        const q = prof[j], v = (i * P + j) * 3;
        pos[v] = p[0] + p[2] * q.o;
        pos[v + 1] = q.y;
        pos[v + 2] = p[1] + p[3] * q.o;
        col[v] = q.c[0]; col[v + 1] = q.c[1]; col[v + 2] = q.c[2];
      }
    }
    const idx = [];
    for (let i = 0; i < N; i++) {
      const i1 = (i + 1) % N;
      for (let j = 0; j < P - 1; j++) {
        const a = i * P + j, b = i1 * P + j, c = i1 * P + j + 1, d = i * P + j + 1;
        idx.push(a, b, c, a, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  function lin(c, k) {
    const col = new THREE.Color(c);          // linear working space
    const m = k === undefined ? 1 : k;
    return [col.r * m, col.g * m, col.b * m];
  }

  /* ---------------- props ---------------- */
  // One painted atlas and one material for all the little moulded toys. Faces
  // and solid-colour parts are batched into a single mesh per animated prop.
  let toyMaterial;
  const toyGeometries = {};
  function toys() {
    if (toyMaterial) return toyMaterial;
    const tex = ENGINE.canvasTexture(1024, 1024, function (ctx, W, H) {
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
      function card(x, y, title, color, icon, line) {
        ctx.fillStyle = '#fff8df'; ctx.fillRect(x, y, 480, 260);
        ctx.strokeStyle = '#2e2520'; ctx.lineWidth = 5;
        ctx.strokeRect(x + 9, y + 9, 462, 242);
        ctx.fillStyle = color; ctx.fillRect(x + 18, y + 18, 444, 54);
        ctx.fillStyle = '#20201e'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = 'bold 30px Arial'; ctx.fillText(title, x + 240, y + 45);
        ctx.font = 'bold 112px Georgia'; ctx.fillStyle = color;
        ctx.fillText(icon, x + 240, y + 132);
        ctx.fillStyle = '#27231d'; ctx.font = 'bold 21px Arial';
        ctx.fillText(line, x + 240, y + 215);
        ctx.font = '16px Arial'; ctx.fillText('MONOPOLY', x + 240, y + 240);
      }
      card(0, 24, 'CHANCE', '#ed9e2d', '?', 'ADVANCE TO GO');
      card(512, 24, 'COMMUNITY CHEST', '#6bbdd3', '◆', 'COLLECT $100');
      card(0, 304, 'TITLE DEED', '#cf4251', '⌂', 'RENT  $22  •  HOUSE  $150');
      const vals = [1, 5, 10, 20, 50, 100, 500];
      const cols = ['#e8e3ce','#eec1ad','#e9d893','#b8d9b9','#a6d6e6','#e6c7d4','#e4c99e'];
      vals.forEach(function (v, i) {
        const x = (i % 4) * 256, y = 590 + Math.floor(i / 4) * 160;
        ctx.fillStyle = cols[i]; ctx.fillRect(x, y, 246, 150);
        ctx.strokeStyle = '#345a42'; ctx.lineWidth = 4; ctx.strokeRect(x + 7, y + 7, 232, 136);
        ctx.lineWidth = 2; ctx.strokeRect(x + 13, y + 13, 220, 124);
        ctx.beginPath(); ctx.ellipse(x + 123, y + 76, 37, 48, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#345a42'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = 'bold 23px Georgia'; ctx.fillText('$' + v, x + 35, y + 32); ctx.fillText('$' + v, x + 210, y + 118);
        ctx.font = 'bold 16px Arial'; ctx.fillText('MONOPOLY', x + 123, y + 25);
        ctx.font = 'bold 23px Georgia'; ctx.fillText('M', x + 123, y + 76);
        ctx.font = 'bold 14px Arial'; ctx.fillText('PLAY MONEY', x + 123, y + 128);
      });
      ctx.fillStyle = '#fff3c6'; ctx.fillRect(768, 304, 240, 240);
      ctx.strokeStyle = '#b53b32'; ctx.lineWidth = 8; ctx.strokeRect(780, 316, 216, 216);
      ctx.fillStyle = '#b53b32'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 24px Arial'; ctx.fillText('PRICE', 888, 361);
      ctx.font = 'bold 62px Arial'; ctx.fillText('$200', 888, 425);
      ctx.font = 'bold 18px Arial'; ctx.fillText('MARKET', 888, 488);
    });
    toyMaterial = new THREE.MeshToonMaterial({ map: tex, color: 0xffffff, vertexColors: true, gradientMap: ENGINE.toonRamp() });
    return toyMaterial;
  }

  // Bake individual primitive transforms and paint colours together. The tiny
  // white atlas patch serves as untextured paint for every solid component.
  function toyMesh(parts) {
    const positions = [], normals = [], uvs = [], colors = [];
    parts.forEach(function (p) {
      let geo = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
      const transform = new THREE.Object3D();
      transform.position.set(p.x || 0, p.y || 0, p.z || 0);
      transform.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0);
      transform.updateMatrix();
      geo.applyMatrix4(transform.matrix);
      const pos = geo.attributes.position, normal = geo.attributes.normal, uv = geo.attributes.uv;
      const col = new THREE.Color(p.color === undefined ? 0xffffff : p.color);
      for (let i = 0; i < pos.count; i++) {
        positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
        normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
        colors.push(col.r, col.g, col.b);
        if (p.rect && uv) {
          uvs.push((p.rect[0] + uv.getX(i) * p.rect[2]) / 1024,
            1 - (p.rect[1] + (1 - uv.getY(i)) * p.rect[3]) / 1024);
        } else uvs.push(0.004, 0.996);
      }
      geo.dispose();
      p.geo.dispose();
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeBoundingSphere();
    return geo;
  }
  function box(w, h, d, x, y, z, color) {
    return { geo: new THREE.BoxGeometry(w, h, d), x: x, y: y, z: z, color: color };
  }
  function roof(w, d, base, peak, color) {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, base); s.lineTo(w / 2, base); s.lineTo(0, peak); s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 2, curveSegments: 1 });
    return { geo: geo, z: -d / 2, color: color };
  }
  function paintedPlane(w, h, x, y, z, rect) {
    return { geo: new THREE.PlaneGeometry(w, h), x: x, y: y, z: z, rx: -Math.PI / 2, rect: rect };
  }
  function house(color, scale) {
    const key = 'house' + color;
    if (!toyGeometries[key]) {
      const p = [
        { geo: slabGeometry(0.48, 0.48, 0, 0.42, 0.025, 0.035, 2), color: color },
        roof(0.59, 0.56, 0.42, 0.67, 0xa5272c),
        box(0.09, 0.19, 0.10, 0.15, 0.62, -0.10, 0x7d2725),
        box(0.10, 0.025, 0.11, 0.15, 0.72, -0.10, 0xe78a68),
        box(0.12, 0.22, 0.018, 0, 0.12, 0.248, 0x54362a),
        box(0.11, 0.12, 0.014, -0.15, 0.26, 0.248, 0x284b49),
        box(0.075, 0.085, 0.016, -0.15, 0.26, 0.258, 0xa8e0d7),
        box(0.11, 0.12, 0.014, 0.15, 0.26, 0.248, 0x284b49),
        box(0.075, 0.085, 0.016, 0.15, 0.26, 0.258, 0xa8e0d7),
        box(0.40, 0.018, 0.018, 0, 0.39, 0.251, 0x99d796),
        // Moulded doorstep and a tiny brass knob are baked into the shared mesh.
        box(0.16, 0.025, 0.065, 0, 0.025, 0.28, 0xc9aa7a),
        { geo: new THREE.SphereGeometry(0.018, 8, 6), x: 0.032, y: 0.12, z: 0.264, color: 0xf1cb67 }
      ];
      toyGeometries[key] = toyMesh(p);
    }
    const g = new THREE.Group();
    const m = new THREE.Mesh(toyGeometries[key], toys());
    m.scale.setScalar(scale || 1); m.castShadow = true; m.receiveShadow = true;
    g.add(m); return g;
  }

  function hotel() {
    const g = new THREE.Group();
    if (!toyGeometries.hotel) {
      const p = [
        { geo: slabGeometry(1.02, 0.76, 0, 0.72, 0.035, 0.045, 2), color: 0xdc3a34 },
        roof(1.16, 0.86, 0.72, 1.02, 0x86252b),
        box(0.13, 0.22, 0.13, 0.33, 0.92, -0.18, 0x6e2625),
        box(0.9, 0.035, 0.025, 0, 0.68, 0.39, 0xffa575),
        box(0.17, 0.25, 0.025, 0, 0.13, 0.39, 0x53372b),
        box(0.25, 0.03, 0.08, 0, 0.025, 0.42, 0xc9aa7a),
        box(0.32, 0.08, 0.025, 0, 0.34, 0.4, 0xffd278)
      ];
      [-0.32, 0, 0.32].forEach(function (x) {
        [0.27, 0.51].forEach(function (y) {
          if (x === 0 && y === 0.27) return;
          p.push(box(0.17, 0.17, 0.018, x, y, 0.389, 0x61252a));
          p.push(box(0.12, 0.12, 0.018, x, y, 0.401, 0xffe5a1));
        });
      });
      toyGeometries.hotel = toyMesh(p);
    }
    const m = new THREE.Mesh(toyGeometries.hotel, toys());
    m.castShadow = true; m.receiveShadow = true; g.add(m);
    return g;
  }

  function dicePips(n) {
    return ENGINE.canvasTexture(128, 128, function (ctx, W, H) {
      ctx.fillStyle = '#fdfbf2';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(0,0,0,0.12)';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, W - 6, H - 6);
      const p = 0.24, c = W * 0.5;
      const pts = {
        1: [[c, c]],
        2: [[c - W * p / 2, c - W * p], [c + W * p / 2, c + W * p]],
        3: [[c - W * p / 2, c - W * p], [c, c], [c + W * p / 2, c + W * p]],
        4: [[c - W * p / 2, c - W * p / 2], [c + W * p / 2, c - W * p / 2],
            [c - W * p / 2, c + W * p / 2], [c + W * p / 2, c + W * p / 2]],
        5: [[c - W * p / 2, c - W * p / 2], [c + W * p / 2, c - W * p / 2], [c, c],
            [c - W * p / 2, c + W * p / 2], [c + W * p / 2, c + W * p / 2]],
        6: [[c - W * p / 2, c - W * p], [c + W * p / 2, c - W * p],
            [c - W * p / 2, c], [c + W * p / 2, c],
            [c - W * p / 2, c + W * p], [c + W * p / 2, c + W * p]]
      };
      ctx.fillStyle = '#1b1b1b';
      pts[n].forEach(function (q) {
        ctx.beginPath();
        ctx.arc(q[0], q[1], W * 0.065, 0, Math.PI * 2);
        ctx.fill();
      });
    });
  }

  function die(size) {
    const s = size || 1;
    const mats = [1, 2, 3, 4, 5, 6].map(function (n) {
      return new THREE.MeshToonMaterial({ map: dicePips(n), gradientMap: ENGINE.toonRamp() });
    });
    const m = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), mats);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  function moneyStack(h) {
    const g = new THREE.Group();
    const n = h || 5;
    const R = rng(77);
    const p = [];
    for (let i = 0; i < n; i++) {
      const x = (R() - 0.5) * 0.08, z = (R() - 0.5) * 0.05;
      const y = i * 0.035 + 0.018, j = i % 7;
      p.push(box(0.9, 0.03, 0.55, x, y, z, 0xe4d9ba));
      p.push(paintedPlane(0.89, 0.54, x, y + 0.016, z,
        [(j % 4) * 256 + 1, 591 + Math.floor(j / 4) * 160, 244, 148]));
    }
    // The small loose price tag is part of cash, so existing beat choreography
    // reveals it without introducing or changing any public prop name.
    p.push(box(0.52, 0.028, 0.52, 0.67, 0.02, 0.05, 0xd8b986));
    p.push(paintedPlane(0.50, 0.50, 0.67, 0.036, 0.05, [769, 305, 238, 238]));
    const m = new THREE.Mesh(toyMesh(p), toys());
    m.castShadow = true; m.receiveShadow = true; g.add(m);
    return g;
  }

  function pipeRun(len) {
    const g = new THREE.Group();
    const l = len || 3;
    const p = [
      { geo: new THREE.CylinderGeometry(0.20, 0.20, l, 12), y: 0.22, rz: Math.PI / 2, color: 0x87b4c2 },
      box(l * 0.82, 0.04, 0.035, 0, 0.38, 0.11, 0xd8f2ed),
      { geo: new THREE.CylinderGeometry(0.14, 0.14, 0.52, 12), x: 0.35, y: 0.48, color: 0x719aa9 },
      { geo: new THREE.CylinderGeometry(0.23, 0.23, 0.08, 12), x: 0.35, y: 0.73, color: 0x3d6c7d },
      { geo: new THREE.TorusGeometry(0.24, 0.045, 6, 12), x: 0.35, y: 0.86, rx: Math.PI / 2, color: 0xd54a3b },
      box(0.42, 0.045, 0.045, 0.35, 0.86, 0, 0xf78165),
      box(0.045, 0.045, 0.42, 0.35, 0.86, 0, 0xf78165)
    ];
    for (let i = -1; i <= 1; i++) {
      p.push({ geo: new THREE.CylinderGeometry(0.25, 0.25, 0.12, 12), x: i * l * 0.3, y: 0.22, rz: Math.PI / 2, color: 0x527c8b });
    }
    const m = new THREE.Mesh(toyMesh(p), toys());
    m.castShadow = true; m.receiveShadow = true; g.add(m);
    return g;
  }

  // simple placeholder token, used only if js/pieces.js is absent
  function token(color) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.1, 20), ENGINE.toon(color));
    base.position.y = 0.05;
    base.castShadow = true;
    g.add(base);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, 0.42, 20), ENGINE.toon(color));
    torso.position.y = 0.31;
    torso.castShadow = true;
    g.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 20, 16), ENGINE.toon(0xf3c9a6));
    head.position.y = 0.68;
    head.castShadow = true;
    g.add(head);
    return g;
  }

  /* ---------------- desk + board shell ---------------- */
  function walnutTexture() {
    const tex = ENGINE.canvasTexture(1024, 1024, function (ctx, W, H) {
      const R = rng(4242);
      const base = ctx.createLinearGradient(0, 0, 0, H);
      base.addColorStop(0, '#b07c46');
      base.addColorStop(0.5, '#c08a4e');
      base.addColorStop(1, '#b07c46');
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, W, H);

      // broad colour bands running along the grain
      for (let i = 0; i < 18; i++) {
        const y = R() * H, h = 20 + R() * 90;
        ctx.fillStyle = R() > 0.5
          ? 'rgba(214,166,104,' + (0.08 + R() * 0.12).toFixed(3) + ')'
          : 'rgba(96,60,30,' + (0.06 + R() * 0.10).toFixed(3) + ')';
        for (let o = -H; o <= H; o += H) ctx.fillRect(0, y + o, W, h);
      }

      // long wavy grain lines (seamless in x: each ends where it starts)
      function grainLine(y, amp, lw, style) {
        ctx.strokeStyle = style;
        ctx.lineWidth = lw;
        const ph = R() * Math.PI * 2, f = 1 + Math.floor(R() * 3);
        for (let o = -H; o <= H; o += H) {
          ctx.beginPath();
          for (let x = 0; x <= W; x += 16) {
            const yy = y + o + Math.sin((x / W) * Math.PI * 2 * f + ph) * amp;
            if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
          }
          ctx.stroke();
        }
      }
      for (let i = 0; i < 150; i++) {
        grainLine(R() * H, 3 + R() * 10, 0.8 + R() * 2.6,
          'rgba(96,58,28,' + (0.10 + R() * 0.20).toFixed(3) + ')');
      }
      for (let i = 0; i < 70; i++) {
        grainLine(R() * H, 3 + R() * 10, 1 + R() * 3,
          'rgba(240,198,138,' + (0.08 + R() * 0.14).toFixed(3) + ')');
      }

      // cathedral figure: nested arches
      for (let k = 0; k < 4; k++) {
        const cx = R() * W, cy = R() * H, n = 6 + Math.floor(R() * 6);
        for (let j = 0; j < n; j++) {
          ctx.strokeStyle = 'rgba(40,18,6,' + (0.1 + R() * 0.12).toFixed(3) + ')';
          ctx.lineWidth = 1 + R() * 2;
          ctx.beginPath();
          ctx.ellipse(cx, cy, 60 + j * 22, 10 + j * 7, 0, Math.PI * 0.05, Math.PI * 0.95);
          ctx.stroke();
        }
      }

      // pores
      for (let i = 0; i < 2600; i++) {
        ctx.fillStyle = 'rgba(25,10,3,' + (0.12 + R() * 0.25).toFixed(3) + ')';
        ctx.fillRect(R() * W, R() * H, 3 + R() * 7, 2);
      }
    });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  function contactShadowTexture() {
    return ENGINE.canvasTexture(256, 256, function (ctx, W, H) {
      ctx.clearRect(0, 0, W, H);
      // a soft rounded square, drawn off-canvas so only its blurred shadow lands
      const s = W * 0.74;
      ctx.save();
      ctx.shadowColor = 'rgba(8,4,2,0.95)';
      ctx.shadowBlur = W * 0.09;
      ctx.shadowOffsetX = 4000;
      ctx.fillStyle = '#000';
      rrPath(ctx, (W - s) / 2 - 4000, (H - s) / 2, s, s, W * 0.04);
      ctx.fill();
      ctx.restore();
      // tighter, darker core right at the foot of the board
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = W * 0.025;
      ctx.shadowOffsetX = 4000;
      const s2 = W * 0.73;
      rrPath(ctx, (W - s2) / 2 - 4000, (H - s2) / 2, s2, s2, W * 0.03);
      ctx.fill();
      ctx.restore();
    });
  }

  function fieldTexture() {
    return ENGINE.canvasTexture(1024, 1024, function (ctx, W, H) {
      const R = rng(31337);
      ctx.fillStyle = '#e7efd9';            // same base as BRANDING's field
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 3000; i++) {
        ctx.fillStyle = 'rgba(120,130,90,' + (R() * 0.05).toFixed(3) + ')';
        ctx.fillRect(R() * W, R() * H, 2, 2);
      }
      // engraved double border: dark cut with a lit lip just inside
      [[18, 5], [44, 2]].forEach(function (b) {
        ctx.strokeStyle = 'rgba(30,40,24,0.45)';
        ctx.lineWidth = b[1];
        ctx.strokeRect(b[0], b[0], W - b[0] * 2, H - b[0] * 2);
        ctx.strokeStyle = 'rgba(255,255,245,0.6)';
        ctx.lineWidth = Math.max(1, b[1] * 0.5);
        ctx.strokeRect(b[0] + b[1], b[0] + b[1], W - (b[0] + b[1]) * 2, H - (b[0] + b[1]) * 2);
      });
      const v = ctx.createRadialGradient(W / 2, H / 2, W * 0.2, W / 2, H / 2, W * 0.72);
      v.addColorStop(0, 'rgba(90,80,40,0)');
      v.addColorStop(1, 'rgba(90,80,40,0.14)');
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, W, H);
    });
  }

  /* ---------------- build ---------------- */
  WORLD.build = function (scene) {
    const root = new THREE.Group();
    root.name = 'world';
    scene.add(root);

    /* ---- the walnut desk ----
       A wide plane whose vertex colours fall off away from the board, so the
       tabletop glows around the board and sinks into warm darkness with no
       visible far edge, whatever the mood. */
    const grain = walnutTexture();
    // A finite tabletop: past this edge the room floor and its furniture show.
    const DESK_SIZE = 64;
    grain.repeat.set(DESK_SIZE / 34, DESK_SIZE / 34);
    const deskGeo = new THREE.PlaneGeometry(DESK_SIZE, DESK_SIZE, 64, 64);
    deskGeo.rotateX(-Math.PI / 2);
    (function () {
      const p = deskGeo.attributes.position;
      const cols = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const ax = Math.max(0, Math.abs(p.getX(i)) - 12);
        const az = Math.max(0, Math.abs(p.getZ(i)) - 12);
        const dd = Math.sqrt(ax * ax + az * az);
        const k = 0.09 + 0.91 * Math.exp(-(dd / 13) * (dd / 13));
        cols[i * 3] = cols[i * 3 + 1] = cols[i * 3 + 2] = k;
      }
      deskGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    })();
    const table = new THREE.Mesh(
      deskGeo,
      // Low, broad specular: a tight highlight sparkles on fine grain at grazing angles.
      new THREE.MeshPhongMaterial({ map: grain, vertexColors: true, shininess: 18, specular: 0x1c140c })
    );
    table.position.y = DESK_Y;
    table.receiveShadow = true;
    table.name = 'desk';
    root.add(table);

    // soft contact shadow pooled under the board
    const contact = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: contactShadowTexture(), transparent: true, depthWrite: false, opacity: 0.9 })
    );
    contact.rotation.x = -Math.PI / 2;
    const cs = (HALF + FRAME_OUT) * 2 / 0.74;
    contact.scale.set(cs, cs, 1);
    contact.position.y = DESK_Y + 0.006;
    contact.renderOrder = 1;
    root.add(contact);

    /* ---- desk props: the world outside the board is a real tabletop ---- */
    const desk = new THREE.Group();
    root.add(desk);

    const mugMat = new THREE.MeshPhongMaterial({ color: 0xf2ede1, shininess: 70, specular: 0x444444 });
    const mug = new THREE.Group();
    const cupBody = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.9, 1.9, 24), mugMat);
    cupBody.castShadow = true;
    cupBody.receiveShadow = true;
    mug.add(cupBody);
    const coffee = new THREE.Mesh(new THREE.CylinderGeometry(0.93, 0.93, 0.06, 24), ENGINE.toon(0x2a1508));
    coffee.position.y = 0.9;
    mug.add(coffee);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.14, 10, 20, Math.PI * 1.35), mugMat);
    handle.position.set(1.0, 0.1, 0);
    handle.rotation.y = Math.PI / 2;
    mug.add(handle);
    mug.position.set(-19.5, DESK_Y + 0.95, 15.5);
    desk.add(mug);

    const pencil = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 9, 6), ENGINE.toon(0xe8b21a));
    shaft.rotation.z = Math.PI / 2;
    shaft.castShadow = true;
    pencil.add(shaft);
    const lead = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.75, 6), ENGINE.toon(0x2a2a2a));
    lead.position.x = 4.85;
    lead.rotation.z = -Math.PI / 2;
    pencil.add(lead);
    // A ferrule and eraser finish the opposite end of the hexagonal pencil.
    const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.56, 12),
      new THREE.MeshPhongMaterial({ color: 0xb8aaa0, shininess: 75, specular: 0x777777 }));
    ferrule.rotation.z = Math.PI / 2;
    ferrule.position.x = -4.72;
    pencil.add(ferrule);
    const eraser = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.34, 12), ENGINE.toon(0xd98783));
    eraser.rotation.z = Math.PI / 2;
    eraser.position.x = -5.17;
    pencil.add(eraser);
    pencil.position.set(17.5, DESK_Y + 0.22, -16.5);
    pencil.rotation.y = 0.6;
    desk.add(pencil);

    const coinMat = new THREE.MeshPhongMaterial({ color: 0xd9b54a, shininess: 90, specular: 0x8a6a2a });
    const coinRimGeo = new THREE.TorusGeometry(0.43, 0.018, 5, 24);
    const coinRimMat = new THREE.MeshPhongMaterial({ color: 0xf4d46b, shininess: 80 });
    [[-16.5, 18.5], [-15.2, 19.6], [-17.4, 20.2], [19.0, 17.6]].forEach(function (p, i) {
      const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.12, 20), coinMat);
      coin.position.set(p[0], DESK_Y + 0.06, p[1]);
      coin.rotation.y = i * 1.3;
      coin.castShadow = true;
      const rim = new THREE.Mesh(coinRimGeo, coinRimMat);
      rim.rotation.x = -Math.PI / 2;
      rim.position.y = 0.065;
      coin.add(rim);
      desk.add(coin);
    });

    /* a kid's score pad beside the pencil: a thick stack of ruled sheets with
       pencilled tallies, so it reads as an object, not a flat grey card.
       Rules are 4 px (they survive mipmapping), the paper is warm white. */
    const sheetTex = ENGINE.canvasTexture(1024, 1024, function (ctx, W, H) {
      ctx.fillStyle = '#fbf6e9';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#d8262c';
      ctx.fillRect(0, 0, W, 120);
      ctx.fillStyle = '#fff6e3';
      ctx.font = '900 78px "Arial Black", Impact, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('SCORE PAD', W / 2, 64);
      ctx.fillStyle = 'rgba(70,110,170,0.45)';
      for (let y = 200; y < H - 20; y += 64) ctx.fillRect(40, y, W - 80, 4);
      ctx.fillStyle = 'rgba(216,38,44,0.55)';
      ctx.fillRect(170, 130, 5, H - 150);
      ctx.fillRect(600, 130, 4, H - 150);
      // pencilled names and running totals (grey graphite, loose hand)
      ctx.fillStyle = 'rgba(60,58,62,0.82)';
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.font = 'italic 600 44px "Segoe Print", "Comic Sans MS", cursive';
      const rows = [['Hat', '1500'], ['Boot', '1320'], ['Dog', '1710'], ['Car', '960'], ['Ship', '1185'], ['Thimble', '1450']];
      rows.forEach(function (r, i) {
        const y = 250 + i * 128;
        ctx.fillText(r[0], 200, y);
        ctx.fillText('$' + r[1], 630, y);
        ctx.fillText(String(i + 1), 80, y);
      });
      ctx.strokeStyle = 'rgba(60,58,62,0.7)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(620, 668); ctx.lineTo(820, 640); ctx.stroke();   // a crossed-out sum
    });
    const padEdge = new THREE.MeshLambertMaterial({ color: 0xeee6d2 });
    const padTop = new THREE.MeshLambertMaterial({ map: sheetTex, color: 0xffffff });
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(7, 0.16, 9.5),
      [padEdge, padEdge, padTop, padEdge, padEdge, padEdge]);
    sheet.rotation.y = 0.5;
    sheet.position.set(21.5, DESK_Y + 0.08, -11);
    sheet.receiveShadow = true;
    sheet.castShadow = true;
    sheet.name = 'scorePad';
    desk.add(sheet);
    // a loose top sheet, curling a hair off the pad
    const loose = new THREE.Mesh(new THREE.BoxGeometry(6.9, 0.03, 9.4), [padEdge, padEdge, padTop, padEdge, padEdge, padEdge]);
    loose.position.set(0.35, 0.1, -0.2);
    loose.rotation.set(0.01, 0.06, -0.012);
    loose.receiveShadow = true;
    sheet.add(loose);

    /* ---- the mounted board: moulded, lacquered edge with baked AO ---- */
    const grooveC = lin(C.groove), creamC = lin(C.cream), goldC = lin(C.gold);
    const red = new THREE.Color(C.edge);
    function redK(k) { return [red.r * k, red.g * k, red.b * k]; }
    const prof = [
      { o: -0.5, y: DECK_Y, c: grooveC },
      { o: -0.03, y: DECK_Y, c: grooveC },
      { o: -0.03, y: DECK_Y, c: creamC },
      { o: 0.42, y: DECK_Y, c: creamC },
      { o: 0.42, y: DECK_Y, c: goldC },
      { o: 0.49, y: DECK_Y, c: goldC },
      { o: 0.49, y: DECK_Y, c: creamC },
      { o: 0.62, y: DECK_Y, c: creamC },
      { o: 0.62, y: DECK_Y, c: redK(1.25) }
    ];
    // rounded top bevel into the painted side
    const br = FRAME_OUT - 0.62;
    for (let s = 1; s <= 4; s++) {
      const a = Math.PI / 2 - (s / 4) * Math.PI / 2;
      prof.push({ o: 0.62 + Math.cos(a) * br, y: DECK_Y - br + Math.sin(a) * br, c: redK(1.2 - s * 0.05) });
    }
    prof.push(
      { o: FRAME_OUT, y: -0.4, c: redK(0.82) },
      { o: FRAME_OUT, y: -0.7, c: redK(0.5) },
      { o: FRAME_OUT - 0.03, y: -0.77, c: redK(0.36) },
      { o: FRAME_OUT - 0.08, y: -0.8, c: redK(0.26) },
      { o: FRAME_OUT - 0.16, y: -0.8, c: lin(0x120c08) },
      { o: FRAME_OUT - 0.16, y: DESK_Y, c: lin(0x0c0805) },
      { o: -0.5, y: DESK_Y, c: lin(0x0c0805) }
    );
    const frame = new THREE.Mesh(
      sweepFrame(HALF, 0.55, 6, prof),
      new THREE.MeshPhongMaterial({ color: 0xffffff, vertexColors: true, shininess: 64, specular: 0x3a3230 })
    );
    frame.castShadow = true;
    frame.receiveShadow = true;
    frame.name = 'boardFrame';
    root.add(frame);

    // Tiny brass upholstery pins on the vertical skirt, well below the playing
    // surface. A shared geometry/material keeps all four edges inexpensive.
    const pinGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.035, 12);
    const pinMat = new THREE.MeshPhongMaterial({ color: 0xd9b65a, shininess: 85, specular: 0x786333 });
    const pins = new THREE.Group();
    pins.name = 'framePins';
    [-10.7, -7.1, -3.55, 0, 3.55, 7.1, 10.7].forEach(function (offset) {
      for (let side = 0; side < 4; side++) {
        const pin = new THREE.Mesh(pinGeo, pinMat);
        const sign = side % 2 ? -1 : 1;
        if (side < 2) {
          pin.position.set(offset, -0.43, sign * (HALF + FRAME_OUT + 0.008));
          pin.rotation.x = Math.PI / 2;
        } else {
          pin.position.set(sign * (HALF + FRAME_OUT + 0.008), -0.43, offset);
          pin.rotation.z = Math.PI / 2;
        }
        pins.add(pin);
      }
    });
    root.add(pins);

    // dark deck under the tiles: shows through as the printed grid lines
    const deckSize = (HALF - 0.45) * 2;
    const deck = new THREE.Mesh(new THREE.PlaneGeometry(deckSize, deckSize),
      new THREE.MeshLambertMaterial({ color: C.groove }));
    deck.rotation.x = -Math.PI / 2;
    deck.position.y = DECK_Y - 0.002;
    deck.receiveShadow = true;
    root.add(deck);

    // WORLD's own decorative field (BRANDING lays its field + plate above it).
    // When BRANDING is loaded this mirrors its field art and finish exactly, so
    // wherever BRANDING's depth-biased field yields at grazing angles nothing
    // seams; adoptBranding() then lights both together.
    let brandFieldTex = null;
    if (window.BRANDING && typeof BRANDING.fieldTexture === 'function') {
      try { brandFieldTex = BRANDING.fieldTexture(); } catch (e) { brandFieldTex = null; }
    }
    const fieldSize = brandFieldTex ? (INSET + 0.02) * 2 : INSET * 2;
    const field = new THREE.Mesh(new THREE.PlaneGeometry(fieldSize, fieldSize),
      brandFieldTex
        ? new THREE.MeshBasicMaterial({ map: brandFieldTex, toneMapped: false })
        : new THREE.MeshPhongMaterial({ map: fieldTexture(), color: 0xf4f1e6, shininess: 22, specular: 0x1c1c18 }));
    field.rotation.x = -Math.PI / 2;
    field.position.y = FIELD_Y;
    field.receiveShadow = true;
    field.name = 'worldField';
    root.add(field);

    /* ---- tiles ---- */
    const tiles = [];
    const tileGroup = new THREE.Group();
    tileGroup.name = 'tiles';
    root.add(tileGroup);

    const slabMat = new THREE.MeshPhongMaterial({ color: 0xe6d6ae, shininess: 24, specular: 0x24201a });
    const geoCache = {};
    function cached(key, make) {
      if (!geoCache[key]) geoCache[key] = make();
      return geoCache[key];
    }

    // enamel sheen for the colour inlays: bright lip at the outer edge, deeper toward the name
    const sheenTex = ENGINE.canvasTexture(64, 256, function (ctx, W, H) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.1, '#f4f4f4');
      g.addColorStop(0.16, '#ffffff');
      g.addColorStop(0.5, '#e2e2e2');
      g.addColorStop(1, '#b8b8b8');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    });
    const inlayMats = {};
    Object.keys(GROUPS).forEach(function (k) {
      inlayMats[k] = new THREE.MeshPhongMaterial({
        color: GROUPS[k], map: sheenTex, shininess: 80, specular: 0x4a4a4a
      });
    });

    TILES.forEach(function (tile, i) {
      const lay = tileAt(i);
      const g = new THREE.Group();
      const corner = i % 10 === 0;
      const w = lay.w, d = lay.d;
      const fw = w - GAP - 2 * BEV, fd = d - GAP - 2 * BEV;   // flat top / printed face

      const slab = new THREE.Mesh(
        cached('slab' + (corner ? 'C' : 'E'), function () {
          return slabGeometry(fw, fd, DECK_Y, TILE_TOP, BEV, 0.06, 3);
        }),
        slabMat
      );
      slab.castShadow = true;
      slab.receiveShadow = true;
      g.add(slab);

      const tex = corner ? cornerTexture(tile, i) : tileTexture(tile, i, fw, fd);
      const face = new THREE.Mesh(
        cached('face' + (corner ? 'C' : 'E'), function () {
          return new THREE.PlaneGeometry(fw, fd);
        }),
        new THREE.MeshPhongMaterial({ map: tex, shininess: 30, specular: 0x24221d })
      );
      face.rotation.x = -Math.PI / 2;
      face.position.y = FACE_Y;
      face.receiveShadow = true;
      g.add(face);

      if (tile.g) {
        // raised enamel colour band on the outer edge (outer = local -z)
        const ib = 0.02;
        const inlay = new THREE.Mesh(
          cached('inlay', function () {
            return slabGeometry(fw - 2 * BAND_M - 2 * ib, BAND_D - 2 * ib,
              FACE_Y - 0.004, FACE_Y + 0.034, ib, 0.03, 2);
          }),
          inlayMats[tile.g]
        );
        inlay.position.z = -fd / 2 + BAND_M + BAND_D / 2;
        inlay.receiveShadow = true;
        g.add(inlay);
      }

      const pw = fw + 0.6, pd = fd + 0.6;
      const ringTex = cached('ringTex' + (corner ? 'C' : 'E'), function () {
        return ringTexture(fw, fd, pw, pd);
      });
      const ring = new THREE.Mesh(
        cached('ring' + (corner ? 'C' : 'E'), function () {
          return new THREE.PlaneGeometry(pw, pd);
        }),
        new THREE.MeshBasicMaterial({
          map: ringTex, color: 0xffd75e, transparent: true, opacity: 0,
          depthWrite: false, blending: THREE.AdditiveBlending
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = FACE_Y + 0.004;
      ring.renderOrder = 2;
      ring.visible = false;
      g.add(ring);

      g.position.set(lay.pos[0], 0, lay.pos[1]);
      g.rotation.y = lay.rotY;
      g.userData = {
        index: i,
        tile: tile,
        w: w,
        d: d,
        centre: new THREE.Vector3(lay.pos[0], 0, lay.pos[1]),
        rotY: lay.rotY,
        ring: ring,
        face: face
      };

      tileGroup.add(g);
      tiles.push(g);
    });

    /* ---- props ---- */
    const props = new THREE.Group();
    root.add(props);
    const named = {};
    const COLORS = [0xd8262c, 0x1b63b5, 0x1fa85c, 0xf5a91f, 0x8e44ad, 0x17a2b8];

    function addProp(name, obj) {
      obj.userData.propName = name;
      props.add(obj);
      named[name] = obj;
      return obj;
    }

    /* placeholder players (replaced by PIECES when that file is present) */
    const playerGroup = new THREE.Group();
    COLORS.forEach(function (c, i) {
      const tk = token(c);
      tk.position.set(11.65 + i * 0.42 - 1.0, TOP_Y, 10.3 - (i % 2) * 0.5);
      tk.userData.phase = i * 0.9;
      playerGroup.add(tk);
    });
    addProp('players', playerGroup);

    // Keep scenery on the centre field, outside the swept token corridor.
    // The longest pieces can rotate and lean during a hop; tile-centre-only
    // clearance is not sufficient, especially across the corners.
    const PROP_Y = 0.055;
    const d1 = die(1.1);
    d1.position.set(6.4, PROP_Y + 0.55, 6.8);
    d1.rotation.set(0.2, 0.6, 0.15);
    addProp('die1', d1);

    const d2 = die(1.1);
    d2.position.set(6.85, PROP_Y + 0.55, 5.3);
    d2.rotation.set(-0.1, 1.2, 0.3);
    addProp('die2', d2);

    const cash = moneyStack(9);
    cash.position.set(6.7, PROP_Y, 7.0);
    cash.rotation.y = 0.4;
    addProp('cash', cash);

    // builds on the brown group
    [[1, 0], [1, 1], [3, 0], [3, 1]].forEach(function (pair) {
      const e = tileAt(pair[0]);
      const hs = house(0x2f8f4e, 1);
      hs.position.set(Math.min(e.pos[0], 7.1) + (pair[1] ? 0.4 : -0.4), PROP_Y, 7.5);
      hs.rotation.y = Math.PI;
      addProp('house' + pair[0] + pair[1], hs);
    });

    const ht = hotel();
    const bw = tileAt(39);
    ht.position.set(7.4, PROP_Y, Math.max(bw.pos[1] - 0.2, -7.2));
    ht.rotation.y = RIGHT;
    addProp('hotel', ht);

    const ww = tileAt(28);
    const pipes = pipeRun(3.4);
    // app.js animates the group's y to TOP_Y; offset its mesh instead so the
    // pipe rests on the lower centre field without changing that choreography.
    pipes.children[0].position.y = PROP_Y - TOP_Y;
    pipes.position.set(ww.pos[0], TOP_Y, -7.5);
    addProp('pipes', pipes);

    [7, 22, 36].forEach(function (idx, k) {
      const e = tileAt(idx);
      const card = new THREE.Group();
      const rects = [[1, 25, 478, 258], [513, 25, 478, 258], [1, 305, 478, 258]];
      const cardGeo = toyMesh([
        box(1.0, 0.04, 0.68, 0, 0, 0, 0xe5d4b1),
        paintedPlane(0.98, 0.66, 0, 0.021, 0, rects[k])
      ]);
      const face = new THREE.Mesh(cardGeo, toys());
      face.castShadow = true; face.receiveShadow = true;
      card.add(face);
      card.position.set(
        Math.max(-7.2, Math.min(7.2, e.pos[0])),
        PROP_Y + 0.02,
        Math.max(-7.2, Math.min(7.2, e.pos[1]))
      );
      card.rotation.y = 0;
      addProp('card' + k, card);
    });

    WORLD.root = root;
    WORLD.tiles = tiles;
    WORLD.props = props;
    WORLD.named = named;
    WORLD.players = playerGroup;
    WORLD.colors = COLORS;
    WORLD.const = { L, CW, EDGE, RING, INSET, TOP_Y, HALF };
    WORLD.dims = { DECK_Y, FIELD_Y, TILE_TOP, FACE_Y, DESK_Y, FRAME_OUT, BOARD_HALF: HALF + FRAME_OUT };
    WORLD.C = C;
    WORLD.GROUPS = GROUPS;
    WORLD.TILES = TILES;
    WORLD.house = house;
    WORLD.hotel = hotel;
    WORLD.die = die;
    WORLD.moneyStack = moneyStack;
    WORLD.desk = table;
    WORLD.frame = frame;
    WORLD.field = field;

    // Opt-in: BRANDING lays an unlit, un-tone-mapped centre field over WORLD's
    // field, which flattens the middle of every shot and ignores the moods.
    // Call once after BRANDING.build: WORLD.adoptBranding(brand.group).
    // It re-materials only that field (same artwork, now lit, shadowed and
    // tone-mapped like the rest of the board).
    WORLD.adoptBranding = function (brandGroup) {
      const grp = brandGroup || (window.BRANDING && BRANDING.group);
      if (!grp || !grp.getObjectByName) return false;
      const bf = grp.getObjectByName('centreField');
      if (!bf || !bf.material) return false;
      const oldMat = bf.material;
      bf.material = new THREE.MeshPhongMaterial({
        map: oldMat.map, color: 0xf4f1e6, shininess: 22, specular: 0x1c1c18,
        // keep BRANDING's depth bias so paper props above it never z-fight
        polygonOffset: !!oldMat.polygonOffset,
        polygonOffsetFactor: oldMat.polygonOffsetFactor || 0,
        polygonOffsetUnits: oldMat.polygonOffsetUnits || 0
      });
      bf.receiveShadow = true;
      if (oldMat.dispose) oldMat.dispose();
      // WORLD's field stays underneath on purpose: at grazing angles the
      // polygon offset lets it show through, so it gets the same lit finish.
      if (!field.material.isMeshPhongMaterial) {
        const fm = field.material;
        field.material = new THREE.MeshPhongMaterial({
          map: fm.map, color: 0xf4f1e6, shininess: 22, specular: 0x1c1c18
        });
        fm.dispose();
      }
      return true;
    };

    WORLD.hideAllProps = function () {
      Object.keys(named).forEach(function (k) { named[k].visible = false; });
    };

    WORLD.showProps = function (list) {
      WORLD.hideAllProps();
      (list || []).forEach(function (k) { if (named[k]) named[k].visible = true; });
    };

    WORLD.highlight = function (index, strength) {
      tiles.forEach(function (t) {
        const on = t.userData.index === index;
        const ring = t.userData.ring;
        ring.material.opacity = on ? (strength === undefined ? 0.55 : strength) : 0;
        ring.visible = on && ring.material.opacity > 0;
      });
    };

    WORLD.pulse = function (t) {
      if (ENGINE.reduce) return;                 // reduced motion: steady highlight
      tiles.forEach(function (tile) {
        const ring = tile.userData.ring;
        if (ring.material.opacity > 0.01) {
          ring.material.opacity = 0.42 + Math.sin(t * 2.4 + tile.userData.index) * 0.14;
        }
      });
    };

    WORLD.hideAllProps();
    return WORLD;
  };
})();
