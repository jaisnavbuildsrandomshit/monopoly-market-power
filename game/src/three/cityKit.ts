import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  Material,
  Mesh,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SPACES } from '../engine/board';
import type { GroupId } from '../engine/types';

// The model-city kit: every space on the board gets a little building, made of simple painted parts
// the way an architectural model is, merged per material so each building costs a handful of draws.
// Local frame: origin at the middle of the lot on the board surface, +z is the front (toward the
// sidewalk and the player), x runs along the street.

const FLOOR = 0.34;
const BASE = 0.1;

// ---------------------------------------------------------------------------
// Materials, shared and cached.
// ---------------------------------------------------------------------------

const cache = new Map<string, Material>();
const cached = <T extends Material>(key: string, make: () => T): T => {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key) as T;
};

/**
 * Painted card or plastic with a window grid drawn from world position on the walls: dark glass that
 * catches the sky (low roughness, a little metal) inside lighter frames, one row per storey.
 */
function windowed(color: string, curtain: boolean): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color, roughness: curtain ? 0.35 : 0.78, metalness: curtain ? 0.25 : 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGlass = { value: new Color(curtain ? '#45647e' : '#2f4354') };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWN = normalize(mat3(modelMatrix) * objectNormal);`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uGlass; varying vec3 vWP; varying vec3 vWN; float gWin;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 an = abs(vWN);
          float wall = step(an.y, 0.5);
          float along = an.x > an.z ? vWP.z : vWP.x;
          vec2 cell = vec2(along / ${curtain ? '0.22' : '0.3'}, (vWP.y - ${(0.07 + BASE).toFixed(3)}) / ${FLOOR.toFixed(3)});
          vec2 f = fract(cell);
          vec2 fw = max(fwidth(cell), vec2(1e-4));
          float wx = smoothstep(${curtain ? '0.06' : '0.24'} - fw.x, ${curtain ? '0.06' : '0.24'} + fw.x, f.x) - smoothstep(${curtain ? '0.94' : '0.76'} - fw.x, ${curtain ? '0.94' : '0.76'} + fw.x, f.x);
          float wy = smoothstep(${curtain ? '0.08' : '0.28'} - fw.y, ${curtain ? '0.08' : '0.28'} + fw.y, f.y) - smoothstep(${curtain ? '0.92' : '0.82'} - fw.y, ${curtain ? '0.92' : '0.82'} + fw.y, f.y);
          gWin = wall * step(0.0, cell.y) * clamp(wx, 0.0, 1.0) * clamp(wy, 0.0, 1.0);
          float blind = step(0.72, fract(sin(dot(floor(cell), vec2(12.9898, 78.233))) * 43758.5453));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(uGlass, vec3(0.86, 0.84, 0.78), blind * 0.6), gWin);
        }`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.14, gWin);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.35, gWin);');
  };
  m.customProgramCacheKey = () => (curtain ? 'win-curtain' : 'win-facade');
  return m;
}

const facade = (c: string) => cached(`f${c}`, () => windowed(c, false));
const curtain = (c: string) => cached(`c${c}`, () => windowed(c, true));
const paint = (c: string, rough = 0.7, metal = 0) => cached(`p${c}${rough}${metal}`, () => new MeshStandardMaterial({ color: c, roughness: rough, metalness: metal }));
const metal = () => paint('#b9bfc6', 0.35, 1);
const gold = () => paint('#d9ab4c', 0.3, 1);
const glass = () => paint('#2c4150', 0.1, 0.5);
const roof = () => paint('#8a8d91', 0.92);
const glow = (c: string) => cached(`g${c}`, () => new MeshStandardMaterial({ color: c, emissive: new Color(c), emissiveIntensity: 1.6, roughness: 0.4 }));

// ---------------------------------------------------------------------------
// The builder: geometry per material, merged at the end.
// ---------------------------------------------------------------------------

class Kit {
  private parts = new Map<Material, BufferGeometry[]>();
  readonly extras: Group[] = [];

  add(geo: BufferGeometry, mat: Material, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (rx) g.rotateX(rx);
    if (rz) g.rotateZ(rz);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    const list = this.parts.get(mat) ?? [];
    list.push(g);
    this.parts.set(mat, list);
    return this;
  }

  /** A box standing on y = y0 (bottom face at y0). */
  box(w: number, h: number, d: number, mat: Material, x = 0, y0 = 0, z = 0, ry = 0) {
    return this.add(new BoxGeometry(w, h, d), mat, x, y0 + h / 2, z, ry);
  }

