import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BufferGeometry, CanvasTexture, CircleGeometry, Color, DoubleSide, Float32BufferAttribute, type Group, LatheGeometry, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Vector2 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FONTS_READY } from '../../fonts';
import { useGame } from '../../store/gameStore';
import { Deco, disposeModel, lit } from '../kit';
import { FLOOR_Y, lightState } from '../lighting';
import { aboard, polar, printed, S, shipLight } from './paint';
import { BAND_AT, BAR_AT } from './spots';

// The observation deck of the airship High Demand: a round room of sixteen brass ribs with windows from the
// floor up. The bar is on one side of the bow and the bandstand on the other, so that whoever you look at has
// something of their own behind them. Slot machines and a lounge fill the stern, with the doors between them.

const RIBS = 16;
const BAY = (Math.PI * 2) / RIBS;
const deg = Math.PI / 180;
/** The curve of the hull from the floor to the crown: [radius, height]. */
const HULL: [number, number][] = [
  [170, FLOOR_Y],
  [170, 54],
  [167, 74],
  [158, 96],
  [141, 119],
  [116, 139],
  [84, 153],
  [46, 161],
  [18, 163],
];
const SILL = -24;
const TRANSOM = 74;

/** A bar of rectangular section that follows a [radius, height] curve, standing in the plane of the bow. */
function beam(path: [number, number][], wide: number, deep: number): BufferGeometry {
  const rings = path.map(([r, y], i) => {
    const [ar, ay] = path[Math.max(0, i - 1)];
    const [br, by] = path[Math.min(path.length - 1, i + 1)];
    const l = Math.hypot(br - ar, by - ay) || 1;
    // Square to the curve, toward the middle of the room.
    const nr = -(by - ay) / l;
    const ny = (br - ar) / l;
    return [
      [-wide / 2, y - (ny * deep) / 2, -(r - (nr * deep) / 2)],
      [wide / 2, y - (ny * deep) / 2, -(r - (nr * deep) / 2)],
      [wide / 2, y + (ny * deep) / 2, -(r + (nr * deep) / 2)],
      [-wide / 2, y + (ny * deep) / 2, -(r + (nr * deep) / 2)],
    ];
  });
  const pos: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < 4; k++) quad(rings[i][k], rings[i][(k + 1) % 4], rings[i + 1][(k + 1) % 4], rings[i + 1][k]);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Part of a turned shape: from angle a to angle b, seen from above, clockwise from the bow. */
const arcOf = (profile: [number, number][], a: number, b: number, seg: number) => new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), seg, Math.PI - b, b - a);

/** Draw at angle `a` and radius `r` with +z toward the middle of the deck. */
const at = (d: Deco, a: number, r: number, y: number, draw: () => void) => {
  const p = polar(a, r, y);
  d.at(p.x, p.y, p.z, 1, draw, { ry: -a });
};
const between = (a: number, from: number, to: number) => {
  const m = Math.atan2(Math.sin(a - (from + to) / 2), Math.cos(a - (from + to) / 2));
  return Math.abs(m) <= (to - from) / 2 + 1e-4;
};
/** The bays filled by the back of the bar and the shell of the bandstand. */
const HALF = 24 * deg;
const covered = (a: number) => between(a, BAR_AT - HALF, BAR_AT + HALF) || between(a, BAND_AT - HALF, BAND_AT + HALF);

