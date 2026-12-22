import { CylinderGeometry, type Object3D } from 'three';
import { SPACES } from '../engine/board';
import { chips, ownerLight } from './cityKit';
import { C, Deco, lit } from './kit';

// The board's landmarks: one bold sculpture each, in the same enamel, brass and lacquer as the firms.
// Local frame as in cityKit: +z toward the outer edge.

type Draw = (d: Deco) => void;

const arc = (cx: number, cy: number, r: number, from: number, to: number, n = 16): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / n;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });

/** Stepped lacquer base edged in brass. Returns the height of its top. */
function base(d: Deco, w: number, depth: number, z = 0, cut = 0.16) {
  d.prism('enamel', C.lacquer, w, depth, 0.1, cut, 0, 0, z);
  d.prism('metal', C.brass, w - 0.06, depth - 0.06, 0.025, cut, 0, 0.1, z);
  d.prism('enamel', C.marble, w - 0.18, depth - 0.18, 0.07, cut * 0.8, 0, 0.125, z);
  return 0.195;
}

/** A slim pillar with a glowing globe. */
function lantern(d: Deco, x: number, y: number, z: number, h: number) {
  d.cyl('enamel', C.lacquer, 0.07, 0.09, 0.07, x, y, z, 8);
  d.cyl('metal', C.brass, 0.022, 0.03, h, x, y + 0.07, z, 8);
  d.ball('glow', lit(C.warm, 1.5), 0.065, x, y + h + 0.13, z);
  d.cyl('metal', C.gold, 0.02, 0.05, 0.035, x, y + h + 0.18, z, 8);
}

/** The bell that swings, hung from a point. */
function bell(y: number): Object3D {
  const d = new Deco();
  d.cyl('metal', C.gold, 0.025, 0.025, 0.14, 0, -0.14, 0, 8);
  d.lathe('metal', C.gold, [[0, -0.14], [0.14, -0.17], [0.23, -0.28], [0.26, -0.52], [0.31, -0.68], [0.45, -0.82], [0.46, -0.9], [0.38, -0.9], [0.3, -0.72], [0, -0.3]], 0, 0, 0, 32);
  for (const [r, at] of [[0.265, -0.5], [0.42, -0.79]]) d.ring('metal', C.bronze, r, 0.018, 0, at, 0, { rx: Math.PI / 2 });
  d.ball('metal', C.bronze, 0.09, 0, -0.92, 0);
  const g = d.build();
  g.name = 'bell';
  g.position.set(0, y, 0);
  return g;
}

const openingBell: Draw = (d) => {
  const y = base(d, 2.6, 1.1);
  // Sunburst behind the head of the arch.
  const top = y + 1.25;
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI;
    const r = i % 2 ? 0.98 : 1.12;
    d.rod('metal', C.gold, i % 2 ? 0.018 : 0.028, [Math.cos(a) * 0.74, top + Math.sin(a) * 0.74, 0], [Math.cos(a) * r, top + Math.sin(a) * r, 0], 6);
  }
  for (const s of [-1, 1]) {
    d.box('enamel', C.navy, 0.26, 1.25, 0.3, s * 0.72, y, 0);
    for (const k of [-0.07, 0.07]) d.box('metal', C.brass, 0.028, 1.15, 0.33, s * 0.72 + k, y, 0);
    d.box('metal', C.gold, 0.34, 0.07, 0.38, s * 0.72, y, 0);
    d.box('metal', C.gold, 0.34, 0.07, 0.38, s * 0.72, top - 0.07, 0);
    lantern(d, s * 1.1, y, 0.22, 0.45);
  }
  d.ring('enamel', C.navy, 0.72, 0.12, 0, top, 0, {}, Math.PI, 36);
  for (const r of [0.6, 0.84]) d.ring('metal', C.gold, r, 0.03, 0, top, 0, {}, Math.PI, 36);
  d.ball('glow', lit(C.warm, 1.7), 0.08, 0, top + 1.0, 0);
  d.box('metal', C.gold, 1.44, 0.05, 0.07, 0, top - 0.035, 0);
  d.extras.push(bell(top - 0.04));
};

