import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  InstancedMesh,
  MeshLambertMaterial,
  Object3D,
  ShaderMaterial,
  Vector3,
} from 'three';
import { useGame, type Quality } from '../store/gameStore';
import { Terrace } from './Terrace';
import type { GameState } from '../engine/types';

// ---------------------------------------------------------------------------
// Market mood: 1 = bull (golden dusk), 0 = bear (blue hour). Driven by live card effects.
// ---------------------------------------------------------------------------

const BEARISH = new Set(['recession', 'coffee-blight', 'chip-shortage', 'oil-spike', 'new-substitute', 'price-war', 'rent-control', 'public-health']);
const BULLISH = new Set(['boom', 'viral-food', 'blockbuster', 'network-boom', 'tech-breakthrough', 'flu-season']);

export function moodOf(g: GameState | null): number {
  if (!g) return 0.85;
  let m = 0.85;
  for (const e of g.effects) {
    if (BEARISH.has(e.card)) m -= 0.3;
    if (BULLISH.has(e.card)) m += 0.12;
  }
  return Math.max(0, Math.min(1, m));
}

const BULL = {
  top: new Color('#0f2a52'),
  mid: new Color('#d8644e'),
  horizon: new Color('#ffcb87'),
  sun: new Color('#ffd7a0'),
  sunLight: new Color('#ffcf9e'),
  fog: new Color('#6a4a62'),
  hemiSky: new Color('#7fa2c8'),
  hemiGround: new Color('#6a4632'),
};
const BEAR = {
  top: new Color('#070c24'),
  mid: new Color('#2f3a7a'),
  horizon: new Color('#8a6aa6'),
  sun: new Color('#ffb3a6'),
  sunLight: new Color('#b9c6ff'),
  fog: new Color('#3d3a68'),
  hemiSky: new Color('#4a5a9a'),
  hemiGround: new Color('#2a2238'),
};

const SUN_DIR = new Vector3(-0.62, 0.32, -0.72).normalize();

const skyVertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * p;
  gl_Position.z = gl_Position.w; // keep the dome at the far plane
}`;

const skyFragment = /* glsl */ `
uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHorizon; uniform vec3 uSun; uniform vec3 uSunDir;
uniform float uTime;
varying vec3 vDir;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) { float v = 0.0; float a = 0.5; for (int k = 0; k < 5; k++) { v += a * vnoise(p); p *= 2.03; a *= 0.5; } return v; }
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = mix(uHorizon, uMid, smoothstep(-0.01, 0.09, h));
  col = mix(col, uTop, smoothstep(0.07, 0.42, h));
  col = mix(col, uHorizon * 0.45, 1.0 - smoothstep(-0.3, 0.0, h));
  // pow(0, n) is undefined on some GPUs; one NaN pixel is enough for bloom to black out the frame.
  float sd = clamp(dot(d, normalize(uSunDir)), 1e-4, 1.0);
  col += uSun * (pow(sd, 900.0) * 14.0 + pow(sd, 24.0) * 0.5 + pow(sd, 4.0) * 0.12);
  // Drifting fbm clouds, projected onto a flat sky so there is no seam, lit from the sun side.
  vec2 cp = d.xz / (max(h, 0.0) + 0.22) * 1.6 + vec2(uTime * 0.004, 0.0);
  float n = fbm(cp) * 0.65 + fbm(cp * 2.7 + 3.1) * 0.35;
  float cloud = smoothstep(0.5, 0.78, n) * smoothstep(0.015, 0.09, h) * (1.0 - smoothstep(0.18, 0.5, h));
  vec3 cloudCol = mix(uTop * 1.4 + uMid * 0.25, uSun * 1.35 + uMid * 0.4, pow(sd, 2.0) * 0.9 + 0.1);
  col = mix(col, cloudCol, cloud * 0.8);
  // A few stars high up.
  vec2 cell = floor(d.xz / max(0.2, d.y) * 90.0);
  float star = step(0.9975, hash(cell)) * smoothstep(0.35, 0.8, h);
  col += vec3(star) * 1.5;
  gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
}`;

function Sky({ mood }: { mood: React.MutableRefObject<number> }) {
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: skyVertex,
        fragmentShader: skyFragment,
        side: BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uTop: { value: new Color() },
          uMid: { value: new Color() },
          uHorizon: { value: new Color() },
          uSun: { value: new Color() },
          uSunDir: { value: SUN_DIR.clone() },
          uTime: { value: 0 },
        },
      }),
    [],
  );
  useFrame((state) => {
    const m = mood.current;
    const u = mat.uniforms;
    (u.uTop.value as Color).copy(BEAR.top).lerp(BULL.top, m);
    (u.uMid.value as Color).copy(BEAR.mid).lerp(BULL.mid, m);
    (u.uHorizon.value as Color).copy(BEAR.horizon).lerp(BULL.horizon, m);
    (u.uSun.value as Color).copy(BEAR.sun).lerp(BULL.sun, m).multiplyScalar(0.6 + 0.6 * m);
    u.uTime.value = state.clock.elapsedTime;
  });
  return (
    <mesh material={mat} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[400, 48, 24]} />
    </mesh>
  );
}

// ---------------------------------------------------------------------------
// The skyline: instanced towers with procedural lit windows.
// ---------------------------------------------------------------------------

/** The sky colour the glass towers reflect, kept in step with the market mood. */
const CITY_SKY = new Color('#ffcb87');

function cityMaterial() {
  const mat = new MeshLambertMaterial({ color: '#1b2433' });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWin = { value: new Color('#ffcf8a').multiplyScalar(2.2) };
    shader.uniforms.uSky = { value: CITY_SKY };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWNorm; varying float vSeed;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 wp4 = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        vWPos = wp4.xyz;
        vWNorm = normalize(mat3(modelMatrix * instanceMatrix) * objectNormal);
        vSeed = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform vec3 uWin; uniform vec3 uSky; varying vec3 vWPos; varying vec3 vWNorm; varying float vSeed;\nfloat h21(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }',
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 an = abs(vWNorm);
        float facade = step(an.y, 0.5);
        vec2 cell = (an.x > an.z) ? vec2(vWPos.z, vWPos.y) : vec2(vWPos.x, vWPos.y);
        vec2 sc = cell * vec2(0.55, 0.42);
        vec2 g = fract(sc);
        vec2 fw = max(fwidth(sc), vec2(1e-4));
        // Anti-aliased panes; once a storey is only a few pixels tall, fade to the average glow
        // instead of letting the grid sparkle.
        float wx = smoothstep(0.22 - fw.x, 0.22 + fw.x, g.x) - smoothstep(0.78 - fw.x, 0.78 + fw.x, g.x);
        float wy = smoothstep(0.28 - fw.y, 0.28 + fw.y, g.y) - smoothstep(0.82 - fw.y, 0.82 + fw.y, g.y);
        float lit = step(0.62, h21(floor(sc) + vSeed * 31.0));
        float warm = h21(floor(sc) * 1.7 + vSeed);
        float detail = clamp(1.6 - max(fw.x, fw.y) * 2.2, 0.0, 1.0);
        float pane = mix(0.115, clamp(wx, 0.0, 1.0) * clamp(wy, 0.0, 1.0) * lit, detail);
        vec3 wc = mix(uWin * vec3(0.95, 0.98, 1.05), mix(uWin, uWin * vec3(0.75, 0.9, 1.25), step(0.8, warm)), detail);
        totalEmissiveRadiance += facade * pane * wc * (0.55 + 0.45 * vSeed);
        // Every tower is its own cladding: blue glass through warm concrete.
        diffuseColor.rgb *= mix(vec3(0.72, 0.8, 0.95), vec3(1.3, 1.14, 0.98), vSeed);
        // Storey slabs: a faint band at each floor, gone when too small to see.
        float slab = smoothstep(0.0, fw.y * 1.5 + 0.03, abs(g.y - 0.06));
        diffuseColor.rgb *= mix(1.0, mix(0.78, 1.0, slab), detail * facade);
        // Curtain-wall glass mirrors the sunset at grazing angles.
        vec3 vdir = normalize(cameraPosition - vWPos);
        float fres = pow(1.0 - clamp(dot(vdir, vWNorm), 0.0, 1.0), 5.0);
        totalEmissiveRadiance += facade * fres * uSky * (0.35 + 0.4 * vSeed);`,
      );
  };
  return mat;
}

