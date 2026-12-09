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
  BRANDING.wordmarkTexture = function () {
    return tex('wordmark', 1024, 240, function (ctx, W, H) {
      // the plate itself: red, flat, with a thin ivory keyline
      ctx.fillStyle = RED;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(120,12,16,0.55)';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, W - 6, H - 6);
      ctx.strokeStyle = IVORY;
      ctx.lineWidth = 4;
      ctx.strokeRect(14, 14, W - 28, H - 28);

      // word sits a touch left of centre so the plate has a bare end where
      // Mr Monopoly stands, with the registered mark at the top-right
      const wordW = W * 0.80;
      trackedText(ctx, 'MONOPOLY', W * 0.475, H * 0.545, H * 0.70, 0.012, {
        fill: '#fffdf7',
        stroke: '#fffdf7',
        strokeW: H * 0.035,
        shadow: 'rgba(110,10,14,0.55)',
        width: wordW
      });

      ctx.fillStyle = '#fffdf7';
      ctx.font = '700 ' + Math.round(H * 0.115) + 'px ' + SANS;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('\u00AE', W * 0.945, H * 0.185);
    });
  };

  function tradeMarkTexture() {
    return tex('trademark', 1024, 128, function (ctx, W, H) {
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(40,52,38,0.82)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      trackedText(ctx, 'Registered Trade Mark of Parker Brothers', W / 2, H * 0.30,
        Math.round(H * 0.30), 0.05, { fill: 'rgba(40,52,38,0.82)', weight: 600, font: SANS });
      trackedText(ctx, 'TRADE MARK', W / 2, H * 0.70,
        Math.round(H * 0.24), 0.35, { fill: 'rgba(40,52,38,0.62)', weight: 700, font: SANS });
    });
  }

  /* ---------------- card faces ---------------- */
  BRANDING.chanceFaceTexture = function () {
    return tex('chanceFace', 1024, 658, function (ctx, W, H) {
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

      trackedText(ctx, '\u00A9 1935  PARKER BROTHERS', W / 2, 678, 14, 0.16, {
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
    arrow: { x: 9.15, z: 9.45, rot: 0, w: 2.2, d: 0.86 }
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

  function cardBody(w, d, t, topTex, sideMat) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), sideMat);
    body.position.y = t / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    g.add(lie(topTex, w * 0.998, d * 0.998, t + 0.006));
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

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(L.w, L.t, L.d),
      M.plateSide
    );
    body.position.y = FIELD_Y + L.t / 2;
    body.castShadow = false;
    body.receiveShadow = true;
    g.add(body);

    const face = lie(BRANDING.wordmarkTexture(), L.w, L.d, FIELD_Y + L.t + 0.006);
    face.name = 'wordmarkFace';
    g.add(face);

    const trade = lie(tradeMarkTexture(), L.w * 0.68, 1.0, FIELD_Y + 0.02,
      { transparent: true, depthWrite: false });
    trade.position.z = L.d / 2 + 0.55;
    g.add(trade);

    // a slim shadow along the plate edge makes it sit on the paper
    const edge = lie(shadowTexture(), L.w * 1.02, L.d * 0.28, FIELD_Y + 0.012,
      { transparent: true, opacity: 0.22, depthWrite: false });
    edge.position.z = -L.d / 2 - 0.1;
    g.add(edge);

    parent.add(g);
    BRANDING.plate = g;
    return g;
  }

  function buildCards(parent) {
    const c = LAY.chanceCard;
    const chance = cardBody(c.w, c.d, 0.028, BRANDING.chanceFaceTexture(), M.paperEdge);
    chance.position.set(c.x, FIELD_Y, c.z);
    chance.rotation.y = c.rot;
    chance.name = 'chanceCard';
    parent.add(chance);

    const sh = contactShadow(c.w * 1.06, c.d * 1.12, 0.2);
    sh.position.set(c.x, FIELD_Y + 0.012, c.z);
    sh.rotation.z = c.rot;
    parent.add(sh);

    const k = LAY.chestCard;
    const chest = cardBody(k.w, k.d, 0.028, BRANDING.chestFaceTexture(), M.paperEdge);
    chest.position.set(k.x, FIELD_Y, k.z);
    chest.rotation.y = k.rot;
    chest.name = 'chestCard';
    parent.add(chest);

    const sh2 = contactShadow(k.w * 1.06, k.d * 1.12, 0.2);
    sh2.position.set(k.x, FIELD_Y + 0.012, k.z);
    sh2.rotation.z = k.rot;
    parent.add(sh2);

    BRANDING.chanceCard = chance;
    BRANDING.chestCard = chest;
  }

  function buildDeck(parent, cfg, backTex) {
    const g = new THREE.Group();
    g.position.set(cfg.x, FIELD_Y, cfg.z);
    g.rotation.y = cfg.rot;
    const geo = new THREE.BoxGeometry(cfg.w, 0.036, cfg.d);
    const n = 7;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, M.paper);
      m.position.y = 0.018 + i * 0.038;
      m.rotation.y = (i / n - 0.5) * 0.05;
      m.castShadow = i === n - 1;
      m.receiveShadow = true;
      g.add(m);
    }
    g.add(lie(backTex, cfg.w * 0.985, cfg.d * 0.985, 0.018 + (n - 1) * 0.038 + 0.026));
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
  const V_UP = new THREE.Vector3(0, 1, 0);

  function bone(a, b, r1, r2, material) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length() || 0.001;
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, len, 14, 1), material);
    mesh.position.copy(a).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(V_UP, dir.clone().normalize());
    return mesh;
  }

  function buildPennybags(parent) {
    const g = new THREE.Group();
    g.name = 'pennybags';

    const SPH = new THREE.SphereGeometry(1, 18, 14);

    function ball(m, rx, ry, rz, x, y, z) {
      const s = new THREE.Mesh(SPH, m);
      s.scale.set(rx, ry, rz);
      s.position.set(x, y, z);
      return s;
    }
    function bx(w, h, d, m, x, y, z) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      b.position.set(x, y, z);
      return b;
    }

    // shoes and spats
    [-1, 1].forEach(function (s) {
      g.add(ball(M.ink, 0.20, 0.10, 0.31, s * 0.20, 0.09, 0.06));
      g.add(ball(M.white, 0.155, 0.075, 0.22, s * 0.20, 0.20, 0.01));
      g.add(ball(M.trouser, 0.155, 0.13, 0.155, s * 0.20, 0.28, -0.01));
    });

    // legs
    [-1, 1].forEach(function (s) {
      g.add(bone(
        new THREE.Vector3(s * 0.20, 0.30, 0),
        new THREE.Vector3(s * 0.22, 1.16, -0.01),
        0.155, 0.175, M.trouser
      ));
    });

    // tailcoats behind
    [-1, 1].forEach(function (s) {
      const tail = bx(0.30, 0.62, 0.12, M.coat, s * 0.17, 0.92, -0.32);
      tail.rotation.x = 0.18;
      tail.rotation.z = s * 0.10;
      g.add(tail);
    });

    // body
    const torso = ball(M.coat, 0.50, 0.62, 0.405, 0, 1.43, 0);
    torso.castShadow = true;
    g.add(torso);

    // shirt front + bow tie
    g.add(ball(M.white, 0.245, 0.34, 0.12, 0, 1.55, 0.325));
    const bow = new THREE.Group();
    bow.position.set(0, 1.83, 0.375);
    bow.add(ball(M.red, 0.135, 0.075, 0.055, -0.12, 0, 0));
    bow.add(ball(M.red, 0.135, 0.075, 0.055, 0.12, 0, 0));
    bow.add(ball(M.plateSide, 0.055, 0.06, 0.045, 0, 0, 0.01));
    g.add(bow);

    // lapels
    [-1, 1].forEach(function (s) {
      const lap = bx(0.10, 0.58, 0.045, M.coat, s * 0.225, 1.56, 0.355);
      lap.rotation.z = s * 0.26;
      g.add(lap);
    });

    // buttons
    [1.44, 1.30, 1.16].forEach(function (y) {
      g.add(ball(M.ink, 0.030, 0.030, 0.030, 0, y, 0.395));
    });

    // flower on the lapel
    g.add(ball(M.red, 0.045, 0.045, 0.04, 0.27, 1.74, 0.37));

    // neck
    g.add(bone(
      new THREE.Vector3(0, 1.94, 0.02),
      new THREE.Vector3(0, 2.07, 0.02),
      0.115, 0.115, M.skin
    ));

    // arms
    const handR = new THREE.Vector3(-0.53, 1.28, 0.31);
    const handL = new THREE.Vector3(0.74, 1.27, 0.44);
    g.add(bone(new THREE.Vector3(-0.40, 1.72, 0.01), handR, 0.13, 0.10, M.coat));
    g.add(bone(new THREE.Vector3(0.40, 1.72, 0.01), handL, 0.13, 0.10, M.coat));
    g.add(ball(M.skin, 0.105, 0.105, 0.10, handR.x, handR.y, handR.z));
    g.add(ball(M.skin, 0.105, 0.105, 0.10, handL.x, handL.y, handL.z));

    // cane, planted on the plate
    const caneTop = new THREE.Vector3(0.72, 1.36, 0.43);
    const caneTip = new THREE.Vector3(0.92, 0.015, 0.62);
    g.add(bone(caneTop, caneTip, 0.036, 0.028, M.wood));
    g.add(ball(M.gold, 0.038, 0.038, 0.038, caneTip.x, caneTip.y, caneTip.z));
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.032, 8, 14, Math.PI), M.wood);
    handle.position.set(0.70, 1.44, 0.42);
    handle.rotation.y = -0.5;
    handle.rotation.z = -0.2;
    g.add(handle);

    // head, pivoted at the neck so it can idle
    const headG = new THREE.Group();
    headG.position.set(0, 2.02, 0);
    const H = function (m, rx, ry, rz, x, y, z) {
      const s = ball(m, rx, ry, rz, x, y, z);
      headG.add(s);
      return s;
    };

    H(M.skin, 0.30, 0.315, 0.295, 0, 0.22, 0.02);
    H(M.skin, 0.07, 0.09, 0.05, -0.295, 0.20, 0.02);
    H(M.skin, 0.07, 0.09, 0.05, 0.295, 0.20, 0.02);
    H(M.skinDark, 0.085, 0.08, 0.095, 0, 0.165, 0.305);
    [-1, 1].forEach(function (s) {
      const m = H(M.ink, 0.155, 0.052, 0.055, s * 0.10, 0.105, 0.302);
      m.rotation.z = s * 0.20;
    });
    H(M.ink, 0.042, 0.052, 0.035, -0.105, 0.285, 0.263);
    H(M.ink, 0.042, 0.052, 0.035, 0.105, 0.285, 0.263);
    [-1, 1].forEach(function (s) {
      const b = H(M.ink, 0.058, 0.016, 0.020, s * 0.105, 0.355, 0.268);
      b.rotation.z = -s * 0.16;
    });
    // bald sides with white tufts
    H(M.white, 0.10, 0.14, 0.10, -0.275, 0.295, 0.03);
    H(M.white, 0.10, 0.14, 0.10, 0.275, 0.295, 0.03);
    H(M.white, 0.09, 0.10, 0.09, -0.20, 0.34, -0.18);
    H(M.white, 0.09, 0.10, 0.09, 0.20, 0.34, -0.18);

    // top hat
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.05, 22), M.ink);
    brim.position.set(0, 0.475, 0.01);
    brim.castShadow = true;
    headG.add(brim);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.245, 0.56, 22), M.ink);
    crown.position.set(0, 0.78, 0.01);
    crown.castShadow = true;
    headG.add(crown);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.252, 0.252, 0.085, 22), M.plateSide);
    band.position.set(0, 0.555, 0.01);
    headG.add(band);
    const buckle = bx(0.10, 0.075, 0.02, M.gold, 0.0, 0.555, 0.255);
    headG.add(buckle);

    g.add(headG);

    const shadow = contactShadow(1.35, 0.95, 0.5);
    shadow.position.y = 0.004;
    g.add(shadow);

    const L = LAY.plate;
    const u = new THREE.Vector2(Math.cos(L.rot), -Math.sin(L.rot));
    const v = new THREE.Vector2(Math.sin(L.rot), Math.cos(L.rot));
    const baseY = FIELD_Y + L.t;
    g.position.set(
      L.x + u.x * 5.55 + v.x * 0.30,
      baseY,
      L.z + u.y * 5.55 + v.y * 0.30
    );
    g.rotation.y = -0.52;

    parent.add(g);
    BRANDING.pennybags = { group: g, head: headG, baseY: baseY };
    return { group: g, head: headG, baseY: baseY };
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

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.24, 1.28), M.carRed);
    body.position.y = 0.24;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const bonnet = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.10, 0.36), M.carRed);
    bonnet.position.set(0, 0.38, 0.52);
    g.add(bonnet);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.26, 0.62), M.carCream);
    cabin.position.set(0, 0.46, -0.10);
    cabin.castShadow = true;
    g.add(cabin);

    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.15, 0.03), M.ink);
    shield.position.set(0, 0.46, 0.215);
    g.add(shield);

    const wheelGeo = new THREE.CylinderGeometry(0.135, 0.135, 0.10, 12);
    [[-0.42, 0.40], [0.42, 0.40], [-0.42, -0.36], [0.42, -0.36]].forEach(function (p) {
      const w = new THREE.Mesh(wheelGeo, M.tyre);
      w.rotation.z = Math.PI / 2;
      w.position.set(p[0], 0.135, p[1]);
      w.castShadow = true;
      g.add(w);
    });

    [-1, 1].forEach(function (s) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), M.gold);
      lamp.position.set(s * 0.24, 0.30, 0.66);
      g.add(lamp);
    });

    // little driver
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), M.skin);
    head.position.set(0, 0.66, -0.08);
    g.add(head);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.08, 12), M.carRed);
    cap.position.set(0, 0.75, -0.08);
    g.add(cap);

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

    const geo = new THREE.BoxGeometry(cfg.w, 0.028, cfg.d);
    for (let i = 0; i < 4; i++) {
      const c = new THREE.Mesh(geo, M.paper);
      c.position.y = 0.014 + i * 0.03;
      c.rotation.y = (i / 4 - 0.5) * 0.06;
      c.castShadow = i === 3;
      c.receiveShadow = true;
      g.add(c);
    }
    g.add(lie(deedTexture('deed'), cfg.w * 0.99, cfg.d * 0.99, 0.014 + 3 * 0.03 + 0.016));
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
    const arrow = lie(goArrowTexture(), a.w, a.d, FIELD_Y + 0.006,
      { transparent: true, depthWrite: false });
    arrow.position.x = a.x;
    arrow.position.z = a.z;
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
      setVisible: function (v) {
        visible = !!v;
        group.visible = visible;
      },
      update: function (dt, t) {
        if (!visible || !penny) return;
        if (ENGINE.reduce) return;
        const time = t || 0;
        penny.group.position.y = penny.baseY + Math.sin(time * 1.15) * 0.013;
        penny.head.rotation.y = Math.sin(time * 0.47) * 0.11;
        penny.head.rotation.z = Math.sin(time * 0.31 + 1.2) * 0.018;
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
  BRANDING.tradeMarkTexture = tradeMarkTexture;
  BRANDING.goArrowTexture = goArrowTexture;
  BRANDING.jailSignTexture = jailSignTexture;
})();