const court: Draw = (d) => {
  const y = base(d, 2.7, 1.2, 0, 0.06);
  d.box('enamel', C.marble, 2.1, 0.08, 0.86, 0, y, 0);
  d.box('glow', lit('#ffb45c', 0.55), 1.5, 0.6, 0.3, 0, y + 0.08, 0);
  for (let i = 0; i < 6; i++) {
    const x = -0.9 + i * 0.36;
    for (const z of [-0.3, 0.3]) {
      d.cyl('metal', C.brass, 0.062, 0.072, 0.6, x, y + 0.08, z, 12);
      d.box('metal', C.gold, 0.17, 0.045, 0.17, x, y + 0.66, z);
    }
  }
  const t = y + 0.71;
  d.box('enamel', C.marble, 2.14, 0.13, 0.84, 0, t, 0);
  d.box('metal', C.gold, 2.18, 0.025, 0.88, 0, t + 0.13, 0);
  d.cut('enamel', C.marble, [[-1.05, 0], [1.05, 0], [0, 0.3]], 0.8, 0, t + 0.155, 0);
  for (const s of [-1, 1]) {
    d.rod('metal', C.gold, 0.028, [-1.09, t + 0.16, s * 0.4], [0, t + 0.47, s * 0.4]);
    d.rod('metal', C.gold, 0.028, [1.09, t + 0.16, s * 0.4], [0, t + 0.47, s * 0.4]);
  }
  // The scales of justice above it all.
  const s0 = t + 0.42;
  d.cyl('enamel', C.lacquer, 0.12, 0.17, 0.1, 0, s0, 0, 12);
  d.cyl('metal', C.gold, 0.035, 0.05, 0.74, 0, s0 + 0.08, 0, 10);
  const by = s0 + 0.72;
  d.box('metal', C.gold, 1.3, 0.05, 0.06, 0, by, 0);
  d.ball('metal', C.gold, 0.08, 0, s0 + 0.88, 0);
  d.ball('glow', lit(C.warm, 1.4), 0.04, 0, s0 + 0.99, 0);
  for (const s of [-1, 1]) {
    const x = s * 0.62;
    for (const k of [-0.17, 0.17]) d.rod('metal', C.brass, 0.012, [x, by + 0.02, 0], [x + k, by - 0.38, 0], 5);
    d.lathe('metal', C.gold, [[0, 0], [0.12, 0.015], [0.21, 0.08], [0.19, 0.09], [0, 0.04]], x, by - 0.44, 0, 20);
  }
  for (const x of [-1.2, 1.2]) lantern(d, x, y, 0.38, 0.4);
};

/** A clipped deco topiary in a brass pot: stacked green cones or balls. */
export function topiary(d: Deco, x: number, y: number, z: number, s: number, balls = false) {
  d.at(x, y, z, s, () => {
    d.cyl('enamel', C.lacquer, 0.19, 0.14, 0.18, 0, 0, 0, 10);
    d.ring('metal', C.gold, 0.19, 0.022, 0, 0.18, 0, { rx: Math.PI / 2 }, Math.PI * 2, 14);
    d.cyl('metal', C.bronze, 0.03, 0.03, 0.3, 0, 0.16, 0, 6);
    if (balls) {
      d.ball('matte', C.leaf, 0.21, 0, 0.42, 0, 1, 1, 1, 10);
      d.ball('matte', C.leafLight, 0.14, 0, 0.71, 0, 1, 1, 1, 10);
      d.ball('metal', C.gold, 0.04, 0, 0.87, 0, 1, 1, 1, 6);
    } else {
      for (let i = 0; i < 3; i++) d.cyl('matte', i % 2 ? C.leafLight : C.leaf, 0.04, 0.23 - i * 0.05, 0.26, 0, 0.24 + i * 0.2, 0, 10);
      d.ball('metal', C.gold, 0.04, 0, 0.92, 0, 1, 1, 1, 6);
    }
  });
}

