import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { type Object3D, Plane, Quaternion, Ray, Raycaster, Vector2, Vector3 } from 'three';
import { sfx } from '../audio/sfx';
import { controlsSeat } from '../net/online';
import { useGame } from '../store/gameStore';
import { createRollHint, markThrown } from '../ui/RollHint';
import { SEAT_ANGLE } from './CameraRig';
import { COURT, HOLD_Y, type Gesture } from './diceSim';
import { SURFACE_Y, toBoard, toWorld } from './layout';

/**
 * The roller's own hands on the dice. While a die is held, `pos` and `quat` (board units) are the pose
 * <Dice/> shows; on release a gesture is parked here for the next dice event to pick up. The number rolled
 * is always the engine's: the gesture only changes how the dice travel.
 */
export const diceHand = {
  holding: false,
  pos: [new Vector3(), new Vector3()],
  quat: [new Quaternion(), new Quaternion()],
  /** Where the dice are right now (written by <Dice/> every frame). */
  cur: { pos: [new Vector3(), new Vector3()], quat: [new Quaternion(), new Quaternion()] },
  parked: null as { g: Gesture; player: number; at: number } | null,
  sync(a: Object3D, b: Object3D, _roller: number) {
    this.cur.pos[0].copy(a.position);
    this.cur.pos[1].copy(b.position);
    this.cur.quat[0].copy(a.quaternion);
    this.cur.quat[1].copy(b.quaternion);
  },
  /** The parked gesture for this player's dice event, if it is fresh. */
  takeGesture(player: number): Gesture | undefined {
    const p = this.parked;
    this.parked = null;
    return p && p.player === player && performance.now() - p.at < 5000 ? p.g : undefined;
  },
};

const UP = new Vector3(0, 1, 0);
const damp = (lambda: number, dt: number) => 1 - Math.exp(-lambda * dt);
const GRAB_RADIUS = 1.05;
const REACH = COURT - 2;
const FLICK = 5;
const ray = new Ray();
const plane = new Plane(new Vector3(0, 1, 0), -HOLD_Y);
const hit = new Vector3();
const caster = new Raycaster();
const ndc = new Vector2();
const tmpQ = new Quaternion();
const tmpV = new Vector3();
const axis = new Vector3();

interface Sample {
  t: number;
  x: number;
  z: number;
}

