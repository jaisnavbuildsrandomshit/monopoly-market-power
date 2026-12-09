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

  const lights = (window.LIGHTS && LIGHTS.build)
    ? LIGHTS.build(ENGINE.scene, ENGINE.camera, W)
    : null;

  const MOOD = {
    s01: 'spotlight', s02: 'spotlight', s03: 'day', s04: 'day',
    s05: 'dawn', s06: 'night', s07: 'spotlight', s08: 'gold',
    s09: 'spotlight', s10: 'night', s11: 'gold', s12: 'day',
    s13: 'night', s14: 'finale', s15: 'boardtop', s16: 'boardtop'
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
    obj.scale.setScalar(0.0001);
    ENGINE.animate({
      dur: 0.62,
      ease: 'outBack',
      update: function (k, raw) {
        obj.scale.setScalar(Math.max(0.0001, raw));
      }
    });
    // slight delayed lift
    const baseY = obj.userData.baseY === undefined ? obj.position.y : obj.userData.baseY;
    obj.userData.baseY = baseY;
    obj.position.y = baseY - (reduce ? 0 : 0.4);
    ENGINE.animate({
      dur: 0.75,
      ease: 'out',
      update: function (k, raw) {
        obj.position.y = (baseY - 0.4) + 0.4 * raw;
      }
    });
  }

  function revealProps(list) {
    Object.keys(W.named).forEach(function (k) {
      W.named[k].visible = false;
      W.named[k].scale.setScalar(1);
    });
    (list || []).forEach(function (name, i) {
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
      // low aerial crane down onto GO
      ENGINE.jumpCamera({ pos: [0, 17, 22], look: [0, 0, 0] });
      ENGINE.clearTweens();
      const b = BEATS[0];
      ENGINE.moveCamera({ pos: b.pos, look: b.look, dur: 3.6, arc: 0 });
      const d1 = W.named.die1, d2 = W.named.die2;
      if (d1 && d2 && !reduce) {
        ENGINE.animate({
          dur: 3.4,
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
    question: function () {
      gatherPlayers();
    },
    end: function () {}
  };

  function gatherPlayers() {
    if (window.PIECES && PIECES.gather) {
      PIECES.gather(0);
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
    index = i;

    renderText(beat, forward ? 1 : -1);
    syncTicks();
    W.highlight(beat.highlight);
    if (lights) lights.setMood(MOOD[beat.id] || 'spotlight', opts.instant ? 0 : 1.4);

    if (opts.instant) {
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
    if (lights) lights.update(dt, t);
    if (window.PIECES && PIECES.update) PIECES.update(dt, t);
    if (W.players && W.players.visible) {
      W.players.children.forEach(function (tk) {
        const ph = tk.userData.phase || 0;
        tk.position.y = W.const.TOP_Y + Math.sin(t * 1.6 + ph) * 0.03;
      });
    }
  };

  /* ---------------- boot ---------------- */
  buildTicks();

  const wanted = STORY.indexOf((window.location.hash || '').replace('#', ''));

  setTimeout(function () {
    loaderEl.classList.add('gone');
    goTo(wanted, { instant: true });
    if (wanted === 0) {
      // replay the opening crane from high above the board
      ENGINE.jumpCamera({ pos: [0, 17, 22], look: [0, 0, 0] });
      ENGINE.moveCamera({ pos: BEATS[0].pos, look: BEATS[0].look, dur: 3.6, arc: 0 });
    }
  }, 320);
})();