  cyl(rt: number, rb: number, h: number, mat: Material, x = 0, y0 = 0, z = 0, seg = 16) {
    return this.add(new CylinderGeometry(rt, rb, h, seg), mat, x, y0 + h / 2, z);
  }

  build(): Group {
    const g = new Group();
    for (const [mat, list] of this.parts) {
      const mesh = new Mesh(mergeGeometries(list)!, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    }
    for (const e of this.extras) g.add(e);
    return g;
  }
}

function gable(w: number, h: number, d: number): BufferGeometry {
  const s = new Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(0, h);
  s.closePath();
  return new ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
}

let crownGeo: BufferGeometry | null = null;
function crown(): BufferGeometry {
  if (crownGeo) return crownGeo;
  const geo = mergeVertices(new IcosahedronGeometry(1, 2));
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const k = 1 + 0.12 * Math.sin(x * 5.1 + y * 3.7) * Math.cos(z * 4.3 - y * 2.2);
    pos.setXYZ(i, x * k, y * k * 0.9, z * k);
  }
  geo.computeVertexNormals();
  crownGeo = geo;
  return geo;
}

function tree(k: Kit, x: number, z: number, s = 1, shade = '#5a9a43') {
  k.cyl(0.05 * s, 0.07 * s, 0.5 * s, paint('#6b4a32', 0.9), x, 0, z, 7);
  k.add(crown().clone().scale(0.42 * s, 0.42 * s, 0.42 * s), paint(shade, 0.85), x, 0.78 * s, z);
}

/** A flag on a pole in the owner's colour. */
function flag(k: Kit, color: string, x: number, y0: number, z: number) {
  k.cyl(0.015, 0.015, 0.6, metal(), x, y0, z, 6);
  k.box(0.26, 0.16, 0.01, paint(color, 0.8), x + 0.14, y0 + 0.42, z);
}

/** A striped awning over the shop front in the owner's colour. */
function awning(k: Kit, color: string, w: number, y: number, z: number) {
  k.add(new BoxGeometry(w, 0.03, 0.3), paint(color, 0.75), 0, y, z + 0.13, 0, 0.32);
  k.box(w, 0.06, 0.01, paint('#f4f2ec', 0.75), 0, y - 0.1, z + 0.27);
}

function car(k: Kit, x: number, z: number, color: string, ry = 0) {
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  const at = (dx: number, dz: number): [number, number] => [x + dx * c + dz * s, z - dx * s + dz * c];
  const [bx, bz] = at(0, 0);
  k.box(0.42, 0.1, 0.2, paint(color, 0.35, 0.3), bx, 0.04, bz, ry);
  k.box(0.24, 0.08, 0.18, glass(), bx - 0.02 * c, 0.14, bz + 0.02 * s, ry);
  for (const [dx, dz] of [
    [-0.13, 0.1],
    [0.13, 0.1],
    [-0.13, -0.1],
    [0.13, -0.1],
  ] as const) {
    const [wx, wz] = at(dx, dz);
    k.add(new CylinderGeometry(0.045, 0.045, 0.04, 10), paint('#202225', 0.8), wx, 0.045, wz, ry, Math.PI / 2);
  }
}

// ---------------------------------------------------------------------------
// Firms by industry, growing with their plant level (0 = a shop, 5 = the flagship tower).
// ---------------------------------------------------------------------------

const STYLE: Record<GroupId, { wall: string; trim: string; sign: string }> = {
  street: { wall: '#c4644a', trim: '#f0e4cf', sign: '#e9893a' },
  coffee: { wall: '#dccbb0', trim: '#5c3b2a', sign: '#8a5a3c' },
  fresh: { wall: '#ece6d3', trim: '#4e8a3a', sign: '#7cc74a' },
  health: { wall: '#f2f4f3', trim: '#2c9e98', sign: '#3fc7c0' },
  fun: { wall: '#454b59', trim: '#f2d04c', sign: '#e24fa0' },
  tech: { wall: '#9fb4c6', trim: '#2f3b47', sign: '#4f7cff' },
  luxury: { wall: '#e7ddc7', trim: '#b8913f', sign: '#d9b45a' },
};

const FLOORS = [1, 2, 3, 4, 6, 11];

