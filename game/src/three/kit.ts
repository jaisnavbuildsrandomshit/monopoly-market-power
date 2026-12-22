import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  InstancedMesh,
  Material,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Two builders. `Kit` (the lounge's): unique shapes merged per material, repeated parts instanced.
// `Deco` (the board's): every part is painted per vertex and filed under one of four finishes, so the
// whole board of buildings can be merged into four meshes.

const shared = <T extends BufferGeometry>(g: T): T => {
  g.userData.shared = true;
  return g;
};

export const G = {
  box: shared(new BoxGeometry(1, 1, 1)),
  cyl6: shared(new CylinderGeometry(1, 1, 1, 6)),
  cyl12: shared(new CylinderGeometry(1, 1, 1, 12)),
  cyl24: shared(new CylinderGeometry(1, 1, 1, 24)),
  sph: shared(new SphereGeometry(1, 14, 10)),
};

// ---------------------------------------------------------------------------
// The builder.
// ---------------------------------------------------------------------------

const tq = new Quaternion();
const te = new Euler(0, 0, 0, 'YXZ');
const tp = new Vector3();
const ts = new Vector3();

export class Kit {
  private parts = new Map<Material, BufferGeometry[]>();
  private inst = new Map<string, { geo: BufferGeometry; mat: Material; list: Matrix4[] }>();
  readonly extras: Object3D[] = [];

  /** A unique shape, merged with the others of its material. Rotations apply z, then x, then y. */
  add(geo: BufferGeometry, m: Material, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (rz) g.rotateZ(rz);
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    const list = this.parts.get(m) ?? [];
    list.push(g);
    this.parts.set(m, list);
    return this;
  }

  /** A box, bottom face at y0. */
  box(w: number, h: number, d: number, m: Material, x = 0, y0 = 0, z = 0, ry = 0) {
    return this.add(new BoxGeometry(w, h, d), m, x, y0 + h / 2, z, ry);
  }

  /** A vertical cylinder, bottom at y0. */
  cyl(rt: number, rb: number, h: number, m: Material, x = 0, y0 = 0, z = 0, seg = 16) {
    return this.add(new CylinderGeometry(rt, rb, h, seg), m, x, y0 + h / 2, z);
  }

  /** An instance of a shared unit shape, centred at (x, y, z) and scaled. */
  put(geo: BufferGeometry, m: Material, x: number, y: number, z: number, sx: number, sy: number, sz: number, ry = 0, rx = 0, rz = 0) {
    const key = geo.uuid + m.uuid;
    let e = this.inst.get(key);
    if (!e) {
      e = { geo, mat: m, list: [] };
      this.inst.set(key, e);
    }
    te.set(rx, ry, rz, 'YXZ');
    tq.setFromEuler(te);
    e.list.push(new Matrix4().compose(tp.set(x, y, z), tq, ts.set(sx, sy, sz)));
    return this;
  }

  /** Instanced box centred at y. */
  ib(m: Material, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) {
    return this.put(G.box, m, x, y, z, w, h, d, ry, rx, rz);
  }

  /** Instanced vertical post, bottom at y0. */
  post(m: Material, r: number, h: number, x: number, y0: number, z: number, seg: 6 | 12 | 24 = 6) {
    return this.put(seg === 6 ? G.cyl6 : seg === 12 ? G.cyl12 : G.cyl24, m, x, y0 + h / 2, z, r, h, r);
  }

  /** Instanced rod between two points. */
  rod(m: Material, r: number, a: [number, number, number], b: [number, number, number], seg: 6 | 12 = 6) {
    const d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = d.length();
    if (len < 1e-5) return this;
    const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.clone().normalize());
    const key = (seg === 6 ? G.cyl6 : G.cyl12).uuid + m.uuid;
    let e = this.inst.get(key);
    if (!e) {
      e = { geo: seg === 6 ? G.cyl6 : G.cyl12, mat: m, list: [] };
      this.inst.set(key, e);
    }
    e.list.push(new Matrix4().compose(tp.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, ts.set(r, len, r)));
    return this;
  }

  /** Instanced sphere (or ellipsoid). */
  ball(m: Material, r: number, x: number, y: number, z: number, sy = 1, sz = 1) {
    return this.put(G.sph, m, x, y, z, r, r * sy, r * sz);
  }

  build(): Object3D {
    const root = new Object3D();
    for (const [m, list] of this.parts) {
      const mesh = new Mesh(mergeGeometries(list)!, m);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);
    }
    for (const e of this.inst.values()) {
      const im = new InstancedMesh(e.geo, e.mat, e.list.length);
      e.list.forEach((mm, i) => im.setMatrixAt(i, mm));
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = true;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      root.add(im);
    }
    for (const x of this.extras) root.add(x);
    return root;
  }
}

