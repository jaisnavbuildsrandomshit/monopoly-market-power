import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MathUtils, type PerspectiveCamera, Spherical, Vector3 } from 'three';
import { GROUPS } from '../engine/board';
import type { GameEvent, GameState } from '../engine/types';
import { useOnline } from '../net/online';
import { faceoffOf, sheetView } from '../store/faceoff';
import { isBusy, useGame } from '../store/gameStore';
import { gazeChanged, toSeatGaze, type Gaze } from './characters/gaze';
import { BOARD_SCALE, FUND_SPOT, HALF, POSES, SURFACE_WORLD, SURFACE_Y, toWorld } from './layout';
import { SEAT_ANGLE } from './seating';

/** Live token positions, written by <Tokens/> every frame so the head can follow them. */
export const tokenWorld: Vector3[] = [0, 1, 2, 3].map(() => new Vector3());
/** Live midpoint of the two dice, written by <Dice/>. */
export const diceWorld = new Vector3(0, SURFACE_WORLD, 0);
/** The chair the camera sits in right now (−1 while orbiting on the title screen). Characters read it. */
export const camSeat = { seat: -1 };
/** Live head positions of the characters in each seat, written by <Characters/>. */
export const headWorld: Vector3[] = [0, 1, 2, 3].map(() => new Vector3(0, 22, 0));
/** Camera shake (decays), kicked by table slams. */
const shake = { amount: 0 };
/** Where the eyes are focused: on the table under the gaze, or far off at the skyline. Depth of field reads it. */
export const gazeWorld = new Vector3(0, SURFACE_WORLD, 0);

const DECK_SPOT = { shock: toWorld(new Vector3(-7.7, SURFACE_Y, -7.5)), policy: toWorld(new Vector3(7.7, SURFACE_Y, -7.5)) };
const FUND = toWorld(FUND_SPOT.clone());
const WHEEL_SPOT = new Vector3(0, SURFACE_WORLD, 0);
/** Across the table from the viewer, at head height: everyone's faces, the lamps and the neon behind. */
const across = new Vector3();
/** The face of whoever has just won. */
const winner = new Vector3();
/** The face of whoever you are dealing with. */
const facing = new Vector3();
const tile = (i: number) => toWorld(new Vector3(POSES[i].x, SURFACE_Y, POSES[i].z));

/** What the head turns toward: a point of interest, how hard to look and how fast. */
interface Focus {
  p: Vector3;
  /** Seconds for the head to settle on it. */
  tau: number;
  /** How far to lean in at least (0 is sitting back, 1 is nose on it). */
  lean?: number;
  /** Sit this far from it instead: a portrait, head and shoulders. */
  near?: number;
}

function focusOfEvent(e: GameEvent): Focus | null {
  switch (e.t) {
    case 'dice':
      return { p: diceWorld, tau: 0.22 };
    case 'wheel':
      return { p: WHEEL_SPOT, tau: 0.4, lean: 0.4 };
    case 'finale': {
      const a = SEAT_ANGLE[Math.max(0, camSeat.seat) % 4];
      return { p: across.set(-Math.sin(a) * 34, 13, -Math.cos(a) * 34), tau: 0.5 };
    }
    case 'gameOver': {
      // The winner takes the picture. When that is you, watch the others clap.
      if (e.winner !== null && e.winner % 4 !== camSeat.seat) return { p: winner.copy(headWorld[e.winner % 4]).setY(headWorld[e.winner % 4].y - 9), tau: 0.45, near: 74 };
      const a = SEAT_ANGLE[Math.max(0, camSeat.seat) % 4];
      return { p: across.set(-Math.sin(a) * 34, 13, -Math.cos(a) * 34), tau: 0.5 };
    }
    case 'trick':
      // Who did it, unless a firm on the board is the story or it was you.
      if (e.space !== undefined && !e.blocked) return { p: tile(e.space), tau: 0.3 };
      if (e.player !== camSeat.seat) return { p: headWorld[e.player % 4], tau: 0.25 };
      return e.target !== undefined ? { p: headWorld[e.target % 4], tau: 0.25 } : null;
    case 'skill':
      // Whoever did it has the stage; when it was you, look at who or what it hit.
      if (e.player !== camSeat.seat) return { p: headWorld[e.player % 4], tau: 0.22, lean: 0.25 };
      if (e.space !== undefined) return { p: tile(e.space), tau: 0.3 };
      return e.target !== undefined ? { p: headWorld[e.target % 4], tau: 0.25 } : null;
    case 'bounty':
      return e.player === camSeat.seat ? null : { p: headWorld[e.player % 4], tau: 0.3 };
    case 'move':
      return { p: tokenWorld[e.player], tau: 0.16 };
    case 'buy':
    case 'build':
    case 'sell':
    case 'mortgage':
      return { p: tile(e.space), tau: 0.35 };
    case 'auction':
      return { p: tile(e.space), tau: 0.35 };
    case 'pay':
      if (e.space !== undefined) return { p: tile(e.space), tau: 0.35 };
      if (e.to === 'fund') return { p: FUND, tau: 0.4 };
      return null;
    case 'card':
      return { p: DECK_SPOT[e.deck], tau: 0.35 };
    case 'monopoly': {
      const m = GROUPS[e.group].members;
      const c = m.reduce((v, i) => v.add(tile(i)), new Vector3()).divideScalar(m.length);
      return { p: c, tau: 0.45 };
    }
    case 'court':
    case 'antitrust':
      return { p: tile(9), tau: 0.4 };
    case 'park':
      return { p: tile(18), tau: 0.4 };
    case 'payday':
      return { p: tokenWorld[e.player], tau: 0.35 };
    case 'turn':
      // Whose turn is it? Look at them for a beat.
      return e.player === camSeat.seat ? null : { p: headWorld[e.player % 4], tau: 0.3 };
    default:
      return null;
  }
}

