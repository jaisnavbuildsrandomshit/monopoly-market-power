import { ConeGeometry, CylinderGeometry, Mesh, Object3D, SphereGeometry, TorusGeometry, type Material } from 'three';
import { SPACES } from '../engine/board';
import type { GroupId } from '../engine/types';
import { FLOOR, Kit, M, rng, signMesh } from './kit';
import { column, flag, landmark, person } from './landmarks';

// Firms of the model city, built storey by storey with real parts: framed windows with sills and
// lintels, string courses, quoins, cornices with dentils, parapets, shopfronts with named fascias and
// striped awnings, roofs crowded with plant, fire escapes and balconies, and each industry's own
// street furniture. Local frame: origin at the middle of the lot, +z is the street side.

export interface Facade {
  wall: Material;
  trim: Material;
  frame: Material;
  glass: Material;
  bay: number;
  win: number;
  tall: number;
  sills?: boolean;
  lintels?: boolean;
  mullion?: boolean;
  courses?: boolean;
  quoins?: boolean;
  planters?: number;
  ac?: number;
}

interface Face {
  len: number;
  cx: number;
  cz: number;
  ry: number;
}

const FLOWERS = ['#e2554a', '#f2b632', '#f07fb0', '#ffffff', '#8a5cc7', '#ff8a3d'];

export function faces(x: number, z: number, w: number, d: number): Face[] {
  return [
    { len: w, cx: x, cz: z + d / 2, ry: 0 },
    { len: d, cx: x + w / 2, cz: z, ry: Math.PI / 2 },
    { len: w, cx: x, cz: z - d / 2, ry: Math.PI },
    { len: d, cx: x - w / 2, cz: z, ry: -Math.PI / 2 },
  ];
}

/** A point on a face: u along it (left to right seen from outside), `out` in front of it. */
export function at(f: Face, u: number, out: number): [number, number] {
  const c = Math.cos(f.ry);
  const s = Math.sin(f.ry);
  return [f.cx + c * u + s * out, f.cz - s * u + c * out];
}

function windows(k: Kit, f: Face, fac: Facade, y0: number, floors: number, from: number, rnd: () => number) {
  const bays = Math.max(1, Math.floor(f.len / fac.bay));
  const bw = f.len / bays;
  const ww = bw * fac.win;
  const wh = FLOOR * fac.tall;
  for (let fl = from; fl < floors; fl++) {
    const yc = y0 + fl * FLOOR + FLOOR * 0.52;
    for (let b = 0; b < bays; b++) {
      const u = -f.len / 2 + bw * (b + 0.5);
      let [x, z] = at(f, u, 0.006);
      k.ib(fac.frame, ww + 0.026, wh + 0.026, 0.012, x, yc, z, f.ry);
      [x, z] = at(f, u, 0.011);
      k.ib(fac.glass, ww, wh, 0.01, x, yc, z, f.ry);
      if (fac.mullion && ww > 0.08) {
        [x, z] = at(f, u, 0.017);
        k.ib(fac.frame, 0.008, wh, 0.008, x, yc, z, f.ry);
        k.ib(fac.frame, ww, 0.008, 0.008, x, yc + wh * 0.2, z, f.ry);
      }
      if (fac.sills) {
        [x, z] = at(f, u, 0.018);
        k.ib(fac.trim, ww + 0.05, 0.013, 0.034, x, yc - wh / 2 - 0.01, z, f.ry);
      }
      if (fac.lintels) {
        [x, z] = at(f, u, 0.012);
        k.ib(fac.trim, ww + 0.04, 0.02, 0.022, x, yc + wh / 2 + 0.016, z, f.ry);
      }
      const r = rnd();
      if (fac.planters && r < fac.planters) {
        [x, z] = at(f, u, 0.04);
        k.ib(M.wood(), ww + 0.02, 0.028, 0.034, x, yc - wh / 2 - 0.03, z, f.ry);
        for (let i = 0; i < 4; i++) {
          const [fx, fz] = at(f, u - ww / 2 + (i + 0.5) * (ww / 4), 0.044);
          k.ball(M.paint(FLOWERS[(i + b + fl) % FLOWERS.length], 0.8), 0.016, fx, yc - wh / 2 - 0.008, fz);
        }
      } else if (fac.ac && r > 1 - fac.ac) {
        [x, z] = at(f, u + ww * 0.12, 0.032);
        k.ib(M.metal(), 0.07, 0.05, 0.045, x, yc - wh / 2 - 0.034, z, f.ry);
        const [gx, gz] = at(f, u + ww * 0.12, 0.056);
        k.ib(M.dark(), 0.05, 0.035, 0.002, gx, yc - wh / 2 - 0.034, gz, f.ry);
      }
    }
  }
}

