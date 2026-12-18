import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  TorusGeometry,
  type Material,
} from 'three';
import { GROUPS } from '../engine/board';
import type { GroupId } from '../engine/types';

// A small procedural architecture kit: one look per industry, a landmark for the flagship.

/** Standard material whose vertical faces get a grid of lit windows from world position. */
function windowed(color: string, windowColor: string, density = 1, glow = 2.2): MeshStandardMaterial {
  const mat = new MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.15 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWin = { value: new Color(windowColor).multiplyScalar(glow) };
    shader.uniforms.uDensity = { value: density };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWN = normalize(mat3(modelMatrix) * objectNormal);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uWin; uniform float uDensity; varying vec3 vWP; varying vec3 vWN;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 an = abs(vWN);
        float facade = step(an.y, 0.4);
        vec2 cell = ((an.x > an.z) ? vec2(vWP.z, vWP.y) : vec2(vWP.x, vWP.y)) * vec2(9.0, 7.5) * uDensity;
        vec2 gw = fract(cell);
        float win = step(0.25, gw.x) * step(gw.x, 0.75) * step(0.3, gw.y) * step(gw.y, 0.78);
        float lit = step(0.35, fract(sin(dot(floor(cell), vec2(12.9898, 78.233))) * 43758.5453));
        totalEmissiveRadiance += facade * win * lit * uWin;`,
      );
  };
  return mat;
}

const cache = new Map<string, Material>();
function mat(key: string, make: () => Material): Material {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key)!;
}

const neon = (color: string, k = 3) => mat(`neon${color}${k}`, () => new MeshStandardMaterial({ color: '#000', emissive: new Color(color), emissiveIntensity: k, toneMapped: false }));
const gold = () => mat('gold', () => new MeshPhysicalMaterial({ color: '#f1bf55', metalness: 1, roughness: 0.22, clearcoat: 0.5, clearcoatRoughness: 0.2 }));
const glass = (tint: string) =>
  mat(`glass${tint}`, () => new MeshPhysicalMaterial({ color: tint, metalness: 0.3, roughness: 0.12, transmission: 0.6, thickness: 0.4, transparent: true, opacity: 0.9, envMapIntensity: 1.8 }));
const plain = (color: string, rough = 0.5, metal = 0.1) => mat(`plain${color}${rough}${metal}`, () => new MeshStandardMaterial({ color, roughness: rough, metalness: metal }));
const facade = (color: string, win = '#ffd59a', density = 1) => mat(`fac${color}${win}${density}`, () => windowed(color, win, density));

function put(g: Group, geo: ConstructorParameters<typeof Mesh>[0], m: Material, x: number, y: number, z: number) {
  const mesh = new Mesh(geo, m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}

const box = (w: number, h: number, d: number) => new BoxGeometry(w, h, d);

function gable(w: number, h: number, d: number) {
  const s = new Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(0, h);
  s.closePath();
  const geo = new ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
  geo.translate(0, 0, -d / 2);
  return geo;
}

/** A small plant (levels 1–4). Variant k gives a little height variety. */
export function makePlant(group: GroupId, k: number): Group {
  const g = new Group();
  const c = GROUPS[group].color;
  const v = [1, 1.15, 0.9, 1.25][k % 4];
  switch (group) {
    case 'street': {
      put(g, box(0.36, 0.26 * v, 0.3), facade('#d9c3a0', '#ffd08a'), 0, 0.13 * v, 0);
      const awn = put(g, box(0.42, 0.03, 0.2), plain(c, 0.6), 0, 0.27 * v, -0.12);
      awn.rotation.x = 0.35;
      put(g, new TorusGeometry(0.06, 0.012, 8, 20), neon('#ffcf6a'), 0, 0.33 * v, 0.02);
      break;
    }
    case 'coffee': {
      put(g, box(0.34, 0.42 * v, 0.32), facade('#7a4b33', '#ffcf8a'), 0, 0.21 * v, 0);
      put(g, gable(0.38, 0.14, 0.34), plain('#3a2a22'), 0, 0.42 * v, 0);
      put(g, new CylinderGeometry(0.035, 0.035, 0.16, 10), plain('#2c2c2c'), 0.1, 0.5 * v, 0.05);
      break;
    }
    case 'fresh': {
      put(g, box(0.4, 0.3 * v, 0.36), facade('#e8e1cc', '#fff0c0'), 0, 0.15 * v, 0);
      put(g, gable(0.46, 0.2, 0.4), plain(c, 0.55), 0, 0.3 * v, 0);
      break;
    }
    case 'health': {
      put(g, box(0.34, 0.5 * v, 0.32), facade('#f2f4f3', '#bdf7ef', 1.2), 0, 0.25 * v, 0);
      put(g, box(0.16, 0.05, 0.02), neon(c, 4), 0, 0.42 * v, -0.17);
      put(g, box(0.05, 0.16, 0.02), neon(c, 4), 0, 0.42 * v, -0.17);
      break;
    }
    case 'fun': {
      put(g, new CylinderGeometry(0.19, 0.21, 0.24 * v, 28), facade('#3b1f3d', '#ff9ad5'), 0, 0.12 * v, 0);
      put(g, new SphereGeometry(0.19, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), plain('#f6d6ea', 0.3, 0.3), 0, 0.24 * v, 0);
      put(g, new TorusGeometry(0.2, 0.016, 8, 40), neon(c, 4), 0, 0.24 * v, 0).rotation.x = Math.PI / 2;
      break;
    }
    case 'tech': {
      const h = 0.62 * v;
      put(g, box(0.28, h, 0.28), facade('#22324f', '#9fc4ff', 1.3), 0, h / 2, 0);
      for (const [dx, dz] of [
        [-0.14, -0.14],
        [0.14, -0.14],
        [-0.14, 0.14],
        [0.14, 0.14],
      ]) put(g, box(0.02, h, 0.02), neon(c, 3), dx, h / 2, dz);
      break;
    }
    case 'luxury': {
      const h = 0.7 * v;
      put(g, box(0.3, h, 0.3), facade('#2a2622', '#ffe2a8', 1.2), 0, h / 2, 0);
      put(g, new ConeGeometry(0.2, 0.24, 4), gold(), 0, h + 0.12, 0).rotation.y = Math.PI / 4;
      break;
    }
  }
  return g;
}

/** The flagship (level 5): one landmark with a beacon. */
export function makeFlagship(group: GroupId): Group {
  const g = new Group();
  const c = GROUPS[group].color;
  let top = 1.6;
  switch (group) {
    case 'street':
      put(g, box(1.5, 0.55, 0.9), facade('#d9c3a0', '#ffd08a'), 0, 0.275, 0);
      put(g, box(1.6, 0.06, 1.0), plain(c, 0.5), 0, 0.58, 0);
      put(g, new TorusGeometry(0.22, 0.03, 10, 40), neon('#ffcf6a', 4), 0, 0.95, 0);
      top = 1.2;
      break;
    case 'coffee':
      put(g, new CylinderGeometry(0.36, 0.42, 1.5, 32), facade('#7a4b33', '#ffcf8a'), 0, 0.75, 0);
      put(g, new CylinderGeometry(0.46, 0.3, 0.4, 32), plain('#f2ece2', 0.3), 0, 1.7, 0);
      put(g, new TorusGeometry(0.15, 0.04, 10, 24, Math.PI), plain('#f2ece2', 0.3), 0.46, 1.72, 0).rotation.z = -Math.PI / 2;
      top = 2.0;
      break;
    case 'fresh':
      put(g, box(1.4, 0.35, 0.9), facade('#e8e1cc', '#fff0c0'), 0, 0.175, 0);
      put(g, new SphereGeometry(0.62, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), glass('#bfe8b0'), 0, 0.35, 0);
      top = 1.1;
      break;
    case 'health':
      put(g, box(0.8, 2.1, 0.7), facade('#f2f4f3', '#bdf7ef', 1.2), 0, 1.05, 0);
      put(g, new CylinderGeometry(0.3, 0.3, 0.06, 32), plain('#2d3436', 0.6), 0, 2.13, 0);
      put(g, box(0.34, 0.08, 0.02), neon(c, 5), 0, 1.7, -0.36);
      put(g, box(0.08, 0.34, 0.02), neon(c, 5), 0, 1.7, -0.36);
      top = 2.3;
      break;
    case 'fun':
      put(g, new CylinderGeometry(0.78, 0.86, 0.5, 40), facade('#3b1f3d', '#ff9ad5'), 0, 0.25, 0);
      put(g, new SphereGeometry(0.78, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), plain('#f6d6ea', 0.25, 0.35), 0, 0.5, 0);
      put(g, new TorusGeometry(0.82, 0.03, 10, 64), neon(c, 5), 0, 0.5, 0).rotation.x = Math.PI / 2;
      put(g, new TorusGeometry(0.55, 0.025, 10, 64), neon('#7ad7ff', 4), 0, 0.95, 0).rotation.x = Math.PI / 2;
      top = 1.4;
      break;
    case 'tech':
      for (let k = 0; k < 6; k++) {
        const seg = put(g, box(0.62 - k * 0.05, 0.5, 0.62 - k * 0.05), facade('#22324f', '#9fc4ff', 1.3), 0, 0.25 + k * 0.5, 0);
        seg.rotation.y = k * 0.18;
      }
      put(g, new CylinderGeometry(0.02, 0.02, 0.6, 8), plain('#ccd', 0.3, 0.8), 0, 3.3, 0);
      top = 3.6;
      break;
    case 'luxury':
      put(g, box(0.72, 2.6, 0.72), facade('#2a2622', '#ffe2a8', 1.3), 0, 1.3, 0);
      put(g, box(0.5, 0.6, 0.5), facade('#2a2622', '#ffe2a8', 1.3), 0, 2.9, 0);
      put(g, new ConeGeometry(0.36, 0.9, 4), gold(), 0, 3.65, 0).rotation.y = Math.PI / 4;
      top = 4.1;
      break;
  }
  // Beacon: a glowing orb and a soft vertical beam.
  put(g, new SphereGeometry(0.07, 16, 12), neon(c, 8), 0, top, 0).castShadow = false;
  const beam = new Mesh(
    new CylinderGeometry(0.05, 0.18, 6, 16, 1, true).translate(0, 3, 0),
    mat(`beam${c}`, () => new MeshStandardMaterial({ color: '#000', emissive: new Color(c), emissiveIntensity: 1.6, transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false })),
  );
  beam.position.y = top;
  beam.name = 'beam';
  g.add(beam);
  return g;
}