function hull(d: Deco) {
  for (let i = 0; i < RIBS; i++) {
    const a = (i + 0.5) * BAY;
    d.add('metal', S.brass, beam(HULL, 6.5, 8), 0, 0, 0, { ry: -a });
    d.add('matte', S.wineDeep, beam(HULL.map(([r, y]) => [r - 4.4, y] as [number, number]), 2.6, 1.4), 0, 0, 0, { ry: -a });
    // Feet and shoulders.
    at(d, a, 166, FLOOR_Y, () => {
      d.box('metal', S.brassDeep, 11, 9, 13, 0, 0, 0);
      d.box('metal', S.brass, 9, 5, 11, 0, 9, 0);
    });
    // Windows: a bar up the middle of the bay and one across.
    const m = i * BAY;
    if (!covered(m)) {
      d.add('metal', S.brassDeep, beam([[170, SILL], [170, 54], [167, TRANSOM]], 1.5, 2), 0, 0, 0, { ry: -m });
      for (const y of [46]) d.add('metal', S.brassDeep, arcOf([[169, y], [171, y], [171, y + 1.6], [169, y + 1.6], [169, y]], m - BAY / 2, m + BAY / 2, 2));
      // A half sun over the crossbar.
      at(d, m, 169.4, 47.5, () => {
        for (let k = 1; k < 6; k++) {
          const t = (k / 6) * Math.PI;
          d.rod('metal', S.brassDeep, 0.55, [Math.cos(t) * 9, Math.sin(t) * 9, 0], [Math.cos(t) * 25, Math.sin(t) * 25, -0.3], 4);
        }
        d.ring('metal', S.brassDeep, 9, 0.8, 0, 0, 0, {}, Math.PI, 14);
      });
      // The rail you lean on.
      d.add('metal', S.brass, arcOf([[157, -7], [158.2, -5.8], [157, -4.6], [155.8, -5.8], [157, -7]], m - BAY / 2, m + BAY / 2, 3));
      for (const k of [-0.33, 0, 0.33]) at(d, m + k * BAY, 157, FLOOR_Y, () => d.box('metal', S.brassDeep, 1.3, 34, 1.3, 0, 0, 0));
    }
  }
  // The skirting, the sill, the transom and the ceiling.
  const whole = (f: 'matte' | 'metal', c: string, p: [number, number][], seg = RIBS * 3) => d.add(f, c, arcOf(p, 0, Math.PI * 2, seg));
  whole('matte', S.wine, [[168, FLOOR_Y], [168, SILL]]);
  whole('matte', S.wineDeep, [[167.4, FLOOR_Y], [167.4, FLOOR_Y + 5]]);
  whole('metal', S.brass, [[165, SILL], [165, SILL + 2.4], [172, SILL + 2.4]]);
  whole('metal', S.brass, [[172, TRANSOM], [160, TRANSOM], [159, TRANSOM + 7], [168, TRANSOM + 7]]);
  whole('matte', S.wineDeep, [[158.6, TRANSOM + 1.6], [158, TRANSOM + 5.4]]);
  const roof = HULL.slice(3).map(([r, y]) => [r + 3, y + 1.5] as [number, number]);
  whole('matte', S.tealDeep, [[169, TRANSOM + 5], ...roof], RIBS * 2);
  // Gold lines on the ceiling, bay by bay, like the pleats of a fan.
  for (let i = 0; i < RIBS; i++)
    for (const k of [-0.25, 0, 0.25]) d.add('metal', S.brassDeep, beam(HULL.slice(3).map(([r, y]) => [r + 1.4, y] as [number, number]), 1.1, 1), 0, 0, 0, { ry: -((i + k) * BAY) });
  for (const [r, y] of [HULL[4], HULL[6]]) whole('metal', S.brassDeep, [[r + 2, y - 1], [r, y - 1.6], [r - 2, y + 1]]);
  d.cyl('metal', S.brass, 26, 20, 5, 0, 157, 0, 32);
  d.cyl('matte', S.wine, 19, 15, 3, 0, 154.5, 0, 32);
}

const BOTTLES = ['#ff8a2a', '#ffd23f', '#35d6a0', '#ff4f6e', '#6fc4ff', '#ffb84a', '#c77dff', '#ff6a3d'];

