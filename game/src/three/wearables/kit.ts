// Shared tools for building wearables: lofted surfaces, tubes, displaced blobs, merge-by-material, and material caching.
import {
  BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, DoubleSide, Euler, Float32BufferAttribute, Group, Material, Matrix4, Mesh, MeshPhysicalMaterial,
  MeshPhysicalMaterialParameters, Object3D, Points, Quaternion, SplineCurve, Vector2, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pnoise } from './tex';

export type P2 = [number, number];
export const TAU = Math.PI * 2;
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth 3D noise in -1..1, built from the periodic 2D noise (good enough for lumps). */
export function noise3(x: number, y: number, z: number, s = 0) {
  const a = pnoise(x + 31.1, y + 7.3, 4096, 4096, s), b = pnoise(y + 11.7, z + 53.9, 4096, 4096, s + 1), c = pnoise(z + 3.3, x + 97.1, 4096, 4096, s + 2);
  return ((a + b + c) / 3 - 0.5) * 2.2;
}

/** A Catmull-Rom curve through control points, sampled to `n` points. */
export function spline(pts: P2[], n: number): P2[] {
  const c = new SplineCurve(pts.map((p) => new Vector2(p[0], p[1])));
  return c.getPoints(n).map((p) => [p.x, p.y] as P2);
}

export interface LoftOpts {
  seg?: number;
  /** Half sizes per unit of profile r (x and z). */
  ex: number;
  ez: number;
  /** Centre z (and optionally x) of the rings. */
  zc?: number | ((y: number) => number);
  /** Called for each vertex after the ring position is set. th is the angle (0 = +x, -PI/2 = front). */
  deform?: (p: Vector3, th: number, r: number, y: number) => void;
  uRep?: number;
  vRep?: number;
  /** Only sweep part of the way round (angles as in deform). */
  arc?: [number, number];
}

/**
 * Sweeps profile curves (r, y) round the y axis as ellipses. Each curve is a separate surface with its own
 * normals (so edges stay crisp between curves). Walk the outline counter-clockwise with r to the right.
 */
export function loft(curves: P2[][], o: LoftOpts): BufferGeometry {
  const seg = o.seg ?? 48;
  const cols = seg + 1;
  const parts: BufferGeometry[] = [];
  for (const curve of curves) {
    const n = curve.length;
    const p: number[] = [], t: number[] = [], ix: number[] = [];
    let len = 0;
    const acc = [0];
    for (let i = 1; i < n; i++) { len += Math.hypot(curve[i][0] - curve[i - 1][0], curve[i][1] - curve[i - 1][1]); acc.push(len); }
    const v3 = new Vector3();
    for (let i = 0; i < n; i++) {
      const [r, y] = curve[i];
      const zc = typeof o.zc === 'function' ? o.zc(y) : o.zc ?? 0;
      for (let j = 0; j < cols; j++) {
        const th = o.arc ? o.arc[0] + ((o.arc[1] - o.arc[0]) * j) / seg : (j / seg) * TAU - Math.PI / 2 + Math.PI; // starts at the back so the seam is hidden
        v3.set(Math.cos(th) * r * o.ex, y, Math.sin(th) * r * o.ez + zc);
        o.deform?.(v3, th, r, y);
        p.push(v3.x, v3.y, v3.z);
        t.push((j / seg) * (o.uRep ?? 1), (acc[i] / Math.max(len, 1e-6)) * (o.vRep ?? 1));
      }
    }
    for (let i = 0; i < n - 1; i++)
      for (let j = 0; j < seg; j++) {
        const a = i * cols + j, b = (i + 1) * cols + j, c = a + 1, d = b + 1;
        ix.push(a, b, c, c, b, d);
      }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new Float32BufferAttribute(t, 2));
    g.setIndex(ix);
    g.computeVertexNormals();
    // Join the seam normals.
    const nm = g.getAttribute('normal') as BufferAttribute;
    for (let i = 0; i < (o.arc ? 0 : n); i++) {
      const a = i * cols, b = a + seg;
      const x = nm.getX(a) + nm.getX(b), y = nm.getY(a) + nm.getY(b), z = nm.getZ(a) + nm.getZ(b);
      const l = Math.hypot(x, y, z) || 1;
      nm.setXYZ(a, x / l, y / l, z / l);
      nm.setXYZ(b, x / l, y / l, z / l);
    }
    parts.push(g);
  }
  return parts.length === 1 ? parts[0] : mergeGeometries(parts.map((g) => g.toNonIndexed()))!;
}

/** Closed outline helper: an ellipse-ish rounded cross-section as profile points (r, y), for rims, ropes and edges. */
export function roundEdge(r: number, y: number, hw: number, hh: number, n = 8, from = -Math.PI / 2, to = Math.PI / 2): P2[] {
  const out: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const a = from + ((to - from) * i) / n;
    out.push([r + Math.cos(a) * hw, y + Math.sin(a) * hh]);
  }
  return out;
}

