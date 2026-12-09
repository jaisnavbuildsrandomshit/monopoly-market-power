/* branding.js â€” Monopoly brand artwork and the centre-board composition.
   All art is drawn procedurally with Canvas2D and turned into textured planes
   and simple props. No external images, no fonts fetched, no modules. */

(function () {
  'use strict';

  const BRANDING = (window.BRANDING = {});

  /* ---------------- palette ---------------- */
  const INK = '#1d1d1d';
  const RED = '#d8262c';
  const DEEP_RED = '#8e1418';
  const CREAM = '#fbf4e2';
  const IVORY = '#fdf8ea';
  const GOLD = '#e8b21a';
  const MINT = '#e7efd9';
  const MONEY = '#2f9c63';

  const HEAVY = '"Arial Black", "Arial Bold", Impact, Haettenschweiler, sans-serif';
  const SANS = '"Trebuchet MS", "Segoe UI", Arial, sans-serif';
  const SERIF = 'Georgia, "Times New Roman", serif';

  BRANDING.palette = {
    ink: INK, red: RED, cream: CREAM, gold: GOLD, money: MONEY, mint: MINT
  };

  /* ---------------- canvas helpers ---------------- */
  const texCache = Object.create(null);

  function tex(key, w, h, draw) {
    if (texCache[key]) return texCache[key];
    const t = ENGINE.canvasTexture(w, h, draw);
    texCache[key] = t;
    return t;
  }

  function grain(ctx, w, h, n, alpha) {
    ctx.save();
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = 'rgba(120,105,70,' + (Math.random() * (alpha || 0.05)) + ')';
      const s = 1 + Math.random() * 2.4;
      ctx.fillRect(Math.random() * w, Math.random() * h, s, s);
    }
    ctx.restore();
  }

  function rr(ctx, x, y, w, h, r) {
    ENGINE.roundRect(ctx, x, y, w, h, r);
  }

  /* Draw text with manual letter tracking and an optional horizontal squeeze
     so block lettering always fills an exact width. */
  function trackedText(ctx, text, cx, cy, fontPx, track, o) {
    o = o || {};
    ctx.save();
    ctx.font = (o.weight || 900) + ' ' + fontPx + 'px ' + (o.font || HEAVY);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const chars = String(text).split('');
    const gap = fontPx * (track || 0);
    const widths = [];
    let total = 0;
    for (let i = 0; i < chars.length; i++) {
      const w = ctx.measureText(chars[i]).width;
      widths.push(w);
      total += w + (i < chars.length - 1 ? gap : 0);
    }
    let sx = o.width && total > 0 ? o.width / total : 1;
    ctx.translate(cx, cy);
    ctx.scale(sx * (o.sx || 1), o.sy || 1);
    ctx.translate(-total / 2, 0);

    function pass(fill, stroke, lw, dx, dy) {
      let x = 0;
      for (let i = 0; i < chars.length; i++) {
        if (fill) {
          ctx.fillStyle = fill;
          ctx.fillText(chars[i], x + dx, dy);
        }
        if (stroke) {
          ctx.strokeStyle = stroke;
          ctx.lineWidth = lw;
          ctx.strokeText(chars[i], x + dx, dy);
        }
        x += widths[i] + gap;
      }
    }

    if (o.shadow) pass(o.shadow, null, 0, fontPx * 0.035, fontPx * 0.055);
    if (o.stroke) pass(o.fill, o.stroke, o.strokeW || fontPx * 0.045, 0, 0);
    else pass(o.fill, null, 0, 0, 0);
    ctx.restore();
    return total * sx;
  }

  function label(ctx, text, x, y, fontPx, colour, track, width) {
    return trackedText(ctx, text, x, y, fontPx, track === undefined ? 0.04 : track, {
      fill: colour, weight: 700, font: SANS, width: width
    });
  }

  /* A tiny flat Mr Monopoly bust used on money and chests. */
  function bust(ctx, cx, cy, r, ink, paper) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // shoulders
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.ellipse(0, r * 1.35, r * 1.02, r * 0.62, 0, Math.PI * 1.04, Math.PI * 1.96);
    ctx.lineTo(r * 0.62, r * 0.85);
    ctx.lineTo(-r * 0.62, r * 0.85);
    ctx.closePath();
    ctx.fill();

    // bow tie
    ctx.fillStyle = paper;
    ctx.beginPath();
    ctx.ellipse(-r * 0.16, r * 0.72, r * 0.17, r * 0.1, 0.3, 0, Math.PI * 2);
    ctx.ellipse(r * 0.16, r * 0.72, r * 0.17, r * 0.1, -0.3, 0, Math.PI * 2);
    ctx.fill();

    // head
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.36, r * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();

    // top hat
    ctx.fillRect(-r * 0.46, r * 0.22, r * 0.92, r * 0.1);
    ctx.fillRect(-r * 0.28, -r * 0.62, r * 0.56, r * 0.86);

    // face cut-out + moustache, punched in paper colour
    ctx.fillStyle = paper;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.12, r * 0.2, r * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.ellipse(-r * 0.09, r * 0.02, r * 0.11, r * 0.045, 0.25, 0, Math.PI * 2);
    ctx.ellipse(r * 0.09, r * 0.02, r * 0.11, r * 0.045, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /* ---------------- centre field ---------------- */
  function fieldTexture() {
    return tex('field', 1024, 1024, function (ctx, W, H) {
      ctx.fillStyle = MINT;
      ctx.fillRect(0, 0, W, H);

      // a soft wash of warm light from the GO corner keeps it from reading flat
      const g = ctx.createRadialGradient(W * 0.72, H * 0.72, 40, W * 0.6, H * 0.6, W * 0.8);
      g.addColorStop(0, 'rgba(255,250,225,0.30)');
      g.addColorStop(1, 'rgba(255,250,225,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      grain(ctx, W, H, 2600, 0.05);

      // ivory margin ring just inside the track
      ctx.strokeStyle = IVORY;
      ctx.lineWidth = 32;
      ctx.strokeRect(16, 16, W - 32, H - 32);
      ctx.strokeStyle = 'rgba(29,29,29,0.30)';
      ctx.lineWidth = 3;
      ctx.strokeRect(34, 34, W - 68, H - 68);
      ctx.strokeStyle = 'rgba(29,29,29,0.14)';
      ctx.lineWidth = 2;
      ctx.strokeRect(7, 7, W - 14, H - 14);
    });
  }

  /* ---------------- the MONOPOLY wordmark ---------------- */
  /* The canvas aspect is taken from the plate itself (LAY.plate w:d) so the
     art is never stretched, and the word is fitted to BOTH the free width and
     the free height inside the keyline, so it cannot clip at any aspect.
     Horizontal squeeze is limited to ~12%: if the word would need more, the
     font size drops instead, so the letterforms stay heavy and square. */
  BRANDING.wordmarkTexture = function () {
    const P = LAY.plate;
    const W = 2048;
    const H = Math.max(160, Math.round(W * P.d / P.w));
    return tex('wordmark2', W, H, function (ctx) {
      const u = H / 100;

      // enamel-red field with a soft top light so it reads glossy and toy-like
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#e8362f');
      g.addColorStop(0.5, RED);
      g.addColorStop(1, '#bd1c23');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      // dark lip at the very edge, then the crisp ivory keyline and a hairline
      ctx.strokeStyle = DEEP_RED;
      ctx.lineWidth = 2.2 * u;
      ctx.strokeRect(1.1 * u, 1.1 * u, W - 2.2 * u, H - 2.2 * u);

      const m = 6.5 * u;
      ctx.strokeStyle = IVORY;
      ctx.lineWidth = 3.0 * u;
      rr(ctx, m, m, W - m * 2, H - m * 2, 2.6 * u);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(253,248,234,0.42)';
      ctx.lineWidth = 0.7 * u;
      rr(ctx, m + 4.2 * u, m + 4.2 * u, W - (m + 4.2 * u) * 2, H - (m + 4.2 * u) * 2, 1.6 * u);
      ctx.stroke();

      // fit MONOPOLY into the free box with clear margins
      const word = 'MONOPOLY';
      const TRACK = 0.028;                  // em
      const freeW = W - 2 * (m + 13 * u);
      const freeH = H - 2 * (m + 17 * u);

      ctx.font = '900 100px ' + HEAVY;
      let per = 0;                          // natural width at 100px
      for (let i = 0; i < word.length; i++) per += ctx.measureText(word[i]).width;
      per += (word.length - 1) * TRACK * 100;
      const capRatio = (ctx.measureText(word).actualBoundingBoxAscent || 72) / 100;

      const MIN_SX = 0.88;
      let font = Math.min(freeH / capRatio, freeW / (per / 100 * MIN_SX));
      const nat = per / 100 * font;
      const sx = Math.min(1, freeW / nat);
      const gap = TRACK * font;

      ctx.font = '900 ' + font + 'px ' + HEAVY;
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      const mt = ctx.measureText(word);
      const asc = mt.actualBoundingBoxAscent || font * 0.72;
      const desc = mt.actualBoundingBoxDescent || 0;
      const base = H / 2 + (asc - desc) / 2;

      function pass(fill, dx, dy, lw) {
        ctx.save();
        ctx.translate(W / 2, base);
        ctx.scale(sx, 1);
        ctx.lineJoin = 'round';
        let x = -nat / 2;
        for (let i = 0; i < word.length; i++) {
          ctx.fillStyle = fill;
          ctx.fillText(word[i], x + dx, dy);
          if (lw) {
            ctx.strokeStyle = fill;
            ctx.lineWidth = lw;
            ctx.strokeText(word[i], x + dx, dy);
          }
          x += ctx.measureText(word[i]).width + gap;
        }
        ctx.restore();
      }

      // drop shadow, a dark keyline round each letter, then the ivory letters
      pass('rgba(96,8,12,0.55)', font * 0.03, font * 0.05, font * 0.03);
      pass('#9e161c', 0, 0, font * 0.055);
      pass('#fffdf7', 0, 0, font * 0.018);
      // (no date line: the board art carries no dates)

    });
  };

  /* ---------------- card faces ---------------- */
  BRANDING.chanceFaceTexture = function () {    return tex('chanceFace', 1024, 658, function (ctx, W, H) {
      ctx.fillStyle = '#f3a021';
      ctx.fillRect(0, 0, W, H);
      grain(ctx, W, H, 1400, 0.07);

      // frame
      ctx.strokeStyle = INK;
      ctx.lineWidth = 16;
      rr(ctx, 16, 16, W - 32, H - 32, 34);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,250,235,0.75)';
      ctx.lineWidth = 4;
      rr(ctx, 38, 38, W - 76, H - 76, 22);
      ctx.stroke();

      // header bar
      ctx.fillStyle = '#fff8e7';
      rr(ctx, 52, 52, W - 104, 116, 16);
      ctx.fill();
      ctx.strokeStyle = 'rgba(29,29,29,0.55)';
      ctx.lineWidth = 4;
      rr(ctx, 52, 52, W - 104, 116, 16);
      ctx.stroke();

      trackedText(ctx, 'CHANCE', W / 2, 112, 82, 0.16, {
        fill: RED, stroke: RED, strokeW: 3, width: W * 0.62
      });

      // white question panel
      ctx.fillStyle = '#fffdf4';
      rr(ctx, 96, 200, W - 192, 286, 26);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      rr(ctx, 96, 200, W - 192, 286, 26);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(243,160,33,0.9)';
      ctx.lineWidth = 3;
      rr(ctx, 112, 216, W - 224, 254, 18);
      ctx.stroke();

      // the big red question mark
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 250px ' + HEAVY;
      ctx.fillStyle = 'rgba(142,20,24,0.18)';
      ctx.fillText('?', W / 2 + 10, H * 0.52 + 12);
      ctx.fillStyle = RED;
      ctx.fillText('?', W / 2, H * 0.52);
      ctx.restore();

      // body line
      trackedText(ctx, 'ADVANCE TO GO', W / 2, 545, 42, 0.10, {
        fill: '#3a2410', weight: 800, font: SANS, width: W * 0.6
      });
      trackedText(ctx, 'COLLECT $200', W / 2, 596, 34, 0.08, {
        fill: 'rgba(58,36,16,0.78)', weight: 700, font: SANS, width: W * 0.44
      });

      // tiny print
      trackedText(ctx, 'MONOPOLY  \u00B7  CHANCE', W / 2, 636, 18, 0.18, {
        fill: 'rgba(255,250,235,0.65)', weight: 700, font: SANS, width: W * 0.4
      });
    });
  };

  /* the treasure chest, drawn as chunky flat cartoon line art */
  function chestArt(ctx, cx, cy, w, h) {
    const x = cx - w / 2;
    const y = cy - h / 2;
    ctx.save();
    ctx.translate(x, y);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const ink = INK;
    const wood = '#b9772f';
    const woodDark = '#8a5322';
    const gold = GOLD;

    // coins behind the lid
    [[0.24, 0.12], [0.39, 0.06], [0.55, 0.10], [0.7, 0.05]].forEach(function (p) {
      ctx.beginPath();
      ctx.arc(w * p[0], h * p[1], h * 0.075, 0, Math.PI * 2);
      ctx.fillStyle = gold;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = h * 0.028;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w * p[0], h * p[1], h * 0.032, 0, Math.PI * 2);
      ctx.strokeStyle = woodDark;
      ctx.stroke();
    });

    // body
    ctx.fillStyle = wood;
    ctx.beginPath();
    ctx.moveTo(w * 0.08, h * 0.95);
    ctx.lineTo(w * 0.08, h * 0.46);
    ctx.lineTo(w * 0.92, h * 0.46);
    ctx.lineTo(w * 0.92, h * 0.95);
    ctx.closePath();
    ctx.fill();

    // curved lid
    ctx.beginPath();
    ctx.moveTo(w * 0.05, h * 0.48);
    ctx.quadraticCurveTo(w * 0.05, h * 0.16, w * 0.5, h * 0.16);
    ctx.quadraticCurveTo(w * 0.95, h * 0.16, w * 0.95, h * 0.48);
    ctx.closePath();
    ctx.fillStyle = woodDark;
    ctx.fill();

    ctx.strokeStyle = ink;
    ctx.lineWidth = h * 0.05;
    ctx.stroke();

    // body outline
    ctx.beginPath();
    ctx.moveTo(w * 0.08, h * 0.95);
    ctx.lineTo(w * 0.08, h * 0.46);
    ctx.lineTo(w * 0.92, h * 0.46);
    ctx.lineTo(w * 0.92, h * 0.95);
    ctx.closePath();
    ctx.stroke();

    // gold bands
    ctx.strokeStyle = gold;
    ctx.lineWidth = h * 0.085;
    [0.24, 0.76].forEach(function (p) {
      ctx.beginPath();
      ctx.moveTo(w * p, h * 0.44);
      ctx.lineTo(w * p, h * 0.94);
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.moveTo(w * 0.06, h * 0.52);
    ctx.lineTo(w * 0.94, h * 0.52);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w * 0.09, h * 0.86);
    ctx.lineTo(w * 0.91, h * 0.86);
    ctx.stroke();

    // lock plate
    ctx.fillStyle = gold;
    rr(ctx, w * 0.42, h * 0.55, w * 0.16, h * 0.19, h * 0.03);
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = h * 0.028;
    rr(ctx, w * 0.42, h * 0.55, w * 0.16, h * 0.19, h * 0.03);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.62, h * 0.028, 0, Math.PI * 2);
    ctx.fillStyle = ink;
    ctx.fill();
    ctx.fillRect(w * 0.492, h * 0.62, w * 0.016, h * 0.07);

    // lid highlight
    ctx.strokeStyle = 'rgba(255,240,200,0.45)';
    ctx.lineWidth = h * 0.024;
    ctx.beginPath();
    ctx.moveTo(w * 0.16, h * 0.32);
    ctx.quadraticCurveTo(w * 0.34, h * 0.21, w * 0.52, h * 0.21);
    ctx.stroke();
    ctx.restore();
  }
  BRANDING.chestArt = chestArt;

  BRANDING.chestFaceTexture = function () {
    return tex('chestFace', 1024, 658, function (ctx, W, H) {
      ctx.fillStyle = '#1e63b7';
      ctx.fillRect(0, 0, W, H);
      grain(ctx, W, H, 1400, 0.06);

      ctx.strokeStyle = INK;
      ctx.lineWidth = 16;
      rr(ctx, 16, 16, W - 32, H - 32, 34);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,250,235,0.75)';
      ctx.lineWidth = 4;
      rr(ctx, 38, 38, W - 76, H - 76, 22);
      ctx.stroke();

      // header bar
      ctx.fillStyle = '#fff8e7';
      rr(ctx, 52, 52, W - 104, 116, 16);
      ctx.fill();
      ctx.strokeStyle = 'rgba(29,29,29,0.55)';
      ctx.lineWidth = 4;
      rr(ctx, 52, 52, W - 104, 116, 16);
      ctx.stroke();
      trackedText(ctx, 'COMMUNITY CHEST', W / 2, 112, 62, 0.12, {
        fill: '#1a55a0', stroke: '#1a55a0', strokeW: 2, width: W * 0.7
      });

      // white panel with the chest
      ctx.fillStyle = '#fffdf4';
      rr(ctx, 96, 196, W - 192, 300, 26);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      rr(ctx, 96, 196, W - 192, 300, 26);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(30,99,183,0.6)';
      ctx.lineWidth = 3;
      rr(ctx, 112, 212, W - 224, 268, 18);
      ctx.stroke();

      chestArt(ctx, W / 2, 348, 380, 220);

      trackedText(ctx, 'YOU INHERIT $100', W / 2, 548, 40, 0.10, {
        fill: '#102f57', weight: 800, font: SANS, width: W * 0.58
      });
      trackedText(ctx, 'THE BANK PAYS IN FULL', W / 2, 596, 30, 0.08, {
        fill: 'rgba(16,47,87,0.75)', weight: 700, font: SANS, width: W * 0.5
      });
      trackedText(ctx, 'MONOPOLY  \u00B7  COMMUNITY CHEST', W / 2, 636, 18, 0.16, {
        fill: 'rgba(255,250,235,0.65)', weight: 700, font: SANS, width: W * 0.46
      });
    });
  };


  /* ---------------- card backs ---------------- */
  function chanceBackTexture() {
    return tex('chanceBack', 1024, 658, function (ctx, W, H) {
      ctx.fillStyle = '#e8931a';
      ctx.fillRect(0, 0, W, H);
      grain(ctx, W, H, 1200, 0.07);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 16;
      rr(ctx, 16, 16, W - 32, H - 32, 30);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,250,235,0.8)';
      ctx.lineWidth = 4;
      rr(ctx, 40, 40, W - 80, H - 80, 20);
      ctx.stroke();

      trackedText(ctx, 'CHANCE', W / 2, 100, 72, 0.18, {
        fill: '#fff8e7', stroke: '#fff8e7', strokeW: 2, width: W * 0.52
      });

      ctx.fillStyle = '#fff8e7';
      rr(ctx, W / 2 - 210, 160, 420, 340, 40);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 8;
      rr(ctx, W / 2 - 210, 160, 420, 340, 40);
      ctx.stroke();

      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 300px ' + HEAVY;
      ctx.fillStyle = RED;
      ctx.fillText('?', W / 2, 348);
      ctx.restore();

      trackedText(ctx, 'MONOPOLY', W / 2, 566, 30, 0.4, {
        fill: 'rgba(255,248,231,0.9)', weight: 800, font: SANS, width: W * 0.36
      });
    });
  }

  function chestBackTexture() {
    return tex('chestBack', 1024, 658, function (ctx, W, H) {
      ctx.fillStyle = '#1e63b7';
      ctx.fillRect(0, 0, W, H);
      grain(ctx, W, H, 1200, 0.06);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 16;
      rr(ctx, 16, 16, W - 32, H - 32, 30);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,250,235,0.8)';
      ctx.lineWidth = 4;
      rr(ctx, 40, 40, W - 80, H - 80, 20);
      ctx.stroke();

      trackedText(ctx, 'COMMUNITY CHEST', W / 2, 96, 58, 0.12, {
        fill: '#fff8e7', stroke: '#fff8e7', strokeW: 2, width: W * 0.7
      });

      ctx.fillStyle = 'rgba(255,253,244,0.12)';
      rr(ctx, W / 2 - 270, 150, 540, 360, 40);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,250,235,0.5)';
      ctx.lineWidth = 4;
      rr(ctx, W / 2 - 270, 150, 540, 360, 40);
      ctx.stroke();

      chestArt(ctx, W / 2, 336, 350, 200);

      trackedText(ctx, 'MONOPOLY', W / 2, 566, 30, 0.4, {
        fill: 'rgba(255,248,231,0.9)', weight: 800, font: SANS, width: W * 0.36
      });
    });
  }

  /* ---------------- Monopoly money ---------------- */
  const WORDS = {
    1: 'ONE', 5: 'FIVE', 10: 'TEN', 20: 'TWENTY', 50: 'FIFTY',
    100: 'ONE HUNDRED', 500: 'FIVE HUNDRED'
  };

  BRANDING.moneyTexture = function (denomination) {
    const value = parseInt(String(denomination === undefined ? 100 : denomination)
      .replace(/[^0-9]/g, ''), 10) || 100;
    return tex('money' + value, 1024, 448, function (ctx, W, H) {
      ctx.fillStyle = '#3ea068';
      ctx.fillRect(0, 0, W, H);
      grain(ctx, W, H, 1500, 0.06);

      // frame work
      ctx.strokeStyle = '#1c5f3d';
      ctx.lineWidth = 24;
      ctx.strokeRect(12, 12, W - 24, H - 24);
      ctx.strokeStyle = '#f2e6c8';
      ctx.lineWidth = 4;
      ctx.strokeRect(40, 40, W - 80, H - 80);
      ctx.strokeStyle = 'rgba(28,95,61,0.55)';
      ctx.lineWidth = 2;
      ctx.strokeRect(50, 50, W - 100, H - 100);

      // fine engraved line detail
      ctx.save();
      for (let i = 0; i < 7; i++) {
        ctx.strokeStyle = 'rgba(18,74,47,' + (0.10 + i * 0.012) + ')';
        ctx.lineWidth = 2;
        rr(ctx, 58 + i * 6, 58 + i * 6, W - 116 - i * 12, H - 116 - i * 12, 26);
        ctx.stroke();
      }
      ctx.restore();

      // guilloche around the medallion
      ctx.save();
      for (let i = 0; i < 4; i++) {
        ctx.strokeStyle = 'rgba(18,74,47,0.16)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(W / 2, H * 0.52, 150 + i * 10, 138 + i * 8, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // micro-hatching in the side panels
      ctx.save();
      ctx.strokeStyle = 'rgba(18,74,47,0.18)';
      ctx.lineWidth = 1.5;
      [0, 1].forEach(function (side) {
        const x0 = side ? W - 116 : 116;
        const dir = side ? -1 : 1;
        for (let i = 0; i < 9; i++) {
          ctx.beginPath();
          ctx.moveTo(x0 + dir * i * 4, H * 0.22 + i * 8);
          ctx.lineTo(x0 + dir * (i * 4 + 26), H * 0.22 + i * 8);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(x0 + dir * i * 4, H * 0.74 - i * 8);
          ctx.lineTo(x0 + dir * (i * 4 + 26), H * 0.74 - i * 8);
          ctx.stroke();
        }
      });

      // corner numbers
      function corner(x, y, rot) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 88px ' + HEAVY;
        ctx.strokeStyle = '#14543a';
        ctx.lineWidth = 10;
        ctx.strokeText('$' + value, 0, 0);
        ctx.fillStyle = '#f6f0d4';
        ctx.fillText('$' + value, 0, 0);
        ctx.restore();
      }
      corner(128, 104, 0);
      corner(W - 128, H - 104, 0);

      // title
      trackedText(ctx, 'MONOPOLY', W / 2, 68, 40, 0.32, {
        fill: '#f6f0d4', weight: 900, font: SANS, width: W * 0.3
      });

      // portrait medallion
      ctx.fillStyle = '#f4ecca';
      ctx.beginPath();
      ctx.ellipse(W / 2, H * 0.52, 122, 108, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#14543a';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(W / 2, H * 0.52, 110, 96, 0, 0, Math.PI * 2);
      ctx.lineWidth = 2;
      ctx.stroke();
      bust(ctx, W / 2, H * 0.53, 70, '#1c5f3d', '#f4ecca');

      // denomination line
      trackedText(ctx, (WORDS[value] || String(value)) + ' DOLLARS', W / 2, 356, 26, 0.12, {
        fill: '#f6f0d4', weight: 800, font: SANS, width: W * 0.5
      });
      trackedText(ctx, 'THE MONOPOLY BANK', W / 2, 392, 20, 0.16, {
        fill: 'rgba(246,240,212,0.8)', weight: 700, font: SANS, width: W * 0.36
      });
      trackedText(ctx, 'A ' + value + '  ' + value + '  ' + value + ' A', 210, 396, 16, 0.18, {
        fill: 'rgba(246,240,212,0.62)', weight: 700, font: SANS, width: W * 0.16
      });
    });
  };

  /* ---------------- line-art icons ---------------- */
  const ICONS = {
    rail: function (c, lw, col) {
      c.strokeStyle = col;
      c.fillStyle = col;
      c.lineWidth = lw;
      // rail
      c.beginPath(); c.moveTo(10, 226); c.lineTo(246, 226); c.stroke();
      // wheels
      [76, 130, 188].forEach(function (x) {
        c.beginPath(); c.arc(x, 208, 17, 0, Math.PI * 2); c.stroke();
        c.beginPath(); c.arc(x, 208, 5, 0, Math.PI * 2); c.fill();
      });
      // coupling rod
      c.beginPath(); c.moveTo(76, 208); c.lineTo(188, 208); c.stroke();
      // boiler
      c.beginPath(); rr(c, 36, 134, 112, 58, 18); c.stroke();
      // cab
      c.beginPath(); rr(c, 146, 92, 74, 100, 12); c.stroke();
      c.beginPath(); rr(c, 162, 112, 42, 34, 6); c.stroke();
      // roof
      c.beginPath(); c.moveTo(140, 92); c.lineTo(226, 92); c.stroke();
      // chimney
      c.beginPath(); c.moveTo(58, 134); c.lineTo(58, 96); c.lineTo(92, 96); c.lineTo(92, 134); c.stroke();
      c.beginPath(); c.moveTo(50, 96); c.lineTo(100, 96); c.stroke();
      // dome
      c.beginPath(); c.arc(122, 134, 14, Math.PI, Math.PI * 2); c.stroke();
      // cowcatcher
      c.beginPath(); c.moveTo(20, 192); c.lineTo(46, 192); c.lineTo(30, 218); c.closePath(); c.stroke();
      // smoke
      c.beginPath(); c.arc(62, 70, 14, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.arc(92, 50, 11, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.arc(118, 34, 7, 0, Math.PI * 2); c.stroke();
    },

    water: function (c, lw, col) {
      c.strokeStyle = col;
      c.fillStyle = col;
      c.lineWidth = lw;
      c.beginPath();
      c.moveTo(18, 80);
      c.lineTo(104, 80);
      c.quadraticCurveTo(140, 80, 140, 116);
      c.lineTo(140, 134);
      c.stroke();
      c.beginPath(); c.moveTo(126, 134); c.lineTo(158, 134); c.stroke();
      c.beginPath(); c.moveTo(28, 62); c.lineTo(28, 98); c.stroke();
      c.beginPath(); c.moveTo(56, 62); c.lineTo(56, 98); c.stroke();
      c.beginPath(); c.arc(52, 44, 18, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.moveTo(34, 44); c.lineTo(70, 44); c.stroke();
      // droplet
      c.beginPath();
      c.moveTo(142, 152);
      c.quadraticCurveTo(166, 184, 166, 196);
      c.arc(142, 196, 24, 0, Math.PI);
      c.quadraticCurveTo(118, 184, 142, 152);
      c.closePath();
      c.stroke();
      // small drops
      c.beginPath(); c.arc(100, 206, 7, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.arc(188, 218, 5, 0, Math.PI * 2); c.stroke();
    },

    electric: function (c, lw, col) {
      c.strokeStyle = col;
      c.fillStyle = col;
      c.lineWidth = lw;
      c.beginPath(); c.arc(128, 106, 54, Math.PI * 0.82, Math.PI * 2.18); c.stroke();
      c.beginPath(); c.moveTo(98, 144); c.lineTo(98, 172); c.stroke();
      c.beginPath(); c.moveTo(158, 144); c.lineTo(158, 172); c.stroke();
      c.beginPath(); c.moveTo(96, 172); c.lineTo(160, 172); c.stroke();
      c.beginPath(); c.moveTo(100, 186); c.lineTo(156, 186); c.stroke();
      c.beginPath(); c.moveTo(106, 200); c.lineTo(150, 200); c.stroke();
      // filament
      c.beginPath();
      c.moveTo(108, 122); c.lineTo(118, 98); c.lineTo(130, 126); c.lineTo(142, 98); c.lineTo(150, 118);
      c.stroke();
      // rays
      [[128, 22, 128, 44], [30, 106, 52, 106], [204, 106, 226, 106],
        [58, 40, 74, 58], [198, 40, 182, 58]].forEach(function (s) {
        c.beginPath(); c.moveTo(s[0], s[1]); c.lineTo(s[2], s[3]); c.stroke();
      });
    },

    tax: function (c, lw, col) {
      c.strokeStyle = col;
      c.fillStyle = col;
      c.lineWidth = lw;
      // band
      c.beginPath(); c.arc(128, 168, 42, 0, Math.PI * 2); c.stroke();
      // prongs
      c.beginPath(); c.moveTo(102, 136); c.lineTo(112, 120); c.stroke();
      c.beginPath(); c.moveTo(154, 136); c.lineTo(144, 120); c.stroke();
      // gem
      c.beginPath();
      c.moveTo(128, 56);
      c.lineTo(168, 86);
      c.lineTo(128, 124);
      c.lineTo(88, 86);
      c.closePath();
      c.stroke();
      c.beginPath(); c.moveTo(88, 86); c.lineTo(168, 86); c.stroke();
      c.beginPath(); c.moveTo(112, 82); c.lineTo(128, 124); c.stroke();
      c.beginPath(); c.moveTo(144, 82); c.lineTo(128, 124); c.stroke();
      c.beginPath(); c.moveTo(128, 56); c.lineTo(112, 82); c.stroke();
      c.beginPath(); c.moveTo(128, 56); c.lineTo(144, 82); c.stroke();
      // sparkles
      [[70, 54, 7], [190, 48, 6]].forEach(function (s) {
        c.beginPath();
        c.moveTo(s[0], s[1] - s[2]); c.lineTo(s[0] + s[2] * 0.5, s[1]);
        c.lineTo(s[0], s[1] + s[2]); c.lineTo(s[0] - s[2] * 0.5, s[1]);
        c.closePath(); c.stroke();
      });
    },

    chest: function (c, lw, col) {
      c.strokeStyle = col;
      c.fillStyle = col;
      c.lineWidth = lw;
      // coins behind
      [[92, 74, 15], [126, 62, 17], [162, 74, 15]].forEach(function (s) {
        c.beginPath(); c.arc(s[0], s[1], s[2], 0, Math.PI * 2); c.stroke();
      });
      // lid
      c.beginPath();
      c.moveTo(38, 128);
      c.quadraticCurveTo(38, 88, 128, 88);
      c.quadraticCurveTo(218, 88, 218, 128);
      c.closePath();
      c.stroke();
      // body
      c.beginPath(); rr(c, 38, 128, 180, 92, 8); c.stroke();
      // bands
      c.beginPath(); c.moveTo(76, 128); c.lineTo(76, 220); c.stroke();
      c.beginPath(); c.moveTo(180, 128); c.lineTo(180, 220); c.stroke();
      c.beginPath(); c.moveTo(38, 154); c.lineTo(218, 154); c.stroke();
      // lock
      c.beginPath(); rr(c, 110, 138, 36, 34, 5); c.stroke();
      c.beginPath(); c.arc(128, 152, 5, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.moveTo(128, 152); c.lineTo(128, 164); c.stroke();
    },

    chance: function (c, lw, col) {
      c.save();
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = '900 210px ' + HEAVY;
      c.lineJoin = 'round';
      c.strokeStyle = '#fffaf0';
      c.lineWidth = 26;
      c.strokeText('?', 128, 132);
      c.strokeStyle = col;
      c.lineWidth = 10;
      c.strokeText('?', 128, 132);
      c.fillStyle = col;
      c.fillText('?', 128, 132);
      c.restore();
    },

    gojail: function (c, lw, col) {
      c.strokeStyle = col;
      c.fillStyle = col;
      c.lineWidth = lw;
      // shoulders
      c.beginPath();
      c.moveTo(52, 224);
      c.quadraticCurveTo(56, 158, 96, 146);
      c.lineTo(160, 146);
      c.quadraticCurveTo(200, 158, 204, 224);
      c.stroke();
      // collar + tie
      c.beginPath(); c.moveTo(112, 148); c.lineTo(128, 170); c.lineTo(144, 148); c.stroke();
      c.beginPath(); c.moveTo(128, 170); c.lineTo(128, 204); c.stroke();
      // head
      c.beginPath(); c.arc(128, 104, 34, 0, Math.PI * 2); c.stroke();
      // cap
      c.beginPath();
      c.moveTo(84, 96);
      c.quadraticCurveTo(88, 48, 128, 48);
      c.quadraticCurveTo(168, 48, 172, 96);
      c.closePath();
      c.stroke();
      c.beginPath(); c.moveTo(84, 96); c.lineTo(172, 96); c.stroke();
      c.beginPath(); c.moveTo(80, 104); c.lineTo(176, 104); c.stroke();
      // badge
      c.beginPath();
      c.moveTo(128, 60); c.lineTo(134, 76); c.lineTo(150, 76);
      c.lineTo(137, 86); c.lineTo(142, 102); c.lineTo(128, 92);
      c.lineTo(114, 102); c.lineTo(119, 86); c.lineTo(106, 76);
      c.lineTo(122, 76); c.closePath();
      c.fill();
      // moustache
      c.beginPath(); c.moveTo(116, 122); c.quadraticCurveTo(128, 116, 140, 122); c.stroke();
      // chest badge
      c.beginPath(); c.arc(178, 186, 11, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.moveTo(178, 178); c.lineTo(178, 194); c.stroke();
    }
  };

  const ICON_ALIAS = {
    railroad: 'rail', train: 'rail', utility: 'water', tap: 'water',
    lightbulb: 'electric', bulb: 'electric', diamond: 'tax', ring: 'tax',
    community: 'chest', communitychest: 'chest', question: 'chance',
    jail: 'gojail', police: 'gojail', policeman: 'gojail'
  };

  BRANDING.iconNames = ['rail', 'water', 'electric', 'tax', 'chest', 'chance', 'gojail'];

  BRANDING.iconTexture = function (name) {
    let key = String(name || '').toLowerCase().replace(/[^a-z]/g, '');
    if (ICON_ALIAS[key]) key = ICON_ALIAS[key];
    if (!ICONS[key]) key = 'chance';
    return tex('icon:' + key, 256, 256, function (ctx, W, H) {
      ctx.clearRect(0, 0, W, H);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ICONS[key](ctx, 15, 'rgba(255,250,240,0.95)');
      ICONS[key](ctx, 7.5, INK);
    });
  };


  /* ---------------- deed backs + GO arrow ---------------- */
  function deedTexture(kind) {
    const mortgage = kind === 'mortgage';
    return tex('deed:' + kind, 512, 716, function (ctx, W, H) {
      ctx.fillStyle = '#fbf3dd';
      ctx.fillRect(0, 0, W, H);
      grain(ctx, W, H, 900, 0.05);

      ctx.strokeStyle = mortgage ? 'rgba(142,20,24,0.75)' : 'rgba(29,29,29,0.65)';
      ctx.lineWidth = 8;
      ctx.strokeRect(12, 12, W - 24, H - 24);
      ctx.strokeStyle = 'rgba(29,29,29,0.25)';
      ctx.lineWidth = 2;
      ctx.strokeRect(28, 28, W - 56, H - 56);

      // colour band
      ctx.fillStyle = mortgage ? '#6d1616' : RED;
      ctx.fillRect(28, 28, W - 56, 74);
      trackedText(ctx, 'TITLE DEED', W / 2, 66, 34, 0.14, {
        fill: '#fff8e7', weight: 900, font: SANS, width: W * 0.55
      });

      trackedText(ctx, 'MONOPOLY', W / 2, 134, 18, 0.34, {
        fill: 'rgba(29,29,29,0.55)', weight: 800, font: SANS, width: W * 0.3
      });

      const lines = mortgage
        ? [['MORTGAGE VALUE', '$120'], ['UNMORTGAGE', '$132'], ['INTEREST', '$12']]
        : [['RENT', '$22'], ['WITH 1 HOUSE', '$110'], ['WITH 2 HOUSES', '$330'],
           ['WITH 3 HOUSES', '$800'], ['WITH HOTEL', '$975'], ['MORTGAGE VALUE', '$120']];

      ctx.textBaseline = 'middle';
      let y = 210;
      lines.forEach(function (row) {
        ctx.fillStyle = 'rgba(29,29,29,0.82)';
        ctx.font = '700 22px ' + SANS;
        ctx.textAlign = 'left';
        ctx.fillText(row[0], 52, y);
        ctx.textAlign = 'right';
        ctx.font = '900 24px ' + SANS;
        ctx.fillText(row[1], W - 52, y);
        ctx.strokeStyle = 'rgba(29,29,29,0.16)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(52, y + 24);
        ctx.lineTo(W - 52, y + 24);
        ctx.stroke();
        y += 58;
      });

      // little house row
      ctx.save();
      ctx.translate(0, 0);
      for (let i = 0; i < 4; i++) {
        const hx = 74 + i * 96;
        const hy = 616;
        ctx.fillStyle = i < 3 ? '#2f8f4e' : '#c9302c';
        ctx.beginPath();
        ctx.moveTo(hx, hy - 34);
        ctx.lineTo(hx + 34, hy - 8);
        ctx.lineTo(hx + 34, hy + 32);
        ctx.lineTo(hx - 34, hy + 32);
        ctx.lineTo(hx - 34, hy - 8);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(29,29,29,0.6)';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      ctx.restore();

      trackedText(ctx, 'MONOPOLY  \u00B7  MARKET POWER', W / 2, 678, 14, 0.16, {
        fill: 'rgba(29,29,29,0.45)', weight: 700, font: SANS, width: W * 0.42
      });

      if (mortgage) {
        ctx.save();
        ctx.translate(W / 2, H * 0.46);
        ctx.rotate(-0.24);
        ctx.strokeStyle = 'rgba(160,20,26,0.85)';
        ctx.lineWidth = 8;
        rr(ctx, -200, -46, 400, 92, 10);
        ctx.stroke();
        trackedText(ctx, 'MORTGAGED', 0, 2, 56, 0.1, {
          fill: 'rgba(160,20,26,0.9)', stroke: 'rgba(160,20,26,0.9)', strokeW: 2, width: 340
        });
        ctx.restore();
      }
    });
  }

  function goArrowTexture() {
    return tex('goArrow', 512, 200, function (ctx, W, H) {
      ctx.clearRect(0, 0, W, H);
      ctx.beginPath();
      ctx.moveTo(486, 74);
      ctx.lineTo(252, 74);
      ctx.lineTo(252, 22);
      ctx.lineTo(26, 100);
      ctx.lineTo(252, 178);
      ctx.lineTo(252, 126);
      ctx.lineTo(486, 126);
      ctx.closePath();
      ctx.lineJoin = 'round';
      ctx.fillStyle = RED;
      ctx.fill();
      ctx.strokeStyle = '#fffaf0';
      ctx.lineWidth = 14;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(29,29,29,0.45)';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(72, 94); ctx.lineTo(246, 35); ctx.lineTo(246, 80); ctx.lineTo(474, 80);
      ctx.strokeStyle = 'rgba(255,245,220,0.46)';
      ctx.lineWidth = 5;
      ctx.stroke();
    });
  }

  function shadowTexture() {
    return tex('contact', 256, 256, function (ctx, W, H) {
      ctx.clearRect(0, 0, W, H);
      const g = ctx.createRadialGradient(W / 2, H / 2, 8, W / 2, H / 2, W / 2);
      g.addColorStop(0, 'rgba(18,26,20,0.62)');
      g.addColorStop(0.55, 'rgba(18,26,20,0.30)');
      g.addColorStop(1, 'rgba(18,26,20,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    });
  }

  /* ---------------- mesh helpers ---------------- */
  const FIELD_Y = 0.045;

  const LAY = {
    plate: { x: 0, z: -0.8, rot: 0.575, w: 12.9, d: 3.0, t: 0.10 },
    chanceCard: { x: -6.55, z: -6.35, rot: 0.46, w: 3.4, d: 2.19 },
    chestCard: { x: 6.55, z: 6.35, rot: -0.46, w: 3.4, d: 2.19 },
    chanceDeck: { x: -8.25, z: -3.15, rot: 0.46, w: 2.35, d: 1.52 },
    chestDeck: { x: 8.25, z: 3.15, rot: -0.46, w: 2.35, d: 1.52 },
    deeds: { x: -8.35, z: 7.45, rot: -0.32, w: 1.55, d: 2.17 },
    arrow: { x: 8.35, z: 8.7, rot: 0, w: 2.2, d: 0.86 }
  };

  let M = null;

  function makeMaterials() {
    M = {
      paper: ENGINE.toon(0xf6ecd4),
      paperEdge: ENGINE.toon(0xdfd0ac),
      plateSide: ENGINE.toon(0xa81c22),
      red: ENGINE.toon(0xd8262c),
      ink: ENGINE.toon(0x24231f),
      coat: ENGINE.toon(0x201e1c),
      trouser: ENGINE.toon(0x2c2925),
      white: ENGINE.toon(0xf8f3e4),
      skin: ENGINE.toon(0xf0c39a),
      skinDark: ENGINE.toon(0xe0ac80),
      gold: ENGINE.toon(GOLD),
      brass: ENGINE.toon(0xb98a2e),
      wood: ENGINE.toon(0x8a5a34),
      darkWood: ENGINE.toon(0x5c3517),
      steel: ENGINE.toon(0x77848a),
      tyre: ENGINE.toon(0x1b1b1b),
      carRed: ENGINE.toon(0xd8262c),
      carCream: ENGINE.toon(0xf6ecd4)
    };
    return M;
  }

  function mat(texIn, opts) {
    opts = opts || {};
    return new THREE.MeshBasicMaterial({
      map: texIn,
      transparent: !!opts.transparent,
      opacity: opts.opacity === undefined ? 1 : opts.opacity,
      depthWrite: opts.depthWrite === undefined ? !opts.transparent : opts.depthWrite,
      side: opts.side || THREE.FrontSide,
      toneMapped: false
    });
  }

  function lie(texIn, w, d, y, opts) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(texIn, opts));
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    return m;
  }

  // Rounded die-cut paper; the face and the solid edge use the same outline.
  function paperShape(w, d) {
    const x = -w / 2, y = -d / 2, r = Math.min(w, d) * 0.055;
    const s = new THREE.Shape();
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
    s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }

  function paperGeometry(w, d, t, face) {
    const shape = paperShape(w, d);
    const geo = face ? new THREE.ShapeGeometry(shape, 4) :
      new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 4 });
    if (face) {
      const p = geo.attributes.position, uv = geo.attributes.uv;
      for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / d + 0.5);
    }
    geo.rotateX(-Math.PI / 2);
    return geo;
  }

  function cardBody(w, d, t, topTex, sideMat) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(paperGeometry(w, d, t, false), sideMat);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    const face = new THREE.Mesh(paperGeometry(w, d, 0, true), mat(topTex));
    face.position.y = t + 0.002;
    g.add(face);
    return g;
  }

  function contactShadow(w, d, opacity) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        map: shadowTexture(), transparent: true, depthWrite: false,
        opacity: opacity === undefined ? 0.42 : opacity
      })
    );
    m.rotation.x = -Math.PI / 2;
    m.scale.set(w, d, 1);
    return m;
  }

  /* ---------------- centre pieces ---------------- */
  function buildField(parent) {
    const size = (WORLD_CONST.INSET + 0.02) * 2;
    // polygon bias pushes the big field back in depth so thin paper props
    // lying a few millimetres above it never lose the depth test
    const fmat = new THREE.MeshBasicMaterial({
      map: fieldTexture(), toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2
    });
    const field = new THREE.Mesh(new THREE.PlaneGeometry(size, size), fmat);
    field.rotation.x = -Math.PI / 2;
    field.position.y = FIELD_Y;
    field.name = 'centreField';
    parent.add(field);
  }

  let WORLD_CONST = null;

  function buildLogo(parent) {
    const L = LAY.plate;
    const g = new THREE.Group();
    g.position.set(L.x, 0, L.z);
    g.rotation.y = L.rot;
    g.name = 'wordmarkPlate';

    const plateGeo = new THREE.ExtrudeGeometry(paperShape(L.w - 0.06, L.d - 0.06), {
      depth: L.t - 0.03, bevelEnabled: true, bevelThickness: 0.015,
      bevelSize: 0.03, bevelSegments: 1, curveSegments: 4
    });
    plateGeo.rotateX(-Math.PI / 2);
    const body = new THREE.Mesh(plateGeo, M.plateSide);
    body.position.y = FIELD_Y + 0.015;
    body.castShadow = false;
    body.receiveShadow = true;
    g.add(body);

    const face = new THREE.Mesh(paperGeometry(L.w - 0.06, L.d - 0.06, 0, true),
      mat(BRANDING.wordmarkTexture()));
    face.position.y = FIELD_Y + L.t + 0.002;
    face.name = 'wordmarkFace';
    g.add(face);

    // a slim shadow along the plate edge makes it sit on the paper
    const edge = lie(shadowTexture(), L.w * 1.02, L.d * 0.28, FIELD_Y + 0.012,
      { transparent: true, opacity: 0.22, depthWrite: false });
    edge.position.z = -L.d / 2 - 0.1;
    g.add(edge);

    parent.add(g);
    BRANDING.plate = g;
    return g;
  }

  /* A thick card with a pale edge and a gentle curl: the long edges cup up a
     touch and one corner lifts, as if it has just been flicked onto the board.
     Body and face share the same bend so the art never floats off the card. */
  let cardEdgeMat = null;

  function curledCard(w, d, t, faceTex, curl, cornerSign) {
    if (!cardEdgeMat) cardEdgeMat = ENGINE.toon(0xf5eedb);
    const cs = cornerSign || 1;
    function bend(x, z) {
      const ax = x / (w / 2);
      const az = z / (d / 2);
      const cup = 0.22 * ax * ax;
      const c = Math.max(0, (cs * ax - az) * 0.5);
      return curl * (cup + Math.pow(c, 2.6));
    }

    const g = new THREE.Group();

    const bodyGeo = paperGeometry(w, d, t, false);
    const bp = bodyGeo.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      bp.setY(i, bp.getY(i) + bend(bp.getX(i), bp.getZ(i)));
    }
    bodyGeo.computeVertexNormals();
    const body = new THREE.Mesh(bodyGeo, cardEdgeMat);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const faceGeo = paperGeometry(w, d, 0, true);
    const fp = faceGeo.attributes.position;
    for (let i = 0; i < fp.count; i++) {
      fp.setY(i, t + 0.0025 + bend(fp.getX(i), fp.getZ(i)));
    }
    faceGeo.computeVertexNormals();
    g.add(new THREE.Mesh(faceGeo, mat(faceTex)));
    return g;
  }

  function buildCards(parent) {
    const T = 0.05;

    function place(cfg, faceTex, backTex, name, corner) {
      // a second card underneath, face down and knocked askew
      const under = curledCard(cfg.w, cfg.d, T * 0.8, backTex, 0.025, -corner);
      under.position.set(cfg.x - Math.sin(cfg.rot) * 0.18, FIELD_Y, cfg.z - Math.cos(cfg.rot) * 0.18);
      under.rotation.y = cfg.rot + corner * 0.13;
      parent.add(under);

      const card = curledCard(cfg.w, cfg.d, T, faceTex, 0.085, corner);
      card.position.set(cfg.x, FIELD_Y + T * 0.8 + 0.002, cfg.z);
      card.rotation.y = cfg.rot;
      card.name = name;
      parent.add(card);

      const sh = contactShadow(cfg.w * 1.12, cfg.d * 1.2, 0.24);
      sh.position.set(cfg.x, FIELD_Y + 0.003, cfg.z);
      sh.rotation.z = cfg.rot;
      parent.add(sh);
      return card;
    }

    BRANDING.chanceCard = place(LAY.chanceCard, BRANDING.chanceFaceTexture(), chanceBackTexture(), 'chanceCard', 1);
    BRANDING.chestCard = place(LAY.chestCard, BRANDING.chestFaceTexture(), chestBackTexture(), 'chestCard', -1);
  }

  function buildDeck(parent, cfg, backTex) {
    const g = new THREE.Group();
    g.position.set(cfg.x, FIELD_Y, cfg.z);
    g.rotation.y = cfg.rot;
    const geo = paperGeometry(cfg.w, cfg.d, 0.036, false);
    const n = 7;
    const layers = new THREE.InstancedMesh(geo, M.paper, n);
    const matrix = new THREE.Matrix4();
    const rotation = new THREE.Quaternion();
    for (let i = 0; i < n; i++) {
      rotation.setFromAxisAngle(V_UP, (i / n - 0.5) * 0.10);
      matrix.compose(new THREE.Vector3(i * 0.014, i * 0.038, 0), rotation, new THREE.Vector3(1, 1, 1));
      layers.setMatrixAt(i, matrix);
    }
    layers.castShadow = true;
    layers.receiveShadow = true;
    g.add(layers);
    const face = new THREE.Mesh(paperGeometry(cfg.w, cfg.d, 0, true), mat(backTex));
    // Leave a physical gap above the top sheet rather than sharing its depth.
    face.position.set((n - 1) * 0.014, (n - 1) * 0.038 + 0.0385, 0);
    face.rotation.y = ((n - 1) / n - 0.5) * 0.10;
    g.add(face);
    parent.add(g);
    return g;
  }

  function buildDecks(parent) {
    BRANDING.chanceDeck = buildDeck(parent, LAY.chanceDeck, chanceBackTexture());
    BRANDING.chanceDeck.name = 'chanceDeck';
    BRANDING.chestDeck = buildDeck(parent, LAY.chestDeck, chestBackTexture());
    BRANDING.chestDeck.name = 'chestDeck';
  }

  function buildMoney(parent) {
    const notes = [
      { v: 100, x: -2.75, z: 6.55, rot: 0.38, y: 0.000 },
      { v: 500, x: -1.25, z: 7.05, rot: -0.07, y: 0.004 },
      { v: 100, x: 0.35, z: 6.40, rot: -0.42, y: 0.000 }
    ];
    const g = new THREE.Group();
    g.name = 'moneyNotes';
    notes.forEach(function (n) {
      const note = cardBody(1.95, 0.86, 0.012, BRANDING.moneyTexture(n.v), M.paperEdge);
      note.position.set(n.x, FIELD_Y + 0.012 + n.y, n.z);
      note.rotation.y = n.rot;
      g.add(note);
    });
    parent.add(g);
    BRANDING.notes = g;
  }


  /* ---------------- Mr Monopoly (Rich Uncle Pennybags) ---------------- */
  /* Modelled in "model units" (~1.95 tall, face toward +z, feet at y = 0) and
     scaled up as a whole. Hierarchy:

       group (world placement, yaw, scale)
         legs, shoes, spats, contact shadow           static
         cane pivot  (at the planted tip; re-aimed at the glove every frame)
         body        (pivot at the hips: weight shift)
           chest     (belly lathe, V shirt front, lapels, buttons: breathing)
           tails     (swallow tails, pivot at the back waist: coat sway)
           collar, bow tie
           arm.pivot -> upper sleeve -> arm.elbow -> forearm, cuff -> arm.hand
           head      (pivot at the neck)
             skull, cheeks, nose, chin, ears, eyes (blink), brows,
             walrus moustache, side hair, monocle + chain
             hat     (tilted, gold band)                                   */

  const V_UP = new THREE.Vector3(0, 1, 0);

  function bone(a, b, r1, r2, material) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length() || 0.001;
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, len, 14, 1), material);
    mesh.position.copy(a).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(V_UP, dir.clone().normalize());
    return mesh;
  }

  /* A tube along a smooth curve whose radius follows radiusAt(u), u = 0..1.
     Built from TubeGeometry at radius 1, then every ring is rescaled about its
     own centre; the original (radial) normals are kept so there is no seam. */
  function taperTube(points, radiusAt, tubular, radial) {
    const curve = new THREE.CatmullRomCurve3(points.map(function (p) {
      return new THREE.Vector3(p[0], p[1], p[2]);
    }));
    const geo = new THREE.TubeGeometry(curve, tubular, 1, radial, false);
    const pos = geo.attributes.position;
    const P = new THREE.Vector3();
    const V = new THREE.Vector3();
    for (let i = 0; i <= tubular; i++) {
      curve.getPointAt(i / tubular, P);
      const r = radiusAt(i / tubular);
      for (let j = 0; j <= radial; j++) {
        const k = i * (radial + 1) + j;
        V.fromBufferAttribute(pos, k).sub(P).multiplyScalar(r).add(P);
        pos.setXYZ(k, V.x, V.y, V.z);
      }
    }
    pos.needsUpdate = true;
    geo.computeBoundingSphere();
    return geo;
  }

  // belly profile [radius, y] — a pear: narrow chest, big round tummy
  const PB_PROFILE = [
    [0.02, 0.36], [0.17, 0.375], [0.265, 0.43], [0.32, 0.52], [0.338, 0.62],
    [0.325, 0.74], [0.285, 0.86], [0.225, 0.96], [0.15, 1.035], [0.02, 1.07]
  ];
  const PB_DEPTH = 0.86;           // belly is a little flatter front-to-back
  // model ~1.95 tall -> ~2.9 world units: still towers over the ~1 unit
  // tokens, but his hat stays inside first-person frames from the street
  const PB_SCALE = 1.5;

  function pbRadius(y) {
    const p = PB_PROFILE;
    if (y <= p[0][1]) return p[0][0];
    for (let i = 1; i < p.length; i++) {
      if (y <= p[i][1]) {
        const k = (y - p[i - 1][1]) / (p[i][1] - p[i - 1][1]);
        return p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k;
      }
    }
    return p[p.length - 1][0];
  }

  function smooth01(a, b, x) {
    const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return k * k * (3 - 2 * k);
  }

  function buildPennybags(parent) {
    const T = ENGINE.toon;
    const PM = {
      coat: T(0x24232b),
      satin: T(0x3b3a48),
      trouser: T(0x45444f),
      shoe: T(0x18171c),
      shirt: T(0xfdf9ef),
      glove: T(0xffffff),
      hair: T(0xf7f6f0),
      skin: T(0xf7c9a2),
      rosy: T(0xf3ad8e),
      nose: T(0xee9c7d),
      ear: T(0xeeb48c),
      eyeW: T(0xffffff),
      pupil: T(0x15141a),
      red: T(0xd8262c),
      redDeep: T(0xa8161d),
      gold: T(0xf1b51c),
      hat: T(0x1e1d24),
      hatEdge: T(0x4b4a5a),
      cane: T(0x16151a),
      glass: new THREE.MeshBasicMaterial({
        color: 0xcfe8ff, transparent: true, opacity: 0.22, depthWrite: false
      })
    };

    const SPH = new THREE.SphereGeometry(1, 16, 12);
    const SPH_HI = new THREE.SphereGeometry(1, 28, 20);
    const SPH_S = new THREE.SphereGeometry(1, 10, 8);

    function part(to, geo, m, x, y, z, sx, sy, sz, cast) {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x || 0, y || 0, z || 0);
      if (sx !== undefined) mesh.scale.set(sx, sy, sz);
      mesh.castShadow = !!cast;
      mesh.receiveShadow = true;
      to.add(mesh);
      return mesh;
    }
    function blob(to, m, rx, ry, rz, x, y, z, cast) {
      return part(to, SPH, m, x, y, z, rx, ry, rz, cast);
    }
    function dot(to, m, r, x, y, z) {
      return part(to, SPH_S, m, x, y, z, r, r, r, false);
    }

    const g = new THREE.Group();
    g.name = 'pennybags';

    /* ---- legs, spats and tiny shoes ---- */
    const legGeo = new THREE.CapsuleGeometry(0.072, 0.22, 3, 12);
    [-1, 1].forEach(function (s) {
      const leg = part(g, legGeo, PM.trouser, s * 0.105, 0.27, 0, undefined, undefined, undefined, true);
      leg.rotation.z = s * 0.05;
      const shoe = blob(g, PM.shoe, 0.084, 0.052, 0.138, s * 0.118, 0.048, 0.055, true);
      shoe.rotation.y = s * 0.16;
      blob(g, PM.shirt, 0.078, 0.042, 0.094, s * 0.112, 0.088, 0.022, false).rotation.y = s * 0.16;
    });
    const spatButtons = new THREE.InstancedMesh(SPH_S, PM.shoe, 4);
    const buttonMatrix = new THREE.Matrix4();
    [-1, 1].forEach(function (s, side) {
      [0, 1].forEach(function (i) {
        buttonMatrix.compose(new THREE.Vector3(s * 0.145, 0.095, 0.095 - i * 0.045),
          new THREE.Quaternion(), new THREE.Vector3(0.009, 0.009, 0.009));
        spatButtons.setMatrixAt(side * 2 + i, buttonMatrix);
      });
    });
    g.add(spatButtons);

    /* ---- body: pivot at the hips ---- */
    const body = new THREE.Group();
    body.position.y = 0.4;
    g.add(body);
    const B = new THREE.Group();          // model-space offset inside the hip pivot
    B.position.y = -0.4;
    body.add(B);

    const chest = new THREE.Group();
    chest.position.y = 0.4;
    B.add(chest);
    const C = new THREE.Group();
    C.position.y = -0.4;
    chest.add(C);

    // belly / tailcoat body
    const bellyGeo = new THREE.LatheGeometry(PB_PROFILE.map(function (p) {
      return new THREE.Vector2(p[0], p[1]);
    }), 30);
    part(C, bellyGeo, PM.coat, 0, 0, 0, 1, 1, PB_DEPTH, true);

    // white shirt front: a lathe slice of the belly whose angular width
    // narrows toward the bottom, so it reads as a V between the lapels
    const SHIRT_Y0 = 0.56;
    const shirtPts = [];
    for (let y = SHIRT_Y0; y <= 1.05 + 1e-6; y += 0.035) {
      shirtPts.push(new THREE.Vector2(pbRadius(y) * 1.022 + 0.002, y));
    }
    const shirtGeo = new THREE.LatheGeometry(shirtPts, 22, -0.8, 1.6);
    const sp = shirtGeo.attributes.position;
    function shirtHalf(y) {
      return 0.8 * (0.06 + 0.94 * smooth01(SHIRT_Y0, 1.0, y));
    }
    for (let i = 0; i < sp.count; i++) {
      const x = sp.getX(i);
      const y = sp.getY(i);
      const z = sp.getZ(i);
      const r = Math.sqrt(x * x + z * z);
      const phi = Math.atan2(x, z) * (shirtHalf(y) / 0.8);
      sp.setXYZ(i, Math.sin(phi) * r, y, Math.cos(phi) * r);
    }
    shirtGeo.computeVertexNormals();
    part(C, shirtGeo, PM.shirt, 0, 0, 0, 1, 1, PB_DEPTH, false);

    // satin lapels rolling along both edges of the V
    [-1, 1].forEach(function (s) {
      const pts = [];
      [0.585, 0.66, 0.76, 0.86, 0.95, 1.01].forEach(function (y) {
        const phi = s * shirtHalf(y);
        const r = pbRadius(y) * 1.03 + 0.004;
        pts.push([Math.sin(phi) * r, y, Math.cos(phi) * r * PB_DEPTH]);
      });
      const lap = new THREE.Mesh(taperTube(pts, function (u) {
        return 0.011 + 0.026 * Math.sin(Math.PI * Math.min(1, 0.18 + u * 0.75));
      }, 20, 8), PM.satin);
      lap.receiveShadow = true;
      C.add(lap);
    });

    // gold buttons, double-breasted, below the V
    [[0.53, 0.2], [0.445, 0.22]].forEach(function (b) {
      [-1, 1].forEach(function (s) {
        const phi = s * b[1];
        const r = pbRadius(b[0]) + 0.012;
        dot(C, PM.gold, 0.026, Math.sin(phi) * r, b[0], Math.cos(phi) * r * PB_DEPTH);
      });
    });

    // wing collar and red bow tie
    part(B, new THREE.CylinderGeometry(0.12, 0.155, 0.08, 22), PM.shirt, 0, 1.045, 0.005, 1, 1, 0.95, false);
    const bow = new THREE.Group();
    bow.position.set(0, 0.99, 0.19);
    bow.rotation.x = -0.25;
    B.add(bow);
    const wingGeo = new THREE.ConeGeometry(0.062, 0.125, 16);
    [-1, 1].forEach(function (s) {
      const w = part(bow, wingGeo, PM.red, s * 0.062, 0, 0, 1, 1, 0.62, true);
      w.rotation.z = s * Math.PI / 2;
    });
    dot(bow, PM.redDeep, 0.03, 0, 0, 0.012);

    /* ---- swallow tails, flaring out behind ---- */
    const tails = new THREE.Group();
    tails.position.set(0, 0.7, -0.2);
    B.add(tails);
    // Each tail is a slice of a flared cone behind the legs. Its angular width
    // shrinks toward the hem, so the pair reads as a split swallowtail from
    // any angle instead of a flat board seen edge-on.
    const tailMat = ENGINE.toon(0x24232b, { side: THREE.DoubleSide });
    const TAIL_TOP = 0.66;
    const TAIL_HEM = 0.1;
    const tailPts = [];
    for (let i = 0; i <= 10; i++) {
      const k = i / 10;
      const y = TAIL_TOP + (TAIL_HEM - TAIL_TOP) * k;
      tailPts.push(new THREE.Vector2(0.29 + 0.1 * Math.pow(k, 0.8), y));
    }
    [-1, 1].forEach(function (s) {
      const centre = Math.PI + s * 0.5;
      const half = 0.46;
      const geo = new THREE.LatheGeometry(tailPts, 14, centre - half, half * 2);
      const tp = geo.attributes.position;
      for (let i = 0; i < tp.count; i++) {
        const x = tp.getX(i), y = tp.getY(i), z = tp.getZ(i);
        const r = Math.sqrt(x * x + z * z);
        const k = Math.min(1, Math.max(0, (TAIL_TOP - y) / (TAIL_TOP - TAIL_HEM)));
        let phi = Math.atan2(x, z);
        if (phi < 0 && centre > Math.PI * 0.75) phi += Math.PI * 2;
        // narrow toward the hem, pinching to the outer edge for a swept point
        const w = 1 - 0.86 * Math.pow(k, 1.3);
        const edge = centre + s * half;
        const nphi = edge + (phi - edge) * w;
        tp.setXYZ(i, Math.sin(nphi) * r, y, Math.cos(nphi) * r);
      }
      geo.computeVertexNormals();
      const tl = new THREE.Mesh(geo, tailMat);
      tl.scale.z = PB_DEPTH;
      tl.position.set(0, -0.7, 0.2);   // undo the tails pivot offset
      tl.castShadow = true;
      tl.receiveShadow = true;
      tails.add(tl);
    });

    /* ---- arms ---- */
    const upperGeo = new THREE.CapsuleGeometry(0.07, 0.17, 3, 12);
    upperGeo.translate(0, -0.12, 0);
    const foreGeo = new THREE.CapsuleGeometry(0.062, 0.14, 3, 12);
    foreGeo.translate(0, -0.1, 0);
    const cuffGeo = new THREE.CylinderGeometry(0.071, 0.069, 0.05, 16);
    const gloveCuffGeo = new THREE.CylinderGeometry(0.086, 0.068, 0.05, 16);
    const thumbGeo = new THREE.CapsuleGeometry(0.024, 0.045, 2, 8);

    function arm(s) {
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.285, 0.905, 0);
      B.add(pivot);
      dot(pivot, PM.coat, 0.086, 0, 0, 0).castShadow = true;
      part(pivot, upperGeo, PM.coat, 0, 0, 0, undefined, undefined, undefined, true);

      const elbow = new THREE.Group();
      elbow.position.y = -0.25;
      pivot.add(elbow);
      part(elbow, foreGeo, PM.coat, 0, 0, 0, undefined, undefined, undefined, true);
      part(elbow, cuffGeo, PM.shirt, 0, -0.225, 0);

      const hand = new THREE.Group();
      hand.position.y = -0.255;
      elbow.add(hand);
      part(hand, gloveCuffGeo, PM.glove, 0, -0.012, 0, undefined, undefined, undefined, true);
      blob(hand, PM.glove, 0.074, 0.082, 0.052, 0, -0.075, 0.004, true);
      [-0.036, 0, 0.036].forEach(function (fx, i) {
        blob(hand, PM.glove, 0.024, 0.036, 0.026, fx, -0.152 + Math.abs(i - 1) * 0.008, 0.006, false);
      });
      const th = part(hand, thumbGeo, PM.glove, -s * 0.068, -0.068, 0.022);
      th.rotation.z = -s * 0.7;

      const anchor = new THREE.Object3D();
      anchor.position.set(0, -0.118, 0.004);
      hand.add(anchor);
      return { pivot: pivot, elbow: elbow, hand: hand, anchor: anchor };
    }
    const armR = arm(-1);   // his right (viewer's left): the free, waving arm
    const armL = arm(1);    // his left: hand resting on the cane

    /* ---- head, pivot at the neck ---- */
    const head = new THREE.Group();
    head.position.set(0, 1.055, 0.012);
    B.add(head);

    part(head, new THREE.CylinderGeometry(0.1, 0.11, 0.12, 14), PM.skin, 0, 0.01, 0);
    part(head, SPH_HI, PM.skin, 0, 0.255, 0.015, 0.285, 0.272, 0.27, true);   // skull
    [-1, 1].forEach(function (s) {
      blob(head, PM.rosy, 0.095, 0.085, 0.08, s * 0.14, 0.19, 0.175, false);  // jowls
      blob(head, PM.ear, 0.03, 0.066, 0.05, s * 0.281, 0.265, -0.005, false).rotation.y = s * 0.3;
    });
    blob(head, PM.skin, 0.11, 0.08, 0.09, 0, 0.065, 0.16, false);              // chin
    part(head, SPH_HI, PM.nose, 0, 0.235, 0.3, 0.088, 0.08, 0.084, true);            // nose
    dot(head, PM.eyeW, 0.016, 0.03, 0.262, 0.37);                             // nose shine

    // eyes, each in its own group so it can blink about its centre
    const eyes = [];
    [-1, 1].forEach(function (s) {
      const e = new THREE.Group();
      e.position.set(s * 0.095, 0.335, 0.245);
      head.add(e);
      blob(e, PM.eyeW, 0.05, 0.058, 0.04, 0, 0, 0, false);
      blob(e, PM.pupil, 0.026, 0.032, 0.014, s * -0.006, -0.004, 0.038, false);
      dot(e, PM.eyeW, 0.009, 0.01, 0.012, 0.05);
      eyes.push(e);
    });

    // arched, bushy white brows
    const brows = new THREE.Group();
    head.add(brows);
    [-1, 1].forEach(function (s) {
      const pts = [
        [s * 0.03, 0.405, 0.228], [s * 0.085, 0.442, 0.215],
        [s * 0.135, 0.44, 0.195], [s * 0.178, 0.405, 0.158]
      ];
      const b = new THREE.Mesh(taperTube(pts, function (u) {
        return 0.008 + 0.024 * Math.sin(Math.PI * Math.min(1, 0.16 + u * 0.92));
      }, 16, 8), PM.hair);
      b.castShadow = false;
      brows.add(b);
    });

    // walrus moustache: two thick, swept lobes meeting under the nose
    [-1, 1].forEach(function (s) {
      const pts = [
        [s * 0.012, 0.172, 0.305], [s * 0.085, 0.158, 0.292],
        [s * 0.165, 0.118, 0.248], [s * 0.232, 0.122, 0.178],
        [s * 0.272, 0.172, 0.108]
      ];
      const lobe = new THREE.Mesh(taperTube(pts, function (u) {
        return 0.012 + 0.07 * Math.pow(1 - u, 0.85) * (0.82 + 0.18 * Math.sin(Math.PI * u));
      }, 24, 12), PM.hair);
      lobe.castShadow = true;
      lobe.receiveShadow = true;
      lobe.scale.z = 0.9;
      head.add(lobe);
    });
    blob(head, PM.hair, 0.07, 0.05, 0.05, 0, 0.165, 0.3, false);               // centre bridge
    const smile = new THREE.Mesh(taperTube([
      [-0.095, 0.087, 0.235], [-0.05, 0.062, 0.253], [0, 0.055, 0.257],
      [0.05, 0.062, 0.253], [0.095, 0.087, 0.235]
    ], function (u) { return 0.006 + 0.004 * Math.sin(Math.PI * u); }, 16, 6), PM.pupil);
    head.add(smile);

    // fringe of white hair at the sides and back, under the hat
    [[-1, 0.33, 0.0], [1, 0.33, 0.0]].forEach(function (h) {
      blob(head, PM.hair, 0.06, 0.07, 0.08, h[0] * 0.255, h[1], -0.07, false);
      blob(head, PM.hair, 0.055, 0.06, 0.07, h[0] * 0.2, 0.36, -0.18, false);
    });
    blob(head, PM.hair, 0.13, 0.06, 0.07, 0, 0.35, -0.24, false);

    // gold monocle over his right eye, with a chain down to the collar
    const mono = new THREE.Group();
    mono.position.set(-0.095, 0.335, 0.305);
    head.add(mono);
    part(mono, new THREE.TorusGeometry(0.066, 0.012, 10, 30), PM.gold, 0, 0, 0, undefined, undefined, undefined, true);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.06, 24), PM.glass);
    glass.position.z = 0.002;
    glass.renderOrder = 2;
    mono.add(glass);
    const chain = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.158, 0.31, 0.303),
      new THREE.Vector3(-0.2, 0.2, 0.27),
      new THREE.Vector3(-0.215, 0.07, 0.215),
      new THREE.Vector3(-0.175, -0.035, 0.19),
      new THREE.Vector3(-0.12, -0.07, 0.17)
    ]), 26, 0.0055, 5, false), PM.gold);
    head.add(chain);

    /* ---- top hat, tilted back and to one side ---- */
    const hat = new THREE.Group();
    hat.position.set(0.0, 0.468, -0.012);
    head.add(hat);
    const HAT_TILT_Z = -0.13;
    const HAT_TILT_X = -0.11;
    hat.rotation.set(HAT_TILT_X, 0, HAT_TILT_Z);
    part(hat, new THREE.CylinderGeometry(0.3, 0.3, 0.024, 36), PM.hat, 0, 0, 0, 1, 1, 0.9, true);
    const roll = part(hat, new THREE.TorusGeometry(0.3, 0.017, 8, 40), PM.hat, 0, 0.006, 0, 1, 1, 0.9, false);
    roll.rotation.x = Math.PI / 2;
    roll.scale.set(1, 0.9, 1);
    part(hat, new THREE.CylinderGeometry(0.212, 0.19, 0.42, 32), PM.hat, 0, 0.222, 0, undefined, undefined, undefined, true);
    part(hat, new THREE.CylinderGeometry(0.1985, 0.1935, 0.07, 32), PM.satin, 0, 0.05, 0);
    part(hat, new THREE.BoxGeometry(0.092, 0.062, 0.012), PM.gold, 0, 0.055, 0.197);
    part(hat, new THREE.BoxGeometry(0.058, 0.032, 0.014), PM.satin, 0, 0.055, 0.204);
    const lip = part(hat, new THREE.TorusGeometry(0.205, 0.008, 6, 36), PM.hatEdge, 0, 0.43, 0);
    lip.rotation.x = Math.PI / 2;

    /* ---- black cane with a gold knob, planted on the board ---- */
    const cane = new THREE.Group();
    g.add(cane);
    const stickGeo = new THREE.CylinderGeometry(0.021, 0.016, 1, 12);
    stickGeo.translate(0, 0.5, 0);
    const stick = part(cane, stickGeo, PM.cane, 0, 0, 0, undefined, undefined, undefined, true);
    part(cane, new THREE.CylinderGeometry(0.021, 0.018, 0.045, 12), PM.gold, 0, 0.022, 0);
    const caneTop = new THREE.Group();
    cane.add(caneTop);
    dot(caneTop, PM.gold, 0.05, 0, 0.01, 0).castShadow = true;
    part(caneTop, new THREE.CylinderGeometry(0.026, 0.022, 0.03, 12), PM.gold, 0, -0.045, 0);

    /* ---- contact shadow ---- */
    const shadow = contactShadow(0.9, 0.7, 0.5);
    shadow.position.y = 0.002;
    g.add(shadow);

    /* ---- placement: just past the bare (+u) end of the plate, on the
       field, facing the wide cameras (which sit on +z around x = 0) ---- */
    const L = LAY.plate;
    const ux = Math.cos(L.rot), uz = -Math.sin(L.rot);   // plate long axis
    const vx = Math.sin(L.rot), vz = Math.cos(L.rot);    // plate short axis
    /* behind the middle of the plate, as far from the ring of tokens as the
       field allows (>= 8.4 units), so first-person frames from any street
       hold his whole figure instead of cropping his hat */
    const along = 0.0;
    const off = -(L.d / 2 + 1.1);
    g.position.set(L.x + ux * along + vx * off, FIELD_Y, L.z + uz * along + vz * off);
    const WIDE_CAM_Z = 9.5;
    const camYaw = Math.atan2(0 - g.position.x, WIDE_CAM_Z - g.position.z);
    g.rotation.y = camYaw - 0.36;            // body ~20 deg off camera, opened toward the logo
    g.scale.setScalar(PB_SCALE);
    parent.add(g);

    /* ---- performance ---- */
    const HEAD_YAW = 0.33;    // cancels the body's three-quarter turn: face to camera
    const HEAD_PITCH = -0.1;  // chin up a touch toward the raised camera
    const tmp = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const caneTip = new THREE.Vector3();

    function aimCane() {
      g.updateMatrixWorld(true);
      armL.anchor.getWorldPosition(tmp);
      g.worldToLocal(tmp);
      dir.subVectors(tmp, caneTip);
      const len = Math.max(0.05, dir.length());
      cane.position.copy(caneTip);
      cane.quaternion.setFromUnitVectors(V_UP, dir.multiplyScalar(1 / len));
      stick.scale.y = len;
      caneTop.position.y = len;
    }

    function waveEnvelope(t) {
      const ph = (t + 4.0) % 13.0;      // one wave spell every 13 s, ~3.6 s long
      return smooth01(0.0, 0.7, ph) * (1 - smooth01(2.9, 3.6, ph));
    }

    function blinkAmount(t) {
      const ph = t % 4.7;
      if (ph > 0.14) return 1;
      return 0.12 + 0.88 * Math.abs(ph / 0.07 - 1);
    }

    function lerp(a, b, k) { return a + (b - a) * k; }

    function pose(t, live) {
      const k = live ? 1 : 0;
      const sway = Math.sin(t * 0.85) * k;
      const breath = Math.sin(t * 1.7) * k;
      const w = live ? waveEnvelope(t) : 0;

      // weight shift over the hips, a hint of breathing in the belly
      body.rotation.set(Math.sin(t * 0.6 + 0.8) * 0.012 * k, 0, sway * 0.024);
      body.position.x = sway * 0.013;
      chest.scale.set(1 + breath * 0.007, 1 + breath * 0.004, 1 + breath * 0.009);

      // coat tails lag behind the sway
      tails.rotation.set(Math.sin(t * 0.85 - 0.8) * 0.05 * k, 0, -Math.sin(t * 0.85 - 0.5) * 0.045 * k);

      // free arm: knuckles on the hip at rest, then the occasional friendly wave
      armR.pivot.rotation.set(lerp(0.12, -0.3, w), 0, lerp(-0.86, -2.3, w) + sway * 0.03);
      armR.elbow.rotation.set(lerp(-0.25, 0, w), 0, lerp(1.32, -0.32 + Math.sin(t * 6.4) * 0.34, w));
      armR.hand.rotation.set(0, lerp(0.5, -0.25, w), lerp(0.5, 0, w));

      // cane arm: braced on the knob, breathing with him
      armL.pivot.rotation.set(-0.42 + Math.sin(t * 0.85 + 1.0) * 0.025 * k, 0, 0.4 - sway * 0.02);
      armL.elbow.rotation.set(-0.5 + Math.sin(t * 0.85 + 1.4) * 0.02 * k, 0, 0);
      armL.hand.rotation.set(0.35, 0, 0);

      // head: slow look-around, settling on the camera while he waves
      const look = (Math.sin(t * 0.37) * 0.13 + Math.sin(t * 0.13 + 2.0) * 0.07) * k * (1 - w);
      head.rotation.set(
        HEAD_PITCH + Math.sin(t * 0.53) * 0.035 * k - w * 0.04,
        HEAD_YAW + look - w * 0.06,
        Math.sin(t * 0.29) * 0.03 * k + w * 0.07
      );
      brows.position.y = w * 0.012;
      hat.rotation.set(HAT_TILT_X, 0, HAT_TILT_Z + Math.sin(t * 0.85 - 1.1) * 0.012 * k);

      const blink = live ? blinkAmount(t) : 1;
      eyes[0].scale.y = blink;
      eyes[1].scale.y = blink;

      aimCane();
    }

    // rest pose, then plant the cane tip just ahead of and outside the glove
    pose(0, false);
    g.updateMatrixWorld(true);
    armL.anchor.getWorldPosition(tmp);
    g.worldToLocal(tmp);
    caneTip.set(tmp.x + 0.1, 0, tmp.z + 0.12);
    aimCane();

    let rested = true;
    function update(dt, t) {
      if (ENGINE.reduce) {
        if (!rested) { pose(0, false); rested = true; }
        return;
      }
      rested = false;
      pose(t, true);
    }

    const out = {
      group: g, head: head, baseY: FIELD_Y, update: update,
      refs: { body: body, chest: chest, tails: tails, head: head, hat: hat, armR: armR, armL: armL, cane: cane }
    };
    BRANDING.pennybags = out;
    return out;
  }

  /* ---------------- board furniture ---------------- */
  function jailSignTexture() {
    return tex('jailSign', 512, 160, function (ctx, W, H) {
      ctx.fillStyle = '#24382f';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 8;
      rr(ctx, 10, 10, W - 20, H - 20, 10);
      ctx.stroke();
      ctx.fillStyle = '#f6ecd4';
      ctx.font = '900 106px ' + HEAVY;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('JAIL', W / 2, H / 2 + 4);
      ctx.strokeStyle = 'rgba(246,236,212,0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 24, W - 48, H - 48);
    });
  }

  function buildJail(parent) {
    const g = new THREE.Group();
    g.name = 'jailCell';
    const T = WORLD_CONST.TOP_Y;

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.07, 0.92), M.steel);
    base.position.y = 0.035;
    base.receiveShadow = true;
    g.add(base);

    const barGeo = new THREE.CylinderGeometry(0.036, 0.036, 1.0, 8);
    for (let i = 0; i < 6; i++) {
      const bar = new THREE.Mesh(barGeo, M.steel);
      bar.position.set(-0.60 + i * 0.24, 0.55, 0);
      bar.castShadow = true;
      g.add(bar);
    }

    const top = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.09, 0.10), M.brass);
    top.position.y = 1.06;
    top.castShadow = true;
    g.add(top);

    [-1, 1].forEach(function (s) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.05, 0.10), M.steel);
      post.position.set(s * 0.75, 0.55, 0);
      g.add(post);
    });

    // sign board on top
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.34, 0.07), M.brass);
    board.position.set(0, 1.28, 0);
    board.castShadow = true;
    g.add(board);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.29), mat(jailSignTexture()));
    face.position.set(0, 1.28, 0.041);
    g.add(face);

    g.add(contactShadow(1.9, 1.2, 0.3));

    g.position.set(-12.0, T, 12.0);
    g.rotation.y = Math.PI * 0.75;
    parent.add(g);
    BRANDING.jailCell = g;
    return g;
  }

  function buildCar(parent) {
    const g = new THREE.Group();
    g.name = 'freeParkingCar';
    const T = WORLD_CONST.TOP_Y;
    // Each component is a simple painted wooden toy shape; bake the static
    // pieces by shared material to keep the richer silhouette inexpensive.
    function add(geo, material, pos, scale, rotation) {
      const m = new THREE.Mesh(geo, material);
      m.position.set(pos[0], pos[1], pos[2]);
      if (scale) m.scale.set(scale[0], scale[1], scale[2]);
      if (rotation) m.rotation.set(rotation[0], rotation[1], rotation[2]);
      g.add(m);
      return m;
    }
    const ball = new THREE.SphereGeometry(1, 16, 10);
    const cube = new THREE.BoxGeometry(1, 1, 1);
    add(ball, M.carRed, [0, 0.25, 0], [0.43, 0.20, 0.76]);
    add(ball, M.carRed, [0, 0.37, 0.37], [0.34, 0.13, 0.38]);
    add(ball, M.carRed, [0, 0.36, -0.48], [0.36, 0.13, 0.24]);
    add(ball, M.ink, [0, 0.408, -0.18], [0.29, 0.065, 0.30]);
    // Framed windscreen and a narrow hand-painted bonnet glint.
    add(cube, M.steel, [0, 0.51, 0.12], [0.59, 0.25, 0.035], [-0.16, 0, 0]);
    add(cube, M.carCream, [0, 0.515, 0.142], [0.51, 0.18, 0.015], [-0.16, 0, 0]);
    add(ball, M.carCream, [-0.14, 0.485, 0.40], [0.09, 0.007, 0.22]);

    const wheelGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.12, 16);
    const hubGeo = new THREE.CylinderGeometry(0.082, 0.082, 0.013, 16);
    const hubCentre = new THREE.CylinderGeometry(0.034, 0.034, 0.016, 12);
    [[-0.42, 0.40], [0.42, 0.40], [-0.42, -0.36], [0.42, -0.36]].forEach(function (p) {
      const sign = Math.sign(p[0]);
      add(wheelGeo, M.tyre, [p[0], 0.15, p[1]], null, [0, 0, Math.PI / 2]);
      add(hubGeo, M.steel, [p[0] + sign * 0.066, 0.15, p[1]], null, [0, 0, Math.PI / 2]);
      add(hubCentre, M.carCream, [p[0] + sign * 0.075, 0.15, p[1]], null, [0, 0, Math.PI / 2]);
    });
    // Chrome bumper, grille and round headlamps.
    add(cube, M.steel, [0, 0.20, 0.72], [0.72, 0.055, 0.07]);
    add(cube, M.steel, [0, 0.20, -0.72], [0.66, 0.055, 0.07]);
    add(cube, M.steel, [0, 0.30, 0.708], [0.28, 0.15, 0.025]);
    [-0.085, -0.042, 0, 0.042, 0.085].forEach(function (x) {
      add(cube, M.ink, [x, 0.30, 0.724], [0.012, 0.11, 0.006]);
    });
    [-1, 1].forEach(function (s) {
      add(ball, M.steel, [s * 0.27, 0.32, 0.65], [0.09, 0.09, 0.055]);
      add(ball, M.carCream, [s * 0.27, 0.32, 0.698], [0.065, 0.065, 0.025]);
    });
    add(ball, M.skin, [0, 0.56, -0.16], [0.11, 0.12, 0.11]);
    add(new THREE.CylinderGeometry(0.13, 0.12, 0.075, 12), M.carRed, [0, 0.67, -0.16]);

    const batches = new Map();
    g.children.slice().forEach(function (m) {
      m.updateMatrix();
      let geo = m.geometry.clone();
      geo.applyMatrix4(m.matrix);
      if (geo.index) { const expanded = geo.toNonIndexed(); geo.dispose(); geo = expanded; }
      let batch = batches.get(m.material);
      if (!batch) { batch = { p: [], n: [] }; batches.set(m.material, batch); }
      batch.p.push(...geo.attributes.position.array);
      batch.n.push(...geo.attributes.normal.array);
      geo.dispose();
      g.remove(m);
    });
    batches.forEach(function (batch, material) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(batch.p, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(batch.n, 3));
      const mesh = new THREE.Mesh(geo, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    });
    // Source geometries were only used for baking.
    [ball, cube, wheelGeo, hubGeo, hubCentre].forEach(function (geo) { geo.dispose(); });

    g.add(contactShadow(1.35, 1.8, 0.3));

    g.position.set(-11.9, T, -11.9);
    g.rotation.y = Math.PI * 0.25;
    parent.add(g);
    BRANDING.car = g;
    return g;
  }

  function buildDeeds(parent) {
    const cfg = LAY.deeds;
    const g = new THREE.Group();
    g.name = 'deedStack';
    g.position.set(cfg.x, FIELD_Y, cfg.z);
    g.rotation.y = cfg.rot;

    const geo = paperGeometry(cfg.w, cfg.d, 0.028, false);
    const stack = new THREE.InstancedMesh(geo, M.paper, 4);
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < 4; i++) {
      matrix.compose(new THREE.Vector3(i * 0.025, i * 0.03, 0),
        new THREE.Quaternion().setFromAxisAngle(V_UP, (i / 4 - 0.5) * 0.12),
        new THREE.Vector3(1, 1, 1));
      stack.setMatrixAt(i, matrix);
    }
    stack.castShadow = true;
    stack.receiveShadow = true;
    g.add(stack);
    const top = new THREE.Mesh(paperGeometry(cfg.w, cfg.d, 0, true), mat(deedTexture('deed')));
    top.position.set(0.075, 0.12, 0);
    top.rotation.y = (3 / 4 - 0.5) * 0.12;
    g.add(top);
    parent.add(g);

    const mortgage = cardBody(cfg.w, cfg.d, 0.022, deedTexture('mortgage'), M.paperEdge);
    mortgage.position.set(-6.55, FIELD_Y + 0.006, 8.55);
    mortgage.rotation.y = 0.22;
    parent.add(mortgage);

    const sh = contactShadow(cfg.w * 1.35, cfg.d * 1.15, 0.22);
    sh.position.set(cfg.x, FIELD_Y + 0.012, cfg.z);
    sh.rotation.z = cfg.rot;
    parent.add(sh);

    BRANDING.deeds = g;
    BRANDING.mortgageCard = mortgage;
  }

  function buildGoArrow(parent) {
    const a = LAY.arrow;
    const arrow = new THREE.Group();
    const outline = new THREE.Shape();
    [[486, 74], [252, 74], [252, 22], [26, 100], [252, 178], [252, 126], [486, 126]].forEach(function (p, i) {
      const x = (p[0] / 512 - 0.5) * a.w;
      const y = (0.5 - p[1] / 200) * a.d;
      if (!i) outline.moveTo(x, y); else outline.lineTo(x, y);
    });
    outline.closePath();
    const geo = new THREE.ExtrudeGeometry(outline, { depth: 0.035, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const edge = new THREE.Mesh(geo, M.plateSide);
    edge.position.y = FIELD_Y + 0.005;
    arrow.add(edge);
    const face = lie(goArrowTexture(), a.w, a.d, FIELD_Y + 0.042,
      { transparent: true, depthWrite: false });
    arrow.add(face);
    arrow.position.x = a.x;
    arrow.position.z = a.z;
    // Aim the head at the GO corner (the local -x is the arrow tip).
    const corner = WORLD_CONST.RING;
    arrow.rotation.y = Math.atan2(corner - a.z, a.x - corner);
    arrow.name = 'goArrow';
    parent.add(arrow);
    BRANDING.goArrow = arrow;
  }

  /* ---------------- build ---------------- */
  BRANDING.build = function (scene, WORLD) {
    const WC = (WORLD && WORLD.const) || {};
    WORLD_CONST = {
      L: WC.L || 26,
      CW: WC.CW || 2.7,
      INSET: WC.INSET || 10.3,
      RING: WC.RING || 11.65,
      TOP_Y: WC.TOP_Y === undefined ? 0.55 : WC.TOP_Y,
      HALF: WC.HALF || 13
    };
    makeMaterials();

    const group = new THREE.Group();
    group.name = 'branding';
    scene.add(group);

    buildField(group);
    buildLogo(group);
    buildCards(group);
    buildDecks(group);
    buildMoney(group);
    const penny = buildPennybags(group);
    buildJail(group);
    buildCar(group);
    buildDeeds(group);
    buildGoArrow(group);

    let visible = true;

    const api = {
      group: group,
      pennybags: penny.group,
      root: group,
      plate: BRANDING.plate,
      character: penny.group,
      cards: [BRANDING.chanceCard, BRANDING.chestCard],
      setVisible: function (v) {
        visible = !!v;
        group.visible = visible;
      },
      update: function (dt, t) {
        if (!visible || !penny) return;
        penny.update(dt, t || 0);
      }
    };

    BRANDING.group = group;
    BRANDING.setVisible = api.setVisible;
    BRANDING.update = api.update;
    BRANDING.layout = LAY;

    return api;
  };

  /* extra reusable art, for the main session to composite where it likes */
  BRANDING.chanceBackTexture = chanceBackTexture;
  BRANDING.chestBackTexture = chestBackTexture;
  BRANDING.deedTexture = deedTexture;
  BRANDING.fieldTexture = fieldTexture;
  BRANDING.goArrowTexture = goArrowTexture;
  BRANDING.jailSignTexture = jailSignTexture;
})();


