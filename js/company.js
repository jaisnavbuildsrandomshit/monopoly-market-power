/* company.js — a printed case-file plaque on the centre field.

   COMPANY.build(scene, world) -> { show(beat), update(dt, t) }

   Every plaque is drawn in the board's own print style: cream card stock, a
   gold keyline, a coloured header band with the category, a round emblem and
   the company name set large. Cases with a local mark (assets/companies)
   show it in the emblem; the others get a generic category pictogram (signal
   bars, a TV, a music note, a gavel, a magnifier) — never a recreated logo.

   Placement: per beat, in the half of the frame the dealt card leaves free,
   set back from and beside the beat's game.js set-piece (GAME.stage), clear
   of the active piece, the board furniture and the centre plate. app.js calls
   game.show() before company.show() so the stage is known. */
(function () {
  'use strict';

  const COMPANY = (window.COMPANY = {});
  const CASES = {
    // Lines carry no numbers: examples are described in words only.
    google: { name: 'GOOGLE', line: 'Search · far ahead of Bing', logo: 'google', kind: 'search' },
    googleorder: { name: 'GOOGLE', line: 'Search · court-ordered remedies', kind: 'court' },
    apple: { name: 'APPLE', line: 'EU fines · Digital Markets Act', logo: 'apple', kind: 'court' },
    meta: { name: 'META', line: 'EU fines · Digital Markets Act', kind: 'court' },
    bing: { name: 'MICROSOFT BING', line: 'Search · the smaller rival', kind: 'search' },
    eand: { name: 'E& AND DU', line: 'UAE mobile · a duopoly', kind: 'telecom' },
    spotify: { name: 'SPOTIFY', line: 'Student price · same service', kind: 'music' },
    netflix: { name: 'NETFLIX', line: 'Price rises · subscribers still grow', kind: 'streaming' }
  };
  // header band colour and label per category: board palette, not brand colours
  const KIND = {
    search: { band: '#c9972e', label: 'SEARCH' },
    court: { band: '#1f6e48', label: 'COURT ORDER' },
    telecom: { band: '#2f72bb', label: 'MOBILE NETWORK' },
    music: { band: '#7a3f8f', label: 'MUSIC STREAMING' },
    streaming: { band: '#d0662a', label: 'VIDEO STREAMING' }
  };

  const SCALE = 0.62;                 // the stand reads beside a set-piece, not over it
  const FIELD = 10.0;               // the field's last margin, short of the tiles (10.3)                  // stay on the field, off the tile ring
  const AVOID = [                     // board furniture (branding.js LAY) as discs
    { x: -8.25, z: -3.15, r: 1.9 }, { x: 8.25, z: 3.15, r: 1.9 },
    { x: -6.55, z: -6.35, r: 2.2 }, { x: 6.55, z: 6.35, r: 2.2 },
    { x: -8.35, z: 7.45, r: 1.8 }, { x: 8.35, z: 8.7, r: 1.7 },
    { x: -1.42, z: -2.98, r: 1.4 }
  ];
  const CW = 1024, CH = 448;

  COMPANY.build = function (scene, world) {
    const root = new THREE.Group();
    root.name = 'companyEvidence';
    root.position.set(0, 0.06, 5.8);
    root.scale.setScalar(SCALE);
    root.visible = false;
    scene.add(root);

    const timber = new THREE.MeshPhongMaterial({ color: 0x5a3824, shininess: 42 });
    const brass = new THREE.MeshPhongMaterial({ color: 0xc6983c, shininess: 75, specular: 0x76592a });
    function block(w, h, d, x, y, z, material, cast) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z);
      mesh.castShadow = cast !== false;
      mesh.receiveShadow = true;
      root.add(mesh);
      return mesh;
    }
    block(3.35, 0.12, 0.77, 0, 0.06, 0, timber);
    block(3.18, 0.035, 0.60, 0, 0.135, 0, brass);
    block(0.12, 0.86, 0.12, -1.42, 0.54, 0, brass, false);
    block(0.12, 0.86, 0.12, 1.42, 0.54, 0, brass, false);
    block(3.15, 1.40, 0.10, 0, 1.22, 0, timber);

    const canvas = document.createElement('canvas');
    canvas.width = CW;
    canvas.height = CH;
    const ctx = canvas.getContext('2d');
    // the probe reads pixels back once per logo (taint check for file://)
    const probe = document.createElement('canvas');
    probe.width = probe.height = 160;
    const probeCtx = probe.getContext('2d', { willReadFrequently: true });
    const texture = new THREE.CanvasTexture(canvas);
    if ('colorSpace' in texture) texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(3.03, 1.325),
      new THREE.MeshBasicMaterial({ map: texture, toneMapped: false })
    );
    face.position.set(0, 1.22, 0.057);
    root.add(face);

    const cache = Object.create(null);   // logo -> { pixels: ImageData|null, done }
    let active = null;

    /* ---- pictograms: generic, drawn in ink on the emblem ---- */
    function pictogram(kind, cx, cy, s) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = '#2b241c';
      ctx.strokeStyle = '#2b241c';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (kind === 'telecom') {
        for (let i = 0; i < 4; i++) {
          const h = s * (0.25 + i * 0.22);
          ctx.fillRect(-s * 0.55 + i * s * 0.3, s * 0.45 - h, s * 0.2, h);
        }
      } else if (kind === 'streaming') {
        ctx.lineWidth = s * 0.1;
        roundRect(-s * 0.6, -s * 0.45, s * 1.2, s * 0.78, s * 0.1); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-s * 0.15, -s * 0.24); ctx.lineTo(s * 0.22, -s * 0.06); ctx.lineTo(-s * 0.15, s * 0.12); ctx.closePath(); ctx.fill();
        ctx.fillRect(-s * 0.3, s * 0.42, s * 0.6, s * 0.08);
      } else if (kind === 'music') {
        ctx.lineWidth = s * 0.09;
        ctx.beginPath(); ctx.moveTo(-s * 0.2, s * 0.3); ctx.lineTo(-s * 0.2, -s * 0.45); ctx.lineTo(s * 0.4, -s * 0.58); ctx.lineTo(s * 0.4, s * 0.18); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(-s * 0.34, s * 0.32, s * 0.17, s * 0.13, -0.4, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(s * 0.26, s * 0.2, s * 0.17, s * 0.13, -0.4, 0, Math.PI * 2); ctx.fill();
        ctx.fillRect(-s * 0.2, -s * 0.5, s * 0.6, s * 0.12);
      } else if (kind === 'court') {
        ctx.save(); ctx.rotate(-0.6);
        roundRect(-s * 0.42, -s * 0.55, s * 0.84, s * 0.32, s * 0.06); ctx.fill();
        ctx.fillRect(-s * 0.06, -s * 0.25, s * 0.12, s * 0.75);
        ctx.restore();
        ctx.fillRect(-s * 0.55, s * 0.42, s * 1.1, s * 0.13);
      } else {                                            // search: magnifier
        ctx.lineWidth = s * 0.13;
        ctx.beginPath(); ctx.arc(-s * 0.1, -s * 0.1, s * 0.34, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(s * 0.15, s * 0.15); ctx.lineTo(s * 0.5, s * 0.5); ctx.stroke();
      }
      ctx.restore();
    }
    function roundRect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    }

    function draw(entry) {
      const kind = KIND[entry.kind] || KIND.search;
      // card stock + fine deterministic flecks
      ctx.fillStyle = '#f6ecd4';
      ctx.fillRect(0, 0, CW, CH);
      let seed = 41;
      for (let i = 0; i < 1600; i++) {
        seed = (seed * 16807) % 2147483647; const x = seed % CW;
        seed = (seed * 16807) % 2147483647; const y = seed % CH;
        ctx.fillStyle = i % 3 ? 'rgba(110,84,48,.05)' : 'rgba(255,255,255,.2)';
        ctx.fillRect(x, y, 2, 2);
      }
      ctx.strokeStyle = '#b68737'; ctx.lineWidth = 14; ctx.strokeRect(7, 7, CW - 14, CH - 14);
      ctx.strokeStyle = '#2b241c'; ctx.lineWidth = 3; ctx.strokeRect(26, 26, CW - 52, CH - 52);
      // header band
      ctx.fillStyle = kind.band; ctx.fillRect(29, 29, CW - 58, 66);
      ctx.fillStyle = '#fff6e3';
      ctx.font = '800 30px "Franklin Gothic Medium", "Arial Narrow", Arial, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left'; tracked('CASE FILE', 58, 63, 5);
      ctx.textAlign = 'right'; ctx.fillText(kind.label, CW - 58, 63);
      // emblem
      const ex = 170, ey = 250, er = 104;
      ctx.fillStyle = '#fffaf0';
      ctx.beginPath(); ctx.arc(ex, ey, er, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 10; ctx.strokeStyle = kind.band; ctx.stroke();
      ctx.lineWidth = 2; ctx.strokeStyle = '#2b241c';
      ctx.beginPath(); ctx.arc(ex, ey, er - 12, 0, Math.PI * 2); ctx.stroke();
      const logo = entry.logo && cache[entry.logo];
      if (logo && logo.pixels) ctx.putImageData(logo.pixels, ex - 80, ey - 80);
      else pictogram(entry.kind, ex, ey, 92);
      // name, set large, fitted
      const left = 310, room = CW - left - 60;
      ctx.fillStyle = '#211b15'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      let size = 104;
      do {
        ctx.font = '900 ' + size + 'px "Rockwell", "Arial Black", Georgia, serif';
        if (ctx.measureText(entry.name).width <= room || size <= 44) break;
        size -= 2;
      } while (true);
      ctx.fillText(entry.name, left, 250);
      ctx.fillStyle = '#c9972e'; ctx.fillRect(left, 278, 120, 6);
      ctx.fillStyle = '#4a3c2c';
      let ls = 36;
      do {
        ctx.font = '600 ' + ls + 'px "Segoe UI", "Trebuchet MS", Arial, sans-serif';
        if (ctx.measureText(entry.line).width <= room || ls <= 22) break;
        ls -= 1;
      } while (true);
      ctx.fillText(entry.line, left, 340);
      texture.needsUpdate = true;
    }
    function tracked(text, x, y, sp) {
      Array.from(text).forEach(function (ch) { ctx.fillText(ch, x, y); x += ctx.measureText(ch).width + sp; });
    }

    function loadLogo(name) {
      const state = cache[name] = { pixels: null, done: false };
      const image = new Image();
      image.onload = function () {
        try {
          probe.width = 160;                       // resetting clears any prior taint
          probeCtx.clearRect(0, 0, 160, 160);
          probeCtx.drawImage(image, 0, 0, 160, 160);
          // file:// may taint SVG pixels: reading them back proves they are clean
          state.pixels = probeCtx.getImageData(0, 0, 160, 160);
        } catch (e) {
          state.pixels = null;                     // the pictogram stands in
        }
        state.done = true;
        if (active && active.logo === name) draw(active);
      };
      image.onerror = function () { state.done = true; };
      image.src = 'assets/companies/' + name + '.svg';
    }

    /* ---- placement ---- */
    // keep off every piece (they stand on the ring) and the jail cell
    function clearOfPieces(x, z) {
      const P = window.PIECES && PIECES.tokens;
      if (P) {
        for (let i = 0; i < P.length; i++) {
          const g = P[i] && P[i].group;
          if (g && Math.hypot(x - g.position.x, z - g.position.z) < 2.3) return false;
        }
      }
      return Math.hypot(x + 12, z - 12) > 2.4;
    }

    function clearOf(x, z, stage, tok, ring) {
      const lim = ring ? 12.2 : FIELD;
      if (Math.abs(x) > lim || Math.abs(z) > lim) return false;
      if (!clearOfPieces(x, z)) return false;
      for (let i = 0; i < AVOID.length; i++) {
        if (Math.hypot(x - AVOID[i].x, z - AVOID[i].z) < AVOID[i].r + 0.8) return false;
      }
      // centre plate (0,-0.8), long axis rot 0.575, 12.9 x 3.0
      const dx = x, dz = z + 0.8, c = Math.cos(0.575), s = Math.sin(0.575);
      if (Math.abs(dx * c - dz * s) < 6.45 + 0.7 && Math.abs(dx * s + dz * c) < 1.5 + 0.6) return false;
      if (stage && Math.hypot(x - stage.x, z - stage.z) < 2.0) return false;
      if (tok && Math.hypot(x - tok[0], z - tok[1]) < (ring ? 4.0 : 3.2)) return false;
      return true;
    }
    /* Rebuild the beat's settled first-person shot (pov.js: eye ~1.5 above
       the tile, gaze on the set-piece, yawed 15 deg so it sits in the
       card-free half), then try plaque spots and keep the nearest whose
       screen box lies in the free half and clear of the set-piece's box. */
    const _cam = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 200);
    const _v = new THREE.Vector3();
    function screenBox(cx, cz, halfW, h, out) {
      let x0 = 1, y0 = 1, x1 = 0, y1 = 0, behind = false;
      const yaw = Math.atan2(_cam.position.x - cx, _cam.position.z - cz);
      const rx = Math.cos(yaw), rz = -Math.sin(yaw);
      [[-1, 0], [1, 0], [-1, 1], [1, 1]].forEach(function (c) {
        _v.set(cx + rx * halfW * c[0], 0.55 + h * c[1], cz + rz * halfW * c[0]).project(_cam);
        if (_v.z > 1) behind = true;
        const sx = (_v.x + 1) / 2, sy = (1 - _v.y) / 2;
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      });
      out.x0 = x0; out.x1 = x1; out.y0 = y0; out.y1 = y1; out.behind = behind;
      return out;
    }
    /* the set-piece's real screen box: every opaque mesh's world bounds,
       projected (glow rings and flat translucent decals are ignored) */
    const _box = new THREE.Box3(), _all = new THREE.Box3();
    function stageBox(stage) {
      if (!stage.group) return null;
      _all.makeEmpty();
      stage.group.updateMatrixWorld(true);
      stage.group.traverse(function (o) {
        if (!o.isMesh || !o.visible) return;
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        if (m && m.transparent) return;
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        _box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
        _all.union(_box);
      });
      if (_all.isEmpty()) return null;
      let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
      for (let i = 0; i < 8; i++) {
        _v.set(i & 1 ? _all.max.x : _all.min.x, i & 2 ? _all.max.y : _all.min.y, i & 4 ? _all.max.z : _all.min.z).project(_cam);
        const sx = (_v.x + 1) / 2, sy = (1 - _v.y) / 2;
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      }
      return { x0: x0, x1: x1, y0: y0, y1: y1 };
    }

    function solve(beat, tok, stage) {
      const n = Number((String(beat.id || '').match(/(\d+)$/) || [0, 1])[1]);
      const cardLeft = (n - 1) % 2 === 0;
      // the live, settled lens (placement waits for pov.js to settle)
      const cam = window.ENGINE && ENGINE.camera;
      if (!cam) return null;
      _cam.fov = cam.fov; _cam.aspect = cam.aspect; _cam.near = cam.near; _cam.far = cam.far;
      _cam.updateProjectionMatrix();
      _cam.position.copy(cam.position);
      _cam.quaternion.copy(cam.quaternion);
      _cam.updateMatrixWorld(true);
      tok = [cam.position.x, cam.position.z];
      const ds = Math.hypot(stage.x - tok[0], stage.z - tok[1]);
      const sp = stageBox(stage) || screenBox(stage.x, stage.z, 1.45, 1.8, {});
      const fx0 = cardLeft ? 0.52 : 0.04, fx1 = cardLeft ? 0.96 : 0.48;
      const ts = Math.atan2(stage.x - tok[0], stage.z - tok[1]);
      let best = null, bestScore = Infinity;
      const box = {};
      const why = { world: 0, frame: 0, overlap: 0, ok: 0 };
      // full size first; a smaller stand only if the frame is crowded
      const scales = [SCALE, SCALE * 0.82, SCALE * 0.7, SCALE * 0.6];
      // pass 1: on the field; pass 2 (crowded frame): a lot sign on the tile ring
      for (let pass = 0; pass < 2 && !best; pass++)
      for (let si = 0; si < scales.length && !best; si++) {
        const sc = scales[si], halfW = 1.7 * sc, h = 2.0 * sc;
        for (let a = -36; a <= 36; a += 2) {
          for (let dd = -4; dd <= 7; dd += 0.5) {
            const th = ts + a * Math.PI / 180, d = ds + dd;
            if (d < 3.4) continue;
            const x = tok[0] + Math.sin(th) * d, z = tok[1] + Math.cos(th) * d;
            if (!clearOf(x, z, stage, tok, pass === 1)) { why.world++; continue; }
            screenBox(x, z, halfW, h, box);
            if (box.behind || box.x0 < fx0 || box.x1 > fx1 || box.y0 < 0.1 || box.y1 > 0.9) { why.frame++; continue; }
            const gap = 0.015;
            const overlap = box.x0 < sp.x1 + gap && box.x1 > sp.x0 - gap && box.y0 < sp.y1 + gap && box.y1 > sp.y0 - gap;
            if (overlap) { why.overlap++; continue; }
            why.ok++;
            // nearest to the set-piece on screen
            const cx = (box.x0 + box.x1) / 2 - (sp.x0 + sp.x1) / 2, cy = (box.y0 + box.y1) / 2 - (sp.y0 + sp.y1) / 2;
            const score = Math.hypot(cx, cy * 1.4);
            if (score < bestScore) { bestScore = score; best = { x: x, z: z, scale: sc }; }
          }
        }
      }
      COMPANY.lastSolve = { id: beat.id, why: why, stageBox: sp, cardLeft: cardLeft, best: best };
      return best;
    }

    function place(beat) {
      const lay = world && world.tileAt && typeof beat.highlight === 'number' ? world.tileAt(beat.highlight) : null;
      const tok = lay ? lay.pos : null;
      const G = window.GAME;
      const stage = G && G.stage && G.stage.id === beat.id ? G.stage : null;
      if (stage && tok) {
        const best = solve(beat, tok, stage);
        if (best) { root.position.set(best.x, 0.06, best.z); scaleNow = best.scale; return; }
      }
      root.position.set(0, 0.06, 5.8);                 // centre field fallback
      scaleNow = SCALE;
    }

    // placement waits for the lens to settle, then the plaque pops up
    let waiting = null, settle = 0, waited = 0, pop = 1, scaleNow = SCALE;

    function lensSettled() {
      const P = window.POV;
      if (!P || !P.debug) return true;
      const d = P.debug();
      if (typeof d.settled === 'boolean') return d.settled;
      return !d.moving && (!d.follow || d.follow.mix < 0.02) && !(d.diceMix > 0.02);
    }

    function show(beat) {
      const entry = beat && CASES[beat.company];
      active = entry || null;
      root.visible = false;
      waiting = entry ? beat : null;
      settle = 0; waited = 0;
      if (!entry) return;
      draw(entry);
      if (entry.logo && !cache[entry.logo]) loadLogo(entry.logo);
    }

    return {
      show: show,
      update: function (dt, t) {
        if (waiting) {
          const reduce = window.ENGINE && ENGINE.reduce;
          settle = lensSettled() ? settle + (dt || 0) : 0;
          waited += dt || 0;
          if (reduce || settle > 0.3 || waited > 7) {
            place(waiting);
            waiting = null;
            root.visible = true;
            pop = reduce ? 1 : 0;
          }
        }
        if (!root.visible) return;
        if (pop < 1) {
          pop = Math.min(1, pop + (dt || 0) / 0.8);
          const c = 1.3, x = pop - 1;
          root.scale.setScalar(scaleNow * Math.max(0.001, 1 + (c + 1) * x * x * x + c * x * x));
        } else {
          root.scale.setScalar(scaleNow);
        }
        // The stand turns in place toward the viewer; its feet remain on the board.
        if (window.ENGINE && ENGINE.camera) {
          const camera = ENGINE.camera.position;
          root.rotation.y = Math.atan2(camera.x - root.position.x, camera.z - root.position.z);
        }
      }
    };
  };
})();