function bar(d: Deco) {
  const a = BAR_AT - HALF + 1 * deg;
  const b = BAR_AT + HALF - 1 * deg;
  const arc = (f: 'matte' | 'metal' | 'glow', c: string | Color, p: [number, number][], seg = 18, from = a, to = b) => d.add(f, c, arcOf(p, from, to, seg));
  // The counter.
  arc('matte', S.wine, [[127, FLOOR_Y], [127, 9], [115, 9], [115, FLOOR_Y]]);
  arc('matte', S.woodDeep, [[129, 9], [129, 13], [111, 13], [111, 9], [129, 9]]);
  arc('metal', S.brass, [[111, 9.6], [110, 11], [111, 12.4]]);
  arc('glow', lit('#ff9a3d', 1.35), [[114.4, 6.2], [114.4, 8]]);
  arc('metal', S.brass, [[110.6, -31], [109.4, -32], [110.6, -33], [111.8, -32], [110.6, -31]]);
  arc('matte', S.wineDeep, [[114.6, FLOOR_Y], [114.6, FLOOR_Y + 5]]);
  for (let k = 0; k <= 14; k++) {
    const t = a + ((b - a) * k) / 14;
    at(d, t, 114.4, FLOOR_Y, () => d.box('metal', S.brassDeep, 1.4, 45, 1.2, 0, 1, 0));
    if (k < 14) at(d, t + (b - a) / 28, 114.5, -24, () => d.prism('matte', S.wineDeep, 9.5, 0.8, 24, 0.2, 0, 0, 0));
  }
  // Stools, bolted to the deck.
  for (const [i, s] of [0.3, 0.11, -0.14, -0.33, -0.02, 0.21, -0.24].entries())
    at(d, BAR_AT + s, 104, FLOOR_Y, () => {
      d.cyl('metal', S.brassDeep, 1.2, 5.5, 3, 0, 0, 0, 12);
      d.cyl('metal', S.brass, 1.1, 1.1, 32, 0, 2, 0, 8);
      d.cyl('matte', i % 2 ? S.teal : S.wine, 6.6, 6.2, 4.4, 0, 34, 0, 16);
      d.cyl('metal', S.brass, 6.9, 6.9, 1, 0, 33.4, 0, 16);
    });
  // The back of the bar: a dark panel, three shelves lit from behind, and what is on them.
  arc('matte', S.plum, [[164, FLOOR_Y], [164, TRANSOM]]);
  arc('matte', S.woodDeep, [[163, FLOOR_Y], [152, FLOOR_Y], [152, 0], [163, 0]]);
  arc('metal', S.brass, [[163.4, 62], [160, 62], [160, 65], [163.4, 65]]);
  const rand = (() => {
    let s = 41;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
  })();
  for (const [row, y] of [2, 21, 40].entries()) {
    arc('metal', S.brass, [[163, y - 1.6], [154, y - 1.6], [154, y], [163, y]]);
    arc('glow', lit(['#ff8f35', '#ffa545', '#ffbf5e'][row], 0.95), [[163.2, y + 0.4], [163.2, y + 13]]);
    for (let t = a + 1.4 * deg; t < b - 1 * deg; t += (1.35 + rand() * 0.75) * deg) {
      const h = 9 + rand() * 5;
      const w = 1.5 + rand() * 0.9;
      const c = BOTTLES[Math.floor(rand() * BOTTLES.length)];
      at(d, t, 158, y, () => {
        const kind = rand();
        if (kind < 0.6) d.lathe('matte', c, [[0, 0], [w, 0], [w, h * 0.55], [w * 0.36, h * 0.74], [w * 0.36, h], [0, h]], 0, 0, 0, 7);
        else if (kind < 0.85) d.lathe('matte', c, [[0, 0], [w * 1.2, 0], [w * 1.35, h * 0.36], [w * 0.4, h * 0.6], [w * 0.4, h * 0.86], [0, h * 0.86]], 0, 0, 0, 7);
        else d.box('matte', c, w * 2.1, h * 0.62, w * 1.6, 0, 0, 0).cyl('metal', S.brass, w * 0.4, w * 0.4, h * 0.2, 0, h * 0.62, 0, 6);
        d.box('matte', S.cream, w * 1.5, h * 0.2, 0.5, 0, h * 0.18, w * 0.95);
      });
    }
  }
  // Glasses hanging over the counter, and a tap.
  at(d, BAR_AT + 0.22, 120, 13, () => {
    d.cyl('metal', S.brass, 1.2, 2.4, 9, 0, 0, 0, 10);
    d.box('metal', S.brass, 13, 2.2, 2.2, 0, 8, 0);
    for (const x of [-5, 0, 5]) d.cyl('matte', x ? S.wine : S.teal, 0.9, 0.6, 5, x, 10, 0.6, 8);
  });
}

