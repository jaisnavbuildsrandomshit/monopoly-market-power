/* cine.js — the camera director.

   CINE owns ALL camera motion. ENGINE still renders and still runs its own
   rig loop, but CINE.update() runs inside ENGINE.onFrame (after the engine has
   placed the camera, before render) and overwrites the camera pose every frame.
   The engine rig is kept in sync so nothing else sees a jump.

     CINE.build(ENGINE, WORLD, PIECES)   PIECES may be null
     CINE.enter(beat, { instant, fromIndex, shot?, dur? })
     CINE.update(dt, t)
     CINE.current()                      id of the beat being framed

   ------------------------------------------------------------------------
   SHOT VOCABULARY
     push      dolly along the view axis toward the subject; the look point
               drifts sideways a little mid-move and settles. After arrival it
               keeps creeping in (exponential, asymptote = the authored frame).
     orbit     the move finishes with a 20–32° arc around the look point,
               swinging in from the side the camera came from.
     crane     rise or fall through the move (down: starts above and a touch
               behind; up: starts below and a touch forward, revealing).
     pullback  crane up + dolly back: starts close and low, ends wide and high.
     track     sideways glide parallel to the board edge, carrying the travel
               momentum; the look point slides less than the camera (parallax).
     cut       instant. Used once, on purpose.

   SHOT MAPPING (beat.act -> shot)
     title        crane down   first entry starts from a high establishing frame
     emptystreet  track        glide along the bottom edge to the empty street
     walk         track        keep walking the street
     chance       push         lean in on the card
     threegates   crane up     rise to show the whole street of gates
     pipes        push         push in on the water works
     pricetag     orbit        circle the price
     mrbelow      track        slide along the same edge, two tiles over
     decision     crane up     step back and up to see the decision
     missing      push (slow)  ominous slow push at the gap
     discount     orbit        look at the same ticket from another angle
     policy       orbit        weigh the options, walk around the corner
     digital      cut          "the board went digital" — a hard switch
     recap        pullback     pull back and up over the whole street
     question     push (slow)  slow push-in, long creep while the room thinks
     end          pullback     final pull back and up
     (anything else: push)

   GEOMETRY RULES (enforced every frame, never stricter than the authored
   start/end frames, so authored frames are never silently reframed)
     - The look ray must land on the board (|x|,|z| <= 12.4 at tile top).
     - Pitch is kept inside [min(horizon floor, start, end), max(55°, start, end)].
       The horizon floor is solved from the live aspect ratio, FOV and eye
       height so the top corners of the frame never reach the far table edge.
     - Orientation is interpolated as yaw/pitch, not as a sliding look point,
       so a move across the board pans round instead of flipping through nadir.

   HANDHELD: breathing bob + slow drift, bounded to ~1.45 cm worst case, plus
   a critically damped follow (never snaps). Mouse parallax from the engine rig
   is honoured but routed through the pitch guard.

   REDUCED MOTION (ENGINE.reduce): every enter() is a cut. No bob, no drift,
   no parallax, no creep, no piece bias.
*/

