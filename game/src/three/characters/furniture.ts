import {
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  LatheGeometry,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { TokenKind } from '../../engine/types';
import { CAST, type CharId } from './cast';
import { worn } from '../kit';
import { Builder, type Rig } from './rig';

// Things around the players: their chairs, what they keep on the table and what they pull out for a gag.

const ball = (seg = 28) => new SphereGeometry(1, seg, Math.round(seg * 0.7));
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
      const p = held('compass', -5.0, -1.8);
      b.add(p, cyl(2.7, 2.7, 0.7, 28), metal, { r: [Math.PI / 2, 0, 0], c: '#a5803f' });
      b.add(p, cyl(2.25, 2.25, 0.1, 28), new MeshBasicMaterial({ color: new Color('#8effa8').multiplyScalar(1.1) }), { r: [Math.PI / 2, 0, 0], p: [0, 0, -0.38] });
      b.add(p, rbox(0.34, 3.4, 0.1, 0.05), gloss, { r: [0, 0, 0.6], p: [0, 0, -0.5], c: '#8e131c' });
      b.add(p, cyl(2.7, 2.7, 0.35, 28), metal, { r: [Math.PI / 2 - 0.5, 0, 0], p: [0, 4.6, 1.2], c: '#8a6a34' });
      break;
    }
    case 'odile': {
      // Opera glasses on a long silver handle.
      const l = held('lorgnette', -3.6, -1.6);
      b.add(l, cyl(0.13, 0.2, 6.4, 10), metal, { p: [0, -3.2, 0], c: '#b4bac6' });
      for (const s of [-1, 1]) {
        b.add(l, cyl(1.05, 0.85, 1.5, 22), gloss, { r: [Math.PI / 2, 0, 0], p: [s * 1.15, -7.3, 0], c: '#0f1636' });
        b.add(l, torus(1.02, 0.16, Math.PI * 2, 24), metal, { p: [s * 1.15, -7.3, 0.75], c: '#b4bac6' });
        b.add(l, cyl(0.8, 0.8, 0.06, 20), new MeshBasicMaterial({ color: '#bfe6ff' }), { r: [Math.PI / 2, 0, 0], p: [s * 1.15, -7.3, -0.78] });
      }
      break;
    }
    case 'brick': {
      // A coin, to be tested with the gold tooth.
      const c = held('coin', -7.6, -1.5);
      b.add(c, cyl(1.35, 1.35, 0.24, 28), metal, { r: [Math.PI / 2, 0, 0], c: '#d0a050' });
      b.add(c, torus(1.0, 0.1, Math.PI * 2, 24), metal, { p: [0, 0, -0.12], c: '#a87c34' });
      break;
    }
    case 'lucien': {
      // A hand mirror. All that was saved from the palace.
      const p = held('mirror', -6.4, -1.7);
      b.add(p, cyl(2.5, 2.5, 0.5, 30), metal, { r: [Math.PI / 2, 0, 0], s: [1, 1, 1.18], c: '#d0a050' });
      b.add(p, cyl(2.05, 2.05, 0.1, 30), new MeshBasicMaterial({ color: '#cfe2ff' }), { r: [Math.PI / 2, 0, 0], p: [0, 0, -0.27], s: [1, 1, 1.18] });
      b.add(p, rbox(0.7, 4.6, 0.5, 0.25), metal, { p: [0, 4.9, 0], c: '#a87c34' });
      b.add(p, ball(10), gloss, { p: [0, -3.2, 0], s: 0.5, c: '#2a1638' });
      break;
    }
    default:
      break;
  }
  b.build();
}

// ---------------------------------------------------------------------------
// What each character keeps on the table.
// ---------------------------------------------------------------------------