function bandstand(d: Deco) {
  const a = BAND_AT - HALF;
  const b = BAND_AT + HALF;
  const arc = (f: 'matte' | 'metal' | 'glow', c: string | Color, p: [number, number][], seg = 18) => d.add(f, c, arcOf(p, a, b, seg));
  arc('matte', S.wood, [[164, FLOOR_Y + 10], [100, FLOOR_Y + 10]]);
  arc('matte', S.wine, [[100, FLOOR_Y + 10], [100, FLOOR_Y]]);
  arc('metal', S.brass, [[101, FLOOR_Y + 11], [98.6, FLOOR_Y + 11], [98.6, FLOOR_Y + 8.6], [101, FLOOR_Y + 8.6]]);
  for (let k = 0; k < 15; k++) at(d, a + ((b - a) * (k + 0.5)) / 15, 98, FLOOR_Y + 5, () => d.ball('glow', lit('#ffc04d', 1.9), 1.5, 0, 0, 0, 1, 1, 1, 8));
  // The shell: a sunrise in cream and wine with a neon edge.
  arc('matte', S.plum, [[164, FLOOR_Y], [164, TRANSOM]]);
  at(d, BAND_AT, 159, FLOOR_Y + 10, () => {
    const n = 13;
    for (let k = 0; k < n; k++) {
      const t0 = (k / n) * Math.PI;
      const t1 = ((k + 1) / n) * Math.PI;
      const R = 66 - Math.abs(k - (n - 1) / 2) * 1.2;
      d.cut('matte', k % 2 ? S.wine : '#ffb45e', [[Math.cos(t0) * 15, Math.sin(t0) * 15], [Math.cos(t0) * R, Math.sin(t0) * R], [Math.cos((t0 + t1) / 2) * (R + 6), Math.sin((t0 + t1) / 2) * (R + 6)], [Math.cos(t1) * R, Math.sin(t1) * R], [Math.cos(t1) * 15, Math.sin(t1) * 15]], 2.4, 0, 0, 0);
      const m = (t0 + t1) / 2;
      d.ball('glow', lit('#ff4fa0', 1.9), 1.7, Math.cos(m) * (R + 6), Math.sin(m) * (R + 6), 1.6, 1, 1, 1, 8);
    }
    d.ring('glow', lit('#ff3d8b', 1.7), 50, 0.9, 0, 0, 1.8, {}, Math.PI, 30);
    d.ring('glow', lit('#ff3d8b', 1.7), 33, 0.9, 0, 0, 1.8, {}, Math.PI, 26);
    d.cut('metal', S.brass, Array.from({ length: 17 }, (_, i) => [Math.cos((i / 16) * Math.PI) * 15.5, Math.sin((i / 16) * Math.PI) * 15.5] as [number, number]), 3, 0, 0, 0.4);
  });
}

