/* app.js — navigation, HUD, text panel, and the per-beat choreography. */

(function () {
  'use strict';

  const canvas = document.getElementById('stage');
  const panel = document.getElementById('panel');
  const kickerEl = document.getElementById('kicker');
  const titleEl = document.getElementById('slideTitle');
  const bodyEl = document.getElementById('slideBody');
  const speakerEl = document.getElementById('speaker');
  const counterEl = document.getElementById('counter');
  const ticksEl = document.getElementById('ticks');
  const notesEl = document.getElementById('notes');
  const overviewEl = document.getElementById('overview');
  const helpEl = document.getElementById('help');
  const loaderEl = document.getElementById('loader');

  let index = -1;
  let locked = false;
  const BEATS = STORY.BEATS;

  ENGINE.init(canvas);
  const W = WORLD.build(ENGINE.scene);
  const room = (window.ROOM && ROOM.build)
    ? ROOM.build(ENGINE.scene, W)
    : null;

  const lights = (window.LIGHTS && LIGHTS.build)
    ? LIGHTS.build(ENGINE.scene, ENGINE.camera, W)
    : null;

  const brand = (window.BRANDING && BRANDING.build)
    ? BRANDING.build(ENGINE.scene, W)
    : null;
  if (brand && W.adoptBranding) {
    try { W.adoptBranding(brand.group); } catch (e) {}
  }

  const pieces = (window.PIECES && PIECES.build)
    ? PIECES.build(ENGINE.scene, W)
    : null;
  // the car token starts on 21 so it does not sit on branding's painted car
  if (pieces && pieces.tokens && pieces.tokens[3]) {
    try { pieces.tokens[3].placeAt(3, 21); } catch (e) {}
  }

  const cine = null;

  const pov = (window.POV && POV.build)
    ? POV.build(ENGINE, W, pieces)
    : null;

  const cap = (window.TYPE && TYPE.build)
    ? TYPE.build(ENGINE.scene, ENGINE.camera)
    : ((window.CAPTION && CAPTION.create) ? CAPTION.create(ENGINE.scene, ENGINE.camera) : null);
  if (cap) document.body.classList.add('scene-caption');

  const dice = (window.DICE && DICE.build)
    ? DICE.build(ENGINE.scene, W)
    : null;

  const turn = (window.TURN && TURN.build)
    ? TURN.build(ENGINE, W, pieces, pov, cap)
    : null;
  const company = (window.COMPANY && COMPANY.build)
    ? COMPANY.build(ENGINE.scene, W)
    : null;
  const game = (window.GAME && GAME.build)
    ? GAME.build(ENGINE.scene, W)
    : null;

  const MOOD = {
    s01: 'spotlight', s02: 'spotlight', s03: 'day', s04: 'day',
    s05: 'dawn', s06: 'night', s07: 'spotlight', s08: 'gold',
    s09: 'spotlight', s10: 'night', s11: 'gold', s12: 'day',
    s13: 'night', s14: 'finale', s15: 'boardtop', s16: 'boardtop',
    s17: 'gold', s18: 'finale'
  };

  /* ---------------- props choreography ---------------- */
  const reduce = ENGINE.reduce;

  function contentOf(beat) {
    return '<div class="scroll-fade"></div>';
  }

  function popIn(obj, delay) {
    obj.visible = true;
    if (reduce) {
      obj.scale.setScalar(1);
      return;
    }
    obj.scale.setScalar(0.72);
    ENGINE.animate({
      dur: 1.05,
      ease: 'out',
      tag: 'props',
      update: function (k, raw) {
        obj.scale.setScalar(0.72 + 0.28 * raw);
      }
    });
    // slight delayed lift
    const baseY = obj.userData.baseY === undefined ? obj.position.y : obj.userData.baseY;
    obj.userData.baseY = baseY;
    obj.position.y = baseY - 0.34;
    ENGINE.animate({
      dur: 1.2,
      ease: 'out',
      tag: 'props',
      update: function (k, raw) {
        obj.position.y = (baseY - 0.34) + 0.34 * raw;
      }
    });
  }

  function revealProps(list) {
    Object.keys(W.named).forEach(function (k) {
      W.named[k].visible = false;
      W.named[k].scale.setScalar(1);
    });
    (list || []).forEach(function (name, i) {
      if (name === 'players' || name === 'die1' || name === 'die2') return;
      const o = W.named[name];
      if (!o) return;
      if (o.userData.baseY === undefined) o.userData.baseY = o.position.y;
      o.position.y = o.userData.baseY;
      popIn(o, i * 0.04);
    });
  }

  /* ---------------- special acts ----------------
     Camera comes from the beat itself; these only animate props. */
  const acts = {
    title: function () {
      // the camera crane lives in pov.js; here we only let the dice settle
      const d1 = W.named.die1, d2 = W.named.die2;
      if (d1 && d2 && !reduce) {
        ENGINE.animate({
          dur: 4.6,
          ease: 'out',
          update: function (k, raw) {
            d1.rotation.x = 0.2 + (1 - raw) * 9;
            d1.rotation.z = raw * 3;
            d2.rotation.y = 1.2 + (1 - raw) * 7;
            d2.rotation.z = raw * 2.5;
          }
        });
      }
    },
    emptystreet: function () {},
    walk: function () {},
    chance: function () {
      const card = W.named.card0;
      if (card && !reduce) {
        card.rotation.y = -Math.PI * 0.5;
        ENGINE.animate({
          dur: 1.1,
          ease: 'outBack',
          update: function (k, raw) {
            card.rotation.y = -Math.PI * 0.5 * (1 - raw);
          }
        });
      }
    },
    threegates: function () {},
    pipes: function () {
      const pipes = W.named.pipes;
      if (!pipes) return;
      if (reduce) {
        pipes.position.y = W.const.TOP_Y;
        return;
      }
      pipes.position.y = -1.4;
      ENGINE.animate({
        dur: 1.6,
        ease: 'out',
        update: function (k, raw) {
          pipes.position.y = -1.4 + (1.4 + W.const.TOP_Y) * raw;
        }
      });
    },
    pricetag: function () {},
    mrbelow: function () {},
    decision: function () {},
    missing: function () {},
    discount: function () {
      const card = W.named.card1;
      if (card && !reduce) {
        card.rotation.y = Math.PI * 0.6;
        ENGINE.animate({
          dur: 1.2,
          ease: 'outBack',
          update: function (k, raw) {
            card.rotation.y = Math.PI * 0.6 * (1 - raw);
          }
        });
      }
    },
    policy: function () {},
    digital: function () {},
    recap: function () {
      gatherPlayers();
    },
    // 'question' is an ordinary speaker beat in the 18-beat story (s09)
    question: function () {},
    // the closing beat sends everyone back to GO
    end: function () {
      gatherPlayers();
    }
  };

  function gatherPlayers() {
    if (window.PIECES && PIECES.gather) {
      PIECES.gather(0, ENGINE.reduce ? 0.001 : 1.4);
      return;
    }
    if (!W.players || reduce) return;
    const kids = W.players.children;
    kids.forEach(function (tk, i) {
      const a = (i / kids.length) * Math.PI * 2;
      const tx = 11.65 + Math.cos(a + 2.2) * 1.5;
      const tz = 11.65 + Math.sin(a + 2.2) * 1.5;
      const fromX = tk.position.x, fromZ = tk.position.z;
      ENGINE.animate({
        dur: 2.0,
        ease: 'inOut',
        update: function (k, raw) {
          tk.position.x = fromX + (tx - fromX) * raw;
          tk.position.z = fromZ + (tz - fromZ) * raw;
          tk.position.y = W.const.TOP_Y + Math.sin(raw * Math.PI) * 0.25;
        }
      });
    });
  }

  /* ---------------- rendering a beat ---------------- */
  function renderText(beat, dir) {
    kickerEl.textContent = beat.kicker || '';
    titleEl.textContent = beat.title || '';
    bodyEl.innerHTML = (beat.body || []).map(function (p) {
      return '<p>' + p + '</p>';
    }).join('');
    notesEl.textContent = beat.notes || '';
    counterEl.textContent = String(index + 1).padStart(2, '0') + ' / ' + BEATS.length;

    panel.classList.remove('in');
    // force reflow so the animation restarts
    void panel.offsetWidth;
    panel.classList.add('in');
  }

  function buildTicks() {
    ticksEl.innerHTML = '';
    BEATS.forEach(function (b, i) {
      const t = document.createElement('button');
      t.className = 'tick';
      t.setAttribute('aria-label', 'Go to slide ' + (i + 1));
      t.addEventListener('click', function (e) {
        e.stopPropagation();
        goTo(i);
      });
      ticksEl.appendChild(t);
    });
    buildOverview();
  }

  function buildOverview() {
    overviewEl.innerHTML = '';
    BEATS.forEach(function (b, i) {
      const c = document.createElement('button');
      c.className = 'ov-card';
      c.innerHTML = '<span class="ov-num">' + String(i + 1).padStart(2, '0') + '</span>' +
        '<span class="ov-kick">' + (b.kicker || '') + '</span>' +
        '<span class="ov-title">' + (b.title || '') + '</span>';
      c.addEventListener('click', function () {
        overviewEl.classList.remove('open');
        goTo(i);
      });
      overviewEl.appendChild(c);
    });
  }

  function syncTicks() {
    const kids = ticksEl.children;
    for (let i = 0; i < kids.length; i++) {
      kids[i].classList.toggle('done', i < index);
      kids[i].classList.toggle('now', i === index);
    }
  }

  function goTo(i, opts) {
    opts = opts || {};
    i = Math.max(0, Math.min(BEATS.length - 1, i));
    if (i === index) return;
    const beat = BEATS[i];
    const forward = i > index;
    const from = index;
    index = i;

    renderText(beat, forward ? 1 : -1);
    if (cap && !turn) cap.set(beat, { instant: !!opts.instant });
    syncTicks();
    W.highlight(beat.highlight);
    // the set-piece first: the case plaque places itself beside it
    if (game) game.show(beat, { instant: !!opts.instant });
    if (company) company.show(beat);
    if (lights) lights.setMood(MOOD[beat.id] || 'spotlight', opts.instant ? 0 : 3.2);

    if (pov) {
      pov.setBeat(beat);
      if (turn) {
        turn.play(beat, { instant: !!opts.instant, fromIndex: from });
      } else {
        pov.enter(beat, { instant: !!opts.instant, fromIndex: from });
      }
      revealProps(beat.props);
      const act = acts[beat.act];
      if (act) act();
    } else if (opts.instant) {
      ENGINE.jumpCamera({ pos: beat.pos, look: beat.look });
      revealProps(beat.props);
      const act = acts[beat.act];
      if (act) act();
    } else {
      // props first, so they are standing when the camera arrives
      revealProps(beat.props);
      ENGINE.clearTweens('camera');
      ENGINE.moveCamera({ pos: beat.pos, look: beat.look, dur: reduce ? 0.05 : 1.9, arc: 0.45 });
      const act = acts[beat.act];
      if (act) act();
    }

    if (window.location.hash !== '#' + beat.id) {
      history.replaceState(null, '', '#' + beat.id);
    }
  }

  function next() { goTo(index + 1); }
  function prev() { goTo(index - 1); }

  /* ---------------- input ---------------- */
  window.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (k === 'ArrowRight' || k === ' ' || k === 'PageDown' || k === 'Enter') {
      e.preventDefault();
      next();
    } else if (k === 'ArrowLeft' || k === 'PageUp' || k === 'Backspace') {
      e.preventDefault();
      prev();
    } else if (k === 'Home') {
      goTo(0);
    } else if (k === 'End') {
      goTo(BEATS.length - 1);
    } else if (k === 'o' || k === 'O') {
      overviewEl.classList.toggle('open');
    } else if (k === 'n' || k === 'N') {
      document.body.classList.toggle('show-notes');
    } else if (k === 'h' || k === 'H') {
      document.body.classList.toggle('hide-hud');
    } else if (k === 'b' || k === '.') {
      document.body.classList.toggle('blackout');
    } else if (k === 'f' || k === 'F') {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
      } else if (document.exitFullscreen) document.exitFullscreen();
    } else if (k === '?') {
      helpEl.classList.toggle('open');
    } else if (/^[1-9]$/.test(k)) {
      goTo(parseInt(k, 10) - 1);
    } else if (k === '0') {
      goTo(9);
    }
  });

  canvas.addEventListener('click', function () {
    if (overviewEl.classList.contains('open')) {
      overviewEl.classList.remove('open');
      return;
    }
    next();
  });

  canvas.addEventListener('contextmenu', function (e) {
    e.preventDefault();
    prev();
  });

  document.getElementById('next').addEventListener('click', function (e) {
    e.stopPropagation(); next();
  });
  document.getElementById('prev').addEventListener('click', function (e) {
    e.stopPropagation(); prev();
  });

  // touch swipe
  let touchX = null;
  window.addEventListener('touchstart', function (e) {
    touchX = e.touches[0].clientX;
  }, { passive: true });
  window.addEventListener('touchend', function (e) {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    if (Math.abs(dx) > 60) (dx < 0 ? next() : prev());
    touchX = null;
  }, { passive: true });

  /* ---------------- ambient frame work ---------------- */
  ENGINE.onFrame = function (dt, t) {
    W.pulse(t);
    if (room && room.update) room.update(dt, t);
    if (lights) lights.update(dt, t);
    if (brand && brand.update) brand.update(dt, t);
    if (company && company.update) company.update(dt, t);
    if (game && game.update) game.update(dt, t);
    if (pieces && pieces.update) pieces.update(dt, t);
    if (dice && dice.update) dice.update(dt, t);
    if (turn && turn.update) turn.update(dt, t);
    if (pov) pov.update(dt, t);
    /* first person: a token that stands right against the lens (another
       player sharing our street) is taken out of shot; every other token is
       shown. Recomputed every frame (as a fade), so a piece comes back as the
       lens moves on. The active piece's own visibility belongs to pov.js. */
    if (pieces && pieces.tokens) {
      const cx = ENGINE.camera.position.x;
      const cz = ENGINE.camera.position.z;
      const low = ENGINE.camera.position.y < 4.5;
      const activeIdx = (pov && pov.activeIndex) ? pov.activeIndex() : -1;
      for (let i = 0; i < pieces.tokens.length; i++) {
        if (i === activeIdx) continue;
        const g = pieces.tokens[i] && pieces.tokens[i].group;
        if (!g) continue;
        const dx = g.position.x - cx;
        const dz = g.position.z - cz;
        // fade out between 3.2 and 2.4 units from the lens (eased in pieces.js)
        const k = low ? Math.min(1, Math.max(0, (Math.hypot(dx, dz) - 2.4) / 0.8)) : 1;
        if (typeof pieces.tokens[i].fadeTo === 'function') pieces.tokens[i].fadeTo(k);
        else g.visible = k > 0.5;
      }
    }
    if (cap) cap.update(dt, t);
  };

  /* ---------------- boot ---------------- */
  buildTicks();

  const wanted = STORY.indexOf((window.location.hash || '').replace('#', ''));

  setTimeout(function () {
    loaderEl.classList.add('gone');
    // s01 opens on pov.js's own crane from high above the piece
    goTo(wanted, { instant: wanted !== 0 });
  }, 900);
})();
