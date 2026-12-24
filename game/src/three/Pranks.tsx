import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Material,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type Object3D,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sfx } from '../audio/sfx';
import type { PrankKind } from '../net/protocol';
import { useGame } from '../store/gameStore';
import { useSocial, type LivePrank } from '../store/social';
import { flightSeconds, THROW_DELAY } from '../store/socialRules';
import { camSeat, headWorld } from './CameraRig';
import { SEAT_ANGLE } from './seating';
import { rng, worn } from './kit';
import { FLOOR_Y, TABLE_TOP } from './lighting';
import { clipQueue, viewProbe } from './pranksShared';

// Things thrown across the table: a tomato, a paper plane, a champagne cork, a fistful of chips and a
// rose. Each is modelled here in code. They lob from in front of the thrower to the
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

/** Paints a shape: the colour of every corner from where it is. */
function painted<T extends BufferGeometry>(g: T, at: (x: number, y: number, z: number, out: Color) => void): T {
  const p = g.getAttribute('position');
  const c = new Color();
  const a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    at(p.getX(i), p.getY(i), p.getZ(i), c);
    c.toArray(a, i * 3);
  }
  g.setAttribute('color', new Float32BufferAttribute(a, 3));
  return g;
}
const turned = (pts: [number, number][], seg = 28) => new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), seg);

/** A ripe tomato: five soft ribs, flat shoulders and a dimple under the stalk, still a little green up there. */
function tomatoShape() {
  const g = new SphereGeometry(1, 44, 30);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(z, x);
    const belt = 1 - y * y;
    const rib = 1 + belt * (0.030 * Math.cos(a * 5 + 0.4) + 0.012 * Math.cos(a * 3 + 1.7));
    const dip = y > 0 ? 0.20 * Math.exp(-((1 - y) / 0.05)) : 0.06 * Math.exp(-((1 + y) / 0.03));
    p.setXYZ(i, x * rib * 1.68, (y * 0.86 - Math.sign(y) * dip) * 1.62, z * rib * 1.68);
  }
  g.computeVertexNormals();
  const ripe = new Color('#a01206');
  const young = new Color('#7d5a14');
  return painted(g, (x, y, z, c) => c.copy(ripe).lerp(young, Math.max(0, (y - 1.02) / 0.55) * 0.8).multiplyScalar(0.92 + 0.1 * Math.sin(x * 2.3 + z * 1.7)));
}

