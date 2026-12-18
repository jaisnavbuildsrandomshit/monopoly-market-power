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

export function simulateThrow(seed: number): Throw {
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
    b.position.set(-4.6 + k * 1.3 + rnd() * 0.5, 2.6 + k * 0.6, 4.8 - k * 0.5 + rnd() * 0.4);
    b.quaternion.setFromEuler(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28);
    b.velocity.set(7 + rnd() * 3, 1.5 + rnd() * 2, -7.5 - rnd() * 3);
    b.angularVelocity.set((rnd() - 0.5) * 30, (rnd() - 0.5) * 30, (rnd() - 0.5) * 30);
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
  for (let step = 0; step < 120 * 3.2; step++) {
    world.step(dt);
    time += dt;
    if (step % 2 === 0) {
      out.pos.push(dice.map((d) => [d.position.x, d.position.y, d.position.z] as [number, number, number]));
      out.rot.push(dice.map((d) => [d.quaternion.x, d.quaternion.y, d.quaternion.z, d.quaternion.w] as [number, number, number, number]));
    }
    if (step > 60 && dice.every((d) => d.sleepState === Body.SLEEPING)) break;
  }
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
