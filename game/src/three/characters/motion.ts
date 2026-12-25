import { MathUtils, Quaternion, Vector3, type Object3D } from 'three';
import type { CastMember, CharId } from './cast';
import { ACTS } from './acts';
import { type Clip, type Cue, type Ease, type Expr, FACE, type Key, type LookKind, REST_L, REST_R, type V3 } from './clip';
import { spawn } from './fx';
import { mixShape, type Shape, shapeOf, SHAPES } from './hands';
import { elbowOf, solveArm, stepJiggles, type Rig } from './rig';
import { HABITS, type Stage } from './habits';
import { ASIDE, handTurn, STANCES, type Hand, type Stance } from './stances';
import { reachFor, type ThingName } from './things';
import { say, type Line, type Syllable } from './voice';

// How the characters move. Everything is procedural and layered every frame:
//   1. a signature stance (stances.ts), changed now and then, with posture (each character's lean, plus how
//      rich or broke they are);
//   2. life: breathing, weight shifts, micro head motion, blinks and eye darts;
//   3. a look-at: eyes lead, the head and neck follow, within neck limits;
//   4. at most one gesture clip at a time: keyframed hands (place, turn and fingers), body and head
//      offsets, facial expressions, effect and voice cues, eased in and out so nothing pops. Everybody has their own (acts.ts);
//   5. springs on loose parts, which wobble after every move.

interface Face {
  lid: number;
  browY: number;
  browTilt: number;
  browAsym: number;
  mouthOpen: number;
  mouthW: number;
  smile: number;
  teeth: number;
  pupil: number;
}

/** The face each of them comes back to when nothing happens. */
const HOME: Partial<Record<CharId, Expr>> = { ruby: 'poise', odile: 'poise', vik: 'bright', lucien: 'suave' };

const EXPR: Record<Expr, Face> = {
  neutral: { lid: 0.12, browY: 0, browTilt: 0, browAsym: 0, mouthOpen: 0, mouthW: 1, smile: 0.25, teeth: 0, pupil: 1 },
  bright: { lid: 0.05, browY: 0.26, browTilt: -0.05, browAsym: 0.1, mouthOpen: 0, mouthW: 1.03, smile: 0.62, teeth: 0, pupil: 1.1 },
  suave: { lid: 0.20, browY: 0.08, browTilt: 0, browAsym: 0.5, mouthOpen: 0, mouthW: 1, smile: 0.6, teeth: 0, pupil: 1 },
  poise: { lid: 0.24, browY: 0.12, browTilt: 0, browAsym: 0.25, mouthOpen: 0, mouthW: 1, smile: 0.42, teeth: 0, pupil: 1.15 },
  talk: { lid: 0.12, browY: 0.15, browTilt: 0, browAsym: 0, mouthOpen: 0, mouthW: 1, smile: 0.35, teeth: 0, pupil: 1 },
  sultry: { lid: 0.42, browY: 0.25, browTilt: -0.15, browAsym: 0.45, mouthOpen: 0.04, mouthW: 0.95, smile: 0.6, teeth: 0, pupil: 1.12 },
  pucker: { lid: 0.62, browY: 0.35, browTilt: -0.1, browAsym: 0.3, mouthOpen: 0.32, mouthW: 0.5, smile: 0.1, teeth: 0, pupil: 1.1 },
  grin: { lid: 0.1, browY: 0.35, browTilt: 0, browAsym: 0.12, mouthOpen: 0.08, mouthW: 1.06, smile: 0.95, teeth: 1, pupil: 1.12 },
  smug: { lid: 0.36, browY: 0.15, browTilt: 0.15, browAsym: 0.7, mouthOpen: 0, mouthW: 1.05, smile: 0.7, teeth: 0, pupil: 0.95 },
  shock: { lid: -0.7, browY: 1.1, browTilt: -0.2, browAsym: 0, mouthOpen: 1, mouthW: 0.85, smile: 0, teeth: 0, pupil: 0.42 },
  wince: { lid: 0.85, browY: -0.35, browTilt: 0.7, browAsym: 0.2, mouthOpen: 0.15, mouthW: 1.35, smile: -0.5, teeth: 1, pupil: 0.8 },
  sulk: { lid: 0.42, browY: 0.15, browTilt: -0.85, browAsym: 0, mouthOpen: 0, mouthW: 0.85, smile: -0.85, teeth: 0, pupil: 1 },
  angry: { lid: 0.3, browY: -0.6, browTilt: 1, browAsym: 0, mouthOpen: 0.1, mouthW: 1.1, smile: -0.6, teeth: 0.6, pupil: 0.8 },
  joy: { lid: 0.3, browY: 0.8, browTilt: -0.15, browAsym: 0, mouthOpen: 0.5, mouthW: 1.1, smile: 1, teeth: 1, pupil: 1.15 },
  focus: { lid: 0.32, browY: -0.25, browTilt: 0.35, browAsym: 0, mouthOpen: 0, mouthW: 0.85, smile: 0, teeth: 0, pupil: 0.9 },
  sleepy: { lid: 0.96, browY: -0.15, browTilt: 0, browAsym: 0, mouthOpen: 0.3, mouthW: 0.8, smile: 0, teeth: 0, pupil: 1 },
  flat: { lid: 0.58, browY: -0.1, browTilt: 0, browAsym: 0, mouthOpen: 0, mouthW: 1, smile: -0.12, teeth: 0, pupil: 1 },
  scheme: { lid: 0.42, browY: -0.22, browTilt: 0.5, browAsym: 0.35, mouthOpen: 0, mouthW: 1.2, smile: 0.6, teeth: 0.4, pupil: 0.85 },
  delight: { lid: 0.92, browY: 0.6, browTilt: -0.2, browAsym: 0, mouthOpen: 0.1, mouthW: 1.15, smile: 1, teeth: 0, pupil: 1 },
  worried: { lid: 0.05, browY: 0.55, browTilt: -0.8, browAsym: 0, mouthOpen: 0.08, mouthW: 0.8, smile: -0.5, teeth: 0, pupil: 0.85 },
  glare: { lid: 0.5, browY: -0.45, browTilt: 0.8, browAsym: 0.5, mouthOpen: 0, mouthW: 0.8, smile: -0.4, teeth: 0, pupil: 0.7 },
  // Straight at you: a raised eyebrow and half a smile, a warm smile, or waiting for the money.
  dare: { lid: 0.18, browY: 0.12, browTilt: 0.2, browAsym: 0.9, mouthOpen: 0, mouthW: 1.05, smile: 0.72, teeth: 0, pupil: 1 },
  charm: { lid: 0.12, browY: 0.3, browTilt: -0.05, browAsym: 0.2, mouthOpen: 0.04, mouthW: 1.04, smile: 0.85, teeth: 0.75, pupil: 1.1 },
  stern: { lid: 0.2, browY: -0.12, browTilt: 0.45, browAsym: 0.55, mouthOpen: 0, mouthW: 0.98, smile: 0.12, teeth: 0, pupil: 0.92 },
  disdain: { lid: 0.6, browY: 0.4, browTilt: -0.1, browAsym: 0.6, mouthOpen: 0, mouthW: 0.8, smile: -0.25, teeth: 0, pupil: 0.9 },
};

