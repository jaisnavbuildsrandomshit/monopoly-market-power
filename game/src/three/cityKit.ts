import { CylinderGeometry, type Object3D } from 'three';
import { GROUPS, SPACES } from '../engine/board';
import type { GroupId } from '../engine/types';
import { emblem } from './emblems';
import { C, Deco, jewel, lit, type Paint } from './kit';
import { landmark } from './landmarks';

// The firms of the board, made like collector's casino pieces: glossy enamel in the industry's colour,
// brass and gold, black lacquer bases and warm windows. Local frame: origin at the middle of the lot,
// +z toward the outer edge (the sidewalk and tokens), −z toward the middle of the board. Both faces
// are dressed, since the players across the table see the backs.

/** Which of its industry's sculptures a space gets. */
const variantOf = (space: number, group: GroupId) => Math.max(0, GROUPS[group].members.indexOf(space));

interface Style {
  /** Corner cut of each storey: 0 is square, larger is rounder. */
  cut: number;
  /** Window slits across the front of the ground storey. */
  bays: number;
  glass: string;
}

const STYLE: Record<GroupId, Style> = {
  street: { cut: 0.05, bays: 5, glass: C.amber },
  coffee: { cut: 0.19, bays: 4, glass: '#ff7d12' },
  fresh: { cut: 0.1, bays: 5, glass: C.amber },
  health: { cut: 0.22, bays: 5, glass: '#19e6b0' },
  fun: { cut: 0.15, bays: 4, glass: '#ff3fa4' },
  tech: { cut: 0.03, bays: 7, glass: '#3c86ff' },
  luxury: { cut: 0.2, bays: 4, glass: C.amber },
};

/** A storey: enamel block, brass fins rising past a brass cornice, and lit slits between them. */
function storey(d: Deco, color: Paint, st: Style, w: number, depth: number, y0: number, h: number, z: number, bays: number, fins: boolean) {
  const cut = Math.min(st.cut, depth * 0.34);
  d.prism('enamel', color, w, depth, h, cut, 0, y0, z);
  d.prism('metal', C.brass, w + 0.05, depth + 0.05, 0.032, cut, 0, y0 + h, z);
  d.prism('enamel', color, w - 0.05, depth - 0.05, 0.012, cut, 0, y0 + h + 0.03, z);
  d.prism('metal', C.gold, w - 0.15, depth - 0.15, 0.006, cut * 0.8, 0, y0 + h + 0.04, z);
  d.prism('enamel', C.lacquer, w - 0.19, depth - 0.19, 0.008, cut * 0.8, 0, y0 + h + 0.042, z);
  d.prism('enamel', C.lacquer, w + 0.012, depth + 0.012, 0.035, cut, 0, y0 + h - 0.035, z);
  const flat = w - cut * 2;
  const step = flat / bays;
  const wh = h * 0.56;
  for (const side of [1, -1]) {
    const face = z + (side * depth) / 2;
    for (let i = 0; i < bays; i++) {
      const x = -flat / 2 + step * (i + 0.5);
      d.box('glow', lit(st.glass, 0.8), step * 0.5, wh, 0.012, x, y0 + h * 0.16, face);
      d.box('metal', C.brass, step * 0.56, 0.018, 0.022, x, y0 + h * 0.16 + wh, face);
    }
    if (fins) for (let i = 0; i <= bays; i++) d.box('metal', C.gold, 0.024, h + 0.075, 0.034, -flat / 2 + step * i, y0, face);
  }
  // Two slits on each flank.
  for (const side of [1, -1]) for (const k of [-1, 1]) d.box('glow', lit(st.glass, 0.7), 0.012, wh, depth * 0.16, (side * w) / 2, y0 + h * 0.16, z + k * depth * 0.17);
}

/** An arched brass doorway, lit from inside. */
function door(d: Deco, z: number, y0: number, side: number) {
  const face = z + side * 0.012;
  d.box('metal', C.gold, 0.25, 0.24, 0.02, 0, y0, face);
  d.add('metal', C.gold, halfDisc(0.125, 0.02), 0, y0 + 0.24, face);
  d.box('glow', lit('#ff8a1c', 0.9), 0.16, 0.22, 0.012, 0, y0 + 0.01, face + side * 0.012);
  d.add('glow', lit('#ff8a1c', 0.9), halfDisc(0.08, 0.012), 0, y0 + 0.23, face + side * 0.012);
}

