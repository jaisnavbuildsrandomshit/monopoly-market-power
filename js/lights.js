/* lights.js — theatrical, low-cost lighting for the board. */
(function () {
  'use strict';

  const palettes = {
    dawn:      { sky: 0xfff3df, ground: 0xb8a995, hemi: 1.15, key: 0xffe9cc, ki: 1.8, kp: [-12, 16, 10], rim: 0xe1eeff, ri: 0.48, rp: [12, 8, -14], fill: 0xfff3e4, fi: 0.28, fog: 0xe5e3d7, density: 0.003, exposure: 1.05, beam: 0.10, pool: 0.18, confetti: 0 },
    day:       { sky: 0xe5f3ff, ground: 0x92775a, hemi: 1.15, key: 0xfff2d8, ki: 2.0, kp: [-9, 17, 11], rim: 0xb5dcff, ri: 0.55, rp: [12, 8, -14], fill: 0xe7f2ff, fi: 0.22, fog: 0xd9e4dc, density: 0.003, exposure: 1.0, beam: 0.055, pool: 0.11, confetti: 0 },
    spotlight: { sky: 0xe4e8e4, ground: 0x897967, hemi: 0.9, key: 0xffe2b5, ki: 1.65, kp: [-6, 19, 10], rim: 0xb6d4ff, ri: 0.75, rp: [12, 9, -12], fill: 0xffecd6, fi: 0.22, fog: 0xb9c4bc, density: 0.005, exposure: 1.03, beam: 0.20, pool: 0.29, confetti: 0 },
    gold:      { sky: 0xffe6ad, ground: 0x795431, hemi: 0.95, key: 0xffc65e, ki: 1.8, kp: [-10, 14, 8], rim: 0xffd987, ri: 0.7, rp: [10, 9, -12], fill: 0xffe6bd, fi: 0.22, fog: 0xb99a68, density: 0.006, exposure: 1.04, beam: 0.16, pool: 0.25, confetti: 0 },
    night:     { sky: 0xb5c9e5, ground: 0x685e59, hemi: 0.8, key: 0xd2ddff, ki: 1.35, kp: [-8, 17, -6], rim: 0x9bc8ff, ri: 0.95, rp: [12, 8, -14], fill: 0xffdfb5, fi: 0.32, fog: 0x78899b, density: 0.006, exposure: 1.0, beam: 0.16, pool: 0.22, confetti: 0 },
    finale:    { sky: 0xffedce, ground: 0x967b60, hemi: 1.05, key: 0xffdfa1, ki: 2.15, kp: [-10, 17, 10], rim: 0xffce69, ri: 0.8, rp: [12, 10, -12], fill: 0xffe7c7, fi: 0.26, fog: 0xd4c5a9, density: 0.004, exposure: 1.08, beam: 0.18, pool: 0.28, confetti: 1 },
    boardtop:  { sky: 0xffffff, ground: 0xd2d1c4, hemi: 1.2, key: 0xfffdf5, ki: 1.65, kp: [0, 22, 0.1], rim: 0xf0f7ff, ri: 0.35, rp: [12, 10, -12], fill: 0xffffff, fi: 0.3, fog: 0xe5eee6, density: 0.002, exposure: 1.02, beam: 0.025, pool: 0.07, confetti: 0 }
  };
  const names = Object.keys(palettes);
  const colorKeys = ['sky', 'ground', 'key', 'rim', 'fill', 'fog'];
  const numberKeys = ['hemi', 'ki', 'ri', 'fi', 'density', 'exposure', 'beam', 'pool', 'confetti'];

  function stateFor(name) {
    const p = palettes[name];
    const s = {};
    colorKeys.forEach(function (k) { s[k] = new THREE.Color(p[k]); });
    numberKeys.forEach(function (k) { s[k] = p[k]; });
    s.kp = new THREE.Vector3().fromArray(p.kp);
    s.rp = new THREE.Vector3().fromArray(p.rp);
    return s;
  }

  window.LIGHTS = {
    build: function (scene, camera, world) {
      const rig = ENGINE.lights;
      const fill = new THREE.DirectionalLight(0xffffff, 0);
      fill.position.set(4, 8, 12);
      scene.add(fill);
      rig.fill = fill;
      scene.fog = new THREE.FogExp2(0xd9e4dc, 0.003);
      ENGINE.renderer.toneMapping = THREE.ACESFilmicToneMapping;

      // A radial alpha texture makes the board pool soft without a shadow map.
      const glow = ENGINE.canvasTexture(128, 128, function (ctx, w, h) {
        const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
        g.addColorStop(0, 'rgba(255,225,155,0.9)');
        g.addColorStop(0.45, 'rgba(255,207,112,0.35)');
        g.addColorStop(1, 'rgba(255,197,90,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      });
      const poolMat = new THREE.MeshBasicMaterial({ map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 4.0), poolMat);
      pool.rotation.x = -Math.PI / 2;
      scene.add(pool);

      // Open cone, deliberately translucent and unlit; no extra light or shadows.
      const beamMat = new THREE.MeshBasicMaterial({ color: 0xffd99b, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 2.1, 7, 16, 1, true), beamMat);
      scene.add(beam);

      const dustCount = 48;
      const dustData = new Float32Array(dustCount * 3);
      const dustBase = new Float32Array(dustCount * 3);
      for (let i = 0; i < dustCount; i++) {
        dustBase[i * 3] = (Math.random() - 0.5) * 25;
        dustBase[i * 3 + 1] = 1 + Math.random() * 8;
        dustBase[i * 3 + 2] = (Math.random() - 0.5) * 25;
      }
      dustData.set(dustBase);
      const dustGeo = new THREE.BufferGeometry();
      dustGeo.setAttribute('position', new THREE.BufferAttribute(dustData, 3));
      const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xffe1a4, size: 0.075, transparent: true, opacity: 0.5, depthWrite: false }));
      scene.add(dust);

      // One instanced draw for all the little gold slips.
      const count = 36;
      const confettiMat = new THREE.MeshBasicMaterial({ color: 0xe8b21a, side: THREE.DoubleSide, transparent: true, opacity: 0, depthWrite: false });
      const confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.24, 0.12), confettiMat, count);
      confetti.frustumCulled = false;
      scene.add(confetti);
      const dummy = new THREE.Object3D();
      const seeds = Array.from({ length: count }, function () {
        return [Math.random() * 24 - 12, Math.random() * 8, Math.random() * 24 - 12, Math.random() * Math.PI * 2];
      });

      let current = stateFor('day');
      let from = current;
      let target = current;
      let elapsed = 0;
      let duration = 0;
      const focus = new THREE.Vector3();
      const startTile = world.tileAt(0).pos;
      focus.set(startTile[0], world.const.TOP_Y, startTile[1]);

      function apply() {
        rig.hemi.color.copy(current.sky);
        rig.hemi.groundColor.copy(current.ground);
        rig.hemi.intensity = current.hemi;
        rig.key.color.copy(current.key);
        rig.key.intensity = current.ki;
        rig.key.position.copy(current.kp);
        rig.rim.color.copy(current.rim);
        rig.rim.intensity = current.ri;
        rig.rim.position.copy(current.rp);
        fill.color.copy(current.fill);
        fill.intensity = current.fi;
        scene.fog.color.copy(current.fog);
        scene.fog.density = current.density;
        ENGINE.renderer.toneMappingExposure = current.exposure;
      }

      function setMood(name, dur) {
        if (!Object.prototype.hasOwnProperty.call(palettes, name)) return;
        from = current;
        target = stateFor(name);
        elapsed = 0;
        duration = ENGINE.reduce ? 0 : Math.max(0, dur === undefined ? 1.2 : dur);
        if (!duration) {
          current = target;
          apply();
        }
      }

      function update(dt, t) {
        if (duration > 0) {
          elapsed = Math.min(duration, elapsed + Math.max(0, dt));
          const x = elapsed / duration;
          const k = x * x * (3 - 2 * x);
          const next = {};
          colorKeys.forEach(function (key) { next[key] = from[key].clone().lerp(target[key], k); });
          numberKeys.forEach(function (key) { next[key] = from[key] + (target[key] - from[key]) * k; });
          next.kp = from.kp.clone().lerp(target.kp, k);
          next.rp = from.rp.clone().lerp(target.rp, k);
          current = next;
          if (x === 1) duration = 0;
          apply();
        }

        // WORLD.highlight marks exactly one ring; keep the last focus if none.
        let active = null;
        for (let i = 0; i < world.tiles.length; i++) {
          const tile = world.tiles[i];
          if (tile.userData.ring && tile.userData.ring.material.opacity > 0.01) {
            active = tile.userData.centre;
            break;
          }
        }
        if (active) {
          const follow = ENGINE.reduce ? 1 : 1 - Math.exp(-Math.max(0, dt) * 3);
          focus.x += (active.x - focus.x) * follow;
          focus.z += (active.z - focus.z) * follow;
        }
        const pulse = ENGINE.reduce ? 1 : 0.94 + 0.06 * Math.sin(t * 1.2);
        pool.position.set(focus.x, world.const.TOP_Y + 0.012, focus.z);
        beam.position.set(focus.x, world.const.TOP_Y + 3.5, focus.z);
        poolMat.opacity = current.pool * pulse;
        beamMat.opacity = current.beam * pulse * 0.25;
        confettiMat.opacity = current.confetti * 0.85;
        confetti.visible = current.confetti > 0.001;

        if (!ENGINE.reduce) {
          for (let i = 0; i < dustCount; i++) {
            const j = i * 3;
            dustData[j] = dustBase[j] + Math.sin(t * 0.17 + i) * 0.22;
            dustData[j + 1] = dustBase[j + 1] + Math.sin(t * 0.12 + i * 0.7) * 0.16;
            dustData[j + 2] = dustBase[j + 2] + Math.cos(t * 0.14 + i) * 0.22;
          }
          dustGeo.attributes.position.needsUpdate = true;
        }
        if (confetti.visible) {
          for (let i = 0; i < count; i++) {
            const s = seeds[i];
            const time = ENGINE.reduce ? 0 : t;
            dummy.position.set(s[0] + Math.sin(time * 0.4 + s[3]) * 0.5, 1 + ((s[1] + time * 0.45) % 8), s[2] + Math.cos(time * 0.3 + s[3]) * 0.5);
            dummy.rotation.set(s[3] + time * 0.4, s[3] * 0.7, s[3] + time * 0.25);
            dummy.updateMatrix();
            confetti.setMatrixAt(i, dummy.matrix);
          }
          confetti.instanceMatrix.needsUpdate = true;
        }
      }
      apply();
      update(0, 0);
      return { setMood: setMood, update: update, moods: names.slice() };
    }
  };
})();
