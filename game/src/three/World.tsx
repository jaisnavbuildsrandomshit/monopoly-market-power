import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { AdditiveBlending, BackSide, BufferGeometry, Color, DirectionalLight, DoubleSide, Float32BufferAttribute, HemisphereLight, ShaderMaterial, Vector3 } from 'three';
import type { GameState } from '../engine/types';
import { useGame, type Quality } from '../store/gameStore';
import { Workshop } from './Terrace';

// ---------------------------------------------------------------------------
// Market mood: 1 = bull (a bright, sunny afternoon), 0 = bear (overcast, flat grey light).
// Driven by live card effects.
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

const SUNNY = {
  top: new Color('#3d8fe8'),
  horizon: new Color('#d9eeff'),
  cloud: new Color('#ffffff'),
  sun: new Color('#fff4dc'),
  sunLight: new Color('#fff1d9'),
  hemiSky: new Color('#d6e8ff'),
  hemiGround: new Color('#ead6b4'),
};
const OVERCAST = {
  top: new Color('#7f8a96'),
  horizon: new Color('#c9cfd6'),
  cloud: new Color('#e3e7ec'),
  sun: new Color('#dfe6ee'),
  sunLight: new Color('#e2e9f2'),
  hemiSky: new Color('#c3ccd6'),
  hemiGround: new Color('#b9b0a2'),
};

/** Afternoon sun through the west window: high and to the side, so every seat gets modelling light. */
const SUN_DIR = new Vector3(-0.62, 0.66, 0.22).normalize();

const skyVertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const skyFragment = /* glsl */ `
uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uCloud; uniform vec3 uSun; uniform vec3 uSunDir;
uniform float uTime; uniform float uCover;
varying vec3 vDir;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) { float v = 0.0; float a = 0.5; for (int k = 0; k < 5; k++) { v += a * n(p); p *= 2.03; a *= 0.5; } return v; }
void main() {
  vec3 d = normalize(vDir);
  float up = clamp(d.y, 0.0, 1.0);
  vec3 col = mix(uHorizon, uTop, pow(up, 0.55));
  // Fair-weather cumulus, drifting; thicker and greyer when the market turns.
  vec2 uv = d.xz / max(0.12, d.y + 0.18) * 1.4 + vec2(uTime * 0.006, uTime * 0.002);
  float c = fbm(uv * 1.3);
  float cover = smoothstep(0.62 - uCover * 0.45, 0.85 - uCover * 0.3, c) * smoothstep(0.0, 0.15, d.y);
  vec3 cloud = mix(uCloud, uCloud * 0.78, smoothstep(0.7, 1.0, c));
  col = mix(col, cloud, cover * 0.92);
  // Sun disc and glow.
  float s = max(dot(d, normalize(uSunDir)), 0.0);
  col += uSun * (pow(s, 900.0) * 6.0 + pow(s, 12.0) * 0.25) * (1.0 - cover * 0.7);
  gl_FragColor = vec4(col, 1.0);
}`;

function Sky({ mood }: { mood: React.MutableRefObject<number> }) {
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: skyVertex,
        fragmentShader: skyFragment,
        side: BackSide,
        depthWrite: false,
        uniforms: {
          uTop: { value: new Color() },
          uHorizon: { value: new Color() },
          uCloud: { value: new Color() },
          uSun: { value: new Color() },
          uSunDir: { value: SUN_DIR.clone() },
          uTime: { value: 0 },
          uCover: { value: 0 },
        },
      }),
    [],
  );
  useFrame((state) => {
    const m = mood.current;
    const u = mat.uniforms;
    (u.uTop.value as Color).copy(OVERCAST.top).lerp(SUNNY.top, m);
    (u.uHorizon.value as Color).copy(OVERCAST.horizon).lerp(SUNNY.horizon, m);
    (u.uCloud.value as Color).copy(OVERCAST.cloud).lerp(SUNNY.cloud, m);
    (u.uSun.value as Color).copy(OVERCAST.sun).lerp(SUNNY.sun, m);
    u.uCover.value = 1 - m;
    u.uTime.value = state.clock.elapsedTime;
  });
  return (
    <mesh material={mat} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[700, 48, 24]} />
    </mesh>
  );
}

