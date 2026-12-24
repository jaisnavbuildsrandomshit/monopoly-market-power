import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry } from 'three';
import { useGame } from '../../store/gameStore';
import { CEL } from '../ink/cel';
import { INKED } from '../ink/inked';
import { cityRows } from './city';
import { weather } from './weather';

// Everything outside the windows, painted on the inside of one big ball: the sky in flat bands, a moon you can
// nearly touch, clouds, three rows of towers drifting past, searchlights, and whatever the market brings:
// rain and lightning in a slump, fireworks when somebody has something to celebrate. One draw.

const FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uStorm;
uniform float uFlash;
uniform float uBolt;
uniform vec4 uBurst[4];
uniform sampler2D tFar;
uniform sampler2D tMid;
uniform sampler2D tNear;
uniform float uInked;
varying vec3 vDir;
${CEL}
const float TAU = 6.2831853;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
/** Tops of a bank of cloud: round shoulders with sharp valleys between them. */
float bank(float x) {
  return 0.52 * abs(sin(x)) + 0.30 * abs(sin(x * 2.17 + 1.3)) + 0.18 * abs(sin(x * 4.9 + 2.1));
}
float wrapA(float a) { return fract(a + 0.5) - 0.5; }
vec3 hue(float h) { return clamp(abs(fract(h + vec3(0.0, 0.667, 0.333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }
/** One row of towers: \`k\` strips to a full turn. The gradient is handed in, or there would be a seam astern. */
vec4 row(sampler2D t, float turn, float shift, float k, vec2 grad, float el, float lo, float hi) {
  float v = (el - lo) / (hi - lo);
  vec4 c = textureGrad(t, vec2(turn * k + shift, max(v, 0.004)), vec2(grad.x * k, dFdx(v)), vec2(grad.y * k, dFdy(v)));
  return v > 1.0 ? vec4(0.0) : c;
}

void main() {
  vec3 d = normalize(vDir);
  float turn = atan(d.x, -d.z) / TAU; // 0 over the bow
  float el = asin(clamp(d.y, -1.0, 1.0));
  vec2 grad = vec2(dFdx(turn), dFdy(turn));
  float aft = fract(turn);
  vec2 gradAft = vec2(dFdx(aft), dFdy(aft));
  if (abs(grad.x) + abs(grad.y) > 0.2) grad = gradAft;
  float s = uStorm;

  // The sky: bands of flat colour whose borders break up into dots.
  vec3 night = vec3(0.008, 0.014, 0.075);
  vec3 indigo = vec3(0.022, 0.030, 0.190);
  vec3 violet = vec3(0.082, 0.038, 0.300);
  vec3 plum = vec3(0.300, 0.045, 0.300);
  vec3 rose = vec3(0.780, 0.095, 0.190);
  vec3 gold = vec3(1.000, 0.330, 0.110);
  night = mix(night, vec3(0.012, 0.022, 0.036), s);
  indigo = mix(indigo, vec3(0.026, 0.050, 0.068), s);
  violet = mix(violet, vec3(0.055, 0.100, 0.115), s);
  plum = mix(plum, vec3(0.110, 0.190, 0.180), s);
  rose = mix(rose, vec3(0.210, 0.310, 0.240), s);
  gold = mix(gold, vec3(0.420, 0.480, 0.270), s);
  float e = el + 0.012 * sin(turn * TAU * 3.0);
  vec3 col = gold;
  col = mix(col, rose, mpTone(e, 0.012, 0.030));
  col = mix(col, plum, mpTone(e, 0.070, 0.045));
  col = mix(col, violet, mpTone(e, 0.150, 0.060));
  col = mix(col, indigo, mpTone(e, 0.270, 0.080));
  col = mix(col, night, mpTone(e, 0.480, 0.120));

  // Stars: small four-pointed ones, gone in bad weather.
  if (el > 0.08) {
    vec2 q = vec2(turn * 90.0, el * 15.0);
    vec2 c = floor(q);
    float h = hash(c);
    vec2 f = fract(q) - 0.5 - (vec2(hash(c + 3.1), hash(c + 7.7)) - 0.5) * 0.6;
    f = abs(f);
    float star = step(0.86, h) * (1.0 - smoothstep(0.0, 0.020, f.x * f.y * 9.0 + max(f.x, f.y) * 0.10));
    col += vec3(1.0, 0.92, 0.72) * star * (0.55 + 0.45 * sin(uTime * (1.0 + h * 2.0) + h * 40.0)) * (1.0 - s) * smoothstep(0.08, 0.2, el);
  }

  // The moon, low over the bow.
  {
    vec2 m = vec2(turn * TAU * cos(el), el - 0.050);
    float r = length(m);
    float R = 0.205;
    float aa = fwidth(r) + 1e-5;
    float glow = mpTone(R * 1.62 - r, 0.0, 0.10) * 0.22 + mpTone(R * 1.24 - r, 0.0, 0.05) * 0.26;
    col = mix(col, mix(vec3(1.0, 0.42, 0.26), vec3(0.50, 0.62, 0.40), s), glow * (1.0 - 0.6 * s));
    vec3 face = mix(vec3(1.0, 0.86, 0.52), vec3(0.62, 0.70, 0.50), s);
    float seas = 0.0;
    seas = max(seas, 1.0 - smoothstep(0.044, 0.047, length(m - vec2(-0.070, 0.070))));
    seas = max(seas, 1.0 - smoothstep(0.027, 0.030, length(m - vec2(0.030, 0.105))));
    seas = max(seas, 1.0 - smoothstep(0.052, 0.055, length((m - vec2(0.085, 0.025)) * vec2(1.0, 1.35))));
    seas = max(seas, 1.0 - smoothstep(0.018, 0.021, length(m - vec2(-0.015, 0.030))));
    seas = max(seas, 1.0 - smoothstep(0.033, 0.036, length(m - vec2(-0.110, -0.030))));
    face = mix(face, face * vec3(0.93, 0.76, 0.62), seas);
    face = mix(face, face * vec3(0.96, 0.70, 0.56), mpTone(dot(m, vec2(0.76, -0.65)), 0.085, 0.09));
    col = mix(col, face * 1.12, 1.0 - smoothstep(R - aa, R + aa, r));
  }

  // Searchlights from the streets.
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float at = wrapA(turn - (fi * 0.27 - 0.13));
    float lean = sin(uTime * (0.13 + fi * 0.05) + fi * 2.4) * 0.55;
    float x = at * TAU - (el + 0.2) * lean;
    float w = 0.006 + (el + 0.2) * 0.055;
    col += vec3(1.0, 0.80, 0.52) * 0.13 * (1.0 - smoothstep(w - 0.004, w, abs(x))) * step(-0.2, el) * (1.0 - smoothstep(0.25, 0.75, el)) * (1.0 - 0.5 * s);
  }

  // High cloud: flat bottoms, round tops with a lit edge.
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    float x = turn * TAU * (3.0 + fi * 2.0) + uTime * (0.012 + 0.010 * fi) + fi * 9.0;
    float base = 0.150 - fi * 0.085 - 0.05 * s;
    float cover = smoothstep(0.35 - 0.6 * s, 0.75 - 0.6 * s, 0.5 + 0.5 * sin(x * 0.37 + fi * 4.0));
    float top = base + bank(x * 1.6) * (0.075 + 0.07 * s) * cover - 0.012;
    float aa = fwidth(el) + 1e-5;
    float in_ = smoothstep(base - aa, base + aa, el) * (1.0 - smoothstep(top - aa, top + aa, el)) * step(0.02, cover);
    vec3 body = mix(mix(vec3(0.42, 0.10, 0.40), vec3(0.95, 0.24, 0.26), fi), vec3(0.055, 0.080, 0.090), s);
    vec3 lit = mix(mix(vec3(0.95, 0.35, 0.42), vec3(1.0, 0.62, 0.34), fi), vec3(0.23, 0.31, 0.29), s);
    float rim = smoothstep(top - 0.020 - 0.012 * s, top - 0.014 - 0.012 * s, el);
    col = mix(col, mix(body, lit, max(rim, 0.35 * mpTone(el - base, 0.030, 0.03))) + uFlash * vec3(0.5, 0.55, 0.7), in_);
  }

  // Lightning.
  if (uFlash > 0.01) {
    float x = wrapA(turn - uBolt) * TAU;
    float n = floor(el * 26.0);
    float f = fract(el * 26.0);
    float jag = mix(hash(vec2(n, floor(uBolt * 991.0))), hash(vec2(n + 1.0, floor(uBolt * 991.0))), f) - 0.5;
    float bolt = 1.0 - smoothstep(0.003, 0.0055, abs(x - jag * 0.10));
    col = mix(col, vec3(0.62, 0.74, 0.95), uFlash * 0.55);
    col = mix(col, vec3(2.4, 2.5, 2.8), bolt * step(0.25, uFlash) * step(el, 0.42));
  }

  // Fireworks burst behind the nearer towers.
  for (int i = 0; i < 4; i++) {
    float t = uBurst[i].z;
    if (t > 2.4) continue;
    vec2 p = vec2(wrapA(turn - uBurst[i].x) * TAU * cos(el), el - uBurst[i].y + t * t * 0.010);
    float r = length(p);
    float R = 0.115 * (1.0 - exp(-t * 3.2));
    float a = atan(p.y, p.x) / TAU * 18.0;
    float ray = abs(fract(a) - 0.5);
    float len = smoothstep(R * 0.42, R * 0.50, r) * (1.0 - smoothstep(R * 0.985, R, r));
    float line = 1.0 - smoothstep(0.10, 0.16, ray * (r / max(R, 1e-3)));
    float tip = 1.0 - smoothstep(0.006, 0.0085, length(vec2(r - R, (fract(a) - 0.5) / 18.0 * TAU * r)));
    vec3 c = mix(vec3(1.0), hue(uBurst[i].w), 0.72);
    col = mix(col, c * 1.9, max(len * line, tip) * (1.0 - smoothstep(1.3, 2.2, t)));
  }

  // The city, far to near.
  float drift = uTime * 0.0011;
  vec4 a = row(tFar, turn, drift * 4.0, 4.0, grad, el, -0.150, 0.100);
  vec4 b = row(tMid, turn, drift * 9.0 + 0.31, 4.0, grad, el, -0.240, 0.125);
  vec4 c = row(tNear, turn, drift * 15.0 + 0.72, 3.0, grad, el, -0.420, 0.190);
  vec3 wet = vec3(0.62, 0.80, 0.80);
  vec3 lightA = a.rgb * mix(vec3(1.0), wet * 0.8, s);
  vec3 lightB = b.rgb * mix(vec3(1.0), wet * 0.75, s);
  vec3 lightC = c.rgb * mix(vec3(1.0), wet * 0.70, s);
  // Lit windows shine; walls do not.
  lightA *= 1.0 + 0.4 * smoothstep(0.30, 0.55, max(a.r, a.g));
  lightB *= 1.0 + 0.6 * smoothstep(0.35, 0.60, max(b.r, b.g));
  lightC *= 1.0 + 0.7 * smoothstep(0.35, 0.60, max(c.r, c.g));
  col = mix(col, lightA + uFlash * 0.25, smoothstep(0.35, 0.65, a.a));
  // Haze lies between the rows, brightest at street level.
  vec3 haze = mix(vec3(0.62, 0.10, 0.28), vec3(0.16, 0.24, 0.22), s);
  col = mix(col, haze, 0.55 * mpTone(-el, 0.055, 0.050) * smoothstep(0.35, 0.65, a.a));
  col = mix(col, lightB + uFlash * 0.15, smoothstep(0.35, 0.65, b.a));
  col = mix(col, haze * 0.7, 0.50 * mpTone(-el, 0.120, 0.070) * smoothstep(0.35, 0.65, b.a));
  col = mix(col, lightC + uFlash * 0.08, smoothstep(0.35, 0.65, c.a));

  // Low cloud drifting under the windows, between the ship and the streets.
  {
    float x = turn * TAU * 4.0 + uTime * 0.045;
    float top = -0.228 + bank(x) * 0.060 + 0.030 * sin(x * 0.31) + 0.05 * s;
    float aa = fwidth(el) + 1e-5;
    vec3 body = mix(vec3(0.24, 0.10, 0.36), vec3(0.070, 0.100, 0.105), s);
    vec3 lit = mix(vec3(0.62, 0.24, 0.52), vec3(0.20, 0.28, 0.26), s);
    float in_ = 1.0 - smoothstep(top - aa, top + aa, el);
    col = mix(col, mix(body, lit, smoothstep(top - 0.018, top - 0.012, el)) + uFlash * 0.3, in_);
  }

  // Rain: slanted strokes in two sheets.
  if (s > 0.02) {
    for (int i = 0; i < 2; i++) {
      float fi = float(i);
      vec2 q = vec2(turn * (150.0 - 55.0 * fi) + el * (4.0 + 2.0 * fi), el * (3.4 - fi) + uTime * (2.6 - 0.7 * fi));
      vec2 k = floor(q);
      float h = hash(k + fi * 17.0);
      float x = abs(fract(q.x) - 0.2 - 0.6 * h);
      float y = fract(q.y + h * 7.0);
      float w = fwidth(q.x) * (0.6 + 0.5 * fi);
      col += vec3(0.42, 0.55, 0.60) * s * step(0.42, h) * (1.0 - smoothstep(w, w * 2.0, x)) * step(y, 0.30) * 0.8;
    }
  }
  gl_FragColor = vec4(col, 1.0 - uInked);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function Sky() {
  const small = useGame((s) => s.settings.quality === 'low');
  const { mesh, mat } = useMemo(() => {
    const mat = new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uStorm: { value: 0 },
        uFlash: { value: 0 },
        uBolt: { value: 0 },
        uBurst: { value: weather.bursts },
        tFar: { value: null },
        tMid: { value: null },
        tNear: { value: null },
        uInked: INKED,
      },
      vertexShader: 'varying vec3 vDir;\nvoid main() {\n  vDir = position;\n  gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;\n}',
      fragmentShader: FRAGMENT,
    });
    const mesh = new Mesh(new SphereGeometry(10, 24, 16), mat);
    mesh.frustumCulled = false;
    // Drawn after everything solid, so only what shows through the windows is ever painted.
    mesh.renderOrder = 20;
    return { mesh, mat };
  }, []);
  useEffect(() => {
    const [far, mid, near] = cityRows(small ? 0.5 : 1);
    mat.uniforms.tFar.value = far;
    mat.uniforms.tMid.value = mid;
    mat.uniforms.tNear.value = near;
  }, [mat, small]);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      mat.dispose();
    },
    [mesh, mat],
  );
  useFrame((_, dt) => {
    const { reduceMotion } = useGame.getState().settings;
    const step = Math.min(dt, 0.1);
    mat.uniforms.uTime.value += reduceMotion ? step * 0.15 : step;
    mat.uniforms.uStorm.value = weather.storm;
    mat.uniforms.uFlash.value = reduceMotion ? weather.flash * 0.15 : weather.flash;
    mat.uniforms.uBolt.value = weather.boltAt;
    for (const b of weather.bursts) b.z += step;
  });
  return <primitive object={mesh} />;
}

/** The colour of the light that falls in through the windows. */
export const moonlight = (storm: number, out: Color) => out.setRGB(0.42 - 0.24 * storm, 0.34 - 0.02 * storm, 0.95 - 0.55 * storm);
