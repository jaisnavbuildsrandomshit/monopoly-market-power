import {
  BoxGeometry,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Material,
  Matrix4,
  Mesh,
  Object3D,
  Quaternion,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FinishId, Look } from '../cosmetics/types';
import type { TokenKind } from '../engine/types';
import { finishMaterials, type PieceMats } from './skins';

// Six original, procedural miniatures: heavy, bevelled, engraved, standing on a turned base with a felt
// underside and an enamel ring in the player's colour. Every static part is merged by material, so a
// whole piece is a handful of draw calls.

const lathe = (pts: [number, number][], segments = 72) => new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), segments);

/** Collects parts, bakes their transforms and merges them per material. */
class Parts {
  private by = new Map<Material, BufferGeometry[]>();
  private m = new Matrix4();
  private q = new Quaternion();

  add(geo: BufferGeometry, mat: Material, x = 0, y = 0, z = 0, rot: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1], flat = false) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    this.m.compose(new Vector3(x, y, z), this.q.setFromEuler(new Euler(rot[0], rot[1], rot[2])), new Vector3(scale[0], scale[1], scale[2]));
    g.applyMatrix4(this.m);
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    if (flat) g.computeVertexNormals();
    (this.by.get(mat) ?? this.by.set(mat, []).get(mat)!).push(g);
    return this;
  }

  build(into: Group) {
    for (const [mat, list] of this.by) {
      const merged = mergeGeometries(list, false);
      if (!merged) continue;
      const mesh = new Mesh(merged, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      into.add(mesh);
    }
  }
}

const HALF_PI = Math.PI / 2;
const flatX: [number, number, number] = [HALF_PI, 0, 0];

/** A ring lying flat (a torus turned onto its side). */
function ring(p: Parts, mat: Material, r: number, tube: number, y: number, x = 0, z = 0, seg = 64) {
  p.add(new TorusGeometry(r, tube, 10, seg), mat, x, y, z, flatX);
}

/** Small round studs evenly round a ring, like rivets. */
function studs(p: Parts, mat: Material, r: number, y: number, n: number, size: number) {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    p.add(new SphereGeometry(size, 10, 8), mat, Math.cos(a) * r, y, Math.sin(a) * r);
  }
}

interface Ctx {
  p: Parts;
  m: PieceMats;
  classic: boolean;
}

function rocket({ p, m }: Ctx) {
  // Fuselage with a rounded shoulder, a collar at the foot and an ogive nose.
  p.add(lathe([[0, 0.14], [0.17, 0.14], [0.235, 0.2], [0.265, 0.34], [0.265, 0.66], [0.24, 0.8], [0.19, 0.9], [0.11, 0.98], [0, 1.0]]), m.body);
  p.add(lathe([[0, 0.8], [0.24, 0.8], [0.19, 0.9], [0.11, 0.98], [0.05, 1.06], [0.014, 1.12], [0, 1.14]]), m.accent);
  p.add(new SphereGeometry(0.03, 16, 12), m.trim, 0, 1.135, 0);
  // Nozzle with a deep bell and a dark inside.
  p.add(lathe([[0.11, 0.2], [0.14, 0.1], [0.19, 0.0], [0.2, 0.0], [0.2, 0.012], [0.16, 0.12], [0.13, 0.2]]), m.trim);
  p.add(lathe([[0.0, 0.18], [0.12, 0.18], [0.17, 0.03], [0.0, 0.03]]), m.dark);
  // Raised and engraved bands: chrome rings with rivets, and panel lines cut into the paint.
  for (const [y, r] of [[0.3, 0.268], [0.52, 0.268], [0.72, 0.254]] as const) {
    ring(p, m.trim, r, 0.013, y);
    studs(p, m.trim, r + 0.004, y + 0.03, 18, 0.0075);
    ring(p, m.dark, r - 0.002, 0.0045, y - 0.03);
  }
  p.add(lathe([[0.262, 0.545], [0.272, 0.55], [0.272, 0.7], [0.262, 0.705]], 72), m.accent);
  // Portholes: a chrome bezel, a dark seat and a domed glass.
  for (const [y, s] of [[0.62, 1], [0.425, 0.8]] as const) {
    p.add(new TorusGeometry(0.1 * s, 0.021, 12, 40), m.trim, 0, y, 0.255);
    p.add(new CylinderGeometry(0.098 * s, 0.098 * s, 0.03, 32), m.dark, 0, y, 0.255, flatX);
    p.add(new SphereGeometry(0.085 * s, 28, 18), m.glass, 0, y, 0.245, [0, 0, 0], [1, 1, 0.45]);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      p.add(new SphereGeometry(0.0085, 8, 6), m.trim, Math.cos(a) * 0.121 * s, y + Math.sin(a) * 0.121 * s, 0.262);
    }
  }
  // Side thrusters with glass lenses.
  for (const a of [Math.PI * 0.62, -Math.PI * 0.62]) {
    const x = Math.sin(a) * 0.255;
    const z = Math.cos(a) * 0.255;
    p.add(new CylinderGeometry(0.045, 0.05, 0.12, 20), m.trim, x, 0.4, z, [0, 0, 0], [1, 1, 1]);
    p.add(new SphereGeometry(0.04, 16, 12), m.glass, x * 1.1, 0.4, z * 1.1);
  }
  // Three swept fins, bevelled all round.
  const fin = new Shape();
  fin.moveTo(0, 0);
  fin.lineTo(0.2, -0.1);
  fin.quadraticCurveTo(0.23, 0.06, 0.17, 0.12);
  fin.lineTo(0, 0.34);
  fin.closePath();
  const finGeo = new ExtrudeGeometry(fin, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 4, curveSegments: 8 });
  finGeo.translate(0.22, 0.2, -0.015);
  for (let k = 0; k < 3; k++) p.add(finGeo, m.accent, 0, 0, 0, [0, (k * Math.PI * 2) / 3 + Math.PI / 6, 0]);
}

