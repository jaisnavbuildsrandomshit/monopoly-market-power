import {
  BufferGeometry,
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  type Material,
} from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SPACES } from '../engine/board';
import { block, crown, rooftop, type Facade } from './cityKit';
import { FLOOR, G, Kit, M, rng, signMesh } from './kit';

// Landmarks and the small things that bring a model city to life: fluted columns, flags, people,
// vehicles and trees. Shared shapes are built once and flagged so rebuilt sites never dispose them.

const shared = <T extends BufferGeometry>(g: T): T => {
  g.userData.shared = true;
  return g;
};

let flutedGeo: BufferGeometry | null = null;
function fluted(): BufferGeometry {
  if (flutedGeo) return flutedGeo;
  const g = new CylinderGeometry(1, 1, 1, 48, 1);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    if (Math.hypot(x, z) < 0.5) continue;
    const k = 1 - 0.08 * Math.abs(Math.cos(Math.atan2(x, z) * 10)) ** 2;
    pos.setXYZ(i, x * k, pos.getY(i), z * k);
  }
  g.computeVertexNormals();
  flutedGeo = shared(g);
  return g;
}

let leafGeo: BufferGeometry | null = null;
function leaf(): BufferGeometry {
  if (leafGeo) return leafGeo;
  const g = mergeVertices(new IcosahedronGeometry(1, 3));
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const k = 1 + 0.14 * Math.sin(x * 5.3 + y * 3.1) * Math.cos(z * 4.7 - y * 2.3) + 0.05 * Math.sin(x * 13 + z * 11);
    pos.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  leafGeo = shared(g);
  return g;
}

/** A Doric-ish column: plinth, base, fluted shaft, echinus and abacus. */
export function column(k: Kit, m: Material, x: number, y0: number, z: number, r: number, h: number) {
  k.ib(m, r * 2.8, h * 0.05, r * 2.8, x, y0 + h * 0.025, z);
  k.post(m, r * 1.35, h * 0.04, x, y0 + h * 0.05, z, 24);
  k.put(fluted(), m, x, y0 + h * 0.5, z, r, h * 0.82, r);
  k.post(m, r * 1.45, h * 0.035, x, y0 + h * 0.91, z, 24);
  k.ib(m, r * 3, h * 0.05, r * 3, x, y0 + h * 0.97, z);
}

/** A flag on a pole, the cloth caught in the breeze. */
export function flag(k: Kit, color: string, x: number, y0: number, z: number, h = 0.6) {
  k.post(M.metal(), 0.011, h, x, y0, z);
  k.ball(M.gold(), 0.017, x, y0 + h + 0.014, z);
  for (let i = 0; i < 4; i++)
    k.ib(M.paint(color, 0.8), 0.07, 0.16, 0.008, x + 0.045 + i * 0.066, y0 + h - 0.1 + Math.sin(i * 1.3) * 0.006, z + Math.sin(i * 1.7) * 0.016, Math.cos(i * 1.7) * 0.3);
}

const SKIN = ['#f1c8a5', '#d9a47a', '#a8714d', '#6e4630', '#f5d6bc'];
const SHIRTS = ['#d9452f', '#2f6fd6', '#f2b632', '#2e9e5b', '#f4f2ec', '#8a5cc7', '#1f2326', '#e07b39', '#3fc7c0', '#e24fa0'];
const PANTS = ['#2a2f3a', '#3d4f6e', '#5c4b3a', '#1f2326', '#6b6f75', '#8c6d4f'];
const HAIR = ['#2b1d14', '#5b3a22', '#c99a5b', '#1a1a1a', '#8e8e8e'];

/** A scale figure about 1:500: legs, torso, arms, head and hair. */
export function person(k: Kit, x: number, z: number, heading: number, rnd: () => number, s = 1) {
  const h = (0.13 + rnd() * 0.025) * s;
  const shirt = M.paint(SHIRTS[Math.floor(rnd() * SHIRTS.length)], 0.8);
  const pants = M.paint(PANTS[Math.floor(rnd() * PANTS.length)], 0.8);
  const skin = M.paint(SKIN[Math.floor(rnd() * SKIN.length)], 0.7);
  const c = Math.cos(heading);
  const sn = Math.sin(heading);
  const stride = (rnd() - 0.5) * 0.3;
  for (const side of [-1, 1]) k.put(G.cyl6, pants, x + c * side * 0.009, h * 0.23, z - sn * side * 0.009, 0.0075 * s, h * 0.46, 0.0075 * s, heading, side * stride);
  k.put(G.cyl12, shirt, x, h * 0.62, z, 0.017 * s, h * 0.32, 0.012 * s, heading);
  for (const side of [-1, 1]) k.put(G.cyl6, shirt, x + c * side * 0.022, h * 0.6, z - sn * side * 0.022, 0.0055 * s, h * 0.28, 0.0055 * s, heading, -side * stride, side * 0.12);
  k.ball(skin, 0.015 * s, x, h * 0.87, z);
  if (rnd() < 0.75) k.ball(M.paint(HAIR[Math.floor(rnd() * HAIR.length)], 0.8), 0.0158 * s, x, h * 0.892, z, 0.7);
}

type VehicleKind = 'car' | 'van' | 'police' | 'taxi' | 'bus';

