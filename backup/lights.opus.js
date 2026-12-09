/* lights.js — cinematic, low-cost lighting for the board.

   Rig (all values per mood, interpolated on setMood):
   - key   : warm SpotLight high over the near corner. It is the only shadow
             caster, and its distance decay + penumbra give the board a real
             falloff: bright near the key, softly darker toward the far edge,
             and the desk drops away into warm darkness beyond the cone.
   - sun   : the engine's old directional key, kept shadowless as a gentle top
             fill so the far side never goes muddy.
   - rim   : cool directional from behind, separates pieces from the board.
   - fill  : faint camera-side directional.
   - hemi  : sky / ground tint.
   - pool  : small soft SpotLight that follows the highlighted tile.
   Plus fog that matches the background, faint dust motes, an optional beam
   cone and finale confetti. Physically based units (three r160): a surface
   facing a light of intensity E shows albedo * E / PI before tone mapping. */
(function () {
  'use strict';

  const P = {
    dawn: {
      bg: 0x24160f, density: 0.0125, exposure: 1.26,
      sky: 0xffd9c4, ground: 0x4a2a1a, hemi: 0.8,
      key: 0xffbf94, ki: 3800, kp: [-26, 20, 10], kt: [2, 0, -1], ka: 0.82, kpen: 0.55,
      sun: 0xffe2cc, si: 0.3, sp: [-14, 16, 6],
      rim: 0xa4b8ff, ri: 0.8, rp: [16, 8, -18],
      fill: 0xffe6d2, fi: 0.15,
      pool: 0xffd09a, pi: 55, glow: 0.05, beam: 0.04, dust: 0.55, confetti: 0
    },
    day: {
      bg: 0x1d130c, density: 0.011, exposure: 1.22,
      sky: 0xfff1dc, ground: 0x5a3a22, hemi: 0.9,
      key: 0xffe3bf, ki: 2600, kp: [-9, 30, 13], kt: [1, 0, -1], ka: 0.8, kpen: 0.5,
      sun: 0xfff2e0, si: 0.3, sp: [-6, 20, 8],
      rim: 0xa9c8ff, ri: 0.8, rp: [16, 10, -18],
      fill: 0xfff0e0, fi: 0.15,
      pool: 0xffdcaa, pi: 45, glow: 0.04, beam: 0.0, dust: 0.4, confetti: 0
    },
    spotlight: {
      bg: 0x140d09, density: 0.014, exposure: 1.2,
      sky: 0xffe9d0, ground: 0x3e2617, hemi: 0.55,
      key: 0xffdcb0, ki: 1900, kp: [-6, 30, 10], kt: [2, 0, 0], ka: 0.66, kpen: 0.6,
      sun: 0xffe8d0, si: 0.15, sp: [-6, 20, 8],
      rim: 0xa6c6ff, ri: 1.0, rp: [14, 9, -16],
      fill: 0xffecd6, fi: 0.12,
      pool: 0xffd59a, pi: 95, glow: 0.045, beam: 0.06, dust: 0.6, confetti: 0
    },
    gold: {
      bg: 0x22150a, density: 0.012, exposure: 1.2,
      sky: 0xffd9a0, ground: 0x5a3412, hemi: 0.75,
      key: 0xffb45a, ki: 2900, kp: [-14, 22, 12], kt: [1, 0, -1], ka: 0.8, kpen: 0.55,
      sun: 0xffd08a, si: 0.25, sp: [-10, 14, 8],
      rim: 0xffcf7a, ri: 0.75, rp: [12, 9, -14],
      fill: 0xffe6bd, fi: 0.15,
      pool: 0xffc870, pi: 80, glow: 0.05, beam: 0.05, dust: 0.65, confetti: 0
    },
    night: {
      bg: 0x0b0c13, density: 0.016, exposure: 1.38,
      sky: 0x8fa2d6, ground: 0x1d1820, hemi: 0.45,
      key: 0x9fb4ff, ki: 1500, kp: [12, 30, -10], kt: [0, 0, 0], ka: 0.85, kpen: 0.6,
      sun: 0xb7c6ff, si: 0.15, sp: [8, 18, -6],
      rim: 0x6f9dff, ri: 1.2, rp: [14, 8, -16],
      fill: 0xffdcb5, fi: 0.1,
      pool: 0xffc27a, pi: 115, glow: 0.06, beam: 0.08, dust: 0.45, confetti: 0
    },
    finale: {
      bg: 0x1e140c, density: 0.011, exposure: 1.24,
      sky: 0xffe6c4, ground: 0x5e3c22, hemi: 1.0,
      key: 0xffdca0, ki: 3000, kp: [-9, 30, 13], kt: [1, 0, -1], ka: 0.82, kpen: 0.5,
      sun: 0xffeccc, si: 0.3, sp: [-6, 20, 8],
      rim: 0xffc36a, ri: 0.9, rp: [12, 10, -12],
      fill: 0xffe7c7, fi: 0.18,
      pool: 0xffd59a, pi: 60, glow: 0.06, beam: 0.06, dust: 0.75, confetti: 1
    },
    // overview / reading mood: overhead, even and the brightest of the set
    boardtop: {
      bg: 0x2a1c12, density: 0.006, exposure: 1.08,
      sky: 0xfffaf0, ground: 0x6a4a30, hemi: 1.2,
      key: 0xfff6e8, ki: 2900, kp: [0, 36, 0.5], kt: [0, 0, 0], ka: 0.95, kpen: 0.45,
      sun: 0xffffff, si: 0.45, sp: [0, 20, 0.1],
      rim: 0xf0f7ff, ri: 0.3, rp: [12, 10, -12],
      fill: 0xffffff, fi: 0.2,
      pool: 0xffe2b0, pi: 0, glow: 0.0, beam: 0.0, dust: 0.2, confetti: 0
    }
  };

  const names = Object.keys(P);
  const colorKeys = ['bg', 'sky', 'ground', 'key', 'sun', 'rim', 'fill', 'pool'];
  const vecKeys = ['kp', 'kt', 'sp', 'rp'];
  const numberKeys = ['density', 'exposure', 'hemi', 'ki', 'ka', 'kpen', 'si', 'ri', 'fi',
    'pi', 'glow', 'beam', 'dust', 'confetti'];

  function stateFor(name) {
    const p = P[name];
    const s = { name: name };
    colorKeys.forEach(function (k) { s[k] = new THREE.Color(p[k]); });
    vecKeys.forEach(function (k) { s[k] = new THREE.Vector3().fromArray(p[k]); });
    numberKeys.forEach(function (k) { s[k] = p[k]; });
    return s;
  }

  function mix(a, b, k) {
    const s = { name: k < 1 ? a.name : b.name };
    colorKeys.forEach(function (key) { s[key] = a[key].clone().lerp(b[key], k); });
    vecKeys.forEach(function (key) { s[key] = a[key].clone().lerp(b[key], k); });
    numberKeys.forEach(function (key) { s[key] = a[key] + (b[key] - a[key]) * k; });
    return s;
  }

  window.LIGHTS = {
    build: function (scene, camera, world) {
      const old = ENGINE.lights || {};
      const TOP_Y = (world && world.const && world.const.TOP_Y) || 0.55;

      /* ---- take over the engine lights cleanly ---- */
      const hemi = old.hemi || new THREE.HemisphereLight(0xffffff, 0x444444, 1);
      if (!hemi.parent) scene.add(hemi);

      // the engine's directional key becomes a shadowless top fill ("sun")
      const sun = old.key || new THREE.DirectionalLight(0xffffff, 0.3);
      if (!sun.parent) scene.add(sun);
      if (sun.castShadow) {
        sun.castShadow = false;
        if (sun.shadow && sun.shadow.dispose) sun.shadow.dispose();
      }

      const rim = old.rim || new THREE.DirectionalLight(0xffffff, 0.5);
      if (!rim.parent) scene.add(rim);
      rim.castShadow = false;

      const fill = new THREE.DirectionalLight(0xffffff, 0);
      fill.position.set(4, 9, 22);
      scene.add(fill);

      // the real key: a big, soft, warm spot with distance falloff + shadows
      const key = new THREE.SpotLight(0xffffff, 2000, 0, 0.8, 0.5, 2);
      key.castShadow = true;
      key.shadow.mapSize.set(2048, 2048);
      key.shadow.camera.near = 8;
      key.shadow.camera.far = 90;
      key.shadow.focus = 0.72;           // tighten the shadow frustum onto the board
      key.shadow.bias = -0.0005;
      key.shadow.normalBias = 0.035;
      scene.add(key);
      scene.add(key.target);

      // the travelling pool of light over the active tile (no shadows)
      const pool = new THREE.SpotLight(0xffd59a, 0, 0, 0.3, 0.75, 2);
      pool.castShadow = false;
      scene.add(pool);
      scene.add(pool.target);

      ENGINE.lights = { hemi: hemi, key: key, sun: sun, rim: rim, fill: fill, pool: pool };

      /* ---- renderer / atmosphere ---- */
      ENGINE.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      if (ENGINE.renderer.shadowMap) ENGINE.renderer.shadowMap.enabled = true;
      scene.fog = new THREE.FogExp2(0x1d130c, 0.011);
      if (!(scene.background && scene.background.isColor)) scene.background = new THREE.Color(0x1d130c);

      /* ---- soft glow decal under the active tile (very low; the pool spot does the work) ---- */
      const glowTex = ENGINE.canvasTexture(128, 128, function (ctx, w, h) {
        const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
        g.addColorStop(0, 'rgba(255,214,140,0.9)');
        g.addColorStop(0.45, 'rgba(255,196,110,0.32)');
        g.addColorStop(1, 'rgba(255,186,90,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      });
      const glowMat = new THREE.MeshBasicMaterial({
        map: glowTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending
      });
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 5.2), glowMat);
      glow.rotation.x = -Math.PI / 2;
      glow.renderOrder = 3;
      scene.add(glow);

      /* ---- faint volumetric cone (open cylinder, additive, unlit) ---- */
      const beamTex = ENGINE.canvasTexture(16, 128, function (ctx, w, h) {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
        g.addColorStop(1, 'rgba(255,255,255,1)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      });
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xffd99b, map: beamTex, transparent: true, opacity: 0, depthWrite: false,
        side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false
      });
      const BEAM_H = 8.5;
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 2.3, BEAM_H, 20, 1, true), beamMat);
      beam.renderOrder = 4;
      scene.add(beam);

      /* ---- dust motes drifting through the key ---- */
      const dustTex = ENGINE.canvasTexture(32, 32, function (ctx, w, h) {
        const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      });
      const dustCount = 70;
      const dustData = new Float32Array(dustCount * 3);
      const dustBase = new Float32Array(dustCount * 3);
      let seed = 7;
      function rand() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
      // kept low and over the board, so motes read as dust in the light,
      // never as stars against the dark background
      for (let i = 0; i < dustCount; i++) {
        dustBase[i * 3] = (rand() - 0.5) * 22;
        dustBase[i * 3 + 1] = 0.8 + rand() * 3.2;
        dustBase[i * 3 + 2] = (rand() - 0.5) * 22;
      }
      dustData.set(dustBase);
      const dustGeo = new THREE.BufferGeometry();
      dustGeo.setAttribute('position', new THREE.BufferAttribute(dustData, 3));
      const dustMat = new THREE.PointsMaterial({
        color: 0xffe1a4, size: 0.045, map: dustTex, transparent: true, opacity: 0.3,
        depthWrite: false, blending: THREE.AdditiveBlending
      });
      const dust = new THREE.Points(dustGeo, dustMat);
      dust.frustumCulled = false;
      scene.add(dust);

      /* ---- finale confetti: one instanced draw ---- */
      const count = 36;
      const confettiMat = new THREE.MeshBasicMaterial({
        color: 0xe8b21a, side: THREE.DoubleSide, transparent: true, opacity: 0, depthWrite: false
      });
      const confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.24, 0.12), confettiMat, count);
      confetti.frustumCulled = false;
      confetti.visible = false;
      scene.add(confetti);
      const dummy = new THREE.Object3D();
      const seeds = Array.from({ length: count }, function () {
        return [rand() * 24 - 12, rand() * 8, rand() * 24 - 12, rand() * Math.PI * 2];
      });

      /* ---- state ---- */
      let current = stateFor('day');
      let from = current;
      let target = current;
      let elapsed = 0;
      let duration = 0;

      const focus = new THREE.Vector3();
      const startTile = world.tileAt(0).pos;
      focus.set(startTile[0], TOP_Y, startTile[1]);
      let forced = null;          // optional explicit focus (tile index) via setFocus
      let poolLevel = 0;          // 0..1, fades the pool in/out with the highlight

      function apply() {
        const s = current;
        hemi.color.copy(s.sky);
        hemi.groundColor.copy(s.ground);
        hemi.intensity = s.hemi;

        key.color.copy(s.key);
        key.intensity = s.ki;
        key.position.copy(s.kp);
        key.target.position.copy(s.kt);
        key.angle = s.ka;
        key.penumbra = s.kpen;
        key.target.updateMatrixWorld();

        sun.color.copy(s.sun);
        sun.intensity = s.si;
        sun.position.copy(s.sp);
        if (sun.target) {
          sun.target.position.set(0, 0, 0);
          sun.target.updateMatrixWorld();
        }

        rim.color.copy(s.rim);
        rim.intensity = s.ri;
        rim.position.copy(s.rp);

        fill.color.copy(s.fill);
        fill.intensity = s.fi;

        pool.color.copy(s.pool);
        beamMat.color.copy(s.pool);

        scene.fog.color.copy(s.bg);
        scene.fog.density = s.density;
        scene.background.copy(s.bg);
        ENGINE.renderer.toneMappingExposure = s.exposure;
      }

      function setMood(name, dur) {
        if (!Object.prototype.hasOwnProperty.call(P, name)) return;
        from = current;
        target = stateFor(name);
        elapsed = 0;
        duration = ENGINE.reduce ? 0 : Math.max(0, dur === undefined ? 1.2 : dur);
        if (!duration) {
          current = target;
          apply();
        }
      }

      function setFocus(index) {
        forced = (index === null || index === undefined) ? null : ((Math.round(index) % 40) + 40) % 40;
      }

      function activeCentre() {
        if (forced !== null && world.tiles[forced]) return world.tiles[forced].userData.centre;
        // WORLD.highlight marks exactly one ring; null when nothing is highlighted
        for (let i = 0; i < world.tiles.length; i++) {
          const tile = world.tiles[i];
          if (tile.userData.ring && tile.userData.ring.material.opacity > 0.01) return tile.userData.centre;
        }
        return null;
      }

      function update(dt, t) {
        dt = Math.max(0, dt || 0);
        t = t || 0;
        const reduce = ENGINE.reduce;

        if (duration > 0) {
          elapsed = Math.min(duration, elapsed + dt);
          const x = elapsed / duration;
          const k = x * x * (3 - 2 * x);
          current = mix(from, target, k);
          if (x >= 1) {
            current = target;
            duration = 0;
          }
          apply();
        }

        // follow the highlighted tile; keep the last focus when there is none
        const active = activeCentre();
        if (active) {
          const follow = reduce ? 1 : 1 - Math.exp(-dt * 3);
          focus.x += (active.x - focus.x) * follow;
          focus.z += (active.z - focus.z) * follow;
        }
        const want = active ? 1 : 0;
        poolLevel = reduce ? want : poolLevel + (want - poolLevel) * Math.min(1, dt * 2.5);

        const breathe = reduce ? 1 : 0.95 + 0.05 * Math.sin(t * 1.2);
        const lvl = poolLevel * breathe;

        pool.position.set(focus.x, TOP_Y + 9.5, focus.z + 0.4);
        pool.target.position.set(focus.x, TOP_Y, focus.z);
        pool.target.updateMatrixWorld();
        pool.intensity = current.pi * lvl;

        glow.position.set(focus.x, TOP_Y + 0.03, focus.z);
        glowMat.opacity = current.glow * lvl;
        glow.visible = glowMat.opacity > 0.002;

        beam.position.set(focus.x, TOP_Y + BEAM_H / 2 + 0.05, focus.z);
        beamMat.opacity = current.beam * lvl * 0.35;
        beam.visible = beamMat.opacity > 0.002;

        dustMat.opacity = current.dust * 0.4;
        dust.visible = dustMat.opacity > 0.01;
        if (!reduce && dust.visible) {
          for (let i = 0; i < dustCount; i++) {
            const j = i * 3;
            dustData[j] = dustBase[j] + Math.sin(t * 0.17 + i) * 0.35;
            dustData[j + 1] = dustBase[j + 1] + Math.sin(t * 0.12 + i * 0.7) * 0.25;
            dustData[j + 2] = dustBase[j + 2] + Math.cos(t * 0.14 + i) * 0.35;
          }
          dustGeo.attributes.position.needsUpdate = true;
        }

        confettiMat.opacity = current.confetti * 0.85;
        confetti.visible = current.confetti > 0.001;
        if (confetti.visible) {
          const time = reduce ? 0 : t;
          for (let i = 0; i < count; i++) {
            const s = seeds[i];
            dummy.position.set(
              s[0] + Math.sin(time * 0.4 + s[3]) * 0.5,
              1 + ((s[1] + time * 0.45) % 8),
              s[2] + Math.cos(time * 0.3 + s[3]) * 0.5
            );
            dummy.rotation.set(s[3] + time * 0.4, s[3] * 0.7, s[3] + time * 0.25);
            dummy.updateMatrix();
            confetti.setMatrixAt(i, dummy.matrix);
          }
          confetti.instanceMatrix.needsUpdate = true;
        }
      }

      apply();
      update(0, 0);

      const api = {
        setMood: setMood,
        update: update,
        moods: names.slice(),
        // extras, not required by app.js
        setFocus: setFocus,
        mood: function () { return target.name; },
        rig: ENGINE.lights
      };
      window.LIGHTS.api = api;
      return api;
    }
  };
})();
