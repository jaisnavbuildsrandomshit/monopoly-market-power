import {
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { TokenKind } from '../../engine/types';
import { CAST, type CharId } from './cast';
import { Builder, type Rig } from './rig';

// Things around the players: their chairs, what they keep on the table and what they pull out for a gag.

const ball = (seg = 28) => new SphereGeometry(1, seg, Math.round(seg * 0.7));
const capsule = (r: number, len: number, seg = 14) => new CapsuleGeometry(r, len, 6, seg);
const cyl = (rt: number, rb: number, h: number, seg = 20, open = false) => new CylinderGeometry(rt, rb, h, seg, 1, open);
const torus = (R: number, r: number, arc = Math.PI * 2, seg = 32) => new TorusGeometry(R, r, 10, seg, arc);
const rbox = (w: number, h: number, d: number, r = 0.4) => new RoundedBoxGeometry(w, h, d, 3, r);

/**
 * Hand and face props for one character, hidden until a gag shows them. In a hand's own space the fingers
 * point along −y and the palm faces −z.
 */
export function addProps(rig: Rig, id: CharId) {
  const b = new Builder();
  const gloss = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.2, clearcoat: 1 });
  const metal = new MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.22 });
  const cloth = new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  const held = (name: string, y = -4.6, z = -1.7) => {
    const o = new Object3D();
    o.position.set(0, y, z);
    rig.bones.handR.add(o);
    o.visible = false;
    rig.props[name] = o;
    return o;
  };
  switch (id) {
    case 'jet': {
      const p = held('phone', -5.4, -1.75);
      b.add(p, rbox(3.5, 7.2, 0.42, 0.2), gloss, { c: '#0d0d12' });
      b.add(p, rbox(3.2, 6.8, 0.08, 0.04), new MeshBasicMaterial({ color: new Color('#58d6ff').multiplyScalar(1.3), toneMapped: false }), { p: [0, 0, -0.2] });
      for (let k = 0; k < 3; k++) b.add(p, cyl(0.28, 0.28, 0.14, 14), metal, { r: [Math.PI / 2, 0, 0], p: [-1.1 + (k % 2) * 0.75, 2.7 - Math.floor(k / 2) * 0.75, 0.24], c: '#5a5f6a' });
      break;
    }
    case 'lou': {
      // A cigar parked in the corner of his mouth.
      const c = new Object3D();
      c.position.copy(rig.mouthAt).sub(rig.headAt);
      c.position.x += 0.95;
      // (In a holder of its own, so first person can hide it whatever the gestures do.)
      const holder = new Object3D();
      holder.add(c);
      rig.bones.head.add(holder);
      rig.firstPersonHidden.push(holder);
      // Out to the side and a little up: he talks round it.
      const lay: [number, number, number] = [-1.371, 0, -0.611];
      b.add(c, capsule(0.36, 4.6, 16), cloth, { r: lay, p: [1.35, 0.3, -1.5], c: '#4a2a14' });
      b.add(c, cyl(0.385, 0.385, 0.55, 18), metal, { r: lay, p: [0.62, 0.1, -0.48], c: '#d9a640' });
      b.add(c, ball(12), new MeshBasicMaterial({ color: new Color('#ff5a1a').multiplyScalar(2.2), toneMapped: false }), { s: [0.37, 0.37, 0.37], p: [2.68, 0.68, -3.36] });
      rig.props.cigar = c;
      break;
    }
    case 'agatha': {
      const l = held('lorgnette', -3.6, -1.6);
      b.add(l, cyl(0.12, 0.16, 6.4, 10), metal, { p: [0, -3.2, 0], c: '#e0b44c' });
      for (const s of [-1, 1]) {
        b.add(l, torus(0.95, 0.1, Math.PI * 2, 28), metal, { p: [s * 1.12, -7.3, 0], c: '#e0b44c' });
        b.add(l, cyl(0.9, 0.9, 0.05, 24), new MeshPhysicalMaterial({ color: '#cfe6ff', roughness: 0.03, transparent: true, opacity: 0.25, clearcoat: 1, depthWrite: false }), { r: [Math.PI / 2, 0, 0], p: [s * 1.12, -7.3, 0] });
      }
      const c = held('coin', -7.6, -1.5);
      b.add(c, cyl(0.95, 0.95, 0.16, 28), metal, { r: [Math.PI / 2, 0, 0], c: '#f2c84b' });
      break;
    }
    case 'percival': {
      const a = held('atomiser', -4.4, -2.0);
      b.add(a, ball(24), new MeshPhysicalMaterial({ color: '#d98ab8', roughness: 0.05, clearcoat: 1, envMapIntensity: 2 }), { s: [1.05, 1.35, 1.05] });
      b.add(a, cyl(0.32, 0.42, 0.6, 16), metal, { p: [0, 1.5, 0], c: '#e0b44c' });
      b.add(a, ball(16), cloth, { s: [0.6, 0.6, 0.6], p: [0, 1.6, 1.3], c: '#8a2350' });
      break;
    }
    default:
      break;
  }
  b.build();
}

// ---------------------------------------------------------------------------
// The chair and the table props for each character.
// ---------------------------------------------------------------------------