/** A detailed little vehicle: body, cabin, glazing, wheels with hubs, lights, and its livery. */
export function vehicle(k: Kit, x: number, z: number, ry: number, kind: VehicleKind, color = '#d9452f') {
  const L = kind === 'bus' ? 0.62 : kind === 'van' || kind === 'police' ? 0.36 : 0.3;
  const W = kind === 'bus' ? 0.17 : 0.15;
  const H = kind === 'bus' ? 0.17 : kind === 'van' ? 0.14 : 0.085;
  const body = M.paint(kind === 'police' ? '#f4f4f2' : kind === 'taxi' ? '#f2c230' : color, 0.28, 0.35);
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  const P = (dx: number, dz: number): [number, number] => [x + dx * c + dz * s, z - dx * s + dz * c];
  let [px, pz] = P(0, 0);
  k.ib(body, L, H * 0.55, W, px, 0.03 + H * 0.275, pz, ry);
  const car = kind === 'car' || kind === 'taxi' || kind === 'police';
  const cabL = car ? L * 0.56 : L * 0.94;
  [px, pz] = P(car ? -L * 0.05 : -L * 0.02, 0);
  k.ib(body, cabL, H * 0.46, W * 0.92, px, 0.03 + H * 0.55 + H * 0.23, pz, ry);
  k.ib(M.glass(), cabL + 0.004, H * 0.28, W * 0.94, px, 0.03 + H * 0.55 + H * 0.25, pz, ry);
  for (const [dx, dz] of [
    [L * 0.32, W / 2],
    [-L * 0.32, W / 2],
    [L * 0.32, -W / 2],
    [-L * 0.32, -W / 2],
  ]) {
    const [wx, wz] = P(dx, dz);
    k.put(G.cyl12, M.rubber(), wx, 0.032, wz, 0.032, 0.024, 0.032, ry, Math.PI / 2);
    k.put(G.cyl12, M.metal(), wx, 0.032, wz, 0.016, 0.027, 0.016, ry, Math.PI / 2);
  }
  for (const side of [-1, 1]) {
    const [hx, hz] = P(L / 2, side * W * 0.34);
    k.ball(M.glow('#fff3c4', 1.1), 0.011, hx, 0.03 + H * 0.32, hz);
    const [tx, tz] = P(-L / 2, side * W * 0.34);
    k.ball(M.glow('#ff3b2e', 0.9), 0.009, tx, 0.03 + H * 0.32, tz);
  }
  if (kind === 'police') {
    [px, pz] = P(0, 0);
    k.ib(M.paint('#2f6fd6', 0.4), L + 0.002, H * 0.12, W + 0.002, px, 0.03 + H * 0.34, pz, ry);
    const [lx, lz] = P(-L * 0.05, W * 0.18);
    const [rx, rz] = P(-L * 0.05, -W * 0.18);
    k.ib(M.glow('#3a7bff', 2.4), 0.04, 0.016, 0.05, lx, 0.03 + H * 1.02 + 0.01, lz, ry);
    k.ib(M.glow('#ff3b30', 2.4), 0.04, 0.016, 0.05, rx, 0.03 + H * 1.02 + 0.01, rz, ry);
  }
  if (kind === 'taxi') {
    const [tx, tz] = P(-L * 0.05, 0);
    k.ib(M.glow('#fff6cf', 0.8), 0.06, 0.018, 0.03, tx, 0.03 + H + 0.01, tz, ry);
  }
}

const GREENS = ['#4f8f3a', '#5fa045', '#3f7d35', '#6aa84f', '#578f3c', '#7ab35b'];

/** A tree with a branching trunk and a crown of overlapping leaf clusters. */
export function tree(k: Kit, x: number, z: number, s: number, rnd: () => number) {
  const bark = M.paint('#6b4a32', 0.9);
  k.put(G.cyl6, bark, x, 0.2 * s, z, 0.026 * s, 0.4 * s, 0.026 * s);
  for (let b = 0; b < 3; b++) {
    const a = rnd() * Math.PI * 2;
    k.rod(bark, 0.012 * s, [x, 0.3 * s, z], [x + Math.cos(a) * 0.11 * s, 0.5 * s, z + Math.sin(a) * 0.11 * s]);
  }
  const n = 6 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd();
    const rr = (0.08 + rnd() * 0.07) * s;
    const r = (0.1 + rnd() * 0.06) * s;
    k.put(leaf(), M.paint(GREENS[Math.floor(rnd() * GREENS.length)], 0.85), x + Math.cos(a) * rr, (0.5 + rnd() * 0.2) * s, z + Math.sin(a) * rr, r, r * 0.88, r, rnd() * 6);
  }
  k.put(leaf(), M.paint(GREENS[Math.floor(rnd() * GREENS.length)], 0.85), x, 0.7 * s, z, 0.13 * s, 0.12 * s, 0.13 * s, rnd() * 6);
}

export function bench(k: Kit, x: number, z: number, ry: number) {
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  for (let i = 0; i < 3; i++) k.ib(M.wood(), 0.16, 0.006, 0.014, x - s * (i * 0.016 - 0.016), 0.045, z - c * (i * 0.016 - 0.016), ry);
  k.ib(M.wood(), 0.16, 0.035, 0.006, x + s * 0.028, 0.068, z + c * 0.028, ry);
  for (const side of [-1, 1]) k.ib(M.dark(), 0.006, 0.045, 0.05, x + c * side * 0.07, 0.022, z - s * side * 0.07, ry);
}

export function lamp(k: Kit, x: number, z: number, h = 0.34) {
  k.post(M.dark(), 0.007, h, x, 0, z);
  k.post(M.dark(), 0.014, 0.01, x, 0, z, 12);
  k.ball(M.glow('#fff1cf', 1.4), 0.022, x, h + 0.02, z);
  k.add(new ConeGeometry(0.03, 0.025, 10), M.dark(), x, h + 0.048, z);
}

const stone = () => M.paint('#ece6da', 0.75);

/** A classical front: steps, a cella with windows, a colonnade, entablature, pediment and roof. */
function temple(k: Kit, w: number, d: number, cols: number, tone: string, rnd: () => number, frieze?: string) {
  const s = M.paint(tone, 0.75);
  for (let i = 0; i < 3; i++) k.box(w + 0.24 - i * 0.07, 0.035, d + 0.24 - i * 0.07, s, 0, i * 0.035, 0);
  const y0 = 0.105;
  const fac: Facade = { wall: s, trim: M.paint('#f6f2e8', 0.65), frame: M.paint('#3a3a3a', 0.5), glass: M.glass(), bay: 0.26, win: 0.4, tall: 0.62, sills: true, lintels: true };
  block(k, 0, -d * 0.14, w * 0.88, d * 0.66, y0, 2, fac, rnd);
  const ch = 2 * FLOOR;
  for (let i = 0; i < cols; i++) column(k, M.paint('#f6f2e8', 0.6), -w * 0.44 + (i * w * 0.88) / (cols - 1), y0, d / 2 - 0.08, 0.034, ch);
  k.box(w + 0.04, 0.05, d + 0.02, s, 0, y0 + ch, 0);
  k.box(w + 0.06, 0.06, d + 0.04, M.paint('#f6f2e8', 0.65), 0, y0 + ch + 0.05, 0);
  if (frieze) {
    const f = signMesh(frieze, tone, '#3a3328', w * 0.7, 0.05, 0.004);
    f.position.set(0, y0 + ch + 0.08, d / 2 + 0.022);
    k.extras.push(f);
  }
  const n = Math.floor(w / 0.05);
  for (let i = 0; i < n; i++) k.ib(s, 0.02, 0.02, 0.02, -w / 2 + (i + 0.5) * (w / n), y0 + ch + 0.125, d / 2 + 0.03);
  const gy = y0 + ch + 0.11;
  const tri = new Shape();
  tri.moveTo(-w / 2 - 0.03, 0);
  tri.lineTo(w / 2 + 0.03, 0);
  tri.lineTo(0, 0.26);
  tri.closePath();
  k.add(new ExtrudeGeometry(tri, { depth: d + 0.04, bevelEnabled: false }).translate(0, 0, -(d + 0.04) / 2), M.paint('#8a8d91', 0.85), 0, gy, 0);
  const inner = new Shape();
  inner.moveTo(-w / 2 + 0.06, 0.02);
  inner.lineTo(w / 2 - 0.06, 0.02);
  inner.lineTo(0, 0.21);
  inner.closePath();
  k.add(new ExtrudeGeometry(inner, { depth: 0.02, bevelEnabled: false }), M.paint('#d9d1c0', 0.75), 0, gy, d / 2 + 0.01);
  return gy + 0.26;
}

