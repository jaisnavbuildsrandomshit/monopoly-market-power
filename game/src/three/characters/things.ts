import { BoxGeometry, type BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, LatheGeometry, type Material, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, OctahedronGeometry, PlaneGeometry, Quaternion, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { worn } from '../kit';
import { noteMaterial } from '../Money';
import type { CharId } from './cast';
import { Builder, type Rig } from './rig';

// What each person drinks and what their hands play with. A drink stands on the table until somebody picks it up;
// then the one on the table is hidden and the one in the hand is shown, at exactly the same place.
//
// Models stand upright with their foot at the origin. In a hand's own space the fingers point along −y, the palm
// faces −z and, for a right hand, +x is the thumb's side (which is up while a glass is held).

type V3 = [number, number, number];
type Add = { p?: V3; r?: V3; s?: V3 | number; c?: string };

const turned = (pts: [number, number][], seg = 36) => new LatheGeometry(pts.map(([r, y]) => new Vector2(r, y)), seg);
const cyl = (rt: number, rb: number, h: number, seg = 24) => new CylinderGeometry(rt, rb, h, seg);
const ball = (seg = 20) => new SphereGeometry(1, seg, Math.round(seg * 0.7));
const torus = (R: number, r: number, arc = Math.PI * 2, seg = 36, sides = 10) => new TorusGeometry(R, r, sides, seg, arc);
const tube = (pts: V3[], r: number, seg = 24) => new TubeGeometry(new CatmullRomCurve3(pts.map((p) => new Vector3(...p))), seg, r, 8);

let shared: ReturnType<typeof makeMats> | null = null;
function makeMats() {
  return {
    // Thin glass without a transmission pass (that would draw the whole scene again): clear, bright at its edges.
    glass: new MeshPhysicalMaterial({ color: '#dfe8ea', roughness: 0.03, transparent: true, opacity: 0.17, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.8, side: DoubleSide, depthWrite: false }),
    liquid: new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02 }),
    gloss: new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.08 }),
    dull: new MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }),
    metal: worn(new MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.3 }), 1, 0.8),
    china: new MeshPhysicalMaterial({ color: '#e4ddd0', roughness: 0.25, clearcoat: 0.7, clearcoatRoughness: 0.05 }),
    lens: new MeshPhysicalMaterial({ color: '#1a1512', roughness: 0.05, clearcoat: 1, metalness: 0.3, transparent: true, opacity: 0.86, side: DoubleSide }),
    gem: new MeshPhysicalMaterial({ color: '#8c0716', roughness: 0.03, clearcoat: 1, envMapIntensity: 3, flatShading: true, emissive: new Color('#3a0006'), emissiveIntensity: 0.7 }),
  };
}
const mats = () => (shared ??= makeMats());

/** Builds one thing: a list of shapes and what they are made of. */
function made(f: (put: (g: BufferGeometry, m: Material, o?: Add) => void, m: ReturnType<typeof makeMats>) => void): Object3D {
  const b = new Builder();
  const root = b.bone('root', null);
  f((g, m, o) => void b.add(root, g, m, o), mats());
  b.build();
  return root;
}

// ---------------------------------------------------------------------------
// Drinks.
// ---------------------------------------------------------------------------