/** A seeded random stream, so a building looks the same every time it is rebuilt. */
export function rng(seed: number) {
  let s = (seed * 9301 + 49297) % 233280 || 7;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}


// ---------------------------------------------------------------------------
// The casino-piece finishes. Colour lives on the vertices.
// ---------------------------------------------------------------------------

export type Finish = 'enamel' | 'metal' | 'matte' | 'glow';

/** The house colours. */
export const C = {
  lacquer: '#0b080d',
  marble: '#201a2a',
  brass: '#9c7430',
  gold: '#cf9632',
  bronze: '#7a5426',
  cream: '#d8bd84',
  warm: '#ffcf8a',
  amber: '#ffab45',
  leaf: '#1f5a32',
  leafLight: '#2f7a42',
  water: '#0f4f5c',
  red: '#b3162c',
  navy: '#1b2d6b',
};

function glowMaterial(): MeshStandardMaterial {
  // Black paint that shines in its own vertex colour.
  const m = new MeshStandardMaterial({ color: '#000000', emissive: '#ffffff', roughness: 0.4, vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb;');
  };
  return m;
}

let finishCache: Record<Finish, MeshStandardMaterial> | null = null;
/** One material per finish, shared by everything on the board and never disposed. */
export function finishes(): Record<Finish, MeshStandardMaterial> {
  finishCache ??= {
    enamel: new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1, clearcoat: 0.45, clearcoatRoughness: 0.32, specularIntensity: 0.6, envMapIntensity: 0.9 }),
    metal: new MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.52, envMapIntensity: 1.1 }),
    matte: new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
    glow: glowMaterial(),
  };
  return finishCache;
}

export type Paint = string | Color;

/** A light of the given colour and strength, for the glow finish. */
export const lit = (color: string, strength = 1): Color => new Color(color).multiplyScalar(strength);

export interface Turn {
  ry?: number;
  rx?: number;
  rz?: number;
}

const tmpColor = new Color();
const hsl = { h: 0, s: 0, l: 0 };

/** An industry colour as deep glossy enamel: richer and darker than the printed one. */
export function jewel(color: string): Color {
  const c = new Color(color);
  c.getHSL(hsl, SRGBColorSpace);
  return c.setHSL(hsl.h, Math.min(1, hsl.s * 1.25), hsl.l * 0.74, SRGBColorSpace);
}

export class Deco {
  private parts: Record<Finish, BufferGeometry[]> = { enamel: [], metal: [], matte: [], glow: [] };
  private frame = new Matrix4();
  /** Things that move on their own (a bell, a searchlight), kept apart from the merged paintwork. */
  readonly extras: Object3D[] = [];

  /** Draw in a local frame: moved, turned, scaled, and optionally flattened front to back. */
  at(x: number, y: number, z: number, scale: number, draw: () => void, turn: Turn = {}, flat = 1) {
    const keep = this.frame.clone();
    te.set(turn.rx ?? 0, turn.ry ?? 0, turn.rz ?? 0, 'YXZ');
    this.frame.multiply(new Matrix4().compose(tp.set(x, y, z), tq.setFromEuler(te), ts.set(scale, scale, scale * flat)));
    draw();
    this.frame.copy(keep);
    return this;
  }

  /** Add a shape (it is consumed). Turns apply z, then x, then y. */
  add(f: Finish, color: Paint, geo: BufferGeometry, x = 0, y = 0, z = 0, turn: Turn = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (turn.rz) g.rotateZ(turn.rz);
    if (turn.rx) g.rotateX(turn.rx);
    if (turn.ry) g.rotateY(turn.ry);
    g.translate(x, y, z);
    g.applyMatrix4(this.frame);
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    g.clearGroups();
    tmpColor.set(color);
    const n = g.getAttribute('position').count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([tmpColor.r, tmpColor.g, tmpColor.b], i * 3);
    g.setAttribute('color', new Float32BufferAttribute(col, 3));
    this.parts[f].push(g);
    return this;
  }