const CITY_BASE = -170;

interface Tower {
  x: number;
  z: number;
  w: number;
  d: number;
  top: number;
  rot: number;
}

/** The skyline layout, the same every visit. */
function towers(count: number): Tower[] {
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const out: Tower[] = [];
  for (let k = 0; k < count; k++) {
    const a = rnd() * Math.PI * 2;
    const r = 64 + Math.pow(rnd(), 0.8) * 230;
    const w = 6 + rnd() * 10;
    const d = 6 + rnd() * 10;
    // Tops sit around the terrace's height nearby and climb above it in the distance.
    const top = -64 + rnd() * 36 + Math.max(0, r - 64) * (0.02 + rnd() * 0.11) + (rnd() < 0.04 ? 45 : 0);
    out.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, w, d, top, rot: rnd() * Math.PI });
  }
  return out;
}

function City({ list }: { list: Tower[] }) {
  const ref = useRef<InstancedMesh>(null);
  const geo = useMemo(() => new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), []);
  const mat = useMemo(cityMaterial, []);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new Object3D();
    list.forEach((t, k) => {
      o.position.set(t.x, CITY_BASE, t.z);
      o.rotation.set(0, t.rot, 0);
      o.scale.set(t.w, t.top - CITY_BASE, t.d);
      o.updateMatrix();
      m.setMatrixAt(k, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  }, [list]);
  return <instancedMesh ref={ref} args={[geo, mat, list.length]} frustumCulled={false} receiveShadow={false} />;
}

/** Red obstruction lights on the tallest roofs, each blinking on its own beat. */
function AviationLights({ list }: { list: Tower[] }) {
  const dpr = useThree((s) => s.viewport.dpr);
  const { geo, mat } = useMemo(() => {
    const tall = list.filter((t) => t.top > -6).sort((a, b) => b.top - a.top).slice(0, 70);
    const pos: number[] = [];
    const phase: number[] = [];
    tall.forEach((t, k) => {
      pos.push(t.x, t.top + 0.6, t.z);
      phase.push((Math.sin(k * 12.9898) * 43758.5453) % 1);
    });
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
    geo.setAttribute('aPhase', new Float32BufferAttribute(phase, 1));
    const mat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uDpr: { value: 1 } },
      vertexShader: `
        attribute float aPhase;
        uniform float uTime;
        uniform float uDpr;
        varying float vOn;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float t = fract(uTime / 1.6 + abs(aPhase));
          vOn = smoothstep(0.0, 0.05, t) * (1.0 - smoothstep(0.18, 0.3, t));
          gl_PointSize = clamp(900.0 / -mv.z, 2.0, 9.0) * uDpr;
        }`,
      fragmentShader: `
        varying float vOn;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float core = smoothstep(0.5, 0.0, d);
          gl_FragColor = vec4(vec3(1.0, 0.09, 0.05) * (0.35 + 5.5 * vOn) * core * core, 1.0);
        }`,
    });
    return { geo, mat };
  }, [list]);
  useFrame((state) => {
    mat.uniforms.uTime.value = state.clock.elapsedTime;
    mat.uniforms.uDpr.value = dpr;
  });
  return <points geometry={geo} material={mat} frustumCulled={false} />;
}

// ---------------------------------------------------------------------------
// Lights, environment, plaza floor.
// ---------------------------------------------------------------------------

