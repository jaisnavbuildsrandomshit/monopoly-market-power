import {
  Color,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
} from 'three';
import type { TokenKind } from '../engine/types';
import { outline, toon } from './toon';

// Six original, procedural tokens: polished objects a few centimetres tall on a glowing base.

const lathe = (pts: [number, number][], segments = 40) => new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), segments);

export const tokenMaterials = (color: string) => ({
  chrome: toon('#cfd8e2'),
  gold: toon('#ffc94a'),
  ceramic: toon('#fffaf0'),
  accent: toon(color),
  glass: toon(new Color(color).lerp(new Color('#ffffff'), 0.45), { emissive: color, glow: 0.35 }),
  glow: new MeshStandardMaterial({ color: '#000000', emissive: new Color(color), emissiveIntensity: 3.2, toneMapped: false }),
  dark: toon('#3a2a24'),
});

type Mats = ReturnType<typeof tokenMaterials>;

function add(g: Group, geo: ConstructorParameters<typeof Mesh>[0], mat: Mesh['material'], x = 0, y = 0, z = 0) {
  const m = new Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  return m;
}

function rocket(g: Group, m: Mats) {
  add(g, lathe([[0, 0.16], [0.2, 0.18], [0.25, 0.36], [0.25, 0.7], [0.2, 0.86], [0, 0.86]]), m.ceramic);
  add(g, lathe([[0, 0.85], [0.2, 0.85], [0.12, 1.0], [0.05, 1.1], [0, 1.14]]), m.accent);
  add(g, new SphereGeometry(0.085, 24, 16), m.glass, 0, 0.62, 0.21);
  add(g, new TorusGeometry(0.09, 0.018, 10, 24), m.chrome, 0, 0.62, 0.205);
  add(g, new CylinderGeometry(0.13, 0.17, 0.12, 24), m.chrome, 0, 0.12, 0);
  const fin = new Shape();
  fin.moveTo(0, 0);
  fin.lineTo(0.22, -0.06);
  fin.lineTo(0.2, 0.08);
  fin.lineTo(0, 0.3);
  fin.closePath();
  const finGeo = new ExtrudeGeometry(fin, { depth: 0.035, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2 });
  finGeo.translate(0.18, 0.2, -0.0175);
  for (let k = 0; k < 3; k++) {
    const f = add(g, finGeo, m.accent);
    f.rotation.y = (k * Math.PI * 2) / 3 + Math.PI / 6;
  }
}

function diamond(g: Group, m: Mats) {
  add(g, lathe([[0, 0.12], [0.36, 0.56], [0.42, 0.64], [0.3, 0.78], [0, 0.8]], 8), m.glass);
  add(g, new TorusGeometry(0.2, 0.03, 12, 40), m.gold, 0, 0.1, 0).rotation.x = Math.PI / 2;
  add(g, new CylinderGeometry(0.05, 0.08, 0.12, 16), m.gold, 0, 0.06, 0);
}

function bars(g: Group, m: Mats) {
  const s = new Shape();
  s.moveTo(-0.2, 0);
  s.lineTo(0.2, 0);
  s.lineTo(0.15, 0.16);
  s.lineTo(-0.15, 0.16);
  s.closePath();
  const bar = new ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 });
  bar.translate(0, 0, -0.25);
  add(g, bar, m.gold, -0.21, 0.06, 0);
  add(g, bar, m.gold, 0.21, 0.06, 0);
  add(g, bar, m.gold, 0, 0.25, 0).rotation.y = 0.12;
  add(g, new CylinderGeometry(0.06, 0.06, 0.02, 24), m.accent, 0, 0.43, 0.08).rotation.x = 0.2;
}

function gear(g: Group, m: Mats) {
  const teeth = 10;
  const ro = 0.42;
  const ri = 0.34;
  const s = new Shape();
  for (let k = 0; k < teeth * 2; k++) {
    const a0 = (k / (teeth * 2)) * Math.PI * 2;
    const a1 = ((k + 1) / (teeth * 2)) * Math.PI * 2;
    const r = k % 2 === 0 ? ro : ri;
    const p0 = [Math.cos(a0 + 0.03) * r, Math.sin(a0 + 0.03) * r];
    const p1 = [Math.cos(a1 - 0.03) * r, Math.sin(a1 - 0.03) * r];
    if (k === 0) s.moveTo(p0[0], p0[1]);
    else s.lineTo(p0[0], p0[1]);
    s.lineTo(p1[0], p1[1]);
  }
  s.closePath();
  const hole = new Shape();
  hole.absarc(0, 0, 0.13, 0, Math.PI * 2, true);
  s.holes.push(hole);
  const geo = new ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3, curveSegments: 24 });
  geo.translate(0, 0, -0.06);
  add(g, geo, m.chrome, 0, 0.56, 0);
  add(g, new CylinderGeometry(0.13, 0.13, 0.2, 32), m.accent, 0, 0.56, 0).rotation.x = Math.PI / 2;
  add(g, new CylinderGeometry(0.06, 0.12, 0.16, 24), m.chrome, 0, 0.08, 0);
}