// ---------------------------------------------------------------------------
/** How far the hips rise when someone leaps up from their chair: enough to stand, low enough to stay in view. */
const RISE = 11;

/** At the table people sit up: this much higher than the pose they were dressed in. */
const UPRIGHT = 2;
/** The leather rail in the seat's frame: the middle of it, and how high an arm lies on it. */
const RAIL_Z = -14.6;
const RAIL_Y = 41.6;

// Rest pose (character space: origin on the floor under the seat, facing −z; the felt is at y ≈ 38.7).
// ---------------------------------------------------------------------------

/** Closing round a glass that stands to the right, and feeling for something in a pocket under the table. */
const GRAB: Hand = { at: [0, 0, 0], f: [-0.3, 0, -0.95], p: [-0.95, 0, 0.3], shape: 'wrap', elbow: [19, 42, -4] };
const POCKET: Hand = { at: [9.5, 34, -5], f: [-0.3, -0.7, -0.6], p: [-0.8, 0, 0.4], shape: 'cup', elbow: [20, 42, 6] };

const ZERO: V3 = [0, 0, 0];
/** How the hands are turned round the bars of the cage. */
const BARS = handTurn([0, 0, -1], [0, -1, 0], new Quaternion());

// ---------------------------------------------------------------------------
// Sampling.
// ---------------------------------------------------------------------------

function ease(t: number, e: Ease = 'io'): number {
  switch (e) {
    case 'l':
      return t;
    case 'i':
      return t * t * t;
    case 'o':
      return 1 - (1 - t) ** 3;
    case 'b': {
      const c = 1.9;
      return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
    }
    default:
      return t * t * (3 - 2 * t);
  }
}

function sampleN(keys: Key<number>[], t: number): number {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1, e] = keys[i];
    if (t <= t1) {
      const [t0, v0] = keys[i - 1];
      const f = ease((t - t0) / Math.max(1e-4, t1 - t0), e);
      return v0 + (v1 - v0) * f;
    }
  }
  return keys[keys.length - 1][1];
}

function sampleV(keys: Key<V3>[], t: number, out: Vector3): Vector3 {
  if (t <= keys[0][0]) return out.set(...keys[0][1]);
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1, e] = keys[i];
    if (t <= t1) {
      const [t0, v0] = keys[i - 1];
      const f = ease((t - t0) / Math.max(1e-4, t1 - t0), e);
      return out.set(v0[0] + (v1[0] - v0[0]) * f, v0[1] + (v1[1] - v0[1]) * f, v0[2] + (v1[2] - v0[2]) * f);
    }
  }
  return out.set(...keys[keys.length - 1][1]);
}

function sampleQ(keys: Key<Quaternion>[], t: number, out: Quaternion): Quaternion {
  if (t <= keys[0][0]) return out.copy(keys[0][1]);
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1, e] = keys[i];
    if (t <= t1) {
      const [t0, v0] = keys[i - 1];
      return out.slerpQuaternions(v0, v1, ease((t - t0) / Math.max(1e-4, t1 - t0), e));
    }
  }
  return out.copy(keys[keys.length - 1][1]);
}

function sampleShape(keys: Key<Shape | null>[], t: number, own: Shape, out: Shape): Shape {
  let i = keys.findIndex(([at]) => t <= at);
  if (i < 0) i = keys.length - 1;
  const [t1, v1, e] = keys[i];
  const [t0, v0] = keys[Math.max(0, i - 1)];
  return mixShape(v0 ?? own, v1 ?? own, t >= t1 || i === 0 ? 1 : ease((t - t0) / Math.max(1e-4, t1 - t0), e), out);
}

const Y_UP = new Vector3(0, 1, 0);
const resting = (v: V3) => v === REST_R || v === REST_L;

/**
 * Where a gesture wants a hand. Keys that say "rest" mean wherever the stance keeps that hand, so gestures
 * start from and return to the character's own pose. Returns how far the hand has left its rest (0 to 1).
 */
function sampleHand(keys: Key<V3>[], t: number, rest: Vector3, out: Vector3): number {
  let i = keys.findIndex(([at]) => t <= at);
  if (i < 0) i = keys.length - 1;
  const [t1, v1, e] = keys[i];
  const [t0, v0] = keys[Math.max(0, i - 1)];
  const f = t >= t1 || i === 0 ? 1 : ease((t - t0) / Math.max(1e-4, t1 - t0), e);
  const a0 = resting(v0);
  const a1 = resting(v1);
  const x0 = a0 ? rest.x : v0[0];
  const y0 = a0 ? rest.y : v0[1];
  const z0 = a0 ? rest.z : v0[2];
  out.set(x0 + ((a1 ? rest.x : v1[0]) - x0) * f, y0 + ((a1 ? rest.y : v1[1]) - y0) * f, z0 + ((a1 ? rest.z : v1[2]) - z0) * f);
  return MathUtils.clamp((a0 ? 0 : 1) * (1 - f) + (a1 ? 0 : 1) * f, 0, 1);
}

// ---------------------------------------------------------------------------
// The actor.
// ---------------------------------------------------------------------------

