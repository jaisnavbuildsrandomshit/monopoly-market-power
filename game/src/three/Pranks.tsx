import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Material,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type Object3D,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  BoxGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sfx } from '../audio/sfx';
import type { PrankKind } from '../net/protocol';
import { useGame } from '../store/gameStore';
import { useSocial, type LivePrank } from '../store/social';
import { flightSeconds, THROW_DELAY } from '../store/socialRules';
import { camSeat, headWorld } from './CameraRig';
import { SEAT_ANGLE } from './seating';
import { rng } from './kit';
import { FLOOR_Y, TABLE_TOP } from './lighting';
import { clipQueue, viewProbe } from './pranksShared';

// Things thrown across the table: a tomato, a paper plane, a champagne cork, a fistful of chips and a
// rose. Each is a small model built from primitives. They lob from in front of the thrower to the
// target's face, and the target answers with one of the characters' own clips. All cosmetic.

const UP = new Vector3(0, 1, 0);
const NOSE = new Vector3(0, 0, -1);

// ---------------------------------------------------------------------------
// Shared shapes and materials, built once and never disposed.
// ---------------------------------------------------------------------------

const shared = <T extends BufferGeometry>(g: T): T => {
  g.userData.shared = true;
  return g;
};

let kit: ReturnType<typeof makeKit> | null = null;

function makeKit() {
  const paper = new BufferGeometry();
  {
    // A dart folded from one sheet: a keel under the middle and two wings, each folded once.
    const N: V3 = [0, 0.1, -4.6];
    const C: V3 = [0, -0.9, 3.4];
    const K: V3 = [0, -2.0, 3.4];
    const Pl: V3 = [-1.5, -0.05, 3.4];
    const Pr: V3 = [1.5, -0.05, 3.4];
    const Ll: V3 = [-3.6, 0.7, 3.4];
    const Lr: V3 = [3.6, 0.7, 3.4];
    const tris = [N, C, Pl, N, Pl, Ll, N, Pr, C, N, Lr, Pr, N, K, C, N, C, K];
    paper.setAttribute('position', new Float32BufferAttribute(tris.flat(), 3));
    paper.computeVertexNormals();
  }
  const rim = shared(
    mergeGeometries(
      Array.from({ length: 8 }, (_, k) => {
        const b = new BoxGeometry(0.52, 0.36, 0.3);
        b.rotateY((k / 8) * Math.PI * 2);
        b.translate(Math.sin((k / 8) * Math.PI * 2) * 1.3, 0, Math.cos((k / 8) * Math.PI * 2) * 1.3);
        return b;
      }),
    )!,
  );
  const petal = new SphereGeometry(1, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
  petal.scale(0.62, 0.95, 0.2);
  const geo = {
    ball: shared(new SphereGeometry(1, 20, 14)),
    low: shared(new SphereGeometry(1, 8, 6)),
    cone: shared(new ConeGeometry(1, 1, 8)),
    cyl: shared(new CylinderGeometry(1, 1, 1, 18)),
    paper: shared(paper),
    chip: shared(new CylinderGeometry(1.3, 1.3, 0.34, 28)),
    chipRing: shared(new CylinderGeometry(0.86, 0.86, 0.36, 24)),
    chipCentre: shared(new CylinderGeometry(0.58, 0.58, 0.38, 24)),
    rim,
    petal: shared(petal),
    cap: shared(new SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)),
    ring: shared(new TorusGeometry(1, 0.08, 6, 20)),
  };
  const phys = (color: string, o: ConstructorParameters<typeof MeshPhysicalMaterial>[0] = {}) => new MeshPhysicalMaterial({ color, ...o });
  const chipColors = ['#ff3347', '#1f7bff', '#12b866', '#5a2ad0', '#ffb91f'];
  const mats = {
    tomato: phys('#f03a24', { roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0.6, sheenColor: new Color('#ff9a8a') }),
    green: new MeshStandardMaterial({ color: '#46b04a', roughness: 0.6 }),
    paper: new MeshStandardMaterial({ color: '#f6f1e3', roughness: 0.85, side: DoubleSide, flatShading: true }),
    cork: new MeshStandardMaterial({ color: '#c9a36a', roughness: 0.95 }),
    corkTop: new MeshStandardMaterial({ color: '#d8b57c', roughness: 0.95 }),
    foil: new MeshStandardMaterial({ color: '#e2b84f', roughness: 0.22, metalness: 1 }),
    droplet: phys('#f6e9b8', { roughness: 0.05, clearcoat: 1, transmission: 0, transparent: true, opacity: 0.85 }),
    chipWhite: new MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.5 }),
    chips: chipColors.map((c) => new MeshStandardMaterial({ color: c, roughness: 0.42 })),
    stem: new MeshStandardMaterial({ color: '#2fa04c', roughness: 0.6 }),
    rose: phys('#e81a3c', { roughness: 0.5, sheen: 1, sheenColor: new Color('#ff6a80'), side: DoubleSide }),
    roseDeep: phys('#b0102e', { roughness: 0.55, sheen: 1, sheenColor: new Color('#ff6a80'), side: DoubleSide }),
    juice: phys('#e02a18', { roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 }),
  };
  // Things in flight leave the lamp's circle: like the people, they carry some light of their own.
  for (const m of Object.values(mats).flat()) {
    m.emissive.copy(m.color);
    m.emissiveIntensity = 0.45;
  }
  return { geo, mats };
}