function halfDisc(r: number, depth: number) {
  // The top half of a short cylinder lying on its side.
  return cylinderHalf(r, depth).rotateX(Math.PI / 2);
}

function cylinderHalf(r: number, depth: number) {
  return new CylinderGeometry(r, r, depth, 16, 1, false, Math.PI / 2, Math.PI);
}

/** A striped canopy over the door for the eating trades. */
function canopy(d: Deco, z: number, y: number, side: number, stripe: string) {
  for (let i = 0; i < 6; i++)
    d.box('enamel', i % 2 ? C.cream : stripe, 0.1, 0.018, 0.13, -0.25 + i * 0.1, y, z + side * 0.055, { rx: side * 0.32 });
}

/** Width, depth and height of each storey; a level-n firm has the first n. */
const TIERS: [number, number, number][] = [
  [1.52, 0.8, 0.54],
  [1.16, 0.66, 0.42],
  [0.86, 0.54, 0.38],
  [0.6, 0.42, 0.34],
];
const BASE = 0.1;
const Z = -0.07;

/** The owner's colour as light: deepened so it stays itself once it blooms. */
export const ownerLight = (owner: string) => jewel(owner).multiplyScalar(1.15);

/** Black lacquer plinth with the owner's colour as a lit band round it. */
function plinth(d: Deco, w: number, depth: number, z: number, owner: string | null, cut = 0.08) {
  d.prism('enamel', C.lacquer, w, depth, BASE, cut, 0, 0, z);
  d.prism('metal', C.brass, w - 0.02, depth - 0.02, 0.016, cut, 0, BASE, z);
  d.prism('enamel', C.lacquer, w - 0.09, depth - 0.09, 0.022, cut, 0, BASE, z);
  if (owner) d.prism('glow', ownerLight(owner), w + 0.07, depth + 0.07, 0.058, cut + 0.02, 0, 0.024, z);
}

/** The owner's stack of casino chips in front of the building. */
export function chips(d: Deco, ownerColour: string, count: number, x: number, z: number) {
  const owner = jewel(ownerColour);
  const r = 0.175;
  const h = 0.068;
  for (let i = 0; i < count; i++) {
    const y = i * h;
    const jx = Math.sin(i * 2.4) * 0.008;
    d.cyl('enamel', owner, r, r, h * 0.82, x + jx, y, z, 20);
    d.cyl('metal', C.gold, r * 0.93, r * 0.93, h * 0.18, x + jx, y + h * 0.82, z, 20);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + i * 0.5;
      d.box('enamel', C.cream, 0.05, h * 0.84, 0.02, x + jx + Math.cos(a) * r, y, z + Math.sin(a) * r, { ry: -a + Math.PI / 2 });
    }
  }
  // The face of the top chip.
  const top = count * h;
  d.cyl('enamel', owner, r * 0.68, r * 0.68, 0.012, x, top, z, 20);
  d.ring('metal', C.gold, r * 0.45, 0.01, x, top + 0.013, z, { rx: Math.PI / 2 }, Math.PI * 2, 20);
}

