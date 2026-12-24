import { type BufferGeometry, Color, DoubleSide, Float32BufferAttribute, type Matrix4, type Mesh, MeshBasicMaterial, type Object3D, type Texture, Vector3 } from 'three';
import { CEL } from '../ink/cel';
import { INKED, inkOut } from '../ink/inked';
import type { Deco } from '../kit';

// Paint for the ship. Like the people, the room is drawn rather than lit: one lamp hangs over the middle, the
// night falls in from the windows all round, and distance washes the colours toward dusk so the table stays in
// front. Three materials cover the whole room.

/** The colours of the ship. */
export const S = {
  wine: '#8c1a3c',
  wineDeep: '#571029',
  plum: '#3d1a4f',
  teal: '#0f7a78',
  tealDeep: '#0b4a56',
  brass: '#e8ab3c',
  brassDeep: '#a86a22',
  cream: '#ffe6bd',
  wood: '#7a3a2a',
  woodDeep: '#4b2020',
  coal: '#20142c',
  ink: '#120a1a',
};

export const shipLight = {
  /** The lamps: colour and strength. */
  uLamp: { value: new Color('#ffe9c8') },
  /** What falls in through the windows. */
  uMoon: { value: new Color(0.42, 0.34, 0.95) },
  uFlash: { value: 0 },
  /** What everything fades toward with distance. */
  uDusk: { value: new Color('#35164e') },
  uGlow: { value: 1 },
  uInked: INKED,
};

const VERT = (map: boolean) => [
  ['#include <common>', `#include <common>\nvarying vec3 vWorld;\nvarying vec3 vWorldN;\n${map ? 'varying vec2 vShipUv;\n' : ''}`],
  ['#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )', '#if 1'],
  [
    '#include <project_vertex>',
    `vec4 worldAt = vec4(transformed, 1.0);
    vec3 worldN = objectNormal;
    #ifdef USE_INSTANCING
      worldAt = instanceMatrix * worldAt;
      worldN = mat3(instanceMatrix) * worldN;
    #endif
    worldAt = modelMatrix * worldAt;
    vWorld = worldAt.xyz;
    vWorldN = normalize(mat3(modelMatrix) * worldN);
    ${map ? 'vShipUv = uv;' : ''}
    #include <project_vertex>`,
  ],
];

type Kind = 'wall' | 'brass';

/** Where the parts of something that moves are now. Its vertices say which part they belong to (`part`). */
export type Joints = { value: Matrix4[] };
/** Vertex code that puts every vertex where its part is. */
const jointed = (vertex: string, n: number) =>
  vertex
    .replace('#include <common>', `#include <common>\nattribute float part;\nuniform mat4 uParts[${n}];`)
    .replace('#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )', '#if 1')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (uParts[int(part)] * vec4(transformed, 1.0)).xyz;\nobjectNormal = mat3(uParts[int(part)]) * objectNormal;');

function shipMaterial(kind: Kind, map: Texture | null = null, joints: Joints | null = null): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ vertexColors: !map, map, side: DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shipLight);
    if (joints) {
      s.uniforms.uParts = joints;
      s.vertexShader = jointed(s.vertexShader, joints.value.length);
    }
    for (const [from, to] of VERT(false)) s.vertexShader = s.vertexShader.replace(from, to);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec3 uLamp;\nuniform vec3 uMoon;\nuniform vec3 uDusk;\nuniform float uFlash;\nuniform float uInked;\nvarying vec3 vWorld;\nvarying vec3 vWorldN;\n${CEL}`)
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `{
        vec3 N = normalize(vWorldN) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 toLamp = vec3(0.0, 96.0, 0.0) - vWorld;
        float ndl = dot(N, normalize(toLamp));
        float outward = dot(normalize(vWorld.xz + vec2(1e-3)), N.xz);
        vec3 paint = diffuseColor.rgb;
        ${
          kind === 'brass'
            ? /* glsl */ `
        vec3 V = normalize(cameraPosition - vWorld);
        float y = reflect(-V, N).y + ndl * 0.4;
        vec3 col = paint * mix(vec3(0.30, 0.18, 0.28), vec3(0.72, 0.58, 0.52), smoothstep(-0.30, -0.24, y));
        col = mix(col, paint, smoothstep(0.08, 0.14, y));
        col = mix(col, mix(paint, vec3(1.0), 0.55), smoothstep(0.62, 0.68, y) * (1.0 - smoothstep(0.86, 0.92, y)));
        col *= uLamp;`
            : /* glsl */ `
        float light = mpTone(ndl, 0.10, 0.15);
        vec3 col = mix(paint * vec3(0.38, 0.30, 0.56), paint, light) * uLamp;`
        }
        // Night on whatever faces the glass, and lightning on the same places.
        float moon = mpTone(outward, 0.42, 0.12);
        col = mix(col, paint * 0.30 + uMoon * 0.34, moon * 0.75);
        col += uMoon * uFlash * moon * 1.4;
        // Far things lie in dusk.
        float far = clamp((length(vWorld - cameraPosition) - 95.0) / 260.0, 0.0, 0.55);
        outgoingLight = mix(col, uDusk * 0.55, far);
      }
      ${inkOut(0.8)}`,
      );
  };
  m.customProgramCacheKey = () => `ship-${kind}-${map ? 1 : 0}-${joints?.value.length ?? 0}`;
  return m;
}

function glowMaterial(joints: Joints | null = null): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
  m.onBeforeCompile = (s) => {
    if (joints) {
      s.uniforms.uParts = joints;
      s.vertexShader = jointed(s.vertexShader, joints.value.length);
    }
    s.uniforms.uGlow = shipLight.uGlow;
    s.uniforms.uInked = INKED;
    s.fragmentShader = `uniform float uGlow;\nuniform float uInked;\n${s.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight *= uGlow;\n${inkOut(0.35)}`)}`;
  };
  m.customProgramCacheKey = () => `ship-glow-${joints?.value.length ?? 0}`;
  return m;
}

let cache: { wall: MeshBasicMaterial; brass: MeshBasicMaterial; glow: MeshBasicMaterial } | null = null;
/** Shared by everything aboard and never disposed. */
export const shipPaint = () => (cache ??= { wall: shipMaterial('wall'), brass: shipMaterial('brass'), glow: glowMaterial() });
/** The same three paints for something with moving parts (dispose them with it). */
export const jointedPaint = (joints: Joints) => ({ wall: shipMaterial('wall', null, joints), brass: shipMaterial('brass', null, joints), glow: glowMaterial(joints) });
/** A printed surface (the carpet) in the same light. */
export const printed = (map: Texture) => shipMaterial('wall', map);

/** Finishes a model made with Deco: enamel and matte parts are painted, metal is brass, glow is light. */
export function aboard(d: Deco): Object3D {
  const root = d.build();
  const paint = shipPaint();
  for (const o of root.children) {
    const m = o as Mesh;
    const f = m.userData.finish as string | undefined;
    if (!f) continue;
    m.material = f === 'metal' ? paint.brass : f === 'glow' ? paint.glow : paint.wall;
    m.castShadow = m.receiveShadow = false;
  }
  return root;
}

/** From the bow (0) clockwise to starboard (a quarter turn): a point on the deck, in radians. */
export const polar = (a: number, r: number, y: number) => new Vector3(Math.sin(a) * r, y, -Math.cos(a) * r);

/** Paints a geometry one flat colour, in the form Deco's parts have. */
export function flat(g: BufferGeometry, color: string): BufferGeometry {
  const n = g.getAttribute('position').count;
  const c = new Color(color);
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new Float32BufferAttribute(a, 3));
  return g;
}