const mug = () =>
  made((put, m) => {
    // Enamel, chipped, from an airfield canteen that no longer exists.
    put(turned([[0, 0.08], [1.32, 0.0], [1.44, 0.08], [1.46, 0.3], [1.46, 2.74], [1.52, 2.84], [1.46, 2.9], [1.38, 2.84], [1.36, 0.34], [0, 0.26]]), m.gloss, { c: '#1f4a4c' });
    put(torus(1.46, 0.055, Math.PI * 2, 40, 8), m.metal, { r: [Math.PI / 2, 0, 0], p: [0, 2.87, 0], c: '#8b9298' });
    put(turned([[1.355, 0.36], [1.365, 2.78]]), m.gloss, { c: '#d8d2c4' });
    put(torus(0.72, 0.13, Math.PI * 1.05, 20, 8), m.gloss, { r: [0, 0, -Math.PI * 0.52], p: [1.44, 1.52, 0], c: '#1f4a4c' });
    put(cyl(1.35, 1.35, 0.02, 32), m.liquid, { p: [0, 2.3, 0], c: '#1a0c06' });
    for (const [a, y] of [[0.4, 2.6], [2.9, 0.3], [4.4, 1.7]]) put(new BoxGeometry(0.2, 0.13, 0.03), m.dull, { p: [Math.sin(a) * 1.465, y, Math.cos(a) * 1.465], r: [0, a, 0.5], c: '#15100e' });
  });

const martini = () =>
  made((put, m) => {
    // With a ruby in it where the olive should be.
    put(turned([[0, 0.06], [1.45, 0.02], [1.5, 0.06], [1.1, 0.14], [0.2, 0.28], [0.09, 0.6], [0.08, 3.6], [0.12, 3.8], [2.2, 6.0], [2.17, 6.02], [0.1, 3.95]]), m.glass);
    put(turned([[0, 3.95], [1.62, 5.5], [0, 5.5]]), new MeshPhysicalMaterial({ color: '#efe2c4', transparent: true, opacity: 0.35, roughness: 0.02, clearcoat: 1, depthWrite: false }));
    put(cyl(0.035, 0.035, 3.6, 6), m.metal, { r: [0, 0, 0.82], p: [0.1, 5.05, 0], c: '#c9994c' });
    put(new OctahedronGeometry(0.4, 0), m.gem, { r: [0.3, 0.4, 0.8], p: [-0.66, 4.65, 0] });
  });

const tumbler = () =>
  made((put, m) => {
    // Three fingers of the good stuff over one large cube.
    put(turned([[0, 0.02], [1.35, 0.0], [1.5, 0.1], [1.58, 3.3], [1.52, 3.34], [1.44, 3.26], [1.38, 0.62], [0, 0.55]]), m.glass);
    put(turned([[0, 0.56], [1.36, 0.62], [1.40, 1.85], [0, 1.85]]), new MeshPhysicalMaterial({ color: '#a04a0a', transparent: true, opacity: 0.72, roughness: 0.03, clearcoat: 1, emissive: new Color('#5a2002'), emissiveIntensity: 0.35, depthWrite: false }));
    put(new RoundedBoxGeometry(1.35, 1.35, 1.35, 2, 0.2), new MeshPhysicalMaterial({ color: '#e6eef0', transparent: true, opacity: 0.4, roughness: 0.12, clearcoat: 1, envMapIntensity: 1.6, depthWrite: false }), { r: [0.2, 0.6, 0.12], p: [0.1, 1.55, -0.05] });
  });

const beaker = () =>
  made((put, m) => {
    // Coffee, probably. It came out of the machine at 80 degrees and has a scale up the side to prove it.
    put(turned([[0, 0.03], [1.25, 0.0], [1.4, 0.12], [1.42, 3.5], [1.56, 3.68], [1.5, 3.7], [1.36, 3.5], [1.34, 0.2], [0, 0.14]]), m.glass);
    put(turned([[0, 0.16], [1.32, 0.2], [1.33, 2.2], [0, 2.2]]), m.liquid, { c: '#1d0d06' });
    const ink = new MeshBasicMaterial({ color: '#cfc8b8' });
    for (let k = 0; k < 7; k++) put(new BoxGeometry(k % 2 ? 0.3 : 0.5, 0.035, 0.01), ink, { p: [-0.12 + (k % 2 ? 0.1 : 0), 0.6 + k * 0.4, 1.425] });
  });