export function DiceHand() {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const hint = useRef<ReturnType<typeof createRollHint> | null>(null);
  const live = useRef({
    can: false,
    id: -1,
    seat: 0,
    target: new Vector2(),
    samples: [] as Sample[],
    speed: 0,
    lastShake: 0,
    jitter: 0,
  });

  // Every pointer event while holding is ours; the camera never sees it.
  useEffect(() => {
    const el = gl.domElement;
    const L = live.current;

    const rayAt = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1, -(((e.clientY - r.top) / Math.max(1, r.height)) * 2 - 1));
      caster.setFromCamera(ndc, camera);
      // Into board units, like everything else here (a uniform scale leaves the direction alone).
      ray.copy(caster.ray);
      toBoard(ray.origin);
      return ray;
    };
    const overDice = (e: PointerEvent) => {
      const rr = rayAt(e);
      const radius = e.pointerType === 'mouse' ? GRAB_RADIUS : GRAB_RADIUS * 1.35;
      return diceHand.cur.pos.some((p) => rr.distanceSqToPoint(p) < radius * radius);
    };
    const aim = (e: PointerEvent) => {
      if (!rayAt(e).intersectPlane(plane, hit)) return;
      const s = tmpV.copy(hit).applyAxisAngle(UP, -SEAT_ANGLE[L.seat % 4]);
      const x = Math.max(-REACH, Math.min(REACH, s.x));
      const z = Math.max(-REACH, Math.min(REACH, s.z));
      L.target.set(x, z);
      const now = performance.now();
      L.samples.push({ t: now, x, z });
      while (L.samples.length > 2 && now - L.samples[0].t > 300) L.samples.shift();
    };
    const stop = (e: Event) => {
      e.stopImmediatePropagation();
      e.stopPropagation();
    };

    const down = (e: PointerEvent) => {
      if (!L.can || diceHand.holding || e.target !== el) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (!overDice(e)) return;
      stop(e);
      e.preventDefault();
      const st = useGame.getState();
      L.seat = st.game?.current ?? 0;
      L.id = e.pointerId;
      L.samples.length = 0;
      L.speed = 0;
      L.jitter = 0;
      for (let k = 0; k < 2; k++) {
        diceHand.pos[k].copy(diceHand.cur.pos[k]);
        diceHand.quat[k].copy(diceHand.cur.quat[k]);
      }
      diceHand.holding = true;
      document.body.dataset.holding = '1';
      el.style.cursor = 'grabbing';
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* a pointer that is already gone */
      }
      aim(e);
      sfx.play('click');
    };
    const move = (e: PointerEvent) => {
      if (diceHand.holding) {
        if (e.pointerId !== L.id) return;
        stop(e);
        aim(e);
        return;
      }
      if (e.pointerType === 'mouse' && e.target === el) {
        // Resting the pointer on the dice keeps the head still, so they do not slide away from the cursor.
        const over = L.can && e.buttons === 0 && overDice(e);
        el.style.cursor = over ? 'grab' : '';
        if (over) stop(e);
      }
    };
    const up = (e: PointerEvent) => {
      if (!diceHand.holding || e.pointerId !== L.id) return;
      stop(e);
      aim(e);
      throwDice(L, e.type === 'pointercancel');
      el.style.cursor = '';
      try {
        el.releasePointerCapture(e.pointerId);
      } catch {
        /* already released */
      }
    };

    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
      diceHand.holding = false;
      delete document.body.dataset.holding;
    };
  }, [camera, gl]);

  useFrame((_, dtRaw) => {
    const dt = Math.min(0.05, dtRaw);
    const st = useGame.getState();
    const g = st.game;
    const L = live.current;
    const me = g?.players[g.current];
    const ok =
      !!g &&
      !!me &&
      st.screen === 'game' &&
      g.phase === 'preRoll' &&
      !g.pending &&
      !me.bankrupt &&
      !st.playing &&
      st.queue.length === 0 &&
      !st.panel &&
      controlsSeat(g, g.current);
    // The dice must have settled by the roller's hand before they can be picked up.
    const there = ok && diceHand.cur.pos[0].distanceTo(restSpot(g.current)) < 2.4;
    L.can = !!there || diceHand.holding;

    // The hint follows the dice on screen.
    const h = (hint.current ??= createRollHint(gl.domElement.parentElement ?? document.body));
    if (!diceHand.holding) {
      toWorld(tmpV.copy(diceHand.cur.pos[0]).add(diceHand.cur.pos[1]).multiplyScalar(0.5)).project(camera);
      const onScreen = tmpV.z < 1 && Math.abs(tmpV.x) < 1.2 && Math.abs(tmpV.y) < 1.2;
      h.update(L.can, false, onScreen ? (tmpV.x * 0.5 + 0.5) * gl.domElement.clientWidth : null, onScreen ? (-tmpV.y * 0.5 + 0.5) * gl.domElement.clientHeight : null);
      return;
    }
    h.update(L.can, true, null, null);
    if (!ok) {
      // The turn moved on under the hand (a timer, a dropped connection): let go without a throw.
      diceHand.holding = false;
      delete document.body.dataset.holding;
      return;
    }

    const reduce = st.settings.reduceMotion;
    const angle = SEAT_ANGLE[L.seat % 4];
    // How fast the hand moves, over the last 120 ms.
    const now = performance.now();
    const v = velocity(L.samples, now);
    const speed = Math.hypot(v.x, v.z);
    L.speed += (speed - L.speed) * damp(14, dt);
    L.jitter += dt;

    const calm = reduce ? 0.25 : 1;
    const amp = Math.min(0.3, L.speed * 0.012) * calm;
    for (let k = 0; k < 2; k++) {
      const side = k ? 1 : -1;
      const wob = Math.sin(L.jitter * 46 + k * 2.1);
      const wob2 = Math.cos(L.jitter * 38 + k * 1.3);
      tmpV.set(L.target.x + side * 0.62 + wob * amp, 0, L.target.y + side * 0.14 + wob2 * amp).applyAxisAngle(UP, angle);
      const p = diceHand.pos[k];
      const kk = damp(18, dt);
      p.x += (tmpV.x - p.x) * kk;
      p.z += (tmpV.z - p.z) * kk;
      const bob = Math.sin(L.jitter * 30 + k) * amp * 0.5;
      p.y += (HOLD_Y + k * 0.12 + bob - p.y) * damp(12, dt);
      // Tumble in the hand: faster the harder it is shaken, always a little alive.
      const w = (1.2 + L.speed * 0.8) * calm * dt;
      axis.set(v.z + 0.3, 0.45, -v.x + 0.2 * (k ? 1 : -1)).normalize();
      tmpQ.setFromAxisAngle(axis, w * (k ? 1 : 1.2));
      diceHand.quat[k].premultiply(tmpQ).normalize();
    }
    // Rattle, louder with speed.
    if (L.speed > 4 && now - L.lastShake > 120) {
      L.lastShake = now;
      sfx.play('shake', 0, Math.min(1, (L.speed / 34) * (reduce ? 0.5 : 1)));
    }
  });

  useEffect(() => () => {
    hint.current?.dispose();
    hint.current = null;
  }, []);
  return null;
}