/** Sunbeams through the west window: soft additive slabs along the sun's direction, gone when overcast. */
function Shafts({ mood }: { mood: React.MutableRefObject<number> }) {
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
        uniforms: { uAlpha: { value: 0.05 }, uTime: { value: 0 } },
        vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform float uAlpha; uniform float uTime; varying vec2 vUv;
          void main() {
            float across = smoothstep(0.0, 0.35, vUv.x) * smoothstep(1.0, 0.65, vUv.x);
            float along = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
            float dust = 0.85 + 0.15 * sin(vUv.y * 40.0 + uTime * 0.4);
            gl_FragColor = vec4(vec3(1.0, 0.95, 0.85) * uAlpha * across * along * dust, 1.0);
          }`,
      }),
    [],
  );
  useFrame((state) => {
    mat.uniforms.uAlpha.value = 0.075 * Math.max(0, (mood.current - 0.35) / 0.65);
    mat.uniforms.uTime.value = state.clock.elapsedTime;
  });
  const beams = useMemo(() => {
    // Each beam is a long plane lying along the sun's direction, from the window (x = −150) to the bench.
    const len = 190;
    const dir = SUN_DIR.clone().negate();
    return [
      { z: -40, w: 26 },
      { z: 4, w: 34 },
      { z: 44, w: 22 },
    ].map((b) => {
      const start = new Vector3(-150, 70, b.z);
      const mid = start.clone().addScaledVector(dir, len / 2);
      // Orient the plane: its local +y runs along the beam, its local x stays horizontal.
      const yAxis = dir.clone();
      const xAxis = new Vector3(0, 1, 0).cross(yAxis).normalize();
      const zAxis = xAxis.clone().cross(yAxis).normalize();
      return { mid, xAxis, yAxis, zAxis, w: b.w, len };
    });
  }, []);
  return (
    <group>
      {beams.map((b, k) => (
        <mesh
          key={k}
          material={mat}
          position={b.mid}
          onUpdate={(m) => {
            m.matrix.makeBasis(b.xAxis, b.yAxis, b.zAxis).setPosition(b.mid);
            m.matrixAutoUpdate = false;
          }}
        >
          <planeGeometry args={[b.w, b.len]} />
        </mesh>
      ))}
    </group>
  );
}


/** Weather on the glass and in the air: rain on the north window when the market turns, dust in the sunbeams when it booms. */
function Weather({ mood }: { mood: React.MutableRefObject<number> }) {
  const glass = useMemo(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: { value: 0 }, uAmount: { value: 0 } },
        vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform float uTime; uniform float uAmount; varying vec2 vUv;
          float rain(vec2 uv, float t) {
            vec2 g = uv * vec2(70.0, 5.0);
            vec2 id = floor(g); vec2 f = fract(g);
            float h = fract(sin(id.x * 91.3 + id.y * 17.1) * 47453.5);
            float y = fract(f.y + t * (1.2 + h * 1.4) + h * 7.0);
            float x = abs(f.x - 0.5 - (h - 0.5) * 0.6);
            return smoothstep(0.05, 0.0, x) * smoothstep(0.0, 0.5, y) * smoothstep(1.0, 0.65, y);
          }
          float drops(vec2 uv, float t) {
            vec2 g = uv * vec2(34.0, 22.0);
            vec2 id = floor(g); vec2 f = fract(g) - 0.5;
            float h = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453);
            if (h < 0.5) return 0.0;
            vec2 c = vec2((h - 0.75) * 0.6, 0.45 - fract(h * 13.0 + t * 0.04 * h) * 0.9);
            float d = length((f - c) * vec2(1.0, 0.75));
            return smoothstep(0.13, 0.05, d) * (0.6 + 0.4 * smoothstep(0.0, 0.1, d));
          }
          void main() {
            float a = (rain(vUv, uTime) * 0.32 + drops(vUv, uTime) * 0.45) * uAmount;
            gl_FragColor = vec4(vec3(0.86, 0.9, 0.95), a);
          }`,
      }),
    [],
  );
  const dust = useMemo(() => {
    const n = 420;
    const pos = new Float32Array(n * 3);
    let seed = 3;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < n; i++) {
      pos[i * 3] = -70 + rnd() * 80;
      pos[i * 3 + 1] = 2 + rnd() * 45;
      pos[i * 3 + 2] = -45 + rnd() * 90;
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
    const mat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uAmount: { value: 1 } },
      vertexShader: `
        uniform float uTime;
        varying float vTw;
        void main() {
          vec3 p = position;
          float s = fract(sin(dot(p.xz, vec2(12.9, 78.2))) * 437.5);
          p += vec3(sin(uTime * 0.11 + s * 30.0), sin(uTime * 0.07 + s * 17.0) * 0.6, cos(uTime * 0.09 + s * 23.0)) * 2.2;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          vTw = 0.5 + 0.5 * sin(uTime * 1.3 + s * 40.0);
          gl_PointSize = clamp(60.0 / -mv.z, 1.0, 3.0);
        }`,
      fragmentShader: `
        uniform float uAmount; varying float vTw;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          gl_FragColor = vec4(vec3(1.0, 0.95, 0.82) * smoothstep(0.5, 0.0, d) * 0.5 * vTw * uAmount, 1.0);
        }`,
    });
    return { geo, mat };
  }, []);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    glass.uniforms.uTime.value = t;
    glass.uniforms.uAmount.value = Math.max(0, (0.62 - mood.current) / 0.62);
    dust.mat.uniforms.uTime.value = t;
    dust.mat.uniforms.uAmount.value = Math.max(0, (mood.current - 0.45) / 0.55);
  });
  return (
    <group>
      <mesh material={glass} position={[0, 30, -148.6]} renderOrder={5}>
        <planeGeometry args={[210, 140]} />
      </mesh>
      <points geometry={dust.geo} material={dust.mat} frustumCulled={false} />
    </group>
  );
}

