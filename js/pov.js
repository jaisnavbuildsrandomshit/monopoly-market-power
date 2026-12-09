/* pov.js — the camera IS the piece, shot like film.
   We stand at a token's eye line and ride it round the board. Moves between
   beats are slow eased dollies from wherever the camera is right now, with a
   lifted arc in the middle and a soft settle at the end. While a beat holds,
   the camera breathes, drifts a hair, and does one slow thing per act: a
   push-in, a track along the street, a small orbit, or a crane.

   Public API (wired in app.js):
     POV.build(engine, world, pieces) -> POV
     POV.enter(beat, { instant, fromIndex })
      POV.update(dt, t)
      POV.setBeat(beat)
      POV.focusDice(true|false)                    // temporary centre-board gaze
      POV.follow(true|false[, tokenIndex])         // chase cam while a piece walks
      POV.followActive()                           // true while following / easing out
      POV.activeIndex()                            // token the lens belongs to
      POV.options = { moveScale, holdDrift, orbit }   // pacing knobs
     POV.debug()                                     // read-only snapshot */

(function () {
  'use strict';

  const POV = (window.POV = {});

  /* pacing knobs for the main session: moveScale stretches every move,
     holdDrift scales breath/handheld/gaze drift, orbit scales orbit sweeps */
  POV.options = { moveScale: 1, holdDrift: 1, orbit: 1, minPitch: 18 };

  /* ---------------- constants ---------------- */
  const DEG = Math.PI / 180;
  const EYE = 1.5;                  // eye line above the board face
  const CRANE = 7.0;                // title opens this far above the eye line
  const PITCH_MIN = 5 * DEG;        // hard floor for POV.options.minPitch (default 18)
  /* working floor. With a 55 deg vertical FOV the top of frame sits
     (27.5 - pitch) deg above level; 21 deg leaves some room beyond the board
     while avoiding a foreground-heavy, downward-looking street shot.
     POV.options.minPitch tunes it inside the 18..62 deg band. */
  function pitchMin() {
    const o = POV.options && POV.options.minPitch;
    return clamp((typeof o === 'number' ? o : 26) * DEG, PITCH_MIN, PITCH_MAX);
  }
  const PITCH_MAX = 62 * DEG;       // never steeper than this
  const AIM_DROP = 0.55;            // aim stays at least this far below the lens
  const WALL = 51.5;                // room walls sit at |x|,|z| = 52
  const FLOOR_Y = 1.2;
  const NEAR_TILE = 2.6;            // closer than this: look across the board
  const STREET_INWARD = 0.42;       // share the settled frame with the board centre
  const CENTRE_Y = 0.35;
  const TILE_Y = 0.5;
  const TILE_STEP = 0.62;           // seconds per tile requested for walks
  const DUR_MIN = 3.0, DUR_MAX = 4.8, DUR_TITLE = 4.5;
  // a cross-board move cranes up and over the field (and Mr Monopoly)
  const LIFT_MIN = 0.4, LIFT_MAX = 2.6;
  const TOKEN_SMOOTH = 0.45;        // critically damped follow of the walking token
  const TOKEN_MAX_SPEED = 3.6;      // units / s: the lens never races, even if the piece does
  const AIM_SMOOTH = 1.0;           // gaze target glide when it changes
  const PAN_MAX = 24 * DEG;         // rad / s: the gaze never whips round
  const AIM_RANGE_MAX = 6.0;        // units / s: gaze range glide cap
  const OUT_TAU = 0.12;             // final de-jerk filter (rapid navigation)
  const POS_RATE_MAX = 6.0;         // units / s ceiling on the lens
  const ANG_RATE_MAX = 30 * DEG;    // rad / s ceiling on pan / tilt
  const DICE_PAN_MAX = 105 * DEG;   // a roll lasts only ~1.4 s; still ease, never snap

  const SPEAKERS = {
    'opening': 0,
    'speaker 1': 0, 'speaker 2': 1, 'speaker 3': 2,
    'speaker 4': 3, 'speaker 5': 4, 'speaker 6': 5,
    'sources': 5
  };

  /* Shot language per act, all first person.
     rise   : height above the eye line (crane)
     tilt   : extra degrees of downward tilt
     track  : slide along the edge, direction of play, during the hold (units / s)
     (the gaze itself always leads down the street: see rawAim)
     push   : creep along the view ray during the hold (units / s)
     orbit  : degrees swept round the piece at `radius` during the hold
     board  : degrees swept round the board centre during the hold
     cut    : the one deliberate instant cut */
  const SHOT = {
    title:       { },
    emptystreet: { track: 0.035 },
    walk:        { track: 0.035 },
    mrbelow:     { track: 0.03 },
    chance:      { push: 0.05 },
    threegates:  { rise: 0.9, tilt: 3 },
    decision:    { rise: 1.1, tilt: 3 },
    pipes:       { push: 0.04 },
    missing:     { push: 0.03 },
    question:    { rise: 1.2, push: 0.025 },
    pricetag:    { orbit: 8, radius: 0.9 },
    discount:    { orbit: 7, radius: 0.9 },
    policy:      { orbit: 9, radius: 0.9 },
    recap:       { rise: 4.2, board: 9 },
    end:         { rise: 6.4, board: 10 },
    digital:     { cut: true }
  };

  /* beats where the whole group is in shot: look at the middle of the board */
  // ('question' used to close the deck; in the 18-beat story it is a single
  //  speaker's beat with its own set-piece, so it is no longer a group shot)
  const GROUP = { title: true, recap: true, end: true };

  const ORBIT_PERIOD = 44;          // s, there-and-back for piece orbits
  const BOARD_PERIOD = 64;          // s, there-and-back for board orbits

  /* ---------------- state ---------------- */
  let E = null, Wd = null, Pc = null, cam = null;
  let TOP_Y = 0.55;
  let active = -1;
  let clock = 0;
  let entered = false;
  let lastT = 0;

  const V = function () { return new THREE.Vector3(); };

  const state = {
    beat: null,
    hasPose: false,
    pose: { pos: null, yaw: 0, pitch: 30 * DEG },   // unadorned output pose
    move: null,
    holdStart: 0,
    tok: { x: 0, z: 0, vx: 0, vz: 0, init: false },
    aim: { x: 0, y: CENTRE_Y, z: 0, ang: 0, dist: 5, va: 0, vd: 0, vy: 0, init: false },
    diceFocus: { on: false, mix: 0, velocity: 0 },
    /* chase cam while the active piece walks: mix eases 0..1, the rest is the
       smoothed chase rig (token position, heading, look-ahead) */
    follow: { on: false, mix: 0, vel: 0, idx: -1, init: false,
      x: 0, z: 0, vx: 0, vz: 0, head: 0, vh: 0 },
    comp: { v: 0, vel: 0 },                          // composition yaw offset
    lead: { x: -1, z: 0 },
    last: null                                      // last frame for debug
  };

  // scratch
  let _goal = null, _tmp = null, _dir = null, _look = null;

  /* ---------------- helpers ---------------- */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function clamp01(v) { return clamp(v, 0, 1); }
  function mod40(i) { return ((Math.round(i) % 40) + 40) % 40; }

  function inOut(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function shortAngle(a, b) {
    let d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  /* critically damped spring (Unity SmoothDamp), per axis, optional speed cap */
  function damp(cur, target, vel, st, dt, maxSpeed) {
    if (dt <= 0) return [cur, vel];
    const omega = 2 / Math.max(0.0001, st);
    const x = omega * dt;
    const ex = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const orig = target;
    let change = cur - target;
    if (maxSpeed) {
      const mc = maxSpeed * st;
      change = clamp(change, -mc, mc);
      target = cur - change;
    }
    const temp = (vel + omega * change) * dt;
    let nv = (vel - omega * temp) * ex;
    let out = target + (change + temp) * ex;
    if ((orig - cur > 0) === (out > orig)) { out = orig; nv = 0; }
    return [out, nv];
  }

  /* zero-velocity-start creep with soft saturation at `cap` */
  function creep(h, speed, cap) {
    if (h <= 0 || speed <= 0) return 0;
    const tau = 1.6;
    const raw = speed * (h - tau * (1 - Math.exp(-h / tau)));
    return cap * (1 - Math.exp(-raw / cap));
  }

  /* 0 -> 1 -> 0 sweep that starts and turns with zero velocity */
  function sweep(h, period) {
    if (h <= 0) return 0;
    return 0.5 * (1 - Math.cos((Math.PI * 2 * h) / period));
  }

  function pieces() { return Pc || window.PIECES || null; }

  function tokens() {
    const p = pieces();
    if (!p) return null;
    if (p.tokens) return p.tokens;
    if (p.api && p.api.tokens) return p.api.tokens;
    return null;
  }

  function indexFor(beat) {
    const key = ((beat && beat.speaker) || '').toLowerCase().trim();
    return key in SPEAKERS ? SPEAKERS[key] : -1;
  }

  function shotOf(beat) { return SHOT[(beat && beat.act) || ''] || {}; }

  function rawTokenPos(out) {
    const t = tokens();
    const tk = t && t[active >= 0 ? active : 0];
    if (!tk) return out.set(0, TOP_Y, 0);
    if (tk._base) return out.set(tk._base.x, TOP_Y, tk._base.z);
    return out.set(tk.group.position.x, TOP_Y, tk.group.position.z);
  }

  function tilePos(i) {
    if (!Wd || !Wd.tileAt) return null;
    const lay = Wd.tileAt(mod40(i));
    return lay ? lay.pos : null;
  }

  /* direction of play at the tile under the token (unit xz) */
  function playTangent(tileIndex) {
    const a = tilePos(tileIndex), b = tilePos(tileIndex + 1);
    if (!a || !b) return { x: -1, z: 0 };
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    return { x: dx / l, z: dz / l };
  }

  function activeTileIndex() {
    const t = tokens();
    const tk = t && t[active >= 0 ? active : 0];
    return tk && typeof tk.tileIndex === 'number' ? tk.tileIndex : 0;
  }

  /* raw gaze target:
      - group beats (title / recap / question / end): the middle of the board;
      - the highlight tile if it is more than NEAR_TILE away from the piece;
      - otherwise 2-3 tiles ahead, angled into the board enough to show its
        centre without losing the neighbouring street or the token-eye view */
  function rawAim(beat, tx, tz, out, tileIdx) {
    if (GROUP[(beat && beat.act) || ''] || !Wd || !Wd.tileAt) return out.set(0, CENTRE_Y, 0);
    // the beat's on-board set-piece (game.js) is the subject when there is one
    const G = window.GAME;
    if (G && G.stage && beat && G.stage.id === beat.id) {
      return out.set(G.stage.x, TOP_Y + 0.55, G.stage.z);
    }
    const hi = beat && typeof beat.highlight === 'number' ? beat.highlight : -1;
    if (hi >= 0) {
      const p = tilePos(hi);
      if (p && Math.hypot(p[0] - tx, p[1] - tz) > NEAR_TILE) {
        return out.set(p[0], TILE_Y, p[1]);
      }
    }
    const i = typeof tileIdx === 'number' ? tileIdx : activeTileIndex();
    const a = tilePos(i + 2), b = tilePos(i + 3);
    return out.set(
      (a[0] + b[0]) * 0.5 * (1 - STREET_INWARD),
      TILE_Y + (CENTRE_Y - TILE_Y) * STREET_INWARD,
      (a[1] + b[1]) * 0.5 * (1 - STREET_INWARD)
    );
  }

  /* ---- the lens is inside the active piece: hide it at eye level ---- */
  const HIDE_RISE = 0.6;            // above this the camera has risen out of the piece
  const HIDE_NEAR = 1.3;            // horizontal distance that counts as "inside"
  let hidden = null;                // { tk, prev } — remembered visibility

  function restoreHidden() {
    // always back to visible: app.js may have hidden this piece while it was
    // someone else's neighbour, and that must not stick once it is ours
    if (hidden && hidden.tk && hidden.tk.group) hidden.tk.group.visible = true;
    hidden = null;
  }

  function syncTokenVisibility(cx, cy, cz) {
    const t = tokens();
    const tk = t && t[active >= 0 ? active : 0];
    if (hidden && hidden.tk !== tk) restoreHidden();
    if (!tk || !tk.group) return;
    const rise = cy - (TOP_Y + EYE);
    const d = Math.hypot(cx - tk.group.position.x, cz - tk.group.position.z);
    if (typeof tk.fadeTo === 'function') {
      // fade the piece we are inside: gone within ~0.9, whole beyond ~1.7
      const k = rise > HIDE_RISE ? 1 : clamp01((d - 0.9) / (HIDE_NEAR + 0.4 - 0.9));
      tk.fadeTo(k);
      return;
    }
    const inside = rise <= HIDE_RISE && d <= HIDE_NEAR;
    if (inside && !hidden) {
      hidden = { tk: tk, prev: tk.group.visible };
      tk.group.visible = false;
    } else if (!inside && hidden) {
      restoreHidden();
    }
  }

  /* props the lens must never sit inside (branding.js jail cell + its sign
     reach ~1.45 above the board at the Jail corner) */
  const KEEP_OUT = [
    { x: -12.0, z: 12.0, r: 1.45, top: 1.9 },              // jail cell: slide toward the centre
    { x: -1.42, z: -2.98, r: 1.35, top: 3.3, radial: true } // Mr Monopoly: slide away from him
  ];

  function clampPos(p) {
    p.x = clamp(p.x, -WALL, WALL);
    p.z = clamp(p.z, -WALL, WALL);
    if (p.y < FLOOR_Y) p.y = FLOOR_Y;
    for (let i = 0; i < KEEP_OUT.length; i++) {
      const k = KEEP_OUT[i];
      if (p.y > TOP_Y + k.top) continue;
      const dx = p.x - k.x, dz = p.z - k.z;
      if (dx * dx + dz * dz >= k.r * k.r) continue;
      // slide toward the board centre (or straight away) until clear of the disc
      let ux, uz;
      if (k.radial) {
        const dl = Math.hypot(dx, dz) || 1;
        ux = dx / dl; uz = dz / dl;
      } else {
        const cl = Math.hypot(k.x, k.z) || 1;
        ux = -k.x / cl; uz = -k.z / cl;
      }
      const b = dx * ux + dz * uz, c = dx * dx + dz * dz - k.r * k.r;
      const t = -b + Math.sqrt(Math.max(0, b * b - c));
      p.x += ux * t; p.z += uz * t;
    }
    return p;
  }

  /* yaw/pitch from a lens position to an aim point, with the aim kept
     AIM_DROP below the lens and the pitch inside the no-horizon band */
  function aimAngles(pos, aim, tilt, out) {
    const ay = Math.min(aim.y, pos.y - AIM_DROP);
    const dx = aim.x - pos.x, dz = aim.z - pos.z;
    const hd = Math.max(0.01, Math.hypot(dx, dz));
    out.yaw = Math.atan2(dx, dz);
    out.pitch = clamp(Math.atan2(pos.y - ay, hd) + (tilt || 0), pitchMin(), PITCH_MAX);
    return out;
  }

  /* ---------------- per-frame goal ---------------- */
  /* Where the camera wants to be for the current beat at hold time h.
     Rides the smoothed token; every hold motion starts at zero velocity. */
  function computeGoal(h, live, out) {
    const beat = state.beat || {};
    const S = shotOf(beat);
    const opt = POV.options;
    const tx = state.tok.x, tz = state.tok.z;

    out.pos.set(tx, TOP_Y + EYE + (S.rise || 0), tz);
    out.aim.set(state.aim.x, state.aim.y, state.aim.z);
    out.tilt = (S.tilt || 0) * DEG;

    // horizontal gaze from the piece
    let gx = out.aim.x - tx, gz = out.aim.z - tz;
    const gl = Math.hypot(gx, gz) || 1;
    gx /= gl; gz /= gl;

    // orbit around the piece: the piece is the pivot, the lens sits behind it
    if (S.radius) {
      const th = live ? (S.orbit || 0) * DEG * (opt.orbit === undefined ? 1 : opt.orbit) * sweep(h, ORBIT_PERIOD) : 0;
      const c = Math.cos(th), s = Math.sin(th);
      const bx = -gx, bz = -gz;
      out.pos.x += (bx * c - bz * s) * S.radius;
      out.pos.z += (bx * s + bz * c) * S.radius;
    }

    if (live && h > 0) {
      // track along the edge, in the direction the gaze is leading
      if (S.track) {
        const d = creep(h, S.track, 0.9);
        out.pos.x += state.lead.x * d;
        out.pos.z += state.lead.z * d;
      }
      // push-in along the view ray
      if (S.push) {
        const d = creep(h, S.push, 1.6);
        _dir.set(out.aim.x - out.pos.x, Math.min(out.aim.y, out.pos.y - AIM_DROP) - out.pos.y, out.aim.z - out.pos.z);
        const l = _dir.length();
        if (l > 0.001) {
          _dir.multiplyScalar(1 / l);
          out.pos.addScaledVector(_dir, Math.min(d, l * 0.25));
          const floor = TOP_Y + EYE + (S.rise || 0) - 0.4;
          if (out.pos.y < floor) out.pos.y = floor;
        }
      }
      // slow orbit over the whole board, pivoting on the board centre
      if (S.board) {
        const th = S.board * DEG * (opt.orbit === undefined ? 1 : opt.orbit) * sweep(h, BOARD_PERIOD);
        const c = Math.cos(th), s = Math.sin(th);
        const x = out.pos.x, z = out.pos.z;
        out.pos.x = x * c - z * s;
        out.pos.z = x * s + z * c;
      }
    }

    clampPos(out.pos);
    return out;
  }

  /* ---------------- chase cam ---------------- */
  const FOLLOW_BACK = 2.75;         // behind the walking piece
  const FOLLOW_UP = 2.05;           // lens height above the board face
  const FOLLOW_OUT = 0.55;          // outboard of the street, so the board fills the frame
  const FOLLOW_AHEAD = 3.4;         // look-ahead along the route
  const FOLLOW_IN = 0.85;           // s, ease into the chase
  const FOLLOW_OUT_T = 1.25;        // s, ease back to the beat's own gaze
  const FOLLOW_TURN = 100 * DEG;    // rad / s, heading glide round the corners
  let _chase = null;

  function followToken() {
    const t = tokens();
    const f = state.follow;
    return t && t[f.idx >= 0 ? f.idx : (active >= 0 ? active : 0)];
  }

  /* heading the piece is travelling: towards the tile two hops ahead on its
     route, or, when standing, the way it was last going */
  function routeHeading(tk, x, z, fallback) {
    const mv = tk && tk._mv;
    if (mv && mv.path && mv.path.length) {
      const i = Math.min(mv.path.length - 1, mv.step + 1);
      const p = tilePos(mv.path[i]);
      if (p) {
        const dx = p[0] - x, dz = p[1] - z;
        if (dx * dx + dz * dz > 0.04) return Math.atan2(dx, dz);
      }
    }
    return fallback;
  }

  /* updates the chase rig and returns the eased blend weight (0..1) */
  function followFrame(dt, hard) {
    const f = state.follow;
    if (hard) { f.mix = 0; f.vel = 0; f.init = false; return 0; }
    const st = f.on ? FOLLOW_IN : FOLLOW_OUT_T;
    const r = damp(f.mix, f.on ? 1 : 0, f.vel, st, dt);
    f.mix = clamp01(r[0]); f.vel = r[1];
    if (f.mix < 0.0005 && !f.on) { f.mix = 0; f.vel = 0; f.init = false; f.idx = -1; return 0; }

    const tk = followToken();
    if (!tk || !tk.group) return 0;
    const bx = tk._base ? tk._base.x : tk.group.position.x;
    const bz = tk._base ? tk._base.z : tk.group.position.z;
    if (!f.init) {
      f.x = bx; f.z = bz; f.vx = f.vz = 0;
      f.head = routeHeading(tk, bx, bz, Math.atan2(state.lead.x, state.lead.z));
      f.vh = 0; f.init = true;
    } else {
      let q = damp(f.x, bx, f.vx, 0.22, dt, 14); f.x = q[0]; f.vx = q[1];
      q = damp(f.z, bz, f.vz, 0.22, dt, 14); f.z = q[0]; f.vz = q[1];
      const want = routeHeading(tk, bx, bz, f.head);
      q = damp(f.head, f.head + shortAngle(f.head, want), f.vh, 0.7, dt, FOLLOW_TURN);
      f.head = q[0]; f.vh = q[1];
    }
    const hx = Math.sin(f.head), hz = Math.cos(f.head);
    // the two smoothers (this rig and the output de-jerk) trail a moving
    // piece by about (0.22 + 0.12) s of its speed: lead by that much
    let lx = f.vx * 0.34, lz = f.vz * 0.34;
    const ll = Math.hypot(lx, lz);
    if (ll > 3) { lx *= 3 / ll; lz *= 3 / ll; }
    const ax = f.x + lx, az = f.z + lz;
    // outboard: the side of the heading that faces away from the board centre
    let ox = hz, oz = -hx;
    if (ox * ax + oz * az < 0) { ox = -ox; oz = -oz; }
    _chase.pos.set(
      ax - hx * FOLLOW_BACK + ox * FOLLOW_OUT,
      TOP_Y + FOLLOW_UP,
      az - hz * FOLLOW_BACK + oz * FOLLOW_OUT
    );
    clampPos(_chase.pos);
    _chase.aim.set(ax + hx * FOLLOW_AHEAD - ox * 0.35, TOP_Y + 0.3, az + hz * FOLLOW_AHEAD - oz * 0.35);
    aimAngles(_chase.pos, _chase.aim, 0, _look);
    _chase.yaw = _look.yaw; _chase.pitch = _look.pitch;
    const m = f.mix;
    return m * m * (3 - 2 * m);
  }

  /* ---------------- composition ---------------- */
  const COMP_YAW = 15 * DEG;        // subject slides ~a third of the way into the free half
  const COMP_SMOOTH = 1.3;          // s
  /* + yaw turns the view left, which carries the subject right on screen */
  function compTarget(beat) {
    const m = String((beat && beat.id) || '').match(/(\d+)$/);
    if (!m) return 0;
    const cardLeft = (Number(m[1]) - 1) % 2 === 0;      // matches type.js
    const k = GROUP[(beat && beat.act) || ''] ? 0.7 : 1;
    return (cardLeft ? 1 : -1) * COMP_YAW * k;
  }

  /* ---------------- frame ---------------- */
  function frame(dt, t, snap) {
    const reduce = !!E.reduce;
    const hard = snap || reduce;
    const beat = state.beat || {};
    const S = shotOf(beat);
    const opt = POV.options;
    const focus = state.diceFocus;
    if (hard) {
      focus.mix = focus.on ? 1 : 0;
      focus.velocity = 0;
    } else {
      const r = damp(focus.mix, focus.on ? 1 : 0, focus.velocity, 0.34, dt);
      focus.mix = clamp01(r[0]);
      focus.velocity = r[1];
    }

    // 1. ride the token (critically damped so hops glide, never stutter)
    rawTokenPos(_tmp);
    const tok = state.tok;
    // While the chase cam owns the frame, the beat's own pose (underneath)
    // tracks the piece exactly, so the hand-back after landing is short.
    const riding = !hard && state.follow.mix > 0.35;
    if (hard || !tok.init || riding) {
      tok.x = _tmp.x; tok.z = _tmp.z; tok.vx = 0; tok.vz = 0; tok.init = true;
    } else {
      let r = damp(tok.x, _tmp.x, tok.vx, TOKEN_SMOOTH, dt, TOKEN_MAX_SPEED); tok.x = r[0]; tok.vx = r[1];
      r = damp(tok.z, _tmp.z, tok.vz, TOKEN_SMOOTH, dt, TOKEN_MAX_SPEED); tok.z = r[0]; tok.vz = r[1];
    }

    // 2. the street direction (direction of play at the piece's tile),
    //    used by the tracking shots
    const want = playTangent(activeTileIndex());
    if (hard) {
      state.lead.x = want.x; state.lead.z = want.z;
    } else {
      const k = 1 - Math.exp(-dt / 1.2);
      state.lead.x += (want.x - state.lead.x) * k;
      state.lead.z += (want.z - state.lead.z) * k;
      const l = Math.hypot(state.lead.x, state.lead.z) || 1;
      state.lead.x /= l; state.lead.z /= l;
    }

    // 3. gaze target, held in polar form around the piece (bearing, range,
    //    height) and glided, so a change of target is a slow pan round the
    //    shortest arc and never whips through the lens
    rawAim(beat, tok.x, tok.z, _tmp);
    const aim = state.aim;
    const rb = Math.atan2(_tmp.x - tok.x, _tmp.z - tok.z);
    const rr = Math.max(1.5, Math.hypot(_tmp.x - tok.x, _tmp.z - tok.z));
    if (hard || !aim.init || riding) {
      aim.ang = rb; aim.dist = rr; aim.y = _tmp.y;
      aim.va = aim.vd = aim.vy = 0; aim.init = true;
    } else {
      let r = damp(aim.ang, aim.ang + shortAngle(aim.ang, rb), aim.va, AIM_SMOOTH, dt, PAN_MAX); aim.ang = r[0]; aim.va = r[1];
      r = damp(aim.dist, rr, aim.vd, AIM_SMOOTH, dt, AIM_RANGE_MAX); aim.dist = r[0]; aim.vd = r[1];
      r = damp(aim.y, _tmp.y, aim.vy, AIM_SMOOTH, dt); aim.y = r[0]; aim.vy = r[1];
    }
    aim.x = tok.x + Math.sin(aim.ang) * aim.dist;
    aim.z = tok.z + Math.cos(aim.ang) * aim.dist;

    // 4. the goal pose for this instant
    const h = reduce ? 0 : Math.max(0, clock - state.holdStart);
    computeGoal(h, !reduce, _goal);

    // 5. blend from the pose we had when the beat changed
    const pose = state.pose;
    let px, py, pz, yaw, pitch;
    const mv = state.move;
    if (mv && !hard) {
      mv.p = Math.min(1, mv.p + dt / mv.dur);
      const p = mv.p;
      const fx = mv.from.pos.x, fy = mv.from.pos.y, fz = mv.from.pos.z;
      const dist = Math.hypot(_goal.pos.x - fx, _goal.pos.y - fy, _goal.pos.z - fz);

      // inOut with a late, tiny overshoot that eases back: the settle
      const q = clamp01((p - 0.7) / 0.3);
      const late = Math.pow(Math.sin(Math.PI * q), 2);
      const over = Math.min(0.03, 0.14 / Math.max(dist, 0.01));
      const e = inOut(p) + over * late;

      px = fx + (_goal.pos.x - fx) * e;
      py = fy + (_goal.pos.y - fy) * e;
      pz = fz + (_goal.pos.z - fz) * e;

      // lifted arc (zero vertical velocity at both ends) and a soft landing
      py += mv.lift * Math.pow(Math.sin(Math.PI * p), 2);
      py -= (mv.lift > 0 ? 0.035 : 0.018) * late;

      _tmp.set(px, py, pz);
      clampPos(_tmp);
      px = _tmp.x; py = _tmp.y; pz = _tmp.z;

      // the gaze leads the body a touch; smoothstep keeps the peak pan gentle
      const qL = clamp01(p / 0.92);
      const eL = qL * qL * (3 - 2 * qL);
      aimAngles(_tmp, _goal.aim, _goal.tilt, _look);
      yaw = mv.from.yaw + shortAngle(mv.from.yaw, _look.yaw) * eL;
      pitch = mv.from.pitch + (_look.pitch - mv.from.pitch) * eL;

      if (p >= 1) state.move = null;
    } else {
      if (hard) state.move = null;
      px = _goal.pos.x; py = _goal.pos.y; pz = _goal.pos.z;
      aimAngles(_goal.pos, _goal.aim, _goal.tilt, _look);
      yaw = _look.yaw; pitch = _look.pitch;
    }
    pitch = clamp(pitch, pitchMin(), PITCH_MAX);

    // 5b. chase cam: while the piece walks the lens lifts out of it, drops
    //     behind and a little outboard, and rides along looking down the
    //     street ahead. The mix is eased both ways so it never snaps.
    const fm = followFrame(dt, hard);
    if (fm > 0) {
      px += (_chase.pos.x - px) * fm;
      py += (_chase.pos.y - py) * fm;
      pz += (_chase.pos.z - pz) * fm;
      yaw += shortAngle(yaw, _chase.yaw) * fm;
      pitch += (_chase.pitch - pitch) * fm;
    }

    // 5b'. the lens is the piece: when it hops (walk start, hop in place) the
    //      eye line hops with it, softened, and only while not chasing
    if (!hard) {
      const tl = tokens();
      const tkh = tl && tl[active >= 0 ? active : 0];
      const hy = tkh && typeof tkh._hopY === 'number' ? tkh._hopY : 0;
      py += hy * 0.75 * (1 - fm);
    }

    // 5c. composition: the dealt card covers one half of the frame (type.js
    //     alternates by beat number), so the gaze slides the subject into the
    //     free half. Eased, and released while the chase cam rides.
    {
      const c = state.comp;
      // while chasing, compose only once the card is lifting (last hops)
      const T = window.TYPE && TYPE.current && TYPE.current.debug ? TYPE.current.debug() : null;
      const carded = T && T.state !== 'hidden' && T.id === beat.id ? 1 : 0;
      const want = hard ? compTarget(beat) : compTarget(beat) * Math.max(1 - fm, carded) * (1 - focus.mix);
      c.want = want;
      if (hard) { c.v = want; c.vel = 0; }
      else { const r2 = damp(c.v, want, c.vel, COMP_SMOOTH, dt); c.v = r2[0]; c.vel = r2[1]; }
      yaw += c.v;
    }

    // 6. de-jerk filter: absorbs velocity steps when beats are skipped fast
    // Focus aims from the actual filtered lens, not the moving beat goal.
    // Shortcut: the dice have no public live position, so callers must roll
    // them near the board centre; this does not follow off-centre dice.
    if (hard || !state.hasPose) {
      pose.pos.set(px, py, pz); pose.yaw = yaw; pose.pitch = pitch;
    } else {
      // first-order de-jerk, with a speed ceiling so even a cross-board
      // speaker change never races or whip-pans (moveScale slows both)
      const k = 1 - Math.exp(-dt / OUT_TAU);
      const ms = Math.max(0.05, opt.moveScale === undefined ? 1 : opt.moveScale);
      // riding a walking piece the lens may keep up with a two-tile stride
      const vCap = ((POS_RATE_MAX + 8 * state.follow.mix) / ms) * dt;
      let mx = (px - pose.pos.x) * k, my = (py - pose.pos.y) * k, mz = (pz - pose.pos.z) * k;
      const ml = Math.hypot(mx, my, mz);
      if (ml > vCap) { const s = vCap / ml; mx *= s; my *= s; mz *= s; }
      pose.pos.x += mx; pose.pos.y += my; pose.pos.z += mz;
    }
    if (focus.mix > 0) {
      _tmp.set(0, 0.25, -0.8);
      aimAngles(pose.pos, _tmp, 0, _look);
      yaw += shortAngle(yaw, _look.yaw) * focus.mix;
      pitch += (_look.pitch - pitch) * focus.mix;
    }
    if (hard || !state.hasPose) {
      pose.yaw = yaw; pose.pitch = pitch;
    } else {
      const k = 1 - Math.exp(-dt / OUT_TAU);
      const ms = Math.max(0.05, opt.moveScale === undefined ? 1 : opt.moveScale);
      const wCap = (focus.mix > 0 ? DICE_PAN_MAX : ANG_RATE_MAX + 45 * DEG * state.follow.mix) / ms * dt;
      pose.yaw += clamp(shortAngle(pose.yaw, yaw) * k, -wCap, wCap);
      pose.pitch += clamp((pitch - pose.pitch) * k, -wCap, wCap);
    }
    state.hasPose = true;

    // 7. life: breath, handheld, gaze drift. None of it in reduced motion.
    let cx = pose.pos.x, cy = pose.pos.y, cz = pose.pos.z;
    let cyaw = pose.yaw, cpitch = pose.pitch, roll = 0;
    if (!reduce) {
      const d = opt.holdDrift === undefined ? 1 : opt.holdDrift;
      cy += Math.sin(t * (Math.PI * 2 / 4.2)) * 0.008 * d;                          // breath
      cx += (Math.sin(t * 0.53) + 0.6 * Math.sin(t * 1.31 + 0.7)) / 1.6 * 0.005 * d; // handheld
      cz += (Math.cos(t * 0.47) + 0.6 * Math.sin(t * 1.17 + 2.1)) / 1.6 * 0.005 * d;
      cyaw += (0.6 * Math.sin(t * 0.13) + 0.4 * Math.sin(t * 0.071 + 1.3)) * 1.2 * DEG * d; // gaze drift
      cpitch += (0.6 * Math.sin(t * 0.11 + 0.4) + 0.4 * Math.sin(t * 0.083 + 2.2)) * 0.7 * DEG * d;
      roll = Math.sin(t * 0.41) * 0.0035 * d;
    }
    cpitch = clamp(cpitch, pitchMin(), PITCH_MAX);
    _tmp.set(cx, cy, cz);
    clampPos(_tmp);

    const cp = Math.cos(cpitch);
    _dir.set(Math.sin(cyaw) * cp, -Math.sin(cpitch), Math.cos(cyaw) * cp);

    syncTokenVisibility(_tmp.x, _tmp.y, _tmp.z);

    cam.position.copy(_tmp);
    cam.up.set(0, 1, 0);
    cam.lookAt(_tmp.x + _dir.x, _tmp.y + _dir.y, _tmp.z + _dir.z);
    if (roll) cam.rotateZ(roll);

    // keep the engine rig in agreement, so anything reading it sees the truth
    if (E.rig) {
      E.rig.pos.copy(_tmp); E.rig.targetPos.copy(_tmp);
      E.rig.aim.set(_tmp.x + _dir.x * 8, _tmp.y + _dir.y * 8, _tmp.z + _dir.z * 8);
      E.rig.targetLook.copy(E.rig.aim);
    }

    state.last = {
      yaw: cyaw, pitch: cpitch,
      aim: [_goal.aim.x, _goal.aim.y, _goal.aim.z],
      h: h
    };
  }

  /* ---------------- public ---------------- */
  POV.build = function (engine, world, pcs) {
    E = engine;
    Wd = world;
    Pc = pcs;
    cam = engine.camera;
    TOP_Y = (world && world.const && world.const.TOP_Y) || 0.55;
    _goal = { pos: V(), aim: V(), tilt: 0 };
    _tmp = V(); _dir = V();
    _look = { yaw: 0, pitch: 0 };
    _chase = { pos: V(), aim: V(), yaw: 0, pitch: 0 };
    state.pose.pos = V();
    return POV;
  };

  POV.setBeat = function (beat) {
    if (beat !== state.beat) state.follow.on = false;
    state.beat = beat || null;
  };
  POV.activeIndex = function () { return active; };
  POV.focusDice = function (on) { state.diceFocus.on = !!on; };

  /* follow(true[, tokenIndex]) rides behind the walking piece; follow(false)
     eases back to the beat's own gaze. Reduced motion never follows. */
  POV.follow = function (on, tokenIndex) {
    const f = state.follow;
    if (on && E && E.reduce) on = false;
    f.on = !!on;
    if (on) f.idx = typeof tokenIndex === 'number' ? tokenIndex : active;
    else if (f.mix <= 0) f.idx = -1;
  };
  POV.followActive = function () {
    return state.follow.on || state.follow.mix > 0.02;
  };

  POV.enter = function (beat, opts) {
    opts = opts || {};
    if (!E || !beat) return;
    // Navigation cancels a pending roll's gaze, but lets the lens ease home.
    state.diceFocus.on = false;
    state.follow.on = false;
    state.beat = beat;
    const S = shotOf(beat);
    const reduce = !!E.reduce;
    const instant = !!opts.instant || reduce || !!S.cut;
    const deferWalk = !!opts.deferWalk;

    // one setActive, one walk (or one placement) per enter
    const idx = indexFor(beat);
    const p = pieces();
    if (idx >= 0) {
      active = idx;
      if (p && p.setActive) { try { p.setActive(idx); } catch (e) { /* noop */ } }
    } else if (active < 0) {
      active = 0;
    }

    const t = tokens();
    const tk = t && t[active];
    let dest = null;
    let destTile = tk && typeof tk.tileIndex === 'number' ? tk.tileIndex : undefined;
    if (idx >= 0 && tk && typeof beat.highlight === 'number') {
      const target = mod40(beat.highlight);
      destTile = target;
      const mvp = tk._mv && tk._mv.path;
      const going = mvp && mvp.length ? mvp[mvp.length - 1] : tk.tileIndex;
      if (instant && !deferWalk) {
        if (going !== target || tk._mv) {
          try {
            if (p && p.placeAt) p.placeAt(active, target);
            else if (window.PIECES && PIECES.placeAt) PIECES.placeAt(active, target);
            else tk.moveTo(target, 0.001);
          } catch (e) { /* noop */ }
        }
      } else if (!instant && !deferWalk && going !== target && typeof tk.moveTo === 'function') {
        const from = tk.tileIndex;
        const steps = Math.max(1, Math.min((target - from + 40) % 40, (from - target + 40) % 40));
        try { tk.moveTo(target, steps * TILE_STEP); } catch (e) { /* noop */ }
      }
      if (p && p.tilePos && tk._lat !== undefined) {
        try { dest = p.tilePos(target, tk._lat, tk._inw, V()); } catch (e) { dest = null; }
      }
    }

    entered = true;

    if (instant) {
      state.move = null;
      state.holdStart = clock;
      frame(0, lastT, true);
      return;
    }

    // where the move starts: the live pose, never a snap
    const scale = POV.options.moveScale === undefined ? 1 : POV.options.moveScale;
    const eyeY = TOP_Y + EYE;
    if (!state.hasPose) {
      // first ever shot: seed the smoothers on the token
      rawTokenPos(_tmp);
      state.tok.x = _tmp.x; state.tok.z = _tmp.z; state.tok.vx = state.tok.vz = 0; state.tok.init = true;
      const sx = _tmp.x, sz = _tmp.z;
      rawAim(beat, sx, sz, _tmp);
      state.aim.ang = Math.atan2(_tmp.x - sx, _tmp.z - sz);
      state.aim.dist = Math.max(1.5, Math.hypot(_tmp.x - sx, _tmp.z - sz));
      state.aim.va = state.aim.vd = state.aim.vy = 0;
      state.aim.x = _tmp.x; state.aim.y = _tmp.y; state.aim.z = _tmp.z; state.aim.init = true;
      if (beat.act === 'title') {
        // high above the piece, looking down on the board
        state.pose.pos.set(state.tok.x, eyeY + CRANE, state.tok.z);
        aimAngles(state.pose.pos, state.aim, 0, _look);
        state.pose.yaw = _look.yaw; state.pose.pitch = _look.pitch;
      } else {
        state.pose.pos.copy(cam.position);
        cam.getWorldDirection(_dir);
        state.pose.yaw = Math.atan2(_dir.x, _dir.z);
        state.pose.pitch = clamp(-Math.asin(clamp(_dir.y, -1, 1)), pitchMin(), PITCH_MAX);
      }
      state.hasPose = true;
    }

    const from = {
      pos: state.pose.pos.clone(),
      yaw: state.pose.yaw,
      pitch: state.pose.pitch
    };

    // estimate the size of the move against where the piece will stand
    const gx = dest ? dest.x : state.tok.x, gz = dest ? dest.z : state.tok.z;
    const gy = eyeY + (S.rise || 0);
    const dist = Math.hypot(gx - from.pos.x, gy - from.pos.y, gz - from.pos.z);
    rawAim(beat, gx, gz, _tmp, destTile);
    const ang = Math.abs(shortAngle(from.yaw, Math.atan2(_tmp.x - gx, _tmp.z - gz)));

    let dur, lift;
    if (beat.act === 'title') {
      dur = DUR_TITLE;
      // already up high (boot, or coming back from an overview): pure crane down
      lift = from.pos.y >= eyeY + 3 ? 0 : LIFT_MIN + (LIFT_MAX - LIFT_MIN) * Math.pow(clamp01(dist / 16), 1.5);
    } else {
      dur = clamp(DUR_MIN + 1.4 * clamp01(dist / 14) + 0.6 * clamp01(ang / Math.PI), DUR_MIN, DUR_MAX);
      lift = LIFT_MIN + (LIFT_MAX - LIFT_MIN) * Math.pow(clamp01(dist / 16), 1.5);
    }
    dur *= Math.max(0.05, scale);

    state.move = { p: 0, dur: dur, lift: lift, from: from, act: beat.act };
    state.holdStart = clock + dur * 0.6;
  };

  POV.update = function (dt, t) {
    if (!E) return;
    lastT = t;
    if (!entered) return;
    clock += dt;
    frame(dt, t, false);
  };

  POV.debug = function () {
    const b = state.beat || {};
    const hi = typeof b.highlight === 'number' ? tilePos(b.highlight) : null;
    const cp = cam ? cam.position : null;
    return {
      act: b.act || null,
      id: b.id || null,
      active: active,
      moving: !!state.move,
      progress: state.move ? +state.move.p.toFixed(3) : 1,
      dur: state.move ? +state.move.dur.toFixed(2) : null,
      lift: state.move ? +state.move.lift.toFixed(2) : null,
      cam: cp ? [+cp.x.toFixed(3), +cp.y.toFixed(3), +cp.z.toFixed(3)] : null,
      heightAboveBoard: cp ? +(cp.y - TOP_Y).toFixed(3) : null,
      pitchDeg: state.last ? +(state.last.pitch / DEG).toFixed(2) : null,
      yawDeg: state.last ? +(state.last.yaw / DEG).toFixed(2) : null,
      aim: state.last ? state.last.aim.map(function (v) { return +v.toFixed(3); }) : null,
      token: [+state.tok.x.toFixed(3), +state.tok.z.toFixed(3)],
      highlightTile: hi,
      camToHighlight: (cp && hi) ? +Math.hypot(cp.x - hi[0], cp.z - hi[1]).toFixed(3) : null,
      hold: state.last ? +state.last.h.toFixed(2) : 0,
      follow: { on: state.follow.on, mix: +state.follow.mix.toFixed(3) },
      // the frame has stopped travelling: no move, chase, dice gaze, composition or pan in flight
      settled: !state.move && state.follow.mix < 0.02 && state.diceFocus.mix < 0.02 &&
        Math.abs((state.comp.want || 0) - state.comp.v) < 0.012 && Math.abs(state.aim.va || 0) < 0.03,
      diceMix: +state.diceFocus.mix.toFixed(3)
    };
  };
})();