(function () {
  'use strict';

  const DEG = Math.PI / 180;

  const SHOTS = {
    title:       { shot: 'crane', dir: 'down', dur: 3.4 },
    emptystreet: { shot: 'track', dur: 2.8 },
    walk:        { shot: 'track', dur: 2.6 },
    chance:      { shot: 'push', dur: 2.6 },
    threegates:  { shot: 'crane', dir: 'up', dur: 2.8 },
    pipes:       { shot: 'push', dur: 3.0 },
    pricetag:    { shot: 'orbit', dur: 3.0 },
    mrbelow:     { shot: 'track', dur: 2.4 },
    decision:    { shot: 'crane', dir: 'up', dur: 3.0 },
    missing:     { shot: 'push', dur: 3.2, slow: true },
    discount:    { shot: 'orbit', dur: 2.8 },
    policy:      { shot: 'orbit', dur: 3.2 },
    digital:     { shot: 'cut' },
    recap:       { shot: 'pullback', dur: 3.4 },
    question:    { shot: 'push', dur: 3.2, slow: true },
    end:         { shot: 'pullback', dur: 3.4 }
  };
  const DEFAULT_SHOT = { shot: 'push', dur: 2.6 };

  // Establishing frame for the first title crane: high over Free Parking's
  // half, already looking down the diagonal at GO, so the crane is a pure
  // descend-and-push with no pan. Pitch ~60°: no horizon even at 21:9.
  const ESTABLISH = { pos: [-4, 21, -4], look: [4.5, 0.55, 4.5] };

  const PITCH_MAX = 55 * DEG;      // soft ceiling for transitional frames
  const LOOK_LIMIT = 12.4;         // look ray must land inside this square
  const TABLE_TOP = -0.75;         // table top plane (world.js: box at -1.35, h 1.2)
  const TABLE_HALF = 75;
  const HORIZON_MARGIN = 1.5 * DEG;
  const MIN_EYE = 1.95;            // never lower than this above the tile top
  const FOLLOW = 0.14;             // damped-follow smooth time (s)
  const INTERRUPT_FOLLOW = 0.42;   // extra smooth time right after an interrupt

  /* ---------------- scratch ---------------- */
  function V(x, y, z) { return new THREE.Vector3(x || 0, y || 0, z || 0); }
  const vA = V(), vB = V(), vC = V(), vL = V(), vT = V(), vTok = V();
  const tmpRes = { pos: V(), yaw: 0, pitch: 0 };
  const tmpRes2 = { pos: V(), yaw: 0, pitch: 0 };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
  function wrap(a) {
    a = (a + Math.PI) % (Math.PI * 2);
    if (a < 0) a += Math.PI * 2;
    return a - Math.PI;
  }
  function unwrap(a, ref) { return ref + wrap(a - ref); }
  function yawOf(dx, dz) { return Math.atan2(dx, dz); }

  // scalar critically damped spring (Game Programming Gems 4, ch 1.10)
  function sdamp(s, key, target, st, dt) {
    const vk = key + 'V';
    const omega = 2 / Math.max(0.0001, st);
    const x = omega * dt;
    const ex = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const change = s[key] - target;
    const temp = (s[vk] + omega * change) * dt;
    s[vk] = (s[vk] - omega * temp) * ex;
    s[key] = target + (change + temp) * ex;
  }

  /* ---------------- module state ---------------- */
  let E = null, Wd = null, Pc = null, cam = null;
  let TOP_Y = 0.55;
  let built = false;
  let initialised = false;   // has CINE ever posed the camera
  let beatId = null;
  let move = null;           // the active shot (also the hold after it finishes)
  let followExtra = 0;

  // smoothed camera state (spring output)
  const S = { px: 0, py: 0, pz: 0, yaw: 0, pitch: 0, pxV: 0, pyV: 0, pzV: 0, yawV: 0, pitchV: 0 };

  const options = { walkPieces: true, parallax: true, handheld: true };

  /* ---------------- horizon floor ----------------
     Depression of the top-left/right frame corner for a camera pitched p down. */
  function cornerDepression(p, tv, th) {
    const num = Math.sin(p) - tv * Math.cos(p);
    const a = Math.cos(p) + tv * Math.sin(p);
    return Math.atan2(num, Math.sqrt(a * a + th * th));
  }

  // smallest pitch that keeps the far table edge (the horizon) out of frame
  function horizonPitch(pos) {
    const tv = Math.tan((cam.fov * DEG) / 2);
    const th = tv * (cam.aspect || 16 / 9);
    const reach = Math.max(10, TABLE_HALF - Math.max(Math.abs(pos.x), Math.abs(pos.z)));
    const need = Math.atan2(pos.y - TABLE_TOP, reach) + HORIZON_MARGIN;
    let lo = 0, hi = 89 * DEG;
    for (let i = 0; i < 16; i++) {
      const mid = (lo + hi) / 2;
      if (cornerDepression(mid, tv, th) < need) lo = mid; else hi = mid;
    }
    return hi;
  }

  /* ---------------- pieces ---------------- */
  function pieces() {
    const p = Pc || window.PIECES || null;
    if (!p) return null;
    if (typeof p.setActive === 'function' || p.tokens) return p;
    if (p.instance && (typeof p.instance.setActive === 'function' || p.instance.tokens)) return p.instance;
    return null;
  }

  function speakerIndex(beat) {
    const m = /speaker\s*(\d+)/i.exec(beat.speaker || '');
    if (!m) return -1;
    const i = parseInt(m[1], 10) - 1;
    return i >= 0 && i < 6 ? i : -1;
  }

  function tokenObject(tok) {
    if (!tok) return null;
    if (tok.group && tok.group.isObject3D) return tok.group;
    if (tok.isObject3D) return tok;
    return null;
  }

  function pieceChoreography(beat, instant, dur) {
    const p = pieces();
    if (!p) return -1;
    const idx = speakerIndex(beat);
    try {
      if (typeof p.setActive === 'function') p.setActive(idx);
    } catch (e) { /* pieces may not accept -1; ensemble beats simply keep the last active */ }

    if (idx < 0 || !options.walkPieces || typeof beat.highlight !== 'number') return idx;
    const tok = p.tokens && p.tokens[idx];
    if (!tok || typeof tok.moveTo !== 'function' || tok.tileIndex === beat.highlight) return idx;
    let hops = 0;
    if (typeof tok.tileIndex === 'number') {
      const d = ((beat.highlight - tok.tileIndex) % 40 + 40) % 40;
      hops = Math.min(d, 40 - d);
    }
    // arrive before the camera settles
    const walk = (instant || E.reduce) ? 0.05 : clamp(0.6 + hops * 0.2, 0.9, Math.max(1, dur - 0.5));
    try { tok.moveTo(beat.highlight, walk); } catch (e) { /* ignore */ }
    return idx;
  }

  /* ---------------- shot construction ---------------- */
  function shotFor(beat, opts) {
    const base = SHOTS[beat.act] || DEFAULT_SHOT;
    const s = { shot: base.shot, dir: base.dir, dur: base.dur || 2.6, slow: !!base.slow };
    if (opts.shot) s.shot = opts.shot;
    if (opts.dur) s.dur = opts.dur;
    return s;
  }

  // characteristic motion: C(k) for k in [0,1], extrapolates past 1 for overshoot
  function charPos(m, k, out) {
    const u = 1 - k;
    out.copy(m.P1).add(m.O);
    switch (m.type) {
      case 'push':
        out.addScaledVector(m.v3, -m.D * u);
        break;
      case 'track':
        out.addScaledVector(m.side, m.S * u);
        break;
      case 'crane':
        out.y += m.H * u;
        out.addScaledVector(m.fwdH, -m.back * u);
        break;
      case 'pullback':
        out.addScaledVector(m.v3, m.D * u);
        out.y -= m.H * u;
        break;
      case 'orbit': {
        const a = m.ang * u;
        const ox = m.P1.x - m.L1.x, oz = m.P1.z - m.L1.z;
        const c = Math.cos(a), s = Math.sin(a);
        out.x = m.L1.x + ox * c + oz * s + m.O.x;
        out.z = m.L1.z - ox * s + oz * c + m.O.z;
        break;
      }
      default:
        break;
    }
    if (out.y < TOP_Y + MIN_EYE) out.y = TOP_Y + MIN_EYE;
    return out;
  }

  function charLook(m, k, out, withBias) {
    out.copy(m.L1);
    const u = 1 - k;
    if (m.type === 'push') {
      out.addScaledVector(m.rightH, m.drift * Math.sin(Math.PI * clamp01(k)));
    } else if (m.type === 'track') {
      out.addScaledVector(m.side, m.S * 0.35 * u);
    }
    if (withBias) out.addScaledVector(m.bias, clamp01(k));
    return out;
  }

  function orient(from, to, res, yawRef) {
    const dx = to.x - from.x, dz = to.z - from.z;
    const h = Math.hypot(dx, dz);
    res.yaw = h > 1e-4 ? unwrap(yawOf(dx, dz), yawRef) : yawRef;
    res.pitch = Math.atan2(from.y - to.y, Math.max(h, 1e-4));
    return res;
  }

  function bezier(a, b, c, k, out) {
    const i = 1 - k;
    out.set(
      i * i * a.x + 2 * i * k * b.x + k * k * c.x,
      i * i * a.y + 2 * i * k * b.y + k * k * c.y,
      i * i * a.z + 2 * i * k * b.z + k * k * c.z
    );
    return out;
  }

  // long-tail ease (smooth∘smooth) + late overshoot bump that settles to exactly 1
  function progress(m, raw) {
    const sm = E.ease.smooth;
    const base = sm(sm(clamp01(raw)));
    if (!(m.os > 0)) return base;
    const s = (raw - 0.7) / 0.3;
    if (s <= 0 || s >= 1) return base;
    const sn = Math.sin(Math.PI * s);
    return base + m.os * (sn * sn * (1 - s)) / 0.5435;
  }

  function evalMove(m, k, res) {
    const kc = clamp01(k);
    const w = E.ease.smooth(kc);
    charPos(m, k, vC);
    charLook(m, k, vL, true);
    orient(vC, vL, tmpRes2, m.yawC0);
    if (m.type === 'cut' || w >= 1) {
      res.pos.copy(vC);
      res.yaw = tmpRes2.yaw;
      res.pitch = tmpRes2.pitch;
      return res;
    }
    bezier(m.P0, m.mid, m.C0, kc, vT);
    // The pan runs on a gentler curve than the travel (peak 1.5x instead of
    // 2.25x mean speed) and leads it slightly, like an operator panning ahead.
    // This keeps a 180° turn across the board from whipping.
    const sr = E.ease.smooth(clamp01(m.raw));
    const kl = Math.min(1, sr + 0.05 * Math.sin(Math.PI * sr));
    const yt = m.yaw0 + (m.yawC0 - m.yaw0) * kl;
    const pt = m.pitch0 + (m.pitchC0 - m.pitch0) * kl;
    res.pos.lerpVectors(vT, vC, w);
    res.yaw = yt + (tmpRes2.yaw - yt) * w;
    res.pitch = pt + (tmpRes2.pitch - pt) * w;
    return res;
  }

  function buildMove(beat, spec, opts, instant) {
    const reduce = !!E.reduce;
    const m = {
      id: beat.id,
      type: instant ? 'cut' : spec.shot,
      dur: spec.dur,
      raw: instant ? 1 : 0,
      th: 0,
      tw: null,
      P0: V(S.px, S.py, S.pz),
      yaw0: S.yaw,
      pitch0: S.pitch,
      P1: V().fromArray(beat.pos),
      L1: V().fromArray(beat.look || beat.pos),
      O: V(),
      tau: 6,
      v3: V(), fwdH: V(), rightH: V(), side: V(),
      D: 0, S: 0, H: 0, back: 0, ang: 0, drift: 0,
      bias: V(), biasT: V(),
      piece: -1,
      os: 0,
      C0: V(), mid: V(),
      yawC0: 0, pitchC0: 0,
      pLo: 0, pHi: 0
    };
    if (m.P1.y < TOP_Y + MIN_EYE) m.P1.y = TOP_Y + MIN_EYE;

    m.v3.subVectors(m.L1, m.P1).normalize();
    m.fwdH.set(m.L1.x - m.P1.x, 0, m.L1.z - m.P1.z);
    if (m.fwdH.lengthSq() < 1e-6) m.fwdH.set(Math.sin(S.yaw), 0, Math.cos(S.yaw));
    m.fwdH.normalize();
    m.rightH.set(-m.fwdH.z, 0, m.fwdH.x);

    const dist = m.P0.distanceTo(m.P1);
    const mag = clamp(0.35 + dist / 10, 0.35, 1);
    const toStart = vA.subVectors(m.P0, m.P1);
    let sideSign = Math.sign(toStart.dot(m.rightH));
    if (!sideSign) sideSign = ((opts.fromIndex || 0) % 2) ? 1 : -1;

    const slow = spec.slow;
    switch (m.type) {
      case 'push':
        m.D = (slow ? 1.1 : 1.5) * mag;
        m.drift = 0.35 * sideSign;
        if (!reduce) {
          m.O.copy(m.v3).multiplyScalar(-(slow ? 0.45 : 0.25));
          m.tau = slow ? 9 : 6;
        }
        break;
      case 'track':
        m.S = 2.4 * mag;
        m.side.copy(m.rightH).multiplyScalar(sideSign);
        break;
      case 'crane':
        if (spec.dir === 'up') {
          m.H = -2.4 * mag;
          m.H = Math.max(m.H, TOP_Y + 3 - m.P1.y);   // never start below 3 m
          m.back = -0.6 * mag;
        } else {
          m.H = 2.8 * mag;
          m.back = 0.8 * mag;
        }
        break;
      case 'pullback':
        m.D = 2.4 * mag;
        m.H = 0.6 * mag;
        break;
      case 'orbit': {
        const a0 = yawOf(m.P0.x - m.L1.x, m.P0.z - m.L1.z);
        const a1 = yawOf(m.P1.x - m.L1.x, m.P1.z - m.L1.z);
        const d = wrap(a0 - a1);
        const sign = Math.abs(d) > 2 * DEG ? Math.sign(d) : sideSign;
        m.ang = sign * clamp(Math.abs(d), 20 * DEG, 32 * DEG);
        break;
      }
      case 'cut':
        if (!reduce && !opts.instant) {
          m.O.copy(m.v3).multiplyScalar(-0.15);   // a breath of push after the cut
          m.tau = 5;
        }
        break;
      default:
        break;
    }

    // transport: P0 -> C(0), lifted so the move reads as travel
    charPos(m, 0, m.C0);
    charLook(m, 0, vL, false);
    const turnHint = orient(m.C0, vL, tmpRes, m.yaw0);
    let dYaw = wrap(turnHint.yaw - m.yaw0);
    if (Math.abs(dYaw) > 150 * DEG) {
      // ambiguous half-turn: pan toward the side we are travelling to
      const fx = Math.sin(m.yaw0), fz = Math.cos(m.yaw0);
      const tx = m.C0.x - m.P0.x, tz = m.C0.z - m.P0.z;
      const cross = fz * tx - fx * tz;   // >0: travel to the left of the view
      const want = cross > 0 ? 1 : -1;
      if (Math.sign(dYaw) !== want) dYaw += want * Math.PI * 2;
    }
    m.yawC0 = m.yaw0 + dYaw;
    m.pitchC0 = turnHint.pitch;

    const span = m.P0.distanceTo(m.C0);
    const hspan = Math.hypot(m.C0.x - m.P0.x, m.C0.z - m.P0.z);
    const lift = span > 1e-3 ? clamp(0.09 * hspan, 0.1, 2.0) * (hspan / span) : 0;
    m.mid.addVectors(m.P0, m.C0).multiplyScalar(0.5);
    m.mid.y += lift;

    // overshoot along the characteristic motion, in k units
    let speed = 0;
    if (m.type === 'push') speed = m.D;
    else if (m.type === 'track') speed = m.S;
    else if (m.type === 'crane') speed = Math.hypot(m.H, m.back);
    else if (m.type === 'pullback') speed = Math.hypot(m.D, m.H);
    else if (m.type === 'orbit') speed = Math.abs(m.ang) * Math.hypot(m.P1.x - m.L1.x, m.P1.z - m.L1.z);
    if (!reduce && m.type !== 'cut' && speed > 0.05) {
      const metres = clamp(0.012 * dist, 0.03, 0.08);
      m.os = Math.min(0.06, metres / speed) + 0.022;
    }

    // pitch band: never stricter than where we start or where we land
    orient(m.P1, m.L1, tmpRes, 0);
    const pEnd = tmpRes.pitch;
    m.pLo = Math.min(m.pitch0, pEnd);
    m.pHi = Math.max(PITCH_MAX, m.pitch0, pEnd);
    if (m.type === 'cut') { m.pLo = pEnd; m.pHi = Math.max(PITCH_MAX, pEnd); }

    // duration scales gently with distance, inside the 2.2–3.4 s window
    // and with how far the view has to turn
    if (!opts.dur && m.type !== 'cut') {
      const turn = Math.abs(m.yawC0 - m.yaw0) / Math.PI;
      m.dur = clamp(spec.dur * (0.82 + 0.18 * Math.min(1, dist / 14)) + 0.4 * turn, 2.2, 3.4);
    }
    return m;
  }

  /* ---------------- guard ---------------- */
  function guard(res, m) {
    if (res.pos.y < TOP_Y + MIN_EYE) res.pos.y = TOP_Y + MIN_EYE;

    // keep the look ray landing on the board
    if (res.pitch > 4 * DEG) {
      const hd = (res.pos.y - TOP_Y) / Math.tan(res.pitch);
      const gx = res.pos.x + Math.sin(res.yaw) * hd;
      const gz = res.pos.z + Math.cos(res.yaw) * hd;
      const cx = clamp(gx, -LOOK_LIMIT, LOOK_LIMIT);
      const cz = clamp(gz, -LOOK_LIMIT, LOOK_LIMIT);
      if (cx !== gx || cz !== gz) {
        const dx = cx - res.pos.x, dz = cz - res.pos.z;
        const h = Math.hypot(dx, dz);
        if (h > 0.05) {
          res.yaw = unwrap(yawOf(dx, dz), res.yaw);
          res.pitch = Math.atan2(res.pos.y - TOP_Y, h);
        }
      }
    }

    // pitch band
    const lo = Math.min(horizonPitch(res.pos), m.pLo);
    const hi = m.pHi;
    if (res.pitch < lo) res.pitch = lo;
    else if (res.pitch > hi) res.pitch = hi;
    return res;
  }

  /* ---------------- per-frame ---------------- */
  function updateBias(m, dt) {
    m.biasT.set(0, 0, 0);
    if (!E.reduce && m.piece >= 0) {
      const p = pieces();
      const obj = p && p.tokens ? tokenObject(p.tokens[m.piece]) : null;
      if (obj) {
        obj.getWorldPosition(vTok);
        vTok.y = TOP_Y + 0.45;
        const d = Math.hypot(vTok.x - m.L1.x, vTok.z - m.L1.z);
        if (d < 3.5) {
          m.biasT.subVectors(vTok, m.L1).multiplyScalar(0.3 * Math.sqrt(1 - d / 3.5));
          const len = m.biasT.length();
          if (len > 0.9) m.biasT.multiplyScalar(0.9 / len);
        }
      }
    }
    m.bias.lerp(m.biasT, 1 - Math.exp(-dt * 2.2));
  }

  function target(m, dt, res) {
    if (m.raw < 1) {
      // watchdog: a global ENGINE.clearTweens() must not freeze the camera
      if (m.tw && E.tweens && E.tweens.indexOf(m.tw) < 0) {
        m.raw = Math.min(1, m.raw + dt / m.dur);
      }
      evalMove(m, progress(m, m.raw), res);
    } else {
      m.th += dt;
      charPos(m, 1, res.pos);
      res.pos.addScaledVector(m.O, Math.exp(-m.th / m.tau) - 1);
      charLook(m, 1, vL, true);
      orient(res.pos, vL, res, m.yawC0);
    }
    return res;
  }

  function snapTo(res) {
    S.px = res.pos.x; S.py = res.pos.y; S.pz = res.pos.z;
    S.yaw = res.yaw; S.pitch = res.pitch;
    S.pxV = S.pyV = S.pzV = S.yawV = S.pitchV = 0;
  }

  function applyCamera(dt, t) {
    const reduce = !!E.reduce;
    const life = (!reduce && options.handheld) ? 1 : 0;

    let yaw = S.yaw, pitch = S.pitch;
    const px = S.px, py = S.py, pz = S.pz;

    // handheld: fluid head on sticks, breathing operator. Worst case ~1.45 cm.
    let ox = 0, oy = 0, oz = 0;
    if (life) {
      const bobY = 0.0045 * Math.sin(t * 1.32 + 0.3);
      const bobR = 0.003 * Math.sin(t * 0.83 + 1.1);
      const dX = 0.0035 * (0.6 * Math.sin(t * 0.37) + 0.4 * Math.sin(t * 0.61 + 2.0));
      const dZ = 0.0035 * (0.6 * Math.sin(t * 0.29 + 1.0) + 0.4 * Math.sin(t * 0.53 + 4.0));
      const rx = -Math.cos(yaw), rz = Math.sin(yaw);   // camera right, horizontal
      ox = rx * bobR + dX;
      oy = bobY;
      oz = rz * bobR + dZ;
      yaw += 0.0011 * (0.6 * Math.sin(t * 0.23 + 0.5) + 0.4 * Math.sin(t * 0.41 + 2.2));
      pitch += 0.0008 * Math.sin(t * 0.31 + 0.7);
    }

    cam.position.set(px + ox, py + oy, pz + oz);
    const cp = Math.cos(pitch);
    const dx = Math.sin(yaw) * cp, dy = -Math.sin(pitch), dz = Math.cos(yaw) * cp;
    const reach = pitch > 2 * DEG ? Math.min(60, (py - TOP_Y) / Math.sin(pitch)) : 20;
    vB.set(cam.position.x + dx * reach, cam.position.y + dy * reach, cam.position.z + dz * reach);
    cam.up.set(0, 1, 0);
    cam.lookAt(vB);
    cam.updateMatrixWorld();

    // keep the engine rig in step so nothing else sees a jump
    const rig = E.rig;
    if (rig) {
      rig.pos.set(px, py, pz);
      rig.targetPos.copy(rig.pos);
      rig.aim.copy(vB);
      rig.targetLook.copy(vB);
      rig.moving = !!(move && move.raw < 1);
    }
  }

  /* ---------------- public API ---------------- */
  const CINE = (window.CINE = {
    SHOTS: SHOTS,
    options: options,

    build: function (ENGINE, WORLD, PIECES) {
      E = ENGINE;
      Wd = WORLD || null;
      Pc = PIECES || null;
      cam = E.camera;
      TOP_Y = (Wd && Wd.const && typeof Wd.const.TOP_Y === 'number') ? Wd.const.TOP_Y : 0.55;
      built = true;
      return CINE;
    },

    enter: function (beat, opts) {
      if (!built || !beat || !beat.pos) return;
      opts = opts || {};
      const reduce = !!E.reduce;
      const spec = shotFor(beat, opts);

      // cancel whatever was running (ours and any legacy engine camera tween)
      const interrupted = !!(move && move.raw < 1);
      if (move && move.tw) move.tw.update = function () {};
      E.clearTweens('cine');
      E.clearTweens('camera');
      E.clearTweens('look');

      if (!initialised) {
        const d = cam.getWorldDirection(vA);
        S.px = cam.position.x; S.py = cam.position.y; S.pz = cam.position.z;
        S.yaw = yawOf(d.x, d.z);
        S.pitch = Math.asin(clamp(-d.y, -1, 1));
        S.pxV = S.pyV = S.pzV = S.yawV = S.pitchV = 0;
      }

      const instant = !!opts.instant || reduce || spec.shot === 'cut';

      // first title entry (boot or fromIndex -1): crane down from the establishing frame
      if (!instant && beat.act === 'title' && (!initialised || opts.fromIndex === -1 || opts.fromIndex === undefined && !beatId)) {
        vA.fromArray(ESTABLISH.pos);
        vB.fromArray(ESTABLISH.look);
        tmpRes.pos.copy(vA);
        orient(vA, vB, tmpRes, 0);
        snapTo(tmpRes);
        initialised = true;
      }

      beatId = beat.id;
      const m = buildMove(beat, spec, opts, instant);
      move = m;
      m.piece = pieceChoreography(beat, instant, m.dur);

      if (instant) {
        // land on the authored frame (plus creep offset, if any)
        target(m, 0, tmpRes);
        guard(tmpRes, m);
        snapTo(tmpRes);
        followExtra = 0;
        initialised = true;
        return;
      }

      followExtra = interrupted ? INTERRUPT_FOLLOW : 0;
      m.tw = E.animate({
        dur: m.dur,
        ease: 'linear',
        tag: 'cine',
        update: function (k, raw) { if (move === m) m.raw = raw; },
        done: function () { if (move === m) m.raw = 1; }
      });
      initialised = true;
    },

    update: function (dt, t) {
      if (!built || !initialised || !move) return;
      dt = Math.max(0, Math.min(dt || 0, 0.05));
      if (t === undefined) t = performance.now() / 1000;
      const reduce = !!E.reduce;
      const m = move;

      updateBias(m, dt);
      target(m, dt, tmpRes);

      // mouse head-turn, routed through the guard
      const rig = E.rig;
      if (!reduce && options.parallax && rig && rig.parallax) {
        tmpRes.yaw -= rig.parallax.x * 0.035;
        tmpRes.pitch += rig.parallax.y * 0.02;
      }
      guard(tmpRes, m);

      if (reduce || dt === 0) {
        if (reduce) snapTo(tmpRes);
      } else {
        const st = FOLLOW + followExtra;
        followExtra *= Math.exp(-dt / 0.5);
        sdamp(S, 'px', tmpRes.pos.x, st, dt);
        sdamp(S, 'py', tmpRes.pos.y, st, dt);
        sdamp(S, 'pz', tmpRes.pos.z, st, dt);
        sdamp(S, 'yaw', unwrap(tmpRes.yaw, S.yaw), st, dt);
        sdamp(S, 'pitch', tmpRes.pitch, st, dt);
      }

      applyCamera(dt, t);
    },

    current: function () { return beatId; },

    moving: function () { return !!(move && move.raw < 1); },

    dispose: function () {
      if (E) E.clearTweens('cine');
      move = null;
      beatId = null;
      built = false;
      initialised = false;
      E = Wd = Pc = cam = null;
    }
  });
})();
