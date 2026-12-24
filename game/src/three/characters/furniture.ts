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
const capsule = (r: number, len: number, seg = 14) => new CapsuleGeometry(r, len, 4, seg);
const cyl = (rt: number, rb: number, h: number, seg = 20, open = false) => new CylinderGeometry(rt, rb, h, seg, 1, open);
const torus = (R: number, r: number, arc = Math.PI * 2, seg = 32) => new TorusGeometry(R, r, 10, seg, arc);
const rbox = (w: number, h: number, d: number, r = 0.4) => new RoundedBoxGeometry(w, h, d, 2, r);

/**
 * Hand and face props for one character, hidden until a gag shows them. In a hand's own space the fingers
 * point along −y and the palm faces −z.
 */
export function addProps(rig: Rig, id: CharId) {
  const b = new Builder();
  const gloss = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.2, clearcoat: 1 });
  const metal = new MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.22 });
  const held = (name: string, y = -4.6, z = -1.7) => {
    const o = new Object3D();
    o.position.set(0, y, z);
    rig.bones.handR.add(o);
    o.visible = false;
    rig.props[name] = o;
    return o;
  };
  switch (id) {
    case 'zara': {
      // A pocket compass that has been through things: brass, a green dial, a cracked lid.
      const p = held('phone', -5.0, -1.8);
      b.add(p, cyl(2.7, 2.7, 0.7, 28), metal, { r: [Math.PI / 2, 0, 0], c: '#e8ab3c' });
      b.add(p, cyl(2.25, 2.25, 0.1, 28), new MeshBasicMaterial({ color: new Color('#8effa8').multiplyScalar(1.1) }), { r: [Math.PI / 2, 0, 0], p: [0, 0, -0.38] });
      b.add(p, rbox(0.34, 3.4, 0.1, 0.05), gloss, { r: [0, 0, 0.6], p: [0, 0, -0.5], c: '#d4152f' });
      b.add(p, cyl(2.7, 2.7, 0.35, 28), metal, { r: [Math.PI / 2 - 0.5, 0, 0], p: [0, 4.6, 1.2], c: '#c98a2a' });
      break;
    }
    case 'odile': {
      // Opera glasses on a long silver handle.
      const l = held('lorgnette', -3.6, -1.6);
      b.add(l, cyl(0.13, 0.2, 6.4, 10), metal, { p: [0, -3.2, 0], c: '#cfdcf4' });
      for (const s of [-1, 1]) {
        b.add(l, cyl(1.05, 0.85, 1.5, 22), gloss, { r: [Math.PI / 2, 0, 0], p: [s * 1.15, -7.3, 0], c: '#1b2a6b' });
        b.add(l, torus(1.02, 0.16, Math.PI * 2, 24), metal, { p: [s * 1.15, -7.3, 0.75], c: '#cfdcf4' });
        b.add(l, cyl(0.8, 0.8, 0.06, 20), new MeshBasicMaterial({ color: '#bfe6ff' }), { r: [Math.PI / 2, 0, 0], p: [s * 1.15, -7.3, -0.78] });
      }
      break;
    }
    case 'brick': {
      // A coin, to be tested with the gold tooth.
      const c = held('coin', -7.6, -1.5);
      b.add(c, cyl(1.35, 1.35, 0.24, 28), metal, { r: [Math.PI / 2, 0, 0], c: '#ffc531' });
      b.add(c, torus(1.0, 0.1, Math.PI * 2, 24), metal, { p: [0, 0, -0.12], c: '#d99a1e' });
      break;
    }
    case 'lucien': {
      // A hand mirror. All that was saved from the palace.
      const p = held('phone', -6.4, -1.7);
      b.add(p, cyl(2.5, 2.5, 0.5, 30), metal, { r: [Math.PI / 2, 0, 0], s: [1, 1, 1.18], c: '#ffc531' });
      b.add(p, cyl(2.05, 2.05, 0.1, 30), new MeshBasicMaterial({ color: '#cfe2ff' }), { r: [Math.PI / 2, 0, 0], p: [0, 0, -0.27], s: [1, 1, 1.18] });
      b.add(p, rbox(0.7, 4.6, 0.5, 0.25), metal, { p: [0, 4.9, 0], c: '#d99a1e' });
      b.add(p, ball(10), gloss, { p: [0, -3.2, 0], s: 0.5, c: '#5a2a96' });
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

export function buildChair(accent: string, compact = false): Object3D {
  const b = new Builder();
  const root = b.bone('root', null);
  if (compact) {
    const enamel = new MeshStandardMaterial({ vertexColors: true, roughness: 0.37 });
    b.add(root, new RoundedBoxGeometry(28, 8, 23, 1, 2), enamel, { p: [0, 19, 0], c: '#551a26' });
    b.add(root, new RoundedBoxGeometry(28, 32, 5, 1, 2), enamel, { p: [0, 38, 11.5], r: [-0.12,0,0], c: accent });
    for (const side of [-1, 1]) {
      b.add(root, new RoundedBoxGeometry(5, 8, 22, 1, 2), enamel, { p: [side * 13, 25, 0], c: '#551a26' });
      b.add(root, cyl(2, 1.5, 17, 6), enamel, { p: [side * 10, 8.5, -9], c: '#af803c' });
    }
    b.build();
    return root;
  }
  const leather = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.47, clearcoat: 0.32, clearcoatRoughness: 0.3, sheen: 0.4, sheenColor: new Color('#a05040') });
  const brass = new MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.3 });
  const wood = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.35, clearcoat: 0.8 });
  // Seat cushion, tufted backrest, rolled arms, four legs and brass studs.
  b.add(root, rbox(26, 6, 24, 2.5), leather, { p: [0, 20, 0], c: '#551a26' });
  b.add(root, rbox(26, 30, 5, 2.4), leather, { p: [0, 38, 11.5], r: [-0.12, 0, 0], c: '#551a26' });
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
    case 'ruby': {
      // A martini with a ruby in it where the olive should be.
      b.add(root, cyl(0.1, 2.6, 3.2, 28, true), glass, { p: [0, 6.2, 0] });
      b.add(root, cyl(2.2, 0.4, 1.9, 28), new MeshBasicMaterial({ color: '#ffd9c0', transparent: true, opacity: 0.55, depthWrite: false }), { p: [0, 6.2, 0] });
      b.add(root, cyl(0.18, 0.18, 4.4, 10), glass, { p: [0, 2.4, 0] });
      b.add(root, cyl(1.6, 1.6, 0.2, 24), glass, { p: [0, 0.2, 0] });
      b.add(root, cyl(0.06, 0.06, 6.4, 6), metal, { r: [0, 0, 0.7], p: [0.4, 6.4, 0], c: '#f2b93c' });
      b.add(root, cyl(0.2, 0.95, 0.9, 6), gloss, { r: [Math.PI, 0, 0.5], p: [-0.6, 5.9, 0], c: '#ff1f3d' });
      b.add(root, cyl(0.95, 0.6, 0.35, 6), gloss, { r: [Math.PI, 0, 0.5], p: [-0.86, 6.4, 0], c: '#ff5a6a' });
      break;
    }
    case 'brick': {
      // Three gold bars, stacked where everybody can see them.
      for (const [x, y, turn] of [[-1.55, 0.7, 0.06], [1.55, 0.7, -0.05], [0, 2.1, 0.12]]) b.add(root, rbox(2.8, 1.35, 5.4, 0.3), metal, { p: [x, y, 0], r: [0, turn, 0], c: '#ffc531' });
      break;
    }
    case 'vik': {
      // A small machine. It has one lever, two lamps and no manual.
      b.add(root, rbox(6, 3.2, 4.6, 0.5), metal, { p: [0, 1.6, 0], c: '#e8ab3c' });
      b.add(root, rbox(4.6, 1.5, 0.3, 0.1), gloss, { p: [-0.3, 1.8, 2.3], c: '#20142c' });
      for (const s of [-1, 1]) {
        b.add(root, cyl(0.7, 0.8, 0.5, 14), metal, { p: [s * 1.6, 3.4, 0], c: '#a86a22' });
        b.add(root, ball(14), new MeshBasicMaterial({ color: new Color(s < 0 ? '#ff4fa0' : '#7dffd8').multiplyScalar(1.5) }), { p: [s * 1.6, 4.3, 0], s: [0.8, 1.05, 0.8] });
      }
      b.add(root, cyl(0.2, 0.2, 3.4, 8), metal, { r: [0, 0, -0.5], p: [4.1, 3.0, 0], c: '#a86a22' });
      b.add(root, ball(12), gloss, { p: [4.95, 4.6, 0], s: 0.65, c: '#e0288c' });
      break;
    }
    case 'odile': {
      // An hourglass. She has never had to turn it.
      for (const y of [0.3, 6.5]) b.add(root, cyl(1.9, 1.9, 0.6, 24), metal, { p: [0, y, 0], c: '#cfdcf4' });
      for (const a of [0.5, 2.6, 4.7]) b.add(root, cyl(0.14, 0.14, 6, 8), metal, { p: [Math.sin(a) * 1.6, 3.4, Math.cos(a) * 1.6], c: '#9fb0d4' });
      b.add(root, cyl(0.25, 1.35, 2.8, 20, true), glass, { p: [0, 2.0, 0] });
      b.add(root, cyl(1.35, 0.25, 2.8, 20, true), glass, { p: [0, 4.8, 0] });
      b.add(root, cyl(0.15, 1.15, 1.1, 18), gloss, { p: [0, 1.15, 0], c: '#6fa8ff' });
      b.add(root, cyl(0.75, 0.2, 0.9, 18), gloss, { p: [0, 4.2, 0], c: '#6fa8ff' });
      break;
    }
    case 'lucien': {
      // A very small crown on a very small cushion.
      b.add(root, rbox(5.4, 1.4, 5.4, 0.7), gloss, { p: [0, 0.75, 0], c: '#8c1a3c' });
      b.add(root, cyl(1.65, 1.5, 1.1, 24, true), metal, { p: [0, 2.0, 0], c: '#ffc531' });
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        b.add(root, cyl(0.02, 0.5, 1.2, 8), metal, { p: [Math.sin(a) * 1.55, 3.05, Math.cos(a) * 1.55], c: '#ffc531' });
        b.add(root, ball(8), gloss, { p: [Math.sin(a) * 1.55, 3.8, Math.cos(a) * 1.55], s: 0.24, c: k % 2 ? '#c79bff' : '#ff3d5a' });
      }
      break;
    }
    case 'zara': {
      // A model of her aeroplane. The real one is in a tree.
      b.add(root, cyl(0.12, 0.9, 2.2, 10), metal, { p: [0, 1.1, 0], c: '#a86a22' });
      b.add(root, capsule(0.75, 4.6, 12), gloss, { r: [Math.PI / 2, 0, 0], p: [0, 3.0, 0], c: '#ff6f2c' });
      for (const y of [2.55, 4.25]) b.add(root, rbox(8.6, 0.22, 1.5, 0.1), gloss, { p: [0, y, -0.9], c: '#fff1d2' });
      for (const x of [-3.2, 3.2]) b.add(root, cyl(0.07, 0.07, 1.7, 6), metal, { p: [x, 3.4, -0.9], c: '#5a3322' });
      b.add(root, rbox(3.0, 0.2, 1.0, 0.08), gloss, { p: [0, 3.2, 2.9], c: '#fff1d2' });
      b.add(root, rbox(0.2, 1.4, 1.0, 0.08), gloss, { p: [0, 3.9, 2.9], c: '#ff6f2c' });
      b.add(root, rbox(0.3, 3.4, 0.14, 0.05), gloss, { r: [0, 0, 0.7], p: [0, 3.0, -3.3], c: '#5a3322' });
      break;
    }
  }
  b.build();
  return root;
}