type V3 = [number, number, number];

function K() {
  return (kit ??= makeKit());
}

const mesh = (geo: BufferGeometry, mat: Material, parent?: Object3D) => {
  const m = new Mesh(geo, mat);
  m.castShadow = true;
  parent?.add(m);
  return m;
};

// ---------------------------------------------------------------------------
// The little models.
// ---------------------------------------------------------------------------

function buildTomato(): Group {
  const { geo, mats } = K();
  const g = new Group();
  const body = mesh(geo.ball, mats.tomato, g);
  body.scale.set(1.7, 1.46, 1.7);
  // A star of green leaves and a short stem on top.
  for (let k = 0; k < 6; k++) {
    const leaf = mesh(geo.cone, mats.green, g);
    const a = (k / 6) * Math.PI * 2;
    leaf.scale.set(0.36, 1.2, 0.12);
    leaf.position.set(Math.cos(a) * 0.62, 1.38, Math.sin(a) * 0.62);
    leaf.rotation.set(Math.sin(a) * 1.25, 0, -Math.cos(a) * 1.25);
  }
  const stem = mesh(geo.cyl, mats.stem, g);
  stem.scale.set(0.13, 0.7, 0.13);
  stem.position.set(0.05, 1.7, 0);
  stem.rotation.z = -0.25;
  return g;
}

function buildPlane(): Group {
  const { geo, mats } = K();
  const g = new Group();
  const m = mesh(geo.paper, mats.paper, g);
  m.scale.setScalar(0.85);
  return g;
}

function buildCork(): Group {
  const { geo, mats } = K();
  const g = new Group();
  const axis = new Group();
  axis.rotation.x = Math.PI / 2; // lie along the flight
  g.add(axis);
  const body = mesh(geo.cyl, mats.cork, axis);
  body.scale.set(0.52, 1.5, 0.52);
  const head = mesh(geo.cyl, mats.corkTop, axis);
  head.scale.set(0.76, 0.5, 0.76);
  head.position.y = 0.9;
  const foil = mesh(geo.cyl, mats.foil, axis);
  foil.scale.set(0.8, 0.2, 0.8);
  foil.position.y = 1.2;
  const dome = mesh(geo.cap, mats.foil, axis);
  dome.scale.set(0.78, 0.22, 0.78);
  dome.position.y = 1.3;
  const wire = mesh(geo.ring, mats.foil, axis);
  wire.scale.set(0.8, 0.8, 0.8);
  wire.rotation.x = Math.PI / 2;
  wire.position.y = 0.72;
  g.scale.setScalar(1.25);
  return g;
}

function buildChip(colour: number): Group {
  const { geo, mats } = K();
  const g = new Group();
  const body = mats.chips[colour % mats.chips.length];
  mesh(geo.chip, body, g);
  mesh(geo.rim, mats.chipWhite, g);
  const ring = mesh(geo.chipRing, mats.chipWhite, g);
  ring.scale.y = 0.98;
  mesh(geo.chipCentre, body, g);
  return g;
}