function focusOf(g: GameState, event: GameEvent | undefined, busy: boolean): Focus | null {
  if (event) {
    const f = focusOfEvent(event);
    if (f) return f;
  }
  if (busy) return null;
  const pend = g.pending;
  if (pend && (pend.kind === 'buy' || pend.kind === 'auction')) return { p: tile(pend.space), tau: 0.4 };
  if (pend?.kind === 'card') return { p: DECK_SPOT[pend.deck], tau: 0.4 };
  const them = faceoffOf(g)?.who;
  if (them !== undefined && them % 4 !== camSeat.seat) return { p: facing.copy(headWorld[them % 4]).setY(headWorld[them % 4].y - 4.5), tau: 0.45, near: 55 };
  return null;
}

/**
 * The seated pose for a screen shape, in the seat-0 frame: eye distance R from a look point t units
 * toward the player from the centre, pitched down by `pitch`. A wide screen sits in the chair; a phone
 * stands over the table, at the closest distance where the near edge of the board still fits its width.
 */
function seatedPose(aspect: number, top: boolean, back: boolean) {
  const wide = aspect >= 1.25;
  if (wide && !top) {
    // Sitting in the chair like a real player: the whole board in the lower part of the frame and the
    // people round the table, face and shoulders, along the top.
    const { fov, pitch, eyeY, eyeZ } = back ? SAT_BACK : SEATED;
    const R = eyeY / Math.sin(pitch);
    return { fov, pitch, t: eyeZ - R * Math.cos(pitch), R, side: 0 };
  }
  if (!top) {
    // A tall screen: the face across the table goes between the name cards at the top, the whole board under it,
    // and the buttons below that. `near` pulls the eye toward the front edge of the board when there is width to spare.
    const fov = 70;
    const near = aspect < TALL.aspect ? TALL.aspect / aspect : aspect > 0.6 ? Math.max(0.7, 0.6 / aspect) : 1;
    const eyeY = TALL.eyeY * near;
    const eyeZ = TALL.edge + (TALL.eyeZ - TALL.edge) * near;
    const pitch = Math.atan2(eyeY - TALL.crownY, eyeZ - TALL.crownZ) + Math.atan((1 - 2 * TALL.crownAt) * Math.tan(MathUtils.degToRad(fov / 2)));
    const R = eyeY / Math.sin(pitch);
    return { fov, pitch, t: eyeZ - R * Math.cos(pitch), R, side: 0 };
  }
  // Standing over the table: steep enough to read the whole board like a map (worked out in board units).
  const fov = aspect < 1 ? 46 : 38;
  const pitch = 0.95;
  const t = 3;
  const tanH = Math.tan(MathUtils.degToRad(fov / 2)) * aspect * 0.97;
  const R = Math.max(34, HALF / tanH + (HALF - t) * Math.cos(pitch));
  return { fov, pitch, t: t * BOARD_SCALE, R: R * BOARD_SCALE, side: aspect > 1.3 ? -3 * BOARD_SCALE : 0 };
}
/** The chair of a wide screen: eye height and distance from the table's middle, pitch and lens. (Yaw is for visual checks.) */
const SEATED = { fov: 60, pitch: 0.425, eyeY: 31, eyeZ: 47.5, yaw: 0 };
/** Leaning back for a standoff: every face and the cards between them, above the sheet. */
const SAT_BACK = { fov: 60, pitch: 0.515, eyeY: 38, eyeZ: 60 };
/** A tall screen: the eye for a phone this narrow, the front edge of the board, and where the top of a tall head goes (0 is the top of the picture). */
const TALL = { aspect: 0.462, eyeY: 52, eyeZ: 46, edge: 18.5, crownY: 31.5, crownZ: -36, crownAt: 0.12 };
if (typeof window !== 'undefined') Object.assign(window, { __mpSeated: SEATED, __mpSatBack: SAT_BACK, __mpGaze: { gaze: gazeWorld, heads: headWorld } });

