import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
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

// The builder for everything that is made of simple shapes: every part is painted per vertex and filed under one
// of five finishes, so a whole board of buildings can be merged into five meshes.

const tq = new Quaternion();
const te = new Euler(0, 0, 0, 'YXZ');
const tp = new Vector3();
const ts = new Vector3();

/** A seeded random stream, so a building looks the same every time it is rebuilt. */
export function rng(seed: number) {
  let s = (seed * 9301 + 49297) % 233280 || 7;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}


// ---------------------------------------------------------------------------
// The finishes. Colour lives on the vertices.
// ---------------------------------------------------------------------------

export type Finish = 'enamel' | 'metal' | 'matte' | 'glow' | 'facade';
export const FINISHES: Finish[] = ['enamel', 'metal', 'matte', 'glow', 'facade'];

/** The house colours. */
export const C = {
  lacquer: '#171013',
  brass: '#b98a45',
  gold: '#d0a050',
  bronze: '#7a4a24',
  cream: '#d8ccb2',
  warm: '#ffd9a0',
  amber: '#ffb45a',
  leaf: '#2c5426',
  leafLight: '#4a7436',
  water: '#2b6f98',
  red: '#8e131c',
  navy: '#1c2f66',
};

/** Handled things are never evenly shiny: fingerprints, dust and fine scratches, by position, on any standard material. */
export function worn<T extends MeshStandardMaterial>(m: T, amount = 1, scale = 1): T {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorn;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nvWorn = (instanceMatrix * vec4(position, 1.0)).xyz;\n#else\nvWorn = position;\n#endif');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorn;\nfloat wh(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}\nfloat wn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(wh(i),wh(i+vec3(1,0,0)),f.x),mix(wh(i+vec3(0,1,0)),wh(i+vec3(1,1,0)),f.x),f.y),mix(mix(wh(i+vec3(0,0,1)),wh(i+vec3(1,0,1)),f.x),mix(wh(i+vec3(0,1,1)),wh(i+vec3(1,1,1)),f.x),f.y),f.z);}')
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        {
          vec3 wp = vWorn * ${scale.toFixed(2)};
          float smudge = wn(wp * 2.1) * 0.6 + wn(wp * 6.7 + 3.0) * 0.4;
          float dust = smoothstep(0.55, 0.9, wn(wp * 1.3 + 9.0));
          float hair = smoothstep(0.94, 1.0, wn(vec3(wp.x * 40.0 + wp.y * 9.0, wp.y * 3.0, wp.z * 2.0))) + smoothstep(0.95, 1.0, wn(vec3(wp.x * 2.0, wp.y * 3.0, wp.z * 44.0 + wp.x * 6.0)));
          roughnessFactor = clamp(roughnessFactor * mix(1.0, 0.62 + 0.85 * smudge, ${amount.toFixed(2)}) + hair * 0.12 * ${amount.toFixed(2)}, 0.03, 1.0);
          diffuseColor.rgb *= 1.0 - ${(0.22 * amount).toFixed(3)} * dust;
        }`,
      );
  };
  m.customProgramCacheKey = () => `worn${amount}|${scale}`;
  return m;
}

/**
 * Walls with windows. `pane` counts columns across and storeys up; which windows are lit, and by what, is drawn from
 * each one's own number. From far away the grid gives way to its average, so it never shimmers.
 */
function facade(): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 pane;\nvarying vec2 vPane;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPane = pane;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vPane;
float fh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float fWin = 0.0, fLit = 0.0;
vec3 fGlow = vec3(0.0);`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec2 cell = floor(vPane), f = fract(vPane), w = fwidth(vPane) + 1e-4;
  float a = fh(cell), b = fh(cell + 71.3);
  vec2 e = smoothstep(vec2(0.17, 0.20) - w, vec2(0.17, 0.20) + w, f) * (1.0 - smoothstep(vec2(0.83, 0.88) - w, vec2(0.83, 0.88) + w, f));
  float bar = smoothstep(0.02 - w.x * 0.5, 0.05 + w.x * 0.5, abs(f.x - 0.5)) * smoothstep(0.02 - w.y * 0.5, 0.05 + w.y * 0.5, abs(f.y - 0.66));
  float far = smoothstep(0.30, 0.85, max(w.x, w.y));
  fWin = mix(e.x * e.y, 0.45, far);
  fLit = mix(step(0.44, a), 0.55, far);
  // Lamps warm and cool, somebody's television, a blind half down.
  vec3 lamp = b > 0.90 ? vec3(0.45, 0.70, 1.0) : mix(vec3(1.0, 0.60, 0.28), vec3(1.0, 0.82, 0.58), fh(cell + 13.7));
  float blind = b < 0.3 ? smoothstep(0.62, 0.56, f.y) * 0.6 + 0.4 : 1.0;
  fGlow = lamp * (0.45 + 0.9 * fh(cell + 5.1)) * mix(blind * mix(0.55, 1.0, bar) * (0.75 + 0.5 * f.y), 0.8, far);
  // Courses of stone between the windows, and a lintel over each.
  float course = smoothstep(0.0, 0.06 + w.y, abs(fract(vPane.y * 5.0) - 0.5) * 0.4);
  diffuseColor.rgb *= mix(mix(0.72, 1.0, course), 0.95, smoothstep(0.05, 0.2, w.y));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.015, 0.020), fWin);
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.10, fWin);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += fGlow * fWin * fLit * 1.25;');
  };
  m.customProgramCacheKey = () => 'facade';
  return m;
}