function buildRose(): Group {
  const { geo, mats } = K();
  const g = new Group();
  const stem = mesh(geo.cyl, mats.stem, g);
  stem.scale.set(0.11, 6.4, 0.11);
  stem.position.y = -3.2;
  for (const [y, s] of [[-2.4, 1], [-3.8, -1]] as const) {
    const leaf = mesh(geo.ball, mats.green, g);
    leaf.scale.set(0.95, 0.1, 0.42);
    leaf.position.set(s * 0.8, y, 0);
    leaf.rotation.z = s * 0.45;
  }
  // The bloom: a bud and three rings of petals, opening outward.
  const bloom = new Group();
  g.add(bloom);
  const bud = mesh(geo.ball, mats.roseDeep, bloom);
  bud.scale.set(0.42, 0.55, 0.42);
  bud.position.y = 0.2;
  const rings: [number, number, number, number, number][] = [
    [4, 0.28, 0.18, 0.62, 0.1],
    [5, 0.5, 0.5, 0.85, 0.5],
    [6, 0.78, 0.95, 1.1, 0.2],
  ];
  rings.forEach(([n, r, tilt, size, phase], ri) => {
    for (let k = 0; k < n; k++) {
      const arm = new Group();
      arm.rotation.y = ((k + phase) / n) * Math.PI * 2;
      const petal = mesh(geo.petal, ri === 0 ? mats.roseDeep : mats.rose, arm);
      petal.scale.setScalar(size);
      petal.position.set(0, 0.5 * size - 0.1 + ri * 0.02, r);
      petal.rotation.x = tilt;
      bloom.add(arm);
    }
  });
  const sepals = mesh(geo.cone, mats.green, bloom);
  sepals.scale.set(0.5, 0.5, 0.5);
  sepals.position.y = -0.3;
  sepals.rotation.x = Math.PI;
  g.scale.setScalar(0.95);
  return g;
}

// ---------------------------------------------------------------------------
// One throw.
// ---------------------------------------------------------------------------

const GRAVITY = 90;
const TABLE_R = 28.5;
/** How far from the table's middle a rose is laid down: on the felt in front of the player. */
const ROSE_AT = 22.6;
/** Ground under a point: the felt when it is over the table, otherwise the carpet. */
const groundAt = (x: number, z: number) => (Math.hypot(x, z) < TABLE_R ? TABLE_TOP : FLOOR_Y);

const faceDir = (seat: number, out = new Vector3()) => {
  const a = SEAT_ANGLE[seat % 4];
  return out.set(-Math.sin(a), 0, -Math.cos(a));
};

/** A bit of debris with a little physics: it falls, bounces, spins and finally shrinks away. */
interface Bit {
  obj: Object3D;
  vel: Vector3;
  spin: Vector3;
  bounce: number;
  rest: number;
  /** Seconds since it started; it shrinks to nothing after `life`. */
  age: number;
  life: number;
  size: number;
  settled: boolean;
  radius: number;
  grav: number;
  drag: number;
}

interface Splat {
  group: Group;
  mats: Material[];
  drips: Mesh[];
  age: number;
}

class Throw {
  readonly root = new Group();
  private t = 0;
  private phase: 'wait' | 'fly' | 'after' = 'wait';
  private readonly rand: () => number;
  private readonly flight: number;
  private readonly start = new Vector3();
  private readonly end = new Vector3();
  private readonly dir = new Vector3();
  private arc = 5;
  private proj: Group | null = null;
  private chips: { g: Group; off: Vector3; spin: Vector3 }[] = [];
  private drops: Mesh[] = [];
  private bits: Bit[] = [];
  private splat: Splat | null = null;
  private spin = new Vector3();
  private lap = new Vector3();
  private owned: Material[] = [];
  private viewerHit = false;
  done = false;

  constructor(readonly p: LivePrank) {
    this.rand = rng(Math.floor(p.seed * 1e6) + 3);
    this.flight = flightSeconds(p.seed);
    // The thrower winds up and looks at the target.
    clipQueue.push({ seat: p.from, clip: 'throw', lookAt: p.to });
  }

