/* game.js — on-board economics set-pieces for the Monopoly market-power story.
   Chunky toy props (signs, bars, fences, blocks) built from shared geometry,
   one small set-piece per beat. Classic <script>, global THREE / ENGINE,
   no build, file:// safe.

   window.GAME.build(scene, world) -> GAME
     .show(beat, {instant})   stage this beat's set-piece
     .update(dt, t)           entrance + idle animation (call every frame)
     .clear() / .dispose()

   Where: the lens is the speaker's token standing on beat.highlight, looking
   two to three tiles ahead down the street and into the board (pov.js). So a
   set-piece is staged THERE, on the inner field just inside the tile ring,
   ahead of the token — never under the lens, never on the centre plate or
   the dice. The stage dodges the decks, cards, deeds, GO arrow and Mr
   Monopoly. Signs turn to face the token's tile.

   What: chosen per beat id (so repeated acts read differently), falling back
   to the act. Every label is short and printed, like a board-game prop. */

(function () {
  'use strict';

  const GAME = (window.GAME = {});

  const TOP_Y = 0.55;
  const STAGE_IN = 8.55;          // stage sits this far from the centre, along the edge normal

  let sceneRef = null;
  let worldRef = null;
  let G = null;                   // shared geometry
  let M = null;                   // shared materials
  let active = null;              // { group, items: [{obj, delay, base, kind}], t, idle }

  /* furniture on the field (branding.js LAY + Mr Monopoly), as discs */
  const AVOID = [
    { x: -8.25, z: -3.15, r: 1.9 },  // chance deck
    { x: 8.25, z: 3.15, r: 1.9 },    // chest deck
    { x: -6.55, z: -6.35, r: 2.2 },  // chance card
    { x: 6.55, z: 6.35, r: 2.2 },    // chest card
    { x: -8.35, z: 7.45, r: 1.8 },   // deeds
    { x: 8.35, z: 8.7, r: 1.7 },     // GO arrow
    { x: -1.42, z: -2.98, r: 1.3 }   // Mr Monopoly (company.js places its plaque beside us)
  ];

  /* ------------------------------------------------------------ lifecycle */
  GAME.build = function (scene, world) {
    sceneRef = scene;
    worldRef = world;
    buildShared();
    return GAME;
  };

  GAME.show = function (beat, opts) {
    GAME.clear();
    if (!beat || !worldRef || !worldRef.tileAt) return;
    const instant = !!(opts && opts.instant) || !!ENGINE.reduce;
    const idx = typeof beat.highlight === 'number' ? ((Math.round(beat.highlight) % 40) + 40) % 40 : 0;
    const make = PIECES_BY_ID[beat.id] || PIECES_BY_ACT[beat.act];
    if (!make) return;

    const group = new THREE.Group();
    group.name = 'game.' + (beat.id || beat.act);
    active = { group: group, items: [], t: instant ? 99 : 0, instant: instant, idle: [] };

    make(group, { idx: idx, beat: beat, tile: worldRef.tileAt(idx) });
    const st = stageFor(idx, group);
    group.position.set(st.x, TOP_Y, st.z);
    group.rotation.y = st.yaw;
    group.scale.setScalar(st.scale);
    GAME.stage = { id: beat.id, x: group.position.x, z: group.position.z, group: group };
    sceneRef.add(group);
    GAME.update(0, 0);
  };

  GAME.update = function (dt, t) {
    if (!active) return;
    active.t += dt || 0;
    const reduce = !!ENGINE.reduce;
    for (let i = 0; i < active.items.length; i++) {
      const it = active.items[i];
      const k = (active.instant || reduce) ? 1 : outBack(clamp01((active.t - it.delay) / 0.95));
      const s = Math.max(0.001, k);
      if (it.grow === 'y') it.obj.scale.set(it.base.x, it.base.y * s, it.base.z);
      else it.obj.scale.set(it.base.x * s, it.base.y * s, it.base.z * s);
      it.obj.visible = k > 0.002;
    }
    if (!reduce) {
      for (let i = 0; i < active.idle.length; i++) active.idle[i](t || 0, active.t);
    }
  };

  GAME.clear = function () {
    GAME.stage = null;
    if (!active) return;
    if (active.group.parent) active.group.parent.remove(active.group);
    active.group.traverse(function (o) {
      const materials = Array.isArray(o.material) ? o.material : [o.material];
      materials.forEach(function (material) {
        if (!material || !material.__own) return;
        if (material.map) material.map.dispose();
        material.dispose();
      });
      if (o.geometry && o.geometry.__own) o.geometry.dispose();
    });
    active = null;
  };

  GAME.dispose = function () {
    GAME.clear();
    if (G) Object.keys(G).forEach(function (k) { G[k].dispose(); });
    if (M) Object.keys(M).forEach(function (k) { M[k].dispose(); });
    G = M = null;
  };

  /* ------------------------------------------------------------ helpers */
  function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
  function outBack(p) {
    if (p <= 0) return 0;
    if (p >= 1) return 1;
    const c = 1.25, x = p - 1;
    return 1 + (c + 1) * x * x * x + c * x * x;
  }

  /* Measure the finished meshes, not their initially hidden entrance scales.
     Transparent floor effects do not obstruct tokens or printed cards. */
  function stageFootprint(group) {
    active.items.forEach(function (it) { it.obj.scale.copy(it.base); });
    group.updateMatrixWorld(true);
    const boxes = [], box = new THREE.Box3();
    group.traverse(function (o) {
      if (!o.isMesh) return;
      const materials = Array.isArray(o.material) ? o.material : [o.material];
      if (materials.every(function (m) { return m && m.transparent; })) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      boxes.push({ x0: box.min.x, x1: box.max.x, z0: box.min.z, z1: box.max.z });
    });
    return boxes;
  }

  function stageFor(idx, group) {
    const boxes = stageFootprint(group), eye = worldRef.tileAt(idx).pos;
    const props = worldFootprints();
    const preferred = fieldPoint(idx + 2.5, STAGE_IN);
    const candidates = [];
    // Search the whole field when the street ahead is crowded, but prefer the
    // original shot. Smaller sets are a last resort, never hidden.
    for (let x = -9; x <= 9.001; x += 0.5) {
      for (let z = -9; z <= 9.001; z += 0.5) {
        candidates.push({ x: x, z: z, score: Math.hypot(x - preferred.x, z - preferred.z) });
      }
    }
    candidates.push({ x: preferred.x, z: preferred.z, score: 0 });
    candidates.sort(function (a, b) { return a.score - b.score; });
    const scales = [1, 0.9, 0.8, 0.7, 0.6];
    let fallback = null;
    for (let si = 0; si < scales.length; si++) {
      for (let i = 0; i < candidates.length; i++) {
        const p = candidates[i], scale = scales[si];
        const yaw = Math.atan2(eye[0] - p.x, eye[1] - p.z);
        const penalty = clearancePenalty(p, yaw, scale, boxes, props, eye);
        if (!fallback || penalty < fallback.penalty) fallback = { x: p.x, z: p.z, yaw: yaw, scale: scale, penalty: penalty };
        if (penalty === 0) return { x: p.x, z: p.z, yaw: yaw, scale: scale };
      }
    }
    // The board can be unusually crowded with custom furniture; choose the
    // least obstructed candidate rather than falling back onto the token.
    return fallback;
  }

  // Named WORLD props can be shown after this stage is built. Measure their
  // meshes even when hidden, rather than assuming that their tile is empty.
  function worldFootprints() {
    const result = [];
    if (!worldRef.named) return result;
    Object.keys(worldRef.named).forEach(function (name) {
      if (name === 'players') return;
      const prop = worldRef.named[name];
      // revealProps animates the root from 0.72 to 1; measure its final size.
      const scale = prop.scale.clone();
      const minScale = Math.min(Math.abs(scale.x), Math.abs(scale.y), Math.abs(scale.z));
      if (minScale > 0 && minScale < 1) prop.scale.multiplyScalar(1 / minScale);
      prop.updateWorldMatrix(true, true);
      const box = new THREE.Box3().setFromObject(prop);
      prop.scale.copy(scale);
      prop.updateWorldMatrix(true, true);
      if (!box.isEmpty()) result.push({ x0: box.min.x, x1: box.max.x, z0: box.min.z, z1: box.max.z });
    });
    return result;
  }
  function fieldPoint(f, inward) {
    const i0 = Math.floor(f), w = f - i0;
    const a = worldRef.tileAt(((i0 % 40) + 40) % 40).pos;
    const b = worldRef.tileAt((((i0 + 1) % 40) + 40) % 40).pos;
    const x = a[0] + (b[0] - a[0]) * w, z = a[1] + (b[1] - a[1]) * w;
    // pull in along the edge normal to the inner field
    if (Math.abs(x) >= Math.abs(z)) return { x: Math.sign(x) * inward, z: clampField(z) };
    return { x: clampField(x), z: Math.sign(z) * inward };
  }
  // along the edge, stay clear of the perpendicular street at the corners
  function clampField(v) { return Math.max(-7.0, Math.min(7.0, v)); }
  function clearancePenalty(p, yaw, scale, boxes, props, eye) {
    const c = Math.cos(yaw), s = Math.sin(yaw), pc = Math.cos(0.575), ps = Math.sin(0.575);
    let penalty = 0;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i], cx = (b.x0 + b.x1) * scale / 2, cz = (b.z0 + b.z1) * scale / 2;
      // Extra space covers entrance overshoot and small idle movements.
      const hx = (b.x1 - b.x0) * scale * 0.54 + 0.12, hz = (b.z1 - b.z0) * scale * 0.54 + 0.12;
      const x = p.x + c * cx + s * cz, z = p.z - s * cx + c * cz;
      const rx = Math.abs(c) * hx + Math.abs(s) * hz, rz = Math.abs(s) * hx + Math.abs(c) * hz;
      // The long ship/car and hop lean need more than centre-point clearance.
      // Strided hops also cut across corners, so protect their inner diagonals.
      penalty += Math.max(0, Math.abs(x) + rx - 9.5) + Math.max(0, Math.abs(z) + rz - 9.5);
      const cornerX = Math.abs(x) + rx - 8.1, cornerZ = Math.abs(z) + rz - 8.1;
      if (cornerX > 0 && cornerZ > 0) penalty += Math.min(cornerX, cornerZ);
      // Keep a clear pocket around the settled camera as well as the token.
      const ex = Math.max(0, Math.abs(x - eye[0]) - rx);
      const ez = Math.max(0, Math.abs(z - eye[1]) - rz);
      penalty += Math.max(0, 2.1 - Math.hypot(ex, ez));
      for (let j = 0; j < props.length; j++) {
        const a = props[j];
        const dx = Math.max(0, a.x0 - (x + rx), (x - rx) - a.x1);
        const dz = Math.max(0, a.z0 - (z + rz), (z - rz) - a.z1);
        penalty += Math.max(0, 0.25 - Math.hypot(dx, dz));
      }
      for (let j = 0; j < AVOID.length; j++) {
        const a = AVOID[j];
        const dx = Math.max(0, Math.abs(x - a.x) - rx), dz = Math.max(0, Math.abs(z - a.z) - rz);
        penalty += Math.max(0, a.r + 0.15 - Math.hypot(dx, dz));
      }
      // Conservative projection onto the rotated centre plate's axes.
      const dx = x, dz = z + 0.8;
      const u = dx * pc - dz * ps, v = dx * ps + dz * pc;
      const ru = rx * pc + rz * ps, rv = rx * ps + rz * pc;
      const du = 6.6 + ru - Math.abs(u), dv = 1.65 + rv - Math.abs(v);
      if (du > 0 && dv > 0) penalty += Math.min(du, dv);
    }
    return penalty;
  }

  function add(parent, obj, delay, grow) {
    parent.add(obj);
    active.items.push({ obj: obj, delay: delay || 0, base: obj.scale.clone(), grow: grow || 'all' });
    obj.scale.setScalar(0.001);
    obj.visible = false;
    return obj;
  }
  function idle(fn) { active.idle.push(fn); }

  function toonMap(tex) {
    const m = new THREE.MeshToonMaterial({ color: 0xffffff, map: tex, gradientMap: ENGINE.toonRamp() });
    m.__own = true;
    return m;
  }

  function mesh(geo, mat, cast) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast !== false;
    m.receiveShadow = true;
    return m;
  }

  /* ------------------------------------------------------------ shared */
  function buildShared() {
    if (G) return;
    const T = function (c) { return ENGINE.toon(c); };
    G = {
      post: new THREE.CylinderGeometry(0.045, 0.055, 1, 10),
      plank: new THREE.BoxGeometry(1, 1, 1),
      base: new THREE.CylinderGeometry(0.5, 0.56, 0.08, 28),
      ring: new THREE.RingGeometry(0.82, 1.0, 48),
      ball: new THREE.SphereGeometry(1, 18, 14),
      rod: new THREE.CylinderGeometry(1, 1, 1, 8),
      cone: new THREE.ConeGeometry(1, 1, 18),
      roof: new THREE.ConeGeometry(0.75, 0.5, 4),
      sign: new THREE.BoxGeometry(1, 1, 1)
    };
    M = {
      wood: T(0xb7814a),
      woodDark: T(0x8a5a2e),
      cream: T(0xf6ecd4),
      red: T(0xd8262c),
      redDeep: T(0xa31d23),
      gold: T(0xe8b21a),
      green: T(0x2f9c63),
      blue: T(0x2f72bb),
      sky: T(0x7cc8f0),
      orange: T(0xf08a24),
      ink: T(0x24231f),
      white: T(0xfdf8ea),
      pink: T(0xd6247f),
      glow: new THREE.MeshBasicMaterial({ color: 0xffd25a, transparent: true, opacity: 0,
        depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
      wedge: new THREE.MeshBasicMaterial({ color: 0xdf1f26, transparent: true, opacity: 0.72,
        side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
      surplusA: new THREE.MeshBasicMaterial({ color: 0x2f72bb, transparent: true, opacity: 0.55,
        side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
      surplusB: new THREE.MeshBasicMaterial({ color: 0x2f9c63, transparent: true, opacity: 0.55,
        side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
    };
  }

  /* printed label texture: cream card, red keyline, bold ink lettering */
  function labelTexture(text, opts) {
    opts = opts || {};
    // Match the canvas to the physical face: otherwise both type and borders
    // are stretched when the texture is mapped onto a differently shaped sign.
    const w = 512, h = Math.max(1, Math.round(w / opts.aspect));
    return ENGINE.canvasTexture(w, h, function (c) {
      const unit = Math.min(w, h);
      c.fillStyle = opts.bg || '#f8f0da'; c.fillRect(0, 0, w, h);
      c.strokeStyle = opts.edge || '#d8262c'; c.lineWidth = unit * 0.07;
      c.strokeRect(c.lineWidth / 2, c.lineWidth / 2, w - c.lineWidth, h - c.lineWidth);
      const inset = unit * 0.12;
      c.strokeStyle = 'rgba(36,35,31,.55)'; c.lineWidth = unit * 0.012;
      c.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
      c.fillStyle = opts.ink || '#24231f';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      const lines = String(text).split('\n');
      let size = Math.min(160, h * (lines.length > 1 ? 0.36 : 0.49));
      const fam = '"Arial Black", "Franklin Gothic Heavy", Impact, sans-serif';
      do {
        c.font = '900 ' + size + 'px ' + fam;
        const wide = lines.reduce(function (m, l) { return Math.max(m, c.measureText(l).width); }, 0);
        if (wide <= w - unit * 0.35 && size * 1.05 * lines.length <= h - unit * 0.3) break;
        size -= 2;
      } while (size > 8);
      const step = size * 1.05, y0 = h / 2 - step * (lines.length - 1) / 2 + size * 0.04;
      lines.forEach(function (l, i) { c.fillText(l, w / 2, y0 + i * step); });
    });
  }

  /* a standing sign on two little posts and a round foot */
  function sign(parent, text, o) {
    o = o || {};
    const wdt = o.w || 1.25, hgt = o.h || (wdt * 0.5), lift = o.lift === undefined ? 0.55 : o.lift;
    const g = new THREE.Group();
    g.position.set(o.x || 0, 0, o.z || 0);
    if (o.ry) g.rotation.y = o.ry;
    const tex = labelTexture(text, { edge: o.edge, bg: o.bg, ink: o.ink, aspect: wdt / hgt });
    tex.anisotropy = 8;
    const face = toonMap(tex);
    const board = mesh(G.sign, [M.cream, M.cream, M.cream, M.cream, face, M.cream]);
    board.scale.set(wdt, hgt, 0.06);
    board.position.y = lift + hgt / 2;
    g.add(board);
    [-1, 1].forEach(function (s) {
      const p = mesh(G.post, M.woodDark, false);   // thin: no stick shadows
      p.scale.set(1, lift + hgt * 0.5, 1);
      p.position.set(s * wdt * 0.32, (lift + hgt * 0.5) / 2, -0.05);
      g.add(p);
    });
    add(parent, g, o.delay || 0);
    if (o.bob !== false) {
      idle(function (t) { board.rotation.z = Math.sin(t * 0.9 + (o.x || 0)) * 0.025; });
    }
    return g;
  }

  function bar(parent, x, height, mat, label, delay, o) {
    o = o || {};
    const wdt = o.w || 0.46;
    const g = new THREE.Group();
    g.position.set(x, 0, o.z || 0);
    const b = mesh(G.plank, mat);
    b.scale.set(wdt, height, wdt);
    b.position.y = height / 2;
    g.add(b);
    const cap = mesh(G.plank, M.white, false);
    cap.scale.set(wdt * 1.04, 0.05, wdt * 1.04);
    cap.position.y = height + 0.025;
    g.add(cap);
    add(parent, g, delay, 'y');
    if (label) sign(parent, label, { x: x, z: (o.z || 0) + wdt * 0.5 + 0.22, w: o.lw || 0.62, h: 0.3, lift: 0.04, delay: delay + 0.25, bob: false });
    return g;
  }

  function arrow(parent, x, y, z, dir, mat, scale, delay) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const s = scale || 1;
    const shaft = mesh(G.rod, mat, false);
    shaft.scale.set(0.07 * s, 0.6 * s, 0.07 * s);
    shaft.position.y = 0.3 * s;
    const head = mesh(G.cone, mat);
    head.scale.set(0.2 * s, 0.32 * s, 0.2 * s);
    head.position.y = 0.6 * s + 0.16 * s;
    g.add(shaft, head);
    if (dir < 0) g.rotation.z = Math.PI;
    add(parent, g, delay);
    return g;
  }

  function flat(parent, geo, mat, x, z, ry, delay) {
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = ry || 0;
    m.position.set(x, 0.015, z);
    m.receiveShadow = false;
    add(parent, m, delay);
    return m;
  }

  function triangle(a, b, c) {
    const s = new THREE.Shape();
    s.moveTo(a[0], a[1]); s.lineTo(b[0], b[1]); s.lineTo(c[0], c[1]); s.closePath();
    const g = new THREE.ShapeGeometry(s);
    g.__own = true;
    return g;
  }

  function fence(parent, x, label, delay, ry) {
    const g = new THREE.Group();
    g.position.set(x, 0, 0);
    g.rotation.y = ry || 0;
    [-0.42, 0.42].forEach(function (px) {
      const p = mesh(G.plank, M.redDeep);
      p.scale.set(0.12, 1.05, 0.12);
      p.position.set(px, 0.525, 0);
      g.add(p);
      const top = mesh(G.cone, M.redDeep);
      top.scale.set(0.09, 0.14, 0.09);
      top.position.set(px, 1.12, 0);
      g.add(top);
    });
    [0.32, 0.78].forEach(function (py) {
      const r = mesh(G.plank, M.red);
      r.scale.set(1.0, 0.14, 0.07);
      r.position.set(0, py, 0.02);
      g.add(r);
    });
    add(parent, g, delay, 'y');
    if (label) sign(parent, label, { x: x, z: 0.32, w: 0.86, h: 0.32, lift: 0.95, delay: delay + 0.3, bob: false, ry: ry || 0 });
    return g;
  }

  function house(parent, x, z, mat, delay, s) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    s = s || 1;
    const body = mesh(G.plank, mat);
    body.scale.set(0.42 * s, 0.34 * s, 0.42 * s);
    body.position.y = 0.17 * s;
    const roof = mesh(G.roof, mat);
    roof.scale.set(0.42 * s, 0.6 * s, 0.42 * s);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 0.34 * s + 0.15 * s;
    g.add(body, roof);
    add(parent, g, delay);
    return g;
  }

  function rodBetween(parent, a, b, radius, mat, delay) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = d.length();
    // rods are thin: their shadows read as stray antenna marks on the board
    const m = mesh(G.rod, mat, false);
    m.scale.set(radius, len, radius);
    m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    add(parent, m, delay);
    return m;
  }

  function pulseRings(parent, n, color) {
    const mats = [];
    for (let i = 0; i < n; i++) {
      const mt = M.glow.clone();
      mt.__own = true;
      if (color) mt.color.setHex(color);
      const r = new THREE.Mesh(G.ring, mt);
      r.rotation.x = -Math.PI / 2;
      r.position.y = 0.02;
      parent.add(r);
      mats.push({ m: mt, r: r });
    }
    idle(function (t, elapsed) {
      mats.forEach(function (o, i) {
        const p = ((elapsed * 0.45 + i / n) % 1);
        o.r.scale.setScalar(0.4 + p * 1.6);
        // Fade in as well as out, so each expanding ring has no hard reset.
        o.m.opacity = Math.sin(Math.PI * p) * 0.4;
      });
    });
    if (ENGINE.reduce) mats.forEach(function (o, i) { o.r.scale.setScalar(0.8 + i * 0.4); o.m.opacity = 0.3; });
  }

  /* ------------------------------------------------------------ set-pieces */
  /* local frame: origin on the inner field, +z toward the token, +x to the
     token's left as seen from the lens is -x; y up from the board face */

  function rentAtTile(group, ctx) {
    // Keep the opening rent sign on the field, clear of the GO token.
    pulseRings(group, 3, 0xffc23a);
    sign(group, '$ RENT', { z: -0.9, w: 1.1, lift: 0.4, delay: 0.3 });
  }

  function sold(group) {
    sign(group, 'SOLD', { w: 1.2, edge: '#d8262c', ink: '#d8262c', delay: 0.1 });
    house(group, -0.95, -0.35, M.green, 0.25, 1.15);
    house(group, 0.95, -0.35, M.green, 0.35, 1.15);
    pulseRings(group, 2, 0xffc23a);
  }

  function priceMaker(group) {
    sign(group, 'PRICE\nMAKER', { w: 1.1, h: 0.66, delay: 0.1 });
    const a = arrow(group, 0.95, 0.15, 0.1, 1, M.green, 1.3, 0.35);
    idle(function (t) { a.position.y = 0.15 + Math.sin(t * 1.6) * 0.08; });
  }

  function threeWalls(group) {
    fence(group, -1.15, 'RESOURCE', 0.05, 0.18);
    fence(group, 0, 'LAW', 0.25, 0);
    fence(group, 1.15, 'SCALE', 0.45, -0.18);
  }

  function chanceBlock(group) {
    const tex = ENGINE.canvasTexture(256, 256, function (c) {
      c.fillStyle = '#f08a24'; c.fillRect(0, 0, 256, 256);
      c.strokeStyle = '#fff3d6'; c.lineWidth = 14; c.strokeRect(12, 12, 232, 232);
      c.fillStyle = '#fff7e6'; c.font = '900 190px "Arial Black", Impact, sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?', 128, 140);
    });
    const mt = toonMap(tex);
    const g = new THREE.Group();
    const cube = mesh(G.plank, mt);
    cube.scale.setScalar(0.78);
    g.add(cube);
    g.position.y = 0.95;
    add(group, g, 0.1);
    idle(function (t) {
      g.position.y = 0.95 + Math.sin(t * 1.3) * 0.09;
      cube.rotation.y = t * 0.35;
      cube.rotation.x = Math.sin(t * 0.7) * 0.12;
    });
    sign(group, 'PATENT', { x: 0, z: 0.75, w: 0.95, h: 0.38, lift: 0.04, delay: 0.4, bob: false });
  }

  function oneNetwork(group) {
    // A compact tabletop waterworks: one raised tank feeds one main and
    // individual service lines. Everything stays inside the stage footprint.
    const mainZ = -0.28, pipeY = 0.13;
    rodBetween(group, [-1.38, pipeY, mainZ], [1.18, pipeY, mainZ], 0.075, M.blue, 0.05);
    rodBetween(group, [-1.38, pipeY, mainZ], [-1.38, 0.72, mainZ], 0.075, M.blue, 0.05);
    [-0.78, -0.12, 0.54, 1.18].forEach(function (x, i) {
      rodBetween(group, [x, pipeY, mainZ], [x, pipeY, 0.47], 0.052, M.blue, 0.2 + i * 0.08);
      const home = new THREE.Group();
      home.position.set(x, 0, 0.65);
      const body = mesh(G.plank, i % 2 ? M.cream : M.white);
      body.scale.set(0.42, 0.34, 0.36); body.position.y = 0.17;
      const roof = mesh(G.roof, i % 2 ? M.redDeep : M.red);
      roof.scale.set(0.44, 0.6, 0.44); roof.rotation.y = Math.PI / 4;
      roof.position.y = 0.49;
      const door = mesh(G.plank, M.woodDark, false);
      door.scale.set(0.09, 0.17, 0.012); door.position.set(0, 0.085, 0.187);
      [-1, 1].forEach(function (side) {
        const windowPane = mesh(G.plank, M.sky, false);
        windowPane.scale.set(0.085, 0.085, 0.012);
        windowPane.position.set(side * 0.13, 0.21, 0.187);
        home.add(windowPane);
      });
      home.add(body, roof, door);
      add(group, home, 0.3 + i * 0.08);
      // Short highlights remain on their own pipes; no bouncing water blob.
      const glint = mesh(G.plank, M.sky, false);
      glint.scale.set(0.035, 0.012, 0.13);
      glint.position.set(x, pipeY + 0.051, 0.03);
      add(group, glint, 0.55 + i * 0.08);
      idle(function (t) { glint.position.z = -0.16 + ((t * 0.16 + i * 0.16) % 0.48); });
    });
    const tower = new THREE.Group();
    tower.position.set(-1.38, 0, mainZ);
    const tank = mesh(G.rod, M.sky); tank.scale.set(0.27, 0.38, 0.27); tank.position.y = 0.94;
    const cap = mesh(G.cone, M.blue); cap.scale.set(0.3, 0.18, 0.3); cap.position.y = 1.22;
    [-1, 1].forEach(function (s) {
      const leg = mesh(G.rod, M.woodDark, false); leg.scale.set(0.035, 0.75, 0.035); leg.position.set(s * 0.19, 0.375, 0); tower.add(leg);
    });
    tower.add(tank, cap);
    add(group, tower, 0.05);
    sign(group, 'ONE NETWORK', { x: 0.25, z: -0.75, w: 1.5, h: 0.4, lift: 0.9, delay: 0.5, bob: false });
  }

  function priceDown(group) {
    sign(group, 'PRICE\nFOR ALL', { w: 1.05, h: 0.64, delay: 0.1 });
    const a = arrow(group, 0.92, 1.05, 0.1, -1, M.red, 1.2, 0.35);
    idle(function (t) { a.position.y = 1.05 + Math.sin(t * 1.6) * 0.08; });
  }

  function priceOverMR(group) {
    bar(group, -0.45, 1.2, M.red, 'PRICE', 0.05);
    bar(group, 0.45, 0.66, M.ink, 'MR', 0.25);
  }

  function revenueHill(group) {
    const hs = [0.45, 0.85, 1.15, 1.3, 1.15, 0.85, 0.45];
    hs.forEach(function (h, i) {
      bar(group, (i - 3) * 0.42, h, i === 3 ? M.gold : M.green, null, 0.05 + i * 0.09, { w: 0.34 });
    });
    sign(group, 'TOTAL REVENUE', { z: 0.55, w: 1.5, h: 0.36, lift: 0.04, delay: 0.75, bob: false });
    const peak = mesh(G.ball, M.gold, false);
    peak.scale.setScalar(0.11);
    peak.position.set(0, 1.52, 0);
    add(group, peak, 0.8);
    idle(function (t) { peak.position.y = 1.52 + Math.sin(t * 1.2) * 0.04; });
  }

  function mrEqualsMc(group) {
    bar(group, -0.5, 1.1, M.blue, 'MR', 0.05);
    bar(group, 0.5, 1.1, M.red, 'MC', 0.2);
    sign(group, 'MR = MC', { z: -0.55, w: 1.05, h: 0.42, lift: 1.25, delay: 0.45 });
    // The bridge makes the equal heights readable even before the label.
    rodBetween(group, [-0.5, 1.14, 0], [0.5, 1.14, 0], 0.035, M.gold, 0.4);
  }

  function readPrice(group) {
    const q = mesh(G.base, M.gold);
    q.position.set(-0.6, 0.04, 0.2);
    add(group, q, 0.05);
    sign(group, 'QUANTITY', { x: -0.6, z: 0.75, w: 0.95, h: 0.3, lift: 0.04, delay: 0.15, bob: false });
    const pole = mesh(G.rod, M.ink, false); pole.scale.set(0.05, 1.5, 0.05); pole.position.set(-0.6, 0.75, 0.2);
    add(group, pole, 0.3, 'y');
    const a = arrow(group, -0.6, 1.5, 0.2, 1, M.ink, 0.6, 0.45);
    sign(group, 'PRICE', { x: 0.45, z: 0.2, w: 0.95, h: 0.42, lift: 1.3, delay: 0.6 });
    idle(function (t) { a.position.y = 1.5 + Math.sin(t * 1.8) * 0.05; });
  }

  function markup(group) {
    bar(group, -0.5, 1.25, M.red, 'PRICE', 0.05);
    bar(group, 0.5, 0.65, M.green, 'COST', 0.2);
    // the markup: a gold block bridging cost up to price
    const gap = new THREE.Group();
    gap.position.set(0.5, 0.68, 0);
    const block = mesh(G.plank, M.gold);
    block.scale.set(0.5, 0.56, 0.5);
    block.position.y = 0.28;
    gap.add(block);
    add(group, gap, 0.45, 'y');
    sign(group, 'MARKUP', { x: 0.5, z: -0.1, w: 0.95, h: 0.36, lift: 1.38, delay: 0.6 });
  }

  function surplus(group) {
    flat(group, triangle([-1.5, 0.0], [0.0, 0.0], [-1.5, 1.1]), M.surplusA, 0, 0, 0, 0.05);
    flat(group, triangle([-1.5, 0.0], [0.0, 0.0], [-1.5, -1.1]), M.surplusB, 0, 0, 0, 0.2);
    sign(group, 'BUYERS', { x: -1.0, z: -0.6, w: 0.9, h: 0.32, lift: 0.25, delay: 0.4, edge: '#2f72bb' });
    sign(group, 'SELLERS', { x: -1.0, z: 0.75, w: 0.9, h: 0.32, lift: 0.25, delay: 0.5, edge: '#2f9c63' });
    sign(group, 'SURPLUS', { x: 0.75, z: 0.1, w: 1.05, h: 0.42, lift: 0.7, delay: 0.65 });
  }

  function lostTrades(group) {
    // the deadweight-loss triangle lies on the board, the trades that never
    // happen stand on it as big red crosses
    flat(group, triangle([-1.3, -0.85], [1.3, -0.85], [0.0, 0.75]), M.wedge, 0, 0, 0, 0.05);
    [-0.6, 0.0, 0.6].forEach(function (x, i) {
      const g = new THREE.Group();
      g.position.set(x, 0.42, -0.3 + (i === 1 ? -0.2 : 0));
      [1, -1].forEach(function (s) {
        const b = mesh(G.plank, M.redDeep);
        b.scale.set(0.62, 0.13, 0.13);
        b.rotation.z = s * Math.PI / 4;
        g.add(b);
      });
      add(group, g, 0.3 + i * 0.12);
      idle(function (t) { g.rotation.y = Math.sin(t * 0.8 + i) * 0.25; g.position.y = 0.42 + Math.sin(t * 1.3 + i) * 0.04; });
    });
    sign(group, 'LOST TRADES', { x: 0, z: 0.75, w: 1.3, h: 0.38, lift: 0.04, delay: 0.55, bob: false });
  }

  function network(group) {
    const pts = [[0, 1.25, 0], [-0.95, 0.75, -0.3], [0.95, 0.8, -0.25], [-0.55, 0.45, 0.55], [0.6, 0.5, 0.55], [0, 0.35, -0.75]];
    pts.forEach(function (p, i) {
      const n = mesh(G.ball, i ? M.gold : M.red);
      n.scale.setScalar(i ? 0.14 : 0.2);
      n.position.set(p[0], p[1], p[2]);
      add(group, n, 0.05 + i * 0.08);
    });
    for (let i = 1; i < pts.length; i++) {
      rodBetween(group, pts[0], pts[i], 0.025, M.ink, 0.4 + i * 0.05);
      const j = i + 1 < pts.length ? i + 1 : 1;
      rodBetween(group, pts[i], pts[j], 0.018, M.ink, 0.5 + i * 0.05);
      // Tiny signals trace the hub's connections, without covering the nodes.
      // They start hidden and remain so for reduced motion.
      const signal = mesh(G.ball, M.sky, false);
      signal.visible = false;
      group.add(signal);
      idle(function (t, elapsed) {
        if (elapsed < 1.3) return;
        const p = ((elapsed - 1.3) * 0.32 + i / pts.length) % 1;
        signal.visible = true;
        signal.position.set(
          pts[0][0] + (pts[i][0] - pts[0][0]) * p,
          pts[0][1] + (pts[i][1] - pts[0][1]) * p,
          pts[0][2] + (pts[i][2] - pts[0][2]) * p
        );
        signal.scale.setScalar(0.065 * Math.sin(Math.PI * p));
      });
    }
    sign(group, 'NETWORK', { x: 0, z: 0.95, w: 1.05, h: 0.36, lift: 0.04, delay: 0.8, bob: false });
    const hub = group.children[0];
    idle(function (t) { if (hub) hub.position.y = 1.25 + Math.sin(t * 1.4) * 0.05; });
  }

  function twoPrices(group) {
    // same product, two price tags at two heights
    sign(group, 'FULL PRICE', { x: 0.5, w: 1.0, h: 0.4, lift: 0.95, delay: 0.05, edge: '#d8262c' });
    sign(group, 'STUDENT', { x: -0.6, z: 0.15, w: 1.0, h: 0.4, lift: 0.3, delay: 0.25, edge: '#d6247f', ink: '#a01a5e' });
    const box = mesh(G.plank, M.blue);
    box.scale.set(0.42, 0.3, 0.3);
    box.position.set(-0.05, 0.15, -0.55);
    add(group, box, 0.4);
  }

  function rules(group) {
    fence(group, -0.55, null, 0.05, 0);
    fence(group, 0.55, null, 0.15, 0);
    sign(group, 'RULES', { z: 0.12, w: 1.1, h: 0.44, lift: 1.25, delay: 0.4, edge: '#1f7a4a', ink: '#1f5a3a' });
  }

  const PIECES_BY_ID = {
    s01: rentAtTile, s02: sold, s03: priceMaker, s04: threeWalls, s05: chanceBlock,
    s06: oneNetwork, s07: priceDown, s08: priceOverMR, s09: revenueHill, s10: mrEqualsMc,
    s11: readPrice, s12: markup, s13: surplus, s14: lostTrades, s15: network,
    s16: twoPrices, s17: rules
  };
  const PIECES_BY_ACT = {
    title: rentAtTile, emptystreet: sold, walk: priceMaker, threegates: threeWalls,
    chance: chanceBlock, pipes: oneNetwork, pricetag: priceDown, mrbelow: priceOverMR,
    decision: mrEqualsMc, missing: lostTrades, discount: twoPrices, policy: rules,
    digital: network, question: revenueHill
  };
})();