export interface LookTarget {
  kind: LookKind;
  point: Vector3;
}

export class Actor {
  readonly rig: Rig;
  readonly member: CastMember;
  readonly seat: number;
  /** Seconds since start (driven by the caller's clock). */
  private now = 0;
  private clip: { name: string; c: Clip; t0: number; fired: Set<number> } | null = null;
  private face: Face = { ...EXPR.neutral };
  private baseExpr: Expr = 'neutral';
  private mood: { e: Expr; until: number } | null = null;
  private talk: { a: number; b: number; v: number }[] = [];
  private blinkAt = 1 + Math.random() * 3;
  private blinkT = -1;
  private sacc = new Vector3();
  private saccAt = 0;
  private nextGag = 6 + Math.random() * 14;
  private lookYaw = 0;
  private lookPitch = 0;
  private eyeYaw = 0;
  private eyePitch = 0;
  /** No table in front: rest the hands on the lap. */
  lap = false;
  /** On their feet: the whole figure is raised by this much and the legs hang straight. 0 is seated. */
  standing = 0;
  /** Background company: gestures without voices, sparks or table slams. */
  mute = false;
  /** It is this character's turn: the attentive stance. */
  active = false;
  /** Keep this stance (portraits); −1 lets the character change position now and then. */
  holdStance = -1;
  private stance: Stance | null = null;
  private stanceNo = 0;
  private stanceAt = 4 + Math.random() * 10;
  private stanceAge = 10;
  /** How far the body has left its stance for a gesture. */
  private apart = 0;
  /** The stance as it is right now, easing toward the chosen one. */
  private sit = {
    R: { at: new Vector3(...REST_R), q: handTurn([0, 0, -1], [0, -1, 0], new Quaternion()), elbow: new Vector3(22, 30, 6), shape: [...SHAPES.rest] as Shape },
    L: { at: new Vector3(...REST_L), q: handTurn([0, 0, -1], [0, -1, 0], new Quaternion()), elbow: new Vector3(-22, 30, 6), shape: [...SHAPES.rest] as Shape },
    chest: new Vector3(),
    head: new Vector3(),
    hips: new Vector3(),
  };
  /** What is really asked of the hands this frame: the stance with its habit on top. */
  private now2: Stage = {
    R: { at: new Vector3(), q: new Quaternion(), shape: [...SHAPES.rest] as Shape },
    L: { at: new Vector3(), q: new Quaternion(), shape: [...SHAPES.rest] as Shape },
    thing: null,
    up: new Vector3(0, 1, 0),
    mouth: new Vector3(),
  };
  /** What the right hand has in it, and since when it has been on its way to change that. */
  private held: ThingName | null = null;
  private errand = 0;
  private habitT = 0;
  /** Their drink where it stands on the table (set by the scene): it is hidden while they hold it. */
  cup: Object3D | null = null;
  private handR = new Vector3(...REST_R);
  private handL = new Vector3(...REST_L);
  /** A persistent pose: caged (court), gone (bankrupt). */
  caged = false;
  gone = false;
  /** 0 = broke and hunched, 1 = rich and lounging. */
  fortune = 0.5;
  /** 1 = something is happening on the table: they lean in to watch (set by the scene). */
  keen = 0;
  private keenNow = 0;
  /** Where to look when nothing else asks (set by the scene). */
  idleLook: LookTarget = { kind: 'board', point: new Vector3() };
  /** A look forced by a gesture (the actor it is about). */
  actorLook = new Vector3();
  /** World position of the viewer's eyes. */
  viewer = new Vector3();
  dice = new Vector3();
  /** Online: the real person's gaze (yaw, pitch in the seat frame), or null for the procedural look. */
  remoteGaze: { yaw: number; pitch: number } | null = null;
  /** Stereo position of this seat relative to the viewer (−1 left … 1 right). */
  pan = 0;

  constructor(rig: Rig, member: CastMember, seat: number) {
    this.rig = rig;
    this.member = member;
    this.seat = seat;
    this.baseExpr = HOME[member.id] ?? 'neutral';
  }

  get busy() {
    return this.clip !== null;
  }

  /** Plays a gesture now, this character's own version of it if there is one. The winner's is not to be interrupted. */
  play(kind: string, force = false) {
    const own = `${kind}_${this.member.id}`;
    const name = ACTS[own] ? own : kind;
    const c = ACTS[name];
    if (!c || this.gone) return;
    if (this.clip && !force && this.clip.name.startsWith('win_')) return;
    // Whatever the last one held is put away.
    if (this.clip) for (const [, cue] of this.clip.c.cues ?? []) if ('prop' in cue && !cue.show) this.cue(cue);
    this.clip = { name, c, t0: this.now, fired: new Set() };
  }

  /** Says a line (voice and mouth). */
  say(line: Line) {
    if (this.mute) return;
    const syl: Syllable[] = say(line, this.member.voice, this.pan);
    const now = this.now;
    this.talk = syl.map((s) => ({ a: now + s.a, b: now + s.b, v: s.v }));
  }

  /** A mood for a few seconds, over whatever the pose has on its face. */
  feel(e: Expr, secs = 4) {
    this.mood = { e, until: this.now + secs };
  }

  private cue(c: Cue) {
    if (this.mute && !('prop' in c)) return;
    const b = this.rig.bones;
    const at = new Vector3();
    if ('say' in c) this.say(c.say);
    else if ('prop' in c) {
      const p = this.rig.props[c.prop];
      if (p) p.visible = c.show;
    } else if ('slam' in c) {
      window.dispatchEvent(new CustomEvent('mp:slam', { detail: { seat: this.seat } }));
    } else if ('fx' in c) {
      b[c.at].getWorldPosition(at);
      if (c.at === 'head') at.y += 6;
      const up = c.up ?? 2;
      const kind = c.fx;
      const vel = new Vector3(0, up, 0);
      const o = {
        puff: { life: 2.2, size: 1.7, grow: 2.2, vel: vel.set(0, up * 0.7, 0) },
        spark: { gravity: 60, life: 0.45, size: 1, vel: vel.set(0, up * 2, 0) },
        mist: { life: 1.4, size: 1.8, grow: 2.5, vel: vel.set(0, up, -6) },
        paper: { life: 2.2, size: 1, vel: vel.set(0, -3, -2) },
        chip: { gravity: 60, life: 2.5, size: 1, vel: vel.set(0, up * 6, -10) },
        bill: { gravity: 14, life: 6, size: 1, vel: vel.set(0, up, 0) },
      }[kind];
      spawn(kind, at, { ...o, count: c.count ?? 1, spread: c.spread ?? 0.5 });
    }
  }

