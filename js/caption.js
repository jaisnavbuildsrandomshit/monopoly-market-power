/* caption.js — in-world floating caption plate: a physical card hanging in
   camera view-space, built as a Canvas2D texture on a plane. No DOM, no CSS. */

(function () {
  'use strict';

  const CAPTION = (window.CAPTION = {});

  const CREAM = '#fbf4e2';
  const INK = '#1d1d1d';
  const INK_SOFT = '#3a352c';
  const RED = '#d8262c';

  const CFG = {
    distance: 3.05,      // units in front of the camera the plate hangs at
    widthFrac: 0.56,      // fraction of the frustum width the plate occupies
    plateAspect: 2.5,     // plate width / height (texture + geometry)
    vOffsetFrac: 0.52,    // how far down from frame-centre, as a fraction of half-height
    tiltX: -0.045,
    tiltZ: 0.02,
    maxChars: 46,         // soft line-length cap used to pick wrap width
    maxBodyLines: 3
  };

  /* ---------- text layout helpers (canvas measurement only) ---------- */

  function wrapText(ctx, text, maxWidth) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let line = '';
    for (let i = 0; i < words.length; i++) {
      const test = line ? line + ' ' + words[i] : words[i];
      if (line && ctx.measureText(test).width > maxWidth) {
        lines.push(line);
        line = words[i];
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  // Forces a trailing ellipsis to mark a cut line, trimming only if needed to fit.
  function markTruncated(ctx, text, maxWidth) {
    let s = text;
    while (s.length > 1 && ctx.measureText(s + '…').width > maxWidth) {
      s = s.slice(0, -1);
    }
    return s.replace(/\s+$/, '') + '…';
  }

  function drawTracked(ctx, text, x, y, tracking) {
    let cx = x;
    for (let i = 0; i < text.length; i++) {
      ctx.fillText(text[i], cx, y);
      cx += ctx.measureText(text[i]).width + tracking;
    }
    return cx - x;
  }

  // Measures a layout at a given font-scale; does not draw.
  function measureLayout(ctx, beat, innerW, availH, scale) {
    const kickerSize = Math.max(14, Math.round(18 * scale));
    const titleSize = Math.max(20, Math.round(34 * scale));
    const titleLH = Math.round(titleSize * 1.18);
    const bodySize = Math.max(13, Math.round(19 * scale));
    const bodyLH = Math.round(bodySize * 1.38);

    const kickerFont = '700 ' + kickerSize + 'px "Trebuchet MS", Arial, sans-serif';
    const titleFont = '700 ' + titleSize + 'px Georgia, "Times New Roman", serif';
    const bodyFont = '400 ' + bodySize + 'px "Trebuchet MS", "Segoe UI", Arial, sans-serif';

    ctx.font = titleFont;
    const titleWrapW = Math.min(innerW, CFG.maxChars * titleSize * 0.52);
    let titleLines = wrapText(ctx, beat.title, titleWrapW);
    if (titleLines.length > 2) {
      titleLines = titleLines.slice(0, 2);
      titleLines[1] = markTruncated(ctx, titleLines[1], titleWrapW);
    }

    ctx.font = bodyFont;
    const bodyWrapW = Math.min(innerW, CFG.maxChars * bodySize * 0.52);
    const rawParagraphs = (beat.body || []).slice(0, 3).map(function (p) {
      return wrapText(ctx, p, bodyWrapW);
    });

    let remaining = CFG.maxBodyLines;
    const paragraphs = [];
    for (let i = 0; i < rawParagraphs.length && remaining > 0; i++) {
      const p = rawParagraphs[i];
      if (p.length <= remaining) {
        paragraphs.push(p);
        remaining -= p.length;
      } else {
        const cut = p.slice(0, remaining);
        cut[cut.length - 1] = markTruncated(ctx, cut[cut.length - 1], bodyWrapW);
        paragraphs.push(cut);
        remaining = 0;
      }
    }

    const kickerBlock = beat.kicker ? kickerSize + 14 : 0;
    const titleBlock = titleLines.length ? titleLines.length * titleLH + 12 : 0;
    let bodyBlock = 0;
    paragraphs.forEach(function (p, i) {
      bodyBlock += p.length * bodyLH + (i > 0 ? 8 : 0);
    });

    const totalH = kickerBlock + titleBlock + bodyBlock;
    return {
      fits: totalH <= availH,
      kickerSize, kickerFont, titleSize, titleFont, titleLH,
      bodySize, bodyFont, bodyLH,
      titleLines, paragraphs
    };
  }

  function buildLayout(ctx, beat, innerW, availH) {
    let scale = 1;
    let layout = measureLayout(ctx, beat, innerW, availH, scale);
    let tries = 0;
    while (!layout.fits && tries < 5) {
      scale *= 0.88;
      layout = measureLayout(ctx, beat, innerW, availH, scale);
      tries++;
    }
    return layout;
  }

  function drawPlate(ctx, W, H, beat) {
    ctx.clearRect(0, 0, W, H);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    const margin = 24; // room for the baked-in drop shadow
    const cardX = margin, cardY = margin;
    const cardW = W - margin * 2, cardH = H - margin * 2;
    const radius = 20;

    ctx.save();
    ctx.shadowColor = 'rgba(12, 8, 4, 0.5)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = CREAM;
    ENGINE.roundRect(ctx, cardX, cardY, cardW, cardH, radius);
    ctx.fill();
    ctx.restore();

    ctx.lineWidth = 4;
    ctx.strokeStyle = INK;
    ENGINE.roundRect(ctx, cardX, cardY, cardW, cardH, radius);
    ctx.stroke();

    const inset = 14;
    ctx.save();
    ctx.setLineDash([7, 6]);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(29,29,29,0.5)';
    ENGINE.roundRect(ctx, cardX + inset, cardY + inset, cardW - inset * 2, cardH - inset * 2, radius * 0.6);
    ctx.stroke();
    ctx.restore();

    const textX = cardX + inset + 24;
    const innerW = cardW - (inset + 24) * 2;
    const topPad = 42, bottomPad = 26;
    const availH = cardH - topPad - bottomPad;

    const layout = buildLayout(ctx, beat, innerW, availH);
    let cursorY = cardY + topPad;

    if (beat.kicker) {
      ctx.fillStyle = RED;
      ctx.font = layout.kickerFont;
      drawTracked(ctx, String(beat.kicker).toUpperCase(), textX, cursorY + layout.kickerSize * 0.72, 2.2);
      cursorY += layout.kickerSize + 14;
    }

    ctx.fillStyle = INK;
    ctx.font = layout.titleFont;
    layout.titleLines.forEach(function (ln) {
      ctx.fillText(ln, textX, cursorY + layout.titleLH * 0.78);
      cursorY += layout.titleLH;
    });
    cursorY += 10;

    ctx.fillStyle = INK_SOFT;
    ctx.font = layout.bodyFont;
    layout.paragraphs.forEach(function (p, pi) {
      if (pi > 0) cursorY += 8;
      p.forEach(function (ln) {
        ctx.fillText(ln, textX, cursorY + layout.bodyLH * 0.74);
        cursorY += layout.bodyLH;
      });
    });
  }

  /* ---------- the floating plate ---------- */

  CAPTION.create = function (scene, camera) {
    const group = new THREE.Group();
    group.renderOrder = 999;
    scene.add(group);

    const geo = new THREE.PlaneGeometry(1, 1 / CFG.plateAspect, 1, 1);
    const mat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthTest: false,  // always reads on top: never clips through board geometry
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 999;
    mesh.visible = false;
    group.add(mesh);

    let texAspect = CFG.plateAspect;
    let currentTex = null;
    let entryScale = 1;
    let riseOffset = 0;
    const seed = Math.random() * Math.PI * 2;

    const _fwd = new THREE.Vector3();
    const _up = new THREE.Vector3();
    const _anchor = new THREE.Vector3();

    // The camera has no parent, so its quaternion is already world-space —
    // no need to wait on matrixWorld (which updates later in the render call).
    function computeAnchor() {
      _fwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
      _up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      const halfH = CFG.distance * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      _anchor.copy(camera.position)
        .addScaledVector(_fwd, CFG.distance)
        .addScaledVector(_up, -halfH * CFG.vOffsetFrac);
      return halfH;
    }

    // seed the rig so it doesn't fly in from the origin on first update
    computeAnchor();
    group.position.copy(_anchor);
    group.quaternion.copy(camera.quaternion);

    function buildTexture(beat) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2) * 2;
      const logicalW = 1000;
      const logicalH = Math.round(logicalW / CFG.plateAspect);
      const texW = Math.round(logicalW * dpr);
      const texH = Math.round(logicalH * dpr);
      const tex = ENGINE.canvasTexture(texW, texH, function (ctx) {
        ctx.scale(dpr, dpr);
        drawPlate(ctx, logicalW, logicalH, beat);
      });
      return { tex: tex, aspect: logicalW / logicalH };
    }

    function playEntry(instant) {
      mesh.visible = true;
      ENGINE.clearTweens('caption-entry');
      if (ENGINE.reduce || instant) {
        mat.opacity = 1;
        entryScale = 1;
        riseOffset = 0;
        return;
      }
      mat.opacity = 0;
      entryScale = 0.9;
      riseOffset = -0.18;
      ENGINE.animate({
        dur: 0.6,
        ease: 'outBack',
        tag: 'caption-entry',
        update: function (k, raw) {
          mat.opacity = Math.min(1, raw);
          entryScale = 0.9 + 0.1 * k;
          riseOffset = -0.18 * (1 - k);
        },
        done: function () {
          mat.opacity = 1;
          entryScale = 1;
          riseOffset = 0;
        }
      });
    }

    const api = {};

    api.set = function (beat, opts) {
      opts = opts || {};
      beat = beat || {};
      const hasText = !!(beat.kicker || beat.title || (beat.body && beat.body.length));
      const keepIfBleed = beat.act === 'recap' || beat.act === 'end';
      if (!hasText && !keepIfBleed) {
        api.hide(opts);
        return;
      }

      const built = buildTexture(beat);
      if (currentTex) currentTex.dispose();
      currentTex = built.tex;
      texAspect = built.aspect;
      mat.map = currentTex;
      mat.needsUpdate = true;

      if (opts.instant || ENGINE.reduce) {
        computeAnchor();
        group.position.copy(_anchor);
        group.quaternion.copy(camera.quaternion);
      }
      playEntry(opts.instant);
    };

    api.hide = function (opts) {
      opts = opts || {};
      ENGINE.clearTweens('caption-entry');
      if (ENGINE.reduce || opts.instant) {
        mat.opacity = 0;
        mesh.visible = false;
        return;
      }
      const from = mat.opacity;
      ENGINE.animate({
        dur: 0.35,
        ease: 'out',
        tag: 'caption-entry',
        update: function (k, raw) { mat.opacity = from * (1 - raw); },
        done: function () { mesh.visible = false; }
      });
    };

    api.update = function (dt, t) {
      if (!mesh.visible) return;

      const halfH = computeAnchor();
      const halfW = halfH * camera.aspect;

      if (ENGINE.reduce) {
        group.position.copy(_anchor);
        group.quaternion.copy(camera.quaternion);
      } else {
        const posF = 1 - Math.pow(0.0015, dt);  // slow drag: gives the parallax lag
        const rotF = 1 - Math.pow(0.02, dt);    // faster catch-up on orientation
        group.position.lerp(_anchor, posF);
        group.quaternion.slerp(camera.quaternion, rotF);
      }

      const plateW = 2 * halfW * CFG.widthFrac;
      const plateH = plateW / texAspect;
      mesh.scale.set(plateW * entryScale, plateH * entryScale, 1);

      const driftX = ENGINE.reduce ? 0 : Math.sin(t * 0.7 + seed) * 0.01;
      const driftZ = ENGINE.reduce ? 0 : Math.cos(t * 0.55 + seed * 1.4) * 0.008;
      mesh.rotation.set(CFG.tiltX + driftX, 0, CFG.tiltZ + driftZ);
      mesh.position.y = riseOffset + (ENGINE.reduce ? 0 : Math.sin(t * 0.9 + seed) * 0.008);
    };

    return api;
  };
})();
