import { Matrix4, type Object3D, Quaternion, Vector3 } from 'three';
import type { Shape } from './hands';

// What hands do when nobody is watching them. A habit is a small loop on top of a stance: it nudges where a hand is,
// how it is turned and what its fingers do, and it moves whatever they are playing with.

export type Habit = 'twirl' | 'tapL' | 'swirl' | 'knuckle' | 'beard' | 'coin' | 'pencil' | 'spider' | 'glasses' | 'sip' | 'pearls' | 'drum' | 'drumSlow' | 'steeple' | 'king';

export interface HandNow {
  /** The wrist in the seat frame, the hand's turn, and its fingers: all may be changed. */
  at: Vector3;
  q: Quaternion;
  shape: Shape;
}

export interface Stage {
  R: HandNow;
  L: HandNow;
  /** What the right hand holds, if it has arrived there. */
  thing: Object3D | null;
  /** Up, as the right hand sees it: a coin comes down the way coins do. */
  up: Vector3;
  /** The mouth, in the seat frame. */
  mouth: Vector3;
}

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const q = new Quaternion();
const q2 = new Quaternion();
const v = new Vector3();
const TAU = Math.PI * 2;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Up and down again between a and b. */
const bump = (a: number, b: number, x: number) => (x <= a || x >= b ? 0 : Math.sin(((x - a) / (b - a)) * Math.PI));
/** There by b, back from c to d. */
const hold = (a: number, b: number, c: number, d: number, x: number) => smooth(a, b, x) * (1 - smooth(c, d, x));

const home = (o: Object3D) => {
  o.position.copy(o.userData.at as Vector3);
  o.quaternion.copy(o.userData.turn as Quaternion);
};

/** Rolls round in the glass, and now and then goes up to the lips. `every` seconds, `rim` how tall the vessel is. */
function drinking(h: Stage, t: number, every: number, swirl: number) {
  const g = h.thing;
  if (!g) return;
  const u = t % every;
  const k = hold(every * 0.38, every * 0.38 + 0.9, every * 0.38 + 2.1, every * 0.38 + 3.1, u);
  const s = swirl * (1 - k) * smooth(0, 1, u) * (0.35 + 0.65 * bump(0, every * 0.36, u));
  h.R.at.x += Math.cos(t * 5.2) * 0.42 * s;
  h.R.at.z += Math.sin(t * 5.2) * 0.42 * s;
  h.R.q.premultiply(q.setFromAxisAngle(X, Math.sin(t * 5.2) * 0.09 * s)).premultiply(q.setFromAxisAngle(Z, Math.cos(t * 5.2) * 0.09 * s));
  if (k <= 0) return;
  // Fingers across the face, thumb up; tipped a little further once it is there.
  const tip = 0.5 * smooth(every * 0.38 + 0.7, every * 0.38 + 1.3, u) * (1 - smooth(every * 0.38 + 1.9, every * 0.38 + 2.4, u));
  q.copy(DRINK_TURN).premultiply(q2.setFromAxisAngle(X, tip));
  const at = g.userData.at as Vector3;
  v.set(at.x + ((g.userData.rim as number) ?? 2), at.y, at.z).applyQuaternion(q);
  v.subVectors(h.mouth, v).add(LIPS);
  h.R.at.lerp(v, k);
  h.R.q.slerp(q, k);
}
const LIPS = new Vector3(0, -0.3, -1.1);
/** Fingers to the left and a little ahead, palm to the face, thumb up (hand bones: −y fingers, −z palm). */
const DRINK_TURN = (() => {
  const f = new Vector3(-0.95, 0, -0.31).normalize();
  const y = f.clone().negate();
  const z = new Vector3(-f.z, 0, f.x);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(y, z), y, z));
})();

/** One finger after another, little finger first. `at` seconds into the wave. */
const wave = (s: Shape, at: number, step: number, lift: number) => {
  for (let i = 0; i < 4; i++) {
    const k = bump((3 - i) * step, (3 - i) * step + step * 1.9, at);
    s[i + 1] -= lift * k;
  }
};