function dome(k: Kit, x: number, z: number, y0: number, r: number, tone = '#e9e3d6') {
  k.cyl(r, r * 1.02, r * 0.55, M.paint(tone, 0.7), x, y0, z, 32);
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    k.ib(M.glass(), r * 0.22, r * 0.3, 0.01, x + Math.cos(a) * r * 1.01, y0 + r * 0.28, z + Math.sin(a) * r * 1.01, -a + Math.PI / 2);
    k.ib(M.paint(tone, 0.7), 0.012, r * 0.55, 0.02, x + Math.cos(a + Math.PI / n) * r * 1.02, y0 + r * 0.275, z + Math.sin(a + Math.PI / n) * r * 1.02, -a);
  }
  k.add(new SphereGeometry(r * 1.02, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), M.copper(), x, y0 + r * 0.55, z);
  for (let i = 0; i < 12; i++) k.add(new TorusGeometry(r * 1.03, 0.006, 4, 24, Math.PI / 2), M.paint('#5e927c', 0.5, 0.4), x, y0 + r * 0.55, z, (i / 12) * Math.PI * 2, 0, Math.PI / 2);
  k.cyl(r * 0.18, r * 0.18, r * 0.25, M.paint(tone, 0.7), x, y0 + r * 1.55, z, 16);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    k.post(M.paint(tone, 0.7), 0.008, r * 0.22, x + Math.cos(a) * r * 0.16, y0 + r * 1.8, z + Math.sin(a) * r * 0.16);
  }
  k.add(new SphereGeometry(r * 0.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.copper(), x, y0 + r * 2.02, z);
  k.add(new ConeGeometry(0.012, 0.12, 8), M.gold(), x, y0 + r * 2.25, z);
}

function bellGroup(y: number, z: number): Object3D {
  const g = new Group();
  g.name = 'bell';
  g.position.set(0, y, z);
  const pts = [
    [0, 0],
    [0.1, 0],
    [0.095, 0.02],
    [0.07, 0.06],
    [0.06, 0.12],
    [0.05, 0.15],
    [0.02, 0.165],
    [0, 0.165],
  ].map(([a, b]) => new Vector2(a, b));
  const bell = new Mesh(new LatheGeometry(pts, 32), M.gold());
  bell.position.y = -0.17;
  bell.castShadow = true;
  g.add(bell);
  return g;
}

function cooling(): BufferGeometry {
  const pts: Vector2[] = [];
  for (let i = 0; i <= 24; i++) {
    const y = (i / 24) * 1.2;
    pts.push(new Vector2(0.2 * Math.sqrt(1 + ((y - 0.85) / 0.4) ** 2), y));
  }
  return new LatheGeometry(pts, 48);
}

function steamGroup(x: number, y: number, z: number): Object3D {
  const g = new Group();
  g.name = 'steam';
  g.position.set(x, y, z);
  const m = new MeshStandardMaterial({ color: '#ffffff', roughness: 1, transparent: true, opacity: 0.55, depthWrite: false });
  m.userData.owned = true;
  for (let i = 0; i < 7; i++) {
    const p = new Mesh(new SphereGeometry(0.12, 12, 8), m);
    p.userData.phase = i / 7;
    g.add(p);
  }
  return g;
}

function chartScreen(w: number, h: number): Mesh {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 144;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0d1418';
  g.fillRect(0, 0, 256, 144);
  g.strokeStyle = 'rgba(120,200,170,0.25)';
  for (let x = 0; x < 256; x += 32) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 144);
    g.stroke();
  }
  g.strokeStyle = '#ff4a3a';
  g.lineWidth = 5;
  g.beginPath();
  let y = 30;
  for (let x = 8; x < 250; x += 12) {
    y += Math.sin(x * 0.3) * 6 + 4;
    if (x === 8) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();
  g.fillStyle = '#ff4a3a';
  g.font = '800 26px "Bricolage Grotesque", system-ui, sans-serif';
  g.fillText('MARKET SHOCK', 12, 132);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  const m = new MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 1.2, roughness: 0.3 });
  m.userData.owned = true;
  return new Mesh(new PlaneGeometry(w, h), m);
}

