/* world.js — the board itself, built to match the classic printed board.
   1 unit = 1 metre. Cartoon materials, real layout. */

(function () {
  'use strict';

  const WORLD = (window.WORLD = {});

  const L = 26;
  const CW = 2.7;
  const EDGE = (L - 2 * CW) / 9;
  const HALF = L / 2;
  const INSET = HALF - CW;
  const RING = HALF - CW / 2;
  const TOP_Y = 0.55;

  const C = {
    cream: 0xf6efdc,
    paper: 0xfbf6e8,
    ink: 0x1d1d1d,
    field: 0xe9f0da,
    wood: 0x8a5a34
  };

  const GROUPS = {
    brown: 0x8f5432,
    sky: 0x9fd8f5,
    pink: 0xd94a9a,
    orange: 0xf59a1f,
    red: 0xe2262e,
    yellow: 0xffd629,
    green: 0x1fa85c,
    navy: 0x1b63b5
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

  /* ---------------- text helpers ---------------- */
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

  /* ---------------- little line-art glyphs (fallback art) ---------------- */
  function glyph(ctx, kind, W, cx, cy, s) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.lineWidth = s * 0.075;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1f1f1f';
    ctx.fillStyle = '#1f1f1f';

    if (kind === 'rail') {
      // locomotive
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
    } else if (kind === 'chance') {
      ctx.font = '900 ' + Math.round(s * 1.15) + 'px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#a32020';
      ctx.fillText('?', 0, s * 0.02);
    } else if (kind === 'gojail') {
      // policeman cap + head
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

  /* ---------------- tile face art ---------------- */
  function tileTexture(tile, w, d) {
    const px = 640;
    const h = Math.round(px * Math.max(0.6, Math.min(1.6, d / w)));

    return ENGINE.canvasTexture(px, h, function (ctx, W, H) {
      ctx.fillStyle = '#fbf6e8';
      ctx.fillRect(0, 0, W, H);

      for (let i = 0; i < 700; i++) {
        ctx.fillStyle = 'rgba(170,150,110,' + (Math.random() * 0.05) + ')';
        const s = 1 + Math.random() * 2;
        ctx.fillRect(Math.random() * W, Math.random() * H, s, s);
      }

      // tile rules
      ctx.strokeStyle = 'rgba(30,30,30,0.65)';
      ctx.lineWidth = 7;
      ctx.strokeRect(6, 6, W - 12, H - 12);

      const pad = 10;
      const bandH = Math.round(H * 0.3);
      const bandY = pad;

      if (tile.g) {
        ctx.fillStyle = '#' + GROUPS[tile.g].toString(16).padStart(6, '0');
        ctx.fillRect(pad, bandY, W - pad * 2, bandH);
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.lineWidth = 5;
        ctx.strokeRect(pad, bandY, W - pad * 2, bandH);
        // gloss
        const g = ctx.createLinearGradient(0, bandY, 0, bandY + bandH);
        g.addColorStop(0, 'rgba(255,255,255,0.35)');
        g.addColorStop(0.55, 'rgba(255,255,255,0.02)');
        g.addColorStop(1, 'rgba(0,0,0,0.12)');
        ctx.fillStyle = g;
        ctx.fillRect(pad, bandY, W - pad * 2, bandH);
      } else {
        // icon slot on the outer edge instead of a colour band
        const kind = iconFor(tile);
        const slotH = H * 0.3;
        if (kind) {
          if (window.BRANDING && BRANDING.iconTexture) {
            const tex = BRANDING.iconTexture(kind);
            if (tex && tex.image) {
              const img = tex.image;
              const size = Math.min(slotH * 0.86, W * 0.5);
              ctx.drawImage(img, (W - size) / 2, bandY + (slotH - size) / 2, size, size);
            } else {
              glyph(ctx, kind, W, W / 2, bandY + slotH / 2, slotH * 0.9);
            }
          } else {
            glyph(ctx, kind, W, W / 2, bandY + slotH / 2, slotH * 0.9);
          }
        }
      }

      // name, sitting under the band / icon
      const topPad = bandY + bandH + Math.round(H * 0.06);
      const areaH = H - topPad - pad - 8;
      const isProp = tile.t === 'prop';
      let size = Math.round(W * (isProp ? 0.088 : 0.086));
      ctx.font = '700 ' + size + 'px "Trebuchet MS", Arial, sans-serif';
      let lines = wrapText(ctx, tile.n.toUpperCase(), W - 56);

      const blockH = () => lines.length * size * 1.16;
      while (blockH() > areaH * 0.96 && size > 12) {
        size -= 2;
        ctx.font = '700 ' + size + 'px "Trebuchet MS", Arial, sans-serif';
        lines = wrapText(ctx, tile.n.toUpperCase(), W - 56);
      }

      ctx.fillStyle = '#1f1f1f';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      let y = topPad + Math.max(0, (areaH - blockH()) * 0.34);
      lines.forEach(function (ln) {
        ctx.fillText(ln, W / 2, y);
        y += size * 1.16;
      });
    });
  }

  /* ---------------- corner faces ---------------- */
  function cornerTexture(tile) {
    return ENGINE.canvasTexture(640, 640, function (ctx, W, H) {
      ctx.fillStyle = '#fbf6e8';
      ctx.fillRect(0, 0, W, H);

      for (let i = 0; i < 700; i++) {
        ctx.fillStyle = 'rgba(170,150,110,' + (Math.random() * 0.05) + ')';
        const s = 1 + Math.random() * 2;
        ctx.fillRect(Math.random() * W, Math.random() * H, s, s);
      }

      ctx.strokeStyle = 'rgba(30,30,30,0.65)';
      ctx.lineWidth = 8;
      ctx.strokeRect(8, 8, W - 16, H - 16);

      if (tile.t === 'go') {
        const g = ctx.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, 'rgba(216,38,44,0.0)');
        g.addColorStop(1, 'rgba(216,38,44,0.06)');
        ctx.fillStyle = g;
        ctx.fillRect(8, 8, W - 16, H - 16);

        ctx.save();
        ctx.translate(W * 0.5, H * 0.33);
        ctx.fillStyle = '#d8262c';
        ctx.font = '900 ' + Math.round(W * 0.34) + 'px Impact, "Arial Black", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('GO', 0, 0);
        ctx.restore();

        // arrow pointing along the direction of play
        ctx.save();
        ctx.translate(W * 0.5, H * 0.62);
        ctx.fillStyle = '#d8262c';
        ctx.beginPath();
        ctx.moveTo(-W * 0.2, -H * 0.045);
        ctx.lineTo(W * 0.14, -H * 0.045);
        ctx.lineTo(W * 0.14, -H * 0.11);
        ctx.lineTo(W * 0.32, 0);
        ctx.lineTo(W * 0.14, H * 0.11);
        ctx.lineTo(W * 0.14, H * 0.045);
        ctx.lineTo(-W * 0.2, H * 0.045);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = '#1f1f1f';
        ctx.textAlign = 'center';
        ctx.font = '700 ' + Math.round(W * 0.055) + 'px "Trebuchet MS", Arial, sans-serif';
        ctx.fillText('COLLECT $200 SALARY AS YOU PASS', W / 2, H * 0.79);
        ctx.font = '700 ' + Math.round(W * 0.048) + 'px "Trebuchet MS", Arial, sans-serif';
        ctx.fillText('STARTING POINT', W / 2, H * 0.87);
      } else if (tile.t === 'jail') {
        ctx.fillStyle = '#1f1f1f';
        ctx.textAlign = 'center';
        ctx.font = '900 ' + Math.round(W * 0.155) + 'px Impact, "Arial Black", sans-serif';
        ctx.fillText('IN JAIL', W / 2, H * 0.2);

        ctx.save();
        ctx.translate(W / 2, H * 0.5);
        ctx.fillStyle = 'rgba(30,30,30,0.1)';
        ctx.fillRect(-W * 0.34, -H * 0.16, W * 0.68, H * 0.32);
        ctx.fillStyle = '#3a3a3a';
        for (let i = 0; i < 7; i++) {
          ctx.fillRect(-W * 0.3 + i * W * 0.1, -H * 0.16, W * 0.038, H * 0.32);
        }
        ctx.fillRect(-W * 0.34, -H * 0.16, W * 0.68, H * 0.035);
        ctx.fillRect(-W * 0.34, H * 0.125, W * 0.68, H * 0.035);
        ctx.restore();

        ctx.fillStyle = '#1f1f1f';
        ctx.font = '700 ' + Math.round(W * 0.062) + 'px "Trebuchet MS", Arial, sans-serif';
        ctx.fillText('JUST VISITING', W / 2, H * 0.8);
      } else if (tile.t === 'free') {
        ctx.fillStyle = '#1f1f1f';
        ctx.textAlign = 'center';
        ctx.font = '900 ' + Math.round(W * 0.16) + 'px Impact, "Arial Black", sans-serif';
        ctx.fillText('FREE', W / 2, H * 0.26);
        ctx.fillText('PARKING', W / 2, H * 0.45);

        // little car
        ctx.save();
        ctx.translate(W / 2, H * 0.66);
        ctx.fillStyle = '#2f6fd0';
        ENGINE.roundRect(ctx, -W * 0.26, -H * 0.06, W * 0.52, H * 0.11, 10);
        ctx.fill();
        ENGINE.roundRect(ctx, -W * 0.16, -H * 0.13, W * 0.28, H * 0.08, 8);
        ctx.fill();
        ctx.fillStyle = '#1f1f1f';
        ctx.beginPath();
        ctx.arc(-W * 0.14, H * 0.06, W * 0.045, 0, Math.PI * 2);
        ctx.arc(W * 0.14, H * 0.06, W * 0.045, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (tile.t === 'gojail') {
        ctx.fillStyle = '#1f1f1f';
        ctx.textAlign = 'center';
        ctx.font = '900 ' + Math.round(W * 0.15) + 'px Impact, "Arial Black", sans-serif';
        ctx.fillText('GO TO', W / 2, H * 0.22);
        ctx.fillText('JAIL', W / 2, H * 0.4);

        // policeman
        ctx.save();
        ctx.translate(W * 0.5, H * 0.62);
        const s = W * 0.5;
        glyph(ctx, 'gojail', W, 0, 0, s);
        ctx.restore();

        ctx.fillStyle = '#d8262c';
        ctx.font = '700 ' + Math.round(W * 0.05) + 'px "Trebuchet MS", Arial, sans-serif';
        ctx.fillText('GO DIRECTLY TO JAIL', W / 2, H * 0.86);
      }
    });
  }

  /* ---------------- props ---------------- */
  function house(color, scale) {
    const g = new THREE.Group();
    const s = scale || 1;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.5 * s, 0.42 * s, 0.5 * s), ENGINE.toon(color));
    body.position.y = 0.21 * s;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.42 * s, 0.26 * s, 4), ENGINE.toon(0xb3242a));
    roof.position.y = 0.55 * s;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    g.add(roof);

    const door = new THREE.Mesh(new THREE.PlaneGeometry(0.16 * s, 0.26 * s), ENGINE.toon(0x3d2a1c));
    door.position.set(0, 0.13 * s, 0.251 * s);
    g.add(door);
    return g;
  }

  function hotel() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.72, 0.78), ENGINE.toon(0xdc3a34));
    body.position.y = 0.36;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 0.88), ENGINE.toon(0x9e2320));
    roof.position.y = 0.78;
    roof.castShadow = true;
    g.add(roof);

    for (let i = -1; i <= 1; i++) {
      for (let j = 0; j < 2; j++) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.2), ENGINE.flat(0xffe9a8));
        win.position.set(i * 0.3, 0.22 + j * 0.3, 0.392);
        g.add(win);
      }
    }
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
    for (let i = 0; i < n; i++) {
      const bill = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.03, 0.3), ENGINE.toon(0x2f9c63));
      bill.position.y = i * 0.032;
      bill.rotation.y = (Math.random() - 0.5) * 0.06;
      bill.castShadow = true;
      bill.receiveShadow = true;
      g.add(bill);
    }
    return g;
  }

  function pipeRun(len) {
    const g = new THREE.Group();
    const mat = ENGINE.toon(0x8fa8b8);
    const main = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, len || 3, 18), mat);
    main.rotation.z = Math.PI / 2;
    main.position.y = 0.22;
    main.castShadow = true;
    g.add(main);
    for (let i = -1; i <= 1; i++) {
      const joint = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.12, 18), ENGINE.toon(0x6d8797));
      joint.rotation.z = Math.PI / 2;
      joint.position.set(i * (len || 3) * 0.3, 0.22, 0);
      g.add(joint);
    }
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

  /* ---------------- build ---------------- */
  WORLD.build = function (scene) {
    const root = new THREE.Group();
    root.name = 'world';
    scene.add(root);

    /* table far below — a dark walnut desk, so the world reads as a real tabletop */
    const woodGrain = ENGINE.canvasTexture(1024, 1024, function (ctx, W, H) {
      ctx.fillStyle = '#3b2416';
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 90; i++) {
        ctx.strokeStyle = 'rgba(20,10,4,' + (0.06 + Math.random() * 0.16) + ')';
        ctx.lineWidth = 1 + Math.random() * 5;
        ctx.beginPath();
        const y = Math.random() * H;
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(W * 0.3, y + 18, W * 0.6, y - 18, W, y + 6);
        ctx.stroke();
      }
      for (let i = 0; i < 40; i++) {
        ctx.strokeStyle = 'rgba(120,80,46,' + (0.03 + Math.random() * 0.07) + ')';
        ctx.lineWidth = 2 + Math.random() * 4;
        ctx.beginPath();
        const y = Math.random() * H;
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(W * 0.4, y - 14, W * 0.7, y + 14, W, y);
        ctx.stroke();
      }
    });
    woodGrain.wrapS = woodGrain.wrapT = THREE.RepeatWrapping;
    woodGrain.repeat.set(6, 6);

    const table = new THREE.Mesh(new THREE.BoxGeometry(190, 1.2, 190),
      new THREE.MeshToonMaterial({ map: woodGrain, gradientMap: ENGINE.toonRamp() }));
    table.position.y = -1.35;
    table.receiveShadow = true;
    root.add(table);

    /* desk props: the world outside the board is a real tabletop */
    const desk = new THREE.Group();
    root.add(desk);

    const mug = new THREE.Group();
    const cupBody = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.9, 1.9, 24), ENGINE.toon(0xf2ede1));
    cupBody.castShadow = true;
    cupBody.receiveShadow = true;
    mug.add(cupBody);
    const coffee = new THREE.Mesh(new THREE.CylinderGeometry(0.93, 0.93, 0.06, 24), ENGINE.toon(0x2a1508));
    coffee.position.y = 0.9;
    mug.add(coffee);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.14, 10, 20, Math.PI * 1.35), ENGINE.toon(0xf2ede1));
    handle.position.set(1.0, 0.1, 0);
    handle.rotation.y = Math.PI / 2;
    mug.add(handle);
    mug.position.set(-19.5, -0.15, 15.5);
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
    pencil.position.set(17.5, 0.1, -16.5);
    pencil.rotation.y = 0.6;
    desk.add(pencil);

    // a few loose coins
    [[-16.5, 18.5], [-15.2, 19.6], [-17.4, 20.2], [19.0, 17.6]].forEach(function (p, i) {
      const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.12, 20), ENGINE.toon(i % 2 ? 0xd8c98a : 0xc7b478));
      coin.position.set(p[0], 0.12, p[1]);
      coin.rotation.y = Math.random();
      coin.castShadow = true;
      desk.add(coin);
    });

    // a paper sheet with a faint grid, for depth
    const sheetTex = ENGINE.canvasTexture(512, 512, function (ctx, W, H) {
      ctx.fillStyle = '#f3efe2';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(120,140,160,0.13)';
      ctx.lineWidth = 1;
      for (let i = 0; i < W; i += 26) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, H); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(W, i); ctx.stroke();
      }
    });
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(16, 16),
      new THREE.MeshToonMaterial({ map: sheetTex, gradientMap: ENGINE.toonRamp() }));
    sheet.rotation.x = -Math.PI / 2;
    sheet.rotation.z = 0.34;
    sheet.position.set(-20, -0.7, -14);
    sheet.receiveShadow = true;
    desk.add(sheet);

    /* board: cream slab with a dark edge, like a real mounted board */
    const slab = new THREE.Mesh(new THREE.BoxGeometry(L + 1.6, 1.1, L + 1.6), ENGINE.toon(C.cream));
    slab.position.y = -0.56;
    slab.receiveShadow = true;
    slab.castShadow = true;
    root.add(slab);

    const rim = new THREE.Mesh(new THREE.BoxGeometry(L + 1.75, 0.24, L + 1.75), ENGINE.toon(0x24272b));
    rim.position.y = -1.09;
    rim.receiveShadow = true;
    root.add(rim);

    /* thin ivory margin just inside the tiles */
    const margin = new THREE.Mesh(new THREE.BoxGeometry(L - 0.15, 0.1, L - 0.15), ENGINE.toon(0xfffaf0));
    margin.position.y = 0.02;
    margin.receiveShadow = true;
    root.add(margin);

    /* pale mint field */
    const innerSize = L - 2 * CW - 0.16;
    const field = new THREE.Mesh(new THREE.BoxGeometry(innerSize, 0.14, innerSize), ENGINE.toon(C.field));
    field.position.y = 0.05;
    field.receiveShadow = true;
    root.add(field);

    /* tiles */
    const tiles = [];
    const tileGroup = new THREE.Group();
    root.add(tileGroup);

    TILES.forEach(function (tile, i) {
      const lay = tileAt(i);
      const g = new THREE.Group();
      const corner = i % 10 === 0;
      const w = lay.w, d = lay.d;

      const slabT = new THREE.Mesh(new THREE.BoxGeometry(w - 0.035, 0.5, d - 0.035), ENGINE.toon(0xf7f1e0));
      slabT.position.y = 0.25;
      slabT.castShadow = true;
      slabT.receiveShadow = true;
      g.add(slabT);

      const tex = corner ? cornerTexture(tile) : tileTexture(tile, w, d);
      const face = new THREE.Mesh(
        new THREE.PlaneGeometry(w - 0.08, d - 0.08),
        new THREE.MeshBasicMaterial({ map: tex })
      );
      face.rotation.x = -Math.PI / 2;
      face.position.y = 0.505;
      g.add(face);

      const ring = new THREE.Mesh(
        new THREE.PlaneGeometry(w + 0.42, d + 0.42),
        new THREE.MeshBasicMaterial({ color: 0xffd75e, transparent: true, opacity: 0, depthWrite: false })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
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
        ring: ring
      };

      tileGroup.add(g);
      tiles.push(g);
    });

    /* props */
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

    const d1 = die(1.1);
    d1.position.set(9.4, TOP_Y + 0.55, 8.6);
    d1.rotation.set(0.2, 0.6, 0.15);
    addProp('die1', d1);

    const d2 = die(1.1);
    d2.position.set(10.5, TOP_Y + 0.55, 7.9);
    d2.rotation.set(-0.1, 1.2, 0.3);
    addProp('die2', d2);

    const cash = moneyStack(9);
    cash.position.set(8.0, TOP_Y, 10.4);
    cash.rotation.y = 0.4;
    addProp('cash', cash);

    // builds on the brown group
    [[1, 0], [1, 1], [3, 0], [3, 1]].forEach(function (pair) {
      const e = tileAt(pair[0]);
      const hs = house(0x2f8f4e, 1);
      hs.position.set(e.pos[0] + (pair[1] ? 0.4 : -0.4), TOP_Y, e.pos[1] - 0.15);
      hs.rotation.y = Math.PI;
      addProp('house' + pair[0] + pair[1], hs);
    });

    const ht = hotel();
    const bw = tileAt(39);
    ht.position.set(bw.pos[0], TOP_Y, bw.pos[1] - 0.2);
    ht.rotation.y = RIGHT;
    addProp('hotel', ht);

    const ww = tileAt(28);
    const pipes = pipeRun(3.4);
    pipes.position.set(ww.pos[0], TOP_Y, ww.pos[1]);
    addProp('pipes', pipes);

    [7, 22, 36].forEach(function (idx, k) {
      const e = tileAt(idx);
      const card = new THREE.Group();
      // face is supplied by BRANDING when available; plain back otherwise
      const back = new THREE.Mesh(
        new THREE.BoxGeometry(1.0, 0.028, 0.68),
        ENGINE.toon(0xf3e6bd)
      );
      back.castShadow = true;
      card.add(back);
      card.position.set(e.pos[0], TOP_Y + 0.02, e.pos[1]);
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
    WORLD.C = C;
    WORLD.GROUPS = GROUPS;
    WORLD.TILES = TILES;
    WORLD.house = house;
    WORLD.hotel = hotel;
    WORLD.die = die;
    WORLD.moneyStack = moneyStack;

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
        t.userData.ring.material.opacity = on ? (strength === undefined ? 0.55 : strength) : 0;
      });
    };

    WORLD.pulse = function (t) {
      tiles.forEach(function (tile) {
        const ring = tile.userData.ring;
        if (ring.material.opacity > 0.01) {
          ring.material.opacity = 0.3 + Math.sin(t * 2.4 + tile.userData.index) * 0.16;
        }
      });
    };

    WORLD.hideAllProps();
    return WORLD;
  };
})();