const CUP: [number, number][] = [[0, 0], [0.62, 0], [0.7, 0.05], [0.76, 0.22], [0.98, 0.8], [1.18, 1.5], [1.27, 1.86], [1.3, 1.98], [1.26, 2.02], [1.21, 1.94], [1.12, 1.52], [0.92, 0.86], [0.7, 0.36], [0, 0.3]];
const teacup = () =>
  made((put, m) => {
    put(turned(CUP, 28), m.china);
    put(torus(0.4, 0.09, Math.PI * 1.25, 18, 8), m.china, { r: [0, 0, -Math.PI * 0.62], p: [1.2, 1.2, 0] });
    put(torus(1.26, 0.03, Math.PI * 2, 40, 6), m.metal, { r: [Math.PI / 2, 0, 0], p: [0, 2.0, 0], c: '#c9994c' });
    put(cyl(1.15, 1.15, 0.02, 28), m.liquid, { p: [0, 1.62, 0], c: '#6a2c0a' });
  });
const saucer = () =>
  made((put, m) => {
    put(turned([[0, 0], [1.3, 0], [1.45, 0.04], [2.05, 0.18], [2.3, 0.3], [2.36, 0.36], [2.3, 0.38], [2.02, 0.27], [1.45, 0.15], [1.02, 0.17], [0, 0.16]], 32), m.china);
    put(torus(2.2, 0.03, Math.PI * 2, 48, 6), m.metal, { r: [Math.PI / 2, 0, 0], p: [0, 0.35, 0], c: '#c9994c' });
    put(new RoundedBoxGeometry(0.16, 0.06, 2.2, 1, 0.03), m.metal, { p: [1.55, 0.36, 0.3], r: [0.03, 0.35, 0], c: '#b4bac6' });
    put(ball(12), m.metal, { p: [1.93, 0.38, 1.3], s: [0.3, 0.07, 0.42], c: '#b4bac6' });
  });

const goblet = () =>
  made((put, m) => {
    // A red from the year they lost the palace.
    put(turned([[0, 0.08], [1.4, 0.02], [1.46, 0.08], [0.9, 0.2], [0.16, 0.4], [0.1, 0.8], [0.1, 2.7], [0.2, 2.95], [1.0, 3.5], [1.45, 4.5], [1.42, 5.6], [1.22, 6.5], [1.18, 6.5], [1.37, 5.6], [1.4, 4.5], [0.95, 3.56], [0, 3.1]]), m.glass);
    put(turned([[0, 3.12], [0.93, 3.6], [1.36, 4.45], [1.37, 4.75], [0, 4.75]]), m.liquid, { c: '#3a0410' });
  });

// ---------------------------------------------------------------------------
// Things to play with. These are held, so they are built round the point they are held by.
// ---------------------------------------------------------------------------

const aviators = () =>
  made((put, m) => {
    // Held by the end of one arm: that is the origin. The rest hangs off along +y, lenses last.
    const gold = '#c9a050';
    const rim = (s: number) => {
      const o = new Shape();
      o.moveTo(-1.35, 0.55).bezierCurveTo(-0.9, 0.95, 0.9, 0.95, 1.35, 0.55).bezierCurveTo(1.5, -0.4, 0.7, -1.35, -0.15, -1.3).bezierCurveTo(-1.1, -1.25, -1.5, -0.4, -1.35, 0.55);
      const line = o.getPoints(20).map((p) => new Vector3(p.x * s, p.y, 0));
      return { lens: new ExtrudeGeometry(o, { depth: 0.04, bevelEnabled: false, curveSegments: 16 }), line };
    };
    const at = 6.4; // the hinge
    for (const s of [1, -1]) {
      const { lens, line } = rim(s);
      const x = -1.8 - (s > 0 ? 0 : 3.4);
      put(s > 0 ? lens : lens.scale(-1, 1, 1), m.lens, { r: [-Math.PI / 2, 0, 0], p: [x, at, 0.2] });
      put(new TubeGeometry(new CatmullRomCurve3(line, true), 44, 0.07, 6, true), m.metal, { r: [-Math.PI / 2, 0, 0], p: [x, at, 0.2], c: gold });
    }
    for (const z of [-0.35, 0.05]) put(cyl(0.055, 0.055, 1.1, 6), m.metal, { r: [0, 0, Math.PI / 2], p: [-3.5, at, z], c: gold });
    put(tube([[0.05, 0, 0.7], [0, 0.6, 0.15], [0, 3, 0], [-0.1, at, 0]], 0.065), m.metal, { c: gold });
    put(tube([[0.05, -0.1, 0.8], [0, 0.5, 0.25], [0, 1.2, 0.05]], 0.13, 10), m.gloss, { c: '#17100d' });
    // The other arm is folded in behind the lenses.
    put(tube([[-6.9, at - 0.1, 0], [-6.7, at - 0.4, 0.1], [-3.4, at - 0.55, 0.2], [-1.6, at - 0.5, 0.6]], 0.065), m.metal, { c: gold });
  });