function piggy(g: Group, m: Mats) {
  const pink = m.accent;
  const body = add(g, new SphereGeometry(0.32, 40, 28), pink, 0, 0.46, 0);
  body.scale.set(1, 0.92, 1.25);
  add(g, new CylinderGeometry(0.11, 0.12, 0.1, 24), pink, 0, 0.46, 0.42).rotation.x = Math.PI / 2;
  for (const dx of [-0.04, 0.04]) add(g, new SphereGeometry(0.022, 12, 8), m.dark, dx, 0.47, 0.475);
  for (const dx of [-0.15, 0.15]) {
    const ear = add(g, new ConeGeometry(0.08, 0.14, 16), pink, dx, 0.76, 0.16);
    ear.rotation.z = dx > 0 ? -0.4 : 0.4;
    add(g, new SphereGeometry(0.03, 12, 8), m.dark, dx * 0.9, 0.6, 0.36);
  }
  for (const [dx, dz] of [
    [-0.16, 0.2],
    [0.16, 0.2],
    [-0.16, -0.2],
    [0.16, -0.2],
  ]) add(g, new CylinderGeometry(0.06, 0.055, 0.2, 16), pink, dx, 0.12, dz);
  add(g, new TorusGeometry(0.05, 0.015, 8, 20, Math.PI * 1.5), pink, 0, 0.52, -0.41).rotation.y = Math.PI / 2;
  add(g, new CylinderGeometry(0.012, 0.012, 0.16, 8), m.dark, 0, 0.75, 0).rotation.x = Math.PI / 2;
  add(g, new CylinderGeometry(0.09, 0.09, 0.02, 24), m.gold, 0, 0.85, -0.04).rotation.x = 1.2;
}

function crown(g: Group, m: Mats) {
  add(g, lathe([[0.3, 0.1], [0.34, 0.1], [0.36, 0.42], [0.32, 0.42], [0.28, 0.14], [0.28, 0.1]], 48), m.gold);
  add(g, new CylinderGeometry(0.29, 0.29, 0.05, 48), m.accent, 0, 0.12, 0);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    const x = Math.cos(a) * 0.33;
    const z = Math.sin(a) * 0.33;
    add(g, new ConeGeometry(0.07, 0.24, 4), m.gold, x, 0.53, z).rotation.y = -a;
    add(g, new SphereGeometry(0.045, 16, 12), m.glow, x * 1.02, 0.67, z * 1.02);
  }
  add(g, new SphereGeometry(0.06, 16, 12), m.glass, 0, 0.27, 0.35);
  add(g, new SphereGeometry(0.14, 24, 16), m.accent, 0, 0.36, 0).scale.set(1, 0.6, 1);
}

const BUILDERS: Record<TokenKind, (g: Group, m: Mats) => void> = { rocket, diamond, bars, gear, piggy, crown };

export function makeToken(kind: TokenKind, color: string): Group {
  const g = new Group();
  const m = tokenMaterials(color);
  const model = new Group();
  BUILDERS[kind](model, m);
  outline(model, 0.022);
  addEyes(model, kind);
  model.position.y = 0.06;
  g.add(model);
  model.name = 'model';
  // Obsidian base and a glow ring in the player's colour.
  add(g, new CylinderGeometry(0.4, 0.44, 0.07, 48), m.dark, 0, 0.035, 0);
  const ring = add(g, new TorusGeometry(0.43, 0.022, 12, 64), m.glow, 0, 0.06, 0);
  ring.rotation.x = Math.PI / 2;
  ring.castShadow = false;
  ring.name = 'ring';
  return g;
}

/** Cartoon eyes on the front (+z) of each token; <Tokens/> makes them blink. */
const EYE_AT: Record<TokenKind, [number, number, number, number]> = {
  rocket: [0, 0.78, 0.2, 1],
  diamond: [0, 0.6, 0.33, 1.1],
  bars: [0, 0.36, 0.27, 0.9],
  gear: [0, 0.56, 0.12, 0.9],
  piggy: [0, 0.64, 0.33, 1],
  crown: [0, 0.27, 0.33, 0.9],
};

function addEyes(model: Group, kind: TokenKind) {
  const [x, y, z, k] = EYE_AT[kind];
  const eyes = new Group();
  eyes.name = 'eyes';
  eyes.position.set(x, y, z);
  const white = toon('#ffffff');
  const black = toon('#1a1210');
  for (const dx of [-0.085, 0.085]) {
    const ball = new Mesh(new SphereGeometry(0.068 * k, 20, 14), white);
    ball.position.x = dx * k;
    ball.scale.z = 0.7;
    const pupil = new Mesh(new SphereGeometry(0.036 * k, 14, 10), black);
    pupil.position.set(dx * k + 0.008, 0.006, 0.045 * k);
    eyes.add(ball, pupil);
  }
  outline(eyes, 0.012);
  model.add(eyes);
}

export const TOKEN_KINDS: TokenKind[] = ['rocket', 'diamond', 'bars', 'gear', 'piggy', 'crown'];
export const TOKEN_LABEL: Record<TokenKind, string> = {
  rocket: 'Rocket',
  diamond: 'Diamond',
  bars: 'Gold bars',
  gear: 'Gear',
  piggy: 'Piggy bank',
  crown: 'Crown',
};
