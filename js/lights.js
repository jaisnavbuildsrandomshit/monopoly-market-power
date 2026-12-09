/* Sunny bedroom lighting. Intensities are deliberately restrained for paper;
   the engine's directional key is reused as the only shadow caster. */
(function () {
  'use strict';

  // he: hemisphere, ki: window key, si: overhead bounce, ri: rim,
  // fi: fill, li: bedside lamp, pi: focused spot (point/spot use inverse square).
  /* Toy-photography rig: one warm window sun does the modelling and throws
     the soft shadows; a cool sky hemisphere and a weak camera-side fill keep
     the shadow side blue-ish and open; a cool rim separates pieces from the
     board. Ambient is kept low enough that contact shadows read. */
  const P = {
    dawn:      { sky: 0xe0e4f2, ground: 0x8a6a4a, key: 0xffd0a6, sun: 0xfff0e0, rim: 0xbcd8ff, fill: 0xdde8ff, pool: 0xffe2b7, bg: 0xd2e3ef, he: 0.98, ki: 2.05, si: 0.16, ri: 0.50, fi: 0.36, li: 34, pi: 10, exposure: 1.00, beam: 0.030, dust: 0.28, confetti: 0 },
    day:       { sky: 0xe8eef6, ground: 0x8e6842, key: 0xffdcae, sun: 0xfff6e8, rim: 0xc4e0ff, fill: 0xe6efff, pool: 0xffe3ba, bg: 0xcfe6f6, he: 1.02, ki: 2.35, si: 0.20, ri: 0.45, fi: 0.38, li: 14, pi: 10, exposure: 1.00, beam: 0.034, dust: 0.32, confetti: 0 },
    spotlight: { sky: 0xe4eaf4, ground: 0x8c6645, key: 0xffd49c, sun: 0xf3f6ff, rim: 0xc0dcff, fill: 0xe4ecff, pool: 0xffd9a8, bg: 0xc9e1f2, he: 0.94, ki: 2.20, si: 0.17, ri: 0.52, fi: 0.34, li: 20, pi: 30, exposure: 1.00, beam: 0.040, dust: 0.32, confetti: 0 },
    gold:      { sky: 0xf0e6dc, ground: 0x8e5f38, key: 0xffb868, sun: 0xffe2b8, rim: 0xffd0b0, fill: 0xf0e2d8, pool: 0xffcc86, bg: 0xf0dcc2, he: 0.92, ki: 2.45, si: 0.16, ri: 0.55, fi: 0.32, li: 26, pi: 14, exposure: 1.00, beam: 0.048, dust: 0.42, confetti: 0 },
    night:     { sky: 0xa8bfe6, ground: 0x6e5442, key: 0xb9cdf0, sun: 0xcfe0ff, rim: 0x94bcff, fill: 0xffdcb8, pool: 0xffdbac, bg: 0xa4bad3, he: 0.86, ki: 1.15, si: 0.18, ri: 0.58, fi: 0.34, li: 95, pi: 16, exposure: 1.03, beam: 0.012, dust: 0.14, confetti: 0 },
    finale:    { sky: 0xe8eef6, ground: 0x8e6842, key: 0xffd79e, sun: 0xfff4df, rim: 0xc8e2ff, fill: 0xeef2ff, pool: 0xffdcac, bg: 0xd2e8f6, he: 1.04, ki: 2.40, si: 0.22, ri: 0.48, fi: 0.40, li: 18, pi: 14, exposure: 1.00, beam: 0.040, dust: 0.40, confetti: 1 },
    boardtop:  { sky: 0xe2f0ff, ground: 0x8a6a4a, key: 0xffe6c8, sun: 0xffffff, rim: 0xd4e9ff, fill: 0xf4f6ff, pool: 0xffe5c4, bg: 0xd1e6f3, he: 1.15, ki: 1.85, si: 0.34, ri: 0.30, fi: 0.50, li: 12, pi: 0, exposure: 0.98, beam: 0.010, dust: 0.10, confetti: 0 }
  };
  const names = Object.keys(P);
  const colors = ['sky', 'ground', 'key', 'sun', 'rim', 'fill', 'pool', 'bg'];
  const numbers = ['he', 'ki', 'si', 'ri', 'fi', 'li', 'pi', 'exposure', 'beam', 'dust', 'confetti'];

  function state(name) {
    const p = P[name], s = {};
    for (let i = 0; i < colors.length; i++) s[colors[i]] = new THREE.Color(p[colors[i]]);
    for (let i = 0; i < numbers.length; i++) s[numbers[i]] = p[numbers[i]];
    return s;
  }
  function copy(to, from) {
    for (let i = 0; i < colors.length; i++) to[colors[i]].copy(from[colors[i]]);
    for (let i = 0; i < numbers.length; i++) to[numbers[i]] = from[numbers[i]];
  }
  function interpolate(out, a, b, k) {
    for (let i = 0; i < colors.length; i++) {
      const key = colors[i];
      out[key].copy(a[key]).lerp(b[key], k);
    }
    for (let i = 0; i < numbers.length; i++) {
      const key = numbers[i];
      out[key] = a[key] + (b[key] - a[key]) * k;
    }
  }

  window.LIGHTS = {
    build: function (scene, camera, world) {
      const old = ENGINE.lights || {};
      const top = world.const && world.const.TOP_Y !== undefined ? world.const.TOP_Y : 0.55;
      const hemi = old.hemi || new THREE.HemisphereLight();
      const key = old.key || new THREE.DirectionalLight();
      const rim = old.rim || new THREE.DirectionalLight();
      const sun = old.sun || new THREE.DirectionalLight();
      const fill = old.fill || new THREE.DirectionalLight();
      const pool = old.pool || new THREE.SpotLight(0xffd9a8, 0, 0, 0.27, 0.85, 2);
      const lamp = new THREE.PointLight(0xffc990, 0, 34, 2);
      // Broad, shadowless center pool fills the paper without a hard spotlight edge.
      const boardPool = new THREE.SpotLight(0xffebd0, 0, 38, 0.78, 1, 2);
      [hemi, key, rim, sun, fill, pool, lamp, boardPool].forEach(function (light) {
        if (!light.parent) scene.add(light);
      });
      if (!key.target.parent) scene.add(key.target);
      if (!pool.target.parent) scene.add(pool.target);
      scene.add(boardPool.target);
      /* Afternoon sun through the back window, cheated ~8 deg higher than
         the window centre so token shadows are long and soft but not
         stretched across the whole board. The shadow frustum hugs the desk
         (board + its surroundings) for crisp contact shadows: ~0.022 u/texel. */
      key.position.set(-19, 26, -52);
      key.target.position.set(0, 0, 0);
      key.castShadow = true;
      key.shadow.mapSize.set(2048, 2048);
      key.shadow.camera.near = 20;
      key.shadow.camera.far = 100;
      key.shadow.camera.left = key.shadow.camera.bottom = -23;
      key.shadow.camera.right = key.shadow.camera.top = 23;
      key.shadow.camera.updateProjectionMatrix();
      key.shadow.bias = -0.0004;
      key.shadow.normalBias = 0.025;
      key.shadow.radius = 3;
      rim.position.set(16, 12, -22);
      sun.position.set(0, 30, 3);
      fill.position.set(8, 12, 24);
      lamp.position.set(-38, 8.1, -11);
      boardPool.position.set(0, 12, 0);
      boardPool.target.position.set(0, top, 0);
      rim.castShadow = sun.castShadow = fill.castShadow = pool.castShadow = lamp.castShadow = boardPool.castShadow = false;
      ENGINE.lights = { hemi: hemi, key: key, sun: sun, rim: rim, fill: fill, pool: pool };
      ENGINE.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      ENGINE.renderer.shadowMap.enabled = true;
      scene.fog = new THREE.FogExp2(0xc7e4f7, 0.004);
      if (!(scene.background && scene.background.isColor)) scene.background = new THREE.Color();

      // A single softly faded, angled shaft; motes live inside its local volume.
      const beamTex = ENGINE.canvasTexture(16, 128, function (ctx, w, h) {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(0.35, 'rgba(255,255,255,0.7)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      });
      const beamMat = new THREE.MeshBasicMaterial({ color: 0xffdfb1, map: beamTex, transparent: true,
        opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
      const shaft = new THREE.Group();
      // Align the tapered shaft with the same window-to-board direction as the key.
      const windowPoint = new THREE.Vector3(-17, 17.4, -55.75);
      const boardPoint = new THREE.Vector3(0, top, 0);
      const shaftAxis = windowPoint.clone().sub(boardPoint);
      shaft.position.copy(windowPoint).add(boardPoint).multiplyScalar(0.5);
      shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), shaftAxis.clone().normalize());
      scene.add(shaft);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 5.0, shaftAxis.length(), 12, 1, true), beamMat);
      shaft.add(beam);

      // A feathered floor bounce around the bedside lamp, above the rug.
      const lampGlowTex = ENGINE.canvasTexture(128, 128, function (ctx) {
        const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
        g.addColorStop(0, 'rgba(255,202,128,0.8)');
        g.addColorStop(0.45, 'rgba(255,197,118,0.25)');
        g.addColorStop(1, 'rgba(255,197,118,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
      });
      const lampGlowMat = new THREE.MeshBasicMaterial({ map: lampGlowTex, transparent: true,
        opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
      const lampGlow = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), lampGlowMat);
      lampGlow.rotation.x = -Math.PI / 2;
      lampGlow.position.set(-38, -2.55, -11);
      scene.add(lampGlow);

      const dustCount = 48, dustData = new Float32Array(dustCount * 3), base = new Float32Array(dustCount * 3);
      let seed = 7;
      function rand() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
      for (let i = 0; i < dustCount; i++) {
        const angle = rand() * Math.PI * 2, radius = Math.sqrt(rand()) * 2.2, j = i * 3;
        base[j] = Math.cos(angle) * radius;
        base[j + 1] = (rand() - 0.5) * 24;
        base[j + 2] = Math.sin(angle) * radius;
      }
      dustData.set(base);
      const dustGeo = new THREE.BufferGeometry();
      dustGeo.setAttribute('position', new THREE.BufferAttribute(dustData, 3));
      const dustMat = new THREE.PointsMaterial({ color: 0xffe8c4, size: 0.07, transparent: true,
        opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
      const dust = new THREE.Points(dustGeo, dustMat);
      dust.frustumCulled = false;
      shaft.add(dust);

      const count = 36;
      const confettiMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide,
        transparent: true, opacity: 0, depthWrite: false });
      const confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.24, 0.12), confettiMat, count);
      confetti.frustumCulled = false;
      scene.add(confetti);
      const dummy = new THREE.Object3D(), tint = new THREE.Color();
      const palette = [0xe8b21a, 0xe75045, 0x66bde8, 0x76c987];
      const seeds = [];
      for (let i = 0; i < count; i++) {
        seeds.push([rand() * 24 - 12, rand() * 8, rand() * 24 - 12, rand() * Math.PI * 2]);
        confetti.setColorAt(i, tint.setHex(palette[i % palette.length]));
      }

      const current = state('day'), from = state('day'), target = state('day');
      let moodName = 'day', elapsed = 0, duration = 0, forced = null, poolLevel = 0;
      const focus = new THREE.Vector3();
      const start = world.tileAt(0).pos;
      focus.set(start[0], top, start[1]);

      function apply() {
        hemi.color.copy(current.sky); hemi.groundColor.copy(current.ground); hemi.intensity = current.he;
        key.color.copy(current.key); key.intensity = current.ki;
        sun.color.copy(current.sun); sun.intensity = current.si;
        rim.color.copy(current.rim); rim.intensity = current.ri;
        fill.color.copy(current.fill); fill.intensity = current.fi;
        lamp.intensity = current.li;
        boardPool.intensity = current.si * 80;
        pool.color.copy(current.pool);
        beamMat.color.copy(current.key);
        lampGlowMat.opacity = Math.min(0.24, current.li * 0.003);
        scene.fog.color.copy(current.bg);
        scene.background.copy(current.bg);
        ENGINE.renderer.toneMappingExposure = current.exposure;
      }
      function setMood(name, dur) {
        if (!Object.prototype.hasOwnProperty.call(P, name)) return;
        copy(from, current);
        const p = P[name];
        for (let i = 0; i < colors.length; i++) target[colors[i]].setHex(p[colors[i]]);
        for (let i = 0; i < numbers.length; i++) target[numbers[i]] = p[numbers[i]];
        moodName = name; elapsed = 0;
        // Explicit zero is used by app.js for an instant deep link.
        duration = ENGINE.reduce || dur === 0 ? 0 : (dur === undefined || dur < 2 ? 3.2 : dur);
        if (!duration) { copy(current, target); apply(); }
      }
      function setFocus(index) {
        forced = index === null || index === undefined || !Number.isFinite(index)
          ? null : ((Math.round(index) % 40) + 40) % 40;
      }
      function activeCentre() {
        if (forced !== null && world.tiles[forced]) return world.tiles[forced].userData.centre;
        for (let i = 0; i < world.tiles.length; i++) {
          const tile = world.tiles[i];
          if (tile.userData.ring && tile.userData.ring.material.opacity > 0.01) return tile.userData.centre;
        }
        return null;
      }
      function update(dt, t) {
        dt = Math.max(0, dt || 0); t = t || 0;
        const reduce = ENGINE.reduce;
        if (duration > 0) {
          if (reduce) elapsed = duration;
          else elapsed = Math.min(duration, elapsed + dt);
          const x = elapsed / duration, k = x * x * (3 - 2 * x);
          interpolate(current, from, target, k);
          if (x >= 1) duration = 0;
          apply();
        }
        const active = activeCentre();
        if (active) {
          const follow = reduce ? 1 : 1 - Math.exp(-dt * 1.8);
          focus.x += (active.x - focus.x) * follow;
          focus.z += (active.z - focus.z) * follow;
        }
        const want = active ? 1 : 0;
        poolLevel = reduce ? want : poolLevel + (want - poolLevel) * (1 - Math.exp(-dt * 1.8));
        pool.position.set(focus.x, top + 7, focus.z);
        pool.target.position.set(focus.x, top, focus.z);
        pool.target.updateMatrixWorld();
        pool.intensity = current.pi * poolLevel;

        beamMat.opacity = current.beam;
        beam.visible = current.beam > 0.001;
        dustMat.opacity = current.dust;
        dust.visible = current.dust > 0.001;
        if (!reduce && dust.visible) {
          for (let i = 0; i < dustCount; i++) {
            const j = i * 3;
            dustData[j] = base[j] + Math.sin(t * 0.12 + i) * 0.15;
            dustData[j + 1] = base[j + 1] + Math.sin(t * 0.08 + i * 0.7) * 0.18;
            dustData[j + 2] = base[j + 2] + Math.cos(t * 0.10 + i) * 0.15;
          }
          dustGeo.attributes.position.needsUpdate = true;
        }
        confettiMat.opacity = current.confetti * 0.85;
        confetti.visible = current.confetti > 0.001;
        if (confetti.visible) {
          const time = reduce ? 0 : t;
          for (let i = 0; i < count; i++) {
            const s = seeds[i];
            dummy.position.set(s[0] + Math.sin(time * 0.4 + s[3]) * 0.5,
              1 + ((s[1] + time * 0.45) % 8), s[2] + Math.cos(time * 0.3 + s[3]) * 0.5);
            dummy.rotation.set(s[3] + time * 0.4, s[3] * 0.7, s[3] + time * 0.25);
            dummy.updateMatrix();
            confetti.setMatrixAt(i, dummy.matrix);
          }
          confetti.instanceMatrix.needsUpdate = true;
        }
      }
      apply();
      update(0, 0);
      const api = { update: update, setMood: setMood, setFocus: setFocus,
        mood: function () { return moodName; }, rig: ENGINE.lights, moods: names.slice() };
      window.LIGHTS.api = api;
      return api;
    }
  };
})();