  private launch(camera: { position: Vector3 }) {
    const { p } = this;
    const head = headWorld[p.from % 4];
    faceDir(p.from, this.dir);
    this.start.copy(head).addScaledVector(this.dir, 14).add(new Vector3(0, -8, 0));
    const viewer = p.to === camSeat.seat && useGame.getState().settings.view !== 'top';
    this.viewerHit = viewer;
    if (viewer) {
      // Right into your face: it ends just in front of your eyes.
      this.end.copy(camera.position).addScaledVector(viewProbe.dir, 2.6);
      this.end.y -= 0.4;
    } else {
      this.end.copy(headWorld[p.to % 4]).addScaledVector(faceDir(p.to), 3.4);
      this.end.y -= 1.2;
    }
    const dist = this.start.distanceTo(this.end);
    this.arc = { tomato: 0.22, plane: 0.1, cork: 0.14, chips: 0.25, rose: 0.2 }[p.kind] * dist + 1.5;
    const r = this.rand;
    this.spin.set(r() * 10 - 5, r() * 10 - 5, r() * 10 - 5);
    const { kind } = p;
    const proj = kind === 'tomato' ? buildTomato() : kind === 'plane' ? buildPlane() : kind === 'cork' ? buildCork() : kind === 'rose' ? buildRose() : new Group();
    if (kind === 'chips') {
      const n = 6 + Math.floor(r() * 3);
      for (let k = 0; k < n; k++) {
        const g = buildChip(k + Math.floor(r() * 5));
        proj.add(g);
        this.chips.push({ g, off: new Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(2), spin: new Vector3(r() * 14 - 7, r() * 14 - 7, r() * 14 - 7) });
      }
    }
    if (kind === 'cork') {
      // A few drops of fizz trail behind it.
      const { geo, mats } = K();
      for (let k = 0; k < 4; k++) {
        const d = mesh(geo.low, mats.droplet, this.root);
        d.castShadow = false;
        d.scale.setScalar(0.32 - k * 0.05);
        this.drops.push(d);
      }
    }
    this.proj = proj;
    this.root.add(proj);
    sfx.play('whoosh');
  }

  private point(u: number, out: Vector3) {
    out.lerpVectors(this.start, this.end, u);
    out.y += this.arc * 4 * u * (1 - u);
    return out;
  }

  /** Throws away every material this throw made for itself. */
  dispose() {
    for (const m of this.owned) m.dispose();
    this.root.removeFromParent();
  }

  private bit(obj: Object3D, vel: Vector3, o: Partial<Bit> = {}): Bit {
    const b: Bit = { obj, vel, spin: new Vector3(this.rand() * 12 - 6, this.rand() * 12 - 6, this.rand() * 12 - 6), bounce: 0, rest: 0, age: 0, life: 3.5, size: obj.scale.x, settled: false, radius: 0.5, grav: GRAVITY, drag: 0, ...o };
    this.root.add(obj);
    this.bits.push(b);
    return b;
  }

  private hit() {
    const { p } = this;
    const r = this.rand;
    const at = this.end.clone();
    const back = this.dir.clone().multiplyScalar(-1); // toward the thrower
    const side = new Vector3(back.z, 0, -back.x);
    const react = { tomato: 'yelp', plane: 'ouch', cork: 'jawdrop', chips: 'laugh', rose: 'bow' }[p.kind];
    clipQueue.push({ seat: p.to, clip: react, lookAt: p.from });
    const { geo, mats } = K();
    this.proj?.removeFromParent();
    this.phase = 'after';

    if (p.kind === 'tomato') {
      sfx.play('splat');
      for (let k = 0; k < 14; k++) {
        const d = mesh(geo.low, mats.juice);
        d.castShadow = false;
        d.scale.setScalar(0.18 + r() * 0.3);
        d.position.copy(at);
        this.bit(d, back.clone().multiplyScalar(3 + r() * 9).addScaledVector(side, (r() - 0.5) * 16).add(new Vector3(0, 6 + r() * 12, 0)), { life: 1.1, radius: 0.1, bounce: 0 });
      }
      if (!this.viewerHit) this.makeSplat(at);
    } else if (p.kind === 'plane') {
      sfx.play('bonk', 0, 0.8);
      // It bonks, flips up and tumbles into their lap.
      const o = this.proj!;
      o.position.copy(at);
      this.root.add(o);
      this.lap.copy(headWorld[p.to % 4]).addScaledVector(faceDir(p.to), 1.5);
      this.lap.y -= 19;
      const tf = 0.75;
      const vel = new Vector3().subVectors(this.lap, at).divideScalar(tf);
      vel.y += 0.5 * GRAVITY * 0.55 * tf;
      this.bits = [];
      this.bit(o, vel, { grav: GRAVITY * 0.55, drag: 0.8, life: 4.2, size: 1, bounce: 0, radius: 0, settled: false }).spin.set(r() * 6, r() * 6, r() * 6);
    } else if (p.kind === 'cork') {
      sfx.play('corkpop');
      const o = this.proj!;
      o.position.copy(at);
      this.root.add(o);
      this.bit(o, back.clone().multiplyScalar(16 + r() * 4).addScaledVector(side, (r() - 0.5) * 10).add(new Vector3(0, 22 + r() * 6, 0)), { bounce: 0.55, radius: 0.75, life: 3.4, size: 1.25 });
    } else if (p.kind === 'chips') {
      sfx.play('chipsrattle');
      this.proj = null;
      for (const c of this.chips) {
        c.g.removeFromParent();
        c.g.position.copy(at).add(c.off);
        this.bit(c.g, back.clone().multiplyScalar(4 + r() * 12).addScaledVector(side, (r() - 0.5) * 16).add(new Vector3(0, 6 + r() * 12, 0)), { bounce: 0.38, radius: 0.2, life: 4.2, size: 1 }).spin.copy(c.spin);
      }
    } else {
      // The rose is caught and set down on the felt in front of them.
      sfx.play('harp');
      const o = this.proj!;
      o.position.copy(at);
      this.root.add(o);
      const f = faceDir(p.to);
      const sv = new Vector3(f.z, 0, -f.x);
      this.lap.copy(f).multiplyScalar(-ROSE_AT).addScaledVector(sv, -4.6);
      this.lap.y = TABLE_TOP + 0.62;
      this.bits = [{ ...this.bit(o, new Vector3()), life: 5.2, size: 0.95, settled: false }];
      this.bits[0].vel.set(0, 0, 0);
    }
  }