function firm(group: GroupId, level: number, owner: string, wide: number): Group {
  const k = new Kit();
  const st = STYLE[group];
  const floors = FLOORS[Math.max(0, Math.min(5, level))];
  if (level >= 5) return tower(group, owner);
  const w = Math.min(wide, 1.15 + level * 0.12);
  const d = 0.72 + Math.min(level, 3) * 0.08;
  const h = BASE + floors * FLOOR;
  const z0 = 0.05;
  // Plinth, walls with windows, a cornice and a roof with plant on it.
  k.box(w + 0.06, BASE, d + 0.06, paint(st.trim, 0.8), 0, 0, z0);
  k.box(w, h - BASE, d, facade(st.wall), 0, BASE, z0);
  k.box(w + 0.05, 0.05, d + 0.05, paint(st.trim, 0.7), 0, h, z0);
  k.box(w - 0.06, 0.02, d - 0.06, roof(), 0, h + 0.05, z0);
  // Shop front: glass, a door and a fascia sign in the industry's colour.
  k.box(w * 0.78, 0.2, 0.02, glass(), 0, BASE + 0.02, z0 + d / 2 + 0.005);
  k.box(0.12, 0.22, 0.025, paint(st.trim, 0.6), w * 0.28, BASE, z0 + d / 2 + 0.01);
  k.box(w * 0.8, 0.07, 0.03, paint(st.sign, 0.5), 0, BASE + 0.25, z0 + d / 2 + 0.015);
  awning(k, owner, w * 0.86, BASE + 0.25, z0 + d / 2);
  // Roof clutter: an AC unit and a vent, a water tank on taller blocks.
  k.box(0.18, 0.1, 0.14, metal(), -w * 0.22, h + 0.07, z0 - 0.08);
  k.cyl(0.03, 0.03, 0.12, metal(), w * 0.25, h + 0.07, z0 + 0.1, 8);
  if (floors >= 3) {
    k.cyl(0.1, 0.1, 0.18, paint('#8b6b4a', 0.85), w * 0.2, h + 0.17, z0 - 0.12, 12);
    k.add(new ConeGeometry(0.11, 0.08, 12), paint('#6f5a45', 0.85), w * 0.2, h + 0.39, z0 - 0.12);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl(0.008, 0.008, 0.1, metal(), w * 0.2 + sx * 0.07, h + 0.07, z0 - 0.12 + sz * 0.07, 4);
  }
  if (level >= 1) flag(k, owner, -w * 0.36, h + 0.07, z0 + 0.12);
  // Industry touches.
  if (group === 'coffee' || group === 'street')
    for (const x of [-0.38, 0.38]) {
      k.cyl(0.06, 0.06, 0.012, paint('#f4f2ec', 0.6), x, 0.13, 0.7, 12);
      k.cyl(0.008, 0.008, 0.13, metal(), x, 0, 0.7, 6);
    }
  if (group === 'fresh')
    ['#d9452f', '#f0b429', '#7cc74a'].forEach((c, i) => k.box(0.16, 0.08, 0.12, paint(c, 0.8), -0.3 + i * 0.2, 0, z0 + d / 2 + 0.12));
  if (group === 'health') {
    k.box(0.22, 0.06, 0.03, paint(st.trim, 0.5), 0, h - 0.2, z0 + d / 2 + 0.015);
    k.box(0.06, 0.22, 0.03, paint(st.trim, 0.5), 0, h - 0.28, z0 + d / 2 + 0.015);
  }
  if (group === 'fun') {
    k.box(w * 0.9, 0.16, 0.05, paint(st.sign, 0.45), 0, h + 0.07, z0 + d / 2 - 0.02);
    for (let i = 0; i < 7; i++) k.add(new SphereGeometry(0.018, 8, 6), glow('#ffe7a3'), -w * 0.4 + (i * w * 0.8) / 6, h + 0.27, z0 + d / 2 + 0.01);
  }
  if (group === 'luxury') for (const x of [-0.3, -0.1, 0.1, 0.3]) k.cyl(0.03, 0.03, 0.24, paint('#f3ecdc', 0.55), x * w, BASE, z0 + d / 2 + 0.06, 10);
  if (group === 'tech') k.box(w * 0.5, 0.04, d * 0.5, paint('#2b3440', 0.4, 0.4), 0, h + 0.07, z0);
  return k.build();
}