export function buildChair(accent: string): Object3D {
  const b = new Builder();
  const root = b.bone('root', null);
  const leather = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.3, sheen: 0.4, sheenColor: new Color('#a05040') });
  const brass = new MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.3 });
  const wood = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.35, clearcoat: 0.8 });
  // Seat cushion, tufted backrest, rolled arms, four legs and brass studs.
  b.add(root, rbox(26, 6, 24, 2.5), leather, { p: [0, 20, 0], c: '#5a1018' });
  b.add(root, rbox(26, 30, 5, 2.4), leather, { p: [0, 38, 11.5], r: [-0.12, 0, 0], c: '#5a1018' });
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) b.add(root, ball(8), brass, { s: 0.55, p: [-8.4 + c * 5.6, 30 + r * 8, 8.6 + r * 1], c: '#d4ab55' });
  for (const side of [-1, 1]) {
    b.add(root, capsule(2.6, 20, 12), leather, { r: [Math.PI / 2, 0, 0], p: [side * 13.5, 27, 0.5], c: '#4a0d14' });
    b.add(root, rbox(2.5, 8, 2.5, 0.6), wood, { p: [side * 13.5, 21.5, -8], c: '#3a1a10' });
  }
  for (const [x, z] of [
    [-11, -10],
    [11, -10],
    [-11, 10],
    [11, 10],
  ])
    b.add(root, cyl(1.1, 0.8, 17, 10), wood, { p: [x, 8.5, z], c: '#3a1a10' });
  // A brass plate with the player's colour on the back.
  b.add(root, rbox(6, 2.4, 0.6, 0.3), brass, { p: [0, 47, 14.6], c: accent });
  b.build();
  return root;
}

/** The signature prop each character keeps at their place on the table (seat frame, y = table top). */
export function buildPlaceProp(token: TokenKind): Object3D {
  const b = new Builder();
  const root = b.bone('root', null);
  // Glass without a transmission pass (that would render the whole scene again): clear, glossy, faint.
  const glass = new MeshPhysicalMaterial({ color: '#e8f4ff', roughness: 0.02, transparent: true, opacity: 0.28, clearcoat: 1, envMapIntensity: 2.5, side: DoubleSide, depthWrite: false });
  const gloss = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.2, clearcoat: 1 });
  const metal = new MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.25 });
  switch (CAST[token].id) {
    case 'vivienne': {
      // A martini glass with a skewer of far too many olives.
      b.add(root, cyl(0.1, 2.6, 3.2, 28, true), glass, { p: [0, 6.2, 0] });
      b.add(root, cyl(0.18, 0.18, 4.4, 10), glass, { p: [0, 2.4, 0] });
      b.add(root, cyl(1.6, 1.6, 0.2, 24), glass, { p: [0, 0.2, 0] });
      b.add(root, cyl(0.05, 0.05, 6.4, 6), metal, { r: [0, 0, 0.7], p: [0.4, 6.4, 0], c: '#d4ab55' });
      for (let k = 0; k < 6; k++) b.add(root, ball(12), gloss, { s: [0.55, 0.7, 0.55], p: [-1.4 + k * 0.62, 4.6 + k * 0.52, 0], c: '#6f8f2a' });
      break;
    }
    case 'lou': {
      // A crystal ashtray with a smouldering spare cigar.
      b.add(root, cyl(3, 2.6, 1, 8), glass, { p: [0, 0.5, 0] });
      b.add(root, capsule(0.6, 6, 10), gloss, { r: [0, 0, Math.PI / 2], p: [1.2, 1.4, 0], c: '#5a3418' });
      b.add(root, ball(8), new MeshBasicMaterial({ color: new Color('#ff5a1a').multiplyScalar(3), toneMapped: false }), { s: 0.55, p: [4.6, 1.4, 0] });
      break;
    }
    case 'ida': {
      // A hand-cranked brass calculator.
      b.add(root, rbox(6, 3, 4.6, 0.5), metal, { p: [0, 1.5, 0], c: '#c89b48' });
      for (let k = 0; k < 9; k++) b.add(root, cyl(0.35, 0.35, 0.4, 8), gloss, { p: [-1.8 + (k % 3) * 1.8, 3.2, -1.2 + Math.floor(k / 3) * 1.2], c: '#f2efe8' });
      b.add(root, cyl(0.25, 0.25, 3, 8), metal, { r: [0, 0, Math.PI / 2], p: [4.5, 1.8, 0], c: '#c89b48' });
      break;
    }
    case 'agatha': {
      // A coin purse with a kiss-lock clasp.
      b.add(root, ball(20), gloss, { s: [3, 2.2, 1.8], p: [0, 2, 0], c: '#6b2a5a' });
      b.add(root, torus(2.6, 0.22, Math.PI, 20), metal, { p: [0, 3.6, 0], c: '#d4ab55' });
      break;
    }
    case 'percival': {
      // A silver snuff box and a folded silk handkerchief.
      b.add(root, rbox(4, 1.2, 2.8, 0.4), metal, { p: [0, 0.6, 0], c: '#d9dde4' });
      b.add(root, rbox(3.6, 0.3, 3.6, 0.15), gloss, { p: [5, 0.2, 0.6], r: [0, 0.5, 0], c: '#f4efe4' });
      break;
    }
    case 'jet': {
      // An energy drink can, very green.
      b.add(root, cyl(1.3, 1.3, 4.6, 20), metal, { p: [0, 2.3, 0], c: '#36e07a' });
      b.add(root, cyl(1.1, 1.3, 0.4, 20), metal, { p: [0, 4.8, 0], c: '#d9dde4' });
      break;
    }
  }
  b.build();
  return root;
}