/** Leaves and petals are sheets: `at` bends the unit square (u −1…1 across, v 0…1 along) into shape. */
function sheet(nu: number, nv: number, at: (u: number, v: number) => V3) {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pos.push(...at((i / nu) * 2 - 1, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i;
    idx.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** The star of leaves on a tomato, tips curling up. */
function calyx() {
  const parts: BufferGeometry[] = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + Math.sin(k * 5.1) * 0.16;
    const long = 1.25 + 0.25 * Math.sin(k * 3.3);
    parts.push(sheet(2, 7, (u, v) => {
      const w = u * 0.24 * Math.sin(Math.PI * (0.16 + 0.84 * v)) ** 0.8;
      const r = 0.1 + v * long;
      return [Math.cos(a) * r - Math.sin(a) * w, 1.20 - 0.10 * Math.sin(v * 2.4) + 0.42 * v ** 3 - Math.abs(u) * -0.05, Math.sin(a) * r + Math.cos(a) * w];
    }));
  }
  const stalk = turned([[0, 1.1], [0.16, 1.12], [0.11, 1.3], [0.09, 1.65], [0.13, 1.86], [0, 1.88]], 10).toNonIndexed();
  stalk.deleteAttribute('uv');
  return painted(mergeGeometries([...parts.map((g) => g.toNonIndexed()), stalk])!, (x, y, z, c) => c.set('#35521c').multiplyScalar(0.8 + 0.25 * Math.sin(x * 7 + y * 3 + z * 9)));
}

/** A rose: petals wrapped round one another, the outer ones falling open, dark in the heart. */
function bloomShape() {
  const parts: BufferGeometry[] = [];
  const rows: [number, number, number, number, number][] = [
    // petals, radius at the foot, how far they open, height, how much of the circle one takes
    [2, 0.02, 0.08, 1.24, 2.6],
    [3, 0.05, 0.17, 1.30, 1.9],
    [4, 0.09, 0.28, 1.30, 1.6],
    [5, 0.14, 0.40, 1.24, 1.35],
    [5, 0.18, 0.56, 1.14, 1.35],
    [6, 0.20, 0.76, 0.98, 1.2],
  ];
  rows.forEach(([n, foot, open, tall, wide], row) => {
    for (let k = 0; k < n; k++) {
      const turn = ((k + row * 0.37) / n) * Math.PI * 2;
      const seed = row * 7.3 + k * 2.9;
      parts.push(sheet(10, 10, (u, v) => {
        // Widest near the top and round there; it swells out at the foot, stands up, and its lip rolls over.
        const w = Math.min(1, 0.45 + 1.1 * v);
        const phi = turn + u * w * wide * 0.62;
        const top = 1 - 0.20 * u * u - 0.05 * u ** 6;
        const h = v * top;
        const lip = Math.max(0, h - 0.74) / 0.26;
        const wave = 1 + 0.35 * Math.sin(u * 3.5 + seed);
        const r = (foot + open * Math.sin(Math.min(1, h * 1.2) * 1.571)) * (0.30 + 0.70 * Math.min(1, h * 3.2)) + lip * lip * (0.05 + open * 0.42) * wave + 0.02 * u;
        return [Math.sin(phi) * r, tall * h - lip * lip * (0.04 + open * 0.24) * wave, Math.cos(phi) * r];
      }));
    }
  });
  const heart = new Color('#3a0208');
  const red = new Color('#96091a');
  return painted(mergeGeometries(parts)!, (x, y, z, c) => {
    const out = Math.min(1, Math.hypot(x, z) / 0.7);
    c.copy(heart).lerp(red, Math.min(1, 0.12 + 0.95 * Math.max(0, y - 0.25) * (0.45 + 0.55 * out)));
  });
}

/** Stalk with thorns, sepals and two leaves with a crease down the middle. */
function stalkShape() {
  const parts: BufferGeometry[] = [new TubeGeometry(new CatmullRomCurve3([new Vector3(0, 0.05, 0), new Vector3(0.05, -1.6, 0.03), new Vector3(-0.06, -3.6, 0), new Vector3(0.10, -6.4, 0.04)]), 24, 0.10, 7)];
  for (const [y, a] of [[-1.3, 0.6], [-2.1, 3.4], [-3.1, 1.9], [-4.4, 5.0], [-5.2, 2.6]] as const) {
    const t = new ConeGeometry(0.06, 0.26, 6);
    t.rotateZ(-Math.PI / 2 - 0.35);
    t.translate(0.20, y, 0);
    t.rotateY(a);
    parts.push(t);
  }
  const green: BufferGeometry[] = parts.map((g) => {
    const q = g.index ? g.toNonIndexed() : g;
    q.deleteAttribute('uv');
    return q;
  });
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    green.push(sheet(2, 6, (u, v) => {
      const w = u * 0.15 * (1 - v) ** 0.6;
      const r = 0.10 + 0.62 * Math.sin(v * 1.9);
      return [Math.cos(a) * r - Math.sin(a) * w, 0.05 - 0.55 * v * v, Math.sin(a) * r + Math.cos(a) * w];
    }).toNonIndexed());
  }
  for (const [y, a, s] of [[-2.0, 0.4, 1], [-3.5, 3.3, 0.86]] as const) {
    green.push(sheet(6, 12, (u, v) => {
      const w = u * 0.52 * Math.sin(Math.PI * Math.min(1, 0.06 + 0.94 * v)) ** 0.75 * (1 + 0.06 * Math.sin(v * 44));
      const r = 0.1 + v * 1.9;
      const h = y + 0.62 * Math.sin(v * 1.7) - 0.35 * v * v + Math.abs(u) * 0.12 + 0.03 * Math.sin(v * 17) * Math.abs(u);
      return [(Math.cos(a) * r - Math.sin(a) * w) * s, h, (Math.sin(a) * r + Math.cos(a) * w) * s];
    }).toNonIndexed());
  }
  return painted(mergeGeometries(green)!, (x, y, z, c) => c.set('#26401a').multiplyScalar(0.78 + 0.3 * Math.sin(y * 3 + x * 5 + z * 4) ** 2));
}

/** A casino chip's face and edge, printed like clay: coloured body, cream spots, a paper disc in the middle. */
function chipPrint(color: string, worth: string) {
  const N = 256;
  const cream = '#d9cfb8';
  const make = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const c = cv.getContext('2d')!;
    draw(c);
    const t = new CanvasTexture(cv);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  const face = make(N, N, (c) => {
    c.translate(N / 2, N / 2);
    c.fillStyle = color;
    c.fillRect(-N / 2, -N / 2, N, N);
    c.fillStyle = cream;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      c.beginPath();
      c.arc(0, 0, N / 2, a - 0.17, a + 0.17);
      c.arc(0, 0, N * 0.375, a + 0.17, a - 0.17, true);
      c.fill();
    }
    c.strokeStyle = 'rgba(0,0,0,.35)';
    c.lineWidth = 2;
    for (const r of [0.372, 0.30]) {
      c.beginPath();
      c.arc(0, 0, N * r, 0, Math.PI * 2);
      c.stroke();
    }
    c.fillStyle = '#e6dfcd';
    c.beginPath();
    c.arc(0, 0, N * 0.295, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#1c1613';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 ${N * 0.23}px 'Barlow Condensed', sans-serif`;
    c.fillText(worth, 0, N * 0.01);
    c.font = `600 ${N * 0.05}px 'Barlow Condensed', sans-serif`;
    const word = 'THE HIGH DEMAND ';
    for (let k = 0; k < word.length * 2; k++) {
      c.save();
      c.rotate((k / (word.length * 2)) * Math.PI * 2);
      c.fillText(word[k % word.length], 0, -N * 0.245);
      c.restore();
    }
    // Years of hands.
    for (let k = 0; k < 260; k++) {
      c.fillStyle = `rgba(20,12,6,${0.02 + 0.05 * ((k * 7919) % 97) / 97})`;
      const a = k * 2.399;
      const r = Math.sqrt(((k * 104729) % 1009) / 1009) * N * 0.5;
      c.beginPath();
      c.arc(Math.cos(a) * r, Math.sin(a) * r, 1 + ((k * 31) % 7), 0, 7);
      c.fill();
    }
  });
  const edge = make(N, 8, (c) => {
    c.fillStyle = color;
    c.fillRect(0, 0, N, 8);
    c.fillStyle = cream;
    // The cylinder's side starts a quarter turn away from its caps.
    for (let k = 0; k < 6; k++) c.fillRect((((k / 6 + 0.25) % 1) - 0.027) * N, 0, 0.054 * N, 8);
  });
  const o = { roughness: 0.62, metalness: 0 };
  const top = new MeshStandardMaterial({ map: face, ...o });
  return [new MeshStandardMaterial({ map: edge, ...o }), top, top];
}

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
    paper.setAttribute('uv', new Float32BufferAttribute(tris.flatMap(([x, y, z]) => [x / 7.6 + 0.5 + y * 0.05, 0.5 - (z + 0.6) / 8.4]), 2));
    paper.computeVertexNormals();
  }
  // Folded from last night's market report.
  const report = document.createElement('canvas');
  report.width = report.height = 256;
  {
    const c = report.getContext('2d')!;
    c.fillStyle = '#d6cfbd';
    c.fillRect(0, 0, 256, 256);
    c.fillStyle = 'rgba(28,24,20,.62)';
    for (let k = 0; k < 40; k++) if (k % 9 !== 8) c.fillRect(14, 12 + k * 6, 108 - ((k * 37) % 34), 1.6);
    c.strokeStyle = 'rgba(28,24,20,.7)';
    c.lineWidth = 1.6;
    c.strokeRect(140, 20, 100, 78);
    c.beginPath();
    c.moveTo(146, 88);
    for (let k = 1; k < 10; k++) c.lineTo(146 + k * 10, 88 - k * 5.4 + ((k * 53) % 17) - 8);
    c.stroke();
    c.strokeStyle = 'rgba(130,20,16,.75)';
    c.beginPath();
    c.moveTo(146, 32);
    c.lineTo(236, 84);
    c.stroke();
    for (let k = 0; k < 24; k++) c.fillRect(140, 112 + k * 6, 100 - ((k * 29) % 40), 1.6);
  }
  const print = new CanvasTexture(report);
  print.colorSpace = SRGBColorSpace;
  print.anisotropy = 4;
  // Pressed grains of cork, dark ones among them.
  const grains = (g: BufferGeometry) =>
    painted(g, (x, y, z, c) => {
      const h = Math.abs(Math.sin(x * 91.7 + y * 47.3 + z * 73.1) * 43758.5) % 1;
      c.set('#a8804e').multiplyScalar(h > 0.86 ? 0.42 : 0.82 + 0.3 * h);
    });
  // A burst of pulp: an uneven, wet patch with thin edges.
  const pulp = new SphereGeometry(1, 40, 20);
  {
    const p = pulp.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const a = Math.atan2(y, x);
      const r = 1 + 0.16 * Math.sin(a * 3 + 1) + 0.13 * Math.sin(a * 7 + 2) + 0.09 * Math.sin(a * 13);
      const lump = 0.7 + 0.5 * Math.sin(x * 6 + 1) * Math.sin(y * 5 + 2);
      p.setXYZ(i, x * r, y * r, z * lump);
    }
    pulp.computeVertexNormals();
  }
  const geo = {
    ball: shared(new SphereGeometry(1, 20, 14)),
    low: shared(new SphereGeometry(1, 8, 6)),
    cyl: shared(new CylinderGeometry(1, 1, 1, 18)),
    tomato: shared(tomatoShape()),
    calyx: shared(calyx()),
    pulp: shared(pulp),
    paper: shared(paper),
    chip: shared(new CylinderGeometry(1.12, 1.12, 0.22, 48)),
    cork: shared(grains(turned([[0, -0.80], [0.50, -0.80], [0.56, -0.70], [0.52, -0.2], [0.47, 0.35], [0.50, 0.62], [0.72, 0.86], [0.78, 1.08], [0.70, 1.26], [0, 1.30]], 36))),
    cap: shared(turned([[0.80, 1.02], [0.82, 1.14], [0.74, 1.33], [0.5, 1.41], [0, 1.43]], 32)),
    ring: shared(new TorusGeometry(1, 0.045, 6, 32)),
    wire: shared(new CylinderGeometry(0.035, 0.035, 1, 6)),
    bloom: shared(bloomShape()),
    stalk: shared(stalkShape()),
  };
  const phys = (color: string, o: ConstructorParameters<typeof MeshPhysicalMaterial>[0] = {}) => new MeshPhysicalMaterial({ color, ...o });
  const mats = {
    tomato: phys('#ffffff', { vertexColors: true, roughness: 0.34, clearcoat: 0.8, clearcoatRoughness: 0.1 }),
    leaf: new MeshStandardMaterial({ vertexColors: true, roughness: 0.72, side: DoubleSide }),
    paper: new MeshStandardMaterial({ map: print, roughness: 0.92, side: DoubleSide, flatShading: true }),
    cork: new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }),
    foil: worn(new MeshStandardMaterial({ color: '#c79a4a', roughness: 0.3, metalness: 1 }), 1, 3),
    wire: new MeshStandardMaterial({ color: '#a8a29a', roughness: 0.35, metalness: 1 }),
    droplet: phys('#efe0b4', { roughness: 0.03, clearcoat: 1, transparent: true, opacity: 0.55 }),
    rose: phys('#ffffff', { vertexColors: true, roughness: 0.75, sheen: 1, sheenRoughness: 0.45, sheenColor: new Color('#c23a4a'), side: DoubleSide }),
    juice: phys('#8e1408', { roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05 }),
    seed: phys('#c9a052', { roughness: 0.25, clearcoat: 1 }),
  };
  const chips = [['#7d1420', '5'], ['#16305e', '10'], ['#1b4a33', '25'], ['#1d1a1c', '100'], ['#5a2a6a', '500']].map(([c, worth]) => chipPrint(c, worth));
  return { geo, mats, chips };
}

