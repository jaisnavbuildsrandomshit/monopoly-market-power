/* game.js — on-board economics mechanics for the Monopoly market-power story.
   Hand-made cartoon geometry placed on board tiles, keyed by beat.act.
   Classic <script>, global THREE / ENGINE / WORLD, no build, file:// safe.

   window.GAME.build(scene, world) -> GAME
     .show(beat, {instant})   activate this beat's visual mechanic
     .update(dt, t)           per-frame animation (call from ENGINE.onFrame)
     .dispose()               release shared geometry / textures

   Mechanics are physical, on the board (not a DOM panel):
     title        rent pulse rings on the highlighted property
     emptystreet  lone "SOLD" sign on an unchallenged property
     walk / pricetag   floating price tag (walk: rent rising)
     chance       question-mark panel on the space
     threegates   three rising fence panels blocking entry (barriers)
     pipes        water flowing along pipes from the utility (natural monopoly)
     mrbelow      price above marginal revenue on the board surface
     decision     MR = MC intersection with a quantity marker
     missing      deadweight-loss wedge + lost-trade X markers
     discount     two price tiers (price discrimination)
     policy       small network of nodes + connections (two-sided platform)
     digital      sticky default arrow on the board
     recap        gentle pulse from board centre
     question     regulation gate + alternative-route detour
     end          nothing (clean board)

   Nothing sits at board centre (x≈0,z≈-0.8, the dice / wordmark plate) or
   between the camera and the active token. Effects are sparse and share
   geometry / materials to keep the draw-call budget low.
*/