const stone = () =>
  made((put, m) => {
    put(new CylinderGeometry(0.42, 0.78, 0.34, 8), m.gem, { p: [0, 0.17, 0] });
    put(new CylinderGeometry(0.78, 0.02, 0.72, 8), m.gem, { p: [0, -0.36, 0] });
  });

const coin = () =>
  made((put, m) => {
    put(cyl(1.15, 1.15, 0.18, 36), m.metal, { c: '#d0a050' });
    for (const s of [-1, 1]) {
      put(torus(1.0, 0.06, Math.PI * 2, 32, 6), m.metal, { r: [Math.PI / 2, 0, 0], p: [0, s * 0.09, 0], c: '#a87c34' });
      put(new RoundedBoxGeometry(0.62, 0.05, 0.3, 1, 0.02), m.metal, { p: [0, s * 0.1, 0.1], c: '#a87c34' });
      put(new RoundedBoxGeometry(0.42, 0.05, 0.26, 1, 0.02), m.metal, { p: [0, s * 0.1, -0.24], c: '#a87c34' });
    }
  });

const pencil = () =>
  made((put, m) => {
    // Six-sided, yellow, chewed. The middle is the origin, the point is at −y.
    put(new CylinderGeometry(0.19, 0.19, 5.6, 6), m.gloss, { p: [0, 0.4, 0], c: '#b98a1c' });
    put(new CylinderGeometry(0.185, 0.05, 0.72, 6), m.dull, { p: [0, -2.76, 0], c: '#c9a06a' });
    put(new CylinderGeometry(0.05, 0.004, 0.2, 6), m.gloss, { p: [0, -3.21, 0], c: '#17120f' });
    put(cyl(0.2, 0.2, 0.42, 12), m.metal, { p: [0, 3.35, 0], c: '#8b9298' });
    put(cyl(0.19, 0.2, 0.36, 12), m.dull, { p: [0, 3.72, 0], c: '#a4544a' });
  });