const park: Draw = (d) => {
  d.prism('enamel', C.lacquer, 2.8, 1.5, 0.08, 0.35, 0, 0, 0);
  d.prism('metal', C.brass, 2.74, 1.44, 0.02, 0.33, 0, 0.08, 0);
  d.prism('matte', '#14482a', 2.64, 1.34, 0.025, 0.3, 0, 0.09, 0);
  // The fountain: a lit pool and two gold bowls with water falling between them.
  d.cyl('metal', C.gold, 0.56, 0.6, 0.12, 0, 0.1, 0, 16);
  d.cyl('glow', lit('#2fd6d0', 0.55), 0.51, 0.51, 0.015, 0, 0.215, 0, 24);
  d.cyl('metal', C.gold, 0.07, 0.11, 0.34, 0, 0.22, 0, 10);
  d.lathe('metal', C.gold, [[0, 0], [0.1, 0], [0.33, 0.09], [0.34, 0.12], [0.1, 0.08], [0, 0.08]], 0, 0.5, 0);
  d.cyl('glow', lit('#7ff0ea', 0.8), 0.3, 0.3, 0.012, 0, 0.605, 0, 20);
  d.cyl('metal', C.gold, 0.035, 0.05, 0.24, 0, 0.61, 0, 8);
  d.lathe('metal', C.gold, [[0, 0], [0.05, 0], [0.18, 0.06], [0.19, 0.085], [0, 0.05]], 0, 0.82, 0);
  d.ball('glow', lit('#c9fffb', 1.6), 0.055, 0, 0.99, 0, 1, 1.7, 1);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    d.ring('glow', lit('#9ff5ee', 0.9), 0.14, 0.011, Math.cos(a) * 0.17, 0.82, Math.sin(a) * 0.17, { ry: -a }, Math.PI, 10);
    d.ring('glow', lit('#9ff5ee', 0.75), 0.15, 0.011, Math.cos(a + 0.39) * 0.33, 0.45, Math.sin(a + 0.39) * 0.33, { ry: -a - 0.39 }, Math.PI * 0.6, 8);
  }
  for (const s of [-1, 1]) {
    topiary(d, s * 1.02, 0.1, -0.26, 1.15);
    topiary(d, s * 0.82, 0.1, 0.36, 0.72, true);
    lantern(d, s * 0.62, 0.1, -0.48, 0.45);
  }
};

const raid: Draw = (d) => {
  const y = base(d, 2.6, 1.1);
  // The regulator's shield.
  const shield = (k: number): [number, number][] => [[-0.6 * k, 0.62 * k], [0, 0.76 * k], [0.6 * k, 0.62 * k], [0.55 * k, -0.05 * k], [0.34 * k, -0.42 * k], [0, -0.68 * k], [-0.34 * k, -0.42 * k], [-0.55 * k, -0.05 * k]];
  d.cut('metal', C.gold, shield(1.1), 0.14, -0.45, y + 0.78, 0);
  d.cut('enamel', C.navy, shield(0.96), 0.2, -0.45, y + 0.78, 0);
  const star: [number, number][] = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 0.14 : 0.33;
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
  d.cut('metal', C.gold, star, 0.25, -0.45, y + 0.84, 0);
  // A searchlight on a brass yoke, looking up and out.
  d.cyl('enamel', C.lacquer, 0.22, 0.28, 0.2, 0.72, y, 0, 16);
  d.cyl('metal', C.brass, 0.05, 0.07, 0.4, 0.72, y + 0.18, 0, 10);
  d.ring('metal', C.brass, 0.3, 0.035, 0.72, y + 0.86, 0, { rz: Math.PI }, Math.PI);
  d.at(0.72, y + 0.88, 0, 1, () => {
    d.add('enamel', C.red, new CylinderGeometry(0.29, 0.2, 0.46, 24), 0, 0, 0);
    d.cyl('metal', C.gold, 0.31, 0.31, 0.06, 0, 0.2, 0, 24);
    d.cyl('glow', lit('#fff0c8', 1.5), 0.26, 0.26, 0.02, 0, 0.255, 0, 24);
    d.cyl('metal', C.gold, 0.15, 0.2, 0.08, 0, -0.29, 0, 16);
  }, { rz: -0.5, rx: 0.75 });
  for (const x of [-1.12, 1.12]) {
    d.cyl('metal', C.brass, 0.025, 0.03, 0.32, x, y, 0.3, 8);
    d.ball('glow', lit(x < 0 ? '#ff3b30' : '#3a7bff', 1.7), 0.07, x, y + 0.38, 0.3);
  }
};