function landmarkFor(space: number, owner: string | null): Object3D {
  const sp = SPACES[space];
  const k = new Kit();
  const rnd = rng(space * 31 + 17);
  switch (sp.kind) {
    case 'start': {
      const top = temple(k, 2.3, 1.25, 8, '#ece6da', rnd, 'EXCHANGE');
      // Belfry with the opening bell, which swings.
      const by = top - 0.02;
      for (const [sx, sz] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ])
        k.post(stone(), 0.014, 0.26, sx * 0.13, by, -0.12 + sz * 0.13);
      k.box(0.34, 0.03, 0.34, stone(), 0, by + 0.26, -0.12);
      k.add(new SphereGeometry(0.15, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.copper(), 0, by + 0.29, -0.12);
      k.extras.push(bellGroup(by + 0.25, -0.12));
      for (const x of [-1.05, 1.05]) flag(k, '#d29a14', x, 0.105, 0.55, 0.7);
      for (let i = 0; i < 9; i++) k.post(M.dark(), 0.004, 0.06, -1.15 + i * 0.29, 0, 0.75);
      for (let i = 0; i < 7; i++) person(k, -0.9 + rnd() * 1.8, 0.72 + rnd() * 0.05, rnd() * 6.28, rnd);
      break;
    }
    case 'court': {
      const top = temple(k, 2.1, 1.25, 6, '#e9e3d6', rnd, 'ANTITRUST COURT');
      dome(k, 0, -0.18, top - 0.12, 0.4);
      for (const x of [-0.95, 0.95]) lamp(k, x, 0.72, 0.36);
      break;
    }
    case 'park': {
      // Tiered fountain in a pond.
      k.cyl(0.62, 0.64, 0.05, M.paint('#c9c2b4', 0.8), 0.25, 0, 0.05, 48);
      k.cyl(0.58, 0.58, 0.012, M.water(), 0.25, 0.04, 0.05, 48);
      const fpts = [
        [0, 0],
        [0.06, 0],
        [0.05, 0.12],
        [0.2, 0.15],
        [0.21, 0.18],
        [0.05, 0.18],
        [0.035, 0.28],
        [0.11, 0.3],
        [0.115, 0.32],
        [0.03, 0.32],
        [0.02, 0.38],
        [0, 0.4],
      ].map(([a, b]) => new Vector2(a, b));
      k.add(new LatheGeometry(fpts, 32), M.paint('#d6cfc1', 0.7), 0.25, 0.04, 0.05);
      k.cyl(0.19, 0.19, 0.01, M.water(), 0.25, 0.205, 0.05, 32);
      k.cyl(0.1, 0.1, 0.01, M.water(), 0.25, 0.345, 0.05, 24);
      // Gazebo.
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        k.post(M.white(), 0.012, 0.3, -1.0 + Math.cos(a) * 0.26, 0.03, -0.25 + Math.sin(a) * 0.26);
        k.ib(M.white(), 0.2, 0.012, 0.012, -1.0 + Math.cos(a + 0.39) * 0.25, 0.14, -0.25 + Math.sin(a + 0.39) * 0.25, -a - 0.39 + Math.PI / 2);
      }
      k.cyl(0.3, 0.3, 0.03, M.white(), -1.0, 0, -0.25, 8);
      k.add(new ConeGeometry(0.36, 0.2, 8), M.paint('#7a9e7e', 0.7), -1.0, 0.43, -0.25);
      k.ball(M.gold(), 0.02, -1.0, 0.54, -0.25);
      for (const [tx, tz, ts] of [
        [-1.25, 0.45, 1.25],
        [1.15, -0.5, 1.15],
        [-0.45, -0.6, 1],
        [1.3, 0.4, 0.9],
        [-1.4, -0.55, 0.95],
      ])
        tree(k, tx, tz, ts, rnd);
      bench(k, 0.95, 0.15, -Math.PI / 2);
      bench(k, -0.4, 0.6, 0);
      lamp(k, 0.8, 0.55);
      lamp(k, -0.55, -0.15);
      for (let i = 0; i < 40; i++) k.ball(M.paint(['#e2554a', '#f2b632', '#f07fb0', '#ffffff'][i % 4], 0.8), 0.016, 0.95 + (rnd() - 0.5) * 0.3, 0.02, -0.15 + (rnd() - 0.5) * 0.25);
      for (let i = 0; i < 5; i++) person(k, -0.2 + rnd() * 1.1, 0.3 + rnd() * 0.4, rnd() * 6.28, rnd);
      break;
    }
    case 'raid': {
      const fac: Facade = { wall: M.paint('#4a5a72', 0.75), trim: M.paint('#d9dde2', 0.6), frame: M.paint('#d9dde2', 0.5), glass: M.glass(), bay: 0.24, win: 0.52, tall: 0.56, sills: true, courses: true, ac: 0.2 };
      const top = block(k, 0, -0.25, 1.7, 0.85, 0.03, 3, fac, rnd);
      const deck = crown(k, 0, -0.25, 1.7, 0.85, top, fac.trim, false);
      rooftop(k, 0, -0.25, 1.7, 0.85, deck, rnd, { antenna: true });
      const sign = signMesh('REGULATOR', '#2f6fd6', '#ffffff', 0.7, 0.07);
      sign.position.set(0, 0.32, 0.18 + 0.006);
      k.extras.push(sign);
      for (let i = 0; i < 3; i++) k.box(0.6 - i * 0.08, 0.03, 0.14 - i * 0.03, M.concrete(), 0, i * 0.03, 0.25);
      for (const x of [-0.36, 0.36]) {
        k.post(M.dark(), 0.007, 0.26, x, 0, 0.22);
        k.ball(M.glow('#3a7bff', 1.8), 0.025, x, 0.28, 0.22);
      }
      vehicle(k, -0.55, 0.58, 0.1, 'police');
      vehicle(k, 0.6, 0.58, -0.1, 'van', '#2b3443');
      flag(k, '#2f6fd6', 0.75, deck, -0.5);
      break;
    }
    case 'salesTax':
    case 'carbonTax': {
      const fac: Facade = { wall: M.paint('#d3d6d9', 0.75), trim: M.paint('#f2f2ee', 0.6), frame: M.paint('#4a5056', 0.5), glass: M.glass(), bay: 0.24, win: 0.48, tall: 0.6, sills: true, lintels: true, courses: true };
      const w = sp.kind === 'carbonTax' ? 1.05 : 1.5;
      const x0 = sp.kind === 'carbonTax' ? -0.4 : 0;
      const top = block(k, x0, -0.05, w, 0.75, 0.03, 2, fac, rnd);
      const deck = crown(k, x0, -0.05, w, 0.75, top, fac.trim, true);
      rooftop(k, x0, -0.05, w, 0.75, deck, rnd, {});
      const sign = signMesh(sp.kind === 'salesTax' ? 'SALES TAX' : 'CARBON TAX', sp.kind === 'salesTax' ? '#c1462f' : '#4f6b5d', '#ffffff', w * 0.6, 0.08);
      sign.position.set(x0, 0.42, 0.325 + 0.006);
      k.extras.push(sign);
      for (let i = 0; i < 2; i++) k.box(0.5 - i * 0.08, 0.03, 0.12 - i * 0.03, M.concrete(), x0, i * 0.03, 0.4);
      flag(k, '#c1462f', x0 + w / 2 - 0.1, deck, -0.3);
      if (sp.kind === 'carbonTax') {
        // A wind turbine whose rotor turns, and a field of solar panels.
        k.cyl(0.018, 0.04, 1.7, M.paint('#f3f3f1', 0.45), 0.7, 0, -0.35, 16);
        k.add(new CylinderGeometry(0.035, 0.03, 0.14, 12), M.paint('#f3f3f1', 0.45), 0.7, 1.72, -0.32, 0, Math.PI / 2);
        const rotor = new Group();
        rotor.name = 'spin';
        rotor.position.set(0.7, 1.72, -0.24);
        const hub = new Mesh(new SphereGeometry(0.03, 16, 12), M.paint('#f3f3f1', 0.45));
        rotor.add(hub);
        for (let i = 0; i < 3; i++) {
          const blade = new Shape();
          blade.moveTo(-0.012, 0);
          blade.quadraticCurveTo(-0.03, 0.18, -0.008, 0.62);
          blade.lineTo(0.004, 0.62);
          blade.quadraticCurveTo(0.02, 0.2, 0.014, 0);
          blade.closePath();
          const m = new Mesh(new ExtrudeGeometry(blade, { depth: 0.008, bevelEnabled: false }), M.paint('#f3f3f1', 0.45));
          m.rotation.z = (i * Math.PI * 2) / 3;
          m.castShadow = true;
          rotor.add(m);
        }
        k.extras.push(rotor);
        for (let r = 0; r < 3; r++)
          for (let c = 0; c < 3; c++) {
            const sx = 0.35 + c * 0.22;
            const sz = 0.15 + r * 0.17;
            k.ib(M.paint('#1d2f4f', 0.25, 0.4), 0.2, 0.008, 0.13, sx, 0.08, sz, 0, -0.4);
            k.post(M.dark(), 0.005, 0.06, sx, 0, sz - 0.03);
          }
      }
      break;
    }
    case 'shock': {
      const fac: Facade = { wall: M.paint('#2f3640', 0.6), trim: M.paint('#c9ced4', 0.5), frame: M.paint('#c9ced4', 0.4), glass: M.glass(), bay: 0.2, win: 0.7, tall: 0.6, mullion: true, courses: true };
      const top = block(k, 0, -0.1, 1.4, 0.8, 0.03, 3, fac, rnd);
      const deck = crown(k, 0, -0.1, 1.4, 0.8, top, fac.trim, false);
      const scr = chartScreen(0.9, 0.5);
      scr.position.set(0, 0.62, 0.31);
      k.extras.push(scr);
      k.ib(M.dark(), 0.96, 0.56, 0.03, 0, 0.62, 0.295);
      for (const [dx, dz] of [
        [-0.4, -0.25],
        [0.35, -0.3],
      ]) {
        k.post(M.dark(), 0.012, 0.12, dx, deck, dz);
        k.add(new SphereGeometry(0.15, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), M.white(), dx, deck + 0.2, dz + 0.02, 0.4, -0.9);
        k.rod(M.dark(), 0.004, [dx, deck + 0.18, dz], [dx, deck + 0.3, dz + 0.12]);
      }
      k.post(M.metal(), 0.01, 0.9, 0.55, deck, 0.1);
      for (const t of [0.3, 0.6, 0.9]) k.ball(M.glow('#ff3b30', 2), 0.014, 0.55, deck + t, 0.1);
      break;
    }
    case 'policy': {
      const top = temple(k, 1.7, 1.1, 6, '#e1e6ee', rnd, 'POLICY DESK');
      dome(k, 0, -0.12, top - 0.12, 0.3, '#e1e6ee');
      for (const x of [-0.75, 0.75]) flag(k, '#3157c9', x, 0.105, 0.5, 0.65);
      break;
    }
    case 'network': {
      if (sp.name === 'Freight Rail') freightRail(k, owner, rnd);
      else if (sp.name === 'Fiber Network') fiber(k, rnd);
      else if (sp.name === 'Cargo Port') port(k, owner, rnd);
      else airHub(k, owner, rnd);
      if (owner) flag(k, owner, -0.95, 0.02, -0.5);
      break;
    }
    case 'utility': {
      if (sp.name === 'Power Grid') powerPlant(k, rnd);
      else waterWorks(k, rnd);
      if (owner) flag(k, owner, -0.98, 0.02, -0.52);
      break;
    }
    default:
      break;
  }
  return k.build();
}

