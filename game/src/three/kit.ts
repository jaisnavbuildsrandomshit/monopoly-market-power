import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  Euler,
  InstancedMesh,
  Material,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FONTS_READY } from '../fonts';

// The model-maker's kit: thousands of small parts per building, drawn cheaply. Unique shapes are merged
// per material; repeated parts (window frames, panes, sills, balusters, rungs, bulbs, fruit) are
// instances of shared unit shapes. Shared geometry is flagged so a rebuilt site never disposes it.

export const FLOOR = 0.3;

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
// Materials, cached by look.
// ---------------------------------------------------------------------------

const mats = new Map<string, MeshStandardMaterial>();
export function mat(color: string, rough = 0.7, metal = 0, glow?: string, intensity = 0): MeshStandardMaterial {
  const key = `${color}|${rough}|${metal}|${glow ?? ''}|${intensity}`;
  let m = mats.get(key);
  if (!m) {
    m = new MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    // Under the low pendants and the bloom, near-white paint glows: knee the brightest colours down.
    const l = 0.2126 * m.color.r + 0.7152 * m.color.g + 0.0722 * m.color.b;
    if (!glow && l > 0.3) m.color.multiplyScalar((0.3 + (l - 0.3) * 0.25) / l);
    if (glow) {
      m.emissive = new Color(glow);
      m.emissiveIntensity = intensity;
    }
    mats.set(key, m);
  }
  return m;
}

export const M = {
  glass: () => mat('#2a3f50', 0.08, 0.6),
  shopGlass: () => mat('#4d7189', 0.06, 0.55),
  curtain: () => mat('#7fa6c2', 0.12, 0.6),
  metal: () => mat('#b9bfc6', 0.35, 1),
  dark: () => mat('#3f454b', 0.5, 0.7),
  gold: () => mat('#d9ab4c', 0.3, 1),
  copper: () => mat('#6fa58e', 0.55, 0.35),
  roof: () => mat('#77797d', 0.95),
  tar: () => mat('#56595d', 0.95),
  white: () => mat('#f4f2ec', 0.6),
  cream: () => mat('#ece4d2', 0.7),
  wood: () => mat('#7a5136', 0.75),
  concrete: () => mat('#c9c5bc', 0.9),
  rubber: () => mat('#1c1d1f', 0.85),
  door: () => mat('#3a2a22', 0.6),
  water: () => mat('#3f7fae', 0.04, 0.3),
  steam: () => mat('#ffffff', 1, 0),
  glow: (c: string, i = 1.8) => mat(c, 0.4, 0, c, i),
  paint: (c: string, rough = 0.65, metal = 0) => mat(c, rough, metal),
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

/** A painted sign with lettering, as its own small mesh (its material is the site's to dispose). */
export function signMesh(text: string, bg: string, fg: string, w: number, h: number, depth = 0.012): Mesh {
  const c = document.createElement('canvas');
  const px = 64;
  c.width = Math.max(64, Math.round((w / h) * px * 2));
  c.height = px * 2;
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  const draw = () => {
    const g = c.getContext('2d')!;
    g.fillStyle = bg;
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let size = c.height * 0.62;
    g.font = `800 ${size}px "Bricolage Grotesque", system-ui, sans-serif`;
    while (g.measureText(text).width > c.width * 0.9 && size > 8) {
      size -= 2;
      g.font = `800 ${size}px "Bricolage Grotesque", system-ui, sans-serif`;
    }
    g.fillText(text, c.width / 2, c.height * 0.54);
    tex.needsUpdate = true;
  };
  draw();
  FONTS_READY.then(draw);
  const face = new MeshStandardMaterial({ map: tex, roughness: 0.55 });
  face.userData.owned = true;
  const edge = mat(bg, 0.6);
  const mesh = new Mesh(new BoxGeometry(w, h, depth), [edge, edge, edge, edge, face, edge]);
  mesh.castShadow = true;
  return mesh;
}