/** A stack of plain gold coins. */
function coins(d: Deco, x: number, y: number, z: number, n: number) {
  for (let i = 0; i < n; i++) d.cyl('metal', i % 2 ? C.gold : C.brass, 0.14, 0.14, 0.045, x + Math.sin(i * 2) * 0.012, y + i * 0.05, z, 16);
}

const salesTax: Draw = (d) => {
  const y = base(d, 1.8, 0.8);
  d.box('enamel', C.red, 0.7, 0.14, 0.34, 0, y, 0);
  d.box('metal', C.gold, 0.74, 0.03, 0.38, 0, y + 0.14, 0);
  const cy = y + 0.72;
  d.add('metal', C.brass, new CylinderGeometry(0.55, 0.55, 0.14, 40), 0, cy, 0, { rx: Math.PI / 2 });
  d.ring('metal', C.gold, 0.53, 0.05, 0, cy, 0);
  for (const s of [-1, 1]) {
    // A great red percent sign on each face.
    d.add('enamel', C.red, new CylinderGeometry(0.44, 0.44, 0.02, 32), 0, cy, s * 0.07, { rx: Math.PI / 2 });
    d.box('metal', C.gold, 0.08, 0.66, 0.035, 0, cy - 0.33, s * 0.09, { rz: 0 });
    d.at(0, cy, s * 0.09, 1, () => {
      d.ring('metal', C.gold, 0.09, 0.042, -0.19 * s, 0.17, 0);
      d.ring('metal', C.gold, 0.09, 0.042, 0.19 * s, -0.17, 0);
    });
  }
  coins(d, -0.65, y, 0.08, 6);
  coins(d, 0.65, y, 0.08, 3);
};

const carbonTax: Draw = (d) => {
  const y = base(d, 1.9, 0.85);
  for (const [x, h, r] of [[-0.55, 1.35, 0.17], [-0.17, 1.0, 0.14]]) {
    d.cyl('enamel', C.marble, r * 0.75, r, h, x, y, 0, 16);
    for (let k = 1; k <= 3; k++) d.cyl('metal', C.brass, r * 0.86, r * 0.86, 0.04, x, y + (h * k) / 3.2, 0, 16);
    d.cyl('metal', C.gold, r * 0.85, r * 0.8, 0.07, x, y + h, 0, 16);
    d.cyl('glow', lit('#ff7a2a', 1.3), r * 0.6, r * 0.6, 0.015, x, y + h + 0.07, 0, 16);
  }
  // A green leaf in a gold hoop: the price of the smoke.
  d.cyl('metal', C.brass, 0.04, 0.06, 0.22, 0.5, y, 0, 8);
  d.ring('metal', C.gold, 0.42, 0.05, 0.5, y + 0.62, 0);
  d.cut('enamel', '#1fa35a', [...arc(0.22, 0, 0.4, Math.PI * 0.68, Math.PI * 1.32, 10), ...arc(-0.22, 0, 0.4, -Math.PI * 0.32, Math.PI * 0.32, 10)], 0.13, 0.5, y + 0.62, 0, { rz: -0.5 });
  d.rod('metal', C.gold, 0.02, [0.37, y + 0.36, 0], [0.62, y + 0.85, 0]);
  d.box('metal', C.gold, 0.2, 0.025, 0.16, 0.5, y + 0.6, 0, { rz: 0.8 });
};