function freightRail(k: Kit, owner: string | null, rnd: () => number) {
  const zr = 0.36;
  k.box(2.1, 0.02, 0.3, M.paint('#7a6d60', 0.95), 0, 0, zr);
  for (let i = 0; i < 28; i++) k.ib(M.wood(), 0.025, 0.012, 0.22, -1.02 + i * 0.075, 0.026, zr);
  for (const dz of [-0.06, 0.06]) k.ib(M.metal(), 2.1, 0.014, 0.012, 0, 0.038, zr + dz);
  const cars: [number, string][] = [
    [-0.62, owner ?? '#c5453a'],
    [0.0, '#3d6fb6'],
    [0.6, '#e0a83a'],
  ];
  cars.forEach(([cx, color], i) => {
    const body = M.paint(color, 0.35, 0.25);
    k.ib(body, 0.54, 0.16, 0.17, cx, 0.13, zr);
    k.add(new CylinderGeometry(0.085, 0.085, 0.54, 16, 1, false, 0, Math.PI), body, cx, 0.21, zr, Math.PI / 2, 0, Math.PI / 2);
    k.ib(M.glass(), 0.46, 0.045, 0.172, cx, 0.17, zr);
    for (let w = 0; w < 6; w++) k.ib(body, 0.012, 0.046, 0.174, cx - 0.2 + w * 0.08, 0.17, zr);
    for (const dx of [-0.17, 0.17]) {
      k.ib(M.dark(), 0.14, 0.04, 0.15, cx + dx, 0.07, zr);
      for (const ex of [-0.04, 0.04]) for (const ez of [-0.07, 0.07]) k.put(G.cyl12, M.rubber(), cx + dx + ex, 0.055, zr + ez, 0.025, 0.012, 0.025, 0, Math.PI / 2);
    }
    if (i === 0) {
      k.rod(M.dark(), 0.004, [cx - 0.05, 0.3, zr], [cx + 0.05, 0.36, zr]);
      k.rod(M.dark(), 0.004, [cx + 0.05, 0.36, zr], [cx + 0.12, 0.3, zr]);
      k.ball(M.glow('#fff3c4', 1.6), 0.016, cx - 0.272, 0.15, zr);
    }
  });
  // Platform, canopy and station.
  k.box(1.9, 0.07, 0.22, M.concrete(), 0, 0, 0.08);
  for (const x of [-0.8, -0.27, 0.27, 0.8]) k.post(M.dark(), 0.012, 0.32, x, 0.07, 0.08);
  k.ib(M.paint('#3f4a52', 0.6), 1.95, 0.025, 0.3, 0, 0.4, 0.12, 0, 0.08);
  const fac: Facade = { wall: M.paint('#b8644a', 0.85), trim: M.paint('#efe4cf', 0.7), frame: M.paint('#2f4a3a', 0.5), glass: M.glass(), bay: 0.24, win: 0.5, tall: 0.6, sills: true, lintels: true };
  const top = block(k, 0, -0.35, 1.3, 0.42, 0.03, 2, fac, rnd);
  crown(k, 0, -0.35, 1.3, 0.42, top, fac.trim, true);
  const clock = signMesh('12:00', '#f4f2ec', '#22282a', 0.16, 0.16);
  clock.position.set(0, top - 0.1, -0.14 + 0.006);
  k.extras.push(clock);
  for (let i = 0; i < 4; i++) person(k, -0.7 + rnd() * 1.4, 0.06 + rnd() * 0.06, rnd() * 6.28, rnd);
}