const watch = () =>
  made((put, m) => {
    // A silver pocket watch. The case lies in the palm, face to the ceiling; +y is up through the glass.
    put(turned([[0, -0.32], [1.0, -0.28], [1.32, 0.0], [1.3, 0.2], [1.16, 0.26]], 36), m.metal, { c: '#b4bac6' });
    put(cyl(1.16, 1.16, 0.04, 36), m.dull, { p: [0, 0.2, 0], c: '#e6dfcd' });
    for (let k = 0; k < 12; k++) put(new BoxGeometry(0.06, 0.02, k % 3 ? 0.14 : 0.26), m.dull, { r: [0, (k / 12) * Math.PI * 2, 0], p: [Math.sin((k / 12) * Math.PI * 2) * 0.94, 0.23, Math.cos((k / 12) * Math.PI * 2) * 0.94], c: '#17120f' });
    put(new BoxGeometry(0.07, 0.02, 0.62), m.dull, { r: [0, 0.9, 0], p: [0.24, 0.245, 0.19], c: '#17120f' });
    put(new BoxGeometry(0.05, 0.02, 0.86), m.dull, { r: [0, -0.5, 0], p: [-0.2, 0.255, 0.37], c: '#17120f' });
    put(cyl(0.16, 0.2, 0.4, 12), m.metal, { r: [Math.PI / 2, 0, 0], p: [0, 0, 1.46], c: '#b4bac6' });
    put(torus(0.34, 0.06, Math.PI * 2, 20, 6), m.metal, { r: [Math.PI / 2, 0, 0], p: [0, 0, 1.86], c: '#b4bac6' });
    // The lid stands open.
    put(turned([[0, 0.12], [0.9, 0.1], [1.26, -0.06], [1.22, -0.1], [0.88, 0.04], [0, 0.06]], 36), m.gloss, { r: [-1.9, 0, 0], p: [0, 1.28, -1.5], c: '#8e9198' });
    for (let k = 0; k < 16; k++) put(torus(0.13, 0.035, Math.PI * 2, 10, 5), m.metal, { r: [k % 2 ? 0 : Math.PI / 2, 0, 0.4], p: [Math.sin(k * 0.5) * 0.12, -k * 0.21, 2.25 + Math.min(1, k * 0.16)], c: '#9aa0ac' });
  });

const king = () =>
  made((put, m) => {
    // Bone, yellow with age, the felt gone from its foot. Held by the waist, which is the origin.
    put(turned([[0, -4.7], [0.95, -4.7], [1.0, -4.55], [0.98, -4.3], [0.72, -4.12], [0.74, -3.95], [0.5, -3.7], [0.36, -2.9], [0.32, -1.7], [0.42, -1.42], [0.7, -1.32], [0.7, -1.2], [0.4, -1.08], [0.44, -0.8], [0.58, -0.1], [0.6, 0.02], [0.3, 0.12], [0, 0.18]], 30).translate(0, 2.6, 0), m.gloss, { c: '#cbb994' });
    put(torus(0.72, 0.05, Math.PI * 2, 28, 6), m.metal, { r: [Math.PI / 2, 0, 0], p: [0, 1.34, 0], c: '#c9994c' });
    put(new BoxGeometry(0.15, 0.7, 0.15), m.gloss, { p: [0, 3.1, 0], c: '#cbb994' });
    put(new BoxGeometry(0.5, 0.15, 0.15), m.gloss, { p: [0, 3.18, 0], c: '#cbb994' });
  });

// ---------------------------------------------------------------------------
// Where they go.
// ---------------------------------------------------------------------------

export type ThingName = 'drink' | 'toy';

interface Thing {
  make: () => Object3D;
  size: number;
  /** Always hangs or stands straight, however the hand is turned. */
  plumb?: boolean;
  /** In the right hand: where its origin sits and how it is turned. */
  at: V3;
  turn: V3;
  /** Stays on the table when the thing is picked up. */
  under?: () => Object3D;
}

/** Upright in a right hand whose thumb is on top. */
const UPRIGHT: V3 = [0, 0, -Math.PI / 2];

export const THINGS: Record<CharId, Record<ThingName, Thing>> = {
  zara: { drink: { make: mug, size: 1.4, at: [-1.5, -4.9, -2.7], turn: [Math.PI / 2, 0, -Math.PI / 2] }, toy: { make: aviators, size: 1, at: [1.9, -6.3, -2.2], turn: [Math.PI, 0, 0.2] } },
  ruby: { drink: { make: martini, size: 1.28, at: [-4.3, -6.1, -2.2], turn: UPRIGHT }, toy: { make: stone, size: 0.95, at: [1.7, -7.6, -2.3], turn: [0, 0, 0] } },
  brick: { drink: { make: tumbler, size: 1.38, at: [-0.9, -5.2, -3.0], turn: UPRIGHT }, toy: { make: coin, size: 1.1, at: [3.3, -4.6, -1.7], turn: [0, 0, 0] } },
  vik: { drink: { make: beaker, size: 1.36, at: [-1.0, -5.0, -2.8], turn: UPRIGHT }, toy: { make: pencil, size: 1, at: [1.7, -6.7, -2.3], turn: [0.5, 0, -0.35] } },
  odile: { drink: { make: teacup, size: 1.3, at: [-0.9, -7.0, -3.1], turn: [-Math.PI / 2, 0, -Math.PI / 2], under: saucer }, toy: { make: watch, size: 1.05, at: [0.3, -4.3, -1.5], turn: [-Math.PI / 2, 0, 0] } },
  lucien: { drink: { make: goblet, size: 1.36, at: [-2.9, -6.0, -2.1], turn: UPRIGHT }, toy: { make: king, size: 1.2, plumb: true, at: [2.0, -7.6, -2.4], turn: [0, 0, -Math.PI / 2] } },
};