const shock: Draw = (d) => {
  const y = base(d, 1.9, 0.8);
  [0.4, 0.72, 0.55, 0.3, 0.18].forEach((h, i) => {
    const x = -0.68 + i * 0.34;
    d.box('enamel', C.marble, 0.24, h, 0.24, x, y, -0.06);
    d.box('metal', C.gold, 0.26, 0.035, 0.26, x, y + h, -0.06);
  });
  // The red arrow that tells the story: up, then straight down.
  const pts: [number, number, number][] = [[-0.82, y + 0.55, 0.16], [-0.34, y + 1.15, 0.16], [-0.04, y + 0.9, 0.16], [0.62, y + 0.34, 0.16]];
  for (let i = 0; i < 3; i++) d.rod('enamel', '#e3232f', 0.075, pts[i], pts[i + 1], 10);
  for (let i = 1; i < 3; i++) d.ball('enamel', '#e3232f', 0.075, ...pts[i]);
  d.cyl('enamel', '#e3232f', 0, 0.19, 0.3, 0.71, y + 0.11, 0.16, 12, { rz: 0 });
  d.ball('glow', lit('#ff5a4a', 1.4), 0.05, -0.82, y + 0.55, 0.16);
};

const policy: Draw = (d) => {
  const y = base(d, 1.8, 0.8);
  d.cyl('metal', C.brass, 0.13, 0.16, 0.62, 0, y, 0, 12);
  d.box('metal', C.gold, 0.42, 0.06, 0.34, 0, y + 0.62, 0);
  // The open rule book.
  for (const s of [-1, 1]) {
    d.box('enamel', C.navy, 0.56, 0.06, 0.54, s * 0.27, y + 0.71, 0, { rz: s * 0.24 });
    d.box('enamel', C.cream, 0.5, 0.045, 0.48, s * 0.26, y + 0.765, 0, { rz: s * 0.24 });
    for (let i = 0; i < 4; i++) d.box('metal', C.bronze, 0.34, 0.008, 0.025, s * 0.28, y + 0.82, -0.14 + i * 0.09, { rz: s * 0.24 });
  }
  // A gavel raised over it.
  d.at(0.18, y + 1.22, 0, 1, () => {
    d.add('metal', C.gold, new CylinderGeometry(0.13, 0.13, 0.4, 16), 0, 0, 0);
    for (const k of [-0.2, 0.2]) d.cyl('enamel', C.red, 0.145, 0.145, 0.05, 0, k - 0.025, 0, 16);
    d.rod('metal', C.brass, 0.035, [0.1, 0, 0], [0.62, 0, 0]);
  }, { rz: 0.55 });
  for (const x of [-0.7, 0.7]) lantern(d, x, y, 0.1, 0.34);
};

function wheelSet(d: Deco, x: number, y: number, z: number, r: number) {
  for (const s of [-1, 1]) {
    d.add('enamel', C.lacquer, new CylinderGeometry(r, r, 0.06, 20), x, y, z + s * 0.19, { rx: Math.PI / 2 });
    d.ring('metal', C.gold, r * 0.86, 0.022, x, y, z + s * 0.225);
    d.ball('metal', C.gold, r * 0.25, x, y, z + s * 0.23, 1, 1, 0.5, 8);
  }
}

