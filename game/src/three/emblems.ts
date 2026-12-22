import { BoxGeometry, CylinderGeometry, OctahedronGeometry, SphereGeometry } from 'three';
import { GROUPS } from '../engine/board';
import type { GroupId } from '../engine/types';
import { C, type Deco, jewel, lit, type Paint } from './kit';

// One bold object per industry, three to a family so neighbours differ. Each is drawn about one unit
// tall and wide, standing on y = 0 and facing +z, then placed and scaled by `emblem`.

type Draw = (d: Deco, color: Paint) => void;

/** Points round an arc, for outlines. */
const arc = (cx: number, cy: number, r: number, from: number, to: number, n = 16): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / n;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });

const taco: Draw = (d, color) => {
  // Fillings heaped between two folded shells.
  for (let i = 0; i < 9; i++) {
    const a = 0.25 + (i / 8) * (Math.PI - 0.5);
    const tone = ['#3f9a3a', C.red, '#ffc53a'][i % 3];
    d.ball('enamel', tone, 0.13, Math.cos(a) * 0.42, 0.12 + Math.sin(a) * 0.45, 0, 1, 1, 1.1, 10);
  }
  const shell: [number, number][] = [...arc(0, 0.08, 0.5, 0, Math.PI, 24)];
  for (const z of [-0.14, 0.14]) {
    d.cut('enamel', color, shell, 0.07, 0, 0, z, { rx: z * 0.9 });
    d.ring('metal', C.gold, 0.5, 0.026, 0, 0.08, z, { rx: z * 0.9 }, Math.PI, 24);
  }
  d.box('metal', C.gold, 1.04, 0.08, 0.34);
};

const noodles: Draw = (d, color) => {
  d.lathe('enamel', color, [[0, 0], [0.22, 0], [0.2, 0.07], [0.36, 0.14], [0.48, 0.3], [0.52, 0.46], [0.47, 0.46], [0.4, 0.38], [0, 0.38]]);
  d.ring('metal', C.gold, 0.5, 0.032, 0, 0.46, 0, { rx: Math.PI / 2 });
  d.ring('metal', C.gold, 0.21, 0.022, 0, 0.04, 0, { rx: Math.PI / 2 });
  for (const [x, z, r] of [[0, 0, 0.3], [0.1, 0.08, 0.18], [-0.12, -0.05, 0.2], [0.02, -0.1, 0.12]]) d.ring('enamel', '#ffd66b', r, 0.04, x, 0.46, z, { rx: Math.PI / 2 });
  d.ball('enamel', C.red, 0.1, -0.14, 0.5, 0.14);
  d.rod('enamel', C.lacquer, 0.028, [-0.05, 0.42, 0], [0.42, 1, 0.02]);
  d.rod('enamel', C.lacquer, 0.028, [0.08, 0.4, 0], [0.56, 0.92, 0.02]);
  d.ball('metal', C.gold, 0.045, 0.42, 1, 0.02);
  d.ball('metal', C.gold, 0.045, 0.56, 0.92, 0.02);
};

const cup: Draw = (d, color) => {
  d.lathe('metal', C.gold, [[0, 0], [0.42, 0], [0.55, 0.07], [0.5, 0.09], [0.3, 0.05], [0, 0.05]]);
  d.lathe('enamel', color, [[0, 0.05], [0.24, 0.05], [0.34, 0.2], [0.39, 0.58], [0.34, 0.58], [0.31, 0.52], [0, 0.52]]);
  d.cyl('enamel', '#2a1208', 0.33, 0.33, 0.02, 0, 0.52, 0, 24);
  d.ring('metal', C.gold, 0.375, 0.03, 0, 0.58, 0, { rx: Math.PI / 2 });
  d.ring('metal', C.gold, 0.16, 0.045, 0.42, 0.34, 0, { rz: -Math.PI / 2 }, Math.PI);
  // Two curls of steam in brass.
  for (const x of [-0.11, 0.11]) {
    d.ring('metal', C.gold, 0.09, 0.026, x, 0.71, 0, { rz: -Math.PI / 2 }, Math.PI);
    d.ring('metal', C.gold, 0.09, 0.026, x, 0.89, 0, { rz: Math.PI / 2 }, Math.PI);
  }
};