export const QUALITY: Record<Quality, { dpr: [number, number]; shadow: number; city: number; ao: boolean; dof: boolean; reflector: number; post: boolean }> = {
  ultra: { dpr: [1, 2], shadow: 4096, city: 1500, ao: true, dof: true, reflector: 1024, post: true },
  high: { dpr: [1, 1.5], shadow: 2048, city: 1100, ao: true, dof: true, reflector: 512, post: true },
  medium: { dpr: [1, 1.25], shadow: 1024, city: 800, ao: false, dof: false, reflector: 0, post: true },
  low: { dpr: [0.75, 1], shadow: 0, city: 450, ao: false, dof: false, reflector: 0, post: false },
};

export function World() {
  const quality = useGame((s) => s.settings.quality);
  const q = QUALITY[quality];
  const game = useGame((s) => s.game);
  const target = moodOf(game);
  const mood = useRef(target);
  const sun = useRef<DirectionalLight>(null);
  const hemi = useRef<HemisphereLight>(null);
  const scene = useThree((s) => s.scene);
  const skyline = useMemo(() => towers(q.city), [q.city]);

  useLayoutEffect(() => {
    scene.fog = new Fog(BULL.fog.getHex(), 90, 620);
    return () => {
      scene.fog = null;
    };
  }, [scene]);

  useFrame((_, dt) => {
    mood.current += (target - mood.current) * Math.min(1, dt * 0.8);
    const m = mood.current;
    if (sun.current) {
      sun.current.color.copy(BEAR.sunLight).lerp(BULL.sunLight, m);
      sun.current.intensity = 1.7 + 1.7 * m;
    }
    if (hemi.current) {
      hemi.current.color.copy(BEAR.hemiSky).lerp(BULL.hemiSky, m);
      hemi.current.groundColor.copy(BEAR.hemiGround).lerp(BULL.hemiGround, m);
      hemi.current.intensity = 0.35 + 0.15 * (1 - m);
    }
    if (scene.fog instanceof Fog) scene.fog.color.copy(BEAR.fog).lerp(BULL.fog, m);
    CITY_SKY.copy(BEAR.horizon).lerp(BULL.horizon, m).multiplyScalar(0.8);
  });

  const sunPos = SUN_DIR.clone().multiplyScalar(60);

  return (
    <>
      <Sky mood={mood} />
      <City list={skyline} />
      <AviationLights list={skyline} />
      <hemisphereLight ref={hemi} args={['#7fa2c8', '#6a4632', 0.5]} />
      <directionalLight
        ref={sun}
        position={[sunPos.x, sunPos.y, sunPos.z]}
        intensity={3}
        castShadow={q.shadow > 0}
        shadow-mapSize={[q.shadow || 512, q.shadow || 512]}
        shadow-camera-left={-23}
        shadow-camera-right={23}
        shadow-camera-top={23}
        shadow-camera-bottom={-23}
        shadow-camera-near={10}
        shadow-camera-far={130}
        shadow-bias={-0.0003}
        shadow-normalBias={0.025}
      />
      {/* Cool rim from the opposite side so silhouettes separate from the board. */}
      <directionalLight position={[30, 22, 40]} intensity={0.55} color="#8fb4ff" />
      <Environment resolution={256} frames={1} environmentIntensity={0.85}>
        <Lightformer form="rect" intensity={3} color="#ffb070" position={[-18, 6, -16]} rotation-y={Math.PI / 4} scale={[26, 8, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#8fb8ff" position={[20, 10, 14]} rotation-y={-Math.PI / 1.4} scale={[20, 8, 1]} />
        <Lightformer form="ring" intensity={2.5} color="#ffffff" position={[0, 16, 0]} rotation-x={Math.PI / 2} scale={10} />
        <Lightformer form="rect" intensity={0.8} color="#ffd9b8" position={[0, 3, 24]} scale={[30, 3, 1]} />
      </Environment>
      <Terrace reflector={q.reflector} />
      <Ground />
    </>
  );
}

function Ground() {
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, CITY_BASE, 0]}>
      <circleGeometry args={[900, 48]} />
      <meshStandardMaterial color="#0b0e12" roughness={1} />
    </mesh>
  );
}