function stern(d: Deco) {
  // One-armed bandits.
  for (const [k, g] of [106, 117.5, 134.5, 146].entries())
    at(d, g * deg, 143, FLOOR_Y, () => {
      const c = [S.wine, S.teal, '#d8582a', S.plum][k];
      d.prism('matte', c, 23, 17, 34, 2, 0, 0, 0);
      d.box('metal', S.brass, 25, 2.4, 20, 0, 34, 1);
      d.prism('matte', c, 21, 14, 30, 2, 0, 36, 0);
      d.box('matte', S.coal, 17, 11, 1.2, 0, 41, 7.2);
      for (let i = 0; i < 3; i++) d.box('glow', lit(['#fff0c4', '#ffe2a0', '#fff0c4'][i], 0.9), 4.6, 9, 0.8, -5.3 + i * 5.3, 42, 7.8);
      for (let i = 0; i < 3; i++) d.box('glow', lit(['#ff3d5a', '#ffb02e', '#ff3d5a'][i], 1.1), 2.6, 3, 0.6, -5.3 + i * 5.3, 45, 8.2);
      d.cyl('matte', c, 10.5, 10.5, 14, 0, 59, 0, 24, { rx: Math.PI / 2 });
      d.ring('glow', lit(['#ffc531', '#ff5aa0', '#35d6e8', '#ffc531'][k], 1.6), 9.6, 0.9, 0, 66, 7.4);
      d.ball('glow', lit('#ffd23f', 1.2), 4.2, 0, 66, 7, 1, 1, 0.3, 10);
      d.rod('metal', S.brass, 0.9, [12.5, 40, 2], [15.5, 56, 4], 6);
      d.ball('matte', '#ff3340', 2.4, 15.7, 57.5, 4.1);
      d.box('matte', S.coal, 13, 3, 3, 0, 27, 9);
      for (let i = 0; i < 4; i++) d.cyl('glow', lit(i % 2 ? '#35d6e8' : '#ffc531', 1.3), 1.1, 1.1, 1, -6 + i * 4, 36.6, 8.6, 8);
      // Somewhere to sit.
      d.cyl('metal', S.brassDeep, 1.1, 5, 26, 0, 0, 25, 10);
      d.cyl('matte', S.wine, 6.2, 5.8, 4, 0, 26, 25, 16);
    });
  // The lounge: a curved sofa, lamps and a planter.
  const a = -150 * deg;
  const b = -104 * deg;
  const arc = (f: 'matte' | 'metal', c: string, p: [number, number][]) => d.add(f, c, arcOf(p, a, b, 16));
  arc('matte', S.teal, [[150, FLOOR_Y + 3], [150, -4], [146, 0], [142, -4], [142, -15], [126, -15], [124, -18], [124, FLOOR_Y + 3]]);
  arc('metal', S.brassDeep, [[124, FLOOR_Y + 3.4], [124, FLOOR_Y], [150, FLOOR_Y]]);
  for (let k = 1; k < 12; k++) at(d, a + ((b - a) * k) / 12, 142.4, -15, () => d.box('matte', S.tealDeep, 0.8, 13, 0.8, 0, 0, 0));
  for (const g of [-112, -128, -144])
    at(d, g * deg, 108, FLOOR_Y, () => {
      d.cyl('metal', S.brassDeep, 1.4, 6, 18, 0, 0, 0, 12);
      d.cyl('matte', S.coal, 10, 10, 1.6, 0, 18, 0, 20);
      d.cyl('metal', S.brass, 10.4, 10.4, 0.8, 0, 17.4, 0, 20);
      d.cyl('metal', S.brass, 0.6, 1.8, 7, 0, 19.6, 0, 8);
      d.cyl('glow', lit('#ffb45e', 1.4), 2.4, 5, 5.5, 0, 26, 0, 14);
    });
  // The doors.
  at(d, Math.PI, 163, FLOOR_Y, () => {
    d.prism('matte', S.plum, 72, 6, 114, 4, 0, 0, -2);
    d.box('metal', S.brass, 60, 88, 3, 0, 0, 1);
    for (const s of [-1, 1]) {
      d.box('matte', S.wine, 26.6, 84, 3, s * 14, 0, 2.4);
      d.box('matte', S.wineDeep, 20, 24, 1, s * 14, 6, 4.2);
      d.ring('metal', S.brass, 7.6, 1.3, s * 14, 58, 4.2);
      d.cyl('glow', lit('#ffcf7a', 1.15), 7.2, 7.2, 1, s * 14, 57.5, 4, 22, { rx: Math.PI / 2 });
      d.cyl('metal', S.brass, 0.9, 0.9, 16, s * 3.4, 34, 5.4, 8);
      d.box('metal', S.brassDeep, 20, 1.2, 1, s * 14, 34, 4.2);
    }
    for (let k = 0; k < 7; k++) {
      const t = ((k + 0.5) / 7) * Math.PI;
      d.rod('metal', S.brassDeep, 0.9, [Math.cos(t) * 8, 88 + Math.sin(t) * 6, 2.6], [Math.cos(t) * 28, 88 + Math.sin(t) * 18, 2.6], 5);
    }
  });
  // Planters by the ribs, with broad flat leaves.
  for (const g of [-90, 90, -26.5, 26.5, 158, -158])
    at(d, g * deg, 150, FLOOR_Y, () => {
      d.cyl('metal', S.brass, 8.4, 6, 15, 0, 0, 0, 14);
      d.cyl('metal', S.brassDeep, 9, 9, 1.8, 0, 13.6, 0, 14);
      for (let k = 0; k < 9; k++) {
        const t = k * 2.4;
        const L = 21 + ((k * 7) % 5) * 3;
        const lean = 0.45 + ((k * 5) % 7) * 0.085;
        const leaf: [number, number][] = [[0, 0], [2.6, L * 0.34], [2.2, L * 0.66], [0, L], [-2.2, L * 0.66], [-2.6, L * 0.34]];
        d.at(Math.cos(t) * 2.4, 14, Math.sin(t) * 2.4, 1, () => d.cut('matte', k % 3 ? '#1f8a5a' : '#2fae6a', leaf, 0.5, 0, 0, 0, { rx: -lean }), { ry: t });
      }
    });
}