const moka: Draw = (d, color) => {
  d.cyl('enamel', color, 0.24, 0.36, 0.42, 0, 0, 0, 8);
  d.cyl('metal', C.gold, 0.26, 0.26, 0.08, 0, 0.42, 0, 8);
  d.cyl('enamel', color, 0.34, 0.23, 0.36, 0, 0.5, 0, 8);
  d.cyl('metal', C.gold, 0.12, 0.36, 0.08, 0, 0.86, 0, 8);
  d.ball('enamel', C.lacquer, 0.08, 0, 0.98, 0);
  d.cyl('metal', C.gold, 0.03, 0.09, 0.3, -0.38, 0.6, 0, 8, { rz: 0.75 });
  d.ring('enamel', C.lacquer, 0.2, 0.05, 0.3, 0.64, 0, { rz: -Math.PI / 2 }, Math.PI);
  d.cyl('metal', C.gold, 0.38, 0.38, 0.04, 0, 0, 0, 8);
};

const croissant: Draw = (d) => {
  for (let i = -4; i <= 4; i++) {
    const a = Math.PI / 2 + i * 0.34;
    const s = 1 - Math.abs(i) * 0.16;
    d.ball('enamel', i % 2 ? '#c7781f' : '#e79a34', 0.23 * s, Math.cos(a) * 0.46, 0.1 + Math.sin(a) * 0.5, 0, 1, 1.05, 0.9, 12);
    if (i < 4) d.ring('metal', C.gold, 0.2 * s, 0.016, Math.cos(a - 0.17) * 0.46, 0.1 + Math.sin(a - 0.17) * 0.5, 0, { ry: Math.PI / 2, rz: 0 });
  }
  d.box('metal', C.gold, 0.96, 0.05, 0.34);
};

const apple: Draw = (d, color) => {
  d.lathe('enamel', color, [[0, 0.07], [0.18, 0], [0.38, 0.1], [0.46, 0.36], [0.42, 0.62], [0.27, 0.74], [0.1, 0.72], [0, 0.66]]);
  d.cyl('metal', C.gold, 0.028, 0.035, 0.24, 0.02, 0.66, 0, 8, { rz: -0.12 });
  d.cut('metal', C.gold, [[0, 0], [0.14, 0.1], [0.34, 0.09], [0.22, -0.04], [0.08, -0.05]], 0.03, 0.05, 0.85, 0);
  d.ball('glow', lit('#eaffc8', 0.8), 0.05, -0.2, 0.55, 0.36, 0.7, 1.3, 0.4);
};

const basket: Draw = (d, color) => {
  d.lathe('metal', C.brass, [[0, 0], [0.32, 0], [0.42, 0.16], [0.5, 0.38], [0.45, 0.38], [0, 0.3]], 0, 0, 0, 16);
  for (const y of [0.12, 0.25, 0.38]) d.ring('metal', C.gold, 0.355 + y * 0.38, 0.022, 0, y, 0, { rx: Math.PI / 2 }, Math.PI * 2, 16);
  const fruit = [color, C.red, '#ff9d1e', color, '#ffc53a', C.red];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    d.ball('enamel', fruit[i], 0.16, Math.cos(a) * 0.24, 0.44, Math.sin(a) * 0.24);
  }
  d.ball('enamel', color, 0.19, 0, 0.56, 0);
  d.ring('metal', C.gold, 0.46, 0.035, 0, 0.4, 0, {}, Math.PI);
};

const pear: Draw = (d, color) => {
  d.lathe('enamel', color, [[0, 0.05], [0.2, 0], [0.38, 0.1], [0.42, 0.28], [0.34, 0.44], [0.2, 0.58], [0.17, 0.76], [0.09, 0.84], [0, 0.85]]);
  d.cyl('metal', C.gold, 0.025, 0.032, 0.2, 0.02, 0.83, 0, 8, { rz: -0.2 });
  d.cut('metal', C.gold, [[0, 0], [0.12, 0.1], [0.3, 0.06], [0.18, -0.05]], 0.03, 0.05, 0.95, 0);
  d.ring('metal', C.gold, 0.405, 0.022, 0, 0.2, 0, { rx: Math.PI / 2 });
};

