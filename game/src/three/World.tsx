import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, Sparkles } from '@react-three/drei';
import {
  BackSide,
  BoxGeometry,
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

function cityMaterial() {
  const mat = new MeshLambertMaterial({ color: '#1b2433' });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWin = { value: new Color('#ffcf8a').multiplyScalar(2.2) };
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
      .replace('#include <common>', '#include <common>\nuniform vec3 uWin; varying vec3 vWPos; varying vec3 vWNorm; varying float vSeed;\nfloat h21(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 an = abs(vWNorm);
        float facade = step(an.y, 0.5);
        vec2 cell = (an.x > an.z) ? vec2(vWPos.z, vWPos.y) : vec2(vWPos.x, vWPos.y);
        vec2 sc = cell * vec2(0.55, 0.42);
        vec2 g = fract(sc);
        float win = step(0.22, g.x) * step(g.x, 0.78) * step(0.28, g.y) * step(g.y, 0.82);
        float lit = step(0.62, h21(floor(sc) + vSeed * 31.0));
        float warm = h21(floor(sc) * 1.7 + vSeed);
        vec3 wc = mix(uWin, uWin * vec3(0.75, 0.9, 1.25), step(0.8, warm));
        totalEmissiveRadiance += facade * win * lit * wc * (0.55 + 0.45 * vSeed);`,
      );
  };
  return mat;
}

const CITY_BASE = -170;

function City({ count }: { count: number }) {
  const ref = useRef<InstancedMesh>(null);
  const geo = useMemo(() => new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), []);
  const mat = useMemo(cityMaterial, []);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new Object3D();
    let seed = 7;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let k = 0; k < count; k++) {
      const a = rnd() * Math.PI * 2;
      const r = 64 + Math.pow(rnd(), 0.8) * 230;
      const w = 6 + rnd() * 10;
      const d = 6 + rnd() * 10;
      // Tops sit around the terrace's height nearby and climb above it in the distance.
      const top = -64 + rnd() * 36 + Math.max(0, r - 64) * (0.02 + rnd() * 0.11) + (rnd() < 0.04 ? 45 : 0);
      const h = top - CITY_BASE;
      o.position.set(Math.cos(a) * r, CITY_BASE, Math.sin(a) * r);
      o.rotation.set(0, rnd() * Math.PI, 0);
      o.scale.set(w, h, d);
      o.updateMatrix();
      m.setMatrixAt(k, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }, [count]);
  return <instancedMesh ref={ref} args={[geo, mat, count]} frustumCulled={false} receiveShadow={false} />;
}

// ---------------------------------------------------------------------------
// Lights, environment, plaza floor.
// ---------------------------------------------------------------------------

export const QUALITY: Record<Quality, { dpr: [number, number]; shadow: number; city: number; ao: boolean; dof: boolean; reflector: number; post: boolean }> = {
  ultra: { dpr: [1, 2], shadow: 4096, city: 1500, ao: true, dof: true, reflector: 1024, post: true },
  high: { dpr: [1, 1.5], shadow: 2048, city: 1100, ao: true, dof: false, reflector: 512, post: true },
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
  });

  const sunPos = SUN_DIR.clone().multiplyScalar(60);

  return (
    <>
      <Sky mood={mood} />
      <City count={q.city} />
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
      <Sparkles count={70} scale={[44, 9, 44]} position={[0, 4, 0]} size={2.2} speed={0.25} opacity={0.6} color="#ffd9a0" />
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