export const HABITS: Record<Habit, (h: Stage, t: number) => void> = {
  // Sunglasses round and round on one finger, then left to swing.
  twirl(h, t) {
    const u = t % 4.2;
    const spin = smooth(0.4, 1.9, u) * TAU * 3;
    const sway = Math.sin(t * 5) * 0.22 * (1 - bump(0.3, 2, u)) * Math.exp(-Math.max(0, u - 1.9) * 1.3);
    const k = bump(0.3, 2, u);
    h.R.at.x += Math.cos(spin) * 0.35 * k;
    h.R.at.y += Math.sin(spin) * 0.35 * k;
    if (!h.thing) return;
    home(h.thing);
    h.thing.quaternion.premultiply(q.setFromAxisAngle(Z, spin + sway));
  },
  // Two fingers of the left hand keep time.
  tapL(h, t) {
    const u = t % 1.5;
    const k = bump(0, 0.16, u) + bump(0.36, 0.52, u) + bump(0.56, 0.7, u) + bump(0.94, 1.12, u);
    h.L.shape[1] -= 0.42 * k;
    h.L.shape[2] -= 0.36 * (bump(0, 0.16, u) + bump(0.94, 1.12, u));
  },
  swirl: (h, t) => drinking(h, t, 11, 1),
  sip: (h, t) => drinking(h, t, 8.5, 0),
  // A stone walks from finger to finger over the back of the hand, slips under and comes round again.
  knuckle(h, t) {
    const u = t % 3.6;
    const s = smooth(0.1, 1.9, u) * 3.4 - 0.2;
    for (let i = 0; i < 4; i++) h.R.shape[i + 1] += 0.42 * Math.exp(-((s - i - 0.35) ** 2) * 3.2) * (u < 2.1 ? 1 : 0);
    if (!h.thing) return;
    home(h.thing);
    if (u < 2.05) {
      h.thing.position.set(1.75 - s * 1.16, -5.0 - Math.sin((clamp(s / 3) * Math.PI)) * 0.55, 1.35 + 0.38 * Math.abs(Math.sin(s * Math.PI)));
      h.thing.quaternion.copy(q.setFromAxisAngle(Y, s * Math.PI)).multiply(q2.setFromAxisAngle(X, Math.PI / 2));
    } else {
      const b = smooth(2.05, 3.1, u);
      h.thing.position.set(-2.2 + b * 4.1, -5.2, 1.2 - Math.sin(Math.min(1, b * 1.6) * Math.PI * 0.5) * 3.2 + smooth(0.8, 1, b) * 2.4);
      h.thing.quaternion.copy(q.setFromAxisAngle(Y, b * Math.PI * 3));
    }
  },
  beard(h, t) {
    const u = t % 3.2;
    const k = smooth(0.2, 1.5, u) * (1 - smooth(2, 2.9, u));
    h.R.at.y -= 2.6 * k;
    h.R.at.z -= 0.7 * k;
    for (let i = 0; i < 5; i++) h.R.shape[i] += 0.3 * k;
  },
  // Off the thumb, up, over and over, and back into the same hand.
  coin(h, t) {
    const u = t % 3.1;
    const up = clamp((u - 0.5) / 0.85);
    const flying = u > 0.5 && u < 1.35;
    h.R.shape[0] = 0.95 - 1.3 * hold(0.44, 0.52, 0.8, 1.2, u);
    h.R.at.y += 0.5 * bump(0.38, 0.7, u) - 0.9 * bump(1.28, 1.75, u);
    if (!h.thing) return;
    home(h.thing);
    if (flying) {
      h.thing.position.addScaledVector(h.up, 44 * up * (1 - up));
      h.thing.quaternion.multiply(q.setFromAxisAngle(X, up * TAU * 5));
    }
  },
  // Round the thumb twice, then tap, tap.
  pencil(h, t) {
    const u = t % 3;
    const spin = (smooth(0.2, 0.62, u) + smooth(0.8, 1.22, u)) * TAU;
    h.R.at.y -= 0.6 * (bump(1.7, 1.86, u) + bump(2.0, 2.16, u));
    h.R.shape[1] += 0.25 * (bump(0.2, 0.62, u) + bump(0.8, 1.22, u));
    if (!h.thing) return;
    home(h.thing);
    h.thing.quaternion.premultiply(q.setFromAxisAngle(Z, spin));
  },
  spider(h, t) {
    for (const s of [h.R, h.L]) for (let i = 0; i < 4; i++) s.shape[i + 1] += 0.2 * Math.sin(t * 10 + i * 1.3);
    const k = 0.16 * Math.sin(t * 10);
    h.R.at.x += k;
    h.L.at.x -= k;
  },
  // From the chin up to the bridge of his glasses, a push, and back to thinking.
  glasses(h, t) {
    const u = t % 6.5;
    const k = hold(1.4, 2, 2.5, 3.2, u);
    const push = bump(2, 2.4, u);
    h.R.at.x += 0.4 * k;
    h.R.at.y += 5.4 * k + 0.6 * push;
    h.R.at.z += -0.6 * k + 0.3 * push;
    h.R.shape[1] -= 0.55 * k;
    h.R.shape[0] += 0.6 * k;
  },
  pearls(h, t) {
    h.L.at.x += Math.sin(t * 0.9) * 1.1;
    h.L.at.y += Math.cos(t * 0.9) * 0.35;
    h.L.shape[1] += 0.12 * Math.sin(t * 4.5);
    h.L.shape[0] += 0.1 * Math.sin(t * 4.5 + 1);
  },
  drum(h, t) {
    const u = t % 1.7;
    wave(h.R.shape, u, 0.075, 0.55);
    wave(h.R.shape, u - 0.42, 0.075, 0.55);
    wave(h.L.shape, u - 0.2, 0.075, 0.55);
  },
  drumSlow(h, t) {
    const u = t % 3;
    wave(h.R.shape, u, 0.17, 0.6);
    wave(h.R.shape, u - 1.05, 0.17, 0.6);
  },
  steeple(h, t) {
    const u = t % 5.4;
    const k = hold(1.2, 2.2, 3.2, 4.2, u);
    h.R.at.x += 0.75 * k;
    h.L.at.x -= 0.75 * k;
    const press = 0.16 * bump(4.3, 5.3, u);
    for (const s of [h.R, h.L]) for (let i = 1; i < 5; i++) s.shape[i] += press + 0.1 * k;
  },
  king(h, t) {
    const a = 1.7 * Math.sin(t * 0.8) + 0.5 * Math.sin(t * 2.1);
    h.R.shape[1] += 0.09 * Math.sin(t * 0.8);
    h.R.shape[0] -= 0.09 * Math.sin(t * 0.8);
    if (h.thing) h.thing.quaternion.setFromUnitVectors(Y, h.up).multiply(q.setFromAxisAngle(Y, a));
  },
};