/** The carpet: a compass rose in wine, plum and gold, with the table's shadow already on it. */
function carpet(scale: number): CanvasTexture {
  const N = 2048 * scale;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const R = N / 2;
  const u = R / 172;
  g.translate(R, R);
  const ring = (r: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(0, 0, r * u, 0, Math.PI * 2);
    g.fill();
  };
  const star = (n: number, r0: number, r1: number, color: string, turn = 0) => {
    g.fillStyle = color;
    g.beginPath();
    for (let k = 0; k < n * 2; k++) {
      const a = turn + (k / (n * 2)) * Math.PI * 2;
      const r = (k % 2 ? r0 : r1) * u;
      k ? g.lineTo(Math.sin(a) * r, -Math.cos(a) * r) : g.moveTo(Math.sin(a) * r, -Math.cos(a) * r);
    }
    g.closePath();
    g.fill();
  };
  ring(172, S.wineDeep);
  ring(160, S.brassDeep);
  ring(157, '#701634');
  // Scales, like the feathers of a wing, row over row.
  for (let row = 7; row >= 0; row--) {
    const r = 92 + row * 8.6;
    const n = 48;
    for (let k = 0; k < n; k++) {
      const a = ((k + (row % 2) / 2) / n) * Math.PI * 2;
      const x = Math.sin(a) * r * u;
      const y = -Math.cos(a) * r * u;
      for (const [q, col] of [[8.4, S.brassDeep], [7.5, row % 2 ? '#8c1a3c' : '#5e1430'], [4.6, S.brassDeep], [3.9, row % 2 ? '#5e1430' : '#8c1a3c']] as const) {
        g.fillStyle = col;
        g.beginPath();
        g.arc(x, y, q * u, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  ring(92, S.brassDeep);
  ring(89.5, S.plum);
  star(16, 52, 88, S.wine);
  star(16, 50, 84, '#a3284a', Math.PI / 16);
  star(8, 40, 86, S.brass);
  star(8, 38, 80, S.tealDeep);
  ring(56, S.brassDeep);
  ring(54, S.wineDeep);
  // Shadows: the table's pedestal and the four chairs, hatched at the edge like a comic does it.
  g.fillStyle = 'rgba(18,8,26,0.72)';
  g.beginPath();
  g.arc(0, 0, 45 * u, 0, Math.PI * 2);
  g.fill();
  for (let k = 0; k < 4; k++) {
    g.save();
    g.rotate((k * Math.PI) / 2);
    g.beginPath();
    g.ellipse(0, 46 * u, 20 * u, 17 * u, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// ---------------------------------------------------------------------------
// Signs.
// ---------------------------------------------------------------------------

interface Sign {
  text: string;
  color: string;
  a: number;
  r: number;
  y: number;
  w: number;
  font: string;
}
const SIGNS: Sign[] = [
  { text: 'Bar', color: '#ffb02e', a: BAR_AT - 0.21, r: 158, y: 61, w: 48, font: 'italic 800 190px "Bricolage Grotesque", sans-serif' },
  { text: 'THE INVISIBLE HANDS', color: '#35d6e8', a: BAND_AT, r: 157, y: 63, w: 84, font: '400 92px "Anton", "Bricolage Grotesque", sans-serif' },
  { text: 'HIGH DEMAND', color: '#ff3d8b', a: Math.PI, r: 157, y: 64, w: 66, font: '400 130px "Anton", "Bricolage Grotesque", sans-serif' },
];

function signs() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256 * SIGNS.length;
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  const draw = () => {
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, c.width, c.height);
    SIGNS.forEach((s, i) => {
      g.save();
      g.translate(512, 256 * i + 128);
      g.font = s.font;
      const k = Math.min(1, 960 / g.measureText(s.text).width);
      g.scale(k, k);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineJoin = 'round';
      g.strokeStyle = s.color;
      g.lineWidth = 16 / k;
      g.strokeText(s.text, 0, 0);
      g.strokeStyle = '#fff6ea';
      g.lineWidth = 5 / k;
      g.strokeText(s.text, 0, 0);
      g.restore();
    });
    t.needsUpdate = true;
  };
  draw();
  void FONTS_READY.then(draw);
  const parts = SIGNS.map((s, i) => {
    const g = new PlaneGeometry(s.w, s.w / 4);
    const uv = g.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) uv.setY(k, (SIGNS.length - 1 - i + uv.getY(k)) / SIGNS.length);
    const p = polar(s.a, s.r, s.y);
    return g.rotateY(-s.a).translate(p.x, p.y, p.z);
  });
  const mat = new MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: DoubleSide });
  const mesh = new Mesh(mergeGeometries(parts)!, mat);
  mesh.renderOrder = 21;
  return { mesh, mat, t };
}

/** Slanted strokes of reflected light, the way a comic says "glass". */
function panes(): BufferGeometry {
  const pos: number[] = [];
  for (let i = 0; i < RIBS; i++) {
    const m = i * BAY;
    if (covered(m)) continue;
    for (const [x, w, y0, y1] of [[-0.30, 0.10, -20, 44], [-0.16, 0.035, -20, 44], [0.20, 0.06, -20, 44]]) {
      const lean = 0.16;
      const p = (u: number, y: number) => polar(m + u * BAY, 168.4, y).toArray();
      const a = p(x, y0);
      const b = p(x + w, y0);
      const c = p(x + w + lean, y1);
      const e = p(x + lean, y1);
      pos.push(...a, ...b, ...c, ...a, ...c, ...e);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  return g;
}

export function Salon() {
  const low = useGame((s) => s.settings.quality === 'low');
  const parts = useMemo(() => {
    const d = new Deco();
    hull(d);
    bar(d);
    bandstand(d);
    stern(d);
    const room = aboard(d);
    for (const o of room.children) {
      o.updateMatrix();
      o.matrixAutoUpdate = false;
    }
    const map = carpet(low ? 0.5 : 1);
    const floor = new Mesh(new CircleGeometry(172, 64).rotateX(-Math.PI / 2), printed(map));
    floor.position.y = FLOOR_Y;
    const glass = new Mesh(panes(), new MeshBasicMaterial({ color: '#8fa8ff', transparent: true, opacity: 0.09, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));
    glass.renderOrder = 22;
    return { room, floor, map, glass, sign: signs() };
  }, [low]);
  useEffect(
    () => () => {
      disposeModel(parts.room);
      parts.floor.geometry.dispose();
      parts.floor.material.dispose();
      parts.map.dispose();
      parts.glass.geometry.dispose();
      parts.glass.material.dispose();
      parts.sign.mesh.geometry.dispose();
      parts.sign.mat.dispose();
      parts.sign.t.dispose();
    },
    [parts],
  );
  const group = useRef<Group>(null);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    parts.sign.mat.color.setScalar(1.25 * lightState.neonPower * (0.96 + 0.04 * Math.sin(t * 23)));
    shipLight.uGlow.value = 0.75 + 0.3 * lightState.neonPower;
  });
  return (
    <group ref={group}>
      <primitive object={parts.room} />
      <primitive object={parts.floor} />
      <primitive object={parts.glass} />
      <primitive object={parts.sign.mesh} />
    </group>
  );
}