function fiber(k: Kit, rnd: () => number) {
  const fac: Facade = { wall: M.paint('#cfd6dc', 0.7), trim: M.paint('#9aa3ab', 0.6), frame: M.paint('#5a636b', 0.5), glass: M.glass(), bay: 0.22, win: 0.5, tall: 0.5, ac: 0.4 };
  const top = block(k, -0.45, -0.1, 0.9, 0.7, 0.03, 2, fac, rnd);
  const deck = crown(k, -0.45, -0.1, 0.9, 0.7, top, fac.trim, false);
  rooftop(k, -0.45, -0.1, 0.9, 0.7, deck, rnd, { rail: true });
  // Lattice tower.
  const tx = 0.6;
  const tz = -0.05;
  const H = 2.4;
  const leg = (t: number) => 0.2 * (1 - t) + 0.05 * t;
  const corners: [number, number][] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  for (const [sx, sz] of corners) k.rod(M.paint('#d9dde1', 0.4, 0.6), 0.012, [tx + sx * leg(0), 0, tz + sz * leg(0)], [tx + sx * leg(1), H, tz + sz * leg(1)]);
  const levels = 10;
  for (let l = 0; l < levels; l++) {
    const t0 = l / levels;
    const t1 = (l + 1) / levels;
    for (let i = 0; i < 4; i++) {
      const [ax, az] = corners[i];
      const [bx, bz] = corners[(i + 1) % 4];
      k.rod(M.paint('#d9dde1', 0.4, 0.6), 0.005, [tx + ax * leg(t1), H * t1, tz + az * leg(t1)], [tx + bx * leg(t1), H * t1, tz + bz * leg(t1)]);
      k.rod(M.paint('#d9dde1', 0.4, 0.6), 0.004, [tx + ax * leg(t0), H * t0, tz + az * leg(t0)], [tx + bx * leg(t1), H * t1, tz + bz * leg(t1)]);
    }
  }
  for (const [dy, dr] of [
    [1.7, 0],
    [1.95, 2],
    [2.15, 4],
  ]) {
    k.add(new SphereGeometry(0.09, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.4), M.white(), tx + Math.cos(dr) * 0.14, dy, tz + Math.sin(dr) * 0.14, -dr + Math.PI / 2, Math.PI / 2);
  }
  for (let i = 0; i < 4; i++) k.ib(M.white(), 0.04, 0.16, 0.015, tx + Math.cos(i * 1.57) * 0.07, 2.25, tz + Math.sin(i * 1.57) * 0.07, -i * 1.57);
  k.post(M.metal(), 0.006, 0.35, tx, H, tz);
  k.ball(M.glow('#ff3b30', 3), 0.022, tx, H + 0.37, tz);
  for (let i = 0; i < 10; i++) k.post(M.metal(), 0.004, 0.1, -1.0 + i * 0.22, 0, 0.5);
  k.ib(M.metal(), 2.0, 0.004, 0.004, 0, 0.09, 0.5);
}