// ---------------------------------------------------------------------------
// Quality tiers.
// ---------------------------------------------------------------------------

export const QUALITY: Record<Quality, { dpr: [number, number]; shadow: number; ao: boolean; post: boolean }> = {
  insane: { dpr: [2, 2], shadow: 8192, ao: true, post: true },
  ultra: { dpr: [1.5, 2], shadow: 8192, ao: true, post: true },
  high: { dpr: [1, 2], shadow: 4096, ao: true, post: true },
  medium: { dpr: [1, 1.25], shadow: 2048, ao: false, post: true },
  low: { dpr: [0.75, 1], shadow: 1024, ao: false, post: false },
};

export function World() {
  const quality = useGame((s) => s.settings.quality);
  const q = QUALITY[quality];
  const game = useGame((s) => s.game);
  const target = moodOf(game);
  const mood = useRef(target);
  const sun = useRef<DirectionalLight>(null);
  const hemi = useRef<HemisphereLight>(null);

  useFrame((_, dt) => {
    mood.current += (target - mood.current) * Math.min(1, dt * 0.8);
    const m = mood.current;
    if (sun.current) {
      sun.current.color.copy(OVERCAST.sunLight).lerp(SUNNY.sunLight, m);
      sun.current.intensity = 0.8 + 2.3 * m;
    }
    if (hemi.current) {
      hemi.current.color.copy(OVERCAST.hemiSky).lerp(SUNNY.hemiSky, m);
      hemi.current.groundColor.copy(OVERCAST.hemiGround).lerp(SUNNY.hemiGround, m);
      hemi.current.intensity = 0.78 - 0.24 * m;
    }
  });

  const sunPos = SUN_DIR.clone().multiplyScalar(70);

  return (
    <>
      <Sky mood={mood} />
      <hemisphereLight ref={hemi} args={['#d6e8ff', '#ead6b4', 0.9]} />
      <directionalLight
        ref={sun}
        position={[sunPos.x, sunPos.y, sunPos.z]}
        intensity={3.6}
        castShadow={q.shadow > 0}
        shadow-mapSize={[q.shadow || 512, q.shadow || 512]}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={30}
        shadow-camera-bottom={-30}
        shadow-camera-near={20}
        shadow-camera-far={150}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      {/* Cool skylight from the big north window. */}
      <directionalLight position={[10, 40, -70]} intensity={0.35} color="#cfe2ff" />
      <Environment resolution={256} frames={1} environmentIntensity={0.6}>
        <Lightformer form="rect" intensity={2.4} color="#eef6ff" position={[0, 40, -120]} scale={[190, 100, 1]} />
        <Lightformer form="rect" intensity={3.2} color="#fff3e0" position={[-120, 45, 0]} rotation-y={Math.PI / 2} scale={[150, 90, 1]} />
        <Lightformer form="rect" intensity={0.8} color="#ffffff" position={[0, 110, 0]} rotation-x={Math.PI / 2} scale={[220, 220, 1]} />
        <Lightformer form="rect" intensity={0.5} color="#ecd6b0" position={[0, -38, 0]} rotation-x={-Math.PI / 2} scale={[220, 220, 1]} />
      </Environment>
      <Workshop />
      <Shafts mood={mood} />
      <Weather mood={mood} />
    </>
  );
}