/** A tube along a 3D path with a radius that can change along it, and an optional squash (elliptical section). */
export function sweep(path: Vector3[], radius: number | ((t: number) => number), o: { sides?: number; closed?: boolean; samples?: number; squash?: number; up?: Vector3; caps?: boolean } = {}): BufferGeometry {
  const sides = o.sides ?? 8;
  const closed = !!o.closed;
  const curve = new CatmullRomCurve3(path, closed, 'centripetal');
  const n = o.samples ?? Math.max(8, path.length * 6);
  const rf = typeof radius === 'number' ? () => radius : radius;
  const pos: number[] = [], uv: number[] = [], ix: number[] = [];
  const up = o.up ?? new Vector3(0, 1, 0);
  const frames = closed ? n : n + 1;
  let prevN: Vector3 | null = null;
  for (let i = 0; i < frames; i++) {
    const t = i / n;
    const c = curve.getPointAt(Math.min(t, 1));
    const tan = curve.getTangentAt(Math.min(t, 1)).normalize();
    let nrm: Vector3 = prevN ? prevN.clone().sub(tan.clone().multiplyScalar(prevN.dot(tan))) : up.clone().sub(tan.clone().multiplyScalar(up.dot(tan)));
    if (nrm.lengthSq() < 1e-6) nrm = new Vector3(1, 0, 0).sub(tan.clone().multiplyScalar(tan.x));
    nrm.normalize();
    prevN = nrm;
    const bin = new Vector3().crossVectors(tan, nrm).normalize();
    const r = rf(t);
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * TAU;
      const sq = o.squash ?? 1;
      const v = nrm.clone().multiplyScalar(Math.cos(a) * r).add(bin.clone().multiplyScalar(Math.sin(a) * r * sq));
      pos.push(c.x + v.x, c.y + v.y, c.z + v.z);
      uv.push(j / sides, t);
    }
  }
  const rows = closed ? frames + 1 : frames;
  if (closed) for (let j = 0; j <= sides; j++) { const k = j * 3; pos.push(pos[k], pos[k + 1], pos[k + 2]); uv.push(j / sides, 1); }
  for (let i = 0; i < rows - 1; i++)
    for (let j = 0; j < sides; j++) {
      const a = i * (sides + 1) + j, b = (i + 1) * (sides + 1) + j;
      ix.push(a, a + 1, b, a + 1, b + 1, b);
    }
  let g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  // Make sure the tube faces outwards (the winding depends on the frame handedness).
  const c0 = curve.getPointAt(0.5);
  const p0 = Math.floor(rows / 2) * (sides + 1);
  const v0 = new Vector3(pos[p0 * 3], pos[p0 * 3 + 1], pos[p0 * 3 + 2]).sub(c0);
  const nm0 = new Vector3().fromBufferAttribute(g.getAttribute('normal') as BufferAttribute, p0);
  if (nm0.dot(v0) < 0) {
    const index = g.getIndex()!;
    for (let i = 0; i < index.count; i += 3) { const a = index.getX(i + 1); index.setX(i + 1, index.getX(i + 2)); index.setX(i + 2, a); }
    g.computeVertexNormals();
  }
  if (o.caps && !closed) {
    const capG: BufferGeometry[] = [];
    for (const end of [0, 1]) {
      const c = curve.getPointAt(end);
      const tan = curve.getTangentAt(end).normalize().multiplyScalar(end ? 1 : -1);
      const cg = capDisc(c, tan, rf(end), sides, o.squash ?? 1);
      capG.push(cg);
    }
    g = mergeGeometries([g.toNonIndexed(), ...capG.map((c) => c.toNonIndexed())])!;
  }
  return g;
}

function capDisc(c: Vector3, n: Vector3, r: number, sides: number, squash: number) {
  const g = new BufferGeometry();
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), n);
  const p: number[] = [c.x, c.y, c.z], uv: number[] = [0.5, 0.5], ix: number[] = [];
  for (let j = 0; j <= sides; j++) {
    const a = (j / sides) * TAU;
    const v = new Vector3(Math.cos(a) * r, Math.sin(a) * r * squash, 0).applyQuaternion(q).add(c);
    p.push(v.x, v.y, v.z); uv.push(0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5);
    if (j < sides) ix.push(0, j + 1, j + 2);
  }
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  g.setAttribute('normal', new Float32BufferAttribute(Array.from({ length: p.length / 3 }, () => [n.x, n.y, n.z]).flat(), 3));
  return g;
}