type V3 = [number, number, number];

function K() {
  return (kit ??= makeKit());
}

const mesh = (geo: BufferGeometry, mat: Material | Material[], parent?: Object3D) => {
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
  mesh(geo.tomato, mats.tomato, g);
  mesh(geo.calyx, mats.leaf, g);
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
  mesh(geo.cork, mats.cork, axis);
  mesh(geo.cap, mats.foil, axis);
  // What is left of the wire cage.
  const hoop = mesh(geo.ring, mats.wire, axis);
  hoop.scale.setScalar(0.62);
  hoop.rotation.x = Math.PI / 2;
  hoop.position.y = 0.66;
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2;
    const w = mesh(geo.wire, mats.wire, axis);
    w.scale.y = 0.62;
    w.position.set(Math.cos(a) * 0.74, 0.95, Math.sin(a) * 0.74);
    w.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4);
  }
  g.scale.setScalar(1.25);
  return g;
}

function buildChip(colour: number): Group {
  const { geo, chips } = K();
  const g = new Group();
  mesh(geo.chip, chips[colour % chips.length], g);
  return g;
}

function buildRose(): Group {
  const { geo, mats } = K();
  const g = new Group();
  mesh(geo.bloom, mats.rose, g);
  mesh(geo.stalk, mats.leaf, g);
  g.scale.setScalar(0.95);
  return g;
}

/** What can be thrown, for the workbench. */
export const THROWN: Record<PrankKind, (k: number) => Group> = { tomato: buildTomato, plane: buildPlane, cork: buildCork, chips: buildChip, rose: buildRose };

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
    const blob = mesh(geo.pulp, m, g);
    blob.castShadow = false;
    blob.scale.set(2.3, 1.9, 0.34);
    for (let k = 0; k < 16; k++) {
      const a = k * 2.4;
      const r = 0.5 + ((k * 0.37) % 1) * 1.3;
      const seed = mesh(geo.low, mats.seed, g);
      seed.castShadow = false;
      seed.scale.set(0.09, 0.15, 0.06);
      seed.rotation.z = a;
      seed.position.set(Math.cos(a) * r, Math.sin(a) * r * 0.8, 0.26 - r * 0.06);
    }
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