/** The drink on the table, in the seat frame (their right hand side). */
export const DRINK_AT = new Vector3(11.8, 38.7, -18.4);

let paper: MeshStandardMaterial | null = null;
let noteShape: PlaneGeometry | null = null;
function note(): PlaneGeometry {
  if (noteShape) return noteShape;
  const g = new PlaneGeometry(6.2, 2.75, 10, 2);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.22 * Math.sin(p.getX(i) * 0.8) + 0.05 * p.getY(i));
  // Held by one short end, sticking out past the fingertips.
  g.translate(2.6, 0, 0).rotateZ(-Math.PI / 2).rotateY(0.35);
  g.computeVertexNormals();
  g.userData.shared = true;
  return (noteShape = g);
}

/** Puts both things into the right hand, unseen until they are picked up. */
export function addThings(rig: Rig, id: CharId) {
  for (const name of ['drink', 'toy'] as const) {
    const t = THINGS[id][name];
    const o = new Object3D();
    o.position.set(...t.at);
    o.rotation.set(...t.turn);
    o.add(t.make());
    o.scale.setScalar(t.size);
    o.visible = false;
    o.userData.at = o.position.clone();
    o.userData.turn = o.quaternion.clone();
    o.userData.rim = RIM[id] * t.size;
    o.userData.plumb = !!t.plumb;
    rig.bones.handR.add(o);
    rig.props[name] = o;
  }
  // A banknote, bent a little, for whoever is paying or being paid.
  const bill = new Mesh(note(), (paper ??= noteMaterial()));
  bill.position.set(1.4, -8.6, -1.9);
  bill.visible = false;
  rig.bones.handR.add(bill);
  rig.props.note = bill;
  // What turns up in the palm of a retired jewel thief.
  if (id === 'ruby')
    for (const [name, bone] of [['jewel', 'handR'], ['jewelL', 'handL']] as const) {
      const o = stone();
      o.position.set(0, -4.9, -1.7);
      o.rotation.x = -Math.PI / 2;
      o.visible = false;
      rig.bones[bone].add(o);
      rig.props[name] = o;
    }
}

/** The drink as it stands on the table: `cup` goes when it is picked up, the rest stays. */
export function placeDrink(id: CharId): { root: Object3D; cup: Object3D } {
  const root = new Object3D();
  const t = THINGS[id].drink;
  const cup = t.make();
  if (t.under) {
    root.add(t.under());
    cup.position.y = 0.17;
  }
  root.add(cup);
  root.scale.setScalar(t.size);
  return { root, cup };
}

/** How tall each vessel is, for lips to meet the right end of it. */
const RIM: Record<CharId, number> = { zara: 2.9, ruby: 6, brick: 3.3, vik: 3.6, odile: 2, lucien: 6.5 };

const inv = new Quaternion();
const off = new Vector3();
/** Where the right wrist has to be for a hand turned by `q` to close round the drink on the table. */
export function reachFor(id: CharId, q: Quaternion, out: Vector3): Vector3 {
  off.set(...THINGS[id].drink.at).applyQuaternion(inv.copy(q));
  return out.copy(DRINK_AT).sub(off);
}