const cross: Draw = (d, color) => {
  const plus = (a: number, b: number): [number, number][] => [[-a, b], [-a, a], [-b, a], [-b, -a], [-a, -a], [-a, -b], [a, -b], [a, -a], [b, -a], [b, a], [a, a], [a, b]];
  d.cut('metal', C.gold, plus(0.21, 0.5), 0.18, 0, 0.5, 0);
  d.cut('enamel', color, plus(0.15, 0.44), 0.25, 0, 0.5, 0);
  d.ball('glow', lit('#d8fff5', 1.3), 0.085, 0, 0.5, 0.125, 1, 1, 0.3);
  d.ball('glow', lit('#d8fff5', 1.3), 0.085, 0, 0.5, -0.125, 1, 1, 0.3);
};

const capsule: Draw = (d, color) => {
  d.cyl('metal', C.gold, 0.3, 0.36, 0.08, 0, 0, 0, 16);
  d.at(0, 0.56, 0, 1, () => {
    d.cyl('enamel', color, 0.24, 0.24, 0.27, 0, 0, 0, 20);
    d.ball('enamel', color, 0.24, 0, 0.27, 0, 1, 1, 1, 20);
    d.cyl('enamel', C.cream, 0.24, 0.24, 0.27, 0, -0.27, 0, 20);
    d.ball('enamel', C.cream, 0.24, 0, -0.27, 0, 1, 1, 1, 20);
    d.ring('metal', C.gold, 0.25, 0.028, 0, 0, 0, { rx: Math.PI / 2 });
  }, { rz: -0.6 });
};

const flask: Draw = (d) => {
  d.lathe('glow', lit('#2fd6c8', 0.75), [[0, 0.04], [0.4, 0.04], [0.44, 0.12], [0.24, 0.46], [0, 0.46]]);
  d.lathe('enamel', C.navy, [[0.245, 0.45], [0.13, 0.64], [0.12, 0.9], [0.09, 0.9], [0, 0.88]]);
  for (const [r, y] of [[0.44, 0.08], [0.25, 0.46], [0.135, 0.66], [0.14, 0.9]]) d.ring('metal', C.gold, r, 0.03, 0, y, 0, { rx: Math.PI / 2 });
  for (let i = 0; i < 3; i++) d.ball('glow', lit('#2fd6c8', 1.3), 0.05 + i * 0.008, (i - 1) * 0.07, 0.98 + i * 0.07, 0);
  for (const s of [-1, 1]) d.rod('metal', C.gold, 0.025, [s * 0.43, 0.06, 0], [s * 0.12, 0.66, 0]);
};

const joystick: Draw = (d, color) => {
  d.prism('enamel', C.lacquer, 0.98, 0.62, 0.2, 0.16, 0, 0, 0);
  d.prism('metal', C.gold, 1.02, 0.66, 0.035, 0.17, 0, 0.2, 0);
  d.cyl('metal', C.gold, 0.16, 0.2, 0.07, -0.16, 0.23, 0, 20);
  d.cyl('metal', C.gold, 0.05, 0.05, 0.44, -0.16, 0.28, 0, 12);
  d.ball('enamel', color, 0.22, -0.16, 0.82, 0, 1, 1, 1, 20);
  d.ball('glow', lit('#ffe3f4', 0.9), 0.04, -0.24, 0.9, 0.18);
  d.cyl('glow', lit('#ff4fb0', 1.2), 0.09, 0.1, 0.08, 0.22, 0.23, 0.08, 16);
  d.cyl('glow', lit('#ffd24a', 1.1), 0.075, 0.085, 0.08, 0.34, 0.23, -0.14, 16);
};

const clapper: Draw = (d, color) => {
  d.box('enamel', C.lacquer, 0.9, 0.52, 0.16);
  d.box('metal', C.gold, 0.94, 0.04, 0.2);
  d.box('glow', lit('#ff4fb0', 0.9), 0.62, 0.04, 0.18, 0, 0.2, 0);
  d.box('glow', lit(C.warm, 0.8), 0.45, 0.035, 0.18, 0, 0.32, 0);
  const slat = () => {
    d.box('enamel', color, 0.94, 0.15, 0.18, 0.47, 0, 0);
    for (let i = 0; i < 3; i++) d.cut('metal', C.gold, [[0, 0], [0.1, 0], [0.19, 0.15], [0.09, 0.15]], 0.2, 0.1 + i * 0.28, 0, 0);
  };
  d.at(-0.47, 0.52, 0, 1, slat);
  d.at(-0.47, 0.69, 0, 1, slat, { rz: 0.34 });
  d.ball('metal', C.gold, 0.07, -0.45, 0.68, 0.08);
};

