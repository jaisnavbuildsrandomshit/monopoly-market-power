/* A dealt, physical card for each story beat. No external assets or DOM panel. */
(function () {
  'use strict';
  const TYPE = (window.TYPE = {});
  /* The face is a 2048 x 1800 canvas: tall enough for a 2-line title and up
     to ~12 wrapped body lines (80-110 words in 4-6 paragraphs) at a body size
     that stays readable on a projector. CARD_W/CARD_H keep the same aspect. */
  // Card copy is now 50-65 words, so the face is shorter: less empty paper.
  const W = 2048, H = 1480, CARD_W = 3.1, CARD_H = 3.1 * 1480 / 2048, DIST = 2.75;
  const TITLE_MAX = 118, TITLE_MIN = 86;
  const BODY_MAX = 74, BODY_MIN = 52;        // canvas px; 52 px -> ~14 px at 1280x720
  const BODY_LEAD = 1.3, PARA_GAP = 0.42;
  const DEAL = 1.3;                          // s, the card lifts and settles
  const VERTICAL = [-.018, .018, -.006, .026, .006, -.024];
  const TITLE = '"Rockwell", "Bookman Old Style", "Palatino Linotype", serif';
  const BODY = '"Segoe UI", "Trebuchet MS", Arial, sans-serif';
  const KICK = '"Franklin Gothic Medium", "Arial Narrow", Arial, sans-serif';

  function font(family, size, weight) { return (weight || 700) + ' ' + size + 'px ' + family; }
  function wrap(ctx, text, width) {
    const result = []; let line = '';
    String(text || '').trim().split(/\s+/).filter(Boolean).forEach(function (word) {
      const next = line ? line + ' ' + word : word;
      if (line && ctx.measureText(next).width > width) { result.push(line); line = word; }
      else line = next;
    });
    if (line) result.push(line);
    return result;
  }
  function rounded(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function tracked(ctx, text, x, y, spacing) {
    Array.from(text).forEach(function (ch) { ctx.fillText(ch, x, y); x += ctx.measureText(ch).width + spacing; });
  }
  function trackedWidth(ctx, text, spacing) {
    return Array.from(text).reduce(function (n, ch) { return n + ctx.measureText(ch).width + spacing; }, -spacing);
  }
  function faceTexture(beat) {
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
    const c = canvas.getContext('2d');
    rounded(c, 1, 1, W - 2, H - 2, 47); c.fillStyle = '#f6efd9'; c.fill();
    c.save(); rounded(c, 1, 1, W - 2, H - 2, 47); c.clip();
    // Deterministic, fine paper flecks; never animated.
    let seed = 73;
    for (let i = 0; i < 11000; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0; const x = seed % W;
      seed = (seed * 1664525 + 1013904223) >>> 0; const y = seed % H;
      c.fillStyle = i % 3 ? 'rgba(105,81,45,.035)' : 'rgba(255,255,255,.14)';
      c.fillRect(x, y, i % 4 ? 1 : 2, 2);
    }
    const band = beat.act === 'policy' ? '#3f83b5' :
      (['chance', 'digital', 'question'].indexOf(beat.act) !== -1 ? '#e8912f' : '#b3232b');
    const BAND = 196;
    c.fillStyle = band; c.fillRect(39, 39, W - 78, BAND);
    c.restore();
    c.lineWidth = 5; c.strokeStyle = '#b18b46'; rounded(c, 15, 15, W - 30, H - 30, 38); c.stroke();
    c.lineWidth = 3; c.strokeStyle = '#35291d'; rounded(c, 39, 39, W - 78, H - 78, 25); c.stroke();
    c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = '#fff7e3';
    const kicker = String(beat.kicker || '').toUpperCase();
    const bandMid = 39 + BAND / 2;
    let ks = 56; c.font = font(KICK, ks);
    while (ks > 20 && trackedWidth(c, kicker, ks * 0.16) > 1330) { ks--; c.font = font(KICK, ks); }
    tracked(c, kicker, 104, bandMid, ks * 0.16);
    c.textAlign = 'right'; c.font = font('"Arial Black", Impact, sans-serif', 40, 900);
    c.fillText('MONOPOLY', W - 103, bandMid);

    // Fit: title shrinks first (to TITLE_MIN), then the body (to BODY_MIN).
    const left = 112, width = W - 224, top = 39 + BAND + 48;
    const footRule = H - 112, bottom = footRule - 34;
    const paras = (beat.body || []).filter(Boolean);
    let titleSize = TITLE_MAX, bodySize = BODY_MAX, titleLines, paragraphs, count, bodyHeight, bodyTop, fits = false;
    function measure() {
      c.font = font(TITLE, titleSize); titleLines = wrap(c, beat.title, width);
      bodyTop = top + titleLines.length * titleSize * 1.1 + titleSize * 0.36;
      c.font = font(BODY, bodySize, 600);
      paragraphs = paras.map(function (p) { return wrap(c, p, width); });
      count = paragraphs.reduce(function (n, lines) { return n + lines.length; }, 0);
      bodyHeight = (count - 1) * bodySize * BODY_LEAD + bodySize * 1.05 +
        Math.max(0, paragraphs.length - 1) * bodySize * PARA_GAP;
      return titleLines.length <= 2 && bodyTop + bodyHeight <= bottom;
    }
    while (!(fits = measure())) {
      if (titleSize > TITLE_MIN && (titleLines.length > 2 || bodySize <= BODY_MAX - 6)) titleSize -= 2;
      else if (bodySize > BODY_MIN) bodySize -= 1;
      else if (titleSize > TITLE_MIN) titleSize -= 2;
      else break;
    }
    c.textAlign = 'left'; c.textBaseline = 'top'; c.fillStyle = '#241c15';
    c.font = font(TITLE, titleSize);
    // Canvas letterSpacing is supported in current browsers; preserve whole-word shaping.
    if ('letterSpacing' in c) c.letterSpacing = '-0.01em';
    titleLines.forEach(function (line, i) { c.fillText(line, left, top + i * titleSize * 1.1); });
    if ('letterSpacing' in c) c.letterSpacing = '0px';
    // a short gold rule under the title, like a deed card
    c.fillStyle = '#c9972e'; c.fillRect(left, bodyTop - titleSize * 0.2, 180, 6);
    c.fillStyle = '#241c15';
    c.font = font(BODY, bodySize, 600); let y = bodyTop;
    const bodyRoom = bottom - bodyTop;
    if (bodyHeight < bodyRoom) y += Math.min(bodyRoom - bodyHeight, bodyRoom * 0.12) * 0.5;
    paragraphs.forEach(function (lines, i) {
      if (i) y += bodySize * PARA_GAP;
      lines.forEach(function (line) { c.fillText(line, left, y); y += bodySize * BODY_LEAD; });
    });
    c.strokeStyle = 'rgba(70,51,36,.35)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(left, footRule); c.lineTo(W - left, footRule); c.stroke();
    c.fillStyle = 'rgba(77,61,48,.5)'; c.font = font(KICK, 26); c.textBaseline = 'middle';
    tracked(c, 'MARKET POWER · PRICING · WELFARE', left, footRule + 44, 3);
    c.textAlign = 'right';
    c.fillText(String(beat.speaker || '').toUpperCase(), W - left, footRule + 44);
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8; texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter; texture.needsUpdate = true;
    texture.userData.layout = { bodyLines: count, bodySize: bodySize, titleSize: titleSize,
      titleLines: titleLines.length, fits: fits, textBottom: Math.round(bodyTop + bodyHeight), limit: bottom };
    TYPE.lastLayout = texture.userData.layout;
    return texture;
  }
  function cardShape() {
    const x = -CARD_W / 2, y = -CARD_H / 2, w = CARD_W, h = CARD_H, r = 0.08;
    const s = new THREE.Shape(); s.moveTo(x + r, y); s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h);
    s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y); return s;
  }
  function composition(beat, aspect, tanH) {
    const number = Number((String(beat && beat.id || '').match(/\d+$/) || [1])[0]);
    const index = Math.max(0, number - 1);
    // Card face is roughly 44-47% of the viewport width, placed on alternating
    // sides with a >=3% outer margin and a small centre gap so the board stays
    // visible. Card faces the camera head-on, so screen half-width is width/2.
    // height share = width * aspect * CARD_H / CARD_W: 0.68 at 16:9, 0.56 at 4:3
    const width = aspect < 1.55 ? 0.47 : 0.44;
    const pad = 0.04;
    const side = index % 2 ? 1 : -1;
    const offset = 0.5 - pad - width / 2;
    const centerX = 0.5 + side * offset;
    const centerY = 0.5 + VERTICAL[index % VERTICAL.length];
    const tanW = tanH * aspect;
    const scale = 2 * width * DIST * tanW / CARD_W;
    return {
      scale: scale,
      x: (centerX - .5) * 2 * DIST * tanW,
      y: (.5 - centerY) * 2 * DIST * tanH,
      centerX: centerX, centerY: centerY, width: width
    };
  }
  // A layout self-check independent of WebGL. The card faces the camera head-on,
  // so its screen footprint is width/2 by width/2 * CARD_H/CARD_W, plus a hair
  // of bevel/AA allowance. The transparent feathered shadow can extend beyond
  // these opaque-card bounds.
  TYPE.selfCheck = function () {
    const layouts = [];
    [16 / 9, 4 / 3].forEach(function (aspect) {
      const tanH = Math.tan(55 * Math.PI / 360), tanW = tanH * aspect;
      for (let i = 1; i <= 18; i++) {
        const p = composition({ id: 's' + String(i).padStart(2, '0') }, aspect, tanH);
        const xExtent = (p.scale * CARD_W / 2) / (2 * DIST * tanW) + 0.004;
        const yExtent = (p.scale * CARD_H / 2) / (2 * DIST * tanH) + 0.004;
        const bounds = [p.centerX - xExtent, p.centerY - yExtent,
          p.centerX + xExtent, p.centerY + yExtent];
        // the HUD top bar ends near 9% and the controls start near 93%
        if (bounds[0] < 0.03 || bounds[1] < 0.10 || bounds[2] > 0.97 || bounds[3] > 0.91) {
          throw new Error('Card exceeds settled safe frame: ' + aspect + ' s' + i);
        }
        layouts.push({ aspect: aspect, beat: i, bounds: bounds });
      }
    });
    return layouts;
  };
  TYPE.build = function (scene, camera) {
    const anchor = new THREE.Group(); scene.add(anchor); anchor.visible = false;
    const front = new THREE.Group(), back = new THREE.Group(); anchor.add(back, front);
    const geo = new THREE.ExtrudeGeometry(cardShape(), { depth: 0.03, bevelEnabled: true,
      bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1, curveSegments: 4, steps: 1 });
    const edge = new THREE.MeshStandardMaterial({ color: 0xd6c49e, roughness: 0.95, depthTest: false });
    const backMat = new THREE.MeshStandardMaterial({ color: 0xcdbb98, roughness: 0.95, depthTest: false });
    const frontBody = new THREE.Mesh(geo, edge), backBody = new THREE.Mesh(geo, backMat);
    front.add(frontBody); back.add(backBody); frontBody.renderOrder = 1001; backBody.renderOrder = 999;
    const faceMat = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(CARD_W, CARD_H), faceMat);
    face.position.z = 0.037; face.renderOrder = 1002; front.add(face);
    const shadowCanvas = document.createElement('canvas'); shadowCanvas.width = 256; shadowCanvas.height = 256;
    const sc = shadowCanvas.getContext('2d');
    const grad = sc.createRadialGradient(128, 128, 12, 128, 128, 128);
    grad.addColorStop(0, 'rgba(28,20,12,.30)'); grad.addColorStop(.7, 'rgba(28,20,12,.14)'); grad.addColorStop(1, 'rgba(28,20,12,0)');
    sc.fillStyle = grad; sc.fillRect(0, 0, 256, 256);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(CARD_W + 1.0, CARD_H + 0.9), new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false, depthTest: false, toneMapped: false
    }));
    shadow.position.set(.06, -.10, -.10); shadow.renderOrder = 998; anchor.add(shadow);
    const offset = new THREE.Vector3();
    let state = 'hidden', elapsed = 0, pending = null, instant = false, exitFront = 1, exitBack = 1;
    let currentFront = 0, currentBack = 0, currentBeat = null;
    function locate() {
      const tanH = Math.tan(THREE.MathUtils.degToRad(camera.getEffectiveFOV()) / 2);
      const p = composition(currentBeat, camera.aspect, tanH);
      offset.set(p.x, p.y, -DIST).applyQuaternion(camera.quaternion);
      anchor.position.copy(camera.position).add(offset);
      anchor.quaternion.copy(camera.quaternion);
      anchor.scale.setScalar(p.scale);
    }
    function pose(group, lift, isBack, t) {
      const rest = 1 - lift, float = instant || ENGINE.reduce || state !== 'hold' ? 0 : Math.sin(t * .7) * .006;
      group.position.set(isBack ? .06 : 0, -1.5 * rest + (isBack ? .08 : 0) + float,
        .35 * rest + (isBack ? -.055 : 0));
      group.rotation.set(-1.15 * rest + .02 * lift, 0,
        -.06 * rest + (isBack ? .035 : 0) + (instant || ENGINE.reduce || state !== 'hold' ? 0 : Math.sin(t * .45) * .004));
      group.scale.setScalar(.94 + .06 * lift);
    }
    function begin(beat, now) {
      if (faceMat.map) faceMat.map.dispose();
      faceMat.map = faceTexture(beat); faceMat.needsUpdate = true;
      currentBeat = beat; instant = now || ENGINE.reduce; elapsed = 0; state = instant ? 'hold' : 'enter';
      currentFront = currentBack = instant ? 1 : 0; anchor.visible = true; locate();
      pose(front, currentFront, false, 0); pose(back, currentBack, true, 0);
    }
    function drop() {
      if (state === 'hidden') return;
      if (ENGINE.reduce) { state = 'hidden'; anchor.visible = false; return; }
      exitFront = currentFront; exitBack = currentBack; elapsed = 0; state = 'exit';
    }
    function easeBack(p) {
      p = Math.min(1, Math.max(0, p)); const c = .74;
      return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2);
    }
    const api = {
      // read-only: 'hidden' | 'enter' | 'hold' | 'exit', and the beat shown
      debug: function () { return { state: state, id: currentBeat && currentBeat.id, lift: currentFront }; },
      set: function (beat, opts) {
        const now = !!(opts && opts.instant) || ENGINE.reduce;
        if (now || state === 'hidden') { pending = null; begin(beat, now); }
        else { pending = beat; if (state !== 'exit') drop(); }
      },
      hide: function () { pending = null; drop(); },
      update: function (dt, t) {
        if (state === 'hidden') return;
        elapsed += dt; locate();
        if (state === 'enter') {
          currentFront = easeBack(elapsed / DEAL); currentBack = easeBack((elapsed - .16) / DEAL);
          if (elapsed >= DEAL + .16) { currentFront = currentBack = 1; state = 'hold'; }
        } else if (state === 'exit') {
          const p = Math.min(1, elapsed / .55), k = 1 - p * p * (3 - 2 * p);
          currentFront = exitFront * k; currentBack = exitBack * k;
          if (p >= 1) {
            if (pending) { const next = pending; pending = null; begin(next, false); }
            else { state = 'hidden'; anchor.visible = false; return; }
          }
        }
        pose(front, currentFront, false, t); pose(back, currentBack, true, t);
      }
    };
    TYPE.current = api;
    return api;
  };
})();