(function () {
  'use strict';

  const GAME = (window.GAME = {});

  const TOP_Y = 0.55;
  const TAU = Math.PI * 2;

  let sceneRef = null;
  let worldRef = null;
  let rot = 0;      // rotY of the beat's tile; set in show(), read by the mechanics

  // Shared, sparse resources built once in build().
  const geo = {};   // BufferGeometries
  const mat = {};   // Materials
  const tex = {};   // CanvasTextures

  // Current mechanic.
  let active = { meshes: [], update: null };

  // ------------------------------------------------------------------ lifecycle

  GAME.build = function (scene, world) {
    sceneRef = scene;
    worldRef = world;
    buildGeo();
    buildMat();
    buildTex();
    return GAME;
  };

  GAME.show = function (beat, opts) {
    GAME.clear();
    if (!beat || !worldRef) return;
    const instant = opts && opts.instant;
    const act = beat.act;
    const idx = beat.highlight !== undefined ? beat.highlight : 0;
    const lay = worldRef.tileAt(idx);
    const tx = lay.pos[0], tz = lay.pos[1];
    rot = lay.rotY;

    var updateFn = null;
    switch (act) {
      case 'title':       updateFn = rentPulse(tx, tz, idx, instant); break;
      case 'emptystreet': updateFn = ownedSign(tx, tz, instant); break;
      case 'walk':        updateFn = priceRising(tx, tz, instant); break;
      case 'chance':      updateFn = questionMark(tx, tz, instant); break;
      case 'threegates':  updateFn = threeGates(tx, tz, rot, instant); break;
      case 'pipes':       updateFn = waterFlow(tx, tz, idx, instant); break;
      case 'pricetag':    updateFn = priceTag(tx, tz, instant); break;
      case 'mrbelow':     updateFn = mrCurves(tx, tz, instant); break;
      case 'decision':    updateFn = mcIntersect(tx, tz, instant); break;
      case 'missing':     updateFn = dwlWedge(tx, tz, instant); break;
      case 'discount':    updateFn = twoTier(tx, tz, instant); break;
      case 'policy':      updateFn = network(tx, tz, instant); break;
      case 'digital':     updateFn = defaultArrow(tx, tz, instant); break;
      case 'recap':       updateFn = recapPulse(instant); break;
      case 'question':    updateFn = regulationGate(tx, tz, rot, instant); break;
      default:            updateFn = null; break;
    }

    active.update = updateFn;
    active.meshes.forEach(function (m) { sceneRef.add(m); });
  };

  GAME.update = function (dt, t) {
    if (active.update) active.update(dt, t);
  };

  GAME.clear = function () {
    active.meshes.forEach(function (m) {
      if (m.parent) m.parent.remove(m);
      if (m.isMesh && m.material && m.material.__gameOwned) {
        if (m.material.map) m.material.map.dispose();
        m.material.dispose();
      }
    });
    active = { meshes: [], update: null };
  };

  GAME.dispose = function () {
    GAME.clear();
    Object.keys(geo).forEach(function (k) { geo[k].dispose(); });
    Object.keys(mat).forEach(function (k) {
      var m = mat[k];
      if (m.map) m.map.dispose();
      m.dispose();
    });
    Object.keys(tex).forEach(function (k) { tex[k].dispose(); });
  };

  // ------------------------------------------------------------------ helpers

  function push(m) { active.meshes.push(m); return m; }

  // hand-lettered label on a canvas texture
  function labelTex(text, w, h, fill, stroke) {
    return ENGINE.canvasTexture(w, h, function (ctx, W, H) {
      ctx.fillStyle = fill || '#fdf8ea';
      ctx.fillRect(0, 0, W, H);
      ctx.font = 'bold ' + Math.round(H * 0.55) + 'px "Franklin Gothic Demi", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = H * 0.08;
        ctx.strokeText(text, W / 2, H / 2);
      }
      ctx.fillStyle = fill === '#fdf8ea' ? '#16120e' : fill;
      ctx.fillText(text, W / 2, H / 2);
    });
  }

  // vertical tag standing at a tile's outer edge, facing outward toward the
  // room camera so it reads without covering the tile face or the token on it.
  function standingTag(tx, tz, rot, texture, scale, height) {
    var d = Math.sqrt(tx * tx + tz * tz) || 1;
    var ox = tx / d, oz = tz / d;           // outward, away from board centre
    var m = new THREE.Mesh(geo.tag,
      (function () {
        var mm = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, transparent: true, opacity: 0.95 });
        mm.__gameOwned = true;
        return mm;
      })());
    m.position.set(tx + ox * 0.72, height !== undefined ? height : TOP_Y + 0.4, tz + oz * 0.72);
    m.rotation.y = Math.atan2(ox, oz);      // face outward toward the room
    m.rotation.x = -0.12;                   // slight tilt up so it reads
    m.scale.setScalar(scale !== undefined ? scale : 0.55);
    push(m);
    return m;
  }

  // surface disk sitting flat on the board at a tile centre
  function surfaceDisk(tx, tz, material, scale, y) {
    var m = new THREE.Mesh(geo.ring, material);
    m.position.set(tx, y !== undefined ? y : TOP_Y + 0.02, tz);
    m.rotation.x = -Math.PI / 2;
    m.scale.setScalar(scale !== undefined ? scale : 1);
    push(m);
    return m;
  }

  // ------------------------------------------------------------------ geometry

  function buildGeo() {
    // thin annulus for rent pulses / recap / base rings
    {
      var rout = 1.25, rin = 1.0, seg = 48, pos = [], idx = [];
      for (var i = 0; i <= seg; i++) {
        var a = (i / seg) * TAU, c = Math.cos(a), s = Math.sin(a);
        pos.push(c * rin, 0, s * rin);
        pos.push(c * rout, 0, s * rout);
      }
      for (var i = 0; i < seg; i++) {
        var a = i * 2, b = a + 1, c = a + 2, d = a + 3;
        idx.push(a, b, c, a, c, d);
      }
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      geo.ring = g;
    }
    // flat tag plane (also used as sign face)
    geo.tag = new THREE.PlaneGeometry(1.4, 0.9);
    // fence post
    geo.post = new THREE.BoxGeometry(0.13, 1.7, 0.07);
    // fence slat
    geo.slat = new THREE.BoxGeometry(1.05, 0.10, 0.05);
    // pipe segment
    geo.pipe = new THREE.CylinderGeometry(0.10, 0.10, 1.6, 10);
    // thin line for demand / MR / connectors
    geo.line = new THREE.CylinderGeometry(0.03, 0.03, 1.0, 6);
    // network node
    geo.node = new THREE.SphereGeometry(0.16, 12, 10);
    // deadweight-loss wedge (right triangle)
    {
      var s = new THREE.Shape();
      s.moveTo(0, 0); s.lineTo(1.5, 0); s.lineTo(0, 1.3); s.closePath();
      geo.wedge = new THREE.ShapeGeometry(s);
    }
    // default-path arrow
    {
      var s = new THREE.Shape();
      s.moveTo(-0.5, -0.3); s.lineTo(0.5, -0.3);
      s.lineTo(0.5, 0.3); s.lineTo(1.0, 0.0);
      s.lineTo(0.5, -0.3); s.lineTo(-0.5, -0.3); s.closePath();
      geo.arrow = new THREE.ShapeGeometry(s);
    }
    // X mark plane (lost trade): build two crossed quads per mark
    geo.xmark = new THREE.PlaneGeometry(0.34, 0.05);
  }

  // ------------------------------------------------------------------ materials

  function buildMat() {
    // glowing gold rent pulse (shared; opacity drives the pulse)
    mat.rent = new THREE.MeshBasicMaterial({
      color: 0xe8b21a, transparent: true, opacity: 0,
      depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
    });
    // wood fence (barriers / regulation)
    mat.gate = new THREE.MeshToonMaterial({ color: 0xa31d23, gradientMap: ENGINE.toonRamp() });
    // blue pipe
    mat.pipe = new THREE.MeshToonMaterial({ color: 0x7cc8f0, gradientMap: ENGINE.toonRamp() });
    // flowing water inside pipes
    mat.flow = new THREE.MeshBasicMaterial({ color: 0x2ea3d2, transparent: true, opacity: 0.8 });
    // ink lines (MR / demand / connectors)
    mat.line = new THREE.MeshToonMaterial({ color: 0x16120e, gradientMap: ENGINE.toonRamp(), transparent: true, opacity: 1 });
    // gold node
    mat.node = new THREE.MeshToonMaterial({ color: 0xe8b21a, gradientMap: ENGINE.toonRamp() });
    // red DWL wedge
    mat.wedge = new THREE.MeshBasicMaterial({ color: 0xdf1f26, transparent: true, opacity: 0.22, side: THREE.DoubleSide });
    // dark red X mark
    mat.xmark = new THREE.MeshToonMaterial({ color: 0x8e1418, gradientMap: ENGINE.toonRamp() });
    // gold arrow
    mat.arrow = new THREE.MeshToonMaterial({ color: 0xe8b21a, gradientMap: ENGINE.toonRamp() });
    // orange owned sign
    mat.owned = new THREE.MeshToonMaterial({ color: 0xf5850a, gradientMap: ENGINE.toonRamp() });
    // magenta discount tier
    mat.disc = new THREE.MeshToonMaterial({ color: 0xd6247f, gradientMap: ENGINE.toonRamp() });
  }

  // ------------------------------------------------------------------ textures

  function buildTex() {
    tex.rent = labelTex('$ RENT', 512, 256, '#e8b21a', '#16120e');
    tex.discount = labelTex('DISCOUNT', 512, 256, '#d6247f', '#fdf8ea');
    tex.mr = labelTex('MR', 256, 128, '#16120e', '#fdf8ea');
    tex.mc = labelTex('MC', 256, 128, '#df1f26', '#fdf8ea');
    tex.dwl = labelTex('DWL', 256, 128, '#df1f26', '#fdf8ea');
    tex.sold = labelTex('SOLD', 256, 128, '#d8262c', '#fdf8ea');
    tex.reg = labelTex('REGULATED', 256, 128, '#1f7a4a', '#fdf8ea');
  }

  // ------------------------------------------------------------------ mechanics

  // title — rent pulses on the highlighted property (market power)
  function rentPulse(tx, tz, idx, instant) {
    var rings = [], n = 4;
    for (var i = 0; i < n; i++) {
      var m = new THREE.Mesh(geo.ring, mat.rent);
      m.position.set(tx, TOP_Y + 0.02, tz);
      m.rotation.x = -Math.PI / 2;
      m.scale.setScalar(0.01);
      push(m);
      rings.push(m);
    }
    var tag = standingTag(tx, tz, rot, tex.rent, 0.55);
    var ringMats = [];
    for (var i = 0; i < n; i++) {
      var rm = mat.rent.clone();
      rm.__gameOwned = true;
      rings[i].material = rm;
      ringMats.push(rm);
    }
    var phase = instant ? 2.1 : 0;
    return function (dt, t) {
      if (!instant) phase += dt * 2.0;
      for (var i = 0; i < n; i++) {
        var p = (phase + i * 0.65) % 2.1;
        var m = rings[i];
        if (p > 1.25) { m.scale.setScalar(0.01); continue; }
        var k = p / 1.25;
        m.scale.setScalar(0.3 + k * 4.0);
        ringMats[i].opacity = (1 - k) * 0.7;
      }
      var bob = Math.sin(t * 3.0) * 0.05;
      tag.position.y = TOP_Y + 0.4 + bob;
      tag.scale.setScalar(0.55 + Math.sin(t * 2.2) * 0.03);
    };
  }

  // emptystreet — lone "SOLD" sign on an unchallenged property
  function ownedSign(tx, tz, instant) {
    var sign = standingTag(tx, tz, rot, tex.sold, 0.5);
    sign.scale.setScalar(0.01);
    var t = 0;
    return function (dt) {
      t += dt;
      var k = instant ? 1 : Math.min(1, t / 0.7);
      sign.scale.setScalar(k);
      sign.position.y = TOP_Y + 0.4 + Math.sin(t * 2.5) * 0.04;
    };
  }

  // chance — question-mark panel above the space
  function questionMark(tx, tz, instant) {
    var panel = new THREE.Mesh(geo.tag, mat.owned);
    panel.position.set(tx, TOP_Y + 0.5, tz);
    panel.rotation.x = -Math.PI / 2;
    panel.scale.setScalar(0.01);
    push(panel);
    var t = 0;
    return function (dt) {
      t += dt;
      var k = instant ? 1 : Math.min(1, t / 0.6);
      panel.scale.setScalar(0.7 + Math.sin(t * 6) * 0.08 * k);
      panel.position.y = TOP_Y + 0.5 + Math.sin(t * 3) * 0.05;
    };
  }

  // walk — price tag that creeps upward (rent rising, some buyers drop out)
  function priceRising(tx, tz, instant) {
    var tag = standingTag(tx, tz, rot, tex.rent, 0.55);
    var baseY = TOP_Y + 0.4;
    var phase = instant ? Math.PI : 0;
    return function (dt, t) {
      if (!instant) phase += dt * 1.4;
      var lift = (1 - Math.cos(phase)) * 0.45;
      tag.position.y = baseY + lift + Math.sin(t * 3) * 0.04;
      tag.scale.setScalar(0.55 + Math.sin(t * 2.5) * 0.03);
    };
  }

  // pricetag — steady price tag above the property
  function priceTag(tx, tz, instant) {
    var tag = standingTag(tx, tz, rot, tex.rent, 0.55);
    return function (dt, t) {
      tag.position.y = TOP_Y + 0.4 + Math.sin(t * 3) * 0.04;
      tag.scale.setScalar(0.55 + Math.sin(t * 2.2) * 0.03);
    };
  }

  // threegates — three rising fence panels blocking entry (barriers to entry)
  function threeGates(tx, tz, rot, instant) {
    var gates = [];
    var d = Math.sqrt(tx * tx + tz * tz) || 1;
    var ix = -tx / d, iz = -tz / d;           // inward, toward board centre
    var sx = Math.sin(rot), sz = Math.cos(rot); // along the tile edge
    for (var i = 0; i < 3; i++) {
      var lx = (i - 1) * 0.62;
      var wx = tx + ix * 0.85 + sx * lx;
      var wz = tz + iz * 0.85 + sz * lx;

      var post = new THREE.Mesh(geo.post, mat.gate);
      post.position.set(wx, TOP_Y + 0.85, wz);
      post.rotation.y = rot;
      post.scale.set(1, 0.01, 1);
      push(post);
      gates.push(post);

      var slat = new THREE.Mesh(geo.slat, mat.gate);
      slat.position.set(wx, TOP_Y + 1.62, wz);
      slat.rotation.y = rot;
      slat.rotation.z = Math.PI / 2;
      slat.scale.set(1, 0.01, 1);
      push(slat);
      gates.push(slat);
    }
    var phase = instant ? 1 : 0;
    return function (dt) {
      if (!instant) phase = Math.min(1, phase + dt * 1.1);
      var k = phase;
      for (var i = 0; i < gates.length; i++) {
        var g = gates[i];
        g.scale.set(1, k, 1);
      }
    };
  }

  // pipes — water flowing along pipes from the utility (natural monopoly)
  function waterFlow(tx, tz, idx, instant) {
    var n = 6;
    var flows = [];
    var d = Math.sqrt(tx * tx + tz * tz) || 1;
    var ix = -tx / d, iz = -tz / d;           // fan toward board centre
    for (var i = 0; i < n; i++) {
      var frac = i / (n - 1);
      var ang = (frac - 0.5) * 0.9;           // spread fan
      var dx = Math.cos(ang) * ix - Math.sin(ang) * iz;
      var dz = Math.sin(ang) * ix + Math.cos(ang) * iz;
      var px = tx + dx * 1.5, pz = tz + dz * 1.5;

      var pipe = new THREE.Mesh(geo.pipe, mat.pipe);
      pipe.position.set(px, TOP_Y + 0.2, pz);
      pipe.rotation.z = Math.atan2(dx, dz);
      push(pipe);

      var flow = new THREE.Mesh(geo.pipe, mat.flow);
      flow.position.set(px, TOP_Y + 0.2, pz);
      flow.rotation.z = Math.atan2(dx, dz);
      flow.scale.set(0.8, 0.45, 0.8);
      push(flow);
      flows.push(flow);
    }
    var phase = 0;
    return function (dt) {
      phase += dt * 2.5;
      flows.forEach(function (f, i) {
        var k = (phase + i * 0.5) % 1;
        f.position.y = TOP_Y + 0.2 + Math.sin(phase * 3 + i) * 0.06;
        f.material.opacity = 0.5 + 0.3 * k;
      });
    };
  }

  // mrbelow — price above marginal revenue on the board surface
  function mrCurves(tx, tz, instant) {
    var d = Math.sqrt(tx * tx + tz * tz) || 1;
    var ix = -tx / d, iz = -tz / d;
    var cx = tx + ix * 1.1, cz = tz + iz * 1.1;

    // price line (horizontal, higher)
    var pLine = new THREE.Mesh(geo.line, mat.line);
    pLine.position.set(cx, TOP_Y + 0.05, cz);
    pLine.rotation.z = Math.PI / 2;
    pLine.scale.set(1, 1, 1.3);
    push(pLine);

    // MR line (below price, shorter)
    var mLine = new THREE.Mesh(geo.line, mat.line);
    mLine.position.set(cx + 0.45, TOP_Y + 0.05, cz - 0.15);
    mLine.rotation.z = Math.PI / 2;
    mLine.scale.set(1, 1, 0.85);
    push(mLine);

    var t = 0;
    return function (dt) {
      t += dt;
      pLine.position.y = TOP_Y + 0.05 + Math.sin(t * 2) * 0.02;
      mLine.position.y = TOP_Y + 0.05 + Math.sin(t * 2 + 1) * 0.02;
    };
  }

  // decision — MR = MC intersection with quantity marker
  function mcIntersect(tx, tz, instant) {
    var d = Math.sqrt(tx * tx + tz * tz) || 1;
    var ix = -tx / d, iz = -tz / d;
    var cx = tx + ix * 1.1, cz = tz + iz * 1.1;

    var qLine = new THREE.Mesh(geo.line, mat.line);
    qLine.position.set(cx, TOP_Y + 0.05, cz);
    qLine.rotation.z = Math.PI / 2;
    qLine.scale.set(1, 1, 1.2);
    push(qLine);

    var dot = new THREE.Mesh(geo.node, mat.node);
    dot.position.set(cx, TOP_Y + 0.18, cz);
    dot.scale.setScalar(0.6);
    push(dot);

    var t = 0;
    return function (dt) {
      t += dt;
      qLine.position.y = TOP_Y + 0.05 + Math.sin(t * 2) * 0.02;
      dot.position.y = TOP_Y + 0.18 + Math.sin(t * 4) * 0.05;
      dot.scale.setScalar(0.6 + Math.sin(t * 3) * 0.08);
    };
  }

  // missing — deadweight-loss wedge + lost-trade X markers
  function dwlWedge(tx, tz, instant) {
    var d = Math.sqrt(tx * tx + tz * tz) || 1;
    var ix = -tx / d, iz = -tz / d;
    var cx = tx + ix * 1.0, cz = tz + iz * 1.0;

    var wedge = new THREE.Mesh(geo.wedge, mat.wedge);
    wedge.position.set(cx, TOP_Y + 0.04, cz);
    wedge.rotation.x = -Math.PI / 2;
    wedge.rotation.y = Math.atan2(ix, iz);
    wedge.scale.setScalar(0.01);
    push(wedge);

    var marks = [];
    for (var i = 0; i < 3; i++) {
      var gx = new THREE.Group();
      var xa = new THREE.Mesh(geo.xmark, mat.xmark);
      xa.rotation.z = Math.PI / 4;
      var xb = new THREE.Mesh(geo.xmark, mat.xmark);
      xb.rotation.z = -Math.PI / 4;
      gx.add(xa, xb);
      gx.position.set(cx + (i - 1) * 0.45, TOP_Y + 0.14, cz);
      gx.rotation.y = Math.atan2(ix, iz);
      gx.scale.setScalar(0.01);
      push(gx);
      marks.push(gx);
    }

    var phase = instant ? 1 : 0;
    return function (dt) {
      if (!instant) phase = Math.min(1, phase + dt * 1.0);
      wedge.scale.setScalar(phase);
      marks.forEach(function (m) { m.scale.setScalar(phase); });
    };
  }

  // discount — two price tiers side by side (price discrimination)
  function twoTier(tx, tz, instant) {
    var d = Math.sqrt(tx * tx + tz * tz) || 1;
    var ix = -tx / d, iz = -tz / d;
    var cx = tx + ix * 1.0, cz = tz + iz * 1.0;

    var high = standingTag(tx, tz, rot, tex.rent, 0.45, TOP_Y + 0.5);
    var low = standingTag(tx, tz, rot, tex.discount, 0.45, TOP_Y + 0.34);
    high.position.set(cx - 0.4, TOP_Y + 0.5, cz - 0.15);
    low.position.set(cx + 0.4, TOP_Y + 0.34, cz - 0.15);

    var con = new THREE.Mesh(geo.line, mat.line);
    con.position.set(cx, TOP_Y + 0.42, cz - 0.15);
    con.rotation.z = Math.PI / 2;
    con.scale.set(1, 1, 0.85);
    push(con);

    var t = 0;
    return function (dt) {
      t += dt;
      high.position.y = TOP_Y + 0.5 + Math.sin(t * 2.5) * 0.03;
      low.position.y = TOP_Y + 0.34 + Math.sin(t * 2.5 + 1) * 0.03;
    };
  }

  // policy — small network of nodes + connections (two-sided platform)
  function network(tx, tz, instant) {
    var nodes = [], links = [];
    var count = 5;
    var radius = 1.05;
    for (var i = 0; i < count; i++) {
      var a = (i / count) * TAU;
      var nx = tx + Math.cos(a) * radius;
      var nz = tz + Math.sin(a) * radius;
      var node = new THREE.Mesh(geo.node, mat.node);
      node.position.set(nx, TOP_Y + 0.2, nz);
      node.scale.setScalar(0.01);
      push(node);
      nodes.push(node);
    }
    // connect each node to its neighbours (ring) around the tile
    for (var i = 0; i < count; i++) {
      var j = (i + 1) % count;
      var a1 = (i / count) * TAU, a2 = (j / count) * TAU;
      var nx1 = tx + Math.cos(a1) * radius, nz1 = tz + Math.sin(a1) * radius;
      var nx2 = tx + Math.cos(a2) * radius, nz2 = tz + Math.sin(a2) * radius;
      var dx = nx2 - nx1, dz = nz2 - nz1;
      var len = Math.hypot(dx, dz);
      var mx = (nx1 + nx2) * 0.5, mz = (nz1 + nz2) * 0.5;
      var link = new THREE.Mesh(geo.line, mat.line);
      // cylinder length is along local Y; lay it flat in the XZ plane
      link.position.set(mx, TOP_Y + 0.2, mz);
      link.rotation.x = -Math.PI / 2;
      link.rotation.y = Math.atan2(dx, dz);
      link.scale.set(1, 1, len);
      push(link);
      links.push(link);
    }
    var phase = instant ? 1 : 0;
    return function (dt, t) {
      if (!instant) phase = Math.min(1, phase + dt * 1.0);
      nodes.forEach(function (n) { n.scale.setScalar(0.7 * phase); });
      links.forEach(function (l) {
        l.scale.setScalar(phase);
      });
      mat.line.opacity = 0.5 + 0.3 * Math.sin(t * 2);
    };
  }

  // digital — sticky default arrow pointing to the highlighted tile
  function defaultArrow(tx, tz, instant) {
    var d = Math.sqrt(tx * tx + tz * tz) || 1;
    var ix = -tx / d, iz = -tz / d;
    // place the arrow between the tile and the board centre, pointing at the tile
    var ax = tx + ix * 1.5, az = tz + iz * 1.5;
    var arrow = new THREE.Mesh(geo.arrow, mat.arrow);
    arrow.position.set(ax, TOP_Y + 0.04, az);
    arrow.rotation.x = -Math.PI / 2;
    arrow.rotation.y = Math.atan2(ix, iz);   // point toward the tile (outward)
    arrow.scale.setScalar(0.01);
    push(arrow);

    var phase = instant ? 1 : 0;
    return function (dt, t) {
      if (!instant) phase = Math.min(1, phase + dt * 0.9);
      arrow.scale.setScalar(0.8 * phase);
      arrow.position.y = TOP_Y + 0.04 + Math.sin(t * 3) * 0.03;
    };
  }

  // recap — gentle pulse from board centre (does not touch dice at x≈0,z≈-0.8)
  function recapPulse(instant) {
    var ring = new THREE.Mesh(geo.ring, mat.rent);
    ring.position.set(0, TOP_Y + 0.02, 0);
    ring.rotation.x = -Math.PI / 2;
    ring.scale.setScalar(0.01);
    push(ring);
    var phase = instant ? 2.0 : 0;
    return function (dt) {
      if (!instant) phase += dt * 1.3;
      var p = phase % 2.0;
      if (p > 1.2) { ring.scale.setScalar(0.01); return; }
      var k = p / 1.2;
      ring.scale.setScalar(0.4 + k * 3.0);
      mat.rent.opacity = (1 - k) * 0.5;
    };
  }

  // question — regulation gate + alternative-route detour
  function regulationGate(tx, tz, rot, instant) {
    var d = Math.sqrt(tx * tx + tz * tz) || 1;
    var ix = -tx / d, iz = -tz / d;
    var sx = Math.sin(rot), sz = Math.cos(rot);

    // gate across the tile's inner edge
    var gate = new THREE.Mesh(geo.post, mat.gate);
    var gx = tx + ix * 0.85, gz = tz + iz * 0.85;
    gate.position.set(gx, TOP_Y + 0.9, gz);
    gate.rotation.y = rot;
    gate.scale.set(1, 0.01, 1);
    push(gate);

    var bar = new THREE.Mesh(geo.slat, mat.gate);
    bar.position.set(gx, TOP_Y + 1.55, gz);
    bar.rotation.y = rot;
    bar.rotation.z = Math.PI / 2;
    bar.scale.set(1, 0.01, 1);
    push(bar);

    // sign on the gate
    var sm = new THREE.MeshBasicMaterial({ map: tex.reg, side: THREE.DoubleSide, transparent: true, opacity: 0.95 });
    sm.__gameOwned = true;
    var sign = new THREE.Mesh(geo.tag, sm);
    sign.position.set(gx, TOP_Y + 1.2, gz);
    sign.rotation.y = rot;
    sign.rotation.x = -0.1;
    sign.scale.setScalar(0.45);
    push(sign);

    // detour route: a line bending around the gate toward the tile centre
    var detour = new THREE.Mesh(geo.line, mat.arrow);
    detour.position.set(tx, TOP_Y + 0.04, tz);
    detour.rotation.x = -Math.PI / 2;
    detour.rotation.y = rot;
    detour.scale.set(1, 1, 1.1);
    push(detour);

    var phase = instant ? 1 : 0;
    return function (dt, t) {
      if (!instant) phase = Math.min(1, phase + dt * 1.0);
      gate.scale.set(1, phase, 1);
      bar.scale.set(1, phase, 1);
      sign.scale.setScalar(0.45 * phase);
      detour.scale.setScalar(phase);
      detour.position.y = TOP_Y + 0.04 + Math.sin(t * 2) * 0.02;
    };
  }

  // end — nothing (clean board)
})();