const microphone: Draw = (d, color) => {
  d.cyl('enamel', C.lacquer, 0.34, 0.4, 0.09, 0, 0, 0, 24);
  d.ring('metal', C.gold, 0.35, 0.025, 0, 0.09, 0, { rx: Math.PI / 2 });
  d.cyl('metal', C.gold, 0.045, 0.06, 0.34, 0, 0.09, 0, 12);
  d.ring('metal', C.gold, 0.27, 0.035, 0, 0.66, 0, { rz: Math.PI }, Math.PI);
  d.cyl('enamel', C.lacquer, 0.15, 0.11, 0.24, 0, 0.42, 0, 16);
  d.ball('enamel', color, 0.23, 0, 0.78, 0, 1, 1.12, 1, 20);
  for (const y of [0.68, 0.78, 0.88]) d.ring('metal', C.gold, y === 0.78 ? 0.235 : 0.21, 0.018, 0, y, 0, { rx: Math.PI / 2 });
  d.ring('metal', C.gold, 0.235, 0.014, 0, 0.78, 0, {}, Math.PI);
};

const app: Draw = (d, color) => {
  const tile = (r: number, k: number): [number, number][] => [...arc(r, r, k, 0, Math.PI / 2, 6), ...arc(-r, r, k, Math.PI / 2, Math.PI, 6), ...arc(-r, -r, k, Math.PI, Math.PI * 1.5, 6), ...arc(r, -r, k, Math.PI * 1.5, Math.PI * 2, 6)];
  d.box('metal', C.gold, 0.46, 0.08, 0.26);
  d.cut('metal', C.gold, tile(0.3, 0.17), 0.16, 0, 0.54, 0);
  d.cut('enamel', color, tile(0.29, 0.13), 0.22, 0, 0.54, 0);
  for (const x of [-0.16, 0.16])
    for (const y of [-0.16, 0.16]) {
      const bright = x > 0 && y > 0;
      for (const z of [-0.115, 0.115]) d.box('glow', lit(bright ? '#ffd24a' : '#cfe0ff', 1.1), 0.22, 0.22, 0.02, x, 0.43 + y, z);
    }
};

const microchip: Draw = (d, color) => {
  d.box('metal', C.gold, 0.5, 0.08, 0.3);
  const cy = 0.55;
  d.add('metal', C.gold, new BoxGeometry(0.72, 0.72, 0.14), 0, cy, 0);
  d.add('enamel', C.lacquer, new BoxGeometry(0.64, 0.64, 0.19), 0, cy, 0);
  d.add('enamel', color, new BoxGeometry(0.4, 0.4, 0.22), 0, cy, 0);
  d.add('glow', lit('#5f93ff', 1.7), new BoxGeometry(0.18, 0.18, 0.24), 0, cy, 0);
  for (let i = -2; i <= 2; i++) {
    for (const s of [-1, 1]) d.add('metal', C.gold, new BoxGeometry(0.13, 0.065, 0.07), s * 0.42, cy + i * 0.13, 0);
    d.add('metal', C.gold, new BoxGeometry(0.065, 0.13, 0.07), i * 0.13, cy + 0.42, 0);
  }
};

const cloud: Draw = (d, color) => {
  d.cyl('metal', C.gold, 0.2, 0.28, 0.07, 0, 0, 0, 16);
  d.cyl('metal', C.gold, 0.035, 0.035, 0.36, 0, 0.06, 0, 8);
  for (const [x, y, r] of [[-0.3, 0.55, 0.22], [0.32, 0.54, 0.2], [-0.05, 0.69, 0.3], [0.19, 0.67, 0.21], [0.02, 0.52, 0.24]]) d.ball('enamel', color, r, x, y, 0, 1, 1, 0.8, 18);
  d.box('metal', C.gold, 0.84, 0.05, 0.3, 0, 0.36, 0);
  for (const x of [-0.24, 0, 0.24]) d.ball('glow', lit('#cfe0ff', 1.4), 0.045, x, 0.53, 0.22);
};