  private makeSplat(at: Vector3) {
    const { geo, mats } = K();
    const g = new Group();
    const m = (mats.juice as MeshPhysicalMaterial).clone();
    m.transparent = true;
    this.owned.push(m);
    const blob = mesh(geo.ball, m, g);
    blob.castShadow = false;
    blob.scale.set(2.7, 2.2, 0.35);
    const drips: Mesh[] = [];
    for (const [x, len] of [[-1.3, 1.3], [0.3, 1.9], [1.6, 1]] as const) {
      const d = mesh(geo.cyl, m, g);
      d.castShadow = false;
      d.position.set(x, -1.6, 0.05);
      d.scale.set(0.22, len, 0.16);
      drips.push(d);
      const tip = mesh(geo.ball, m, g);
      tip.castShadow = false;
      tip.scale.set(0.3, 0.3, 0.2);
      tip.position.set(x, -1.6 - len / 2, 0.05);
      drips.push(tip);
    }
    const f = faceDir(this.p.to);
    g.position.copy(at).addScaledVector(f, -1.5);
    g.lookAt(g.position.clone().add(f));
    this.root.add(g);
    this.splat = { group: g, mats: [m], drips, age: 0 };
  }

  update(dt: number, camera: { position: Vector3 }) {
    this.t += dt;
    const { p } = this;
    if (this.phase === 'wait') {
      if (this.t < THROW_DELAY) return;
      this.launch(camera);
      this.phase = 'fly';
      this.t = 0;
    }
    if (this.phase === 'fly' && this.proj) {
      const u = Math.min(1, this.t / this.flight);
      const o = this.proj;
      this.point(u, o.position);
      const ahead = this.point(Math.min(1, u + 0.03), new Vector3());
      const behind = this.point(Math.max(0, u - 0.03), new Vector3());
      const vel = ahead.sub(behind);
      if (vel.lengthSq() > 1e-6) {
        vel.normalize();
        if (p.kind === 'plane') {
          o.quaternion.setFromUnitVectors(NOSE, vel);
          o.rotateZ(Math.sin(this.t * 7) * 0.25);
        } else if (p.kind === 'cork') {
          o.quaternion.setFromUnitVectors(UP.clone().set(0, 0, -1), vel);
          o.rotateZ(this.t * 18);
        } else {
          o.rotation.set(this.spin.x * this.t, this.spin.y * this.t, this.spin.z * this.t);
        }
      }
      if (p.kind === 'chips') {
        const spread = 0.3 + 1.6 * u;
        this.chips.forEach((c) => {
          c.g.position.copy(c.off).multiplyScalar(spread);
          c.g.rotation.set(c.spin.x * this.t, c.spin.y * this.t, c.spin.z * this.t);
        });
      }
      if (p.kind === 'cork') {
        this.drops.forEach((d, k) => {
          this.point(Math.max(0, u - (k + 1) * 0.08), d.position);
          d.position.y -= 0.5 + k * 0.4;
          d.visible = u > (k + 1) * 0.08;
        });
      }
      if (u >= 1) {
        this.drops.forEach((d) => (d.visible = false));
        this.hit();
        this.t = 0;
      }
      return;
    }
    if (this.phase === 'after') this.afterwards(dt);
  }