  /** A box, bottom face at y0. */
  box(f: Finish, c: Paint, w: number, h: number, d: number, x = 0, y0 = 0, z = 0, turn: Turn = {}) {
    return this.add(f, c, new BoxGeometry(w, h, d), x, y0 + h / 2, z, turn);
  }

  /** An upright cylinder or cone, bottom at y0. */
  cyl(f: Finish, c: Paint, rt: number, rb: number, h: number, x = 0, y0 = 0, z = 0, seg = 16, turn: Turn = {}) {
    return this.add(f, c, new CylinderGeometry(rt, rb, h, seg), x, y0 + h / 2, z, turn);
  }

  ball(f: Finish, c: Paint, r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, seg = 12) {
    return this.add(f, c, new SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.7))).scale(sx, sy, sz), x, y, z);
  }

  /** A ring facing +z (turn rx by a quarter to lay it flat). `arc` draws part of it. */
  ring(f: Finish, c: Paint, r: number, tube: number, x: number, y: number, z: number, turn: Turn = {}, arc = Math.PI * 2, seg = 28) {
    return this.add(f, c, new TorusGeometry(r, tube, 6, seg, arc), x, y, z, turn);
  }

  /** A rod between two points. */
  rod(f: Finish, c: Paint, r: number, a: [number, number, number], b: [number, number, number], seg = 8) {
    const d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = d.length();
    if (len < 1e-5) return this;
    const g = new CylinderGeometry(r, r, len, seg);
    g.applyQuaternion(tq.setFromUnitVectors(new Vector3(0, 1, 0), d.normalize()));
    return this.add(f, c, g, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  }

  /** A turned shape from [radius, height] pairs, standing on y0. */
  lathe(f: Finish, c: Paint, profile: [number, number][], x = 0, y0 = 0, z = 0, seg = 24, turn: Turn = {}) {
    return this.add(f, c, new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), seg), x, y0, z, turn);
  }

  /** A flat outline given depth, centred on z. */
  cut(f: Finish, c: Paint, points: [number, number][], depth: number, x = 0, y = 0, z = 0, turn: Turn = {}) {
    const s = new Shape();
    points.forEach(([px, py], i) => (i ? s.lineTo(px, py) : s.moveTo(px, py)));
    s.closePath();
    const g = new ExtrudeGeometry(s, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
    return this.add(f, c, g, x, y, z, turn);
  }

  /** A block with its upright corners cut off by `ch` (0 is a plain box), bottom at y0. */
  prism(f: Finish, c: Paint, w: number, d: number, h: number, ch: number, x = 0, y0 = 0, z = 0) {
    const a = w / 2;
    const b = d / 2;
    const k = Math.min(ch, a * 0.9, b * 0.9);
    if (k <= 0.001) return this.box(f, c, w, h, d, x, y0, z);
    const pts: [number, number][] = [
      [-a + k, -b],
      [a - k, -b],
      [a, -b + k],
      [a, b - k],
      [a - k, b],
      [-a + k, b],
      [-a, b - k],
      [-a, -b + k],
    ];
    return this.cut(f, c, pts, h, x, y0 + h / 2, z, { rx: -Math.PI / 2 });
  }

  build(): Object3D {
    const root = new Object3D();
    const mats = finishes();
    for (const f of Object.keys(this.parts) as Finish[]) {
      const list = this.parts[f];
      if (!list.length) continue;
      const mesh = new Mesh(mergeGeometries(list)!, mats[f]);
      for (const g of list) g.dispose();
      mesh.castShadow = f !== 'glow';
      mesh.receiveShadow = true;
      mesh.userData.finish = f;
      root.add(mesh);
    }
    for (const x of this.extras) root.add(x);
    return root;
  }
}

/** Free the geometry under a model (materials are shared and stay). */
export function disposeModel(root: Object3D) {
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (mesh.geometry && !mesh.geometry.userData.shared) mesh.geometry.dispose();
    if (o instanceof InstancedMesh) o.dispose();
  });
}