function port(k: Kit, owner: string | null, rnd: () => number) {
  k.box(2.2, 0.03, 0.62, M.water(), 0, 0, 0.42);
  k.box(2.2, 0.06, 0.12, M.concrete(), 0, 0, 0.08);
  // A container ship alongside.
  const hull = new Shape();
  hull.moveTo(-0.85, -0.12);
  hull.lineTo(0.7, -0.12);
  hull.quadraticCurveTo(0.95, 0, 0.7, 0.12);
  hull.lineTo(-0.85, 0.12);
  hull.closePath();
  k.add(new ExtrudeGeometry(hull, { depth: 0.12, bevelEnabled: false }), M.paint('#2b3a4a', 0.5, 0.2), 0, 0.0, 0.45, 0, -Math.PI / 2);
  k.box(1.5, 0.012, 0.22, M.paint('#b84a3a', 0.6), -0.07, 0.115, 0.45);
  const colors = ['#c5453a', '#2f6fd6', '#2e9e5b', '#e0a83a', '#8a5cc7', '#d9452f', '#3fc7c0', owner ?? '#f2b632'];
  for (let i = 0; i < 12; i++) {
    const cx = -0.6 + (i % 6) * 0.17;
    const cy = 0.127 + Math.floor(i / 6) * 0.06;
    k.ib(M.paint(colors[i % colors.length], 0.6, 0.3), 0.16, 0.058, 0.18, cx, cy + 0.029, 0.45);
  }
  k.box(0.18, 0.2, 0.2, M.white(), -0.75, 0.127, 0.45);
  k.ib(M.glass(), 0.182, 0.04, 0.202, -0.75, 0.29, 0.45);
  k.cyl(0.035, 0.04, 0.16, M.paint(owner ?? '#d9452f', 0.5), -0.68, 0.33, 0.45, 16);
  // Stacked boxes on the quay, ribbed like the real thing.
  for (let i = 0; i < 6; i++) {
    const cx = -0.75 + (i % 3) * 0.56;
    const cy = Math.floor(i / 3) * 0.12;
    const c = M.paint(colors[(i + 3) % colors.length], 0.6, 0.3);
    k.box(0.52, 0.12, 0.22, c, cx, cy, -0.35);
    for (let r = 0; r < 16; r++) for (const sz of [-0.111, 0.111]) k.ib(c, 0.008, 0.11, 0.004, cx - 0.24 + r * 0.032, cy + 0.06, -0.35 + sz);
  }
  // Gantry crane over the quay.
  const legs: [number, number][] = [
    [-0.9, -0.05],
    [-0.9, 0.22],
    [0.9, -0.05],
    [0.9, 0.22],
  ];
  for (const [lx, lz] of legs) k.rod(M.paint('#e0a83a', 0.5, 0.3), 0.02, [lx, 0, lz], [lx, 1.25, lz]);
  for (const lx of [-0.9, 0.9]) for (let t = 0; t < 5; t++) k.rod(M.paint('#e0a83a', 0.5, 0.3), 0.006, [lx, t * 0.25, -0.05], [lx, (t + 1) * 0.25, 0.22]);
  for (const z of [-0.05, 0.22]) {
    k.rod(M.paint('#e0a83a', 0.5, 0.3), 0.022, [-0.95, 1.25, z], [0.95, 1.25, z]);
    k.rod(M.paint('#e0a83a', 0.5, 0.3), 0.012, [-0.95, 1.38, z], [0.95, 1.38, z]);
    for (let i = 0; i < 12; i++) k.rod(M.paint('#e0a83a', 0.5, 0.3), 0.004, [-0.95 + i * 0.158, 1.25, z], [-0.95 + (i + 1) * 0.158, 1.38, z]);
  }
  k.box(0.14, 0.08, 0.32, M.paint('#3f4a52', 0.5), 0.2, 1.2, 0.085);
  k.rod(M.dark(), 0.003, [0.2, 1.2, 0.085], [0.2, 0.55, 0.085]);
  k.box(0.2, 0.02, 0.1, M.paint('#3f4a52', 0.5), 0.2, 0.53, 0.085);
  for (let i = 0; i < 3; i++) person(k, -0.5 + rnd(), 0.08, rnd() * 6.28, rnd);
}

function airHub(k: Kit, owner: string | null, rnd: () => number) {
  k.box(2.1, 0.012, 0.6, M.paint('#4a4c4e', 0.9), 0, 0, 0.35);
  for (let i = 0; i < 7; i++) k.ib(M.paint('#f2d04c', 0.6), 0.12, 0.002, 0.012, -0.9 + i * 0.3, 0.013, 0.35);
  // Control tower.
  k.cyl(0.08, 0.11, 1.1, M.paint('#e6e8ea', 0.6), 0.82, 0, -0.3, 24);
  k.cyl(0.2, 0.15, 0.05, M.paint('#cfd3d7', 0.6), 0.82, 1.1, -0.3, 24);
  k.cyl(0.2, 0.2, 0.15, M.glass(), 0.82, 1.15, -0.3, 24);
  for (let i = 0; i < 12; i++) k.post(M.paint('#e6e8ea', 0.6), 0.006, 0.15, 0.82 + Math.cos(i * 0.52) * 0.2, 1.15, -0.3 + Math.sin(i * 0.52) * 0.2);
  k.cyl(0.22, 0.22, 0.03, M.paint('#5e666e', 0.6), 0.82, 1.3, -0.3, 24);
  k.post(M.metal(), 0.006, 0.25, 0.82, 1.33, -0.3);
  k.ball(M.glow('#ff3b30', 2.6), 0.014, 0.82, 1.6, -0.3);
  // Terminal.
  const fac: Facade = { wall: M.curtain(), trim: M.paint('#e8ecef', 0.4, 0.2), frame: M.paint('#e8ecef', 0.35, 0.3), glass: M.curtain(), bay: 0.15, win: 0.84, tall: 0.84, courses: true };
  const top = block(k, -0.3, -0.35, 1.2, 0.4, 0.02, 1, fac, rnd);
  k.box(1.3, 0.04, 0.5, M.white(), -0.3, top, -0.35);
  // The jet.
  const jet = M.paint('#f4f5f6', 0.35, 0.2);
  const fpts = [
    [0, -0.5],
    [0.03, -0.48],
    [0.052, -0.42],
    [0.058, -0.3],
    [0.058, 0.3],
    [0.045, 0.42],
    [0.02, 0.5],
    [0, 0.52],
  ].map(([r, y]) => new Vector2(r, y));
  k.add(new LatheGeometry(fpts, 24), jet, -0.2, 0.14, 0.35, 0, 0, Math.PI / 2);
  const wing = new Shape();
  wing.moveTo(0.08, 0);
  wing.lineTo(-0.1, 0.42);
  wing.lineTo(-0.2, 0.42);
  wing.lineTo(-0.1, 0);
  wing.closePath();
  for (const side of [1, -1]) {
    const g = new ExtrudeGeometry(wing, { depth: 0.012, bevelEnabled: false });
    k.add(g, jet, -0.18, 0.12, 0.35 + side * 0.02, 0, (side * Math.PI) / 2, 0);
    k.add(new CylinderGeometry(0.03, 0.028, 0.12, 16), M.paint('#c9cdd2', 0.4, 0.5), -0.19, 0.09, 0.35 + side * 0.16, 0, 0, Math.PI / 2);
  }
  const fin = new Shape();
  fin.moveTo(0, 0);
  fin.lineTo(0.12, 0);
  fin.lineTo(0.2, 0.18);
  fin.lineTo(0.13, 0.18);
  fin.closePath();
  k.add(new ExtrudeGeometry(fin, { depth: 0.01, bevelEnabled: false }), M.paint(owner ?? '#2f6fd6', 0.4), -0.72, 0.17, 0.345);
  for (let i = 0; i < 14; i++) for (const side of [-1, 1]) k.ib(M.glass(), 0.016, 0.014, 0.004, -0.55 + i * 0.05, 0.16, 0.35 + side * 0.058);
  for (const x of [-0.05, -0.32]) for (const dz of [-0.04, 0.04]) k.put(G.cyl12, M.rubber(), x, 0.03, 0.35 + dz, 0.02, 0.014, 0.02, 0, Math.PI / 2);
  vehicle(k, 0.4, 0.6, Math.PI, 'van', '#f2b632');
  for (let i = 0; i < 2; i++) person(k, 0.2 + rnd() * 0.3, 0.12 + rnd() * 0.1, rnd() * 6.28, rnd);
}