/** The flagship: a slender tower on a podium, crowned in the owner's colour, with a blinking beacon. */
function tower(group: GroupId, owner: string): Group {
  const k = new Kit();
  const st = STYLE[group];
  const glassy = group === 'tech' || group === 'health' || group === 'fun';
  k.box(1.5, 0.3, 0.95, paint(st.trim, 0.75), 0, 0, 0.05);
  k.box(1.25, 0.32, 0.8, facade(st.wall), 0, 0.3, 0.05);
  const shaft = glassy ? curtain('#9fc2d8') : facade(st.wall);
  k.box(0.9, 2.9, 0.62, shaft, 0, 0.62, 0.02);
  k.box(0.72, 0.9, 0.5, shaft, 0, 3.52, 0.02);
  k.box(0.76, 0.06, 0.54, paint(owner, 0.5), 0, 4.42, 0.02);
  k.box(0.5, 0.16, 0.36, paint(st.trim, 0.6), 0, 4.48, 0.02);
  k.cyl(0.015, 0.02, 0.8, metal(), 0, 4.64, 0.02, 6);
  k.box(1.3, 0.05, 0.85, paint(st.sign, 0.5), 0, 0.62, 0.05);
  const beacon = new Mesh(new SphereGeometry(0.04, 10, 8), glow('#ff4433'));
  beacon.position.set(0, 5.46, 0.02);
  beacon.name = 'beacon';
  const g = k.build();
  g.add(beacon);
  return g;
}

/** An empty lot: a For Sale board on a post. */
function forSale(price: number): Group {
  const k = new Kit();
  k.cyl(0.012, 0.012, 0.42, paint('#f4f2ec', 0.6), 0.45, 0, 0.25, 6);
  k.box(0.44, 0.26, 0.02, paint('#f8f6f0', 0.6), 0.45, 0.28, 0.25);
  k.box(0.44, 0.07, 0.022, paint(price >= 200 ? '#2f6fd6' : '#d9452f', 0.6), 0.45, 0.47, 0.25);
  k.box(0.16, 0.012, 0.12, paint('#9c8f78', 0.95), -0.4, 0, -0.2);
  return k.build();
}

// ---------------------------------------------------------------------------
// Landmarks for the spaces nobody builds on.
// ---------------------------------------------------------------------------

function columns(k: Kit, n: number, w: number, h: number, z: number, y0: number, mat: Material) {
  for (let i = 0; i < n; i++) k.cyl(0.045, 0.05, h, mat, -w / 2 + (i * w) / (n - 1), y0, z, 12);
}

function temple(k: Kit, w: number, d: number, stone: string, roofTone: string) {
  const s = paint(stone, 0.75);
  k.box(w + 0.2, 0.06, d + 0.2, s, 0, 0, 0);
  k.box(w + 0.1, 0.06, d + 0.1, s, 0, 0.06, 0);
  k.box(w * 0.9, 0.55, d * 0.6, facade(stone), 0, 0.12, -d * 0.12);
  columns(k, 6, w * 0.92, 0.5, d / 2 - 0.08, 0.12, paint('#f6f2e8', 0.55));
  k.box(w + 0.05, 0.08, d + 0.02, s, 0, 0.62, 0);
  k.add(gable(w + 0.05, 0.24, 0.06), s, 0, 0.7, d / 2 - 0.02);
  k.box(w, 0.06, d, paint(roofTone, 0.8), 0, 0.7, 0);
}