function diamond({ p, m, classic }: Ctx) {
  const setting = classic ? m.gold : m.trim;
  // Brilliant cut: eight facets on the crown and pavilion, a thin girdle and a flat table.
  p.add(lathe([[0, 0.2], [0.14, 0.32], [0.3, 0.5], [0.44, 0.64], [0.45, 0.67], [0.44, 0.7], [0.36, 0.8], [0.22, 0.92], [0, 0.94]], 8), m.glass, 0, 0.0, 0, [0, Math.PI / 8, 0], [1, 1, 1], true);
  // Gold setting: a turned cup, a collar and six claws that hold the girdle.
  p.add(lathe([[0, 0.0], [0.07, 0.0], [0.09, 0.06], [0.07, 0.14], [0.14, 0.24], [0.2, 0.28], [0.17, 0.3], [0, 0.3]]), setting);
  ring(p, setting, 0.2, 0.026, 0.28);
  ring(p, m.dark, 0.2, 0.006, 0.255);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
    const claw = new CylinderGeometry(0.02, 0.028, 0.5, 10);
    p.add(claw, setting, Math.cos(a) * 0.35, 0.5, Math.sin(a) * 0.35, [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]);
    p.add(new SphereGeometry(0.036, 12, 10), setting, Math.cos(a) * 0.445, 0.72, Math.sin(a) * 0.445);
  }
}

function bars({ p, m, classic }: Ctx) {
  const ingot = classic ? m.gold : m.body;
  const stamp = classic ? m.trim : m.gold;
  const s = new Shape();
  s.moveTo(-0.21, 0);
  s.lineTo(0.21, 0);
  s.lineTo(0.15, 0.17);
  s.lineTo(-0.15, 0.17);
  s.closePath();
  const bar = new ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: true, bevelSize: 0.022, bevelThickness: 0.022, bevelSegments: 4 });
  bar.translate(0, 0, -0.25);
  const bars: [number, number, number, number][] = [
    [-0.22, 0.06, 0.0, 0],
    [0.22, 0.06, 0.0, 0],
    [0, 0.268, 0, 0.1],
    [-0.45, 0.06, 0.03, -0.1],
  ];
  for (const [x, y, z, ry] of bars) {
    p.add(bar, ingot, x, y, z, [0, ry, 0]);
    // The hallmark: a recessed plate, a ring and engraved lines.
    if (x > -0.4) {
      p.add(new BoxGeometry(0.17, 0.008, 0.24), m.dark, x, y + 0.2, z, [0, ry, 0]);
      p.add(new TorusGeometry(0.045, 0.006, 6, 32), stamp, x, y + 0.208, z, [HALF_PI, 0, ry]);
      for (const dz of [-0.09, 0.09]) p.add(new BoxGeometry(0.1, 0.004, 0.008), stamp, x, y + 0.206, z + dz, [0, ry, 0]);
    }
  }
  // Loose coins at the foot, each with a milled rim.
  const coin = lathe([[0, 0.0], [0.05, 0.0], [0.056, 0.005], [0.056, 0.012], [0.05, 0.017], [0, 0.017]], 28);
  for (let k = 0; k < 7; k++) {
    const a = k * 0.95 + 0.3;
    p.add(coin, classic ? m.gold : m.trim, Math.cos(a) * 0.5, 0.012 + (k % 3) * 0.02, Math.sin(a) * 0.4, [0.08 * k, k, 0.05 * k]);
  }
  p.add(lathe([[0, 0.0], [0.06, 0.0], [0.066, 0.01], [0.066, 0.02], [0.06, 0.03], [0, 0.03]], 28), m.accent, 0.02, 0.5, 0.1, [0.25, 0, 0]);
}