/** The signature prop each character keeps at their place on the table (seat frame, y = table top). */
export function buildPlaceProp(token: TokenKind): Object3D {
  const b = new Builder();
  const root = b.bone('root', null);
  // Glass without a transmission pass (that would render the whole scene again): thin, clear, bright at its edges.
  const glass = new MeshPhysicalMaterial({ color: '#dfe8ea', roughness: 0.03, transparent: true, opacity: 0.16, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.8, side: DoubleSide, depthWrite: false });
  const gloss = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.08 });
  const metal = worn(new MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.28 }), 1, 0.8);
  const cloth = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.95, sheen: 0.8, sheenRoughness: 0.4 });
  const turned = (pts: [number, number][], seg = 40) => new LatheGeometry(pts.map(([r, y]) => new Vector2(r, y)), seg);
  switch (CAST[token].id) {
    case 'ruby': {
      // A velvet tray, a loupe, and what a retired jewel thief considers small change.
      b.add(root, rbox(6.2, 0.5, 4.2, 0.16), gloss, { p: [0, 0.25, 0], c: '#1a0c0a' });
      b.add(root, rbox(5.6, 0.3, 3.6, 0.12), cloth, { p: [0, 0.5, 0], c: '#2a0a2c' });
      for (const [w, d, x, z] of [[6.2, 0.22, 0, 2.05], [6.2, 0.22, 0, -2.05], [0.22, 4.2, 3.05, 0], [0.22, 4.2, -3.05, 0]]) b.add(root, rbox(w, 0.42, d, 0.08), metal, { p: [x, 0.62, z], c: '#c9994c' });
      const cut = (color: string, glow: string) => new MeshPhysicalMaterial({ color, roughness: 0.05, clearcoat: 1, envMapIntensity: 2.2, flatShading: true, emissive: new Color(glow), emissiveIntensity: 0.5 });
      const reds = cut('#9a0818', '#3a0006');
      const greens = cut('#0a6a3c', '#00260f');
      const blues = cut('#1a3aa8', '#040a38');
      const clear = cut('#dfe8f2', '#1a1f26');
      const stone = (m: MeshPhysicalMaterial, x: number, z: number, s: number, turn: number) => {
        b.add(root, new CylinderGeometry(0.42 * s, 0.78 * s, 0.34 * s, 8), m, { p: [x, 0.65 + 0.6 * s, z], r: [0.12, turn, 0.1] });
        b.add(root, new CylinderGeometry(0.78 * s, 0.03, 0.6 * s, 8), m, { p: [x, 0.65 + 0.13 * s, z], r: [0.12, turn, 0.1] });
      };
      stone(reds, -1.9, -0.8, 0.95, 0.3);
      stone(greens, -0.4, -1.0, 0.72, 0.9);
      stone(blues, 0.9, -0.7, 0.8, 0.1);
      stone(clear, -1.3, 0.8, 0.62, 0.5);
      stone(reds, 0.1, 0.5, 0.5, 1.2);
      stone(clear, 2.1, -1.1, 0.5, 0.2);
      b.add(root, turned([[0.62, 0], [0.78, 0.05], [0.72, 0.9], [0.95, 1.25], [0.9, 1.34], [0.55, 1.3], [0.5, 0.1], [0.62, 0]], 28), gloss, { p: [1.75, 0.66, 0.85], c: '#0e0b0a' });
      b.add(root, torus(0.93, 0.05, Math.PI * 2, 28), metal, { r: [Math.PI / 2, 0, 0], p: [1.75, 1.96, 0.85], c: '#c9994c' });
      break;
    }
    case 'brick': {
      // Three gold bars, stacked where everybody can see them.
      const bar = () => {
        const s = new Shape();
        s.moveTo(-1.05, 0).lineTo(1.05, 0).lineTo(0.82, 0.95).lineTo(-0.82, 0.95).closePath();
        return new ExtrudeGeometry(s, { depth: 4.0, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 }).translate(0, 0.08, -2);
      };
      for (const [x, y, turn] of [[-1.25, 0, 0.06], [1.2, 0, -0.05], [0, 1.1, 0.14]]) {
        b.add(root, bar(), metal, { p: [x, y, 0], r: [0, turn, 0], c: '#d0a050' });
        b.add(root, rbox(0.9, 0.04, 1.9, 0.02), metal, { p: [x, y + 1.12, 0], r: [0, turn, 0], c: '#a87c34' });
      }
      break;
    }
    case 'vik': {
      // A small machine. It has one lever, two valves and no manual.
      b.add(root, rbox(5.0, 0.5, 3.8, 0.12), gloss, { p: [0, 0.25, 0], c: '#2a1710' });
      b.add(root, rbox(4.5, 1.9, 3.3, 0.1), metal, { p: [0, 1.45, 0], c: '#a5803f' });
      for (const [x, r] of [[-1.3, 0.55], [0, 0.55], [1.3, 0.55]]) {
        b.add(root, cyl(r, r, 0.08, 24), new MeshStandardMaterial({ color: '#e6dcc4', roughness: 0.6 }), { r: [Math.PI / 2, 0, 0], p: [x, 1.5, 1.67] });
        b.add(root, torus(r, 0.06, Math.PI * 2, 28), metal, { p: [x, 1.5, 1.7], c: '#c9994c' });
        b.add(root, rbox(0.05, 0.42, 0.03, 0.01), gloss, { p: [x, 1.6, 1.73], r: [0, 0, x * 0.6 + 0.4], c: '#6a0c12' });
      }
      for (const s of [-1, 1]) {
        b.add(root, cyl(0.42, 0.46, 0.3, 20), metal, { p: [s * 1.3, 2.5, 0], c: '#7a4a24' });
        b.add(root, turned([[0.38, 0], [0.5, 0.35], [0.5, 1.0], [0.34, 1.4], [0, 1.55]], 24), glass, { p: [s * 1.3, 2.62, 0] });
        b.add(root, cyl(0.035, 0.035, 0.75, 6), new MeshBasicMaterial({ color: new Color('#ff9a4a').multiplyScalar(4) }), { p: [s * 1.3, 3.15, 0] });
      }
      b.add(root, cyl(0.09, 0.09, 2.2, 8), metal, { r: [0, 0, -0.5], p: [2.95, 2.3, 0], c: '#8b9298' });
      b.add(root, ball(14), gloss, { p: [3.5, 3.3, 0], s: 0.34, c: '#6a0c12' });
      break;
    }
    case 'odile': {
      // An hourglass. She has never had to turn it.
      for (const y of [0.22, 6.0]) {
        b.add(root, cyl(1.5, 1.5, 0.34, 36), gloss, { p: [0, y, 0], c: '#17100d' });
        b.add(root, torus(1.42, 0.05, Math.PI * 2, 40), metal, { r: [Math.PI / 2, 0, 0], p: [0, y + (y < 1 ? 0.18 : -0.18), 0], c: '#b4bac6' });
      }
      for (const a of [0.5, 2.6, 4.7]) b.add(root, turned([[0.09, 0], [0.13, 0.4], [0.07, 1.4], [0.11, 2.75], [0.07, 4.1], [0.13, 5.1], [0.09, 5.45]], 12), gloss, { p: [Math.sin(a) * 1.25, 0.38, Math.cos(a) * 1.25], c: '#17100d' });
      b.add(root, turned([[0, 0.42], [0.8, 0.46], [1.05, 0.9], [0.98, 1.6], [0.6, 2.4], [0.13, 3.0], [0.13, 3.15], [0.6, 3.75], [0.98, 4.55], [1.05, 5.2], [0.8, 5.68], [0, 5.72]]), glass);
      b.add(root, turned([[0, 1.55], [0.28, 1.35], [0.72, 1.0], [0.98, 0.82], [0.76, 0.48], [0, 0.44]], 28), new MeshStandardMaterial({ color: '#cdbb96', roughness: 1 }));
      b.add(root, turned([[0, 3.12], [0.55, 3.78], [0.78, 4.2], [0, 4.12]], 28), new MeshStandardMaterial({ color: '#cdbb96', roughness: 1 }));
      break;
    }
    case 'lucien': {
      // A very small crown on a very small cushion.
      b.add(root, rbox(4.8, 1.3, 4.8, 0.62), cloth, { p: [0, 0.65, 0], c: '#3a0a14' });
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.add(root, ball(10), metal, { p: [x * 2.35, 0.62, z * 2.35], s: 0.22, c: '#c9994c' });
      b.add(root, turned([[1.38, 0], [1.44, 0.05], [1.46, 0.45], [1.4, 0.5], [1.34, 0.46], [1.34, 0.05], [1.38, 0]], 48), metal, { p: [0, 1.28, 0], c: '#d0a050' });
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const at: [number, number, number] = [Math.sin(a) * 1.4, 0, Math.cos(a) * 1.4];
        b.add(root, cyl(0.02, 0.26, k % 2 ? 0.55 : 0.85, 6), metal, { p: [at[0], 1.98 + (k % 2 ? 0 : 0.15), at[2]], c: '#d0a050' });
        b.add(root, ball(10), gloss, { p: [at[0], 2.32 + (k % 2 ? 0 : 0.3), at[2]], s: 0.10, c: '#e6dcc8' });
        b.add(root, new OctahedronGeometry(0.13, 0), gloss, { p: [at[0] * 1.05, 1.53, at[2] * 1.05], c: k % 2 ? '#2a1a6a' : '#8e0c1c' });
      }
      break;
    }
    case 'zara': {
      // A model of her aeroplane, wood and doped linen. The real one is in a tree.
      b.add(root, cyl(1.0, 1.1, 0.22, 28), gloss, { p: [0, 0.11, 0], c: '#2a1710' });
      b.add(root, cyl(0.05, 0.08, 1.7, 8), metal, { p: [0, 1.0, 0.2], c: '#c9994c' });
      b.add(root, turned([[0, -2.6], [0.2, -2.5], [0.46, -1.0], [0.5, 0.4], [0.46, 1.1], [0.3, 1.32], [0, 1.4]], 20), gloss, { r: [-Math.PI / 2, 0, 0], p: [0, 2.35, 0], c: '#6e1a12' });
      b.add(root, cyl(0.47, 0.42, 0.3, 20), metal, { r: [Math.PI / 2, 0, 0], p: [0, 2.35, -1.15], c: '#8b9298' });
      for (const [y, z] of [[2.0, -0.45], [3.35, -0.65]]) b.add(root, rbox(6.4, 0.09, 1.05, 0.04), cloth, { p: [0, y, z], c: '#c9bc9a' });
      for (const x of [-2.6, -1.4, 1.4, 2.6]) for (const z of [-0.85, -0.25]) b.add(root, cyl(0.028, 0.028, 1.34, 6), gloss, { p: [x, 2.68, z], r: [0.14, 0, 0], c: '#4a2a18' });
      for (const s of [-1, 1]) b.add(root, cyl(0.010, 0.010, 1.8, 4), metal, { p: [s * 2.0, 2.68, -0.55], r: [0, 0, s * 0.73], c: '#8b9298' });
      b.add(root, rbox(2.1, 0.07, 0.65, 0.03), cloth, { p: [0, 2.45, 2.35], c: '#c9bc9a' });
      b.add(root, rbox(0.07, 0.95, 0.65, 0.03), cloth, { p: [0, 2.9, 2.4], c: '#6e1a12' });
      b.add(root, rbox(0.20, 2.3, 0.05, 0.02), gloss, { r: [0, 0, 0.7], p: [0, 2.35, -1.48], c: '#4a2a18' });
      for (const s of [-1, 1]) {
        b.add(root, cyl(0.03, 0.03, 0.95, 6), metal, { r: [0, 0, s * 0.5], p: [s * 0.45, 1.6, -0.6], c: '#8b9298' });
        b.add(root, torus(0.30, 0.07, Math.PI * 2, 20), gloss, { r: [0, Math.PI / 2, 0], p: [s * 0.70, 1.2, -0.6], c: '#17120f' });
      }
      break;
    }
  }
  b.build();
  return root;
}