/** A streamlined locomotive running along the edge. */
const freightRail: Draw = (d) => {
  d.box('enamel', C.lacquer, 2.1, 0.07, 0.6, 0, 0, 0);
  for (const s of [-1, 1]) d.box('metal', C.brass, 2.1, 0.04, 0.04, 0, 0.07, s * 0.19);
  const y = 0.55;
  d.add('enamel', C.red, new CylinderGeometry(0.27, 0.27, 1.0, 28), -0.12, y, 0, { rz: Math.PI / 2 });
  d.add('enamel', C.red, new CylinderGeometry(0.02, 0.27, 0.36, 28), -0.8, y, 0, { rz: Math.PI / 2 });
  d.ball('glow', lit('#fff0c0', 1.8), 0.08, -0.95, y, 0);
  for (const x of [-0.62, -0.3, 0.05]) d.ring('metal', C.gold, 0.275, 0.022, x, y, 0, { ry: Math.PI / 2 });
  d.box('enamel', C.red, 0.46, 0.68, 0.52, 0.6, 0.27, 0);
  d.box('metal', C.gold, 0.56, 0.06, 0.6, 0.6, 0.95, 0);
  for (const s of [-1, 1]) d.box('glow', lit(C.warm, 1), 0.28, 0.2, 0.012, 0.6, 0.64, s * 0.262);
  d.box('metal', C.gold, 1.62, 0.05, 0.56, 0, 0.29, 0);
  d.cyl('metal', C.gold, 0.12, 0.075, 0.24, -0.45, y + 0.24, 0, 14);
  d.ball('metal', C.gold, 0.11, -0.02, y + 0.27, 0);
  d.cut('metal', C.brass, [[-1.02, 0.09], [-0.7, 0.09], [-0.74, 0.34]], 0.46);
  for (const x of [-0.45, -0.08, 0.29, 0.66]) wheelSet(d, x, 0.24, 0, 0.165);
};

/** A fan of gold fibres, each tipped with light. */
const fiber: Draw = (d) => {
  const y = base(d, 1.9, 0.8);
  d.cyl('enamel', C.navy, 0.14, 0.24, 0.42, 0, y, 0, 16);
  for (const [r, h] of [[0.23, 0.06], [0.17, 0.3], [0.145, 0.42]]) d.ring('metal', C.gold, r, 0.03, 0, y + h, 0, { rx: Math.PI / 2 });
  const tips = ['#4fe0ff', '#ff5fb0', '#ffd24a', '#7dff9a', '#b58cff', '#ffd24a', '#4fe0ff'];
  tips.forEach((tone, i) => {
    const s = i - 3;
    const x1 = s * 0.27;
    const y1 = y + 1.55 - s * s * 0.085;
    const z = (i % 2 ? 1 : -1) * 0.1;
    // Each strand leaves the sheath upward and bends out to its tip.
    let a: [number, number, number] = [s * 0.02, y + 0.4, 0];
    for (let k = 1; k <= 5; k++) {
      const t = k / 5;
      const b: [number, number, number] = [x1 * t * t, y + 0.4 + (y1 - y - 0.4) * (1 - (1 - t) ** 2), z * t];
      d.rod('metal', C.gold, 0.022, a, b, 6);
      a = b;
    }
    d.ball('glow', lit(tone, 1.6), 0.075, ...a);
  });
};