function gear({ p, m, classic }: Ctx) {
  const main = classic ? m.trim : m.body;
  const teeth = 12;
  const ro = 0.44;
  const ri = 0.35;
  const s = new Shape();
  for (let k = 0; k < teeth * 2; k++) {
    const a0 = (k / (teeth * 2)) * Math.PI * 2;
    const a1 = ((k + 1) / (teeth * 2)) * Math.PI * 2;
    const r = k % 2 === 0 ? ro : ri;
    const w = k % 2 === 0 ? 0.045 : 0.01;
    const p0 = [Math.cos(a0 + w) * r, Math.sin(a0 + w) * r];
    const p1 = [Math.cos(a1 - w) * r, Math.sin(a1 - w) * r];
    if (k === 0) s.moveTo(p0[0], p0[1]);
    else s.lineTo(p0[0], p0[1]);
    s.lineTo(p1[0], p1[1]);
  }
  s.closePath();
  // Five round windows between the hub and the rim leave real spokes.
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    const hole = new Shape();
    hole.absarc(Math.cos(a) * 0.235, Math.sin(a) * 0.235, 0.062, 0, Math.PI * 2, true);
    s.holes.push(hole);
  }
  const hub = new Shape();
  hub.absarc(0, 0, 0.1, 0, Math.PI * 2, true);
  s.holes.push(hub);
  const geo = new ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelSize: 0.016, bevelThickness: 0.02, bevelSegments: 3, curveSegments: 20 });
  geo.translate(0, 0, -0.05);
  p.add(geo, main, 0, 0.58, 0);
  // Hub boss with a bolt in the middle, engraved rim ring, and bolts round the web.
  p.add(lathe([[0, -0.11], [0.1, -0.11], [0.12, -0.08], [0.12, 0.08], [0.1, 0.11], [0, 0.11]], 40), m.accent, 0, 0.58, 0, flatX);
  p.add(new CylinderGeometry(0.05, 0.05, 0.24, 6), m.dark, 0, 0.58, 0, flatX);
  for (const z of [0.112, -0.112]) p.add(new TorusGeometry(0.075, 0.01, 8, 24), m.trim, 0, 0.58, z);
  for (let k = 0; k < 10; k++) {
    const a = ((k + 0.5) / 10) * Math.PI * 2;
    for (const z of [0.075, -0.075]) p.add(new CylinderGeometry(0.014, 0.014, 0.016, 6), m.dark, Math.cos(a) * 0.385, 0.58 + Math.sin(a) * 0.385, z, flatX);
  }
  // A strong stand: a two-legged yoke with a bearing at each side of the axle.
  for (const z of [0.15, -0.15]) {
    p.add(new BoxGeometry(0.07, 0.4, 0.045), m.trim, 0, 0.3, z);
    p.add(new CylinderGeometry(0.055, 0.055, 0.05, 24), m.trim, 0, 0.58, z, flatX);
    p.add(new SphereGeometry(0.04, 12, 10), m.dark, 0, 0.58, z * 1.15);
  }
  p.add(lathe([[0, 0.0], [0.16, 0.0], [0.2, 0.04], [0.16, 0.1], [0.09, 0.14], [0, 0.14]], 40), m.trim);
  p.add(new BoxGeometry(0.34, 0.08, 0.34), m.trim, 0, 0.13, 0, [0, 0, 0]);
}

