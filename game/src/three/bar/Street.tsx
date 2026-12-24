import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Mesh, PlaneGeometry, ShaderMaterial, type Texture, Vector4 } from 'three';
import { useGame } from '../../store/gameStore';
import { air, at, M, mixed } from './air';
import { picture } from './load';
import cityUrl from '../../assets/bar/city.webp?url';

// The window: a wet neon street, seen through glass that rain runs down. The street is a picture seven metres
// behind the pane, so it slides past the frame as you move; signs flicker, cars pass, steam drifts.

const Y = 4.4;
/** The picture's place out there (metres): centre, width; it is 1536 × 640. */
const PIC = { x: 0.35, z: 1.78, w: 12.4, h: (12.4 * 640) / 1536, y: Y + 7 };

const FRAG = /* glsl */ `
uniform sampler2D uCity;
uniform float uTime, uRain, uFlash, uCalm;
uniform vec3 uStreet, uBurst;
uniform vec4 uPlace;   // world: left, bottom, 1/width, 1/height of the picture
uniform float uDepth;  // world z of the picture
varying vec3 vP;
float h1(float n) { return fract(sin(n * 91.345) * 47453.5453); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
// Drops that run: a grid of columns, each with a bead sliding in fits and starts and the wet trail it leaves.
vec3 runs(vec2 p, float t, float scale) {
  p *= scale;
  vec2 g = vec2(1.0, 0.36);
  float col = floor(p.x);
  p.y += h1(col) * 7.0 + t * (0.16 + 0.22 * h1(col + 3.0));
  vec2 id = floor(p * g), st = fract(p * g) - vec2(0.5, 0.0);
  float n = h2(id), keep = step(0.45, n);
  float x = (n - 0.5) * 0.62;
  x += sin(p.y * 7.0 + n * 20.0) * 0.045;
  float y = 0.5 + 0.38 * sin(fract(n * 7.1 + t * (0.1 + 0.1 * n)) * 6.283) * 0.85;
  vec2 q = (st - vec2(x, y)) * vec2(1.0, 1.0 / g.y * 0.55);
  float bead = smoothstep(0.17, 0.0, length(q));
  float trail = smoothstep(0.09, 0.01, abs(st.x - x)) * smoothstep(y - 0.02, y + 0.05, st.y) * smoothstep(1.0, y, st.y);
  float tiny = smoothstep(0.05, 0.0, length(vec2(st.x - x, fract(st.y * 9.0) - 0.5) * vec2(1.0, 0.14))) * smoothstep(y, y + 0.1, st.y);
  return vec3(q * bead * 1.5 + vec2(st.x - x, 0.0) * trail * 0.6, max(bead, max(trail * 0.55, tiny * 0.6))) * keep;
}
// Still beads all over the pane.
vec3 beads(vec2 p, float scale, float amount) {
  p *= scale;
  vec2 id = floor(p), st = fract(p) - 0.5;
  float n = h2(id);
  vec2 o = vec2(h2(id + 3.7), h2(id + 9.1)) * 0.6 - 0.3;
  float r = 0.10 + 0.22 * fract(n * 13.0), d = length(st - o), k = smoothstep(r, r * 0.3, d) * step(1.0 - amount, n);
  return vec3((st - o) * k * 2.2, k);
}
vec3 city(vec3 dir, vec2 bend, float blur) {
  vec3 q = vP + dir * ((uDepth - vP.z) / dir.z);
  vec2 uv = (q.xy - uPlace.xy) * uPlace.zw + bend;
  vec3 c = textureLod(uCity, clamp(uv, 0.002, 0.998), blur).rgb;
  // Lit signs breathe and stutter, each on its own.
  vec2 cell = floor(uv * vec2(26.0, 13.0));
  float s = h2(cell), l = dot(c, vec3(0.3, 0.5, 0.2));
  float beat = 1.0 + (smoothstep(0.18, 0.6, l) * (0.35 * sin(uTime * (0.6 + s * 2.4) + s * 40.0) - step(0.93, s) * step(0.86, vn(vec2(uTime * 9.0, s * 99.0))) * 0.7)) * (1.0 - uCalm);
  c *= beat;
  // Cars: pairs of lights sliding away and coming on along the wet road.
  float road = smoothstep(0.372, 0.30, uv.y) * smoothstep(0.0, 0.1, uv.y);
  for (int k = 0; k < 3; k++) {
    float fk = float(k), dirn = k == 1 ? -1.0 : 1.0;
    float a = fract(uTime * (0.045 + 0.016 * fk) + fk * 0.37), z = dirn > 0.0 ? 1.0 - a : a;
    vec2 p0 = vec2(0.53 + (k == 1 ? 0.012 : -0.02 - 0.03 * fk), 0.365);
    vec2 p1 = vec2(k == 1 ? 0.92 : 0.24 - 0.2 * fk, 0.12);
    vec2 pos = mix(p0, p1, z * z);
    float sz = mix(0.002, 0.02, z * z);
    vec2 e = (uv - pos) * vec2(2.4, 1.0);
    float lamp = 0.0;
    for (int m = 0; m < 2; m++) lamp += sz * sz / (dot(e - vec2((float(m) - 0.5) * sz * 5.5, 0.0), e - vec2((float(m) - 0.5) * sz * 5.5, 0.0)) + sz * sz * 0.25);
    float streak = sz * 0.6 / (abs(e.x) + sz) * smoothstep(0.0, -0.02, e.y) * smoothstep(-0.16, -0.02, e.y);
    c += (k == 1 ? vec3(1.0, 0.86, 0.66) : vec3(1.0, 0.07, 0.03)) * (lamp * 0.5 + streak * 0.35 * road) * smoothstep(0.0, 0.08, a) * smoothstep(1.0, 0.9, a);
  }
  // Steam and rain in the air between.
  float mist = vn(uv * vec2(5.0, 9.0) + vec2(uTime * 0.03, -uTime * 0.06)) * vn(uv * vec2(11.0, 15.0) - vec2(uTime * 0.05, uTime * 0.09));
  c += vec3(0.06, 0.10, 0.12) * mist * (0.5 + uRain) * smoothstep(0.1, 0.45, uv.y);
  float fall = smoothstep(0.93, 1.0, vn(vec2(uv.x * 190.0 + uv.y * 7.0, uv.y * 5.0 + uTime * 9.0))) * uRain;
  c += vec3(0.10, 0.13, 0.15) * fall * 0.5;
  c += uBurst * smoothstep(0.35, 1.0, uv.y) * (0.25 + 0.4 * vn(uv * 9.0));
  return c;
}
void main() {
  vec3 dir = normalize(vP - cameraPosition);
  vec2 p = vP.xy / ${M.toFixed(1)};
  float t = uTime * (1.0 - uCalm);
  vec3 r = beads(p, 34.0, 0.30 + 0.35 * uRain) * 0.7 + beads(p + 5.3, 62.0, 0.35 + 0.3 * uRain) * 0.4;
  r += runs(p + vec2(0.0, 0.7), t, 9.0) * (0.35 + 0.65 * uRain) + runs(p * 1.02 + 3.1, t * 1.25, 14.0) * (0.15 + 0.7 * uRain);
  float wet = clamp(r.z, 0.0, 1.0);
  // Breath and warmth fog the lower corners of the panes.
  float fog = 0.55 + 0.5 * vn(p * 2.3) + 0.9 * smoothstep(1.35, 0.95, p.y + 40.0 / ${M.toFixed(1)});
  vec3 c = city(dir, -r.xy * 0.05, mix(1.1 + fog * 1.1, 0.0, wet));
  c = pow(c, vec3(1.12)) * 2.1 * uStreet;
  c *= 1.0 - wet * 0.18;
  c += pow(wet, 3.0) * 0.05 * uStreet;
  c += vec3(0.55, 0.65, 0.9) * uFlash * (0.25 + c * 1.6);
  // The room, faintly, in the glass.
  c += vec3(0.020, 0.011, 0.007) * pow(1.0 - abs(dir.z), 2.0);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function Street() {
  const mat = useMemo(() => {
    const c = at(PIC.x - PIC.w / 2, PIC.y, PIC.z - PIC.h / 2);
    return new ShaderMaterial({
      uniforms: { uCity: { value: null as Texture | null }, uRain: { value: 0.4 }, uFlash: { value: 0 }, uCalm: { value: 0 }, uBurst: { value: air.burst }, uPlace: { value: new Vector4(c.x, c.y, 1 / (PIC.w * M), 1 / (PIC.h * M)) }, uDepth: { value: c.z }, ...mixed },
      vertexShader: 'varying vec3 vP; void main() { vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }',
      fragmentShader: FRAG,
    });
  }, []);
  const pane = useMemo(() => {
    const m = new Mesh(new PlaneGeometry(4.3 * M, 1.56 * M), mat);
    m.position.copy(at(0.15, Y + 0.085, 1.71));
    m.renderOrder = -1;
    m.visible = false;
    return m;
  }, [mat]);
  const ready = useRef(false);
  useEffect(() => {
    picture(cityUrl, { aniso: 2 }).then((t) => {
      mat.uniforms.uCity.value = t;
      ready.current = true;
      pane.visible = true;
    });
    return () => {
      pane.geometry.dispose();
      mat.dispose();
    };
  }, [mat, pane]);
  useFrame(() => {
    const u = mat.uniforms;
    u.uRain.value += (Math.min(1, 0.32 + air.storm * 0.9) - u.uRain.value) * 0.02;
    u.uFlash.value = air.flash;
    u.uCalm.value = useGame.getState().settings.reduceMotion ? 1 : 0;
  });
  return <primitive object={pane} />;
}