/** A container being swung ashore by a brass gantry. */
const port: Draw = (d) => {
  d.prism('enamel', C.lacquer, 2.2, 0.85, 0.08, 0.1, 0, 0, 0);
  d.box('glow', lit('#1aa0b8', 0.45), 2.0, 0.012, 0.22, 0, 0.078, 0.27);
  const top = 1.55;
  for (const x of [-0.82, 0.82]) {
    for (const z of [-0.26, 0.12]) d.rod('metal', C.gold, 0.045, [x + Math.sign(x) * 0.08, 0.08, z], [x, top, -0.07], 8);
    d.rod('metal', C.brass, 0.025, [x + Math.sign(x) * 0.04, 0.75, -0.17], [x + Math.sign(x) * 0.04, 0.75, 0.03]);
  }
  d.box('enamel', C.navy, 1.96, 0.14, 0.16, 0, top - 0.05, -0.07);
  for (const h of [-0.07, 0.09]) d.box('metal', C.gold, 2.0, 0.028, 0.19, 0, top + h, -0.07);
  d.box('enamel', C.red, 0.28, 0.18, 0.26, 0.05, top - 0.2, -0.07);
  for (const s of [-1, 1]) d.rod('metal', C.brass, 0.01, [0.05 + s * 0.1, top - 0.2, -0.07], [0.05 + s * 0.24, 0.95, -0.02], 5);
  const container = (x: number, y: number, z: number, color: string) => {
    d.box('enamel', color, 0.62, 0.28, 0.32, x, y, z);
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) d.box('metal', C.brass, 0.022, 0.24, 0.012, x - 0.25 + i * 0.1, y + 0.02, z + s * 0.163);
    d.box('metal', C.gold, 0.65, 0.025, 0.35, x, y + 0.28, z);
  };
  container(0.05, 0.64, -0.02, '#d92b3a');
  container(-0.42, 0.09, -0.08, '#1d8a8a');
  container(0.38, 0.09, -0.08, '#e09a1c');
  d.ball('glow', lit('#ff3b30', 1.7), 0.05, 0.82, top + 0.17, -0.07);
};

/** A deco airliner climbing off a brass sweep. */
const airHub: Draw = (d) => {
  const y = base(d, 1.9, 0.82);
  d.ring('metal', C.brass, 0.62, 0.035, 0.45, y + 0.58, 0, { rz: Math.PI }, Math.PI * 0.5);
  d.cyl('metal', C.brass, 0.1, 0.16, 0.12, 0.45, y - 0.04, 0, 12);
  d.at(-0.1, y + 0.88, 0, 1, () => {
    // Nose toward −x.
    d.add('metal', C.gold, new CylinderGeometry(0.15, 0.15, 0.9, 24), 0, 0, 0, { rz: Math.PI / 2 });
    d.ball('metal', C.gold, 0.15, -0.45, 0, 0, 1.7, 1, 1, 20);
    d.add('metal', C.gold, new CylinderGeometry(0.03, 0.15, 0.46, 24), 0.68, 0, 0, { rz: -Math.PI / 2 });
    for (const s of [-1, 1]) {
      d.cut('enamel', '#1667c9', [[-0.24, 0], [0.14, 0], [0.42, s * 0.74], [0.24, s * 0.74]], 0.05, 0, 0, 0, { rx: Math.PI / 2 });
      d.add('enamel', C.red, new CylinderGeometry(0.075, 0.06, 0.28, 14), -0.02, -0.1, s * 0.3, { rz: Math.PI / 2 });
      d.cut('enamel', '#1667c9', [[0.55, 0], [0.76, 0], [0.92, s * 0.3], [0.8, s * 0.3]], 0.035, 0, 0.02, 0, { rx: Math.PI / 2 });
      for (let i = 0; i < 7; i++) d.ball('glow', lit(C.warm, 1.3), 0.026, -0.36 + i * 0.11, 0.05, s * 0.146, 1, 1, 0.4, 6);
    }
    d.cut('enamel', C.red, [[0.45, 0.08], [0.76, 0.06], [0.94, 0.48], [0.76, 0.48]], 0.045);
  }, { rz: -0.2 });
  lantern(d, -0.72, y, 0.12, 0.2);
};

/** A great lightning bolt between two coils. */
const powerGrid: Draw = (d) => {
  const y = base(d, 1.9, 0.82);
  const bolt: [number, number][] = [[0.14, 1.62], [-0.36, 0.72], [-0.06, 0.76], [-0.24, 0.02], [0.4, 1.02], [0.08, 0.99], [0.44, 1.62]];
  d.cut('metal', C.gold, bolt, 0.14, 0, y, 0);
  d.cut('glow', lit('#ffcb2e', 0.95), bolt.map(([x, py]) => [x * 0.66 + 0.02, 0.86 + (py - 0.86) * 0.82]), 0.17, 0, y, 0);
  for (const x of [-0.66, 0.66]) {
    d.cyl('enamel', C.navy, 0.1, 0.14, 0.55, x, y, 0, 12);
    for (let i = 0; i < 5; i++) d.ring('metal', C.brass, 0.17 - i * 0.012, 0.03, x, y + 0.1 + i * 0.11, 0, { rx: Math.PI / 2 });
    d.ball('metal', C.gold, 0.11, x, y + 0.7, 0);
    d.ball('glow', lit('#8fd8ff', 1.7), 0.05, x, y + 0.84, 0);
  }
};