  /** Something happened to them or in front of them. */
  react(kind: string) {
    this.play(kind, true);
  }

  update(dt: number, t: number, viewerLookAt: Vector3 | null) {
    this.now = t;
    const rig = this.rig;
    const b = rig.bones;
    const clip = this.clip;
    let ct = 0;
    let w = 0;
    if (clip) {
      ct = t - clip.t0;
      if (ct >= clip.c.dur) {
        this.clip = null;
      } else {
        w = Math.min(1, ct / 0.18, (clip.c.dur - ct) / 0.25);
        w = Math.max(0, w);
        clip.c.cues?.forEach(([at, c], i) => {
          if (ct >= at && !clip.fired.has(i)) {
            clip.fired.add(i);
            this.cue(c);
          }
        });
      }
    }
    const c = this.clip?.c;
    this.pickStance(dt, t);
    const sit = this.sit;
    // How far the gesture takes each hand from its rest; the body leaves its stance as the hands do.
    const goalR = this.v5;
    const goalL = this.v6;
    const awayR = (c?.handR ? sampleHand(c.handR, ct, sit.R.at, goalR) : c?.wristR ? 1 : 0) * w;
    const awayL = (c?.handL ? sampleHand(c.handL, ct, sit.L.at, goalL) : c?.wristL ? 1 : 0) * w;
    this.apart += (Math.max(awayR, awayL, c?.stand ? w : 0) - this.apart) * (1 - Math.exp(-dt * 9));
    const still = 1 - this.apart;

    // --- Idle gags now and then.
    if (!this.clip && !this.caged && !this.gone && t > this.nextGag) {
      const list = this.member.gags;
      this.play(list[Math.floor(Math.random() * list.length)]);
      this.nextGag = t + 10 + Math.random() * 20;
    }

    // --- Posture: the character's lean, fortune (rich lounges back, broke hunches), breathing.
    const breath = Math.sin(t * 1.6 + this.seat) * 0.5 + 0.5;
    this.keenNow += (this.keen - this.keenNow) * (1 - Math.exp(-dt * 3.2));
    const lean = this.member.lean + (0.5 - this.fortune) * 0.25 + this.keenNow * 0.17 * still;
    // Shift between elbows, with a short hold at either end. Yield to authored gestures.
    const shift = still * Math.tanh(2.1 * Math.sin(t * 0.54 + this.seat * 2.2)) * 0.034;
    const sway = Math.sin(t * 0.37 + this.seat * 2) * 0.021 + shift;
    // Positive x tips the body back: a forward lean is negative.
    b.spine.rotation.set(-lean * 0.4, sway, sway * 0.5);
    b.chest.rotation.set(-lean * 0.6 + breath * 0.025, sway * 0.6, -shift * 0.72);
    rig.pose.breath = breath;
    b.hips.position.copy(rig.hips).add(sit.hips);
    b.chest.rotation.x += sit.chest.x * still;
    b.chest.rotation.y += sit.chest.y * still;
    b.chest.rotation.z += sit.chest.z * still;
    if (c) {
      const o = this.v1;
      if (c.chest) {
        sampleV(c.chest, ct, o);
        b.chest.rotation.x += o.x * w;
        b.chest.rotation.y += o.y * w;
        b.chest.rotation.z += o.z * w;
      }
      if (c.hips) {
        sampleV(c.hips, ct, o);
        b.hips.position.addScaledVector(o, w);
      }
    }
    if (this.caged) {
      b.chest.rotation.x += 0.12;
    }
    // Rising from the seat: hips up and toward the table while the feet stay where they are.
    const stand = c?.stand ? sampleN(c.stand, ct) * w : 0;
    const up = stand * RISE;
    const fwd = stand * 3;
    b.hips.position.y += up;
    b.hips.position.z -= fwd;
    const feet = this.standing ? this.stance?.feet : undefined;
    for (const s of ['L', 'R'] as const) {
      const thigh = b[`thigh${s}`];
      const shin = b[`shin${s}`];
      const l1 = -shin.position.y;
      const l2 = l1 * 0.97;
      // From the hip to the ankle, forward and down; then the two-bone triangle.
      const out = feet ? feet[s === 'R' ? 0 : 2] - sit.hips.x - thigh.position.x : 0;
      // Whoever gets up draws their feet back under them first.
      const x = feet ? 0.4 - feet[s === 'R' ? 1 : 3] : this.standing ? 1 : (l1 - fwd) * (1 - 0.85 * stand);
      const y = Math.hypot(l2 + up + this.standing, out);
      const d = Math.min(l1 + l2 - 0.01, Math.hypot(x, y));
      const bend = Math.atan2(x, y) + Math.acos(MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
      thigh.rotation.x = bend;
      thigh.rotation.z = Math.atan2(out, l2 + up + this.standing);
      shin.rotation.x = Math.atan2(x - l1 * Math.sin(bend), y - l1 * Math.cos(bend)) - bend;
    }
    if (this.member.id === 'vik' && !stand && !this.standing) b.thighR.rotation.x += Math.sin(t * 22) * 0.04;

    // --- Look-at.
    const lookKind = c?.look ?? this.idleLook.kind;
    const p = this.v2;
    switch (lookKind) {
      case 'dice':
        p.copy(this.dice);
        break;
      case 'viewer':
        p.copy(this.viewer);
        break;
      case 'actor':
        p.copy(this.actorLook);
        break;
      case 'hand':
        b.handR.getWorldPosition(p);
        if (c?.handL && !c.handR) b.handL.getWorldPosition(p);
        break;
      case 'up':
        b.head.getWorldPosition(p);
        p.y += 40;
        this.towardFront(p, 30);
        break;
      case 'down':
        b.head.getWorldPosition(p);
        p.y -= 30;
        this.towardFront(p, 12);
        break;
      case 'free':
        b.head.getWorldPosition(p);
        this.towardFront(p, 40);
        p.y += 6;
        break;
      default:
        p.copy(this.idleLook.point);
    }
    if (viewerLookAt) p.copy(viewerLookAt);
    // Small random glances.
    if (t > this.saccAt) {
      this.sacc.set((Math.random() - 0.5) * 0.18, (Math.random() - 0.5) * 0.1, 0);
      this.saccAt = t + 0.4 + Math.random() * 1.8;
    }
    let yaw: number;
    let pitch: number;
    if (this.remoteGaze && !c?.look) {
      yaw = this.remoteGaze.yaw;
      pitch = this.remoteGaze.pitch;
    } else {
      // Target in the chest's frame.
      b.neck.parent!.updateWorldMatrix(true, false);
      const local = b.neck.parent!.worldToLocal(this.v1.copy(p));
      local.sub(b.neck.position);
      yaw = Math.atan2(-local.x, -local.z);
      pitch = Math.atan2(local.y - 8, Math.hypot(local.x, local.z));
    }
    yaw = MathUtils.clamp(yaw, -1.35, 1.35);
    pitch = MathUtils.clamp(pitch, -0.75, 0.6);
    const k = 1 - Math.exp(-dt * 5.2);
    this.lookYaw += (yaw - this.lookYaw) * k;
    this.lookPitch += (pitch - this.lookPitch) * k;
    const ke = 1 - Math.exp(-dt * 29);
    this.eyeYaw += (MathUtils.clamp(yaw - this.lookYaw, -0.4, 0.4) + this.sacc.x - this.eyeYaw) * ke;
    this.eyePitch += (MathUtils.clamp(pitch - this.lookPitch, -0.3, 0.3) + this.sacc.y - this.eyePitch) * ke;
    b.neck.rotation.set(this.lookPitch * 0.35, this.lookYaw * 0.4, 0, 'YXZ');
    b.head.rotation.set(this.lookPitch * 0.65 + Math.sin(t * 0.9 + this.seat) * 0.02, this.lookYaw * 0.6, Math.sin(t * 0.5 + this.seat) * 0.03, 'YXZ');
    b.head.rotation.x += sit.head.x * still;
    b.head.rotation.y += sit.head.y * still;
    b.head.rotation.z += sit.head.z * still;
    if (c?.head) {
      const o = sampleV(c.head, ct, this.v1);
      b.head.rotation.x += o.x * w;
      b.head.rotation.y += o.y * w;
      b.head.rotation.z += o.z * w;
    }
    if (this.caged) b.head.rotation.x -= 0.25;
    b.eyeL.rotation.set(this.eyePitch, this.eyeYaw, 0, 'YXZ');
    b.eyeR.rotation.set(this.eyePitch, this.eyeYaw, 0, 'YXZ');

    // --- Arms: hand targets from the clip (or the stance, or the cage bars), solved by IK.
    if (c?.handR && this.held) this.letGo();
    this.easeStance(dt);
    const hands = this.now2;
    for (const s of ['R', 'L'] as const) {
      hands[s].at.copy(sit[s].at);
      hands[s].q.copy(sit[s].q);
      for (let i = 0; i < 7; i++) hands[s].shape[i] = sit[s].shape[i];
    }
    this.fidget(dt, t);
    const restR = this.v3.copy(hands.R.at);
    const restL = this.v4.copy(hands.L.at);
    if (this.caged) {
      restR.set(10, 52, -12);
      restL.set(-10, 52, -12);
    }
    if (c?.handR) this.reach(goalR, awayR, c.wristR, c.shapeR, ct, sit.R.shape).lerp(restR, 1 - w);
    else goalR.copy(restR);
    if (c?.handL) this.reach(goalL, awayL, c.wristL, c.shapeL, ct, sit.L.shape).lerp(restL, 1 - w);
    else goalL.copy(restL);
    if (c?.trembleR) {
      const a = sampleN(c.trembleR, ct) * w;
      goalR.x += Math.sin(t * 61) * 0.35 * a;
      goalR.y += Math.sin(t * 47 + 1) * 0.3 * a;
    }
    if (c?.rub) {
      const a = sampleN(c.rub.amp, ct) * w;
      const s = Math.sin(t * c.rub.hz * Math.PI * 2) * a;
      if (c.rub.axis === 'x') {
        // Clapping: hands part and meet.
        goalR.x += Math.max(0, s) * 1.6;
        goalL.x -= Math.max(0, s) * 1.6;
      } else {
        goalR.y += s * 0.6;
        goalL.y -= s * 0.6;
      }
    }
    const kh = 1 - Math.exp(-dt * 18);
    this.handR.lerp(goalR, kh);
    this.handL.lerp(goalL, kh);
    const caged = this.caged;
    this.solve('R', this.handR, c?.wristR ? sampleQ(c.wristR, ct, this.turn) : BARS, caged ? 1 : awayR);
    this.solve('L', this.handL, c?.wristL ? sampleQ(c.wristL, ct, this.turn) : BARS, caged ? 1 : awayL);

    // --- Fingers.
    this.fingers('R', c, ct, w, dt, t, still);
    this.fingers('L', c, ct, w, dt, t, still);

    // --- Face.
    if (this.mood && t > this.mood.until) this.mood = null;
    let target: Expr = this.caged ? 'sulk' : (this.mood?.e ?? this.stance?.expr ?? this.baseExpr);
    if (c?.face) {
      for (const [at, e] of c.face) if (ct >= at) target = e;
    }
    const tf = EXPR[target];
    const kf = 1 - Math.exp(-dt * 14);
    const f = this.face;
    (Object.keys(f) as (keyof Face)[]).forEach((key) => (f[key] += (tf[key] - f[key]) * kf));
    // Blinks: quick, with the occasional double blink.
    if (t > this.blinkAt) {
      this.blinkT = 0;
      this.blinkAt = t + (Math.random() < 0.15 ? 0.25 : 2 + Math.random() * 4);
    }
    let blink = 0;
    if (this.blinkT >= 0) {
      this.blinkT += dt;
      blink = Math.sin(Math.min(1, this.blinkT / 0.16) * Math.PI);
      if (this.blinkT > 0.16) this.blinkT = -1;
    }
    // Talking: the mouth opens with each syllable.
    let talk = 0;
    for (const s of this.talk) if (t >= s.a && t <= s.b) talk = Math.sin(((t - s.a) / Math.max(0.05, s.b - s.a)) * Math.PI) * s.v;
    if (this.talk.length && t > this.talk[this.talk.length - 1].b) this.talk = [];

    // Expression values → sculpted face shapes. The resting face already has relaxed lids and a hint of
    // a smile, so a half-closed look needs less than half a blink.
    const F = rig.pose.face;
    const shut = Math.pow(MathUtils.clamp((f.lid - 0.12) / 0.86, 0, 1), 1.55);
    const down = Math.max(0, -this.eyePitch) * 0.7;
    const wink = c?.wink ? sampleN(c.wink, ct) * w : 0;
    F.blinkL = Math.min(1, Math.max(shut, blink) + down * (1 - shut));
    F.blinkR = Math.min(1, Math.max(shut, blink, wink) + down * (1 - shut));
    const emphasis = talk * (0.5 + 0.5 * Math.sin(8 * t + this.seat));
    F.wide = Math.min(1, Math.max(0, -f.lid) / 0.7 + (0.095 * still + emphasis * 0.24) * (1 - F.blinkL));
    const lift = c?.brow ? sampleN(c.brow, ct) * w * 0.9 : 0;
    F.browUpR = MathUtils.clamp(f.browY + f.browAsym * 0.6 + lift + emphasis * 0.36, 0, 1.25);
    F.browUpL = MathUtils.clamp(f.browY - f.browAsym * 0.2, 0, 1.25);
    F.browDown = MathUtils.clamp(Math.max(0, -f.browY) + Math.max(0, f.browTilt) * 0.75, 0, 1.2);
    F.browSad = MathUtils.clamp(-f.browTilt, 0, 1.1);
    const joy = MathUtils.clamp((f.smile - 0.25) / 0.75, 0, 1);
    const sly = MathUtils.clamp(f.browAsym, 0, 1) * joy;
    const open = Math.min(1.1, f.mouthOpen * 0.95 + talk * 0.42);
    F.smile = joy * (1 - sly * 0.6) * (1 - open * 0.25) + Math.max(0, f.mouthW - 1) * 0.5;
    F.smirk = sly * 0.9 + 0.14 * still * (1 - open) * Math.max(0, 1 + Math.min(0, f.smile) * 3);
    F.frown = MathUtils.clamp(-f.smile, 0, 1);
    F.grin = f.teeth * (joy > 0 ? 0.95 : 0.75) * (1 - open * 0.25);
    // Vowels: the lips round now and then while talking.
    F.pucker = MathUtils.clamp((1 - f.mouthW) * 1.7, 0, 1) + talk * 0.35 * (0.5 + 0.5 * Math.sin(t * 7.3));
    F.open = open;
    // A smile lifts the lower lids a little, but the eyes stay open: that is what makes it look warm.
    // Looking up, they rise with the eyes: no white under the iris.
    F.squint = MathUtils.clamp(joy * 0.2 + F.browDown * 0.3 + F.grin * 0.08 + wink * 0.4 + Math.max(0, this.eyePitch) * 1.1, 0, 0.6);
    F.pupil = 1 - f.pupil;

    stepJiggles(rig.jiggles, dt);
    rig.drive?.();
  }

  private v1 = new Vector3();
  private v2 = new Vector3();
  private v3 = new Vector3();
  private v4 = new Vector3();
  private v5 = new Vector3();
  private v6 = new Vector3();
  private v9 = new Vector3();
  private v10 = new Vector3();
  private tw = new Vector3();
  private pole = new Vector3();
  private railS = new Vector3();
  private railT = new Vector3();
  private railP = new Vector3();
  private railE = new Vector3();
  private shoulderHome: { L?: Vector3; R?: Vector3 } = {};
  private shoulderNow = new Vector3();
  private faceShift = new Vector3();
  private qa = new Quaternion();
  private qb = new Quaternion();
  private turn = new Quaternion();

  /** A point `dist` ahead of the character (toward the table), in world space. */
  private towardFront(p: Vector3, dist: number) {
    const fwd = this.tw.set(0, 0, -1).transformDirection(this.rig.root.matrixWorld);
    p.addScaledVector(fwd, dist);
  }

  /** Gestures are written for a face whose mouth is at FACE; near the face they follow this character's own, and stay outside a bigger head. */
  private reach(p: Vector3, w: number, wrist: Key<Quaternion>[] | undefined, shape: Key<Shape | null>[] | undefined, ct: number, own: Shape) {
    const near = MathUtils.smoothstep(18 - p.distanceTo(FACE), 0, 11) * w;
    if (near <= 0) return p;
    const from = this.v9.subVectors(p, FACE);
    if (wrist) this.outside(from, sampleQ(wrist, ct, this.qa), shape ? sampleShape(shape, ct, own, this.someShape) : own);
    else from.set(0, 0, 0);
    return p.addScaledVector(from.add(this.faceShift.subVectors(this.rig.mouthAt, FACE)), near);
  }

  /**
   * How far a hand has to move so that what it touched on a head of natural size it still touches on this one. `at` is the
   * wrist from the mouth and becomes the way to go; the touch itself is at the end of the fingers, or nearer for a fist.
   */
  private outside(at: Vector3, turn: Quaternion, shape: Shape) {
    const curl = Math.min(1.4, (shape[1] + shape[2]) / 2);
    return at.add(this.tw.set(0, -8.8 * (1 - 0.36 * curl), 0).applyQuaternion(turn)).multiplyScalar(this.rig.grown - 1);
  }

  /** The fingers: the stance's own shape, or the gesture's, and never quite still. */
  private fingers(s: 'R' | 'L', c: Clip | undefined, ct: number, w: number, dt: number, t: number, still: number) {
    const own = this.now2[s].shape;
    const track = s === 'R' ? c?.shapeR : c?.shapeL;
    const goal = this.goalShape;
    if (this.caged) mixShape(SHAPES.fist, SHAPES.wrap, 0.5, goal);
    else if (track) mixShape(own, sampleShape(track, ct, own, this.someShape), w, goal);
    else for (let i = 0; i < 7; i++) goal[i] = own[i];
    for (let i = 1; i < 5; i++) goal[i] += 0.04 * Math.sin(t * (0.45 + i * 0.13) + this.seat * 2 + i * 2.3) * still;
    const out = s === 'R' ? this.rig.pose.handR : this.rig.pose.handL;
    const k = 1 - Math.exp(-dt * 22);
    for (let i = 0; i < 7; i++) out[i] += (goal[i] - out[i]) * k;
  }
  private goalShape: Shape = [...SHAPES.rest];
  private someShape: Shape = [...SHAPES.rest];

  /** The habit of the moment, on top of the stance. */
  private fidget(dt: number, t: number) {
    const h = this.now2;
    const st = this.stance;
    // Hands are never quite still.
    h.R.at.x += Math.sin(t * 0.7 + this.seat) * 0.16;
    h.R.at.y += Math.sin(t * 0.53 + this.seat * 2) * 0.08;
    h.L.at.x += Math.sin(t * 0.6 + this.seat * 3) * 0.16;
    h.L.at.y += Math.sin(t * 0.47 + this.seat) * 0.08;
    const wants = st?.R.hold ?? null;
    h.thing = this.held ? (this.rig.props[this.held] ?? null) : null;
    h.up.set(0, 1, 0).applyQuaternion(this.rig.bones.handR.getWorldQuaternion(this.qb).invert());
    if (h.thing?.userData.plumb) h.thing.quaternion.setFromUnitVectors(Y_UP, h.up);
    const ready = !!st?.habit && !this.clip && !this.caged && this.stanceAge > 1.1 && wants === this.held;
    this.habitT = ready ? this.habitT + dt : 0;
    if (!ready || !st?.habit) return;
    const frame = this.rig.root.parent ?? this.rig.root;
    frame.worldToLocal(this.rig.bones.mouth.getWorldPosition(h.mouth));
    HABITS[st.habit](h, this.habitT);
  }

  /** Whatever is in the hand is back where it belongs. */
  private letGo() {
    const o = this.held ? this.rig.props[this.held] : null;
    if (o) o.visible = false;
    if (this.held === 'drink' && this.cup) this.cup.visible = true;
    this.held = null;
    this.errand = 0;
  }

  private takeUp(name: ThingName) {
    this.held = name;
    this.errand = 0;
    const o = this.rig.props[name];
    if (o) o.visible = true;
    if (name === 'drink' && this.cup) this.cup.visible = false;
  }

  /** Where the right hand has to go before it can do what the stance asks: to the glass on the table, or to a pocket. */
  private via(dt: number, wants: ThingName | null): Hand | null {
    if (wants === this.held) return null;
    const what = this.held ?? wants!;
    const quick = !!this.lap || !!this.standing || this.mute || this.holdStance >= 0 || (what === 'drink' && !this.cup);
    if (quick) {
      this.letGo();
      if (wants) this.takeUp(wants);
      return null;
    }
    this.errand += dt;
    const to = what === 'drink' ? GRAB : POCKET;
    const at = what === 'drink' ? reachFor(this.member.id, handTurn(GRAB.f, GRAB.p, this.qb), this.v10) : this.v10.set(...POCKET.at);
    if (this.errand > 2.4 || this.sit.R.at.distanceTo(at) < 0.7) {
      if (this.held) this.letGo();
      else this.takeUp(wants!);
      return this.via(dt, wants);
    }
    const o = this.errandHand;
    o.at = [at.x, at.y, at.z];
    o.f = to.f;
    o.p = to.p;
    o.shape = to.shape;
    o.elbow = to.elbow;
    return o;
  }
  private errandHand: Hand = { at: [0, 0, 0], f: [0, 0, -1], p: [0, -1, 0] };

  /** Chooses how to sit: attentive on their own turn, otherwise a change of position every so often. */
  private pickStance(dt: number, t: number) {
    const all = STANCES[this.member.id];
    const set = this.standing ? all.stand : this.lap ? all.lounge : all.table;
    let next: Stance;
    if (this.rig.firstPerson) {
      if (t > this.stanceAt && !this.clip) {
        this.stanceNo++;
        this.stanceAt = t + 14 + Math.random() * 16;
      }
      next = all.own[this.holdStance >= 0 ? this.holdStance % all.own.length : this.active ? 0 : this.stanceNo % all.own.length];
    } else if (this.holdStance >= 0) next = set[this.holdStance % set.length];
    else if (this.active && !this.lap) {
      next = set[0];
      this.stanceNo = 0;
      this.stanceAt = Math.min(this.stanceAt, t + 6);
    } else {
      if (t > this.stanceAt && !this.clip) {
        this.stanceNo = (this.stanceNo + 1 + Math.floor(Math.random() * (set.length - 1))) % set.length;
        this.stanceAt = t + 9 + Math.random() * 9;
      }
      next = set[this.stanceNo % set.length];
    }
    if (next !== this.stance) {
      // The first one is taken at once; later changes are made slowly.
      this.stanceAge = this.stance ? 0 : 10;
      this.stance = next;
    }
    this.stanceAge += dt;
    const k = this.stanceAge > 9 ? 1 : 1 - Math.exp(-dt * 3);
    const sit = this.sit;
    sit.chest.lerp(this.v1.set(...(next.chest ?? ZERO)), k);
    sit.head.lerp(this.v1.set(...(next.head ?? ZERO)), k);
    this.v1.set(...(next.hips ?? ZERO));
    if (!this.lap && !this.standing) this.v1.y += UPRIGHT;
    sit.hips.lerp(this.v1, k);
  }

  /** Moves the resting hands toward the stance; hands at the face follow the head closely once they are there. */
  private easeStance(dt: number) {
    const st = this.stance ?? STANCES[this.member.id].own[0];
    const settled = this.stanceAge > 9;
    const near = MathUtils.lerp(3.4, 16, MathUtils.smoothstep(this.stanceAge, 0.9, 2.2));
    for (const s of ['R', 'L'] as const) {
      const now = this.sit[s];
      const via = s === 'R' && !this.clip ? this.via(dt, st.R.hold ?? null) : null;
      const parted = !!st.both && !this.lap && !this.standing && !!(this.clip?.c.handR || this.clip?.c.handL);
      const h: Hand = via ?? (parted ? ASIDE[s] : st[s]);
      if (parted) this.stanceAge = 0.2;
      const k = settled && !via && !parted ? 1 : 1 - Math.exp(-dt * (via ? 5.5 : this.errandDone > 0 && s === 'R' ? 4.2 : near));
      const p = this.v9.set(...h.at);
      if (h.face) {
        const frame = this.rig.root.parent ?? this.rig.root;
        frame.updateWorldMatrix(true, false);
        p.add(this.outside(this.v10.copy(p), handTurn(h.f, h.p, this.qa), shapeOf(h.shape)));
        p.add(frame.worldToLocal(this.rig.bones.mouth.getWorldPosition(this.v10)));
      } else p.y -= this.standing;
      // From one place on the table to another a hand goes over things, not through them.
      const over = Math.min(3.2, Math.hypot(p.x - now.at.x, p.z - now.at.z) * 0.32);
      if (!settled || via) p.y += over;
      now.at.lerp(p, k);
      now.q.slerp(handTurn(h.f, h.p, this.qa), k);
      if (h.elbow) p.set(h.elbow[0], h.elbow[1] - this.standing, h.elbow[2]);
      else p.set(s === 'R' ? 22 : -22, 30, 6);
      now.elbow.lerp(p, k);
      mixShape(now.shape, shapeOf(h.shape), k, now.shape);
      if (via) this.errandDone = 1.4;
    }
    this.errandDone = Math.max(0, this.errandDone - dt);
  }
  /** Seconds left in which the right hand is still coming back from an errand. */
  private errandDone = 0;

  /** Lifts the elbow just so far that the forearm lies on the leather rail and not in it. */
  private overRail(s: 'L' | 'R', frame: Object3D, target: Vector3, side: number) {
    const from = frame.worldToLocal(this.rig.bones[`arm${s}`].getWorldPosition(this.railS));
    const to = frame.worldToLocal(this.railT.copy(target));
    const pole = frame.worldToLocal(this.pole);
    const low = pole.y;
    const clear = (y: number) => {
      const e = elbowOf(from, this.rig.l1[s], this.rig.l2[s], to, this.railP.set(pole.x + side * (y - low) * 0.25, y, pole.z), this.railE);
      if (e.z < RAIL_Z) return e.y >= RAIL_Y;
      const f = (RAIL_Z - e.z) / Math.min(-0.01, to.z - e.z);
      return e.y + (to.y - e.y) * f >= RAIL_Y;
    };
    if (!clear(low)) {
      let a = low;
      let b = low + 46;
      for (let k = 0; k < 7; k++) {
        const m = (a + b) / 2;
        if (clear(m)) b = m;
        else a = m;
      }
      pole.x += side * (b - low) * 0.25;
      pole.y = b;
    }
    frame.localToWorld(pole);
  }

  /** Reaches the wrist to a point (seat frame). `w`: how much of a gesture's own turn of the hand applies. */
  private solve(s: 'L' | 'R', local: Vector3, wrist: Quaternion, w: number) {
    const b = this.rig.bones;
    const root = this.rig.root;
    // Targets are authored in the seat's own (unscaled) units, so every character's hands land on the
    // same felt whatever their size.
    const frame = root.parent ?? root;
    frame.updateWorldMatrix(true, false);
    const target = this.tw.copy(local).applyMatrix4(frame.matrixWorld);
    // Elbows out and down, unless the stance rests them somewhere.
    const side = s === 'R' ? 1 : -1;
    const sit = this.sit[s];
    this.pole.set(side * 22, 30, 6).lerp(sit.elbow, 1 - w).applyMatrix4(frame.matrixWorld);
    // Shoulders help: they rise for a high reach and roll forward for a long one.
    const sh = b[`shoulder${s}`];
    const home = (this.shoulderHome[s] ??= sh.position.clone());
    sh.parent!.updateWorldMatrix(true, false);
    const from = this.shoulderNow.copy(home).applyMatrix4(sh.parent!.matrixWorld);
    const high = MathUtils.smoothstep(target.y - from.y, 1, 20);
    const far = MathUtils.smoothstep(from.distanceTo(target) / (this.rig.l1[s] + this.rig.l2[s]), 0.84, 1.1);
    sh.position.set(home.x - side * high * 0.7, home.y + high * 2.1 + far * 0.3, home.z - far * 2 - high * 0.4);
    if (!this.lap && !this.standing && local.y < 52 && local.z < RAIL_Z - 1) this.overRail(s, frame, target, side);
    solveArm(b[`arm${s}`], b[`fore${s}`], this.rig.l1[s], this.rig.l2[s], target, this.pole);
    // The hand's orientation, in character space: the stance's own, or the gesture's.
    this.qb.copy(this.now2[s].q);
    if (w > 0) this.qb.slerp(wrist, w);
    root.getWorldQuaternion(this.qa).multiply(this.qb);
    const hand = b[`hand${s}`];
    hand.parent!.getWorldQuaternion(this.qb).invert();
    hand.quaternion.copy(this.qb.multiply(this.qa));
  }
}

/** Hides the head and body (keeps the arms) for the viewer's own character. */
export function setFirstPerson(rig: Rig, on: boolean) {
  rig.firstPerson = on;
  // Looking down, you see your sleeves from just above the elbow; further up they would end in mid-air.
  const cut = rig.model?.shared.uCut.value;
  if (cut) cut.set(Math.abs(rig.shoulderAt.x), rig.shoulderAt.y, rig.shoulderAt.z, on ? rig.l1.L * 0.5 : 0);
  for (const o of rig.firstPersonHidden) o.visible = !on && !o.userData.off;
  // Your arms are right under the lamp: their shadow would black out half the board whenever you throw.
  for (const m of rig.model?.groups.arm ?? []) m.castShadow = !on && !!m.userData.casts;
}

/** Dithered fade of a whole character. */
export function setFade(rig: Rig, opacity: number) {
  rig.fade(opacity);
}

