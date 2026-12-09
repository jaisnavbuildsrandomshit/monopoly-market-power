/* room.js — a sunny, toy-scale child's bedroom, made entirely in code. */
(function () {
  'use strict';
  const ROOM = window.ROOM = {};
  const WALL = 56, FLOOR = -2.6, HEIGHT = 34;

  function texture(w, h, draw) { return ENGINE.canvasTexture(w, h, draw); }
  function mapped(map, basic) {
    return basic ? new THREE.MeshBasicMaterial({ map: map }) :
      new THREE.MeshToonMaterial({ map: map, gradientMap: ENGINE.toonRamp() });
  }
  function cloud(ctx, x, y, s) {
    ctx.beginPath();
    ctx.moveTo(x - s * 1.05, y + s * 0.24);
    ctx.bezierCurveTo(x - s * 1.2, y - s * 0.18, x - s * 0.75, y - s * 0.42, x - s * 0.51, y - s * 0.32);
    ctx.bezierCurveTo(x - s * 0.35, y - s * 0.94, x + s * 0.18, y - s * 0.89, x + s * 0.38, y - s * 0.43);
    ctx.bezierCurveTo(x + s * 0.78, y - s * 0.67, x + s * 1.15, y - s * 0.25, x + s * 1.02, y + s * 0.18);
    ctx.bezierCurveTo(x + s * 0.74, y + s * 0.42, x - s * 0.64, y + s * 0.39, x - s * 1.05, y + s * 0.24);
    ctx.fill();
  }
  function wallpaper() {
    const t = texture(512, 512, function (c, w, h) {
      c.fillStyle = '#82b9df'; c.fillRect(0, 0, w, h);
      // Alternating large and small flat-bottomed clouds, as in the first room.
      [[65,85,39],[260,55,21],[430,115,39],[155,200,21],
       [335,235,39],[45,315,21],[235,370,39],[430,355,21],
       [95,465,39],[340,470,21]].forEach(function(p) {
        const x = p[0], y = p[1], s = p[2];
        c.fillStyle = '#f5f3df'; c.beginPath();
        c.moveTo(x - s * 1.5, y + s * .45);
        c.quadraticCurveTo(x - s * 1.5, y + s * .18, x - s * .75, y + s * .18);
        c.bezierCurveTo(x - s * .85, y - s * .2, x - s * .55, y - s * .5, x - s * .25, y - s * .43);
        c.bezierCurveTo(x - s * .28, y - s * 1.2, x + s * .62, y - s * 1.18, x + s * .66, y - s * .54);
        c.bezierCurveTo(x + s * 1.25, y - s * .52, x + s * 1.15, y + s * .05, x + s * .94, y + s * .2);
        c.quadraticCurveTo(x + s * 1.5, y + s * .2, x + s * 1.5, y + s * .45);
        c.closePath(); c.fill();
      });
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(4, 1.22);
    return t;
  }
  // Procedural wood floor. Kept alias-free so it stays stable under camera
  // movement at both 1280x720 and 1920x1080:
  //   * no 1-3 px lines (they vanish/reappear between mip levels -> shimmer)
  //   * wide plank bands + broad, soft grain strokes (survive mipmapping)
  //   * LinearMipmapLinear + high anisotropy (grayscale LOD transitions, no pop)
  function flooring() {
    // 6 honey-oak planks per tile, tiled 3 x 3 over the floor: ~6 units a
    // plank, toy-scale against the 26-unit board. Seams are soft 6 px bands
    // (not hairlines) so every mip level keeps them, and the texture uses
    // real trilinear filtering (the old constant was undefined -> GL error,
    // no mip filtering -> the shimmer).
    const PL = 6;
    const t = texture(1024, 1024, function (c, w, h) {
      const pw = w / PL;
      const tones = ['#e3ae6f', '#d9a062', '#e8b77a', '#d39a5c', '#e0aa6a', '#dca466'];
      let seed = 11;
      function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
      for (let i = 0; i < PL; i++) {
        const x = i * pw;
        // two boards per column, joints staggered column to column
        const joint = (0.25 + 0.5 * ((i * 0.37) % 1)) * h;
        [[0, joint], [joint, h - joint]].forEach(function (seg, k) {
          const g = c.createLinearGradient(x, 0, x + pw, 0);
          const base = tones[(i * 2 + k) % tones.length];
          g.addColorStop(0, base); g.addColorStop(0.5, k ? '#e6b475' : '#dca567'); g.addColorStop(1, base);
          c.fillStyle = g; c.fillRect(x, seg[0], pw, seg[1]);
        });
        // grain: broad, low-contrast, wavy strokes
        c.lineCap = 'round';
        for (let j = 0; j < 7; j++) {
          const gx = x + 12 + rnd() * (pw - 24), amp = 6 + rnd() * 12;
          c.strokeStyle = j % 2 ? 'rgba(110,58,20,.09)' : 'rgba(255,236,190,.10)';
          c.lineWidth = 4 + rnd() * 5; c.beginPath(); c.moveTo(gx, 0);
          c.bezierCurveTo(gx + amp, h * 0.33, gx - amp, h * 0.66, gx + amp * 0.3, h); c.stroke();
        }
        // seams: soft dark band + a light lip, wide enough to survive mips
        c.fillStyle = 'rgba(96,52,20,.30)'; c.fillRect(x, 0, 5, h);
        c.fillStyle = 'rgba(255,230,180,.16)'; c.fillRect(x + 5, 0, 3, h);
        c.fillStyle = 'rgba(96,52,20,.26)'; c.fillRect(x, joint - 3, pw, 5);
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 3);
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = (ENGINE.renderer && ENGINE.renderer.capabilities.getMaxAnisotropy()) || 8;
    return t;
  }

  /* ROOM floor self-check (shortcut comment):
     CAUSE: the wood floor is a single 112x112 plane at y = FLOOR (-2.6). The rug
     (FLOOR + 0.035) and the sunlight decal (FLOOR + 0.05) sit coplanar on it, and
     the floor texture used 1-3 px lines. With a 0.08-400 depth range (engine.js,
     untouched) the depth buffer is coarse at distance, so coplanar floor/rug and
     thin sub-pixel grain z-fight and shimmer as the camera moves, worst at 720p.
     FIX: rug + sunlight get polygonOffset (bias toward camera) + renderOrder /
     LessEqualDepth so they always win the depth test without a visible gap; the
     floor texture drops 1-3 px lines for wide plank bands + broad soft grain
     strokes with LinearMipmapLinear + anisotropy 16, stable at both 1280x720 and
      1920x1080. ROOM.build/update API is unchanged; no external assets.
     LIMITATION: depth precision itself is fixed by engine.js near/far (can't edit
     here), so extremely grazing far-away views of the floor can still show faint
     depth noise — the bias/mip changes keep it visually stable in practice. */
  function checks() {
    return texture(512, 512, function (c, w, h) {
      c.fillStyle = '#b77e35'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#e9c87a'; c.lineWidth = 7;
      for (let y = 55; y < h; y += 145) {
        c.beginPath(); c.moveTo(0, y);
        for (let x = 0; x < w; x += 128) c.bezierCurveTo(x + 30, y - 65, x + 98, y + 65, x + 128, y);
        c.stroke();
      }
      c.fillStyle = '#8e4c2a'; c.fillRect(0, 10, w, 17); c.fillRect(0, h - 27, w, 17);
    });
  }
  function artwork() {
    return texture(512, 512, function (c, w, h) {
      c.fillStyle = '#fff5dc'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#8acceb'; c.fillRect(20, 20, w - 40, h - 40);
      c.fillStyle = '#fff'; cloud(c, 100, 105, 34); cloud(c, 410, 170, 30);
      c.fillStyle = '#f5c84c'; c.beginPath(); c.arc(410, 80, 35, 0, 7); c.fill();
      c.fillStyle = '#e84d45'; c.beginPath(); c.moveTo(255, 65); c.quadraticCurveTo(338, 148, 312, 326); c.lineTo(200, 326); c.quadraticCurveTo(174, 148, 255, 65); c.fill();
      c.fillStyle = '#f9eed7'; c.beginPath(); c.arc(255, 197, 37, 0, 7); c.fill();
      c.fillStyle = '#325fac'; c.beginPath(); c.moveTo(200, 270); c.lineTo(155, 350); c.lineTo(207, 330); c.lineTo(305, 330); c.lineTo(357, 350); c.lineTo(312, 270); c.fill();
      c.fillStyle = '#ffbc48'; c.beginPath(); c.moveTo(220, 331); c.lineTo(255, 440); c.lineTo(290, 331); c.fill();
    });
  }
  function sky() {
    return texture(512, 512, function (c, w, h) {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#69b6e5'); g.addColorStop(1, '#c9e9f1');
      c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = '#f9fbf3';
      cloud(c, 160, 95, 48);
      c.fillStyle = '#9bca67'; c.fillRect(0, 295, w, 217);
      c.fillStyle = '#72b74b'; c.beginPath(); c.ellipse(260, 375, 360, 90, 0, 0, Math.PI * 2); c.fill();
      [[70, 265, 1], [402, 270, .8]].forEach(function (p) {
        c.fillStyle = '#926b40'; c.fillRect(p[0] - 10 * p[2], p[1] - 40, 20 * p[2], 125);
        c.fillStyle = '#4d9b43'; c.beginPath(); c.ellipse(p[0], p[1] - 55, 70 * p[2], 76 * p[2], 0, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#70b955'; c.beginPath(); c.ellipse(p[0] - 20, p[1] - 75, 40 * p[2], 42 * p[2], 0, 0, Math.PI * 2); c.fill();
      });
    });
  }
  function chestLabel() {
    return texture(512, 256, function (c, w, h) {
      c.fillStyle = '#d89c54'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#d94a40'; c.fillRect(60, 125, 125, 55);
      c.fillStyle = '#f6d25c'; c.fillRect(90, 88, 65, 42);
      c.fillStyle = '#325eb2'; [85, 165].forEach(function(x) { c.beginPath(); c.arc(x, 185, 20, 0, 7); c.fill(); });
      c.fillStyle = '#68a857'; c.beginPath(); c.arc(295, 135, 48, 0, 7); c.fill();
      c.fillStyle = '#f7d660'; c.beginPath(); c.moveTo(390, 175); c.lineTo(430, 65); c.lineTo(470, 175); c.closePath(); c.fill();
    });
  }
  ROOM.build = function (scene, WORLD) {
    if (ROOM.root) {
      if (ROOM.root.parent) ROOM.root.parent.remove(ROOM.root);
      const geometries = new Set(), materials = new Set(), textures = new Set();
      ROOM.root.traverse(function (o) {
        if (o.geometry) geometries.add(o.geometry);
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) {
          materials.add(m); if (m.map) textures.add(m.map);
        });
      });
      geometries.forEach(function (g) { g.dispose(); });
      materials.forEach(function (m) { m.dispose(); });
      textures.forEach(function (t) { t.dispose(); });
    }
    const root = new THREE.Group(); root.name = 'room'; scene.add(root);
    ROOM.root = root; ROOM.walls = WALL;
    const m = {
      wall: mapped(wallpaper()), floor: mapped(flooring()), quilt: mapped(checks()),
      art: mapped(artwork()), sky: mapped(sky()), label: mapped(chestLabel()),
      white: ENGINE.toon(0xfff9e9), ceiling: mapped(texture(128, 128, function(c, w, h) {
        const g = c.createRadialGradient(w * .34, h * .3, 0, w * .5, h * .5, w * .78);
        g.addColorStop(0, '#fff8dc'); g.addColorStop(1, '#e9d5b8');
        c.fillStyle = g; c.fillRect(0, 0, w, h);
      })),
      oak: ENGINE.toon(0xc89152), darkOak: ENGINE.toon(0xa66d35),
      red: ENGINE.toon(0xd94a3a), blue: ENGINE.toon(0x3475ba),
      yellow: ENGINE.toon(0xf3c451), green: ENGINE.toon(0x6aaa68),
      navy: ENGINE.toon(0x244f82), cork: ENGINE.toon(0xb9804c),
      curtain: ENGINE.toon(0xf6e6c7),
      rug: mapped(texture(512, 512, function(c, w, h) {
        c.clearRect(0, 0, w, h);
        c.fillStyle = '#518ac1'; c.beginPath(); c.ellipse(w / 2, h / 2, 250, 250, 0, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#a8d5e7'; c.lineWidth = 12;
        c.beginPath(); c.ellipse(w / 2, h / 2, 229, 229, 0, 0, Math.PI * 2); c.stroke();
        for (let i = 0; i < 1800; i++) {
          c.fillStyle = i % 2 ? 'rgba(255,255,255,.045)' : 'rgba(30,50,45,.035)';
          const x = (i * 149) % w, y = (i * 263) % h;
          if ((x - 256) * (x - 256) + (y - 256) * (y - 256) < 240 * 240) c.fillRect(x, y, 2, 2);
        }
      }))
    };
    m.rug.transparent = true; m.rug.alphaTest = .5;
    // Rug lies coplanar on the floor. Bias it a hair toward the camera so it
    // always wins the depth test over the floor (no visible gap, no z-fight).
    m.rug.polygonOffset = true; m.rug.polygonOffsetFactor = -1; m.rug.polygonOffsetUnits = -2;
    // Soft material fill keeps floor colors legible in the presentation's darker moods
    // without replacing their lighting or baking a dark shadow into the textures.
    [m.floor, m.rug].forEach(function (mat) {
      mat.emissive.setHex(0xffffff);
      mat.emissiveMap = mat.map;
      mat.emissiveIntensity = 0.2;
    });
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const planeGeo = new THREE.PlaneGeometry(1, 1);
    function box(parent, mat, x, y, z, w, h, d, shadow) {
      const mesh = new THREE.Mesh(boxGeo, mat);
      mesh.scale.set(w, h, d);
      mesh.position.set(x, y, z); mesh.castShadow = !!shadow; mesh.receiveShadow = !!shadow; parent.add(mesh); return mesh;
    }
    function plane(parent, mat, x, y, z, w, h, ry) {
      const mesh = new THREE.Mesh(planeGeo, mat);
      mesh.scale.set(w, h, 1);
      mesh.position.set(x, y, z); mesh.rotation.y = ry || 0; parent.add(mesh); return mesh;
    }
    const floor = plane(root, m.floor, 0, FLOOR, 0, WALL * 2, WALL * 2);
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
    const ceiling = plane(root, m.ceiling, 0, FLOOR + HEIGHT, 0, WALL * 2, WALL * 2);
    ceiling.rotation.x = Math.PI / 2;
    [{x:0,z:-WALL,r:0},{x:0,z:WALL,r:Math.PI},
     {x:-WALL,z:0,r:Math.PI/2},{x:WALL,z:0,r:-Math.PI/2}].forEach(function (s) {
      plane(root, m.wall, s.x, FLOOR + HEIGHT / 2, s.z, WALL * 2, HEIGHT, s.r);
      // Lower panel and chair rail project in front of the wallpaper.
      const panel = box(root, m.white, s.x, FLOOR + 3.25, s.z, WALL * 2, 6.5, 0.16); panel.rotation.y = s.r;
      const rail = box(root, m.white, s.x, FLOOR + 6.5, s.z, WALL * 2, .45, .45); rail.rotation.y = s.r;
      const b = box(root, m.white, s.x, FLOOR + 0.55, s.z, WALL * 2, 1.1, 0.4); b.rotation.y = s.r;
      const crown = box(root, m.white, s.x, FLOOR + HEIGHT - 0.24, s.z, WALL * 2, 0.48, 0.35); crown.rotation.y = s.r;
    });
    // WORLD owns the 64-by-64 tabletop; skirt follows its perimeter.
    const deskY = WORLD && WORLD.dims && typeof WORLD.dims.deskY === 'number' ? WORLD.dims.deskY : -0.9;
    // Stop legs and skirt just under the tabletop: a top face exactly coplanar
    // with the desk plane z-fights and shimmers along the desk's far edge.
    const legH = Math.max(0.01, deskY - FLOOR - 0.06);
    [-24, 24].forEach(function (x) { [-24, 24].forEach(function (z) {
      box(root, m.darkOak, x, FLOOR + legH / 2, z, 3, legH, 3, true);
    }); });
    [-31.5, 31.5].forEach(function (p) {
      box(root, m.oak, 0, FLOOR + legH / 2, p, 64, legH, 1);
      box(root, m.oak, p, FLOOR + legH / 2, 0, 1, legH, 62);
    });
    // Window and white trim on the far wall; no light object competes with the lighting rig.
    const win = new THREE.Group(); win.position.set(-17, FLOOR + 20, -WALL + 0.25); root.add(win);
    plane(win, m.sky, 0, 0, 0, 19, 20);
    [-10, 10].forEach(function (x) { box(win, m.white, x, 0, 0.12, 1, 22, 0.6); });
    [-10.5, 10.5].forEach(function (y) { box(win, m.white, 0, y, 0.12, 21, 1, 0.6); });
    box(win, m.white, 0, 0, 0.18, 0.65, 20, 0.5);
    box(win, m.white, 0, 0, 0.18, 19, 0.65, 0.5);
    box(win, m.white, 0, -11, 0.7, 22, 0.8, 2);
    // Partly raised Venetian blind, as in the original bedroom still.
    for (let y = 1; y <= 9; y += 1.15) box(win, m.curtain, 0, y, .56, 18.5, .34, .38);
    box(win, m.curtain, 0, .3, .56, 18.5, .65, .38);
    // Sunlit patch just inside the window, on the floor.
    const sunlight = ENGINE.flat(0xffe4a6, {transparent:true, opacity:0.24, side:THREE.DoubleSide});
    sunlight.depthWrite = false;
    // Decal on the coplanar floor: pull a hair toward camera and accept
    // equal-depth fragments so the sunlit patch never flickers in/out.
    sunlight.polygonOffset = true; sunlight.polygonOffsetFactor = -1; sunlight.polygonOffsetUnits = -2;
    sunlight.depthFunc = THREE.LessEqualDepth;
    const patch = plane(root, sunlight, -17, FLOOR + 0.05, -40, 20, 18);
    patch.rotation.x = -Math.PI / 2; patch.rotation.z = -0.15;
    // Rug extends beyond the table on all sides.
    const rug = plane(root, m.rug, 0, FLOOR + 0.035, 0, 93, 76);
    rug.rotation.x = -Math.PI / 2; rug.receiveShadow = true; rug.renderOrder = 1;
    // Bed along the left wall.
    const bed = new THREE.Group(); bed.position.set(-46, FLOOR, 9); root.add(bed);
    box(bed, m.darkOak, 0, 2, 0, 15, 2, 29, true);
    box(bed, m.oak, 0, 3.3, -14.5, 15.8, 6.6, 1.4, true);
    const arch = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), m.oak);
    arch.scale.set(7.9, 2.5, .7); arch.position.set(0, 6.6, -14.5); arch.castShadow = true; bed.add(arch);
    box(bed, m.oak, 0, 2.7, 14.5, 15.8, 5.4, 1.4, true);
    // Rounded finials and spindles suggest the carved wooden bed.
    [-14.5, 14.5].forEach(function(z) {
      [-7.2, 7.2].forEach(function(x) {
        box(bed, m.darkOak, x, 4.1, z, 1.1, 8.2, 1.1);
        const finial = new THREE.Mesh(new THREE.SphereGeometry(.85, 12, 8), m.oak);
        finial.position.set(x, 8.4, z); bed.add(finial);
      });
      [-4.5, -1.5, 1.5, 4.5].forEach(function(x) {
        const spindle = new THREE.Mesh(new THREE.CylinderGeometry(.3, .42, 3, 8), m.darkOak);
        spindle.position.set(x, 6.6, z); bed.add(spindle);
      });
    });
    box(bed, m.white, 0, 3.5, 0, 14, 1.4, 27, true);
    box(bed, m.blue, 0, 4.35, 3, 14.1, 0.8, 20, true);
    const quilt = plane(bed, m.quilt, 0, 4.77, 3, 14.1, 20);
    quilt.rotation.x = -Math.PI / 2;
    [-3.3, 3.3].forEach(function (x) { box(bed, m.white, x, 4.65, -9.4, 5.7, 1.3, 4.5); });
    box(bed, m.yellow, -2, 5.5, 3, 2, 2, 2);
    const block = box(bed, m.blue, 1, 5.5, 4, 2, 2, 2); block.rotation.y = 0.25;
    // Toy chest faces the board; the label is a painted canvas, not a network font.
    const chest = new THREE.Group(); chest.position.set(-14, FLOOR, -49); chest.scale.setScalar(1.13); root.add(chest);
    box(chest, m.oak, 0, 3.2, 0, 15, 6.4, 8, true);
    box(chest, m.blue, 0, 6.45, 0, 13.8, 0.2, 7);
    const hinge = new THREE.Group(); hinge.position.set(0, 6.5, -4); hinge.rotation.x = -.6; chest.add(hinge);
    box(hinge, m.darkOak, 0, .3, 3.9, 15.8, .6, 8.3, true);
    plane(chest, m.label, 0, 3.2, 4.02, 12, 4.8);
    // Chunky corner straps and a latch give the painted chest a toy-box finish.
    [-6.8, 6.8].forEach(function(x) {
      box(chest, m.darkOak, x, 3.2, 4.12, .45, 6.2, .22);
      box(hinge, m.oak, x, .64, 3.9, .5, .12, 8);
    });
    box(chest, m.yellow, 0, 6.05, 4.18, 1.3, .65, .28);
    // Red desk against right wall; drawer fronts face inward.
    const desk = new THREE.Group(); desk.position.set(48, FLOOR, 8); desk.rotation.y = -Math.PI / 2; desk.scale.setScalar(1.1); root.add(desk);
    box(desk, m.red, 0, 8, 0, 20, 1.2, 9, true);
    [-7, 7].forEach(function(x) { box(desk, m.red, x, 3.7, 0, 5, 7.4, 8, true); });
    [2, 4.3, 6.6].forEach(function(y) { [-7, 7].forEach(function(x) {
      box(desk, m.darkOak, x, y, 4.06, 4.2, 1.8, .12);
      box(desk, m.yellow, x, y, 4.2, .9, .25, .2);
    }); });
    const paper = box(desk, m.white, -4.6, 8.66, 0, 5.4, .07, 3.4);
    paper.rotation.y = .18;
    const paper2 = box(desk, m.white, -3.6, 8.75, .5, 4.4, .06, 2.9);
    paper2.rotation.y = -.15;
    // Corkboard, pinned drawings, and a stack of books tell a small story.
    const board = new THREE.Group(); board.position.set(54.9, FLOOR + 18, 8); board.rotation.y = -Math.PI / 2; root.add(board);
    box(board, m.darkOak, 0, 0, 0, 15, 9, .55);
    box(board, m.cork, 0, 0, .32, 14, 8, .12);
    [[-4, 1.1, -.12], [0, -.5, .14], [4, .8, -.08]].forEach(function(p, i) {
      const note = box(board, i === 1 ? m.yellow : m.white, p[0], p[1], .45, 3.5, 3.8, .1);
      note.rotation.z = p[2];
      box(board, m.red, p[0], p[1] + 1.6, .53, .3, .3, .12);
    });
    // Yellow chair in front of the desk, kept outside the tabletop footprint.
    const chair = new THREE.Group(); chair.position.set(39, FLOOR, 5); chair.scale.setScalar(1.1); root.add(chair);
    box(chair, m.yellow, 0, 4, 0, 6, .8, 6);
    [-2.4, 2.4].forEach(function(x) { [-2.4, 2.4].forEach(function(z) {
      box(chair, m.yellow, x, 2, z, .65, 4, .65);
    }); });
    box(chair, m.yellow, -2.7, 7, 0, .7, 6, 6);
    // Adjustable-looking red desk lamp.
    const dl = new THREE.Group(); dl.position.set(0, 8.7, -1); desk.add(dl);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.5, .5, 12), m.red); dl.add(base);
    const arm = box(dl, m.red, 0, 2.6, 0, .45, 5, .45); arm.rotation.z = -.3;
    const shade2 = new THREE.Mesh(new THREE.CylinderGeometry(.4, 1.6, 1.7, 12), m.red);
    shade2.position.set(1.1, 5, 0); shade2.rotation.z = -.35; dl.add(shade2);
    // Bedside lamp with a warm, tapered shade.
    const lamp = new THREE.Group(); lamp.position.set(-38, FLOOR, -11); root.add(lamp);
    box(lamp, m.oak, 0, 3, 0, 7, 6, 7, true);
    box(lamp, m.darkOak, 0, 4.1, 3.56, 5.8, 2.2, .15);
    box(lamp, m.yellow, 0, 4.1, 3.7, .75, .35, .2);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1, 3.5, 10), m.red); stem.position.y = 7.8; lamp.add(stem);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.6, 3, 16), m.white); shade.position.y = 10.7; lamp.add(shade);
    // White painted dresser, kept at the perimeter outside the play surface.
    const dresser = new THREE.Group(); dresser.position.set(-25, FLOOR, 51); dresser.rotation.y = Math.PI; root.add(dresser);
    box(dresser, m.white, 0, 5, 0, 17, 10, 8, true);
    box(dresser, m.white, 0, 10.25, 0, 18, .5, 8.8);
    [2, 5, 8].forEach(function(y) {
      box(dresser, m.curtain, 0, y, 4.12, 15.4, 2.45, .22);
      [-4, 4].forEach(function(x) { box(dresser, m.yellow, x, y, 4.29, .75, .4, .25); });
    });
    // Framed rocket art on two walls.
    function frame(x, y, z, ry) {
      const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; root.add(g);
      box(g, m.yellow, 0, 0, 0, 9, 11, 0.5);
      plane(g, m.art, 0, 0, 0.26, 8, 10);
    }
    frame(13, FLOOR + 19, -WALL + 0.3, 0);
    frame(-WALL + 0.3, FLOOR + 19, 8, Math.PI / 2);
    // Bookshelf on the far wall: deep sides, books and chunky toy silhouettes.
    const shelf = new THREE.Group(); shelf.position.set(37, FLOOR, -52); root.add(shelf);
    box(shelf, m.darkOak, 0, 10, -2.65, 16.4, 20, .7);
    [-8.6, 8.6].forEach(function(x) { box(shelf, m.oak, x, 10, 0, .8, 20, 6); });
    [0.5, 6.7, 13, 19.5].forEach(function(y) { box(shelf, m.oak, 0, y, .35, 16.4, .7, 5.3); });
    const bookColors = [m.red, m.blue, m.yellow, m.green, m.white, m.navy];
    for (let i = 0; i < 9; i++) {
      const height = 4.6 + (i % 3) * .4, angle = i === 8 ? -.16 : 0;
      // Rest even the tilted book on the lower plank, with room for its neighbor.
      const bottomExtent = (height * Math.cos(angle) + .8 * Math.abs(Math.sin(angle))) / 2;
      box(shelf, bookColors[i % bookColors.length], -7.2 + i * 1.05 + (i === 8 ? .35 : 0),
        .85 + bottomExtent, 1, .8, height, 2.3).rotation.z = angle;
      if (i < 8) {
        [2.1, 4.3].forEach(function(y) {
          box(shelf, m.yellow, -7.2 + i * 1.05, y, 2.18, .55, .12, .08);
        });
      }
    }
    // Rocket and a little block robot are recognisable even in silhouette.
    box(shelf, m.blue, -4.5, 9.4, .7, 2.4, 4.4, 2);
    const rocket = new THREE.Mesh(new THREE.ConeGeometry(1.5, 1.2, 8), m.red);
    rocket.position.set(-4.5, 12, .7); shelf.add(rocket);
    const porthole = new THREE.Mesh(new THREE.CylinderGeometry(.48, .48, .12, 12), m.yellow);
    porthole.rotation.x = Math.PI / 2; porthole.position.set(-4.5, 9.8, 1.76); shelf.add(porthole);
    [-1, 1].forEach(function(side) {
      const fin = box(shelf, m.red, -4.5 + side * 1.35, 8.1, .7, .55, 1.5, 1.6);
      fin.rotation.z = side * .25;
    });
    box(shelf, m.green, 3.7, 9.4, .7, 3.3, 3.9, 2);
    box(shelf, m.green, 3.7, 11.85, .7, 2.4, 1.5, 1.8);
    [-.55, .55].forEach(function(x) { box(shelf, m.white, 3.7 + x, 11.85, 1.65, .35, .35, .15); });
    box(shelf, m.yellow, 3.7, 9.5, 1.76, 1.4, .85, .15);
    [-1, 1].forEach(function(side) {
      box(shelf, m.green, 3.7 + side * 2, 9.3, .7, .65, 2.7, 1.4);
    });
    // An extra row of toy boxes and books breaks up the straight shelf line.
    for (let i = 0; i < 6; i++) box(shelf, bookColors[(i + 2) % 6], -6.6 + i * 2.55, 15.35, .4, 2, 4, 2.4);
    // Low floor toys remain outside the tabletop footprint.
    const toy1 = box(root, m.red, 35, FLOOR + 1, -28, 2, 2, 2); toy1.rotation.y = .25;
    const toy2 = box(root, m.yellow, -35, FLOOR + .8, 25, 1.6, 1.6, 1.6); toy2.rotation.y = -.3;
    // Second window and horizontal white blinds, on the adjacent wall.
    const blind = new THREE.Group(); blind.position.set(20, FLOOR + 20, WALL - .25); blind.rotation.y = Math.PI; root.add(blind);
    plane(blind, m.sky, 0, 0, 0, 16, 18);
    [-8.5, 8.5].forEach(function(x) { box(blind, m.white, x, 0, .2, .8, 19.5, .6); });
    [-9.5, 9.5].forEach(function(y) { box(blind, m.white, 0, y, .2, 18, .8, .6); });
    for (let y = -8; y <= 8; y += 1.15) box(blind, m.white, 0, y, .3, 16, .35, .5);
    // A few larger, readable details make the room feel played-in without
    // putting anything on the game table. Reuse primitives so the batch below
    // can instance the repeated pieces.
    const roundGeo = new THREE.SphereGeometry(1, 16, 10);
    const wheelGeo = new THREE.CylinderGeometry(1, 1, 1, 12);
    function round(parent, mat, x, y, z, sx, sy, sz) {
      const mesh = new THREE.Mesh(roundGeo, mat);
      mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz); parent.add(mesh);
      return mesh;
    }
    function wheel(parent, x, y, z, radius) {
      const mesh = new THREE.Mesh(wheelGeo, m.navy);
      mesh.position.set(x, y, z); mesh.rotation.x = Math.PI / 2;
      mesh.scale.set(radius, .36, radius); parent.add(mesh);
      const hub = new THREE.Mesh(wheelGeo, m.yellow);
      hub.position.set(x, y, z + (z > 0 ? .2 : -.2));
      hub.rotation.x = Math.PI / 2; hub.scale.set(radius * .38, .08, radius * .38); parent.add(hub);
    }
    // Wooden pull-along train on the dresser: three cars and bright wheels.
    const train = new THREE.Group(); train.position.set(-1, 10.55, 0); dresser.add(train);
    box(train, m.red, -4.4, .9, 0, 3.1, 1.1, 1.8);
    box(train, m.blue, -4.9, 1.8, 0, 1.25, 1.4, 1.65);
    box(train, m.yellow, -3.6, 1.65, 0, .45, 1.2, .45);
    box(train, m.green, -.5, .9, 0, 2.6, 1.1, 1.8);
    box(train, m.blue, 3, .9, 0, 2.6, 1.1, 1.8);
    [-4.4, -.5, 3].forEach(function(x) {
      [-.85, .85].forEach(function(dx) {
        [-1, 1].forEach(function(z) { wheel(train, x + dx, .45, z, .45); });
      });
    });
    [-2.45, 1.25].forEach(function(x) { box(train, m.darkOak, x, .65, 0, .8, .18, .3); });
    // Illustrated alphabet faces on the two existing loose blocks.
    function letterTile(letter, color) {
      return mapped(texture(128, 128, function(c, w, h) {
        c.fillStyle = color; c.fillRect(0, 0, w, h);
        c.strokeStyle = '#fff4cf'; c.lineWidth = 9; c.strokeRect(12, 12, 104, 104);
        c.fillStyle = '#fff4cf'; c.font = 'bold 76px sans-serif';
        c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(letter, 64, 68);
      }));
    }
    const letterA = letterTile('A', '#d94a3a'), letterB = letterTile('B', '#e3ad36');
    // Keep the faces under root: their block meshes are replaced by instances.
    plane(root, letterA, 35 + Math.sin(.25) * 1.02,
      FLOOR + 1, -28 + Math.cos(.25) * 1.02, 1.64, 1.64, .25);
    plane(root, letterB, -35 + Math.sin(-.3) * .816,
      FLOOR + .8, 25 + Math.cos(-.3) * .816, 1.312, 1.312, -.3);
    // Striped play ball: broad colored bands are geometry, not fine lines.
    const ball = new THREE.Group(); ball.position.set(36, FLOOR + 1.5, -35); root.add(ball);
    round(ball, m.yellow, 0, 0, 0, 1.5, 1.5, 1.5);
    const band = new THREE.Mesh(new THREE.SphereGeometry(1.54, 24, 12, 0, Math.PI * 2, 1.15, .84), m.blue);
    band.rotation.z = .55; ball.add(band);
    // A friendly clock and stacked picture books on the bedside table.
    box(lamp, m.blue, -1.8, 6.25, -.3, 2.6, .35, 1.8);
    box(lamp, m.red, -1.7, 6.58, -.3, 2.4, .28, 1.7);
    const clock = new THREE.Group(); clock.position.set(1.6, 7.35, 1.2); lamp.add(clock);
    round(clock, m.blue, 0, 0, 0, 1.05, 1.05, .34);
    round(clock, m.white, 0, 0, .31, .82, .82, .09);
    box(clock, m.navy, 0, .19, .42, .09, .45, .08);
    const hand = box(clock, m.navy, .19, -.04, .43, .42, .09, .08); hand.rotation.z = -.4;
    // Pencil cup and chunky crayons on the desk, safely behind its front edge.
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(.85, .7, 1.7, 12), m.blue);
    cup.position.set(5.5, 9.5, -1.2); desk.add(cup);
    [m.red, m.yellow, m.green].forEach(function(mat, i) {
      const pencil = box(desk, mat, 5.05 + i * .43, 10.85, -1.2, .22, 2.2, .22);
      pencil.rotation.z = (i - 1) * .12;
    });
    // Small painted trim blocks articulate the lower wall like real paneling.
    // The front surfaces stand proud of the wall, never coplanar with it.
    [-1, 1].forEach(function(side) {
      for (let p = -44; p <= 44; p += 11) {
        box(root, m.white, p, FLOOR + 3.3, side * (WALL - .19), .3, 4.8, .3);
        box(root, m.white, side * (WALL - .19), FLOOR + 3.3, p, .3, 4.8, .3);
      }
    });
    // Static furniture is instanced by shared geometry/material. This preserves the
    // individual transforms while keeping the bedroom inexpensive to render.
    root.updateMatrixWorld(true);
    const batches = new Map();
    root.traverse(function(obj) {
      if (!obj.isMesh || Array.isArray(obj.material)) return;
      let byMat = batches.get(obj.geometry);
      if (!byMat) { byMat = new Map(); batches.set(obj.geometry, byMat); }
      if (!byMat.has(obj.material)) byMat.set(obj.material, []);
      byMat.get(obj.material).push(obj);
    });
    const inverseRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
    batches.forEach(function(byMat, geometry) {
      byMat.forEach(function(meshes, material) {
        if (meshes.length < 2) return;
        const inst = new THREE.InstancedMesh(geometry, material, meshes.length);
        const matrix = new THREE.Matrix4();
        meshes.forEach(function(obj, i) {
          matrix.multiplyMatrices(inverseRoot, obj.matrixWorld);
          inst.setMatrixAt(i, matrix);
          inst.castShadow = inst.castShadow || obj.castShadow;
          inst.receiveShadow = inst.receiveShadow || obj.receiveShadow;
          obj.parent.remove(obj);
        });
        inst.instanceMatrix.needsUpdate = true;
        root.add(inst);
      });
    });
    return { group: root, update: function () {} };
  };
})();