  private afterwards(dt: number) {
    const { p } = this;
    let alive = false;
    for (const b of this.bits) {
      b.age += dt;
      if (b.age >= b.life) {
        b.obj.visible = false;
        continue;
      }
      alive = true;
      const shrink = Math.min(1, (b.life - b.age) / 0.5);
      b.obj.scale.setScalar(Math.max(0.001, b.size * shrink));
      if (p.kind === 'rose') {
        // Caught: it drifts down to the felt and turns to lie on it.
        const f = Math.min(1, b.age / 0.7);
        const e = 1 - (1 - f) ** 2;
        if (!b.settled) {
          b.obj.position.lerpVectors(this.end, this.lap, e);
          b.obj.position.y += Math.sin(f * Math.PI) * 4;
          b.obj.rotation.x = e * (Math.PI / 2 + 0.1) + (1 - e) * b.age * 3;
          b.obj.rotation.z = e * 0.5;
          if (f >= 1) b.settled = true;
        }
        continue;
      }
      if (b.settled) continue;
      b.vel.y -= b.grav * dt;
      if (b.drag) b.vel.multiplyScalar(Math.max(0, 1 - b.drag * dt));
      b.obj.position.addScaledVector(b.vel, dt);
      b.obj.rotation.x += b.spin.x * dt;
      b.obj.rotation.y += b.spin.y * dt;
      b.obj.rotation.z += b.spin.z * dt;
      const floor = (p.kind === 'plane' ? this.lap.y : groundAt(b.obj.position.x, b.obj.position.z)) + b.radius;
      if (b.obj.position.y < floor && b.vel.y < 0) {
        b.obj.position.y = floor;
        if (p.kind === 'plane' || b.bounce === 0) {
          b.settled = p.kind === 'plane' || p.kind === 'tomato';
          if (b.bounce === 0) b.vel.set(0, 0, 0);
        }
        b.vel.y *= -b.bounce;
        b.vel.x *= 0.7;
        b.vel.z *= 0.7;
        b.spin.multiplyScalar(0.55);
        if (b.bounce > 0 && Math.abs(b.vel.y) < 5) {
          b.settled = true;
          b.vel.set(0, 0, 0);
          // Come to rest flat.
          if (p.kind === 'chips') b.obj.rotation.set(0, b.obj.rotation.y, 0);
          else b.obj.rotation.x = Math.PI / 2;
        }
      }
      if (p.kind === 'plane' && b.settled) {
        b.obj.rotation.set(0.1, b.obj.rotation.y, 0.35);
      }
    }
    if (this.splat) {
      const s = this.splat;
      s.age += dt;
      alive = true;
      s.group.position.y -= dt * (0.5 + s.age * 0.35);
      s.drips.forEach((d, i) => {
        if (i % 2 === 0) d.scale.y += dt * 0.55;
        else d.position.y -= dt * 0.55 * 0.5 + (i % 4 === 1 ? 0.001 : 0);
      });
      const fade = 1 - Math.min(1, Math.max(0, (s.age - 2.2) / 1.7));
      for (const m of s.mats) m.opacity = fade;
      if (s.age >= 4) {
        s.group.visible = false;
        this.splat = null;
      }
    }
    if (!alive) this.done = true;
  }
}

// ---------------------------------------------------------------------------
// The scene layer.
// ---------------------------------------------------------------------------

export function Pranks() {
  const group = useRef<Group>(null);
  const sims = useRef(new Map<number, Throw>());
  const camera = useThree((s) => s.camera);

  useEffect(() => {
    const sync = (list: LivePrank[]) => {
      const parent = group.current;
      if (!parent) return;
      const keep = new Set(list.map((p) => p.key));
      for (const [key, sim] of sims.current) {
        if (!keep.has(key)) {
          sim.dispose();
          sims.current.delete(key);
        }
      }
      for (const p of list) {
        if (sims.current.has(p.key)) continue;
        const sim = new Throw(p);
        sims.current.set(p.key, sim);
        parent.add(sim.root);
      }
    };
    sync(useSocial.getState().pranks);
    const off = useSocial.subscribe((s) => sync(s.pranks));
    const all = sims.current;
    return () => {
      off();
      for (const sim of all.values()) sim.dispose();
      all.clear();
    };
  }, []);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    viewProbe.pos.copy(camera.position);
    camera.getWorldDirection(viewProbe.dir);
    for (const [key, sim] of sims.current) {
      sim.update(dt, camera);
      if (sim.done) useSocial.getState().finishPrank(key);
    }
  });

  return <group ref={group} />;
}

export type { PrankKind };