function piggy({ p, m, classic }: Ctx) {
  const skin = classic ? m.accent : m.body;
  p.add(new SphereGeometry(0.33, 56, 40), skin, 0, 0.48, 0, [0, 0, 0], [0.98, 0.92, 1.24]);
  // Snout: a bevelled disc with two nostrils.
  p.add(lathe([[0, 0], [0.105, 0], [0.12, 0.012], [0.12, 0.06], [0.105, 0.075], [0, 0.075]], 32), skin, 0, 0.47, 0.4, flatX);
  for (const dx of [-0.04, 0.04]) p.add(new SphereGeometry(0.018, 10, 8), m.dark, dx, 0.47, 0.478, [0, 0, 0], [0.8, 1.2, 0.5]);
  // Eyes, with a bright catch-light.
  for (const dx of [-0.145, 0.145]) {
    p.add(new SphereGeometry(0.03, 14, 10), m.dark, dx, 0.58, 0.32, [0, 0, 0], [1, 1, 0.6]);
    p.add(new SphereGeometry(0.009, 8, 6), m.trim, dx * 1.04, 0.592, 0.345);
  }
  // Pointed ears, folded forward.
  for (const dx of [-0.17, 0.17]) p.add(new ConeGeometry(0.085, 0.15, 16), skin, dx, 0.77, 0.12, [0.25, 0, dx > 0 ? -0.45 : 0.45]);
  // Four short legs with dark trotters.
  for (const [dx, dz] of [[-0.17, 0.22], [0.17, 0.22], [-0.17, -0.2], [0.17, -0.2]]) {
    p.add(lathe([[0, 0.0], [0.06, 0.0], [0.07, 0.02], [0.07, 0.2], [0.05, 0.24], [0, 0.24]], 20), skin, dx, 0.08, dz);
    p.add(lathe([[0, 0], [0.065, 0], [0.068, 0.02], [0.062, 0.04], [0, 0.04]], 20), m.dark, dx, 0.01, dz);
  }
  // Curly tail.
  p.add(new TorusGeometry(0.05, 0.014, 8, 20, Math.PI * 1.6), skin, 0, 0.55, -0.43, [0, HALF_PI, 0.3]);
  // Coin slot, a rim round it, and a coin dropping in.
  p.add(new BoxGeometry(0.05, 0.012, 0.19), m.dark, 0, 0.78, -0.02);
  p.add(new BoxGeometry(0.08, 0.008, 0.22), m.trim, 0, 0.77, -0.02);
  p.add(lathe([[0, -0.012], [0.1, -0.012], [0.106, -0.006], [0.106, 0.006], [0.1, 0.012], [0, 0.012]], 40), classic ? m.gold : m.trim, 0, 0.9, -0.03, [0.22, 0, HALF_PI]);
  // A painted band in the player's colour on the flank.
  p.add(new TorusGeometry(0.255, 0.012, 8, 56), m.accent, 0, 0.46, 0.02, [0, HALF_PI, 0], [1.25, 0.9, 1]);
}

function crown({ p, m, classic }: Ctx) {
  const metal = classic ? m.gold : m.body;
  // Turned band with a rolled rim top and bottom.
  p.add(lathe([[0.3, 0.1], [0.325, 0.1], [0.345, 0.14], [0.35, 0.26], [0.345, 0.38], [0.33, 0.42], [0.3, 0.42], [0.285, 0.38], [0.29, 0.14]], 72), metal);
  ring(p, metal, 0.335, 0.024, 0.12);
  ring(p, metal, 0.335, 0.024, 0.41);
  ring(p, m.dark, 0.346, 0.005, 0.18);
  ring(p, m.dark, 0.346, 0.005, 0.34);
  // Velvet lining showing at the top.
  p.add(lathe([[0, 0.3], [0.29, 0.3], [0.3, 0.4], [0.26, 0.52], [0.15, 0.62], [0, 0.65]], 56), m.accent);
  // Eight points, tall and short, each with a pearl.
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const x = Math.cos(a) * 0.335;
    const z = Math.sin(a) * 0.335;
    const tall = k % 2 === 0;
    p.add(new ConeGeometry(tall ? 0.075 : 0.055, tall ? 0.26 : 0.16, 4), metal, x, tall ? 0.55 : 0.5, z, [0, -a + Math.PI / 4, 0]);
    p.add(new SphereGeometry(tall ? 0.042 : 0.03, 16, 12), m.glow, x * 1.02, tall ? 0.7 : 0.6, z * 1.02);
  }
  // Jewels set round the band: glass between small metal studs.
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * Math.PI * 2;
    p.add(new SphereGeometry(0.044, 16, 12), m.glass, Math.cos(a) * 0.352, 0.26, Math.sin(a) * 0.352, [0, 0, 0], [1, 1, 0.55]);
    p.add(new TorusGeometry(0.05, 0.008, 8, 20), classic ? m.trim : m.gold, Math.cos(a) * 0.35, 0.26, Math.sin(a) * 0.35, [0, HALF_PI - a, 0]);
  }
  // Two arches meet at an orb carrying a small cross.
  for (const r of [0, HALF_PI]) p.add(new TorusGeometry(0.3, 0.02, 10, 40, Math.PI), metal, 0, 0.5, 0, [0, r, 0], [1, 0.42, 1]);
  p.add(new SphereGeometry(0.055, 24, 16), metal, 0, 0.71, 0);
  p.add(new BoxGeometry(0.024, 0.13, 0.024), metal, 0, 0.82, 0);
  p.add(new BoxGeometry(0.09, 0.024, 0.024), metal, 0, 0.84, 0);
}

