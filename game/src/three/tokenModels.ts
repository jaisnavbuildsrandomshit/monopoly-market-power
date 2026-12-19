import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
} from 'three';
import type { TokenKind } from '../engine/types';

// Six original, procedural tokens: painted miniatures a few centimetres tall on a lacquered base.

const lathe = (pts: [number, number][], segments = 96) => new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), segments);

export const tokenMaterials = (color: string) => ({
  chrome: new MeshPhysicalMaterial({ color: '#dfe4ea', metalness: 1, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.14 }),
  gold: new MeshPhysicalMaterial({ color: '#f3c04f', metalness: 1, roughness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.18 }),
  ceramic: new MeshPhysicalMaterial({ color: '#f5f1e8', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.14 }),
  accent: new MeshPhysicalMaterial({ color, roughness: 0.3, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.15 }),
  glass: new MeshPhysicalMaterial({
    color: new Color(color).lerp(new Color('#ffffff'), 0.35),
    roughness: 0.06,
    metalness: 0.25,
    transparent: true,
    opacity: 0.82,
    iridescence: 1,
    iridescenceIOR: 1.6,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
    envMapIntensity: 2.4,
    emissive: new Color(color),
    emissiveIntensity: 0.04,
  }),
  // Enamel in the player's colour (it brightens a little while it is that player's turn).
  glow: new MeshPhysicalMaterial({ color, roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.18, emissive: new Color(color), emissiveIntensity: 0 }),
  dark: new MeshStandardMaterial({ color: '#15181c', roughness: 0.35, metalness: 0.6 }),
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
  for (const y of [0.38, 0.56, 0.78]) {
    const r = y < 0.4 ? 0.252 : y > 0.75 ? 0.222 : 0.252;
    add(g, new TorusGeometry(r, 0.008, 8, 96), m.chrome, 0, y, 0).rotation.x = Math.PI / 2;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      add(g, new SphereGeometry(0.008, 8, 6), m.chrome, Math.cos(a) * (r + 0.004), y + 0.018, Math.sin(a) * (r + 0.004));
    }
  }
  add(g, new SphereGeometry(0.03, 20, 14), m.chrome, 0, 1.13, 0);
  for (const a of [Math.PI * 0.8, -Math.PI * 0.8]) {
    add(g, new SphereGeometry(0.05, 20, 14), m.glass, Math.sin(a) * 0.235, 0.47, Math.cos(a) * 0.235);
    const ring = add(g, new TorusGeometry(0.055, 0.012, 10, 32), m.chrome, Math.sin(a) * 0.23, 0.47, Math.cos(a) * 0.23);
    ring.rotation.y = a;
  }
  add(g, lathe([[0.1, 0.12], [0.13, 0.08], [0.17, 0.02], [0.16, 0.0], [0.09, 0.06], [0.08, 0.12]], 64), m.dark);
  const finGeo = new ExtrudeGeometry(fin, { depth: 0.035, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 4 });
  finGeo.translate(0.18, 0.2, -0.0175);
  for (let k = 0; k < 3; k++) {
    const f = add(g, finGeo, m.accent);
    f.rotation.y = (k * Math.PI * 2) / 3 + Math.PI / 6;
  }
}

function diamond(g: Group, m: Mats) {
  const gem = add(
    g,
    lathe([[0, 0.12], [0.2, 0.34], [0.4, 0.56], [0.43, 0.6], [0.43, 0.63], [0.36, 0.7], [0.24, 0.79], [0, 0.8]], 16),
    m.glass,
  );
  gem.geometry.computeVertexNormals();
  (gem.material as MeshPhysicalMaterial).flatShading = true;
  add(g, new TorusGeometry(0.2, 0.03, 16, 96), m.gold, 0, 0.1, 0).rotation.x = Math.PI / 2;
  add(g, new CylinderGeometry(0.05, 0.08, 0.12, 32), m.gold, 0, 0.06, 0);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const prong = add(g, new CylinderGeometry(0.014, 0.02, 0.56, 12), m.gold, Math.cos(a) * 0.3, 0.38, Math.sin(a) * 0.3);
    prong.rotation.z = Math.cos(a) * -0.24;
    prong.rotation.x = Math.sin(a) * 0.24;
    add(g, new SphereGeometry(0.024, 12, 8), m.gold, Math.cos(a) * 0.43, 0.64, Math.sin(a) * 0.43);
  }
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
  add(g, bar, m.gold, -0.42, 0.06, 0.02).rotation.y = -0.06;
  for (const [x, y, ry] of [
    [-0.21, 0.22, 0],
    [0.21, 0.22, 0],
    [0, 0.41, 0.12],
  ]) {
    const stamp = add(g, new BoxGeometry(0.16, 0.006, 0.2), m.chrome, x, y, 0);
    stamp.rotation.y = ry;
  }
  for (let k = 0; k < 7; k++) {
    const a = k * 0.9;
    const coin = add(g, new CylinderGeometry(0.05, 0.05, 0.014, 32), m.gold, Math.cos(a) * 0.46, 0.012 + (k % 3) * 0.014, Math.sin(a) * 0.36);
    coin.rotation.set(0.1 * k, k, 0.05 * k);
  }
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
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    for (const z of [0.085, -0.085]) {
      const bolt = add(g, new CylinderGeometry(0.018, 0.018, 0.02, 6), m.dark, Math.cos(a) * 0.22, 0.56 + Math.sin(a) * 0.22, z);
      bolt.rotation.x = Math.PI / 2;
    }
  }
  for (const z of [0.15, -0.15]) {
    add(g, new BoxGeometry(0.05, 0.5, 0.04), m.chrome, 0, 0.33, z);
    add(g, new CylinderGeometry(0.04, 0.04, 0.05, 24), m.chrome, 0, 0.56, z).rotation.x = Math.PI / 2;
  }
}