/** A sphere stretched to half-sizes (rx, ry, rz) with optional per-vertex displacement along the normal. */
export function blob(rx: number, ry: number, rz: number, o: { w?: number; h?: number; bump?: (dir: Vector3) => number; shape?: (p: Vector3, dir: Vector3) => void } = {}): BufferGeometry {
  const w = o.w ?? 32, h = o.h ?? 20;
  const pos: number[] = [], uv: number[] = [], ix: number[] = [];
  const dir = new Vector3();
  for (let i = 0; i <= h; i++) {
    const v = i / h, phi = v * Math.PI;
    for (let j = 0; j <= w; j++) {
      const u = j / w, th = u * TAU;
      dir.set(Math.cos(th) * Math.sin(phi), Math.cos(phi), Math.sin(th) * Math.sin(phi));
      const k = 1 + (o.bump ? o.bump(dir) : 0);
      const p = new Vector3(dir.x * rx * k, dir.y * ry * k, dir.z * rz * k);
      o.shape?.(p, dir);
      pos.push(p.x, p.y, p.z); uv.push(u, 1 - v);
    }
  }
  for (let i = 0; i < h; i++)
    for (let j = 0; j < w; j++) {
      const a = i * (w + 1) + j, b = a + w + 1;
      ix.push(a, a + 1, b, a + 1, b + 1, b);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  // join the seam normals
  const nm = g.getAttribute('normal') as BufferAttribute;
  for (let i = 0; i <= h; i++) {
    const a = i * (w + 1), b = a + w;
    const x = nm.getX(a) + nm.getX(b), y = nm.getY(a) + nm.getY(b), z = nm.getZ(a) + nm.getZ(b);
    const l = Math.hypot(x, y, z) || 1;
    nm.setXYZ(a, x / l, y / l, z / l); nm.setXYZ(b, x / l, y / l, z / l);
  }
  return g;
}

/** Applies translate, euler rotation and scale to a geometry (in that order: scale, rotate, move). */
export function place(g: BufferGeometry, pos: [number, number, number] = [0, 0, 0], rot: [number, number, number] = [0, 0, 0], scale: number | [number, number, number] = 1): BufferGeometry {
  const s = typeof scale === 'number' ? [scale, scale, scale] : scale;
  g.applyMatrix4(new Matrix4().compose(new Vector3(...pos), new Quaternion().setFromEuler(new Euler(rot[0], rot[1], rot[2], 'YXZ')), new Vector3(s[0], s[1], s[2])));
  return g;
}

/** Fills a vertex colour attribute with one colour (or a function of position). */
export function paint(g: BufferGeometry, c: string | number | Color | ((p: Vector3, i: number) => Color)): BufferGeometry {
  const n = g.getAttribute('position').count;
  const a = new Float32Array(n * 3);
  const p = new Vector3();
  const fixed = typeof c === 'function' ? null : new Color(c as string);
  for (let i = 0; i < n; i++) {
    const col = fixed ?? (c as (p: Vector3, i: number) => Color)(p.fromBufferAttribute(g.getAttribute('position') as BufferAttribute, i), i);
    a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b;
  }
  g.setAttribute('color', new BufferAttribute(a, 3));
  return g;
}

/** Collects geometries per material and merges each group into one mesh, so an item is only a few draw calls. */
export class Parts {
  private by = new Map<Material, BufferGeometry[]>();
  add(m: Material, g: BufferGeometry) {
    if (!this.by.has(m)) this.by.set(m, []);
    this.by.get(m)!.push(g);
    return g;
  }
  build(): Mesh[] {
    const out: Mesh[] = [];
    for (const [m, list] of this.by) {
      const vc = !!(m as MeshPhysicalMaterial).vertexColors;
      const prepped = list.map((g) => {
        const c = g.index ? g.toNonIndexed() : g;
        for (const k of Object.keys(c.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) c.deleteAttribute(k);
        if (!c.getAttribute('uv')) c.setAttribute('uv', new Float32BufferAttribute(new Float32Array(c.getAttribute('position').count * 2), 2));
        if (!c.getAttribute('normal')) c.computeVertexNormals();
        if (vc && !c.getAttribute('color')) paint(c, '#ffffff');
        if (!vc && c.getAttribute('color')) c.deleteAttribute('color');
        return c;
      });
      const g = mergeGeometries(prepped)!;
      const mesh = new Mesh(g, m);
      out.push(mesh);
    }
    this.by.clear();
    return out;
  }
}

const matCache = new Map<string, MeshPhysicalMaterial>();
/** A cached MeshPhysicalMaterial: items share these, so they are never disposed with the item. */
export function mat(key: string, p: MeshPhysicalMaterialParameters): MeshPhysicalMaterial {
  let m = matCache.get(key);
  if (!m) {
    m = new MeshPhysicalMaterial(p);
    m.name = key;
    matCache.set(key, m);
  }
  return m;
}
export { DoubleSide };

/** Everything an item needs while it is being built: the group, merged parts and the per-frame callbacks. */
export class Build {
  group = new Group();
  parts = new Parts();
  updaters: ((dt: number, time: number, sway: Vector3) => void)[] = [];
  extra: { dispose(): void }[] = [];
  finish(into: Object3D = this.group): Group {
    for (const m of this.parts.build()) into.add(m);
    return this.group;
  }
  update(dt: number, time: number, sway: Vector3) {
    for (const u of this.updaters) u(dt, time, sway);
  }
  dispose() {
    this.group.traverse((o: Object3D) => {
      const m = o as Mesh | Points;
      if ((m as Mesh).isMesh || (m as Points).isPoints) m.geometry.dispose();
    });
    for (const e of this.extra) e.dispose();
  }
}

/** Multiplies a geometry's uv (to repeat a shared map more or fewer times). */
export function scaleUV(g: BufferGeometry, su: number, sv: number): BufferGeometry {
  const uv = g.getAttribute('uv') as BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  return g;
}