const watch: Draw = (d, color) => {
  const cy = 0.54;
  for (const s of [-1, 1]) {
    d.box('enamel', C.lacquer, 0.3, 0.22, 0.09, 0, cy + s * 0.43 - 0.11, 0);
    d.box('metal', C.gold, 0.34, 0.035, 0.12, 0, cy + s * 0.36 - 0.018, 0);
  }
  d.add('metal', C.gold, new CylinderGeometry(0.39, 0.39, 0.17, 32), 0, cy, 0, { rx: Math.PI / 2 });
  for (const s of [-1, 1]) {
    d.add('enamel', C.navy, new CylinderGeometry(0.32, 0.32, 0.02, 32), 0, cy, s * 0.085, { rx: Math.PI / 2 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      d.ball('glow', lit(C.warm, i % 3 ? 0.8 : 1.5), i % 3 ? 0.018 : 0.028, Math.cos(a) * 0.25, cy + Math.sin(a) * 0.25, s * 0.1, 1, 1, 0.5, 6);
    }
    d.rod('metal', C.gold, 0.022, [0, cy, s * 0.11], [0.0, cy + 0.21, s * 0.11]);
    d.rod('metal', C.gold, 0.028, [0, cy, s * 0.11], [s * 0.14, cy + 0.07, s * 0.11]);
    d.ring('enamel', color, 0.355, 0.022, 0, cy, s * 0.085);
  }
  d.cyl('metal', C.gold, 0.06, 0.06, 0.09, 0.42, cy - 0.045, 0, 10, { rz: Math.PI / 2 });
};

const yacht: Draw = (d, color) => {
  d.cut('enamel', C.navy, [[-0.42, 0.06], [0.34, 0.06], [0.56, 0.3], [-0.52, 0.3]], 0.24, 0, 0, 0);
  d.box('metal', C.gold, 1.08, 0.035, 0.27, 0.02, 0.29, 0);
  d.box('metal', C.gold, 0.6, 0.06, 0.2, -0.03, 0, 0);
  d.cyl('metal', C.gold, 0.018, 0.025, 0.72, -0.02, 0.3, 0, 8);
  d.cut('metal', C.gold, [[0.03, 0.4], [0.47, 0.4], [0.03, 0.98]], 0.045);
  d.cut('enamel', color, [[-0.07, 0.4], [-0.45, 0.4], [-0.07, 0.86]], 0.045);
  for (const x of [-0.24, -0.04, 0.16]) d.ball('glow', lit(C.warm, 1.2), 0.035, x, 0.18, 0.12, 1, 1, 0.3, 8);
};

const diamond: Draw = (d, color) => {
  d.cyl('metal', C.gold, 0.1, 0.24, 0.12, 0, 0, 0, 8);
  // Two faceted cones, table up, held in a gold girdle.
  d.cyl('enamel', '#9fd8ff', 0.5, 0.02, 0.5, 0, 0.11, 0, 8);
  d.cyl('enamel', '#d9f2ff', 0.3, 0.5, 0.24, 0, 0.64, 0, 8);
  d.cyl('glow', lit('#bfe8ff', 0.7), 0.29, 0.29, 0.02, 0, 0.88, 0, 8);
  d.ring('metal', C.gold, 0.505, 0.035, 0, 0.62, 0, { rx: Math.PI / 2 }, Math.PI * 2, 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    d.rod('metal', color, 0.017, [Math.sin(a) * 0.5, 0.62, Math.cos(a) * 0.5], [Math.sin(a) * 0.04, 0.12, Math.cos(a) * 0.04]);
  }
  d.add('glow', lit('#ffffff', 1.3), new OctahedronGeometry(0.06).scale(1, 1.8, 1), 0.34, 1.0, 0.1);
  d.add('glow', lit(C.warm, 1.4), new SphereGeometry(0.03, 8, 6), -0.36, 0.92, 0.15);
};

const EMBLEMS: Record<GroupId, Draw[]> = {
  street: [taco, noodles],
  coffee: [cup, moka, croissant],
  fresh: [apple, basket, pear],
  health: [cross, capsule, flask],
  fun: [joystick, clapper, microphone],
  tech: [app, microchip, cloud],
  luxury: [watch, yacht, diamond],
};

/** The industry's sculpture, variant `v`, standing on (x, y, z) about `scale` units tall. */
export function emblem(d: Deco, group: GroupId, v: number, x: number, y: number, z: number, scale: number) {
  const list = EMBLEMS[group];
  d.at(x, y, z, scale, () => list[v % list.length](d, jewel(GROUPS[group].color)));
}
