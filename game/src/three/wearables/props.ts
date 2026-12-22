// Small shapes shared by several wearables: feathers, gems, stars, hearts, rope, tufts.
import { BufferGeometry, Color, ExtrudeGeometry, Float32BufferAttribute, Matrix4, Shape, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { blob, place, rng, sweep, TAU, type P2 } from './kit';

/** A curved feather blade standing on +y (quill at the origin), bending towards +z by `curl`, with a ragged edge and a vein. */
export function feather(len: number, w: number, curl = 0.35, c0 = '#ffffff', c1 = '#ffffff', seed = 1, seg = 9): BufferGeometry {
  const r = rng(seed);
  const pos: number[] = [], col: number[] = [], uv: number[] = [], ix: number[] = [];
  const a = new Color(c0), b = new Color(c1);
  const rag = r() * 6;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const y = len * t, zs = curl * len * t * t;
    const hw = w * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.7)), 0.75) * (1 + 0.1 * Math.sin(t * 38 + rag)) + 0.001;
    for (let k = -1; k <= 1; k++) {
      const edge = Math.abs(k);
      pos.push(k * hw, y - edge * hw * 0.25, zs + edge * hw * 0.35);
      const c = a.clone().lerp(b, t).multiplyScalar(edge ? 0.92 : 1.12);
      col.push(c.r, c.g, c.b);
      uv.push(0.5 + k * 0.5, t);
    }
  }
  for (let i = 0; i < seg; i++)
    for (let k = 0; k < 2; k++) {
      const p = i * 3 + k, q = p + 3;
      ix.push(p, p + 1, q, p + 1, q + 1, q);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

/** A polished stone: a faceted-looking cabochon of radius r standing on +z (set by rot). */
export function cabochon(r: number, squash = 0.55, rx = 1, rz = 1): BufferGeometry {
  return blob(r * rx, r * rz, r * squash, { w: 18, h: 10 });
}

export function starShape(points: number, outer: number, inner: number, round = 0): Shape {
  const s = new Shape();
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * TAU + Math.PI / 2;
    const r = i % 2 ? inner : outer;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  s.closePath();
  void round;
  return s;
}

export function heartShape(size: number): Shape {
  const s = new Shape();
  const k = size / 2;
  s.moveTo(0, -k * 1.0);
  s.bezierCurveTo(-k * 0.2, -k * 0.7, -k * 1.1, -k * 0.2, -k * 1.0, k * 0.35);
  s.bezierCurveTo(-k * 0.95, k * 0.95, -k * 0.2, k * 1.0, 0, k * 0.45);
  s.bezierCurveTo(k * 0.2, k * 1.0, k * 0.95, k * 0.95, k * 1.0, k * 0.35);
  s.bezierCurveTo(k * 1.1, -k * 0.2, k * 0.2, -k * 0.7, 0, -k * 1.0);
  return s;
}

/** Bevelled extrusion centred on z = 0. */
export function slab(shape: Shape, depth: number, bevel: number, curve = 12): BufferGeometry {
  const g = new ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: curve });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** A fuzzy ball made of short tufts round a core (pompoms, fluffy ends). */
export function fuzzBall(radius: number, tufts = 90, seed = 3, c0 = '#ffffff', c1 = '#ffffff'): BufferGeometry {
  const r = rng(seed);
  const list: BufferGeometry[] = [];
  const core = blob(radius * 0.82, radius * 0.82, radius * 0.82, { w: 12, h: 8 });
  core.deleteAttribute('uv');
  list.push(tintGeo(core, c0));
  for (let i = 0; i < tufts; i++) {
    const y = 1 - (i + 0.5) * (2 / tufts), rad = Math.sqrt(1 - y * y), th = i * 2.399963;
    const d = new Vector3(Math.cos(th) * rad, y, Math.sin(th) * rad);
    const f = tuft(radius * (0.5 + r() * 0.25), radius * 0.16, c0, c1);
    const q = new Vector3(0, 1, 0).cross(d);
    const ang = Math.acos(Math.min(1, Math.max(-1, d.y)));
    f.applyMatrix4(new Matrix4().makeRotationAxis(q.lengthSq() > 1e-6 ? q.normalize() : new Vector3(1, 0, 0), ang));
    f.translate(d.x * radius * 0.7, d.y * radius * 0.7, d.z * radius * 0.7);
    list.push(f);
  }
  return mergeGeometries(list.map((g) => g.index ? g.toNonIndexed() : g))!;
}

/** A short tapered fur tuft standing on +y: three-sided cone, root colour c0, tip colour c1. */
export function tuft(len: number, w: number, c0 = '#ffffff', c1 = '#ffffff', bend = 0): BufferGeometry {
  const sides = 3, rings = 2;
  const pos: number[] = [], col: number[] = [], ix: number[] = [];
  const a = new Color(c0), b = new Color(c1);
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const rr = w * (1 - t) * (1 - t * 0.2) + 0.0005;
    for (let j = 0; j < sides; j++) {
      const ang = (j / sides) * TAU;
      pos.push(Math.cos(ang) * rr, len * t, Math.sin(ang) * rr + bend * len * t * t);
      const c = a.clone().lerp(b, t);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < sides; j++) {
      const p = i * sides + j, q = p + sides, n = (j + 1) % sides;
      ix.push(p, p - j + n, q, p - j + n, q - j + n, q);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

export function tintGeo(g: BufferGeometry, c: string): BufferGeometry {
  const n = g.getAttribute('position').count;
  const k = new Color(c);
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; }
  g.setAttribute('color', new Float32BufferAttribute(a, 3));
  return g;
}

/** A tapered curved spike along a path (horns, tusks, tips). */
export function spike(path: Vector3[], r0: number, r1 = 0, o: { sides?: number; ridges?: number; ridge?: number } = {}): BufferGeometry {
  const ridges = o.ridges ?? 0;
  return sweep(path, (t) => (r0 + (r1 - r0) * Math.pow(t, 0.9)) * (1 + (o.ridge ?? 0.06) * Math.sin(t * ridges * TAU) * (ridges ? 1 : 0)) + 0.0005, { sides: o.sides ?? 10, samples: 18, caps: true });
}

/** Points on a closed ellipse path (for bands and ropes). */
export function ringPath(rx: number, rz: number, y: number, zc = 0, n = 24, wob?: (th: number) => number): Vector3[] {
  const out: Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const th = (i / n) * TAU;
    out.push(new Vector3(Math.cos(th) * rx, y + (wob ? wob(th) : 0), Math.sin(th) * rz + zc));
  }
  return out;
}

export { place };
export type { P2 };