const damp = (lambda: number, dt: number) => 1 - Math.exp(-lambda * dt);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

const eyeGoal = new Vector3();
const lookGoal = new Vector3();
const base = new Vector3();
const dir = new Vector3();
const toHead = new Vector3();
const sph = new Spherical();

export function CameraRig() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const gl = useThree((s) => s.gl);
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const height = useThree((s) => s.size.height);

  const eye = useRef(new Vector3(0, 30, 40));
  const look = useRef(new Vector3(0, 0, 0));
  const theta = useRef(0);
  const orbit = useRef(0);
  const seat = useRef(-1);
  const focusDist = useRef(30);
  /** Looking lower than the point of interest, so it stays above the sheet that asks about it (radians). */
  const under = useRef(0);
  const gazeAt = useRef(0);
  const lastGaze = useRef<Gaze | null>(null);
  // The player's own head movement on top of the auto look: yaw and pitch (radians) and a lean (0 = seated).
  const user = useRef({ yaw: 0, pitch: 0, lean: 0, dragging: false });
  // Mouse look: where the cursor asks the head to turn (set by hovering over the scene).
  const mouse = useRef({ yaw: 0, pitch: 0 });

  // Drag to look, wheel or pinch to lean in. Clicks on tiles still work: Board ignores drags.
  useEffect(() => {
    const el = gl.domElement;
    el.style.touchAction = 'none';
    const pts = new Map<number, { x: number; y: number }>();
    let moved = 0;
    let pinch = 0;
    const perPx = () => MathUtils.degToRad(camera.fov) / Math.max(200, height);

    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      moved = 0;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = Math.hypot(a.x - b.x, a.y - b.y);
      }
    };
    const move = (e: PointerEvent) => {
      const p = pts.get(e.pointerId);
      // Mouse look: hovering over the scene turns the head toward the cursor (a dead zone in the middle
      // keeps the board steady). Over the interface the head stays where it was.
      if (!p && e.pointerType === 'mouse' && e.buttons === 0 && e.target === el) {
        const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
        const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
        const curve = (v: number) => (Math.sign(v) * Math.max(0, Math.abs(v) - 0.12)) / 0.88;
        mouse.current.yaw = -curve(nx) * 1.15;
        mouse.current.pitch = -curve(ny) * (ny < 0 ? 0.6 : 0.4);
        return;
      }
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      const u = user.current;
      if (pts.size >= 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        u.lean = MathUtils.clamp(u.lean + (d - pinch) * 0.0035, -0.35, 0.62);
        pinch = d;
        return;
      }
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved < 6) return;
      u.dragging = true;
      // Grab the world: the table follows the finger, so the head turns the other way.
      const k = perPx() * 1.15;
      u.yaw = MathUtils.clamp(u.yaw + dx * k, -1.25, 1.25);
      u.pitch = MathUtils.clamp(u.pitch + dy * k, -0.55, 0.75);
    };
    const up = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      if (pts.size === 0) user.current.dragging = false;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const u = user.current;
      u.lean = MathUtils.clamp(u.lean - e.deltaY * 0.0012, -0.35, 0.62);
    };
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      el.removeEventListener('wheel', wheel);
    };
  }, [gl, camera, height]);

  // Table slams shake the camera a little.
  useEffect(() => {
    const onShake = (e: Event) => {
      shake.amount = Math.min(1.2, shake.amount + ((e as CustomEvent<{ amount: number }>).detail?.amount ?? 0.5));
    };
    window.addEventListener('mp:shake', onShake);
    return () => window.removeEventListener('mp:shake', onShake);
  }, []);

  // Recenter from the HUD: sit back down and look at the board.
  useEffect(() => {
    const onRecenter = () => {
      const u = user.current;
      u.yaw = 0;
      u.pitch = 0;
      u.lean = 0;
      mouse.current.yaw = 0;
      mouse.current.pitch = 0;
    };
    window.addEventListener('mp:recenter', onRecenter);
    return () => window.removeEventListener('mp:recenter', onRecenter);
  }, []);

  useFrame((state, rawDt) => {
    const dt = Math.min(0.1, rawDt);
    const st = useGame.getState();
    const reduce = st.settings.reduceMotion;
    const u = user.current;
    let fov = 38;

    if (st.screen !== 'game' || !st.game) {
      // Title and setup: walk slowly around the table.
      seat.current = -1;
      orbit.current += dt * 0.05;
      // Just inside the ring of players, so the ones across the table face the camera.
      const r = aspect < 1 ? 30 : 26;
      eyeGoal.set(Math.sin(orbit.current) * r, aspect < 1 ? 30 : 24, Math.cos(orbit.current) * r);
      lookGoal.set(0, aspect < 1 ? 8 : 15, 0);
      fov = aspect < 1 ? 56 : 44;
      eye.current.lerp(eyeGoal, damp(reduce ? 8 : 1.6, dt));
      look.current.lerp(lookGoal, damp(reduce ? 8 : 2, dt));
      camera.position.copy(eye.current);
      camera.lookAt(look.current);
      theta.current = Math.atan2(camera.position.x, camera.position.z);
      gazeWorld.copy(look.current);
    } else {
      const g = st.game;
      const busy = isBusy(st);
      const top = st.settings.view === 'top';

      // Which chair: online, your own; hot seat, the human whose turn it is (bots are watched from there).
      const on = useOnline.getState();
      if (on.role !== 'local' && on.mySeat !== null) seat.current = on.mySeat;
      else {
        const cur = g.players[g.current];
        if (!busy && cur && !cur.bot && !cur.bankrupt) seat.current = g.current;
        if (seat.current < 0 || seat.current >= g.players.length) {
          const first = g.players.findIndex((p) => !p.bot);
          seat.current = first < 0 ? 0 : first;
        }
      }

      // Walk around the table to the chair (the short way).
      const goalTheta = SEAT_ANGLE[seat.current % 4];
      theta.current += wrap(goalTheta - theta.current) * damp(reduce ? 12 : 2.2, dt);
      const th = theta.current;
      const cos = Math.cos(th);
      const sin = Math.sin(th);
      const rot = (v: Vector3) => v.set(v.x * cos + v.z * sin, v.y, -v.x * sin + v.z * cos);

      const event = st.playing?.event.t;
      const meeting = event === 'standoff' || event === 'reveal' || (!event && g.phase === 'standoff');
      const pose = seatedPose(aspect, top, meeting);
      fov = pose.fov;
      // Seated eye and the default look point, in the seat-0 frame, then turned to the chair.
      base.set(pose.side, 0, pose.t);
      rot(base);
      eyeGoal.set(pose.side, pose.R * Math.sin(pose.pitch), pose.t + pose.R * Math.cos(pose.pitch));
      rot(eyeGoal);
      lookGoal.copy(base);

      const focus = focusOf(g, st.playing?.event, busy);
      let tau = 0.5;
      if (focus) {
        // Turn the head to the action and lean toward it when it is across the table.
        lookGoal.lerp(focus.p, top ? 0.12 : 0.88);
        tau = focus.tau;
        if (!top) {
          const far = eyeGoal.distanceTo(focus.p);
          const lean = focus.near
            ? MathUtils.clamp(1 - (focus.near * (aspect < 0.85 ? 1.2 : 1)) / far, 0, 0.62)
            : Math.max(focus.lean ?? 0, MathUtils.clamp((far - pose.R * 0.75) / pose.R, 0, 0.42) * (aspect < 0.85 ? 1 : 0.75));
          eyeGoal.lerp(focus.p, lean);
          eyeGoal.y = Math.max(eyeGoal.y, 11);
        }
        // New action pulls your gaze back from wherever you were looking (unless the mouse is steering).
        if (!u.dragging && !st.settings.mouseLook) {
          const k = damp(reduce ? 20 : 3, dt);
          u.yaw -= u.yaw * k;
          u.pitch -= u.pitch * k;
        }
      }

      // Mouse look steers the head smoothly toward the cursor.
      if (st.settings.mouseLook && !top && !u.dragging) {
        const k = damp(reduce ? 20 : 5, dt);
        u.yaw += (mouse.current.yaw - u.yaw) * k;
        u.pitch += (mouse.current.pitch - u.pitch) * k;
      }

      // The player's own lean: toward the look point, or back in the chair.
      const leanGoal = eyeGoal.clone().lerp(lookGoal, u.lean);
      eyeGoal.copy(leanGoal);

      eye.current.lerp(eyeGoal, damp(reduce ? 14 : 1 / Math.max(0.12, tau * 1.6), dt));
      look.current.lerp(lookGoal, damp(reduce ? 14 : 1 / Math.max(0.08, tau), dt));

      // A living head: a slow breath and a little sway (off with reduced motion).
      const t = state.clock.elapsedTime;
      const breath = reduce || top ? 0 : 1;
      camera.position.copy(eye.current);
      camera.position.y += Math.sin(t * 0.85) * 0.05 * breath;
      camera.position.x += Math.sin(t * 0.37) * 0.04 * breath * cos;
      camera.position.z -= Math.sin(t * 0.37) * 0.04 * breath * sin;
      if (shake.amount > 0.001 && !reduce) {
        camera.position.x += (Math.random() - 0.5) * shake.amount * 0.9;
        camera.position.y += (Math.random() - 0.5) * shake.amount * 0.9;
        shake.amount *= Math.exp(-dt * 7);
      }

      // Look direction from the head, then the player's own turn of the head on top.
      dir.subVectors(look.current, camera.position).normalize();
      sph.setFromVector3(dir);
      sph.theta += u.yaw + SEATED.yaw;
      // With a sheet open, what it is about sits in the middle of what stays free between the top bar and the sheet.
      const free = (sheetView.top + (aspect < 0.85 ? 0.19 : 0.1)) / 2;
      const lower = sheetView.top < 1 && !busy && !top && !meeting ? Math.atan((1 - 2 * free) * Math.tan(MathUtils.degToRad(fov / 2))) : 0;
      // A banner hangs over the top of the picture: the faces go below it.
      const now = st.playing?.event.t;
      const higher = !top && (now === 'gameOver' || now === 'finale') ? -0.09 : 0;
      under.current += (MathUtils.clamp(lower, 0, 0.32) + higher - under.current) * damp(reduce ? 14 : 2.6, dt);
      // phi is measured from straight up: allow a glance a little above the horizon, down to the lap.
      sph.phi = MathUtils.clamp(sph.phi - u.pitch + under.current, Math.PI / 2 - 0.25, Math.PI - 0.06);
      dir.setFromSpherical(sph);
      camera.lookAt(camera.position.x + dir.x, camera.position.y + dir.y, camera.position.z + dir.z);

      // Online: share where you are looking (about 8 times a second, only when it changes), so your
      // character's head follows your camera at everyone else's table.
      if (on.role !== 'local' && on.status === 'playing' && on.mySeat !== null && t - gazeAt.current > 0.12) {
        const gz = toSeatGaze(dir.x, dir.y, dir.z, SEAT_ANGLE[on.mySeat % 4]);
        if (gazeChanged(lastGaze.current, gz)) {
          on.gaze(gz);
          lastGaze.current = gz;
          gazeAt.current = t;
        }
      }

      // The eyes refocus where the gaze meets the table, or on the skyline when looking up.
      let want = 160;
      if (dir.y < -0.02) {
        const hit = (SURFACE_WORLD - camera.position.y) / dir.y;
        if (hit > 0 && hit < 110) want = hit;
      }
      // Looking at somebody brings them into focus.
      if (!top) {
        let near = 0.2;
        for (let k = 0; k < Math.min(4, g.players.length); k++) {
          if (k === seat.current || g.players[k].bankrupt) continue;
          toHead.copy(headWorld[k]).sub(camera.position);
          toHead.y -= 4; // their eyes: headWorld is where their speech bubble hangs
          const off = dir.angleTo(toHead);
          if (off < near) {
            near = off;
            want = toHead.length();
          }
        }
      }
      const show = st.playing?.event;
      if (!top && (show?.t === 'finale' || show?.t === 'gameOver')) {
        const them = show.t === 'gameOver' && show.winner !== null && show.winner % 4 !== seat.current;
        want = camera.position.distanceTo(them ? winner : across); // on the faces
      }
      focusDist.current += (want - focusDist.current) * damp(reduce ? 20 : 4, dt);
      gazeWorld.copy(camera.position).addScaledVector(dir, focusDist.current);
    }

    camSeat.seat = seat.current;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov += (fov - camera.fov) * damp(reduce ? 20 : 3, dt);
      camera.updateProjectionMatrix();
    }
  });

  return null;
}