function piggy(g: Group, m: Mats) {
  const pink = m.accent;
  const body = add(g, new SphereGeometry(0.32, 64, 48), pink, 0, 0.46, 0);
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
  ]) {
    add(g, new CylinderGeometry(0.06, 0.055, 0.2, 24), pink, dx, 0.12, dz);
    add(g, new CylinderGeometry(0.057, 0.057, 0.035, 24), m.dark, dx, 0.035, dz);
  }
  add(g, new TorusGeometry(0.05, 0.015, 8, 20, Math.PI * 1.5), pink, 0, 0.52, -0.41).rotation.y = Math.PI / 2;
  add(g, new CylinderGeometry(0.012, 0.012, 0.16, 8), m.dark, 0, 0.75, 0).rotation.x = Math.PI / 2;
  add(g, new CylinderGeometry(0.09, 0.09, 0.02, 24), m.gold, 0, 0.85, -0.04).rotation.x = 1.2;
}

function crown(g: Group, m: Mats) {
  add(g, lathe([[0.3, 0.1], [0.34, 0.1], [0.36, 0.42], [0.32, 0.42], [0.28, 0.14], [0.28, 0.1]], 48), m.gold);
  add(g, new CylinderGeometry(0.29, 0.29, 0.05, 48), m.accent, 0, 0.12, 0);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const x = Math.cos(a) * 0.33;
    const z = Math.sin(a) * 0.33;
    const tall = k % 2 === 0;
    add(g, new ConeGeometry(tall ? 0.07 : 0.05, tall ? 0.26 : 0.16, 4), m.gold, x, tall ? 0.54 : 0.49, z).rotation.y = -a;
    add(g, new SphereGeometry(tall ? 0.042 : 0.03, 16, 12), m.glow, x * 1.02, tall ? 0.69 : 0.58, z * 1.02);
  }
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    add(g, new SphereGeometry(0.026, 14, 10), k % 2 ? m.glass : m.chrome, Math.cos(a) * 0.345, 0.25, Math.sin(a) * 0.345);
  }
  add(g, new SphereGeometry(0.06, 24, 16), m.gold, 0, 0.52, 0);
  add(g, new BoxGeometry(0.02, 0.12, 0.02), m.gold, 0, 0.62, 0);
  add(g, new BoxGeometry(0.08, 0.02, 0.02), m.gold, 0, 0.64, 0);
  add(g, new SphereGeometry(0.06, 16, 12), m.glass, 0, 0.27, 0.35);
  add(g, new SphereGeometry(0.14, 24, 16), m.accent, 0, 0.36, 0).scale.set(1, 0.6, 1);
}

const BUILDERS: Record<TokenKind, (g: Group, m: Mats) => void> = { rocket, diamond, bars, gear, piggy, crown };

export function makeToken(kind: TokenKind, color: string): Group {
  const g = new Group();
  const m = tokenMaterials(color);
  const model = new Group();
  BUILDERS[kind](model, m);
  model.position.y = 0.06;
  g.add(model);
  model.name = 'model';
  // A lacquered black base with a painted rim in the player's colour, like a wargaming miniature.
  add(g, new CylinderGeometry(0.4, 0.44, 0.07, 96), m.dark, 0, 0.035, 0);
  add(g, new TorusGeometry(0.36, 0.006, 8, 96), m.chrome, 0, 0.071, 0).rotation.x = Math.PI / 2;
  const ring = add(g, new TorusGeometry(0.43, 0.03, 16, 128), m.glow, 0, 0.06, 0);
  ring.rotation.x = Math.PI / 2;
  ring.castShadow = false;
  ring.name = 'ring';
  return g;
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