function landmark(space: number, owner: string | null): Group {
  const sp = SPACES[space];
  const k = new Kit();
  switch (sp.kind) {
    case 'start': {
      temple(k, 2.2, 1.3, '#ece6da', '#8a8d91');
      k.box(0.36, 0.3, 0.36, paint('#ece6da', 0.7), 0, 0.76, -0.1);
      k.add(new ConeGeometry(0.3, 0.26, 4), paint('#6f7378', 0.8), 0, 1.19, -0.1, Math.PI / 4);
      k.add(new SphereGeometry(0.11, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), gold(), 0, 0.98, -0.1, 0, Math.PI);
      break;
    }
    case 'court': {
      temple(k, 2, 1.3, '#e9e3d6', '#8a8d91');
      k.cyl(0.38, 0.4, 0.22, paint('#e9e3d6', 0.7), 0, 0.76, -0.15, 24);
      k.add(new SphereGeometry(0.38, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), paint('#6fa58e', 0.6, 0.3), 0, 0.98, -0.15);
      k.cyl(0.01, 0.01, 0.2, gold(), 0, 1.36, -0.15, 6);
      break;
    }
    case 'park': {
      k.cyl(0.55, 0.55, 0.02, paint('#4f87b8', 0.08, 0.2), 0.3, 0.01, 0.05, 32);
      k.add(new TorusGeometry(0.56, 0.04, 8, 32), paint('#c9c2b4', 0.8), 0.3, 0.03, 0.05, 0, Math.PI / 2);
      tree(k, -0.9, -0.45, 1.1, '#4f8f3a');
      tree(k, -0.6, 0.55, 0.9, '#6aa84f');
      tree(k, 1.0, -0.55, 1.0, '#5fa045');
      k.cyl(0.32, 0.32, 0.04, paint('#f2efe7', 0.7), -0.9, 0.36, 0.2, 8);
      for (let i = 0; i < 6; i++) k.cyl(0.012, 0.012, 0.36, paint('#f2efe7', 0.7), -0.9 + Math.cos(i) * 0.28, 0, 0.2 + Math.sin(i) * 0.28, 6);
      k.add(new ConeGeometry(0.36, 0.2, 8), paint('#7a9e7e', 0.7), -0.9, 0.5, 0.2);
      break;
    }
    case 'raid': {
      k.box(1.6, 0.9, 0.9, facade('#4a5a72'), 0, 0, -0.25);
      k.box(1.66, 0.06, 0.96, paint('#2b3443', 0.6), 0, 0.9, -0.25);
      k.box(1.62, 0.07, 0.02, paint('#2f6fd6', 0.5), 0, 0.62, 0.21);
      car(k, -0.4, 0.55, '#f4f4f2');
      k.box(0.14, 0.03, 0.06, glow('#3a7bff'), -0.43, 0.22, 0.55);
      k.box(0.06, 0.03, 0.06, glow('#ff3b30'), -0.33, 0.22, 0.55);
      flag(k, '#2f6fd6', 0.6, 0.96, -0.3);
      break;
    }
    case 'salesTax':
    case 'carbonTax': {
      k.box(1.3, 0.62, 0.72, facade('#c9cdd1'), 0, 0, 0.0);
      k.box(1.34, 0.05, 0.76, paint('#6c7177', 0.6), 0, 0.62, 0.0);
      k.box(0.9, 0.16, 0.03, paint(sp.kind === 'salesTax' ? '#c1462f' : '#5b6b63', 0.5), 0, 0.42, 0.38);
      if (sp.kind === 'carbonTax') {
        // A wind turbine whose rotor turns.
        k.cyl(0.02, 0.035, 1.5, paint('#f3f3f1', 0.5), 0.75, 0, -0.3, 10);
        const rotor = new Group();
        rotor.name = 'spin';
        rotor.position.set(0.75, 1.52, -0.25);
        for (let i = 0; i < 3; i++) {
          const blade = new Mesh(new BoxGeometry(0.035, 0.55, 0.012).translate(0, 0.27, 0), paint('#f3f3f1', 0.5));
          blade.rotation.z = (i * Math.PI * 2) / 3;
          blade.castShadow = true;
          rotor.add(blade);
        }
        k.extras.push(rotor);
      }
      break;
    }
    case 'shock': {
      k.box(1.2, 0.7, 0.75, facade('#d8cbc1'), 0, 0, -0.05);
      k.box(1.24, 0.05, 0.79, paint('#7a6d63', 0.6), 0, 0.7, -0.05);
      k.box(0.7, 0.36, 0.04, paint('#1f2326', 0.4), 0, 0.75, 0.2);
      k.box(0.6, 0.28, 0.01, glow('#ff5a3c'), 0, 0.79, 0.225);
      k.add(new SphereGeometry(0.16, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), paint('#eceeef', 0.5), -0.4, 0.75, -0.2, 0, -0.9);
      break;
    }
    case 'policy': {
      temple(k, 1.6, 1.1, '#e1e6ee', '#7d8794');
      flag(k, '#3157c9', 0.55, 0.76, -0.2);
      break;
    }
    case 'network': {
      if (sp.name === 'Freight Rail') {
        k.box(2, 0.02, 0.32, paint('#6d6257', 0.9), 0, 0, 0.32);
        for (const z of [0.26, 0.38]) k.box(2, 0.02, 0.015, metal(), 0, 0.02, z);
        ['#c5453a', '#3d6fb6', '#e0a83a'].forEach((c, i) => k.box(0.5, 0.2, 0.2, paint(c, 0.5, 0.2), -0.6 + i * 0.56, 0.04, 0.32));
        k.box(1.6, 0.04, 0.5, paint('#3f4a52', 0.6), 0, 0.6, -0.2);
        for (const x of [-0.7, 0, 0.7]) k.cyl(0.025, 0.025, 0.6, metal(), x, 0, -0.2, 8);
        k.box(1.1, 0.4, 0.4, facade('#b8a48a'), 0, 0, -0.45);
      } else if (sp.name === 'Fiber Network') {
        k.box(1.1, 0.7, 0.7, facade('#cfd6dc'), -0.35, 0, -0.1);
        for (const [x, z] of [
          [0.55, -0.15],
          [0.85, -0.15],
          [0.55, 0.15],
          [0.85, 0.15],
        ])
          k.add(new CylinderGeometry(0.012, 0.03, 2.2, 6), paint('#d9dde1', 0.4, 0.6), x, 1.1, z, 0, (0.7 - x) * 0.1, (z > 0 ? -1 : 1) * 0.04);
        k.cyl(0.08, 0.08, 0.06, paint('#e8eaec', 0.5), 0.7, 1.9, 0, 12);
        k.box(0.03, 0.18, 0.12, glow('#ff4433'), 0.7, 2.22, 0);
      } else if (sp.name === 'Cargo Port') {
        ['#c5453a', '#2f6fd6', '#2e9e5b', '#e0a83a', '#8a5cc7', '#d9452f'].forEach((c, i) =>
          k.box(0.5, 0.2, 0.22, paint(c, 0.6, 0.3), -0.6 + (i % 3) * 0.55, 0.0 + Math.floor(i / 3) * 0.2, 0.25),
        );
        for (const x of [-0.85, 0.85]) k.box(0.06, 1.3, 0.06, paint('#e0a83a', 0.5, 0.3), x, 0, -0.35);
        k.box(1.8, 0.08, 0.1, paint('#e0a83a', 0.5, 0.3), 0, 1.3, -0.35);
        k.box(0.12, 0.6, 0.02, metal(), 0.2, 0.7, -0.35);
      } else {
        k.cyl(0.14, 0.18, 1.3, paint('#e6e8ea', 0.6), 0.65, 0, -0.2, 16);
        k.cyl(0.28, 0.26, 0.22, glass(), 0.65, 1.3, -0.2, 16);
        k.cyl(0.3, 0.3, 0.04, paint('#5e666e', 0.6), 0.65, 1.52, -0.2, 16);
        k.box(0.9, 0.035, 0.12, paint('#f3f4f5', 0.4, 0.2), -0.3, 0.18, 0.2);
        k.box(0.12, 0.035, 0.7, paint('#f3f4f5', 0.4, 0.2), -0.3, 0.18, 0.2);
        k.box(0.1, 0.16, 0.03, paint('#d9452f', 0.5), -0.68, 0.2, 0.2);
        k.box(0.8, 0.01, 0.12, paint('#3a3d40', 0.9), -0.3, 0, 0.2);
      }
      if (owner) flag(k, owner, -0.9, 0.02, -0.55);
      break;
    }
    case 'utility': {
      if (sp.name === 'Power Grid') {
        k.box(1.1, 0.6, 0.7, facade('#b9b3a8'), -0.35, 0, -0.1);
        for (const x of [0.4, 0.75]) k.cyl(0.1, 0.13, 1.4, paint('#c9c4ba', 0.8), x, 0, -0.2, 14);
        for (const x of [0.4, 0.75]) k.cyl(0.105, 0.105, 0.1, paint('#c84a3a', 0.6), x, 1.2, -0.2, 14);
        k.box(0.5, 0.25, 0.25, paint('#7e858c', 0.5, 0.6), 0.55, 0, 0.35);
      } else {
        for (const [x, z] of [
          [0.35, -0.35],
          [0.85, -0.35],
          [0.35, 0.15],
          [0.85, 0.15],
        ])
          k.cyl(0.02, 0.025, 1.1, paint('#8d6e4e', 0.8), x, 0, z, 6);
        k.cyl(0.38, 0.38, 0.45, paint('#9a7a58', 0.85), 0.6, 1.1, -0.1, 20);
        k.add(new ConeGeometry(0.4, 0.22, 20), paint('#6e5640', 0.85), 0.6, 1.66, -0.1);
        k.box(0.8, 0.45, 0.6, facade('#d3d8dc'), -0.5, 0, 0.0);
      }
      if (owner) flag(k, owner, -0.95, 0.02, -0.5);
      break;
    }
    default:
      break;
  }
  return k.build();
}

/** The model for a space in its current state. */
export function makeSite(space: number, level: number, owner: string | null): Group {
  const sp = SPACES[space];
  if (sp.kind === 'property') return owner ? firm(sp.group as GroupId, level, owner, 1.7) : forSale(sp.price ?? 0);
  return landmark(space, owner);
}