/** Levels 1 to 4: a stepped art-deco house that gains a storey and some splendour each time. */
function house(d: Deco, space: number, group: GroupId, level: number) {
  const st = STYLE[group];
  const color = jewel(GROUPS[group].color);
  const v = variantOf(space, group);
  let y = BASE + 0.018;
  for (let t = 0; t < level; t++) {
    const [w, depth, h] = TIERS[t];
    const bays = t === 0 ? st.bays : Math.max(2, st.bays - t - (st.bays > 5 ? 1 : 0));
    storey(d, color, st, w, depth, y, h, Z, t === 0 ? bays + (bays % 2 ? 0 : 1) : bays, level >= 2);
    if (t === 0) {
      for (const side of [1, -1]) {
        const face = Z + (side * depth) / 2;
        door(d, face + side * 0.022, y, side);
        if (group === 'street' || group === 'coffee' || group === 'fresh') canopy(d, face + side * 0.03, y + h * 0.68, side, group === 'fresh' ? '#1f6b35' : C.red);
        if (group === 'fun')
          for (let i = 0; i < 9; i++) d.ball('glow', lit(i % 2 ? '#ff6ac0' : C.warm, 1.6), 0.022, -0.32 + i * 0.08, y + h * 0.82, face + side * 0.055, 1, 1, 1, 6);
      }
      // Corner pylons on the richer houses.
      if (level >= 3)
        for (const sx of [-1, 1])
          for (const sz of [-1, 1]) {
            const px = sx * (w / 2 + 0.005);
            const pz = Z + sz * (depth / 2 - 0.06);
            d.box('enamel', C.lacquer, 0.11, h + 0.1, 0.11, px, y, pz);
            d.cyl('metal', C.gold, 0, 0.075, 0.12, px, y + h + 0.1, pz, 4);
            d.ball('glow', lit(C.warm, 1.5), 0.028, px, y + h + 0.24, pz, 1, 1, 1, 8);
          }
    }
    y += h + 0.04;
  }
  // The crown: stepped brass, and the trade's emblem on it.
  const [tw, td] = TIERS[level - 1];
  d.prism('enamel', color, tw * 0.62, td * 0.68, 0.075, st.cut * 0.6, 0, y, Z);
  d.prism('metal', C.gold, tw * 0.4, td * 0.5, 0.055, st.cut * 0.4, 0, y + 0.075, Z);
  y += 0.13;
  if (level >= 4) {
    // A sunburst behind the emblem and gold finials.
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.36;
      const len = 0.3 - Math.abs(i) * 0.022;
      d.box('metal', C.gold, 0.036, len, 0.022, -Math.sin(a) * 0.04, y - 0.02, Z, { rz: a });
    }
    for (const sx of [-1, 1]) {
      d.cyl('metal', C.gold, 0.008, 0.035, 0.22, sx * tw * 0.42, y - 0.12, Z, 8);
      d.ball('glow', lit(C.warm, 1.8), 0.032, sx * tw * 0.42, y + 0.12, Z, 1, 1, 1, 8);
    }
    emblem(d, group, v, 0, y - 0.02, Z + 0.07, 0.42);
  } else {
    emblem(d, group, v, 0, y - 0.01, Z, 0.34 + level * 0.025);
  }
}

/** Level 0: the trade's emblem as a sculpture on a black and brass base. */
function sculpture(d: Deco, space: number, group: GroupId) {
  plinth(d, 1.02, 0.68, Z, null, 0.16);
  d.prism('enamel', C.lacquer, 0.8, 0.52, 0.12, 0.13, 0, BASE + 0.018, Z);
  d.prism('metal', C.gold, 0.72, 0.46, 0.03, 0.11, 0, BASE + 0.138, Z);
  emblem(d, group, variantOf(space, group), 0, BASE + 0.168, Z, 0.86);
}

