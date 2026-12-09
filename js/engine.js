/* engine.js — renderer, camera rig, tweens, first-person motion.
   No build step. Loaded as a classic script so the deck opens from disk. */

(function () {
  'use strict';

  const ENGINE = (window.ENGINE = {});

  const ease = {
    linear: (t) => t,
    inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    out: (t) => 1 - Math.pow(1 - t, 3),
    in: (t) => t * t * t,
    smooth: (t) => t * t * (3 - 2 * t),
    back: (t) => {
      const c = 1.7;
      return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
    },
    outBack: (t) => {
      const c = 1.4;
      return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
    }
  };
  ENGINE.ease = ease;

  const Y_AXIS = new THREE.Vector3(0, 1, 0);

  /* ---------- tween runner ---------- */
  // Each tween: {t:0, dur, ease, update(k), done()} — k is 0..1 raw.
  const tweens = [];
  ENGINE.tweens = tweens;

  ENGINE.animate = function (opts) {
    const tw = {
      t: 0,
      dur: Math.max(0.0001, opts.dur || 1),
      fn: ease[opts.ease || 'inOut'] || ease.inOut,
      update: opts.update || function () {},
      done: opts.done || function () {},
      tag: opts.tag || null
    };
    tweens.push(tw);
    return tw;
  };

  ENGINE.clearTweens = function (tag) {
    for (let i = tweens.length - 1; i >= 0; i--) {
      if (!tag || tweens[i].tag === tag) tweens.splice(i, 1);
    }
  };

  ENGINE.busy = function () {
    return tweens.length > 0;
  };

  /* ---------- renderer / scene ---------- */
  ENGINE.init = function (canvas) {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if ('outputColorSpace' in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0e0906);
    scene.fog = new THREE.Fog(0x140d08, 30, 90);

    /* a warm room beyond the board, so the edge never falls into a black void */
    const backdrop = ENGINE.canvasTexture(8, 512, function (ctx, W, H) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0.0, '#080605');
      g.addColorStop(0.38, '#120c08');
      g.addColorStop(0.56, '#241609');
      g.addColorStop(0.66, '#2f1d0f');
      g.addColorStop(0.80, '#241609');
      g.addColorStop(1.0, '#150d08');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    });
    backdrop.wrapS = THREE.RepeatWrapping;
    backdrop.mapping = THREE.EquirectangularReflectionMapping;
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(170, 32, 20),
      new THREE.MeshBasicMaterial({ map: backdrop, side: THREE.BackSide, fog: false, depthWrite: false })
    );
    sky.renderOrder = -100;
    scene.add(sky);
    ENGINE.sky = sky;

    const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.08, 400);
    camera.position.set(0, 1.7, 9);

    ENGINE.renderer = renderer;
    ENGINE.scene = scene;
    ENGINE.camera = camera;
    ENGINE.reduce = reduce;

    /* lights */
    const hemi = new THREE.HemisphereLight(0xdff0ff, 0x6b4a2f, 1.15);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff2d8, 2.0);
    key.position.set(-9, 17, 11);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 70;
    const s = 20;
    key.shadow.camera.left = -s;
    key.shadow.camera.right = s;
    key.shadow.camera.top = s;
    key.shadow.camera.bottom = -s;
    key.shadow.bias = -0.0012;
    key.shadow.normalBias = 0.03;
    scene.add(key);
    scene.add(key.target);

    const rim = new THREE.DirectionalLight(0x9fd0ff, 0.55);
    rim.position.set(12, 8, -14);
    scene.add(rim);

    ENGINE.lights = { hemi, key, rim };

    /* camera rig state */
    ENGINE.rig = {
      pos: camera.position.clone(),
      target: new THREE.Vector3(0, 1.4, 0),
      targetPos: camera.position.clone(),
      targetLook: new THREE.Vector3(0, 1.4, 0),
      aim: new THREE.Vector3(0, 1.4, 0),
      parallax: new THREE.Vector2(0, 0),
      mouse: new THREE.Vector2(0, 0),
      bob: 0,
      moving: false
    };

    window.addEventListener('pointermove', function (e) {
      ENGINE.rig.mouse.set(
        (e.clientX / window.innerWidth) * 2 - 1,
        (e.clientY / window.innerHeight) * 2 - 1
      );
    });

    window.addEventListener('resize', onResize);
    function onResize() {
      const w = window.innerWidth;
      const h = window.innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }

    ENGINE.ready = true;
    start();
  };

  /* ---------- camera moves ---------- */
  // moveCamera: glide to a new eye position and look-at, with an optional arc.
  ENGINE.moveCamera = function (spec) {
    const rig = ENGINE.rig;
    const dur = ENGINE.reduce ? 0.05 : (spec.dur || 1.6);
    const arc = ENGINE.reduce ? 0 : (spec.arc === undefined ? 0.35 : spec.arc);

    const from = rig.targetPos.clone();
    const fromLook = rig.targetLook.clone();
    const to = new THREE.Vector3().fromArray(spec.pos);
    const toLook = new THREE.Vector3().fromArray(spec.look || spec.pos);

    // arc sneakily lifts the path so it reads as a walk, not a slide
    const mid = from.clone().lerp(to, 0.5);
    mid.y += arc;

    ENGINE.animate({
      dur: dur,
      ease: spec.ease || 'inOut',
      tag: 'camera',
      update: function (k) {
        // quadratic bezier through mid
        const a = from.clone().lerp(mid, k);
        const b = mid.clone().lerp(to, k);
        rig.targetPos.copy(a.lerp(b, k));
        rig.targetLook.copy(fromLook.clone().lerp(toLook, k));
        rig.moving = true;
      },
      done: function () {
        rig.moving = false;
        if (spec.done) spec.done();
      }
    });
  };

  ENGINE.lookAt = function (arr, dur) {
    const rig = ENGINE.rig;
    const toLook = new THREE.Vector3().fromArray(arr);
    const fromLook = rig.targetLook.clone();
    ENGINE.animate({
      dur: ENGINE.reduce ? 0.05 : (dur || 1.1),
      tag: 'look',
      update: function (k) {
        rig.targetLook.copy(fromLook.clone().lerp(toLook, k));
      }
    });
  };

  ENGINE.jumpCamera = function (spec) {
    ENGINE.clearTweens('camera');
    ENGINE.clearTweens('look');
    const rig = ENGINE.rig;
    rig.targetPos.fromArray(spec.pos);
    rig.targetLook.fromArray(spec.look || spec.pos);
    rig.pos.copy(rig.targetPos);
    rig.aim.copy(rig.targetLook);
    ENGINE.camera.position.copy(rig.pos);
    ENGINE.camera.lookAt(rig.aim);
  };

  /* ---------- frame loop ---------- */
  function start() {
    const clock = new THREE.Clock();

    function frame() {
      requestAnimationFrame(frame);
      const dt = Math.min(clock.getDelta(), 0.05);

      // tweens
      for (let i = tweens.length - 1; i >= 0; i--) {
        const tw = tweens[i];
        tw.t += dt;
        let k = Math.min(1, tw.t / tw.dur);
        tw.update(tw.fn(k), k);
        if (k >= 1) {
          tweens.splice(i, 1);
          tw.done();
        }
      }

      const rig = ENGINE.rig;

      // damped follow toward the tweened destination
      const follow = 1 - Math.pow(0.0015, dt);
      rig.pos.lerp(rig.targetPos, follow);
      rig.aim.lerp(rig.targetLook, follow);

      // handheld breathing + first-person parallax
      const t = performance.now() / 1000;
      const amp = ENGINE.reduce ? 0 : 0.012;
      const bobX = Math.sin(t * 1.1) * amp;
      const bobY = Math.cos(t * 1.7) * amp * 0.8;

      rig.parallax.lerp(rig.mouse, 1 - Math.pow(0.02, dt));

      ENGINE.camera.position.set(
        rig.pos.x + bobX,
        rig.pos.y + bobY,
        rig.pos.z
      );
      ENGINE.camera.lookAt(rig.aim);

      // subtle head turn from mouse, applied post-lookAt
      if (!ENGINE.reduce) {
        ENGINE.camera.rotateY(-rig.parallax.x * 0.06);
        ENGINE.camera.rotateX(-rig.parallax.y * 0.04);
      }

      if (ENGINE.onFrame) ENGINE.onFrame(dt, t);

      ENGINE.renderer.render(ENGINE.scene, ENGINE.camera);
    }

    frame();
  }

  /* ---------- shared cartoon materials ---------- */
  let gradient = null;
  ENGINE.toonRamp = function () {
    if (gradient) return gradient;
    const steps = new Uint8Array([
      90, 90, 90, 255,
      150, 150, 150, 255,
      210, 210, 210, 255,
      255, 255, 255, 255
    ]);
    gradient = new THREE.DataTexture(steps, 4, 1, THREE.RGBAFormat);
    gradient.minFilter = THREE.NearestFilter;
    gradient.magFilter = THREE.NearestFilter;
    gradient.generateMipmaps = false;
    gradient.needsUpdate = true;
    return gradient;
  };

  ENGINE.toon = function (color, opts) {
    opts = opts || {};
    return new THREE.MeshToonMaterial({
      color: color,
      gradientMap: ENGINE.toonRamp(),
      transparent: !!opts.transparent,
      opacity: opts.opacity === undefined ? 1 : opts.opacity,
      side: opts.side || THREE.FrontSide
    });
  };

  ENGINE.flat = function (color, opts) {
    opts = opts || {};
    return new THREE.MeshBasicMaterial({
      color: color,
      transparent: !!opts.transparent,
      opacity: opts.opacity === undefined ? 1 : opts.opacity,
      side: opts.side || THREE.FrontSide
    });
  };

  /* ---------- canvas helpers ---------- */
  ENGINE.canvasTexture = function (w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    draw(ctx, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 8;
    if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  ENGINE.roundRect = function (ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };
})();