/** A block of storeys with windows on the chosen faces. Returns the height of its top. */
export function block(k: Kit, x: number, z: number, w: number, d: number, y0: number, floors: number, fac: Facade, rnd: () => number, from = 0, faceSet = [0, 1, 2, 3]) {
  const h = floors * FLOOR;
  k.box(w, h, d, fac.wall, x, y0, z);
  const fs = faces(x, z, w, d);
  for (const i of faceSet) windows(k, fs[i], fac, y0, floors, from, rnd);
  if (fac.courses) for (let fl = 1; fl < floors; fl++) k.box(w + 0.018, 0.014, d + 0.018, fac.trim, x, y0 + fl * FLOOR - 0.007, z);
  if (fac.quoins)
    for (const [sx, sz] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      for (let q = 0; q < floors * 3; q += 2) k.ib(fac.trim, 0.05, FLOOR / 3 - 0.006, 0.05, x + sx * (w / 2 - 0.016), y0 + (q + 0.5) * (FLOOR / 3), z + sz * (d / 2 - 0.016));
  return y0 + h;
}

/** Cornice (with dentils), parapet and roof deck. Returns the deck height. */
export function crown(k: Kit, x: number, z: number, w: number, d: number, y: number, trim: Material, dentils = true) {
  k.box(w + 0.07, 0.035, d + 0.07, trim, x, y, z);
  k.box(w + 0.045, 0.02, d + 0.045, trim, x, y + 0.035, z);
  if (dentils) {
    const span = w + 0.04;
    const n = Math.floor(span / 0.045);
    for (let i = 0; i < n; i++) k.ib(trim, 0.018, 0.02, 0.018, x - span / 2 + (i + 0.5) * (span / n), y - 0.011, z + d / 2 + 0.022);
  }
  const py = y + 0.055;
  const t = 0.025;
  k.box(w + 0.03, 0.06, t, trim, x, py, z + d / 2 + 0.003);
  k.box(w + 0.03, 0.06, t, trim, x, py, z - d / 2 - 0.003);
  k.box(t, 0.06, d, trim, x + w / 2 + 0.003, py, z);
  k.box(t, 0.06, d, trim, x - w / 2 - 0.003, py, z);
  k.box(w - 0.01, 0.012, d - 0.01, M.tar(), x, py, z);
  return py + 0.012;
}

/** A rooftop water tank on braced legs, with hoops, a cone roof and a ladder. */
export function waterTank(k: Kit, x: number, z: number, y: number, s = 1) {
  const legH = 0.14 * s;
  const r = 0.1 * s;
  const h = 0.2 * s;
  const L: [number, number][] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  for (const [sx, sz] of L) k.post(M.dark(), 0.007 * s, legH, x + sx * 0.07 * s, y, z + sz * 0.07 * s);
  for (let i = 0; i < 4; i++) {
    const [ax, az] = L[i];
    const [bx, bz] = L[(i + 1) % 4];
    k.rod(M.dark(), 0.003 * s, [x + ax * 0.07 * s, y, z + az * 0.07 * s], [x + bx * 0.07 * s, y + legH, z + bz * 0.07 * s]);
  }
  k.cyl(r, r, h, M.paint('#8b6b4a', 0.85), x, y + legH, z, 28);
  for (const t of [0.035, 0.1, 0.165]) k.add(new TorusGeometry(r + 0.003, 0.005 * s, 6, 28), M.dark(), x, y + legH + t * s, z, 0, Math.PI / 2);
  k.add(new ConeGeometry(r + 0.012, 0.08 * s, 28), M.paint('#5d4a3a', 0.8), x, y + legH + h + 0.04 * s, z);
  for (const sx of [-0.022, 0.022]) k.rod(M.metal(), 0.003, [x + sx * s, y, z + r + 0.012], [x + sx * s, y + legH + h, z + r + 0.012]);
  for (let i = 1; i < 9; i++) k.ib(M.metal(), 0.044 * s, 0.004, 0.004, x, y + ((legH + h) * i) / 9, z + r + 0.012);
}

/** Plant on a roof: units with fans and grilles, vents, a stair bulkhead, and optional tank, mast, solar, rail. */
export function rooftop(k: Kit, x: number, z: number, w: number, d: number, y: number, rnd: () => number, o: { tank?: boolean; solar?: boolean; antenna?: boolean; rail?: boolean } = {}) {
  const units = 1 + Math.floor(rnd() * 2.6);
  for (let i = 0; i < units; i++) {
    const hx = x + (rnd() - 0.5) * Math.max(0.05, w - 0.36);
    const hz = z + (rnd() - 0.5) * Math.max(0.05, d - 0.34);
    k.ib(M.metal(), 0.17, 0.09, 0.13, hx, y + 0.045, hz);
    k.ib(M.dark(), 0.15, 0.004, 0.11, hx, y + 0.092, hz);
    k.post(M.dark(), 0.042, 0.012, hx + 0.035, y + 0.094, hz, 24);
    for (let s = 0; s < 5; s++) k.ib(M.dark(), 0.003, 0.06, 0.004, hx - 0.06 + s * 0.03, y + 0.045, hz + 0.066);
  }
  for (let i = 0; i < 3; i++) {
    const vx = x + (rnd() - 0.5) * (w - 0.2);
    const vz = z + (rnd() - 0.5) * (d - 0.2);
    k.post(M.metal(), 0.011, 0.07, vx, y, vz);
    k.post(M.metal(), 0.02, 0.012, vx, y + 0.07, vz, 12);
  }
  const bx = x - w / 2 + 0.16;
  const bz = z - d / 2 + 0.14;
  k.box(0.2, 0.17, 0.16, M.concrete(), bx, y, bz);
  k.box(0.22, 0.015, 0.18, M.tar(), bx, y + 0.17, bz);
  k.ib(M.door(), 0.07, 0.12, 0.006, bx, y + 0.06, bz + 0.083);
  if (o.tank) waterTank(k, x + w / 4, z - d / 8, y);
  if (o.antenna) {
    const ax = x - w / 4;
    const az = z + d / 6;
    k.post(M.metal(), 0.007, 0.5, ax, y, az);
    for (const t of [0.18, 0.3, 0.42]) k.rod(M.metal(), 0.003, [ax - 0.06, y + t, az], [ax + 0.06, y + t, az]);
    k.add(new SphereGeometry(0.07, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), M.white(), ax + 0.12, y + 0.12, az, -1.1, 0, Math.PI / 2.4);
    k.post(M.dark(), 0.01, 0.1, ax + 0.12, y, az);
  }
  if (o.solar) {
    for (let r = 0; r < 2; r++)
      for (let c = 0; c < 3; c++) {
        const sx = x + (c - 1) * 0.22;
        const sz = z + d / 4 - r * 0.16;
        k.ib(M.paint('#1d2f4f', 0.25, 0.4), 0.19, 0.008, 0.12, sx, y + 0.05, sz, 0, -0.45);
        k.ib(M.metal(), 0.19, 0.003, 0.003, sx, y + 0.05, sz + 0.0, 0, -0.45);
        k.post(M.dark(), 0.005, 0.05, sx, y, sz - 0.04);
      }
  }
  if (o.rail) {
    const n = Math.floor(w / 0.06);
    for (const zz of [z + d / 2 - 0.02, z - d / 2 + 0.02]) {
      for (let i = 0; i <= n; i++) k.post(M.metal(), 0.003, 0.07, x - w / 2 + (i * w) / n, y, zz);
      k.ib(M.metal(), w, 0.006, 0.006, x, y + 0.07, zz);
    }
  }
}

/** Striped canvas awning on arms, with a scalloped valance. */
export function awning(k: Kit, x: number, zf: number, yh: number, w: number, color: string, stripes = true) {
  const a = 0.42;
  const depth = 0.17;
  const n = stripes ? Math.max(4, Math.round(w / 0.045)) : 1;
  const sw = w / n;
  const cz = zf + (depth / 2) * Math.cos(a);
  const cy = yh - (depth / 2) * Math.sin(a);
  for (let i = 0; i < n; i++) k.ib(M.paint(stripes && i % 2 ? '#f6f3ea' : color, 0.85), sw + 0.001, 0.007, depth, x - w / 2 + sw * (i + 0.5), cy, cz, 0, a);
  const vz = zf + depth * Math.cos(a);
  const vy = yh - depth * Math.sin(a);
  const sc = Math.max(4, Math.round(w / 0.04));
  for (let i = 0; i < sc; i++) k.ball(M.paint(stripes && i % 2 ? '#f6f3ea' : color, 0.85), w / sc / 2, x - w / 2 + (w / sc) * (i + 0.5), vy - 0.012, vz + 0.003, 1.1, 0.22);
  for (const sx of [-1, 1]) k.rod(M.dark(), 0.003, [x + (sx * w) / 2, yh, zf], [x + (sx * w) / 2, vy, vz]);
}

/** Ground-floor shop: stall riser, glazed bays with mullions, a door, a fascia with the name, lamps, awning. */
function shopfront(k: Kit, x: number, zf: number, w: number, y0: number, o: { name: string; color: string; owner: string; frame: Material; stripes: boolean }) {
  const gw = w * 0.86;
  k.ib(M.concrete(), gw + 0.04, 0.028, 0.02, x, y0 + 0.014, zf + 0.01);
  const n = Math.max(2, Math.round(gw / 0.24));
  const pw = gw / n;
  for (let i = 0; i < n; i++) {
    const px = x - gw / 2 + pw * (i + 0.5);
    if (i === n - 1) {
      k.ib(M.door(), pw * 0.78, 0.17, 0.012, px, y0 + 0.113, zf + 0.008);
      k.ib(M.shopGlass(), pw * 0.46, 0.09, 0.004, px, y0 + 0.14, zf + 0.016);
      k.ball(M.gold(), 0.007, px + pw * 0.26, y0 + 0.11, zf + 0.02);
    } else {
      k.ib(M.shopGlass(), pw - 0.014, 0.17, 0.008, px, y0 + 0.113, zf + 0.006);
      // Goods on display behind the glass.
      for (let g = 0; g < 3; g++) k.ib(M.paint(FLOWERS[(i + g) % FLOWERS.length], 0.6), 0.03, 0.035 + g * 0.012, 0.02, px - 0.05 + g * 0.05, y0 + 0.05 + g * 0.006, zf - 0.02);
    }
    k.ib(o.frame, 0.012, 0.19, 0.014, x - gw / 2 + pw * i, y0 + 0.123, zf + 0.009);
  }
  k.ib(o.frame, 0.012, 0.19, 0.014, x + gw / 2, y0 + 0.123, zf + 0.009);
  k.ib(o.frame, gw + 0.012, 0.014, 0.016, x, y0 + 0.208, zf + 0.009);
  const sign = signMesh(o.name, o.color, '#ffffff', w * 0.8, 0.06);
  sign.position.set(x, y0 + 0.252, zf + 0.008);
  k.extras.push(sign);
  awning(k, x, zf + 0.004, y0 + 0.226, gw + 0.04, o.owner, o.stripes);
  for (const sx of [-1, 1]) {
    k.ib(M.dark(), 0.012, 0.03, 0.014, x + sx * (gw / 2 + 0.032), y0 + 0.19, zf + 0.012);
    k.ball(M.glow('#ffe2a8', 0.8), 0.011, x + sx * (gw / 2 + 0.032), y0 + 0.172, zf + 0.024);
  }
}

function balconies(k: Kit, f: Face, y0: number, floors: number, bay: number) {
  const bays = Math.max(1, Math.floor(f.len / bay));
  const bw = f.len / bays;
  for (let fl = 2; fl < floors; fl += 1)
    for (let b = 0; b < bays; b += 2) {
      const u = -f.len / 2 + bw * (b + 0.5);
      const y = y0 + fl * FLOOR + 0.01;
      const [x, z] = at(f, u, 0.04);
      k.ib(M.concrete(), bw * 0.8, 0.012, 0.075, x, y, z, f.ry);
      const [rx, rz] = at(f, u, 0.075);
      k.ib(M.dark(), bw * 0.8, 0.005, 0.005, rx, y + 0.065, rz, f.ry);
      for (let i = 0; i <= 6; i++) {
        const [px, pz] = at(f, u - bw * 0.4 + (i * bw * 0.8) / 6, 0.075);
        k.post(M.dark(), 0.0025, 0.065, px, y, pz);
      }
    }
}

function fireEscape(k: Kit, f: Face, y0: number, floors: number) {
  const m = M.dark();
  for (let fl = 1; fl < floors; fl++) {
    const y = y0 + fl * FLOOR;
    const [x, z] = at(f, 0, 0.055);
    k.ib(m, 0.34, 0.008, 0.1, x, y, z, f.ry);
    const [rx, rz] = at(f, 0, 0.104);
    k.ib(m, 0.34, 0.005, 0.005, rx, y + 0.07, rz, f.ry);
    for (let i = 0; i <= 8; i++) {
      const [bx, bz] = at(f, -0.17 + i * 0.0425, 0.104);
      k.post(m, 0.0025, 0.07, bx, y, bz);
    }
    if (fl < floors - 1) {
      const dir = fl % 2 ? 1 : -1;
      for (const off of [0.03, 0.08]) {
        const [ax, az] = at(f, -0.13 * dir, off);
        const [bx, bz] = at(f, 0.13 * dir, off);
        k.rod(m, 0.004, [ax, y + 0.004, az], [bx, y + FLOOR, bz]);
      }
    }
  }
}

function bistro(k: Kit, x: number, z: number, umbrella: string) {
  k.post(M.dark(), 0.004, 0.07, x, 0, z);
  k.post(M.white(), 0.032, 0.006, x, 0.07, z, 24);
  for (const a of [0, Math.PI]) {
    const cx = x + Math.cos(a) * 0.05;
    const cz = z + Math.sin(a) * 0.05;
    k.ib(M.dark(), 0.026, 0.004, 0.026, cx, 0.042, cz);
    for (const [lx, lz] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      k.post(M.dark(), 0.002, 0.042, cx + lx * 0.011, 0, cz + lz * 0.011);
    k.ib(M.dark(), 0.026, 0.03, 0.003, cx + Math.cos(a) * 0.012, 0.059, cz);
  }
  k.post(M.white(), 0.003, 0.16, x, 0.076, z);
  k.add(new ConeGeometry(0.075, 0.035, 10), M.paint(umbrella, 0.85), x, 0.24, z);
}

function produceStand(k: Kit, x: number, z: number, canopy: string) {
  k.ib(M.wood(), 0.34, 0.012, 0.12, x, 0.07, z);
  for (const [lx, lz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ])
    k.post(M.wood(), 0.004, 0.07, x + lx * 0.16, 0, z + lz * 0.05);
  const fruit = ['#e23d2e', '#f39a1e', '#f3d23a', '#7cc74a', '#6a2a6e', '#e23d2e'];
  for (let c = 0; c < 3; c++) {
    const cx = x - 0.11 + c * 0.11;
    k.ib(M.paint('#b98a55', 0.85), 0.1, 0.025, 0.1, cx, 0.088, z);
    for (let i = 0; i < 9; i++) k.ball(M.paint(fruit[(c * 2 + i) % fruit.length], 0.6), 0.013, cx - 0.03 + (i % 3) * 0.03, 0.106 + (i % 2) * 0.004, z - 0.03 + Math.floor(i / 3) * 0.03);
  }
  for (const lx of [-0.17, 0.17]) k.post(M.dark(), 0.003, 0.2, x + lx, 0, z - 0.06);
  awning(k, x, z - 0.06, 0.2, 0.38, canopy, true);
}

/** A detailed little food truck, nose to +x. */
function foodTruck(k: Kit, x: number, z: number, color: string) {
  k.ib(M.paint('#f4f2ec', 0.4, 0.2), 0.36, 0.16, 0.17, x, 0.12, z);
  k.ib(M.paint(color, 0.4, 0.2), 0.362, 0.04, 0.172, x, 0.08, z);
  k.ib(M.paint('#f4f2ec', 0.4, 0.2), 0.11, 0.12, 0.16, x + 0.235, 0.1, z);
  k.ib(M.glass(), 0.004, 0.06, 0.13, x + 0.292, 0.13, z);
  for (const sz of [-1, 1]) k.ib(M.glass(), 0.07, 0.05, 0.004, x + 0.235, 0.13, z + sz * 0.081);
  k.ib(M.glass(), 0.2, 0.07, 0.004, x - 0.02, 0.14, z + 0.087);
  awning(k, x - 0.02, z + 0.087, 0.185, 0.22, color, true);
  k.ib(M.paint('#1b1d20', 0.6), 0.08, 0.1, 0.006, x - 0.15, 0.25, z);
  for (const [wx, wz] of [
    [-0.11, 0.088],
    [0.18, 0.088],
    [-0.11, -0.088],
    [0.18, -0.088],
  ]) {
    k.put(new CylinderGeometry(1, 1, 1, 16), M.rubber(), x + wx, 0.035, z + wz, 0.035, 0.022, 0.035, 0, Math.PI / 2);
    k.put(new CylinderGeometry(1, 1, 1, 12), M.metal(), x + wx, 0.035, z + wz * 1.06, 0.018, 0.006, 0.018, 0, Math.PI / 2);
  }
  k.ball(M.glow('#fff3c4', 1.2), 0.012, x + 0.293, 0.075, z + 0.055);
  k.ball(M.glow('#fff3c4', 1.2), 0.012, x + 0.293, 0.075, z - 0.055);
}

function marquee(k: Kit, x: number, zf: number, y: number, w: number, name: string, color: string) {
  k.ib(M.paint('#262a33', 0.5), w, 0.1, 0.12, x, y, zf + 0.06);
  const sign = signMesh(name.toUpperCase(), color, '#fff6da', w * 0.86, 0.07);
  sign.position.set(x, y, zf + 0.121);
  k.extras.push(sign);
  const n = Math.round(w / 0.03);
  for (let i = 0; i < n; i++) {
    k.ball(M.glow('#ffe7a3', 2.2), 0.008, x - w / 2 + (i + 0.5) * (w / n), y + 0.054, zf + 0.122);
    k.ball(M.glow('#ffe7a3', 2.2), 0.008, x - w / 2 + (i + 0.5) * (w / n), y - 0.054, zf + 0.122);
  }
  // A vertical blade sign.
  const blade = signMesh(name.toUpperCase().slice(0, 6), '#f2d04c', '#262a33', 0.32, 0.07);
  blade.rotation.set(0, Math.PI / 2, Math.PI / 2);
  blade.position.set(x + w / 2 - 0.05, y + 0.28, zf + 0.05);
  k.extras.push(blade);
}

// ---------------------------------------------------------------------------
// Styles by industry.
// ---------------------------------------------------------------------------

type Kind = 'brick' | 'stucco' | 'white' | 'clinic' | 'dark' | 'glass' | 'stone';

function facadeFor(kind: Kind): Facade {
  switch (kind) {
    case 'brick':
      return { wall: M.paint('#a9533e', 0.85), trim: M.paint('#e9dcc5', 0.75), frame: M.paint('#2f4a3a', 0.5), glass: M.glass(), bay: 0.24, win: 0.5, tall: 0.58, sills: true, lintels: true, planters: 0.15, ac: 0.22 };
    case 'stucco':
      return { wall: M.paint('#e2d2b5', 0.85), trim: M.paint('#f4ecdc', 0.7), frame: M.paint('#5c3b2a', 0.5), glass: M.glass(), bay: 0.26, win: 0.46, tall: 0.6, sills: true, lintels: true, courses: true, planters: 0.35, mullion: true };
    case 'white':
      return { wall: M.paint('#ece6d6', 0.85), trim: M.paint('#4e7d3a', 0.6), frame: M.paint('#3c5f2e', 0.5), glass: M.glass(), bay: 0.24, win: 0.5, tall: 0.56, sills: true, planters: 0.2, ac: 0.12 };
    case 'clinic':
      return { wall: M.paint('#f2f4f3', 0.6), trim: M.paint('#2c9e98', 0.5), frame: M.paint('#d9dedd', 0.4), glass: M.glass(), bay: 0.22, win: 0.68, tall: 0.5, mullion: true, courses: true, ac: 0.1 };
    case 'dark':
      return { wall: M.paint('#454b59', 0.7), trim: M.paint('#2c303a', 0.6), frame: M.paint('#1f232a', 0.5), glass: M.glass(), bay: 0.3, win: 0.5, tall: 0.5, ac: 0.25 };
    case 'glass':
      return { wall: M.curtain(), trim: M.paint('#e8ecef', 0.4, 0.2), frame: M.paint('#e8ecef', 0.35, 0.3), glass: M.curtain(), bay: 0.15, win: 0.84, tall: 0.84, courses: true };
    default:
      return { wall: M.paint('#e8dfca', 0.8), trim: M.paint('#f4efe2', 0.7), frame: M.paint('#3a3a3a', 0.5), glass: M.glass(), bay: 0.28, win: 0.44, tall: 0.62, sills: true, lintels: true, courses: true, quoins: true, planters: 0.2 };
  }
}

const STYLE: Record<GroupId, { kind: Kind; sign: string }> = {
  street: { kind: 'brick', sign: '#e9893a' },
  coffee: { kind: 'stucco', sign: '#6b4430' },
  fresh: { kind: 'white', sign: '#4e8a3a' },
  health: { kind: 'clinic', sign: '#2c9e98' },
  fun: { kind: 'dark', sign: '#e24fa0' },
  tech: { kind: 'glass', sign: '#4f7cff' },
  luxury: { kind: 'stone', sign: '#b8913f' },
};

const FLOORS = [1, 2, 3, 4, 6];

function firm(space: number, group: GroupId, level: number, owner: string): Object3D {
  const k = new Kit();
  const rnd = rng(space * 101 + level * 7 + 3);
  if (level >= 5) return tower(k, space, group, owner, rnd);
  const st = STYLE[group];
  const fac = facadeFor(st.kind);
  const name = SPACES[space].name;
  const floors = FLOORS[level];
  const truck = group === 'street' && level === 0;
  const w = truck ? 0.95 : Math.min(1.85, 1.25 + level * 0.12);
  const d = Math.min(0.92, 0.72 + level * 0.05);
  const x0 = truck ? -0.42 : 0;
  const z0 = 0.02;
  k.box(w + 0.05, 0.03, d + 0.05, M.concrete(), x0, 0, z0);
  const y1 = 0.03;
  const top = block(k, x0, z0, w, d, y1, floors, fac, rnd, 1);
  // Ground floor: shop on the street side, windows elsewhere.
  const fs = faces(x0, z0, w, d);
  shopfront(k, x0, z0 + d / 2, w, y1, { name, color: st.sign, owner, frame: fac.frame, stripes: st.kind !== 'glass' && st.kind !== 'clinic' });
  for (const i of [1, 2, 3]) windows(k, fs[i], fac, y1, 1, 0, rnd);
  const deck = crown(k, x0, z0, w, d, top, fac.trim, st.kind !== 'glass' && st.kind !== 'clinic');
  rooftop(k, x0, z0, w, d, deck, rnd, {
    tank: floors >= 3 && (st.kind === 'brick' || st.kind === 'stucco' || st.kind === 'white'),
    solar: group === 'tech' || group === 'health',
    antenna: floors >= 4,
    rail: st.kind === 'glass' || st.kind === 'clinic',
  });
  if (st.kind === 'brick' && floors >= 3) fireEscape(k, fs[3], y1, floors);
  if ((st.kind === 'stucco' || st.kind === 'stone') && floors >= 3) balconies(k, fs[0], y1, floors, fac.bay);
  if (st.kind === 'glass') {
    // Vertical fins up the curtain wall.
    for (const f of fs) {
      const n = Math.floor(f.len / 0.15);
      for (let i = 0; i <= n; i++) {
        const [fx, fz] = at(f, -f.len / 2 + (i * f.len) / n, 0.02);
        k.ib(M.paint('#e8ecef', 0.35, 0.3), 0.012, floors * FLOOR, 0.03, fx, y1 + (floors * FLOOR) / 2, fz, f.ry);
      }
    }
  }
  // Industry touches on the strip in front of the shop.
  const fz = z0 + d / 2 + 0.12;
  if (truck) foodTruck(k, 0.42, 0.1, owner);
  if (group === 'street' && !truck) for (const x of [-0.45, 0.45]) bistro(k, x0 + x, fz, '#d9452f');
  if (group === 'coffee') for (const x of [-0.5, 0.48]) bistro(k, x0 + x, fz, owner);
  if (group === 'fresh') produceStand(k, x0 - 0.35, fz, '#4e8a3a');
  if (group === 'health') {
    const cross = M.glow('#2fd18c', 1.4);
    k.ib(cross, 0.16, 0.05, 0.02, x0 + w / 2 - 0.12, y1 + 0.42, z0 + d / 2 + 0.03);
    k.ib(cross, 0.05, 0.16, 0.02, x0 + w / 2 - 0.12, y1 + 0.42, z0 + d / 2 + 0.03);
    k.ib(M.shopGlass(), 0.4, 0.008, 0.16, x0 - 0.2, y1 + 0.22, z0 + d / 2 + 0.08);
  }
  if (group === 'fun') marquee(k, x0, z0 + d / 2, y1 + 0.3, w * 0.8, name, st.sign);
  if (group === 'luxury') {
    for (const x of [-0.18, 0.18]) column(k, M.paint('#f4efe2', 0.6), x0 + x, 0.03, z0 + d / 2 + 0.06, 0.022, 0.24);
    k.ib(M.paint('#f4efe2', 0.6), 0.46, 0.03, 0.09, x0, 0.285, z0 + d / 2 + 0.05);
    for (const x of [-0.42, 0.42]) {
      k.post(M.paint('#c9c2b4', 0.8), 0.025, 0.05, x0 + x, 0, fz);
      k.ball(M.paint('#3f7d35', 0.85), 0.04, x0 + x, 0.09, fz);
    }
  }
  // People out front, and the owner's flag on the roof.
  for (let i = 0; i < 2 + Math.floor(rnd() * 2); i++) person(k, x0 + (rnd() - 0.5) * w, fz + 0.04 + rnd() * 0.06, rnd() * 6.28, rnd);
  if (level >= 1) flag(k, owner, x0 - w / 2 + 0.1, deck, z0 + d / 2 - 0.1);
  return k.build();
}

/** The flagship tower: podium, shaft, setback, crown lights, spire and beacon (and a helipad on glass towers). */
function tower(k: Kit, space: number, group: GroupId, owner: string, rnd: () => number): Object3D {
  const st = STYLE[group];
  const glassy = group === 'tech' || group === 'health' || group === 'fun';
  const shaftFac = facadeFor(glassy ? 'glass' : st.kind);
  const podFac = facadeFor(st.kind === 'glass' ? 'clinic' : st.kind);
  k.box(1.75, 0.03, 1.02, M.concrete(), 0, 0, 0.02);
  let y = block(k, 0, 0.02, 1.65, 0.96, 0.03, 2, podFac, rnd, 1);
  shopfront(k, 0, 0.5, 1.65, 0.03, { name: SPACES[space].name, color: st.sign, owner, frame: podFac.frame, stripes: false });
  for (const x of [-0.7, -0.35, 0.35, 0.7]) column(k, M.paint('#f2f0ea', 0.6), x, 0.03, 0.56, 0.02, 0.5);
  y = crown(k, 0, 0.02, 1.65, 0.96, y, podFac.trim, !glassy);
  const shaftTop = block(k, 0, 0, 1.05, 0.7, y, 9, shaftFac, rnd);
  if (!glassy) {
    // Art deco piers up each face.
    for (const f of faces(0, 0, 1.05, 0.7)) {
      const n = Math.max(2, Math.floor(f.len / shaftFac.bay));
      for (let i = 0; i <= n; i++) {
        const [px, pz] = at(f, -f.len / 2 + (i * f.len) / n, 0.014);
        k.ib(shaftFac.trim, 0.022, 9 * FLOOR, 0.024, px, y + 4.5 * FLOOR, pz, f.ry);
      }
    }
  } else {
    for (const f of faces(0, 0, 1.05, 0.7)) {
      const n = Math.floor(f.len / 0.15);
      for (let i = 0; i <= n; i++) {
        const [px, pz] = at(f, -f.len / 2 + (i * f.len) / n, 0.02);
        k.ib(M.paint('#e8ecef', 0.35, 0.3), 0.012, 9 * FLOOR, 0.03, px, y + 4.5 * FLOOR, pz, f.ry);
      }
    }
  }
  k.box(1.11, 0.04, 0.76, M.paint(owner, 0.45), 0, shaftTop, 0);
  const setTop = block(k, 0, 0, 0.82, 0.56, shaftTop + 0.04, 3, shaftFac, rnd);
  k.box(0.88, 0.05, 0.62, M.paint(owner, 0.45), 0, setTop, 0);
  // Crown lights.
  for (const f of faces(0, 0, 0.88, 0.62)) {
    const n = Math.floor(f.len / 0.05);
    for (let i = 0; i < n; i++) {
      const [lx, lz] = at(f, -f.len / 2 + (i + 0.5) * (f.len / n), 0.006);
      k.ball(M.glow('#fff2cc', 1.6), 0.007, lx, setTop + 0.025, lz);
    }
  }
  const deck = setTop + 0.05;
  k.box(0.5, 0.18, 0.36, M.concrete(), 0, deck, 0);
  if (glassy) {
    k.post(M.paint('#5a6068', 0.6), 0.2, 0.02, 0.0, deck + 0.18, 0.0, 24);
    k.ib(M.white(), 0.02, 0.003, 0.14, -0.04, deck + 0.202, 0);
    k.ib(M.white(), 0.02, 0.003, 0.14, 0.04, deck + 0.202, 0);
    k.ib(M.white(), 0.08, 0.003, 0.02, 0, deck + 0.202, 0);
    for (let i = 0; i < 10; i++) k.ball(M.glow('#ffd36b', 1.4), 0.008, Math.cos((i / 10) * Math.PI * 2) * 0.19, deck + 0.205, Math.sin((i / 10) * Math.PI * 2) * 0.19);
  } else waterTank(k, 0.12, 0.05, deck + 0.18, 0.9);
  k.add(new ConeGeometry(0.05, 0.3, 12), M.metal(), -0.15, deck + 0.33, 0);
  k.post(M.metal(), 0.006, 0.7, -0.15, deck + 0.4, 0);
  const beacon = new Mesh(new SphereGeometry(0.03, 12, 8), M.glow('#ff4433', 3));
  beacon.position.set(-0.15, deck + 1.13, 0);
  beacon.name = 'beacon';
  k.extras.push(beacon);
  flag(k, owner, 0.2, deck + 0.18, -0.1);
  for (let i = 0; i < 4; i++) person(k, (rnd() - 0.5) * 1.4, 0.64 + rnd() * 0.06, rnd() * 6.28, rnd);
  return k.build();
}

/** An empty lot: a For Sale board on a post, a survey stake and some gravel. */
function forSale(space: number, price: number): Object3D {
  const k = new Kit();
  const rnd = rng(space * 13 + 5);
  k.post(M.white(), 0.012, 0.42, 0.45, 0, 0.25);
  k.ib(M.paint('#f8f6f0', 0.6), 0.44, 0.26, 0.02, 0.45, 0.39, 0.25);
  k.ib(M.paint(price >= 200 ? '#2f6fd6' : '#d9452f', 0.6), 0.44, 0.07, 0.022, 0.45, 0.48, 0.25);
  const sign = signMesh('FOR SALE', '#f8f6f0', '#1f2326', 0.38, 0.1, 0.004);
  sign.position.set(0.45, 0.37, 0.262);
  k.extras.push(sign);
  for (let i = 0; i < 14; i++) k.ib(M.paint(i % 2 ? '#9c8f78' : '#b5a88f', 0.95), 0.05 + rnd() * 0.06, 0.008, 0.04 + rnd() * 0.05, -0.6 + rnd() * 0.9, 0.004, -0.35 + rnd() * 0.5, rnd() * 3);
  for (const [sx, sz] of [
    [-0.75, -0.4],
    [0.75, -0.4],
  ]) {
    k.post(M.wood(), 0.008, 0.12, sx, 0, sz);
    k.ib(M.paint('#e2554a', 0.6), 0.02, 0.025, 0.004, sx, 0.11, sz + 0.009);
  }
  if (rnd() < 0.6) person(k, -0.2 + rnd() * 0.3, 0.3, rnd() * 6, rnd);
  return k.build();
}

/** The model for a space in its current state. */
export function makeSite(space: number, level: number, owner: string | null): Object3D {
  const sp = SPACES[space];
  if (sp.kind === 'property') return owner ? firm(space, sp.group as GroupId, level, owner) : forSale(space, sp.price ?? 0);
  return landmark(space, owner);
}