/** Level 5, the flagship: podium, shaft, setback, a gold crown, a lit spire and the emblem on top. */
function flagship(d: Deco, space: number, group: GroupId) {
  const st = STYLE[group];
  const color = jewel(GROUPS[group].color);
  let y = BASE + 0.018;
  storey(d, color, st, 1.58, 0.82, y, 0.42, Z, st.bays % 2 ? st.bays : st.bays + 1, true);
  for (const side of [1, -1]) door(d, Z + side * 0.43, y, side);
  for (const sx of [-1, 1]) {
    d.cyl('metal', C.gold, 0.075, 0.09, 0.52, sx * 0.74, y, Z + 0.36, 8);
    d.ball('glow', lit(C.warm, 1.8), 0.05, sx * 0.74, y + 0.57, Z + 0.36, 1, 1, 1, 8);
  }
  y += 0.452;
  // The shaft, with tall bands of light running up it.
  const w = 0.9;
  const depth = 0.58;
  const h = 1.34;
  const cut = Math.min(st.cut, 0.18);
  d.prism('enamel', color, w, depth, h, cut, 0, y, Z);
  const flat = w - cut * 2;
  const bays = Math.max(3, st.bays - 2);
  for (const side of [1, -1]) {
    const face = Z + (side * depth) / 2;
    for (let i = 0; i < bays; i++) {
      const x = -flat / 2 + (flat / bays) * (i + 0.5);
      d.box('glow', lit(st.glass, 0.8), (flat / bays) * 0.42, h * 0.88, 0.014, x, y + 0.05, face);
      for (let k = 1; k < 6; k++) d.box('enamel', C.lacquer, (flat / bays) * 0.46, 0.022, 0.022, x, y + (h * k) / 6, face);
    }
    for (let i = 0; i <= bays; i++) d.box('metal', C.gold, 0.028, h + (i === 0 || i === bays ? 0.06 : 0.12), 0.04, -flat / 2 + (flat / bays) * i, y, face);
    d.box('glow', lit(st.glass, 0.7), 0.012, h * 0.86, depth * 0.2, (side * w) / 2, y + 0.06, Z);
    for (const k of [-1, 1]) d.box('metal', C.gold, 0.03, h + 0.08, 0.035, (side * w) / 2, y, Z + k * depth * 0.14);
  }
  // Buttresses stepping up the flanks.
  for (const side of [-1, 1]) {
    d.box('enamel', color, 0.16, h * 0.56, 0.4, side * (w / 2 + 0.09), y, Z);
    d.box('metal', C.gold, 0.19, 0.03, 0.43, side * (w / 2 + 0.09), y + h * 0.56, Z);
    d.box('enamel', color, 0.09, h * 0.24, 0.3, side * (w / 2 + 0.055), y + h * 0.56, Z);
    d.box('metal', C.gold, 0.11, 0.025, 0.32, side * (w / 2 + 0.055), y + h * 0.8, Z);
  }
  y += h;
  d.prism('metal', C.gold, w + 0.07, depth + 0.07, 0.04, cut, 0, y, Z);
  d.prism('enamel', C.lacquer, w - 0.02, depth - 0.02, 0.014, cut, 0, y + 0.036, Z);
  y += 0.04;
  storey(d, color, st, 0.66, 0.44, y, 0.36, Z, 3, true);
  y += 0.392;
  // The gold crown.
  d.prism('metal', C.gold, 0.56, 0.4, 0.07, 0.12, 0, y, Z);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const x = Math.cos(a) * 0.245;
    const z = Z + Math.sin(a) * 0.165;
    d.cyl('metal', C.gold, 0, 0.045, i % 5 === 0 ? 0.25 : 0.18, x, y + 0.07, z, 5);
    d.ball('glow', lit(C.warm, 2), 0.018, x, y + (i % 5 === 0 ? 0.33 : 0.26), z, 1, 1, 1, 6);
  }
  y += 0.07;
  d.cyl('metal', C.gold, 0.1, 0.17, 0.09, 0, y, Z, 8);
  d.cyl('glow', lit(C.warm, 1.7), 0.03, 0.055, 0.2, 0, y + 0.09, Z, 8);
  y += 0.27;
  d.cyl('metal', C.gold, 0.085, 0.05, 0.04, 0, y, Z, 12);
  emblem(d, group, variantOf(space, group), 0, y + 0.04, Z, 0.46);
}

function firm(space: number, group: GroupId, level: number, owner: string): Object3D {
  const d = new Deco();
  if (level <= 0) {
    sculpture(d, space, group);
    d.prism('glow', ownerLight(owner), 1.09, 0.75, 0.058, 0.18, 0, 0.024, Z);
  } else {
    plinth(d, level >= 5 ? 1.7 : 1.66, level >= 5 ? 0.92 : 0.9, Z, owner);
    if (level >= 5) flagship(d, space, group);
    else house(d, space, group, level);
  }
  chips(d, owner, Math.min(5, Math.max(0, level)) + 1, 0.93, 0.52);
  return d.build();
}

/** Not yet bought: a slim brass stand with the trade's emblem as a little enamel medallion. */
function forSale(space: number, group: GroupId): Object3D {
  const d = new Deco();
  const color = jewel(GROUPS[group].color);
  d.cyl('enamel', C.lacquer, 0.2, 0.23, 0.06, 0, 0, 0, 20);
  d.ring('metal', C.brass, 0.2, 0.012, 0, 0.062, 0, { rx: Math.PI / 2 });
  d.cyl('metal', C.brass, 0.022, 0.04, 0.2, 0, 0.06, 0, 10);
  const cy = 0.52;
  const r = 0.29;
  d.cyl('enamel', C.lacquer, r, r, 0.08, 0, cy - 0.04, 0, 28, { rx: Math.PI / 2 });
  d.ring('metal', C.gold, r, 0.03, 0, cy, 0);
  for (const side of [1, -1]) {
    d.ring('enamel', color, r * 0.82, 0.018, 0, cy, side * 0.042);
    // Turn the far face round so it reads the right way from across the table.
    d.at(0, cy - 0.19, side * 0.062, 0.38, () => emblem(d, group, variantOf(space, group), 0, 0, 0, 1), { ry: side > 0 ? 0 : Math.PI }, 0.28);
  }
  return d.build();
}

/** The model for a space in its current state. */
export function makeSite(space: number, level: number, owner: string | null): Object3D {
  const sp = SPACES[space];
  if (sp.kind === 'property') return owner ? firm(space, sp.group as GroupId, level, owner) : forSale(space, sp.group as GroupId);
  return landmark(space, owner);
}