const BUILDERS: Record<TokenKind, (c: Ctx) => void> = { rocket, diamond, bars, gear, piggy, crown };

/** A hook for the miniature of the player's character (set by the scene that owns the characters). */
export type MiniFactory = (token: TokenKind, color: string, look: Look) => Object3D | null;
let miniFactory: MiniFactory | null = null;
export function registerMini(f: MiniFactory | null) {
  miniFactory = f;
}

const BASE_TOP = 0.092;

/** The turned base: lacquer, a bead of trim, a felt underside and an engraved ring in the player's colour. */
function base(g: Group, m: PieceMats) {
  const p = new Parts();
  p.add(lathe([[0, 0.014], [0.39, 0.014], [0.425, 0.03], [0.448, 0.055], [0.446, 0.078], [0.428, 0.09], [0.4, 0.094], [0.345, 0.094], [0.335, 0.088], [0.335, BASE_TOP - 0.004], [0.385, BASE_TOP], [0, BASE_TOP]], 96), m.dark);
  p.add(new TorusGeometry(0.4, 0.007, 8, 96), m.trim, 0, BASE_TOP + 0.002, 0, flatX);
  p.add(new TorusGeometry(0.447, 0.006, 8, 96), m.trim, 0, 0.056, 0, flatX);
  p.add(new CylinderGeometry(0.385, 0.385, 0.016, 64), m.felt, 0, 0.007, 0);
  p.build(g);
  // The enamel ring sits in a groove in the top face (its own mesh: it lights up on the player's turn).
  const r = new Mesh(new TorusGeometry(0.368, 0.021, 14, 128), m.glow);
  r.rotation.x = HALF_PI;
  r.position.y = BASE_TOP - 0.004;
  r.name = 'ring';
  r.receiveShadow = true;
  g.add(r);
}

/** A board piece in a finish. `look` lets a `mini` piece ask the registered factory for a bust of the character. */
export function makePiece(kind: TokenKind, color: string, finish: FinishId = 'classic', look?: Look): Group {
  const g = new Group();
  const m = finishMaterials(finish, color);
  const model = new Group();
  model.name = 'model';
  model.position.y = BASE_TOP - 0.004;
  const mini = look && look.piece === 'mini' && miniFactory ? miniFactory(kind, color, look) : null;
  if (mini) model.add(mini);
  else {
    const p = new Parts();
    BUILDERS[kind]({ p, m, classic: finish === 'classic' });
    p.build(model);
  }
  g.add(model);
  base(g, m);
  return g;
}

export function makeToken(kind: TokenKind, color: string): Group {
  return makePiece(kind, color, 'classic');
}

export const TOKEN_KINDS: TokenKind[] = ['rocket', 'diamond', 'bars', 'gear', 'piggy', 'crown'];
export const TOKEN_LABEL: Record<TokenKind, string> = {
  rocket: 'Rocket',
  diamond: 'Diamond',
  bars: 'Gold bars',
  gear: 'Gear',
  piggy: 'Piggy bank',
  crown: 'Crown',
};