let finishCache: Record<Finish, Material> | null = null;
/** One material per finish, shared by everything on the board and never disposed. */
export function finishes(): Record<Finish, Material> {
  finishCache ??= {
    enamel: worn(new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.18 }), 1, 1.6),
    metal: worn(new MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.34 }), 1, 1.6),
    matte: worn(new MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }), 0.8, 1.6),
    glow: new MeshBasicMaterial({ vertexColors: true }),
    facade: facade(),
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

/** An industry or player colour as enamel: deep, not bright. */
export function jewel(color: string): Color {
  const c = new Color(color);
  c.getHSL(hsl, SRGBColorSpace);
  return c.setHSL(hsl.h, Math.min(0.9, hsl.s * 0.92), Math.min(0.46, hsl.l * 0.72), SRGBColorSpace);
}

export class Deco {
  private parts: Record<Finish, BufferGeometry[]> = { enamel: [], metal: [], matte: [], glow: [], facade: [] };
  private mould: { finish: Finish; color: Color } | null = null;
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

  /** Whatever is drawn inside comes out cast in one material: what was dark is only a little darker. Lights stay lights. */
  cast(finish: Finish, color: Paint, draw: () => void) {
    const keep = this.mould;
    this.mould = { finish, color: new Color(color) };
    draw();
    this.mould = keep;
    return this;
  }

  /** Walls with windows: `cols` across the front, `rows` storeys, `at` a number of its own. Its top is left open. */
  walls(c: Paint, w: number, h: number, d: number, x: number, y0: number, z: number, cols: number, rows: number, at = 0) {
    const g = new BoxGeometry(w, h, d).toNonIndexed();
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const pane = new Float32Array(p.count * 2);
    const deep = Math.max(1, Math.round((cols * d) / w));
    for (let i = 0; i < p.count; i++) {
      const flat = Math.abs(n.getY(i)) > 0.5;
      const side = Math.abs(n.getX(i)) > 0.5;
      const u = side ? (p.getZ(i) / d + 0.5) * deep : (p.getX(i) / w + 0.5) * cols;
      const face = (side ? 40 : 0) + (n.getX(i) + n.getZ(i) > 0 ? 20 : 0);
      pane[i * 2] = flat ? 0 : u + face + at * 100;
      pane[i * 2 + 1] = flat ? 0.02 : (p.getY(i) / h + 0.5) * rows;
    }
    g.setAttribute('pane', new Float32BufferAttribute(pane, 2));
    return this.add('facade', c, g, x, y0 + h / 2, z);
  }

  /** Add a shape (it is consumed). Turns apply z, then x, then y. */
  add(f: Finish, color: Paint, geo: BufferGeometry, x = 0, y = 0, z = 0, turn: Turn = {}) {
    if (this.mould && f !== 'glow') {
      tmpColor.set(color);
      const l = tmpColor.r * 0.3 + tmpColor.g * 0.6 + tmpColor.b * 0.1;
      color = this.mould.color.clone().multiplyScalar(0.55 + 0.6 * Math.sqrt(l));
      f = this.mould.finish;
    }
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (turn.rz) g.rotateZ(turn.rz);
    if (turn.rx) g.rotateX(turn.rx);
    if (turn.ry) g.rotateY(turn.ry);
    g.translate(x, y, z);
    g.applyMatrix4(this.frame);
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'pane') g.deleteAttribute(name);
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
    if ((o as Mesh & { isInstancedMesh?: boolean }).isInstancedMesh) o.dispose();
  });
}
