import { Body, Box, Material, ContactMaterial, Plane, Quaternion as CQuat, Vec3, World } from 'cannon-es';
import { Quaternion, Vector3 } from 'three';
import { nextRandom } from '../engine/rng';
import { SURFACE_Y } from './layout';

// The throw is simulated up front with real rigid-body physics, then replayed.
// The rules engine already decided the numbers, so each die mesh gets a constant
// re-orientation that puts the wanted face where the simulated top face ended up.

export const DIE = 0.9;
const HALF = DIE / 2;

/** Face values on the local axes +x, −x, +y, −y, +z, −z (opposite faces sum to 7). */
export const FACE_ON_AXIS = [3, 4, 1, 6, 2, 5];
export const AXES = [
  new Vector3(1, 0, 0),
  new Vector3(-1, 0, 0),
  new Vector3(0, 1, 0),
  new Vector3(0, -1, 0),
  new Vector3(0, 0, 1),
  new Vector3(0, 0, -1),
];
export const axisOf = (value: number) => AXES[FACE_ON_AXIS.indexOf(value)];

export interface Throw {
  /** Per frame (60 fps), per die: position and quaternion. */
  pos: [number, number, number][][];
  rot: [number, number, number, number][][];
  seconds: number;
  /** Moments a die struck something, in simulated seconds, with strength 0..1 (for sound). */
  impacts: { t: number; strength: number }[];
}

/**
 * How the roller threw, in the frame of their own seat (seat 0 sits at +z looking toward −z, +x is to their right):
 * where the dice left the hand on the table, and how fast they were moving (table units per second).
 */
export interface Gesture {
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** Where each die actually was in the hand (position and orientation), so the throw continues from there. */
  dice?: [{ x: number; z: number; q: [number, number, number, number] }, { x: number; z: number; q: [number, number, number, number] }];
}

/** The dice stay inside this square (the kerb round it), measured to the centre of a die. */
export const COURT = 6.8;
/** Where a hand holds the dice above the table. */
export const HOLD_Y = SURFACE_Y + 1.9;
export const MAX_THROW_SPEED = 19;
export const MIN_THROW_SPEED = 3.2;
const SIM_SECONDS = 3.6;

/** Turns a die so its nearest face is flat on the table (used only if physics leaves it leaning). */
function flatten(q: Quaternion): Quaternion {
  let best = AXES[0];
  let bestY = -Infinity;
  for (const ax of AXES) {
    tmp.copy(ax).applyQuaternion(q);
    if (tmp.y > bestY) {
      bestY = tmp.y;
      best = ax;
    }
  }
  tmp.copy(best).applyQuaternion(q);
  return new Quaternion().setFromUnitVectors(tmp, UP).multiply(q);
}
const UP = new Vector3(0, 1, 0);

/** The dice must lie this far apart (centre to centre), so neither number hides behind the other die. */
const APART = DIE * 1.45;

/**
 * A throw whose dice end side by side. Now and then one lands on the other or leans against it: that throw
 * is taken again with a slightly different spin (the same one on every device).
 */
export function simulateThrow(seed: number, gesture?: Gesture): Throw {
  let best: Throw | null = null;
  let bestGap = -1;
  for (let i = 0; i < 8; i++) {
    const t = throwOnce(seed + i * 7717, gesture);
    const [a, b] = t.pos[t.pos.length - 1];
    const gap = Math.hypot(a[0] - b[0], a[2] - b[2]);
    if (gap > bestGap) {
      bestGap = gap;
      best = t;
    }
    if (gap >= APART) break;
  }
  return best!;
}

