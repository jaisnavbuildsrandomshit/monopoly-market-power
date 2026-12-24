import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { type BufferGeometry, DoubleSide, ShaderMaterial, type Texture, Vector3 } from 'three';
import { useGame } from '../../store/gameStore';
import { camSeat } from '../CameraRig';
import { sideOf } from '../seating';
import { air, DECODE, mixed } from './air';
import { picture, shape } from './load';
import { type Ambient, ambient, type Surrounding, surround } from './surround';
import roomUrl from '../../assets/bar/room.bin?url';
import roomLiteUrl from '../../assets/bar/room.lite.bin?url';

// The casino itself. Its light was path-traced once from every chair; here that picture is thrown back onto the real
// shape of the room, so it moves like a room when you lean, and its lamps, neon and street light stay adjustable.

const PICS = import.meta.glob<string>('../../assets/bar/[0-3]*.webp', { eager: true, query: '?url', import: 'default' });
const pic = (name: string) => PICS[`../../assets/bar/${name}.webp`] ?? PICS[`../../assets/bar/0${name.slice(1)}.webp`];

const EYES = [new Vector3(0, 31, 47.5), new Vector3(-47.5, 31, 0), new Vector3(0, 31, -47.5), new Vector3(47.5, 31, 0)];
const AHEAD = [new Vector3(0, 0, -1), new Vector3(1, 0, 0), new Vector3(0, 0, 1), new Vector3(-1, 0, 0)];

const VERT = /* glsl */ `
varying vec3 vP;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  vP = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`;
const FRAG = /* glsl */ `
uniform sampler2D uPic, uMask;
uniform vec3 uEye, uAhead, uLamps, uNeon, uStreet;
uniform float uIn, uHaze;
varying vec3 vP;
${DECODE}
void main() {
  vec3 d = normalize(vP - uEye);
  vec3 right = vec3(-uAhead.z, 0.0, uAhead.x);
  float az = atan(dot(d, right), dot(d, uAhead));
  vec2 uv = vec2(0.5 + az / 4.36332, (asin(clamp(d.y, -1.0, 1.0)) + 1.308997) / 2.146755);
  uv = clamp(uv, vec2(0.0005), vec2(0.9995));
  vec3 m = texture2D(uMask, uv).rgb;
  vec3 c = traced(texture2D(uPic, uv).rgb) * (m.r * uLamps + m.g * uNeon + m.b * uStreet);
  // Smoke hangs in the far end of the room and takes the colour of the light.
  float far = 1.0 - exp(-max(0.0, distance(vP, cameraPosition) - 90.0) * uHaze);
  c = mix(c, uLamps * vec3(0.050, 0.028, 0.017) + uNeon * vec3(0.016, 0.005, 0.014) + uStreet * vec3(0.004, 0.007, 0.010), far);
  gl_FragColor = vec4(c * uIn, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Lightning and fireworks brighten all of them. */
const glare = () => 1 + air.flash * 0.7 + (air.burst.r + air.burst.g + air.burst.b) * 0.05;

/** The same for weak devices: a few numbers, cheap enough to mix anew for every picture (see surround.ts). */
function Glow() {
  const scene = useThree((s) => s.scene);
  const kit = useRef<Ambient | null>(null);
  useEffect(() => {
    let live = true;
    void ambient().then((it) => {
      if (!live) return;
      scene.add(it.light);
      kit.current = it;
    });
    return () => {
      live = false;
      if (kit.current) scene.remove(kit.current.light);
      kit.current = null;
    };
  }, [scene]);
  useFrame(() => {
    if (!kit.current) return;
    kit.current.draw();
    kit.current.light.intensity = glare();
  });
  return null;
}

/** The table's surroundings as reflections and soft light, remixed as the light changes. */
function Surround() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const kit = useRef<{ it: Surrounding; last: number[]; slow: number[]; wait: number } | null>(null);
  useEffect(() => {
    let live = true;
    void surround(gl).then((it) => {
      if (!live) return it.dispose();
      scene.environment = it.texture;
      kit.current = { it, last: [], slow: [], wait: 0 };
    });
    return () => {
      live = false;
      scene.environment = null;
      kit.current?.it.dispose();
      kit.current = null;
    };
  }, [gl, scene]);
  useFrame((_, dt) => {
    const k = kit.current;
    if (!k) return;
    k.wait -= dt;
    scene.environmentIntensity = glare();
    // Flicker and lightning come and go; only what lasts is worth mixing anew.
    const now = [air.lamps.r, air.lamps.b, air.neon.r];
    now.forEach((v, i) => (k.slow[i] = (k.slow[i] ?? v) + (v - (k.slow[i] ?? v)) * Math.min(1, dt * 1.2)));
    if (k.wait > 0 || (k.last.length && k.slow.every((v, i) => Math.abs(v - k.last[i]) < 0.1))) return;
    k.last = [...k.slow];
    k.wait = 2.5;
    k.it.draw();
  });
  return null;
}

export function Room() {
  const quality = useGame((s) => s.settings.quality);
  const fine = quality !== 'low' && quality !== 'medium';
  const [geo, setGeo] = useState<BufferGeometry | null>(null);
  const mat = useMemo(
    () => new ShaderMaterial({ side: DoubleSide, uniforms: { uPic: { value: null as Texture | null }, uMask: { value: null as Texture | null }, uEye: { value: EYES[0] }, uAhead: { value: AHEAD[0] }, uIn: { value: 0 }, uHaze: { value: 0.00028 }, ...mixed }, vertexShader: VERT, fragmentShader: FRAG }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  useEffect(() => {
    let live = true;
    let made: BufferGeometry | null = null;
    shape(quality === 'low' ? roomLiteUrl : roomUrl).then((g) => {
      made = g;
      if (live) setGeo(g);
      else g.dispose();
    });
    return () => {
      live = false;
      made?.dispose();
    };
  }, [quality]);
  const shown = useRef(-1);
  const asked = useRef('');
  useFrame((_, dt) => {
    const side = sideOf(Math.max(0, camSeat.seat));
    const want = `${side}${fine ? '' : '.lite'}`;
    if (asked.current !== want) {
      asked.current = want;
      Promise.all([picture(pic(want), { data: true, aniso: 2 }), picture(pic(`${side}.mask`), { data: true })]).then(([a, b]) => {
        if (asked.current !== want) return;
        const known = `../../assets/bar/${side}.webp` in PICS ? side : 0;
        Object.assign(mat.uniforms.uPic, { value: a });
        Object.assign(mat.uniforms.uMask, { value: b });
        mat.uniforms.uEye.value = EYES[known];
        mat.uniforms.uAhead.value = AHEAD[known];
        if (shown.current < 0) mat.uniforms.uIn.value = 0;
        shown.current = side;
      });
    }
    if (shown.current >= 0) mat.uniforms.uIn.value = Math.min(1, mat.uniforms.uIn.value + dt * 1.4);
  });
  return (
    <>
      {fine ? <Surround /> : <Glow />}
      {geo ? <mesh geometry={geo} material={mat} frustumCulled={false} matrixAutoUpdate={false} renderOrder={5} /> : null}
    </>
  );
}