function powerPlant(k: Kit, rnd: () => number) {
  const conc = new MeshStandardMaterial({ color: '#d4cfc4', roughness: 0.9, side: DoubleSide });
  conc.userData.owned = true;
  for (const [x, z] of [
    [0.45, -0.25],
    [0.95, 0.05],
  ]) {
    const t = new Mesh(cooling(), conc);
    t.position.set(x, 0.02, z);
    t.castShadow = true;
    t.receiveShadow = true;
    k.extras.push(t);
    k.add(new TorusGeometry(0.27, 0.008, 6, 40), M.paint('#c84a3a', 0.6), x, 1.15, z, 0, Math.PI / 2);
    k.extras.push(steamGroup(x, 1.25, z));
  }
  const fac: Facade = { wall: M.paint('#b9b3a8', 0.85), trim: M.paint('#8f897e', 0.7), frame: M.paint('#4a5056', 0.5), glass: M.glass(), bay: 0.2, win: 0.6, tall: 0.5, courses: true };
  const top = block(k, -0.55, -0.05, 0.9, 0.62, 0.03, 2, fac, rnd);
  for (let i = 0; i < 9; i++) k.add(new CylinderGeometry(0.035, 0.035, 0.62, 12, 1, false, 0, Math.PI), M.paint('#8f897e', 0.7), -0.95 + i * 0.1, top, -0.05, 0, Math.PI / 2, 0);
  k.cyl(0.05, 0.07, 1.4, M.paint('#e8e4dc', 0.8), -0.15, 0.03, -0.35, 20);
  for (const y of [1.0, 1.15, 1.3]) k.cyl(0.072, 0.072, 0.05, M.paint('#c84a3a', 0.6), -0.15, y, -0.35, 20);
  k.ball(M.glow('#ff3b30', 2.4), 0.014, -0.15, 1.46, -0.35);
  for (let i = 0; i < 3; i++) {
    const x = -0.85 + i * 0.25;
    k.box(0.16, 0.12, 0.12, M.paint('#7e858c', 0.5, 0.6), x, 0.03, 0.45);
    for (let j = 0; j < 3; j++) k.post(M.paint('#c8b28a', 0.6), 0.008, 0.06, x - 0.05 + j * 0.05, 0.15, 0.45);
  }
}

function waterWorks(k: Kit, rnd: () => number) {
  const tx = 0.55;
  const tz = -0.1;
  const legs: [number, number][] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  for (const [sx, sz] of legs) k.rod(M.paint('#7a8a96', 0.5, 0.5), 0.016, [tx + sx * 0.28, 0, tz + sz * 0.28], [tx + sx * 0.2, 1.05, tz + sz * 0.2]);
  for (let l = 0; l < 3; l++)
    for (let i = 0; i < 4; i++) {
      const [ax, az] = legs[i];
      const [bx, bz] = legs[(i + 1) % 4];
      const y0 = l * 0.35;
      const y1 = (l + 1) * 0.35;
      const r0 = 0.28 - (0.08 * y0) / 1.05;
      const r1 = 0.28 - (0.08 * y1) / 1.05;
      k.rod(M.paint('#7a8a96', 0.5, 0.5), 0.005, [tx + ax * r0, y0, tz + az * r0], [tx + bx * r1, y1, tz + bz * r1]);
      k.rod(M.paint('#7a8a96', 0.5, 0.5), 0.005, [tx + bx * r0, y0, tz + bz * r0], [tx + ax * r1, y1, tz + az * r1]);
    }
  k.add(new SphereGeometry(0.34, 32, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M.paint('#9fb3c2', 0.5, 0.4), tx, 1.18, tz);
  k.cyl(0.34, 0.34, 0.36, M.paint('#9fb3c2', 0.5, 0.4), tx, 1.18, tz, 32);
  k.add(new ConeGeometry(0.36, 0.18, 32), M.paint('#7a8a96', 0.6, 0.4), tx, 1.63, tz);
  k.add(new TorusGeometry(0.4, 0.006, 6, 40), M.dark(), tx, 1.2, tz, 0, Math.PI / 2);
  for (let i = 0; i < 20; i++) k.post(M.dark(), 0.003, 0.06, tx + Math.cos(i * 0.314) * 0.4, 1.2, tz + Math.sin(i * 0.314) * 0.4);
  for (const sx of [-0.025, 0.025]) k.rod(M.metal(), 0.003, [tx + sx, 0, tz + 0.3], [tx + sx, 1.2, tz + 0.36]);
  const sign = signMesh('WATER', '#2f8fe0', '#ffffff', 0.32, 0.09);
  sign.position.set(tx, 1.36, tz + 0.345);
  k.extras.push(sign);
  const fac: Facade = { wall: M.paint('#d3d8dc', 0.75), trim: M.paint('#7a8a96', 0.6), frame: M.paint('#4a5056', 0.5), glass: M.glass(), bay: 0.22, win: 0.5, tall: 0.55, sills: true };
  const top = block(k, -0.5, 0.0, 0.8, 0.55, 0.03, 1, fac, rnd);
  crown(k, -0.5, 0.0, 0.8, 0.55, top, fac.trim, false);
  k.rod(M.paint('#5b6c78', 0.5, 0.5), 0.03, [-0.1, 0.06, 0.1], [tx - 0.2, 0.06, tz + 0.1]);
  k.cyl(0.3, 0.3, 0.02, M.water(), -0.55, 0.01, 0.45, 32);
}

export function landmark(space: number, owner: string | null): Object3D {
  return landmarkFor(space, owner);
}