function throwOnce(seed: number, gesture?: Gesture): Throw {
  let s = seed >>> 0 || 1;
  const rnd = () => {
    const [v, n] = nextRandom(s);
    s = n;
    return v;
  };
  const world = new World({ gravity: new Vec3(0, -38, 0) });
  world.allowSleep = true;
  const felt = new Material('felt');
  const ivory = new Material('die');
  world.addContactMaterial(new ContactMaterial(felt, ivory, { friction: 0.32, restitution: 0.34 }));
  world.addContactMaterial(new ContactMaterial(ivory, ivory, { friction: 0.2, restitution: 0.4 }));

  const ground = new Body({ mass: 0, material: felt });
  ground.addShape(new Plane());
  ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  ground.position.set(0, SURFACE_Y, 0);
  world.addBody(ground);
  const walls: [number, number, number, number][] = [
    [6.8, 0, 0, -Math.PI / 2],
    [-6.8, 0, 0, Math.PI / 2],
    [0, 6.8, Math.PI, 0],
    [0, -6.8, 0, 0],
  ];
  for (const [x, z, ry, ry2] of walls) {
    const w = new Body({ mass: 0, material: felt });
    w.addShape(new Plane());
    w.position.set(x, 0, z);
    w.quaternion.setFromEuler(0, ry || ry2, 0);
    world.addBody(w);
  }

  const dice: Body[] = [];
  for (let k = 0; k < 2; k++) {
    const b = new Body({ mass: 1, material: ivory, linearDamping: 0.08, angularDamping: 0.12, sleepSpeedLimit: 0.12, sleepTimeLimit: 0.25 });
    b.addShape(new Box(new Vec3(HALF, HALF, HALF)));
    if (gesture) {
      // Leaves the hand where it was let go, along the way it was moving, side by side.
      let vx = gesture.vx;
      let vz = gesture.vz;
      let sp = Math.hypot(vx, vz);
      if (!(sp > 1e-3)) {
        vx = 0;
        vz = -1;
        sp = 1;
      }
      const want = Math.min(MAX_THROW_SPEED, Math.max(MIN_THROW_SPEED, sp));
      vx = (vx / sp) * want;
      vz = (vz / sp) * want;
      const px = -vz / want;
      const pz = vx / want;
      const side = (k - 0.5) * 1.15;
      const lim = COURT - 1.3;
      const cl = (v: number) => Math.max(-lim, Math.min(lim, v));
      const held = gesture.dice?.[k];
      if (held) {
        b.position.set(cl(held.x), HOLD_Y + k * 0.1, cl(held.z));
        b.quaternion.set(held.q[0], held.q[1], held.q[2], held.q[3]);
        rnd();
        rnd();
        rnd();
      } else {
        b.position.set(cl(gesture.x + px * side + (rnd() - 0.5) * 0.12), HOLD_Y + k * 0.35, cl(gesture.z + pz * side + (rnd() - 0.5) * 0.12));
        b.quaternion.setFromEuler(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28);
      }
      b.velocity.set(vx * (0.94 + rnd() * 0.12), 0.5 + rnd() * 1.5, vz * (0.94 + rnd() * 0.12));
      const spin = 8 + want * 1.4;
      b.angularVelocity.set((rnd() - 0.5) * spin * 2, (rnd() - 0.5) * spin * 2, (rnd() - 0.5) * spin * 2);
    } else {
      b.position.set(-4.6 + k * 1.3 + rnd() * 0.5, 2.6 + k * 0.6, 4.8 - k * 0.5 + rnd() * 0.4);
      b.quaternion.setFromEuler(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28);
      b.velocity.set(7 + rnd() * 3, 1.5 + rnd() * 2, -7.5 - rnd() * 3);
      b.angularVelocity.set((rnd() - 0.5) * 30, (rnd() - 0.5) * 30, (rnd() - 0.5) * 30);
    }
    world.addBody(b);
    dice.push(b);
  }

  const out: Throw = { pos: [], rot: [], seconds: 0, impacts: [] };
  const dt = 1 / 120;
  let time = 0;
  let lastHit = -1;
  for (const d of dice) {
    d.addEventListener('collide', (ev: { contact: { getImpactVelocityAlongNormal(): number } }) => {
      const v = Math.abs(ev.contact.getImpactVelocityAlongNormal());
      if (v < 0.9 || time - lastHit < 0.035) return;
      lastHit = time;
      out.impacts.push({ t: time, strength: Math.min(1, v / 9) });
    });
  }
  const flat = (d: Body) => {
    const q = new Quaternion(d.quaternion.x, d.quaternion.y, d.quaternion.z, d.quaternion.w);
    let top = -1;
    for (const ax of AXES) top = Math.max(top, tmp.copy(ax).applyQuaternion(q).y);
    return top > 0.985;
  };
  const record = () => {
    out.pos.push(dice.map((d) => [d.position.x, d.position.y, d.position.z] as [number, number, number]));
    out.rot.push(dice.map((d) => [d.quaternion.x, d.quaternion.y, d.quaternion.z, d.quaternion.w] as [number, number, number, number]));
  };
  const steps = Math.round(120 * SIM_SECONDS);
  for (let step = 0; step < steps; step++) {
    world.step(dt);
    time += dt;
    if (step % 2 === 0) record();
    if (step > 60 && dice.every((d) => d.sleepState === Body.SLEEPING)) break;
    // Past the time limit, anything still leaning or rolling gets a nudge so it lies down.
    if (step > steps * 0.7 && step % 24 === 0) {
      for (const d of dice) {
        if (!flat(d) || d.velocity.length() > 0.6) {
          d.wakeUp();
          d.angularVelocity.set((rnd() - 0.5) * 6, 0, (rnd() - 0.5) * 6);
          d.velocity.scale(0.5, d.velocity);
        }
      }
    }
  }
  // The last frame is always a tidy one: flat on the table, inside the kerb.
  const lim = COURT - HALF - 0.05;
  const lastRot = out.rot[out.rot.length - 1];
  const lastPos = out.pos[out.pos.length - 1];
  dice.forEach((_d, k) => {
    const q = flatten(new Quaternion(lastRot[k][0], lastRot[k][1], lastRot[k][2], lastRot[k][3]));
    lastRot[k] = [q.x, q.y, q.z, q.w];
    lastPos[k] = [Math.max(-lim, Math.min(lim, lastPos[k][0])), SURFACE_Y + HALF, Math.max(-lim, Math.min(lim, lastPos[k][2]))];
  });
  out.seconds = out.pos.length / 60;
  return out;
}

const tmp = new Vector3();

/** Which face value points up for a die with this orientation. */
export function topFace(q: Quaternion): number {
  let best = 0;
  let bestY = -Infinity;
  AXES.forEach((ax, k) => {
    tmp.copy(ax).applyQuaternion(q);
    if (tmp.y > bestY) {
      bestY = tmp.y;
      best = k;
    }
  });
  return FACE_ON_AXIS[best];
}

/** Local re-orientation that shows `wanted` where the simulated `landed` face is. */
export function faceFix(landed: number, wanted: number): Quaternion {
  return new Quaternion().setFromUnitVectors(axisOf(wanted), axisOf(landed));
}

export const toThreeQuat = (r: [number, number, number, number]) => new Quaternion(r[0], r[1], r[2], r[3]);
export type { CQuat };