const rest = new Vector3();
/** Where the first die waits in front of a seat (kept in step with <Dice/>). */
function restSpot(seat: number) {
  return rest.set(5.2, SURFACE_Y + 0.45, 4.7).applyAxisAngle(UP, SEAT_ANGLE[seat % 4]);
}

/** Hand velocity in table units per second from the pointer samples of the last 120 ms. */
function velocity(samples: Sample[], now: number) {
  const recent = samples.filter((s) => now - s.t <= 120);
  if (recent.length < 2) return { x: 0, z: 0 };
  const a = recent[0];
  const b = recent[recent.length - 1];
  const dt = Math.max(0.03, (b.t - a.t) / 1000);
  return { x: (b.x - a.x) / dt, z: (b.z - a.z) / dt };
}

/** Lets go: works out the gesture in the seat's frame and rolls with it. */
function throwDice(L: { seat: number; samples: Sample[] }, cancelled: boolean) {
  const angle = SEAT_ANGLE[L.seat % 4];
  const v = cancelled ? { x: 0, z: 0 } : velocity(L.samples, performance.now());
  let speed = Math.hypot(v.x, v.z);
  const held = [0, 1].map((k) => {
    const p = tmpV.copy(diceHand.pos[k]).applyAxisAngle(UP, -angle);
    const q = new Quaternion().setFromAxisAngle(UP, -angle).multiply(diceHand.quat[k]);
    return { x: p.x, z: p.z, q: [q.x, q.y, q.z, q.w] as [number, number, number, number] };
  }) as Gesture['dice'];
  const mx = (held![0].x + held![1].x) / 2;
  const mz = (held![0].z + held![1].z) / 2;
  let vx = v.x * 0.75;
  let vz = v.z * 0.75;
  if (speed < FLICK) {
    // No flick: a gentle toss toward the middle of the table.
    let dx = -mx;
    let dz = -mz;
    if (speed > 1) {
      dx = v.x;
      dz = v.z;
    }
    const d = Math.hypot(dx, dz) || 1;
    vx = (dx / d) * 4.2;
    vz = (dz / d) * 4.2;
    speed = 4.2;
  }
  const g: Gesture = { x: mx, z: mz, vx, vz, dice: held };
  diceHand.holding = false;
  delete document.body.dataset.holding;
  diceHand.parked = { g, player: useGame.getState().game?.current ?? L.seat, at: performance.now() };
  const err = useGame.getState().dispatch({ type: 'ROLL' });
  if (err) diceHand.parked = null;
  else markThrown();
}
