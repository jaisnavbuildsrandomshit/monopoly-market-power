/* pieces.js — the six classic Monopoly tokens as die-cast collectibles.
   Owner: Opus. Classic <script>, global THREE, no modules, no assets.

   window.PIECES.build(scene, WORLD) -> {
     group, tokens: [{ id, group, tileIndex, moveTo(tileIndex, dur), placeAt }],
     setActive(i), update(dt, t), gather(tileIndex), moveTo, placeAt, spread,
     setVisible, byId, tilePos, activeIndex, triangles
   }

   Conventions:
   - every model stands on local y = 0 with its FRONT at +z and is authored at
     final size (holder scale 1), so a token's rest yaw is the tile's rotY.
   - silhouettes are lathed or lofted (superellipse rings) rather than stacked
     primitives; static parts are merged into one mesh per material per token.
   - metals are MeshStandardMaterial with a procedural room environment
     (canvas equirect, PMREM'd by three) so they read as polished die-cast;
     felt and leather stay toon. Every per-token material carries a fresnel
     rim term (onBeforeCompile) that also drives the active-piece glow.
   - no plinths: each token sits straight on the tile with a soft contact
     shadow decal; the active token gets a warm pool of light under it.
*/

(function () {
  'use strict';

  const PIECES = (window.PIECES = {});

  /* ================= caches ================= */

  const geoCache = {};
  function G(key, make) {
    if (!geoCache[key]) geoCache[key] = make();
    return geoCache[key];
  }
  const matCache = {};
  function S(key, make) {
    if (!matCache[key]) matCache[key] = make();
    return matCache[key];
  }
  const texCache = {};
  function T(key, make) {
    if (!texCache[key]) texCache[key] = make();
    return texCache[key];
  }

  function def(v, d) { return v === undefined || v === null ? d : v; }
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function smooth(x) { x = clamp01(x); return x * x * (3 - 2 * x); }
  function spow(c, e) { return (c < 0 ? -1 : 1) * Math.pow(Math.abs(c), e); }
  function bump(k, a, b) { return k <= a || k >= b ? 0 : Math.sin(Math.PI * (k - a) / (b - a)); }

  /* ================= procedural textures ================= */

  // A small fake room for reflections: warm ceiling, sky-blue walls with
  // windows, honey floor, cream board underfoot. PMREM'd automatically.
  function envTex() {
    return T('env', function () {
      const tex = ENGINE.canvasTexture(256, 128, function (ctx, W, H) {
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0.00, '#fffaf0');
        g.addColorStop(0.20, '#eef0f2');
        g.addColorStop(0.34, '#b9d3ea');
        g.addColorStop(0.46, '#a3c3e0');
        g.addColorStop(0.49, '#f2efe8');
        g.addColorStop(0.52, '#5e4d3d');
        g.addColorStop(0.58, '#857059');
        g.addColorStop(0.65, '#d6ccb8');
        g.addColorStop(1.00, '#e8e0cb');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        // sunny windows
        ctx.fillStyle = 'rgba(255,250,228,0.95)';
        ctx.fillRect(W * 0.10, H * 0.28, W * 0.09, H * 0.17);
        ctx.fillRect(W * 0.60, H * 0.30, W * 0.06, H * 0.14);
        // big soft key reflection (upper left), gives the metals a hot spot
        const k = ctx.createRadialGradient(W * 0.30, H * 0.14, 2, W * 0.30, H * 0.14, W * 0.16);
        k.addColorStop(0, 'rgba(255,255,255,1)');
        k.addColorStop(0.5, 'rgba(255,246,226,0.6)');
        k.addColorStop(1, 'rgba(255,246,226,0)');
        ctx.fillStyle = k;
        ctx.fillRect(0, 0, W, H);
        // soft clouds on the walls
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        [[0.36, 0.37], [0.80, 0.36], [0.92, 0.40]].forEach(function (c) {
          ctx.beginPath();
          ctx.ellipse(W * c[0], H * c[1], W * 0.05, H * 0.03, 0, 0, Math.PI * 2);
          ctx.fill();
        });
      });
      tex.mapping = THREE.EquirectangularReflectionMapping;
      return tex;
    });
  }

  function radialTex(key, stops) {
    return T(key, function () {
      return ENGINE.canvasTexture(128, 128, function (ctx, W, H) {
        const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2);
        stops.forEach(function (s) { g.addColorStop(s[0], s[1]); });
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      });
    });
  }
  function shadowTex() {
    return radialTex('shadow', [
      [0.00, 'rgba(0,0,0,0.92)'], [0.20, 'rgba(0,0,0,0.72)'], [0.48, 'rgba(0,0,0,0.34)'],
      [0.74, 'rgba(0,0,0,0.08)'], [1.00, 'rgba(0,0,0,0)']
    ]);
  }
  function poolTex() {
    return radialTex('pool', [
      [0.00, 'rgba(255,214,150,0.80)'], [0.25, 'rgba(255,190,110,0.42)'],
      [0.55, 'rgba(255,170,80,0.14)'], [0.80, 'rgba(255,160,70,0.04)'], [1.00, 'rgba(255,160,70,0)']
    ]);
  }

  // Deterministic, seamless micro-surfaces; deliberately low contrast so they
  // suggest a manufactured finish without looking noisy at presentation scale.
  function surfaceTex(kind) {
    return T('surface.' + kind, function () {
      const tex = ENGINE.canvasTexture(128, 128, function (ctx, W, H) {
        ctx.fillStyle = kind === 'felt' ? '#dedee1' : '#e7ded4';
        ctx.fillRect(0, 0, W, H);
        if (kind === 'felt') {
          ctx.strokeStyle = 'rgba(65,68,78,0.13)';
          ctx.lineWidth = 1;
          for (let p = -H; p < W + H; p += 4) {
            ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p + H, H); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(p, H); ctx.lineTo(p + H, 0); ctx.stroke();
          }
        } else {
          // Integer-frequency waves wrap at all four edges.
          for (let y = 0; y < H; y += 4) {
            for (let x = 0; x < W; x += 4) {
              const a = 0.04 + 0.055 * (0.5 + 0.5 * Math.sin(x * Math.PI / 16 + Math.sin(y * Math.PI / 16) * 2));
              ctx.fillStyle = 'rgba(66,36,20,' + a + ')';
              ctx.fillRect(x, y, 2, 2);
            }
          }
        }
      });
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(kind === 'felt' ? 2 : 3, kind === 'felt' ? 2 : 3);
      return tex;
    });
  }

  function brushedNormal() {
    return T('brushedNormal', function () {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 128;
      const ctx = canvas.getContext('2d'), image = ctx.createImageData(128, 128);
      for (let y = 0; y < 128; y++) {
        const v = Math.round(128 + 5 * Math.sin(y * Math.PI / 8) + 3 * Math.sin(y * Math.PI / 2));
        for (let x = 0; x < 128; x++) {
          const i = (y * 128 + x) * 4;
          image.data[i] = 128; image.data[i + 1] = v; image.data[i + 2] = 255; image.data[i + 3] = 255;
        }
      }
      ctx.putImageData(image, 0, 0);
      const t = new THREE.CanvasTexture(canvas);
      t.colorSpace = THREE.NoColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(2, 2);
      return t;
    });
  }

  // Thimble dimples: one height field, baked to a colour map (shading in the
  // pits) and a linear normal map. Brick-offset rows tile seamlessly.
  function dimpleSource() {
    return T('dimpleSrc', function () {
      const N = 128, cols = 4, rows = 4, step = N / cols, rad = step * 0.40;
      const h = new Float32Array(N * N);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cx = (c + 0.5 + (r % 2) * 0.5) * step, cy = (r + 0.5) * step;
          for (let y = Math.floor(cy - rad - 1); y <= cy + rad + 1; y++) {
            for (let x = Math.floor(cx - rad - 1); x <= cx + rad + 1; x++) {
              const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / rad;
              if (d >= 1) continue;
              const xx = ((x % N) + N) % N, yy = ((y % N) + N) % N;
              h[yy * N + xx] = Math.min(h[yy * N + xx], -(1 - d * d));
            }
          }
        }
      }
      return { N: N, h: h };
    });
  }
  function dimpleColorCanvas() {
    return T('dimpleColCv', function () {
      const src = dimpleSource(), N = src.N;
      const c = document.createElement('canvas');
      c.width = c.height = N;
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(N, N);
      for (let i = 0; i < N * N; i++) {
        const v = Math.round(236 + src.h[i] * 70);
        img.data[i * 4] = v; img.data[i * 4 + 1] = v + 2; img.data[i * 4 + 2] = v + 5; img.data[i * 4 + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      return c;
    });
  }
  function dimpleNormalCanvas() {
    return T('dimpleNrmCv', function () {
      const src = dimpleSource(), N = src.N, h = src.h, k = 3.2;
      const c = document.createElement('canvas');
      c.width = c.height = N;
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(N, N);
      function H(x, y) { return h[((y + N) % N) * N + ((x + N) % N)]; }
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const du = (H(x + 1, y) - H(x - 1, y)) * 0.5;
          const dv = (H(x, y - 1) - H(x, y + 1)) * 0.5;   // canvas rows run down, v runs up
          let nx = -du * k, ny = -dv * k, nz = 1;
          const l = Math.hypot(nx, ny, nz);
          nx /= l; ny /= l; nz /= l;
          const i = (y * N + x) * 4;
          img.data[i] = Math.round((nx * 0.5 + 0.5) * 255);
          img.data[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
          img.data[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
          img.data[i + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      return c;
    });
  }
  function dimpleMaps(key, rx, ry) {
    return T('dimple.' + key, function () {
      const col = new THREE.CanvasTexture(dimpleColorCanvas());
      if ('colorSpace' in col) col.colorSpace = THREE.SRGBColorSpace;
      const nrm = new THREE.CanvasTexture(dimpleNormalCanvas());
      if ('colorSpace' in nrm) nrm.colorSpace = THREE.NoColorSpace;
      [col, nrm].forEach(function (t) {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(rx, ry);
        t.anisotropy = 8;
        t.needsUpdate = true;
      });
      return { map: col, normal: nrm };
    });
  }

  // Grosgrain ribs for the hat band.
  function grosgrainTex() {
    return T('grosgrain', function () {
      const t = ENGINE.canvasTexture(8, 64, function (ctx, W, H) {
        for (let y = 0; y < H; y += 2) {
          ctx.fillStyle = (y / 2) % 2 ? '#ffffff' : '#c9c0c0';
          ctx.fillRect(0, y, W, 2);
        }
      });
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(1, 3);
      return t;
    });
  }

  // Racing car paint: red base, gold shoulder pinstripes, bonnet louvres and
  // a white number roundel on each flank. Mapped by the body loft's uv
  // (u = around the body, seam at the belly; v = along the length).
  const CAR_Z0 = -0.76, CAR_Z1 = 0.70;
  function carPaintTex() {
    return T('carPaint', function () {
      return ENGINE.canvasTexture(512, 512, function (ctx, W, H) {
        ctx.fillStyle = '#c3141b';
        ctx.fillRect(0, 0, W, H);
        const len = CAR_Z1 - CAR_Z0;
        const vY = function (z) { return (1 - (z - CAR_Z0) / len) * H; };
        // pinstripes along the shoulders
        ctx.fillStyle = '#e8c26a';
        [0.375, 0.625].forEach(function (u) {
          ctx.fillRect(u * W - 1.5, vY(0.62), 3, vY(-0.62) - vY(0.62));
        });
        // bonnet louvres, both flanks
        ctx.strokeStyle = 'rgba(40,4,6,0.85)';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        [0.315, 0.685].forEach(function (u) {
          for (let z = 0.24; z <= 0.50; z += 0.034) {
            ctx.beginPath();
            ctx.moveTo((u - 0.022) * W, vY(z));
            ctx.lineTo((u + 0.022) * W, vY(z));
            ctx.stroke();
          }
        });
        // number roundels
        const pxU = W / 1.11, pxV = H / len, k = 400;
        [[0.25, Math.PI / 2], [0.75, -Math.PI / 2]].forEach(function (s) {
          ctx.save();
          ctx.translate(s[0] * W, vY(0.06));
          ctx.scale(pxU / k, pxV / k);
          ctx.rotate(s[1]);
          const R = 0.074 * k;
          ctx.beginPath();
          ctx.arc(0, 0, R, 0, Math.PI * 2);
          ctx.fillStyle = '#fbf6ea';
          ctx.fill();
          ctx.lineWidth = R * 0.12;
          ctx.strokeStyle = '#1d1d1d';
          ctx.stroke();
          ctx.fillStyle = '#1d1d1d';
          ctx.font = '900 ' + Math.round(R * 1.35) + 'px Georgia, "Times New Roman", serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('7', 0, R * 0.08);
          ctx.restore();
        });
      });
    });
  }

  function grilleTex() {
    return T('grille', function () {
      return ENGINE.canvasTexture(128, 128, function (ctx, W, H) {
        ctx.fillStyle = '#2a2a2c';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#f2f2f2';
        for (let x = 4; x < W; x += 12) ctx.fillRect(x, 0, 6, H);
        ctx.fillStyle = '#bdbdbd';
        ctx.fillRect(0, H / 2 - 4, W, 8);
      });
    });
  }

  // Battleship hull, planar-mapped from the side (u = length, v = height):
  // red bottom, black boot-top, grey topsides with plating lines and portholes.
  const HULL_Z0 = -0.80, HULL_LEN = 1.66, HULL_H = 0.36;
  function hullTex() {
    return T('hull', function () {
      return ENGINE.canvasTexture(1024, 128, function (ctx, W, H) {
        const vy = function (y) { return (1 - y / HULL_H) * H; };
        const ux = function (z) { return (z - HULL_Z0) / HULL_LEN * W; };
        ctx.fillStyle = '#626b76';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(30,34,40,0.18)';
        for (let z = -0.74; z < 0.84; z += 0.11) ctx.fillRect(ux(z), 0, 1.5, H);
        ctx.fillStyle = '#1c1e22';
        ctx.fillRect(0, vy(0.092), W, vy(0.072) - vy(0.092));
        ctx.fillStyle = '#8c2a22';
        ctx.fillRect(0, vy(0.072), W, H - vy(0.072));
        ctx.fillStyle = '#1b1d21';
        for (let z = -0.62; z < 0.58; z += 0.05) {
          ctx.beginPath();
          ctx.ellipse(ux(z), vy(0.175), 3.2, 2.0, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    });
  }
  function deckTex() {
    return T('deck', function () {
      const t = ENGINE.canvasTexture(128, 32, function (ctx, W, H) {
        ctx.fillStyle = '#b58f5e';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(70,44,20,0.55)';
        for (let x = 0; x < W; x += 6) ctx.fillRect(x, 0, 1, H);
        ctx.fillStyle = 'rgba(76,47,25,0.32)';
        for (let x = 0; x < W; x += 6) {
          for (let y = (x / 6 % 2) * 16; y < H; y += 16) ctx.fillRect(x + 1, y, 5, 1);
        }
      });
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      return t;
    });
  }

  // Scottie collar tag — gold disc stamped with a $.
  function tagTex() {
    return T('tag', function () {
      return ENGINE.canvasTexture(128, 128, function (ctx, W, H) {
        ctx.fillStyle = '#e2b443';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(90,60,8,0.9)';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(W / 2, H / 2, W * 0.40, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#5a3c08';
        ctx.font = '900 ' + Math.round(W * 0.56) + 'px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('$', W / 2, H * 0.54);
      });
    });
  }

  /* ================= materials ================= */

  // Fresnel rim, injected into toon and standard shaders. Uniforms live on
  // material.userData so every material keeps its own rim colour even though
  // the program is shared.
  function rimPatch(shader) {
    shader.uniforms.uRimColor = this.userData.rimU;
    shader.uniforms.uRimPow = this.userData.rimP;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRimColor;\nuniform float uRimPow;')
      .replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n' +
        '{ float rimF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), uRimPow);\n' +
        '  totalEmissiveRadiance += uRimColor * rimF; }');
  }
  function rimKey() { return 'pieces-rim-1'; }

  function addRim(m, color, strength, power, gain) {
    const base = new THREE.Color(def(color, 0xffcf96)).multiplyScalar(def(strength, 0.12));
    m.userData.rimBase = base;
    m.userData.rimGain = def(gain, 1);
    m.userData.rimU = { value: base.clone() };
    m.userData.rimP = { value: def(power, 2.6) };
    m.onBeforeCompile = rimPatch;
    m.customProgramCacheKey = rimKey;
    return m;
  }

  function std(color, o) {
    o = o || {};
    const m = new THREE.MeshStandardMaterial({
      color: color,
      metalness: def(o.metal, 0.75),
      roughness: def(o.rough, 0.35),
      envMap: envTex(),
      envMapIntensity: def(o.env, 0.72),
      map: o.map || null,
      side: o.side || THREE.FrontSide,
      transparent: !!o.transparent,
      opacity: def(o.opacity, 1)
    });
    if (o.normalMap || (def(o.metal, 0.75) >= 0.5 && !o.map)) {
      m.normalMap = o.normalMap || brushedNormal();
      const ns = def(o.normalScale, o.normalMap ? 1 : 0.34);
      m.normalScale = new THREE.Vector2(ns, ns);
    }
    if (o.rim !== undefined) addRim(m, o.rimColor, o.rim, o.rimPow, o.gain);
    return m;
  }

  function toonR(color, o) {
    o = o || {};
    const m = ENGINE.toon(color, { side: o.side });
    if (o.map) m.map = o.map;
    if (o.rim !== undefined) addRim(m, o.rimColor, o.rim, o.rimPow, o.gain);
    return m;
  }

  // shared details (not identity, never pulse)
  function matChrome() { return S('chrome', function () { return std(0xeef0f3, { metal: 0.95, rough: 0.16 }); }); }
  function matGold() { return S('gold', function () { return std(0xe9b84a, { metal: 0.9, rough: 0.28 }); }); }
  function matBrass() { return S('brass', function () { return std(0xc99a4a, { metal: 0.85, rough: 0.34 }); }); }
  function matRubber() { return S('rubber', function () { return std(0x1b1c1f, { metal: 0.0, rough: 0.78, env: 0.5 }); }); }
  function matGunmetal() { return S('gunmetal', function () { return std(0x3a3f46, { metal: 0.8, rough: 0.4 }); }); }
  function matInk() { return S('ink', function () { return std(0x121315, { metal: 0.3, rough: 0.22 }); }); }
  function matLace() { return S('lace', function () { return toonR(0xefe4c8); }); }
  function matSole() { return S('sole', function () { return toonR(0x2a1a0f, { rim: 0.06 }); }); }
  function matCockpit() { return S('cockpit', function () { return toonR(0x2b1a14, { rim: 0.05 }); }); }
  function matGlass() {
    return S('glass', function () {
      return std(0xcfe6f5, { metal: 0.1, rough: 0.05, transparent: true, opacity: 0.38, side: THREE.DoubleSide });
    });
  }
  function matDeck() { return S('deckwood', function () { return std(0xffffff, { map: deckTex(), metal: 0.0, rough: 0.7, env: 0.6 }); }); }
  function matFlag() { return S('flag', function () { return std(0xd21f26, { metal: 0.2, rough: 0.5, side: THREE.DoubleSide }); }); }
  function matCollar() { return S('collar', function () { return std(0xb51d24, { metal: 0.25, rough: 0.42 }); }); }
  function matTag() { return S('tagface', function () { return std(0xffffff, { map: tagTex(), metal: 0.85, rough: 0.3 }); }); }
  function matHullDark() { return S('hulldark', function () { return std(0x24272c, { metal: 0.6, rough: 0.35 }); }); }
  function matBoat() { return S('boat', function () { return std(0xeee9dc, { metal: 0.2, rough: 0.45 }); }); }

  /* ================= geometry helpers ================= */

  // Loft: rings of superellipse sections swept along an axis.
  //   section = { p, cu, cv, ru, rvTop, rvBot, nTop, nBot }
  //   axis 'z': (u, v, p) -> (x, y, z), 'top' = +y
  //   axis 'y': (u, v, p) -> (x, p, z), 'top' = +z (front)
  // Winding is fixed automatically; caps are flat and face the way the
  // sweep is travelling at that end.
  function loft(secs, o) {
    o = o || {};
    const Sg = o.seg || 24, axis = o.axis || 'z', R = secs.length;
    const cols = Sg + 1;                                    // duplicated seam (belly / back)
    const p0 = secs[0].p, pN = secs[R - 1].p, span = (pN - p0) || 1;
    const pos = [], uv = [], ctr = [];
    function put(u, v, p) {
      if (axis === 'z') pos.push(u, v, p); else pos.push(u, p, v);
    }
    for (let r = 0; r < R; r++) {
      const s = secs[r];
      const nT = def(s.nTop, def(s.n, 2)), nB = def(s.nBot, def(s.n, 2));
      const rvT = def(s.rvTop, def(s.rv, s.ru)), rvB = def(s.rvBot, rvT);
      const cu = s.cu || 0, cv = s.cv || 0;
      for (let i = 0; i < cols; i++) {
        const f = i / Sg, a = -Math.PI / 2 + f * Math.PI * 2;
        const c = Math.cos(a), sn = Math.sin(a), nn = sn >= 0 ? nT : nB;
        const u = cu + s.ru * spow(c, 2 / nn);
        let v = cv + (sn >= 0 ? rvT : rvB) * spow(sn, 2 / nn);
        if (o.minV !== undefined && v < o.minV) v = o.minV;
        put(u, v, s.p);
        ctr.push(cu, cv, s.p);
        uv.push(f, (s.p - p0) / span);
      }
    }
    const idx = [];
    for (let r = 0; r < R - 1; r++) {
      for (let i = 0; i < Sg; i++) {
        const a = r * cols + i, b = a + 1, c = a + cols, d = c + 1;
        idx.push(a, b, d, a, d, c);
      }
    }
    // orientation: majority of the tube must face away from its centre line
    const P = function (i) { return new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); };
    const C = function (i) {
      return axis === 'z' ? new THREE.Vector3(ctr[i * 3], ctr[i * 3 + 1], ctr[i * 3 + 2])
                          : new THREE.Vector3(ctr[i * 3], ctr[i * 3 + 2], ctr[i * 3 + 1]);
    };
    let score = 0;
    const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3();
    for (let t = 0; t < idx.length; t += 3) {
      const A = P(idx[t]), B = P(idx[t + 1]), Cc = P(idx[t + 2]);
      n.crossVectors(e1.subVectors(B, A), e2.subVectors(Cc, A));
      const cen = A.clone().add(B).add(Cc).multiplyScalar(1 / 3);
      const mid = C(idx[t]).add(C(idx[t + 1])).add(C(idx[t + 2])).multiplyScalar(1 / 3);
      score += n.dot(cen.sub(mid));
    }
    if (score < 0) {
      for (let t = 0; t < idx.length; t += 3) { const k = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = k; }
    }
    // flat caps on duplicated rings
    function cap(r, dirSign) {
      const s = secs[r];
      const base = pos.length / 3;
      const centre = base + cols;
      for (let i = 0; i < cols; i++) {
        const j = (r * cols + i) * 3;
        pos.push(pos[j], pos[j + 1], pos[j + 2]);
        uv.push(0.5, 0.5);
      }
      put(s.cu || 0, s.cv || 0, s.p);
      uv.push(0.5, 0.5);
      const want = axis === 'z' ? new THREE.Vector3(0, 0, dirSign) : new THREE.Vector3(0, dirSign, 0);
      const tris = [];
      for (let i = 0; i < Sg; i++) tris.push(centre, base + i, base + i + 1);
      // test a triangle with area
      let flip = false;
      for (let t = 0; t < tris.length; t += 3) {
        const A = P(tris[t]), B = P(tris[t + 1]), Cc = P(tris[t + 2]);
        n.crossVectors(e1.subVectors(B, A), e2.subVectors(Cc, A));
        if (n.lengthSq() > 1e-12) { flip = n.dot(want) < 0; break; }
      }
      for (let t = 0; t < tris.length; t += 3) {
        if (flip) idx.push(tris[t], tris[t + 2], tris[t + 1]);
        else idx.push(tris[t], tris[t + 1], tris[t + 2]);
      }
    }
    if (o.capStart) cap(0, secs[0].p < secs[1].p ? -1 : 1);
    if (o.capEnd) cap(R - 1, secs[R - 1].p > secs[R - 2].p ? 1 : -1);

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    if (o.warp) {
      const pa = g.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < pa.count; i++) {
        v.fromBufferAttribute(pa, i);
        o.warp(v);
        pa.setXYZ(i, v.x, v.y, v.z);
      }
    }
    if (o.uvFn) {
      const pa = g.attributes.position, ua = g.attributes.uv;
      for (let i = 0; i < pa.count; i++) {
        const q = o.uvFn(pa.getX(i), pa.getY(i), pa.getZ(i));
        ua.setXY(i, q[0], q[1]);
      }
    }
    g.computeVertexNormals();
    weldNormals(g, R * cols);
    return g;
  }

  // Average normals of vertices that share a position (lathe / loft seams,
  // poles). `limit` restricts it to the first n vertices (keeps caps crisp).
  function weldNormals(g, limit) {
    const pa = g.attributes.position, na = g.attributes.normal;
    const n = Math.min(pa.count, def(limit, pa.count));
    const map = {};
    for (let i = 0; i < n; i++) {
      const k = Math.round(pa.getX(i) * 1e4) + ',' + Math.round(pa.getY(i) * 1e4) + ',' + Math.round(pa.getZ(i) * 1e4);
      (map[k] || (map[k] = [])).push(i);
    }
    const v = new THREE.Vector3();
    Object.keys(map).forEach(function (k) {
      const list = map[k];
      if (list.length < 2) return;
      v.set(0, 0, 0);
      list.forEach(function (i) { v.x += na.getX(i); v.y += na.getY(i); v.z += na.getZ(i); });
      v.normalize();
      list.forEach(function (i) { na.setXYZ(i, v.x, v.y, v.z); });
    });
    na.needsUpdate = true;
  }

  // Lathe from [r, y] pairs (counter-clockwise in r/y = outward faces),
  // seam at the back, v re-parameterised by arc length.
  function lathe(pts, seg) {
    const v2 = pts.map(function (p) { return new THREE.Vector2(p[0], p[1]); });
    const g = new THREE.LatheGeometry(v2, seg, Math.PI, Math.PI * 2);
    const arc = [0];
    for (let j = 1; j < v2.length; j++) arc.push(arc[j - 1] + v2[j].distanceTo(v2[j - 1]));
    const total = arc[arc.length - 1] || 1;
    const ua = g.attributes.uv, np = v2.length;
    for (let i = 0; i <= seg; i++) {
      for (let j = 0; j < np; j++) ua.setY(i * np + j, arc[j] / total);
    }
    return g;
  }

  // Rounded box: plan w x d (x / z), height h, base on y = 0, centred.
  function rbox(w, h, d, r) {
    const s = new THREE.Shape();
    const x0 = -w / 2, x1 = w / 2, y0 = -d / 2, y1 = d / 2;
    r = Math.min(r, w / 2 - 0.001, d / 2 - 0.001);
    s.moveTo(x0 + r, y0);
    s.lineTo(x1 - r, y0); s.quadraticCurveTo(x1, y0, x1, y0 + r);
    s.lineTo(x1, y1 - r); s.quadraticCurveTo(x1, y1, x1 - r, y1);
    s.lineTo(x0 + r, y1); s.quadraticCurveTo(x0, y1, x0, y1 - r);
    s.lineTo(x0, y0 + r); s.quadraticCurveTo(x0, y0, x0 + r, y0);
    const bev = Math.min(0.008, h * 0.3);
    const g = new THREE.ExtrudeGeometry(s, {
      depth: Math.max(0.001, h - bev * 2), bevelEnabled: true, bevelThickness: bev, bevelSize: bev * 0.8,
      bevelSegments: 1, curveSegments: 3, steps: 1
    });
    g.rotateX(-Math.PI / 2);
    g.computeBoundingBox();
    g.translate(0, -g.boundingBox.min.y, 0);
    return g;
  }

  function tube(points, r, segs, radial) {
    const curve = new THREE.CatmullRomCurve3(points.map(function (p) { return new THREE.Vector3(p[0], p[1], p[2]); }));
    return new THREE.TubeGeometry(curve, segs || 10, r, radial || 6, false);
  }

  // Cylinder between two points.
  function rod(a, b, r0, r1, radial) {
    const A = new THREE.Vector3(a[0], a[1], a[2]), B = new THREE.Vector3(b[0], b[1], b[2]);
    const len = A.distanceTo(B);
    const g = new THREE.CylinderGeometry(def(r1, r0), r0, len, radial || 6, 1, false);
    g.translate(0, len / 2, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
    g.applyQuaternion(q);
    g.translate(A.x, A.y, A.z);
    return g;
  }

  // Merge many geometries into one non-indexed geometry (position/normal/uv).
  function merge(list) {
    let n = 0;
    list.forEach(function (g) { n += g.attributes.position.count; });
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    let o = 0;
    list.forEach(function (g) {
      const c = g.attributes.position.count;
      pos.set(g.attributes.position.array, o * 3);
      if (!g.attributes.normal) g.computeVertexNormals();
      nor.set(g.attributes.normal.array, o * 3);
      if (g.attributes.uv) uv.set(g.attributes.uv.array.subarray(0, c * 2), o * 2);
      o += c;
    });
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.computeBoundingSphere();
    out.computeBoundingBox();
    return out;
  }

  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
  const _p = new THREE.Vector3(), _s = new THREE.Vector3();
  function placed(geo, p, r, s) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (p || r || s) {
      _p.set(p ? p[0] : 0, p ? p[1] : 0, p ? p[2] : 0);
      _e.set(r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0, (r && r[3]) || 'XYZ');
      _q.setFromEuler(_e);
      if (s === undefined) _s.set(1, 1, 1);
      else if (typeof s === 'number') _s.set(s, s, s);
      else _s.set(s[0], s[1], s[2]);
      _m4.compose(_p, _q, _s);
      g.applyMatrix4(_m4);
    }
    return g;
  }

  // Collects parts per material and emits one merged mesh per material.
  function Builder(key) {
    const bins = [];
    function bin(mat) {
      for (let i = 0; i < bins.length; i++) if (bins[i].mat === mat) return bins[i];
      const b = { mat: mat, list: [] };
      bins.push(b);
      return b;
    }
    return {
      add: function (geo, mat, p, r, s) { bin(mat).list.push(placed(geo, p, r, s)); },
      emit: function (parent, casters) {
        bins.forEach(function (b, i) {
          const geo = G(key + '#' + i, function () { return merge(b.list); });
          const m = new THREE.Mesh(geo, b.mat);
          if (!casters || casters.indexOf(b.mat) >= 0) { m.castShadow = true; m.receiveShadow = true; }
          parent.add(m);
        });
      }
    };
  }

  /* ================= token 1 — TOP HAT ================= */

  function topHat() {
    const g = new THREE.Group();
    const felt = toonR(0x252a34, { map: surfaceTex('felt'), rim: 0.16, rimColor: 0xcdddf2, rimPow: 3.2, gain: 0.28 });
    const band = toonR(0x5c1a22, { map: grosgrainTex(), rim: 0.14, rimColor: 0xffb46e, rimPow: 3.0, gain: 0.5 });
    const B = Builder('hat');

    // crown: pinched waist, flared top, rounded crown edge, oval plan
    const crown = G('hat.crown', function () {
      const c = lathe([
        [0.300, 0.03], [0.298, 0.12], [0.291, 0.26], [0.285, 0.42], [0.287, 0.56],
        [0.297, 0.74], [0.311, 0.90], [0.320, 1.00], [0.322, 1.04], [0.316, 1.068],
        [0.300, 1.086], [0.270, 1.096], [0.18, 1.103], [0.08, 1.106], [0.0, 1.107]
      ], 40);
      c.scale(0.86, 1, 1);
      return c;
    });
    B.add(crown, felt);

    // brim: one closed lathe loop with a rolled edge, then curled up at the
    // sides and dipped front/back like a real topper
    const brim = G('hat.brim', function () {
      const b = lathe([
        [0.250, 0.012], [0.32, 0.008], [0.40, 0.012], [0.46, 0.026], [0.495, 0.045],
        [0.515, 0.062], [0.527, 0.082], [0.522, 0.100], [0.508, 0.109], [0.494, 0.103],
        [0.486, 0.088], [0.46, 0.062], [0.40, 0.051], [0.32, 0.050], [0.250, 0.054], [0.250, 0.012]
      ], 56);
      const pa = b.attributes.position;
      for (let i = 0; i < pa.count; i++) {
        const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
        const r = Math.hypot(x, z) || 1e-6, side = (x / r) * (x / r);
        const t = smooth((r - 0.29) / 0.24);
        pa.setXYZ(i, x * 0.88, y + 0.105 * side * t * t - 0.014 * (1 - side) * t + 0.014, z);
      }
      b.computeVertexNormals();
      weldNormals(b);
      return b;
    });
    B.add(brim, felt);

    // grosgrain band
    const bandGeo = G('hat.band', function () {
      const b = lathe([[0.290, 0.06], [0.307, 0.06], [0.311, 0.075], [0.306, 0.225], [0.303, 0.242], [0.288, 0.245]], 40);
      b.scale(0.86, 1, 1);
      return b;
    });
    B.add(bandGeo, band);

    // small buckle on the front of the band
    const buckle = G('hat.buckle', function () {
      const s = new THREE.Shape();
      s.moveTo(-0.055, -0.045); s.lineTo(0.055, -0.045); s.lineTo(0.055, 0.045); s.lineTo(-0.055, 0.045); s.lineTo(-0.055, -0.045);
      const h = new THREE.Path();
      h.moveTo(-0.032, -0.024); h.lineTo(-0.032, 0.024); h.lineTo(0.032, 0.024); h.lineTo(0.032, -0.024); h.lineTo(-0.032, -0.024);
      s.holes.push(h);
      const e = new THREE.ExtrudeGeometry(s, { depth: 0.010, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, curveSegments: 2 });
      return e;
    });
    B.add(buckle, matGold(), [0, 0.152, 0.303]);
    B.add(G('hat.prong', function () { return new THREE.BoxGeometry(0.010, 0.056, 0.010); }), matGold(), [0.0, 0.152, 0.318]);

    B.emit(g, [felt]);
    g.userData.pulse = [felt, band];
    g.userData.yaw = 0.3;
    return g;
  }

  /* ================= token 2 — THIMBLE ================= */

  function thimble() {
    const g = new THREE.Group();
    const plain = std(0xf2f4f7, { metal: 0.92, rough: 0.27, env: 0.8, rim: 0.10, rimColor: 0xdcecff });
    const side = dimpleMaps('side', 10, 2.6);
    const dome = dimpleMaps('dome', 3, 3);
    const dimpled = std(0xffffff, { map: side.map, normalMap: side.normal, normalScale: 1.0, metal: 0.9, rough: 0.30, rim: 0.10 });
    const dimpledTop = std(0xffffff, { map: dome.map, normalMap: dome.normal, normalScale: 1.0, metal: 0.9, rough: 0.30, rim: 0.10 });
    const B = Builder('thimble');

    // closed bottom, rolled mouth bead, plain band, raised fillet
    B.add(G('thimble.base', function () {
      return lathe([
        [0.0, 0.0], [0.335, 0.0], [0.365, 0.008], [0.381, 0.024], [0.385, 0.044], [0.378, 0.062],
        [0.364, 0.072], [0.357, 0.085], [0.355, 0.200], [0.362, 0.210], [0.365, 0.226],
        [0.357, 0.238], [0.349, 0.247], [0.347, 0.262]
      ], 48);
    }), plain);
    // Twin polished fillets catch the light on the otherwise plain lower band.
    const bandFillet = G('thimble.bandFillet', function () {
      const t = new THREE.TorusGeometry(0.356, 0.003, 5, 48);
      t.rotateX(Math.PI / 2);
      return t;
    });
    B.add(bandFillet, plain, [0, 0.105, 0]);
    B.add(bandFillet, plain, [0, 0.175, 0]);
    // dimpled taper
    B.add(G('thimble.side', function () {
      return lathe([
        [0.347, 0.262], [0.343, 0.33], [0.337, 0.42], [0.330, 0.51], [0.322, 0.60],
        [0.313, 0.69], [0.305, 0.76], [0.298, 0.80], [0.292, 0.835]
      ], 48);
    }), dimpled);
    // domed, dimpled top with planar uv so the pits stay round
    B.add(G('thimble.dome', function () {
      const d = lathe([
        [0.292, 0.835], [0.278, 0.870], [0.255, 0.905], [0.220, 0.935], [0.175, 0.958],
        [0.120, 0.975], [0.060, 0.985], [0.0, 0.988]
      ], 48);
      const pa = d.attributes.position, ua = d.attributes.uv;
      for (let i = 0; i < pa.count; i++) ua.setXY(i, pa.getX(i) / 0.6 + 0.5, pa.getZ(i) / 0.6 + 0.5);
      return d;
    }), dimpledTop);
    // fine bead where the dimpled wall meets the crown
    B.add(G('thimble.bead', function () {
      const t = new THREE.TorusGeometry(0.293, 0.0085, 6, 48);
      t.rotateX(Math.PI / 2);
      return t;
    }), plain, [0, 0.835, 0]);

    B.emit(g, [plain, dimpled, dimpledTop]);
    g.userData.pulse = [plain, dimpled, dimpledTop];
    g.userData.yaw = 0;
    return g;
  }

  /* ================= token 3 — BOOT ================= */

  function boot() {
    const g = new THREE.Group();
    const leather = toonR(0x86502d, { map: surfaceTex('leather'), rim: 0.22, rimColor: 0xffd5ac, rimPow: 2.4 });
    const cuffMat = toonR(0xa46a38, { map: surfaceTex('leather'), rim: 0.18, rimColor: 0xffd5ac, rimPow: 2.4 });
    const B = Builder('boot');

    const hwZ = [-0.30, -0.27, -0.20, -0.10, 0.00, 0.10, 0.22, 0.34, 0.42, 0.47, 0.50];
    const hwV = [0.060, 0.100, 0.122, 0.112, 0.108, 0.124, 0.142, 0.138, 0.114, 0.076, 0.024];
    function hw(z) {
      if (z <= hwZ[0]) return hwV[0];
      for (let i = 1; i < hwZ.length; i++) {
        if (z <= hwZ[i]) { const k = (z - hwZ[i - 1]) / (hwZ[i] - hwZ[i - 1]); return hwV[i - 1] + (hwV[i] - hwV[i - 1]) * k; }
      }
      return hwV[hwV.length - 1];
    }
    function soleBottom(z) {
      if (z < -0.10) return 0.14;
      if (z < 0.10) return 0.14 * (1 - smooth((z + 0.10) / 0.20));
      if (z > 0.40) return (z - 0.40) * 0.32;
      return 0;
    }
    const SOLE_T = 0.045;

    // sole: arched under the shank, sitting on the heel block
    B.add(G('boot.sole', function () {
      const secs = [];
      [-0.30, -0.28, -0.24, -0.18, -0.10, -0.04, 0.02, 0.10, 0.20, 0.30, 0.38, 0.44, 0.48, 0.505].forEach(function (z) {
        const b = soleBottom(z);
        secs.push({ p: z, cv: b + SOLE_T / 2, ru: hw(z) + 0.012, rvTop: SOLE_T / 2, rvBot: SOLE_T / 2, n: 8 });
      });
      return loft(secs, { seg: 28, capStart: true, capEnd: true });
    }), matSole());
    // heel block
    B.add(G('boot.heel', function () {
      return loft([
        { p: 0.000, cu: 0, cv: -0.205, ru: 0.100, rvTop: 0.082, rvBot: 0.098, n: 5 },
        { p: 0.145, cu: 0, cv: -0.205, ru: 0.112, rvTop: 0.088, rvBot: 0.104, n: 5 }
      ], { axis: 'y', seg: 28, capStart: true, capEnd: true });
    }), matSole());

    // foot upper: rounded toe box falling from the instep
    B.add(G('boot.foot', function () {
      const zs = [-0.31, -0.30, -0.26, -0.18, -0.08, 0.02, 0.10, 0.18, 0.26, 0.34, 0.41, 0.46, 0.49, 0.50];
      const tops = [0.30, 0.38, 0.43, 0.46, 0.47, 0.46, 0.41, 0.34, 0.28, 0.225, 0.195, 0.170, 0.140, 0.110];
      return loft(zs.map(function (z, i) {
        const bot = soleBottom(z) + SOLE_T - 0.004;
        const cv = bot + 0.03;
        const ruv = i === 0 || i === zs.length - 1 ? 0.03 : Math.max(0.03, hw(z) - 0.004);
        return { p: z, cv: cv, ru: ruv, rvTop: Math.max(0.02, tops[i] - cv), rvBot: 0.03, nTop: 2.3, nBot: 6 };
      }), { seg: 28 });
    }), leather);

    // shaft: tall riding-boot leg with a calf swell
    const shaftY = [0.16, 0.30, 0.42, 0.55, 0.70, 0.85, 0.97];
    const shaftU = [0.126, 0.124, 0.121, 0.127, 0.137, 0.144, 0.149];
    const shaftF = [0.200, 0.170, 0.155, 0.150, 0.154, 0.159, 0.163];
    const shaftB = [0.150, 0.150, 0.146, 0.152, 0.160, 0.166, 0.170];
    const ZC = -0.14;
    B.add(G('boot.shaft', function () {
      return loft(shaftY.map(function (y, i) {
        return { p: y, cu: 0, cv: ZC, ru: shaftU[i], rvTop: shaftF[i], rvBot: shaftB[i], n: 2.2 };
      }), { axis: 'y', seg: 32 });
    }), leather);

    // folded cuff: steps out, rolls over at the top, drops inside
    B.add(G('boot.cuff', function () {
      const u = 0.149, f = 0.163, b = 0.170;
      return loft([
        { p: 0.935, cv: ZC, ru: u - 0.004, rvTop: f - 0.004, rvBot: b - 0.004 },
        { p: 0.950, cv: ZC, ru: u + 0.022, rvTop: f + 0.022, rvBot: b + 0.022 },
        { p: 0.965, cv: ZC, ru: u + 0.028, rvTop: f + 0.028, rvBot: b + 0.028 },
        { p: 1.120, cv: ZC, ru: u + 0.032, rvTop: f + 0.032, rvBot: b + 0.034 },
        { p: 1.160, cv: ZC, ru: u + 0.030, rvTop: f + 0.030, rvBot: b + 0.032 },
        { p: 1.182, cv: ZC, ru: u + 0.016, rvTop: f + 0.016, rvBot: b + 0.018 },
        { p: 1.186, cv: ZC, ru: u - 0.002, rvTop: f - 0.002, rvBot: b },
        { p: 1.170, cv: ZC, ru: u - 0.014, rvTop: f - 0.014, rvBot: b - 0.012 },
        { p: 1.080, cv: ZC, ru: u - 0.018, rvTop: f - 0.018, rvBot: b - 0.016 },
        { p: 1.078, cv: ZC, ru: 0.002, rvTop: 0.002, rvBot: 0.002 }
      ].map(function (s) { s.n = 2.2; return s; }), { axis: 'y', seg: 32 });
    }), cuffMat);
    // dark interior floor
    B.add(G('boot.mouth', function () {
      const c = new THREE.CircleGeometry(1, 24);
      c.rotateX(-Math.PI / 2);
      return c;
    }), matSole(), [0, 1.082, ZC + 0.002], null, [0.128, 1, 0.142]);
    // pull tab at the back
    B.add(G('boot.tab', function () { return new THREE.TorusGeometry(0.034, 0.010, 5, 12, Math.PI); }),
      cuffMat, [0, 1.175, ZC - 0.198], [0, Math.PI / 2, 0]);

    // eyelets and crossed laces up the front of the shaft
    function frontZ(y, x) {
      let i = 0;
      while (i < shaftY.length - 2 && y > shaftY[i + 1]) i++;
      const k = clamp01((y - shaftY[i]) / (shaftY[i + 1] - shaftY[i]));
      const ru = shaftU[i] + (shaftU[i + 1] - shaftU[i]) * k;
      const rf = shaftF[i] + (shaftF[i + 1] - shaftF[i]) * k;
      const c = clamp01(Math.abs(x) / ru);
      return ZC + rf * Math.pow(1 - Math.pow(c, 2.2), 1 / 2.2);
    }
    const eyelet = G('boot.eyelet', function () { return new THREE.TorusGeometry(0.016, 0.0055, 5, 10); });
    const rows = [0.40, 0.50, 0.60, 0.70, 0.80, 0.895];
    const EX = 0.050;
    const pts = rows.map(function (y) {
      return [[-EX, y, frontZ(y, EX) + 0.004], [EX, y, frontZ(y, EX) + 0.004]];
    });
    pts.forEach(function (row) {
      row.forEach(function (p) {
        const yaw = Math.atan2(p[0], 0.22);
        B.add(eyelet, matBrass(), p, [0, yaw, 0]);
      });
    });
    const laceList = [];
    for (let r = 0; r < rows.length - 1; r++) {
      for (let s = 0; s < 2; s++) {
        const a = pts[r][s], b = pts[r + 1][1 - s];
        laceList.push(rod([a[0], a[1], a[2] + 0.006], [b[0], b[1], b[2] + 0.006], 0.0075, 0.0075, 5));
      }
    }
    // the bow at the top of the lacing
    const top = pts[rows.length - 1];
    const bz = (top[0][2] + top[1][2]) / 2 + 0.012;
    laceList.push(placed(new THREE.TorusGeometry(0.030, 0.0075, 5, 12), [-0.030, 0.915, bz], [0, 0, 0.5]));
    laceList.push(placed(new THREE.TorusGeometry(0.030, 0.0075, 5, 12), [0.030, 0.915, bz], [0, 0, -0.5]));
    laceList.push(rod([-0.004, 0.900, bz], [-0.030, 0.84, bz + 0.010], 0.0075, 0.0075, 5));
    laceList.push(rod([0.004, 0.900, bz], [0.026, 0.835, bz + 0.012], 0.0075, 0.0075, 5));
    B.add(G('boot.laces', function () { return merge(laceList.map(function (x) { return placed(x); })); }), matLace());

    // Raised welt and tiny saddle stitches, merged into the existing lace bin.
    // The dotted seam follows the toe and both sides just above the sole.
    const welt = [];
    [-1, 1].forEach(function (sign) {
      const line = [];
      for (let z = -0.27; z <= 0.46; z += 0.055) {
        const x = sign * (hw(z) + 0.009), y = soleBottom(z) + SOLE_T + 0.004;
        line.push([x, y, z]);
        welt.push(rod([x - sign * 0.008, y + 0.003, z], [x + sign * 0.004, y + 0.003, z + 0.008], 0.0028, 0.0028, 4));
      }
      welt.push(tube(line, 0.0035, 16, 4));
    });
    B.add(G('boot.weltStitches', function () { return merge(welt.map(function (x) { return placed(x); })); }), matLace());

    B.emit(g, [leather, cuffMat, matSole()]);
    g.userData.pulse = [leather, cuffMat];
    g.userData.yaw = -0.55;
    return g;
  }

  /* ================= token 4 — RACING CAR ================= */

  function car() {
    const g = new THREE.Group();
    const inner = new THREE.Group();
    g.add(inner);
    const paint = std(0xffffff, { map: carPaintTex(), metal: 0.55, rough: 0.27, rim: 0.12 });
    const paintPlain = std(0xc3141b, { metal: 0.55, rough: 0.27, rim: 0.12 });
    const B = Builder('car');

    // cigar body
    B.add(G('car.body', function () {
      const zs = [CAR_Z0, -0.72, -0.62, -0.45, -0.25, 0.00, 0.25, 0.45, 0.58, 0.66, CAR_Z1];
      const ru = [0.012, 0.050, 0.100, 0.148, 0.172, 0.180, 0.176, 0.165, 0.148, 0.128, 0.112];
      const rt = [0.012, 0.050, 0.100, 0.145, 0.165, 0.168, 0.160, 0.150, 0.138, 0.122, 0.108];
      const rb = [0.012, 0.050, 0.100, 0.150, 0.168, 0.170, 0.165, 0.155, 0.140, 0.124, 0.108];
      const cv = [0.370, 0.365, 0.355, 0.335, 0.315, 0.305, 0.300, 0.300, 0.298, 0.295, 0.293];
      return loft(zs.map(function (z, i) {
        return { p: z, cv: cv[i], ru: ru[i], rvTop: rt[i], rvBot: rb[i], nTop: 2.0, nBot: 2.7 };
      }), { seg: 36, capEnd: true });
    }), paint);

    // headrest fairing running into the tail
    B.add(G('car.fairing', function () {
      const zs = [-0.29, -0.30, -0.34, -0.42, -0.53, -0.63, -0.70];
      const ru = [0.004, 0.050, 0.064, 0.058, 0.045, 0.024, 0.004];
      const cv = [0.452, 0.452, 0.450, 0.442, 0.428, 0.410, 0.395];
      const rt = [0.004, 0.075, 0.095, 0.078, 0.052, 0.025, 0.004];
      return loft(zs.map(function (z, i) {
        return { p: z, cv: cv[i], ru: ru[i], rvTop: rt[i], rvBot: 0.04 };
      }), { seg: 20 });
    }), paintPlain);

    // cockpit: padded rim, dark well, seat back, wheel, aero screen
    B.add(G('car.cockpitRim', function () {
      const t = new THREE.TorusGeometry(0.100, 0.026, 7, 28);
      t.rotateX(Math.PI / 2);
      t.scale(0.98, 1, 1.38);
      return t;
    }), matCockpit(), [0, 0.468, -0.165]);
    B.add(G('car.cockpitWell', function () {
      const c = new THREE.CircleGeometry(0.1, 24);
      c.rotateX(-Math.PI / 2);
      c.scale(0.98, 1, 1.38);
      return c;
    }), matInk(), [0, 0.474, -0.165]);
    B.add(G('car.seat', function () { return rbox(0.13, 0.07, 0.03, 0.01); }), matCockpit(), [0, 0.47, -0.285], [-0.25, 0, 0]);
    B.add(G('car.wheelS', function () { return new THREE.TorusGeometry(0.046, 0.0075, 5, 18); }), matInk(), [0, 0.535, -0.075], [-0.55, 0, 0]);
    B.add(G('car.column', function () { return rod([0, 0.47, 0.0], [0, 0.53, -0.07], 0.006, 0.006, 5); }), matInk());
    B.add(G('car.screen', function () {
      const s = new THREE.CylinderGeometry(0.125, 0.125, 0.075, 14, 1, true, -0.75, 1.5);
      return s;
    }), matGlass(), [0, 0.52, -0.105], [-0.38, 0, 0]);
    B.add(G('car.fuelCap', function () { return new THREE.SphereGeometry(1, 12, 6); }),
      matChrome(), [0.080, 0.457, -0.36], null, [0.025, 0.008, 0.025]);

    // nose: chrome bezel + slatted grille
    B.add(G('car.bezel', function () { return new THREE.TorusGeometry(0.104, 0.013, 6, 28); }), matChrome(), [0, 0.293, CAR_Z1 + 0.004]);
    const grilleMat = S('grilleMat', function () { return std(0xffffff, { map: grilleTex(), metal: 0.85, rough: 0.25 }); });
    B.add(G('car.grille', function () { return new THREE.CircleGeometry(0.098, 24); }), grilleMat, [0, 0.293, CAR_Z1 + 0.003]);

    // exhausts: four headers out of the right flank into a long collector
    const exh = [];
    [0.19, 0.11, 0.03, -0.05].forEach(function (z) {
      exh.push(tube([[0.150, 0.345, z], [0.198, 0.322, z - 0.012], [0.214, 0.262, z - 0.055], [0.206, 0.200, z - 0.12], [0.200, 0.178, z - 0.17]], 0.0125, 12, 6));
    });
    exh.push(rod([0.200, 0.176, 0.0], [0.200, 0.176, -0.70], 0.024, 0.024, 10));
    exh.push(rod([0.200, 0.176, -0.70], [0.200, 0.176, -0.81], 0.024, 0.036, 10));
    B.add(G('car.exhaust', function () { return merge(exh.map(function (x) { return placed(x); })); }), matChrome());

    // axles, cycle fenders and their stays
    const WX = 0.292, WY = 0.20, WZF = 0.45, WZR = -0.42;
    const chromeBits = [];
    [WZF, WZR].forEach(function (z) { chromeBits.push(rod([-WX, WY, z], [WX, WY, z], 0.012, 0.012, 6)); });
    const fender = G('car.fender', function () {
      const s = new THREE.Shape();
      const a0 = 0.30, a1 = 2.80, ro = 0.236, ri = 0.222;
      s.absarc(0, 0, ro, a0, a1, false);
      s.lineTo(Math.cos(a1) * ri, Math.sin(a1) * ri);
      s.absarc(0, 0, ri, a1, a0, true);
      s.closePath();
      const e = new THREE.ExtrudeGeometry(s, { depth: 0.104, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, curveSegments: 14 });
      e.rotateY(-Math.PI / 2);
      e.translate(0.052, 0, 0);
      return e;
    });
    [[WX, WZF], [-WX, WZF], [WX, WZR], [-WX, WZR]].forEach(function (w) {
      B.add(fender, paintPlain, [w[0], WY, w[1]]);
      const sx = Math.sign(w[0]);
      chromeBits.push(rod([sx * 0.155, 0.37, w[1]], [sx * 0.240, 0.41, w[1]], 0.008, 0.008, 5));
    });
    B.add(G('car.chromeBits', function () { return merge(chromeBits.map(function (x) { return placed(x); })); }), matChrome());

    B.emit(inner, [paint, paintPlain, matChrome()]);

    // wire wheels (separate so they can roll)
    const tyreGeo = G('car.tyre', function () {
      const t = new THREE.TorusGeometry(0.155, 0.046, 9, 26);
      t.rotateY(Math.PI / 2);
      const drum = new THREE.CircleGeometry(0.104, 18);
      drum.rotateY(Math.PI / 2);
      drum.translate(-0.026, 0, 0);
      return merge([placed(t), placed(drum)]);
    });
    const wireGeo = G('car.wire', function () {
      const parts = [];
      parts.push(placed(new THREE.TorusGeometry(0.112, 0.011, 5, 24)));
      parts.push(placed(new THREE.CylinderGeometry(0.030, 0.034, 0.085, 10), null, [Math.PI / 2, 0, 0]));
      parts.push(placed(new THREE.BoxGeometry(0.085, 0.012, 0.010), [0, 0, 0.046], [0, 0, 0.6]));
      parts.push(placed(new THREE.BoxGeometry(0.085, 0.012, 0.010), [0, 0, 0.046], [0, 0, -0.6]));
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2, dz = (i % 2 ? 0.014 : -0.014);
        parts.push(rod([Math.cos(a) * 0.03, Math.sin(a) * 0.03, dz * 1.6], [Math.cos(a + 0.25) * 0.108, Math.sin(a + 0.25) * 0.108, 0], 0.0035, 0.0035, 4));
      }
      const m = merge(parts);
      m.rotateY(Math.PI / 2);
      return m;
    });
    const wheels = [];
    const tyreInstances = new THREE.InstancedMesh(tyreGeo, matRubber(), 4);
    const wireInstances = new THREE.InstancedMesh(wireGeo, matChrome(), 4);
    tyreInstances.castShadow = true;
    inner.add(tyreInstances, wireInstances);
    [[WX, WZF], [-WX, WZF], [WX, WZR], [-WX, WZR]].forEach(function (w, i) {
      const wg = new THREE.Group();
      wg.position.set(w[0], WY, w[1]);
      if (w[0] < 0) wg.rotation.y = Math.PI;
      wg.updateMatrix();
      tyreInstances.setMatrixAt(i, wg.matrix);
      wireInstances.setMatrixAt(i, wg.matrix);
      wheels.push(wg);
    });
    tyreInstances.instanceMatrix.needsUpdate = true;
    wireInstances.instanceMatrix.needsUpdate = true;

    inner.scale.setScalar(1.15);
    g.userData.wheels = wheels;
    g.userData.wheelMeshes = [tyreInstances, wireInstances];
    g.userData.wheelR = 0.20 * 1.15;
    g.userData.pulse = [paint, paintPlain];
    g.userData.yaw = -0.42;
    return g;
  }

  /* ================= token 5 — BATTLESHIP ================= */

  function ship() {
    const g = new THREE.Group();
    const hull = std(0xffffff, { map: hullTex(), metal: 0.55, rough: 0.42, rim: 0.12 });
    const sup = std(0xa9b1ba, { metal: 0.55, rough: 0.38, rim: 0.12 });
    const B = Builder('ship');

    const zs = [-0.80, -0.785, -0.75, -0.66, -0.50, -0.25, 0.05, 0.30, 0.50, 0.64, 0.74, 0.81, 0.855];
    const hw = [0.070, 0.105, 0.135, 0.162, 0.178, 0.184, 0.184, 0.176, 0.150, 0.112, 0.070, 0.030, 0.004];
    const deck = [0.252, 0.252, 0.250, 0.247, 0.243, 0.240, 0.241, 0.250, 0.268, 0.290, 0.312, 0.330, 0.340];
    const rb = [0.110, 0.125, 0.140, 0.150, 0.150, 0.150, 0.150, 0.150, 0.145, 0.130, 0.105, 0.070, 0.020];
    const CV = 0.14;
    function deckAt(z) {
      for (let i = 1; i < zs.length; i++) {
        if (z <= zs[i]) { const k = (z - zs[i - 1]) / (zs[i] - zs[i - 1]); return deck[i - 1] + (deck[i] - deck[i - 1]) * k; }
      }
      return deck[deck.length - 1];
    }
    function hwAt(z) {
      for (let i = 1; i < zs.length; i++) {
        if (z <= zs[i]) { const k = (z - zs[i - 1]) / (zs[i] - zs[i - 1]); return hw[i - 1] + (hw[i] - hw[i - 1]) * k; }
      }
      return 0;
    }

    // hull with sheer line rising to the bow and a raked stem
    B.add(G('ship.hull', function () {
      return loft(zs.map(function (z, i) {
        return { p: z, cv: CV, ru: hw[i], rvTop: deck[i] - CV, rvBot: rb[i], nTop: 9, nBot: 2.6 };
      }), {
        seg: 36, capStart: true, minV: 0.0,
        uvFn: function (x, y, z) { return [(z - HULL_Z0) / HULL_LEN, y / HULL_H]; }
      });
    }), hull);
    // planked deck following the sheer
    B.add(G('ship.deck', function () {
      const dz = zs.slice(1, zs.length - 1);
      return loft(dz.map(function (z) {
        return { p: z, cv: deckAt(z) - 0.002, ru: Math.max(0.004, hwAt(z) - 0.016), rvTop: 0.007, rvBot: 0.004, n: 8 };
      }), { seg: 28, capStart: true, capEnd: true });
    }), matDeck());

    // superstructure
    B.add(G('ship.house1', function () { return rbox(0.21, 0.095, 0.50, 0.04); }), sup, [0, 0.236, 0.02]);
    B.add(G('ship.house2', function () { return rbox(0.17, 0.085, 0.29, 0.035); }), sup, [0, 0.325, 0.10]);
    B.add(G('ship.tower', function () { return rbox(0.12, 0.075, 0.12, 0.03); }), sup, [0, 0.405, 0.17]);
    B.add(G('ship.bridgeWin', function () { return rbox(0.128, 0.024, 0.128, 0.032); }), matInk(), [0, 0.478, 0.17]);
    B.add(G('ship.bridgeTop', function () { return rbox(0.25, 0.018, 0.075, 0.02); }), sup, [0, 0.500, 0.19]);
    B.add(G('ship.top', function () { return new THREE.CylinderGeometry(0.042, 0.036, 0.03, 12); }), sup, [0, 0.765, 0.15]);
    // funnel with a black cap, oval and raked
    B.add(G('ship.funnel', function () {
      const f = new THREE.CylinderGeometry(0.052, 0.060, 0.27, 16);
      f.scale(1, 1, 1.45);
      f.translate(0, 0.135, 0);
      f.rotateX(-0.12);
      return f;
    }), sup, [0, 0.33, -0.10]);
    B.add(G('ship.cap', function () {
      const f = new THREE.CylinderGeometry(0.054, 0.054, 0.04, 16);
      f.scale(1, 1, 1.45);
      f.translate(0, 0.27, 0);
      f.rotateX(-0.12);
      return f;
    }), matHullDark(), [0, 0.33, -0.10]);

    // turrets: A, B (superfiring on a barbette) and X facing aft
    const turretGeo = G('ship.turret', function () {
      const t = new THREE.CylinderGeometry(0.060, 0.068, 0.052, 16);
      t.translate(0, 0.026, 0);
      const f = rbox(0.12, 0.046, 0.05, 0.012);
      f.translate(0, 0, 0.045);
      return merge([placed(t), placed(f)]);
    });
    const barrelGeo = G('ship.barrels', function () {
      const parts = [];
      [-0.03, 0, 0.03].forEach(function (x) { parts.push(rod([x, 0.028, 0.05], [x, 0.042, 0.25], 0.010, 0.0075, 6)); });
      return merge(parts.map(function (x) { return placed(x); }));
    });
    B.add(G('ship.barbette', function () { return new THREE.CylinderGeometry(0.066, 0.07, 0.07, 16); }), sup, [0, 0.27, 0.32]);
    [[0.52, deckAt(0.52) - 0.004, 0], [0.32, 0.302, 0], [-0.50, deckAt(-0.50) - 0.004, Math.PI]].forEach(function (t) {
      B.add(turretGeo, sup, [0, t[1], t[0]], [0, t[2], 0]);
      B.add(barrelGeo, matGunmetal(), [0, t[1], t[0]], [0, t[2], 0]);
    });
    // secondary mounts along the sides
    [[0.115, 0.22], [-0.115, 0.22], [0.115, -0.25], [-0.115, -0.25]].forEach(function (m) {
      B.add(G('ship.sec', function () { return new THREE.CylinderGeometry(0.024, 0.028, 0.03, 10); }), sup, [m[0], deckAt(m[1]) + 0.015, m[1]]);
      B.add(G('ship.secGun', function () { return rod([0, 0, 0], [0, 0.004, 0.08], 0.006, 0.005, 5); }), matGunmetal(),
        [m[0], deckAt(m[1]) + 0.02, m[1]], [0, m[0] > 0 ? 0.9 : -0.9, 0]);
    });
    // lifeboats by the funnel
    [0.118, -0.118].forEach(function (x) {
      B.add(G('ship.boat', function () { return new THREE.SphereGeometry(1, 10, 6); }), matBoat(), [x, 0.35, -0.13], null, [0.024, 0.017, 0.07]);
      B.add(G('ship.boatSeat', function () { return rbox(0.024, 0.004, 0.075, 0.01); }),
        matHullDark(), [x, 0.365, -0.13]);
    });
    // masts and yards
    const mastBits = [];
    mastBits.push(rod([0, 0.51, 0.15], [0, 1.0, 0.15], 0.011, 0.007, 6));
    mastBits.push(rod([-0.05, 0.40, 0.08], [0, 0.76, 0.15], 0.006, 0.006, 5));
    mastBits.push(rod([0.05, 0.40, 0.08], [0, 0.76, 0.15], 0.006, 0.006, 5));
    mastBits.push(rod([-0.11, 0.88, 0.15], [0.11, 0.88, 0.15], 0.005, 0.005, 4));
    mastBits.push(rod([0, 0.32, -0.34], [0, 0.78, -0.34], 0.009, 0.006, 6));
    mastBits.push(rod([-0.08, 0.70, -0.34], [0.08, 0.70, -0.34], 0.005, 0.005, 4));
    mastBits.push(rod([0, 0.33, 0.80], [0, 0.44, 0.80], 0.004, 0.004, 4));      // jack staff
    mastBits.push(rod([-0.105, 0.505, 0.19], [0.105, 0.505, 0.19], 0.007, 0.007, 6));
    [-1, 1].forEach(function (s) {
      mastBits.push(rod([s * 0.105, 0.32, -0.20], [s * 0.153, 0.395, -0.20], 0.004, 0.004, 5));
      mastBits.push(rod([s * 0.105, 0.32, -0.06], [s * 0.153, 0.395, -0.06], 0.004, 0.004, 5));
    });
    B.add(G('ship.masts', function () { return merge(mastBits.map(function (x) { return placed(x); })); }), matGunmetal());

    B.emit(g, [hull, sup]);

    // streaming pennant at the masthead (animated)
    const pen = new THREE.Mesh(G('ship.pennant', function () {
      const p = new THREE.BufferGeometry();
      p.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, -0.05, 0, 0, -0.022, -0.24], 3));
      p.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0.5], 2));
      p.computeVertexNormals();
      return p;
    }), matFlag());
    pen.position.set(0, 0.995, 0.145);
    g.add(pen);

    g.userData.pennant = pen;
    g.userData.pulse = [hull, sup];
    g.userData.yaw = -0.45;
    return g;
  }

  /* ================= token 6 — SCOTTIE DOG ================= */

  function dog() {
    const g = new THREE.Group();
    const inner = new THREE.Group();
    g.add(inner);
    const coat = std(0x2f333a, { metal: 0.6, rough: 0.40, rim: 0.20, rimColor: 0xffc890, rimPow: 2.4 });
    const B = Builder('dog');

    // fur fringe: a jagged hem on the skirt and the beard
    function fringe(limit, amp, fz, fx) {
      return function (v) {
        if (v.y < limit) {
          const k = clamp01((limit - v.y) / 0.05);
          v.y -= amp * k * (0.5 + 0.5 * Math.sin(v.z * fz + v.x * fx));
        }
      };
    }

    // body: deep chest, low skirt, level topline
    B.add(G('dog.body', function () {
      const zs = [-0.40, -0.375, -0.32, -0.20, 0.00, 0.14, 0.24, 0.30, 0.335];
      const ru = [0.020, 0.090, 0.132, 0.145, 0.140, 0.140, 0.126, 0.092, 0.020];
      const cv = [0.468, 0.468, 0.468, 0.465, 0.458, 0.463, 0.473, 0.478, 0.478];
      const rt = [0.020, 0.080, 0.108, 0.115, 0.112, 0.120, 0.122, 0.090, 0.020];
      const rb = [0.020, 0.200, 0.330, 0.378, 0.386, 0.386, 0.360, 0.250, 0.020];
      return loft(zs.map(function (z, i) {
        return { p: z, cv: cv[i], ru: ru[i], rvTop: rt[i], rvBot: rb[i], nTop: 2.4, nBot: 3.6 };
      }), { seg: 32, warp: fringe(0.15, 0.026, 95, 55) });
    }), coat);
    // haunches
    [0.088, -0.088].forEach(function (x) {
      B.add(G('dog.haunch', function () { return new THREE.SphereGeometry(1, 14, 10); }), coat, [x, 0.36, -0.25], null, [0.065, 0.12, 0.11]);
    });
    // short legs and paws
    const leg = G('dog.leg', function () { return new THREE.CylinderGeometry(0.050, 0.058, 0.20, 10); });
    const paw = G('dog.paw', function () { return new THREE.SphereGeometry(1, 12, 8); });
    [[0.084, 0.13], [-0.084, 0.13], [0.090, -0.25], [-0.090, -0.25]].forEach(function (p) {
      B.add(leg, coat, [p[0], 0.10, p[1]]);
      B.add(paw, coat, [p[0], 0.032, p[1] + 0.022], null, [0.058, 0.034, 0.076]);
    });
    // neck
    B.add(G('dog.neck', function () { return new THREE.SphereGeometry(1, 14, 10); }), coat, [0, 0.62, 0.225], [-0.45, 0, 0], [0.108, 0.15, 0.12]);
    // long brick head with the beard hanging from the muzzle
    B.add(G('dog.head', function () {
      const zs = [0.195, 0.225, 0.29, 0.37, 0.41, 0.48, 0.55, 0.595, 0.612];
      const ru = [0.020, 0.084, 0.100, 0.092, 0.080, 0.074, 0.068, 0.058, 0.020];
      const cv = [0.725, 0.725, 0.728, 0.718, 0.700, 0.692, 0.688, 0.688, 0.688];
      const rt = [0.020, 0.078, 0.094, 0.086, 0.064, 0.058, 0.054, 0.044, 0.020];
      const rb = [0.020, 0.080, 0.098, 0.112, 0.130, 0.158, 0.172, 0.150, 0.040];
      return loft(zs.map(function (z, i) {
        return { p: z, cv: cv[i], ru: ru[i], rvTop: rt[i], rvBot: rb[i], nTop: 2.8, nBot: 3.0 };
      }), { seg: 28, warp: fringe(0.57, 0.020, 120, 80) });
    }), coat);
    // bushy brows, eyes, nose
    [0.046, -0.046].forEach(function (x) {
      B.add(G('dog.brow', function () { return new THREE.SphereGeometry(1, 10, 7); }), coat, [x, 0.792, 0.375], [0.45, 0, x > 0 ? -0.25 : 0.25], [0.034, 0.022, 0.058]);
    });
    const eyeMat = S('dogEye', function () { return std(0x0d0d0f, { metal: 0.1, rough: 0.4, env: 0.35 }); });
    const eyeGeo = G('dog.eye', function () { return new THREE.SphereGeometry(0.014, 10, 8); });
    B.add(eyeGeo, eyeMat, [0.077, 0.760, 0.385]);
    B.add(eyeGeo, eyeMat, [-0.077, 0.760, 0.385]);
    B.add(G('dog.nose', function () { return new THREE.SphereGeometry(1, 12, 9); }), eyeMat, [0, 0.728, 0.607], null, [0.036, 0.026, 0.026]);
    // pricked ears: short, broad-based triangles
    const ear = G('dog.ear', function () { return new THREE.ConeGeometry(0.054, 0.140, 7); });
    B.add(ear, coat, [0.056, 0.848, 0.266], [-0.10, 0, -0.16], [1, 1, 0.5]);
    B.add(ear, coat, [-0.056, 0.848, 0.266], [-0.10, 0, 0.16], [1, 1, 0.5]);
    // red collar with a gold $ tag
    const CT = Math.PI / 2 + 0.55, CR = 0.100;
    B.add(G('dog.collar', function () { return new THREE.TorusGeometry(CR, 0.018, 7, 26); }), matCollar(), [0, 0.60, 0.25], [CT, 0, 0], [0.96, 1, 1]);
    const tagY = 0.60 + CR * Math.cos(CT) - 0.038, tagZ = 0.25 + CR * Math.sin(CT) + 0.012;
    B.add(G('dog.tagDisc', function () { return new THREE.CylinderGeometry(0.030, 0.030, 0.007, 16); }), matGold(), [0, tagY, tagZ], [Math.PI / 2 - 0.25, 0, 0]);
    B.add(G('dog.tagFace', function () { return new THREE.CircleGeometry(0.027, 16); }), matTag(), [0, tagY - 0.001, tagZ + 0.0045], [-0.25, 0, 0]);
    B.add(G('dog.ring', function () { return new THREE.TorusGeometry(0.010, 0.003, 4, 10); }), matGold(), [0, tagY + 0.033, tagZ - 0.004], [0, Math.PI / 2, 0]);

    B.emit(inner, [coat]);

    // upright carrot tail on its own pivot so it can wag
    const tail = new THREE.Group();
    tail.position.set(0, 0.555, -0.375);
    tail.rotation.x = -0.32;
    const tm = new THREE.Mesh(G('dog.tail', function () {
      return loft([
        { p: 0, cv: 0, ru: 0.039, rv: 0.036 },
        { p: 0.08, cv: -0.009, ru: 0.032, rv: 0.030 },
        { p: 0.16, cv: -0.018, ru: 0.021, rv: 0.020 },
        { p: 0.22, cv: -0.021, ru: 0.002, rv: 0.002 }
      ], { axis: 'y', seg: 10, capStart: true });
    }), coat);
    tm.castShadow = true;
    tail.add(tm);
    inner.add(tail);

    inner.scale.setScalar(1.1);
    g.userData.tail = tail;
    g.userData.pulse = [coat];
    g.userData.yaw = -0.5;
    return g;
  }

  /* ================= the rig ================= */

  const DEFS = [
    { id: 'hat', label: 'Top hat', make: topHat },
    { id: 'thimble', label: 'Thimble', make: thimble },
    { id: 'boot', label: 'Boot', make: boot },
    { id: 'car', label: 'Racing car', make: car },
    { id: 'ship', label: 'Battleship', make: ship },
    { id: 'dog', label: 'Scottie dog', make: dog }
  ];

  // Stand a model on y = 0 and centre its footprint on the origin.
  function seat(model) {
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const wrap = new THREE.Group();
    model.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    wrap.add(model);
    wrap.userData = model.userData;
    return { node: wrap, size: size };
  }

  let api = null;

  PIECES.build = function (scene, world) {
    if (api) return api;

    const W = world || window.WORLD;
    const TOP_Y = W.const.TOP_Y;
    const COLORS = W.colors || [0xd8262c, 0x1b63b5, 0x1fa85c, 0xf5a91f, 0x8e44ad, 0x17a2b8];

    const group = new THREE.Group();
    group.name = 'pieces';
    scene.add(group);

    /* ---- ring maths ---- */

    // Standing spot on a tile: `lat` runs along the edge, `inw` toward the
    // board centre. Never leaves the ring, so paths can never cut the middle.
    function tilePos(index, lat, inw, out) {
      const lay = W.tileAt(((index % 40) + 40) % 40);
      const r = lay.rotY;
      const sx = Math.cos(r), sz = -Math.sin(r);
      const ix = Math.sin(r), iz = Math.cos(r);
      const v = out || new THREE.Vector3();
      lat = lat || 0;
      inw = inw || 0;
      return v.set(lay.pos[0] + sx * lat + ix * inw, TOP_Y, lay.pos[1] + sz * lat + iz * inw);
    }
    function tileYaw(index) { return W.tileAt(((index % 40) + 40) % 40).rotY; }
    function restYaw(tk, index) { return tileYaw(index) + (tk._bias || 0); }

    function ringPath(from, to, forceDir) {
      const fwd = (to - from + 40) % 40, bwd = (from - to + 40) % 40;
      const path = [];
      if (fwd === 0) return path;
      let dir = 1;
      if (forceDir === 'back') dir = -1;
      else if (forceDir === 'fwd') dir = 1;
      else if (bwd < fwd) dir = -1;
      const steps = dir > 0 ? fwd : bwd;
      for (let k = 1; k <= steps; k++) path.push(((from + dir * k) % 40 + 40) % 40);
      return path;
    }

    function shortAngle(a, b) {
      let d = (b - a) % (Math.PI * 2);
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      return d;
    }

    /* ---- ground decals ---- */

    const decalGeo = G('rig.decal', function () {
      const p = new THREE.PlaneGeometry(1, 1);
      p.rotateX(-Math.PI / 2);
      return p;
    });

    /* ---- build the six ---- */

    // spread round the ring so no first-person shot looks straight into a
    // neighbour: hat GO, thimble 6, boot 13, car 20, ship 26, dog 33
    const START_TILES = [0, 6, 13, 20, 26, 33];
    const tokens = [];

    DEFS.forEach(function (def_, i) {
      const holder = new THREE.Group();
      holder.name = 'piece.' + def_.id;
      holder.rotation.order = 'YXZ';
      group.add(holder);

      const seated = seat(def_.make());
      const model = seated.node, size = seated.size;
      const body = new THREE.Group();            // hop / bob / lean / squash live here
      body.rotation.order = 'YXZ';
      body.add(model);
      holder.add(body);

      // soft contact shadow: a blurred dark ellipse on the tile
      const shMat = new THREE.MeshBasicMaterial({
        map: shadowTex(), transparent: true, opacity: 0.62, depthWrite: false,
        toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
      });
      const shadowMesh = new THREE.Mesh(decalGeo, shMat);
      const shBase = [size.x * 1.16 + 0.14, size.z * 1.12 + 0.14];
      shadowMesh.scale.set(shBase[0], 1, shBase[1]);
      shadowMesh.position.y = 0.004;
      shadowMesh.renderOrder = 1;
      holder.add(shadowMesh);

      // warm pool of light for the active piece
      const poolMat = new THREE.MeshBasicMaterial({
        map: poolTex(), transparent: true, opacity: 0, depthWrite: false,
        blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
      });
      const pool = new THREE.Mesh(decalGeo, poolMat);
      const pr = Math.max(size.x, size.z) * 1.15 + 0.65;
      pool.scale.set(pr, 1, pr);
      pool.position.y = 0.003;
      pool.renderOrder = 2;
      pool.visible = false;
      holder.add(pool);

      // rim uniforms that pulse when active
      const rims = [];
      (model.userData.pulse || []).forEach(function (m) {
        if (m.userData && m.userData.rimU) rims.push({ u: m.userData.rimU.value, base: m.userData.rimBase, gain: m.userData.rimGain });
      });

      const startTile = START_TILES[i % START_TILES.length];
      const lat = (i % 2 ? 0.20 : -0.20);
      const inw = 0.18 + (i % 3) * 0.08;
      const bias = model.userData.yaw || 0;

      const tk = {
        id: def_.id,
        label: def_.label,
        index: i,
        color: COLORS[i % COLORS.length],
        group: holder,
        body: body,
        model: model,
        tileIndex: startTile,
        height: size.y,
        size: { x: size.x, y: size.y, z: size.z },
        _lat: lat, _inw: inw,
        _lat0: lat, _inw0: inw,
        _bias: bias, _bias0: bias,
        _base: new THREE.Vector3(),
        _mv: null,
        _hopY: 0, _sq: 1, _lean: 0,
        _yaw: tileYaw(startTile) + bias,
        _phase: i * 1.37,
        _active: false,
        _emis: 0,
        _rims: rims,
        _shadow: shadowMesh, _shMat: shMat, _shBase: shBase,
        _pool: pool, _poolMat: poolMat,
        _wheels: model.userData.wheels || null,
        _wheelMeshes: model.userData.wheelMeshes || null,
        _wheelR: model.userData.wheelR || 0.2,
        _tail: model.userData.tail || null,
        _pennant: model.userData.pennant || null,
        _fade: 1, _fadeWant: 1, _fmats: null,
        // fade target 0..1 (eased in update); used instead of popping visibility
        fadeTo: function (v) { tk._fadeWant = v < 0 ? 0 : (v > 1 ? 1 : v); },
        moveTo: function (tileIndex, dur, opts) { return walk(tk, tileIndex, dur, opts); },
        // pov.js calls token.placeAt(tokenIndex, tileIndex); a bare (tileIndex) works too
        placeAt: function (a, b) { return placeTk(tk, b === undefined ? a : b); }
      };

      tilePos(startTile, lat, inw, tk._base);
      holder.position.copy(tk._base);
      holder.rotation.y = tk._yaw;

      tokens.push(tk);
    });

    /* ---- movement: a small state machine, ticked from update() ----
       Each tile is one hop: crouch (0-10%), airborne arc (10-90%) leaning
       into the travel direction, landing squash (88-100%). After the last hop
       the piece settles: turns to face the board centre with a soft overshoot
       while the squash springs out. Interrupting carries height and squash. */

    // 0.42 s is the brisk floor (turn.js caps a walk at ~3.5 s, striding two
    // tiles a hop on long routes); up to 0.82 s for those longer leaps
    const HOP_MIN = 0.42, HOP_MAX = 0.82, SETTLE = 0.55;

    function walk(tk, tileIndex, dur, opts) {
      opts = opts || {};
      const target = ((Math.round(tileIndex) % 40) + 40) % 40;
      if (opts.lat !== undefined) tk._lat = opts.lat;
      if (opts.inw !== undefined) tk._inw = opts.inw;
      if (opts.bias !== undefined) tk._bias = opts.bias;
      if (!opts.force) tk._wantScale = 1;

      const carryY = tk._hopY, carryS = tk._sq;
      tk._mv = null;

      if (ENGINE.reduce || (dur !== undefined && dur !== null && dur < 0.1)) {
        return placeTk(tk, target);
      }

      let path = ringPath(tk.tileIndex, target, opts.dir);
      // opts.stride: long routes take bigger leaps (every 2nd tile) so a walk
      // stays short without the piece scurrying
      const stride = Math.max(1, Math.round(opts.stride || 1));
      if (stride > 1 && path.length > stride) {
        path = path.filter(function (t, i) { return (path.length - 1 - i) % stride === 0; });
      }
      if (!path.length) {
        const want = tilePos(target, tk._lat, tk._inw, new THREE.Vector3());
        // opts.hop: already there but asked to acknowledge the turn, so it
        // takes one hop on the spot instead of just settling
        if (!opts.hop && want.distanceToSquared(tk._base) < 0.0006) {
          // already there: just settle to face the centre
          tk._mv = settleState(tk, target);
          return tk;
        }
        path.push(target);
      }

      // walking pace wins over the caller's duration: 0.62-0.70 s per tile,
      // so a long route simply takes longer (never outruns the camera)
      const n = path.length;
      let hop = (dur === undefined || dur === null) ? 0.66 : dur / n;
      hop = Math.max(HOP_MIN, Math.min(HOP_MAX, hop));

      tk._mv = {
        phase: 'hop', path: path, step: 0, t: 0, hop: hop,
        from: tk._base.clone(), to: new THREE.Vector3(),
        fromYaw: tk._yaw, toYaw: tk._yaw, arc: 0.2,
        carryY: carryY, carryS: carryS
      };
      beginHop(tk);
      return tk;
    }

    function settleState(tk, idx) {
      return {
        phase: 'settle', t: 0, idx: idx,
        fromYaw: tk._yaw, toYaw: tk._yaw + shortAngle(tk._yaw, restYaw(tk, idx)),
        carryY: tk._hopY, carryS: tk._sq, carryLean: tk._lean
      };
    }

    function beginHop(tk) {
      const mv = tk._mv;
      const idx = mv.path[mv.step];
      const last = mv.step === mv.path.length - 1;
      mv.from.copy(tk._base);
      tilePos(idx, last ? tk._lat : tk._lat * 0.4, last ? tk._inw : 0.22, mv.to);
      const dx = mv.to.x - mv.from.x, dz = mv.to.z - mv.from.z;
      const dist = Math.hypot(dx, dz);
      mv.fromYaw = tk._yaw;
      mv.toYaw = dist > 0.05 ? mv.fromYaw + shortAngle(mv.fromYaw, Math.atan2(dx, dz)) : mv.fromYaw;
      mv.arc = 0.16 + Math.min(0.12, dist * 0.05);
      mv.t = 0;
    }

    function softBack(s) {
      const c = 0.9, x = s - 1;
      return 1 + (c + 1) * x * x * x + c * x * x;
    }

    // advances the walk; returns nothing, writes tk._hopY / _sq / _lean / _yaw / _base
    function stepMove(tk, dt) {
      const mv = tk._mv;
      mv.t += dt;

      if (mv.phase === 'settle') {
        const s = clamp01(mv.t / SETTLE);
        tk._yaw = mv.fromYaw + (mv.toYaw - mv.fromYaw) * softBack(s);
        tk._hopY = (mv.carryY || 0) * (1 - smooth(s * 3));
        const spring = Math.exp(-6 * s) * Math.cos(s * 13);
        tk._sq = 1 + ((mv.carryS || 1) - 1) * spring;
        tk._lean = (mv.carryLean || 0) * (1 - smooth(s * 3));
        if (s >= 1) {
          tk._mv = null;
          tk._yaw = mv.toYaw;
          tk._sq = 1;
          tk._hopY = 0;
        }
        return 0;
      }

      const k = Math.min(1, mv.t / mv.hop);
      const a = clamp01((k - 0.10) / 0.80);
      const p = 0.5 * a + 0.5 * a * a * (3 - 2 * a);
      const px = tk._base.x, pz = tk._base.z;
      tk._base.x = mv.from.x + (mv.to.x - mv.from.x) * p;
      tk._base.z = mv.from.z + (mv.to.z - mv.from.z) * p;
      const fade = 1 - smooth(k / 0.3);
      tk._hopY = Math.sin(Math.PI * a) * mv.arc + (mv.carryY || 0) * fade;
      // Finish turning during the crouch, before translation starts at k=0.10.
      // Otherwise a reversal (or a corner) can move the +Z-facing model
      // backwards while it is still rotating toward the next hop.
      tk._yaw = mv.fromYaw + (mv.toYaw - mv.fromYaw) * smooth(k / 0.10);
      // Hold the impact compression into the settle (or the next takeoff)
      // rather than snapping from a fully upright pose at the hop boundary.
      let sq = 1 - 0.07 * bump(k, 0, 0.12) + 0.045 * bump(k, 0.10, 0.38) - 0.10 * smooth((k - 0.86) / 0.14);
      sq += ((mv.carryS || 1) - 1) * (1 - smooth(k / 0.25));
      tk._sq = sq;
      tk._lean = 0.15 * Math.sin(Math.PI * a) - 0.05 * bump(k, 0, 0.14) + 0.04 * bump(k, 0.86, 1.0);
      const moved = Math.hypot(tk._base.x - px, tk._base.z - pz);

      if (k >= 1) {
        tk.tileIndex = mv.path[mv.step];
        mv.carryY = 0;
        mv.carryS = tk._sq;
        mv.step++;
        if (mv.step >= mv.path.length) {
          tk._hopY = 0;
          tk._mv = settleState(tk, tk.tileIndex);
        } else {
          beginHop(tk);
        }
      }
      return moved;
    }

    function placeTk(tk, tileIndex) {
      tk._mv = null;
      tk.tileIndex = ((Math.round(tileIndex) % 40) + 40) % 40;
      tilePos(tk.tileIndex, tk._lat, tk._inw, tk._base);
      tk._yaw = restYaw(tk, tk.tileIndex);
      tk._hopY = 0;
      tk._sq = 1;
      tk._lean = 0;
      tk.group.position.copy(tk._base);
      tk.group.rotation.y = tk._yaw;
      tk.body.position.y = 0;
      tk.body.rotation.x = 0;
      tk.body.scale.set(1, 1, 1);
      return tk;
    }

    /* ---- active piece ---- */

    let activeIndex = -1;
    function setActive(i) {
      activeIndex = (i === null || i === undefined || i < 0) ? -1 : i;
      tokens.forEach(function (tk, n) { tk._active = n === activeIndex; });
    }

    /* ---- gather for the recap shots ----
       Long pieces (car, ship, boot) take the outer row, compact ones (thimble,
       hat, dog) stand in front, all slightly shrunk to share one tile. */
    const GATHER_SLOTS = {
      car: [-0.82, -0.50, -0.22], boot: [0.00, -0.46, -0.45], ship: [0.82, -0.50, 0.22],
      thimble: [-0.82, 0.70, 0], hat: [0.00, 0.72, 0.3], dog: [0.82, 0.68, -0.35]
    };

    function gather(tileIndex, dur, opts) {
      opts = opts || {};
      const t = ((Math.round(tileIndex === undefined ? 0 : tileIndex) % 40) + 40) % 40;
      const lay = W.tileAt(t);
      const squeeze = lay.w > 2.5 ? 1 : 0.84;
      const scale = opts.scale === undefined ? 0.68 : opts.scale;
      tokens.forEach(function (tk, i) {
        const slot = GATHER_SLOTS[tk.id] || [((i % 3) - 1) * 0.82, -0.5 + Math.floor(i / 3) * 1.2, 0];
        tk._wantScale = scale;
        tk.moveTo(t, dur, { force: true, lat: slot[0] * squeeze, inw: slot[1], bias: slot[2] });
      });
      return tokens;
    }

    /* ---- per-frame ---- */

    function update(dt, t) {
      const reduce = ENGINE.reduce;
      for (let i = 0; i < tokens.length; i++) {
        const tk = tokens[i];
        const moved = tk._mv ? stepMove(tk, dt) : 0;
        const g = tk.group, body = tk.body;

        // gather / disperse scaling, eased
        const ws = tk._wantScale === undefined ? 1 : tk._wantScale;
        if (Math.abs(g.scale.x - ws) > 0.002) {
          const n = reduce ? ws : g.scale.x + (ws - g.scale.x) * Math.min(1, dt * 3.0);
          g.scale.set(n, n, n);
        } else if (g.scale.x !== ws) {
          g.scale.set(ws, ws, ws);
        }

        // active glow level, eased in and out
        tk._emis += ((tk._active ? 1 : 0) - tk._emis) * Math.min(1, dt * 3.2);
        const lvl = tk._emis;

        // active piece breathes and turns a touch; the others stand still
        const bobAmp = reduce ? 0 : 0.024 * lvl;
        const bob = (0.5 + 0.5 * Math.sin(t * 1.9 + tk._phase)) * bobAmp;
        const sway = reduce || tk._mv ? 0 : Math.sin(t * 0.7 + tk._phase) * 0.045 * lvl;

        g.position.set(tk._base.x, tk._base.y, tk._base.z);
        g.rotation.y = tk._yaw + sway;

        const h = tk._hopY + bob;
        body.position.y = h;
        if (!reduce) {
          body.rotation.x = tk._lean;
          const sy = tk._sq, sxz = 1 / Math.sqrt(Math.max(0.5, sy));
          body.scale.set(sxz, sy, sxz);
        } else {
          body.rotation.x = 0;
          body.scale.set(1, 1, 1);
        }

        // contact shadow spreads and fades as the piece leaves the board
        const air = Math.min(1, h / 0.32);
        tk._shadow.scale.set(tk._shBase[0] * (1 + air * 0.35), 1, tk._shBase[1] * (1 + air * 0.35));
        tk._shMat.opacity = 0.62 * (1 - air * 0.6);

        // warm pool + fresnel rim on the active piece
        const pulse = reduce ? 1 : 0.86 + 0.14 * Math.sin(t * 2.1 + tk._phase);
        tk._poolMat.opacity = 0.30 * lvl * pulse;
        tk._pool.visible = tk._poolMat.opacity > 0.004;
        if (lvl > 0.001 || tk._wasLit) {
          for (let m = 0; m < tk._rims.length; m++) {
            const r = tk._rims[m], a = lvl * pulse * r.gain;
            r.u.copy(r.base);
            r.u.r += 0.29 * a;
            r.u.g += 0.21 * a;
            r.u.b += 0.10 * a;
          }
          tk._wasLit = lvl > 0.001;
        }

        // character touches
        if (tk._wheels && moved > 0) {
          const spin = moved / (tk._wheelR * g.scale.x);
          for (let w = 0; w < tk._wheels.length; w++) {
            const wheel = tk._wheels[w];
            wheel.rotation.x += spin;
            wheel.updateMatrix();
            for (let m = 0; m < tk._wheelMeshes.length; m++) tk._wheelMeshes[m].setMatrixAt(w, wheel.matrix);
          }
          tk._wheelMeshes.forEach(function (mesh) { mesh.instanceMatrix.needsUpdate = true; });
        }
        if (tk._tail) {
          tk._tail.rotation.z = reduce ? 0 : Math.sin(t * 9 + tk._phase) * 0.32 * lvl;
        }
        if (tk._pennant && !reduce) {
          tk._pennant.rotation.y = Math.sin(t * 2.6 + tk._phase) * 0.22;
          tk._pennant.rotation.x = Math.sin(t * 1.7 + tk._phase) * 0.06;
        }

        // fade (instead of popping) when the lens comes close
        const fw = tk._fadeWant;
        if (reduce) tk._fade = fw;
        else if (tk._fade !== fw) {
          const step = dt / 0.32;
          tk._fade = fw > tk._fade ? Math.min(fw, tk._fade + step) : Math.max(fw, tk._fade - step);
        }
        applyFade(tk);
      }
    }

    /* ---- fading ----
       Per-token materials take their opacity straight from the fade; the two
       materials that were shared across tokens get a private copy first (the
       custom rim shader hook and its uniforms come along). Contact shadow and
       the active pool multiply in; real shadows drop out when faint. */
    let sharedMats = null;
    function findShared() {
      const seen = new Map();
      sharedMats = new Set();
      tokens.forEach(function (t, i) {
        t.group.traverse(function (o) {
          if (!o.material) return;
          (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) {
            const w = seen.get(m);
            if (w !== undefined && w !== i) sharedMats.add(m);
            seen.set(m, i);
          });
        });
      });
    }
    function privateCopy(m) {
      const c = m.clone();
      c.onBeforeCompile = m.onBeforeCompile;
      if (m.customProgramCacheKey) c.customProgramCacheKey = m.customProgramCacheKey;
      c.userData = m.userData;
      return c;
    }
    function prepFade(tk) {
      if (!sharedMats) findShared();
      const list = [], meshes = [];
      tk.group.traverse(function (o) {
        if (!o.material) return;
        const one = !Array.isArray(o.material);
        const mats = one ? [o.material] : o.material.slice();
        for (let k = 0; k < mats.length; k++) {
          let m = mats[k];
          if (m === tk._shMat || m === tk._poolMat) continue;
          if (sharedMats.has(m)) { m = privateCopy(m); mats[k] = m; }
          list.push({ m: m, op: m.opacity, tr: m.transparent });
        }
        o.material = one ? mats[0] : mats;
        if (o.isMesh) meshes.push({ o: o, cast: o.castShadow });
      });
      tk._fmats = list;
      tk._fmeshes = meshes;
      tk._fapplied = 1;
    }
    function applyFade(tk) {
      const f = tk._fade;
      tk._shMat.opacity *= f;
      tk._poolMat.opacity *= f;
      if (f >= 0.999 && (tk._fapplied === undefined || tk._fapplied >= 0.999)) {
        tk.group.visible = true;
        return;
      }
      if (!tk._fmats) prepFade(tk);
      const full = f >= 0.999;
      for (let k = 0; k < tk._fmats.length; k++) {
        const r = tk._fmats[k];
        r.m.transparent = full ? r.tr : true;
        r.m.opacity = r.op * f;
      }
      const cast = f > 0.55;
      for (let k = 0; k < tk._fmeshes.length; k++) {
        const r = tk._fmeshes[k];
        r.o.castShadow = r.cast && cast;
      }
      tk.group.visible = f > 0.02;
      tk._fapplied = f;
    }

    /* ---- extras the deck may want ---- */

    function placeAt(tokenIndex, tileIndex) {
      const tk = tokens[tokenIndex];
      return tk ? placeTk(tk, tileIndex) : null;
    }

    function spread() {
      tokens.forEach(function (tk, i) {
        tk._wantScale = 1;
        tk.moveTo(START_TILES[i % START_TILES.length], undefined, { force: true, lat: tk._lat0, inw: tk._inw0, bias: tk._bias0 });
      });
    }

    function setVisible(on) { group.visible = !!on; }

    function byId(id) {
      for (let i = 0; i < tokens.length; i++) if (tokens[i].id === id) return tokens[i];
      return null;
    }

    function triangles() {
      let n = 0;
      group.traverse(function (o) {
        if (!o.isMesh || !o.geometry) return;
        const instances = o.isInstancedMesh ? o.count : 1;
        if (o.geometry.index) n += o.geometry.index.count / 3 * instances;
        else n += o.geometry.attributes.position.count / 3 * instances;
      });
      return Math.round(n);
    }

    setActive(0);

    api = {
      group: group,
      tokens: tokens,
      setActive: setActive,
      update: update,
      gather: gather,
      moveTo: function (tokenIndex, tileIndex, dur, opts) {
        const tk = tokens[tokenIndex];
        return tk ? tk.moveTo(tileIndex, dur, opts) : null;
      },
      placeAt: placeAt,
      spread: spread,
      setVisible: setVisible,
      byId: byId,
      tilePos: tilePos,
      activeIndex: function () { return activeIndex; },
      triangles: triangles
    };

    PIECES.api = api;
    return api;
  };

  /* Namespace-level forwarders, so callers can use either the object returned
     by build() or the global (PIECES.gather(0), PIECES.setActive(2), ...). */
  ['setActive', 'update', 'gather', 'moveTo', 'placeAt', 'spread',
    'setVisible', 'byId', 'tilePos', 'activeIndex', 'triangles'
  ].forEach(function (name) {
    PIECES[name] = function () {
      if (!api) return null;
      return api[name].apply(api, arguments);
    };
  });

  Object.defineProperty(PIECES, 'tokens', {
    get: function () { return api ? api.tokens : null; }
  });
  Object.defineProperty(PIECES, 'group', {
    get: function () { return api ? api.group : null; }
  });
})();