/** A water tower: a teal enamel tank on brass legs with a golden drop on top. */
const waterWorks: Draw = (d) => {
  const y = base(d, 1.9, 0.85);
  for (const x of [-1, 1])
    for (const z of [-1, 1]) d.rod('metal', C.brass, 0.038, [x * 0.42, y, z * 0.27], [x * 0.27, y + 0.75, z * 0.18], 8);
  for (const z of [-0.23, 0.23]) {
    d.rod('metal', C.brass, 0.016, [-0.39, y + 0.12, z], [0.3, y + 0.6, z * 0.85]);
    d.rod('metal', C.brass, 0.016, [0.39, y + 0.12, z], [-0.3, y + 0.6, z * 0.85]);
  }
  d.cyl('metal', C.brass, 0.05, 0.05, 0.75, 0, y, 0, 10);
  d.lathe('enamel', '#12909c', [[0, 0], [0.24, 0.02], [0.42, 0.14], [0.45, 0.45], [0.38, 0.6], [0.16, 0.72], [0, 0.74]], 0, y + 0.72, 0, 24);
  for (const [r, h] of [[0.43, 0.14], [0.46, 0.45]]) d.ring('metal', C.gold, r, 0.032, 0, y + 0.72 + h, 0, { rx: Math.PI / 2 });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    d.ball('glow', lit('#bffcff', 1.2), 0.04, Math.cos(a) * 0.445, y + 1.02, Math.sin(a) * 0.445, 1, 1, 1, 8);
  }
  d.lathe('metal', C.gold, [[0, 0], [0.09, 0.02], [0.12, 0.1], [0.08, 0.19], [0, 0.34]], 0, y + 1.45, 0, 16);
  for (const x of [-0.7, 0.7]) {
    d.cyl('metal', C.gold, 0.15, 0.17, 0.08, x, y, 0.06, 16);
    d.cyl('glow', lit('#2fd6d0', 0.6), 0.12, 0.12, 0.012, x, y + 0.08, 0.06, 16);
    d.ball('glow', lit('#9ff5ee', 1), 0.045, x, y + 0.2, 0.06, 1, 2.4, 1, 8);
  }
};

const NETWORKS: Record<string, Draw> = { 'Freight Rail': freightRail, 'Fiber Network': fiber, 'Cargo Port': port, 'Air Hub': airHub, 'Power Grid': powerGrid, 'Water Authority': waterWorks };

export function landmark(space: number, owner: string | null): Object3D {
  const sp = SPACES[space];
  const d = new Deco();
  switch (sp.kind) {
    case 'start':
      openingBell(d);
      break;
    case 'court':
      court(d);
      break;
    case 'park':
      park(d);
      break;
    case 'raid':
      raid(d);
      break;
    case 'salesTax':
      salesTax(d);
      break;
    case 'carbonTax':
      carbonTax(d);
      break;
    case 'shock':
      shock(d);
      break;
    case 'policy':
      policy(d);
      break;
    case 'network':
    case 'utility':
      NETWORKS[sp.name]?.(d);
      if (owner) {
        d.prism('glow', ownerLight(owner), 2.0, 0.9, 0.04, 0.16, 0, 0.006, 0);
        chips(d, owner, 1, 0.93, 0.52);
      }
      break;
    default:
      break;
  }
  return d.build();
}
