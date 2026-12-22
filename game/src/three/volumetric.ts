import { Pass, ShaderPass } from 'postprocessing';
import { Color, HalfFloatType, LinearFilter, Matrix4, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderTarget, type PerspectiveCamera, type Texture, type WebGLRenderer } from 'three';
import { CEIL, CIGAR, FLOOR_Y, GLOWS, lightState, PENDANT_ANGLE, PENDANT_PENUMBRA, PENDANTS, ROOM, TABLE_HALF, TABLE_TOP } from './lighting';

// Volumetric light: the pendants' cones of light through drifting cigar smoke.
//
// For each pixel the view ray is clipped to a box around the table and the lamps and marched in steps.
// At every step the light arriving from each pendant is its cone falloff times its distance falloff
// times its real shadow map (so the board's towers and tokens cast shadow shafts into the smoke), and
// the smoke's density comes from drifting 3D noise plus a plume curling up from a cigar into the light.
// The steps start at an ordered-dither (Bayer) offset per pixel, trading banding for a fine pattern that
// a depth-aware blur then removes. The march runs at reduced resolution and comes back up through a joint
// bilateral upsample that respects depth edges. Along the whole ray, the glow of the neon signs,
// chandeliers and the bar hanging in the haze is added in closed form (the airlight integral of an
// inverse-square source), and the room's thin haze dims what is far away.

export interface VolumetricOptions {
  /** Raymarch steps per pixel. */
  steps?: number;
  /** Resolution of the march relative to the frame (0.5 = half). */
  scale?: number;
  /** Octaves of smoke noise (1–3). */
  octaves?: number;
}

const f = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n));

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}`;

const COMMON = /* glsl */ `
uniform sampler2D tDepth;
uniform mat4 uInvProj;
uniform mat4 uCamWorld;
uniform vec3 uCamPos;
uniform float uNear;
uniform float uFar;
float mpViewZ(float depth) { return -perspectiveDepthToViewZ(depth, uNear, uFar); }
vec3 mpWorldAt(vec2 uv, float depth) {
  vec4 v = uInvProj * vec4(vec3(uv, depth) * 2.0 - 1.0, 1.0);
  return (uCamWorld * vec4(v.xyz / v.w, 1.0)).xyz;
}
vec2 mpBox(vec3 ro, vec3 rd, vec3 bmin, vec3 bmax) {
  vec3 r = vec3(abs(rd.x) < 1e-6 ? 1e-6 : rd.x, abs(rd.y) < 1e-6 ? 1e-6 : rd.y, abs(rd.z) < 1e-6 ? 1e-6 : rd.z);
  vec3 t0 = (bmin - ro) / r;
  vec3 t1 = (bmax - ro) / r;
  vec3 lo = min(t0, t1);
  vec3 hi = max(t0, t1);
  return vec2(max(max(lo.x, lo.y), lo.z), min(min(hi.x, hi.y), hi.z));
}
`;

const MARCH_FRAG = /* glsl */ `
#include <common>
#include <packing>
${COMMON}
uniform vec3 uLightPos[2];
uniform vec3 uLightColor[2];
uniform float uDensity;
uniform float uTime;
uniform float uPhaseG;
uniform vec4 uGlowPos[GLOWS];
uniform vec3 uGlowColor[GLOWS];
uniform float uGlowDensity;
uniform float uHaze;
uniform vec3 uHazeColor;
#ifdef USE_SHADOW0
uniform mat4 uShadowMatrix0;
#ifdef SHADOW_COMPARE0
uniform sampler2DShadow tShadow0;
#else
uniform sampler2D tShadow0;
#endif
#endif
#ifdef USE_SHADOW1
uniform mat4 uShadowMatrix1;
#ifdef SHADOW_COMPARE1
uniform sampler2DShadow tShadow1;
#else
uniform sampler2D tShadow1;
#endif
#endif
varying vec2 vUv;

const vec3 CONE_MIN = vec3(${f(-TABLE_HALF - 6)}, ${f(TABLE_TOP)}, ${f(-TABLE_HALF + 2)});
const vec3 CONE_MAX = vec3(${f(TABLE_HALF + 6)}, ${f(PENDANTS[0].y + 1)}, ${f(TABLE_HALF - 2)});
const vec3 ROOM_MIN = vec3(${f(-ROOM)}, ${f(FLOOR_Y)}, ${f(-ROOM)});
const vec3 ROOM_MAX = vec3(${f(ROOM)}, ${f(CEIL)}, ${f(ROOM)});
const float CONE_COS = ${Math.cos(PENDANT_ANGLE).toFixed(5)};
const float PENUMBRA_COS = ${Math.cos(PENDANT_ANGLE * (1 - PENDANT_PENUMBRA)).toFixed(5)};
const vec3 CIGAR = vec3(${f(CIGAR.x)}, ${f(CIGAR.y)}, ${f(CIGAR.z)});

// A 4 x 4 ordered (Bayer) dither: each pixel of a tile starts its march at a different fraction of a step.
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }

float hash3(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float vnoise(vec3 x) {
  vec3 i = floor(x);
  vec3 u = fract(x);
  u = u * u * (3.0 - 2.0 * u);
  return mix(
    mix(mix(hash3(i), hash3(i + vec3(1.0, 0.0, 0.0)), u.x), mix(hash3(i + vec3(0.0, 1.0, 0.0)), hash3(i + vec3(1.0, 1.0, 0.0)), u.x), u.y),
    mix(mix(hash3(i + vec3(0.0, 0.0, 1.0)), hash3(i + vec3(1.0, 0.0, 1.0)), u.x), mix(hash3(i + vec3(0.0, 1.0, 1.0)), hash3(i + vec3(1.0, 1.0, 1.0)), u.x), u.y),
    u.z);
}

// Cigar smoke: layered, drifting noise, thin just above the felt (the board stays crisp) and pooling
// higher up under the lamps, plus a plume that curls up from the ashtray and leans into the warm light.
float smokeDensity(vec3 p) {
  float t = uTime;
  vec3 q = p * 0.085 + vec3(t * 0.045, -t * 0.03, t * 0.025);
  float n = vnoise(q) * 0.62;
#if OCTAVES > 1
  n += vnoise(q * 2.27 + vec3(t * 0.06, t * 0.035, -t * 0.02)) * 0.26;
#endif
#if OCTAVES > 2
  n += vnoise(q * 5.13 - vec3(-t * 0.03, t * 0.09, t * 0.05)) * 0.12;
#endif
  float layer = smoothstep(${f(TABLE_TOP + 2)}, ${f(TABLE_TOP + 11)}, p.y);
  float wisps = smoothstep(0.32, 0.86, n);
  // Thin again at face height, so the player across the table is never veiled.
  float face = smoothstep(10.0, 16.0, p.y) * (1.0 - smoothstep(31.0, 36.0, p.y));
  float d = layer * (0.18 + 1.6 * wisps) * (1.0 - 0.88 * face);
  float h = p.y - CIGAR.y;
  if (h > 0.0 && h < 30.0) {
    float lean = smoothstep(0.0, 26.0, h) * 0.55;
    vec2 axis = mix(CIGAR.xz, vec2(${f(PENDANTS[1].x)}, ${f(PENDANTS[1].z)}), lean);
    axis += vec2(sin(h * 0.42 + t * 0.9), cos(h * 0.37 + t * 0.7)) * (0.15 + h * 0.06);
    float r = 0.25 + h * 0.11;
    vec2 dv = p.xz - axis;
    float plume = exp(-dot(dv, dv) / (r * r)) * (1.0 - smoothstep(8.0, 30.0, h)) * smoothstep(0.0, 0.6, h);
    d += plume * (1.1 + 1.3 * n) * (0.65 + 0.35 * sin(h * 0.8 - t * 2.3)) * (1.0 - 0.7 * face);
  }
  return d;
}

float pendantShadow0(vec3 p) {
#ifdef USE_SHADOW0
  vec4 c = uShadowMatrix0 * vec4(p, 1.0);
  c.xyz /= c.w;
  if (c.x <= 0.0 || c.x >= 1.0 || c.y <= 0.0 || c.y >= 1.0 || c.z <= 0.0 || c.z >= 1.0) return 1.0;
#ifdef SHADOW_COMPARE0
  return texture(tShadow0, vec3(c.xy, c.z - 0.0004));
#else
  return step(c.z - 0.0004, texture2D(tShadow0, c.xy).r);
#endif
#else
  return 1.0;
#endif
}
float pendantShadow1(vec3 p) {
#ifdef USE_SHADOW1
  vec4 c = uShadowMatrix1 * vec4(p, 1.0);
  c.xyz /= c.w;
  if (c.x <= 0.0 || c.x >= 1.0 || c.y <= 0.0 || c.y >= 1.0 || c.z <= 0.0 || c.z >= 1.0) return 1.0;
#ifdef SHADOW_COMPARE1
  return texture(tShadow1, vec3(c.xy, c.z - 0.0004));
#else
  return step(c.z - 0.0004, texture2D(tShadow1, c.xy).r);
#endif
#else
  return 1.0;
#endif
}

float henyeyGreenstein(float c, float g) {
  float g2 = g * g;
  return (1.0 - g2) / pow(max(1.0 + g2 - 2.0 * g * c, 1e-4), 1.5);
}

// Light from one pendant reaching p, scattered toward the eye.
vec3 pendantLight(vec3 p, vec3 rd, vec3 lp, vec3 color, float shadow) {
  vec3 v = p - lp;
  float d2 = max(dot(v, v), 4.0);
  vec3 l = v * inversesqrt(d2);
  float cone = smoothstep(CONE_COS, PENUMBRA_COS, -l.y);
  if (cone <= 0.0) return vec3(0.0);
  float phase = mix(henyeyGreenstein(dot(rd, l), uPhaseG), 1.0, 0.3);
  return color * (cone * shadow * phase * 729.0 / d2);
}

// Closed-form glow of a soft inverse-square source along a ray segment (the airlight integral).
float airlight(vec3 ro, vec3 rd, float ta, float tb, vec3 c, float r) {
  vec3 v = c - ro;
  float t0 = dot(v, rd);
  float h2 = max(dot(v, v) - t0 * t0, 0.0);
  float s = sqrt(r * r + h2);
  return r * r / s * (atan((tb - t0) / s) - atan((ta - t0) / s));
}

void main() {
  float depth = texture2D(tDepth, vUv).r;
  vec3 world = mpWorldAt(vUv, depth);
  vec3 ro = uCamPos;
  vec3 rd = world - ro;
  float dist = max(length(rd), 1e-4);
  rd /= dist;
  if (depth > 0.99999) dist = 1e5;

  vec2 rb = mpBox(ro, rd, ROOM_MIN, ROOM_MAX);
  float r0 = max(rb.x, 0.0);
  float r1 = min(rb.y, dist);
  float roomLen = max(r1 - r0, 0.0);

  // The pendants' cones, marched.
  vec3 cones = vec3(0.0);
  float Tc = 1.0;
  vec2 cb = mpBox(ro, rd, CONE_MIN, CONE_MAX);
  float c0 = max(cb.x, 0.0);
  float c1 = min(cb.y, dist);
  if (c1 > c0) {
    float dt = (c1 - c0) / float(STEPS);
    float t = c0 + dt * bayer4(gl_FragCoord.xy);
    for (int i = 0; i < STEPS; i++) {
      vec3 p = ro + rd * t;
      float sigma = smokeDensity(p) * uDensity;
      if (sigma > 1e-5) {
        vec3 li = pendantLight(p, rd, uLightPos[0], uLightColor[0], 1.0);
        if (li.r + li.g + li.b > 1e-4) li *= pendantShadow0(p);
        vec3 l2 = pendantLight(p, rd, uLightPos[1], uLightColor[1], 1.0);
        if (l2.r + l2.g + l2.b > 1e-4) l2 *= pendantShadow1(p);
        float stepT = exp(-sigma * dt * 0.6);
        cones += Tc * (li + l2) * sigma * dt;
        Tc *= stepT;
      }
      t += dt;
    }
  }

  // Neon, chandeliers and the bar glowing in the haze, and the haze itself.
  vec3 glow = vec3(0.0);
  if (roomLen > 0.0) {
    for (int i = 0; i < GLOWS; i++) {
      glow += uGlowColor[i] * airlight(ro, rd, r0, r1, uGlowPos[i].xyz, uGlowPos[i].w);
    }
  }
  float Th = exp(-uHaze * roomLen);
  vec3 scatter = cones * mix(1.0, Th, 0.5) + glow * uGlowDensity + uHazeColor * (1.0 - Th);
  float T = Tc * Th;
  scatter = clamp(scatter, 0.0, 64.0);
  if (any(isnan(scatter)) || isnan(T)) {
    scatter = vec3(0.0);
    T = 1.0;
  }
  gl_FragColor = vec4(scatter, T);
}`;

const BLUR_FRAG = /* glsl */ `
#include <common>
#include <packing>
uniform sampler2D tInput;
uniform sampler2D tDepth;
uniform vec2 uStep;
uniform float uNear;
uniform float uFar;
varying vec2 vUv;
float mpViewZ(float depth) { return -perspectiveDepthToViewZ(depth, uNear, uFar); }
void main() {
  float zc = mpViewZ(texture2D(tDepth, vUv).r);
  float tol = 0.04 * zc + 0.4;
  vec4 sum = vec4(0.0);
  float wsum = 0.0;
  for (int i = -4; i <= 4; i++) {
    vec2 uv = vUv + uStep * float(i);
    float x = float(i);
    float w = exp(-x * x / 10.0);
    float z = mpViewZ(texture2D(tDepth, uv).r);
    w *= exp(-abs(z - zc) / tol);
    sum += texture2D(tInput, uv) * w;
    wsum += w;
  }
  gl_FragColor = sum / max(wsum, 1e-5);
}`;

const COMPOSITE_FRAG = /* glsl */ `
#include <common>
#include <packing>
${COMMON}
uniform sampler2D inputBuffer;
uniform sampler2D tVolume;
uniform vec2 uVolSize;
uniform float uUpsample;
varying vec2 vUv;

// Joint bilateral upsample: of the four low-resolution texels around this pixel, trust those whose
// depth matches this pixel's, so a beam never bleeds across the silhouette of a building or a lamp.
vec4 upsample(vec2 uv, float zc) {
  vec2 p = uv * uVolSize - 0.5;
  vec2 fr = fract(p);
  vec2 base = (floor(p) + 0.5) / uVolSize;
  vec2 o = 1.0 / uVolSize;
  vec4 acc = vec4(0.0);
  float wsum = 0.0;
  float tol = 0.03 * zc + 0.25;
  for (int j = 0; j < 2; j++) {
    for (int i = 0; i < 2; i++) {
      vec2 s = base + vec2(float(i), float(j)) * o;
      float bw = (i == 0 ? 1.0 - fr.x : fr.x) * (j == 0 ? 1.0 - fr.y : fr.y);
      float z = mpViewZ(texture2D(tDepth, s).r);
      float w = bw * exp(-abs(z - zc) / tol) + 1e-4 * bw;
      acc += texture2D(tVolume, s) * w;
      wsum += w;
    }
  }
  return acc / max(wsum, 1e-5);
}

void main() {
  vec4 color = texture2D(inputBuffer, vUv);
  float depth = texture2D(tDepth, vUv).r;
  vec4 vol = uUpsample > 0.5 ? upsample(vUv, mpViewZ(depth)) : texture2D(tVolume, vUv);
  vec3 col = color.rgb * clamp(vol.a, 0.0, 1.0) + max(vol.rgb, 0.0);
  if (any(isnan(col))) col = color.rgb;
  gl_FragColor = vec4(col, color.a);
  #include <colorspace_fragment>
}`;

const tmpColor = new Color();

export class VolumetricLightPass extends Pass {
  private cam: PerspectiveCamera;
  private scale: number;
  private rtA: WebGLRenderTarget;
  private rtB: WebGLRenderTarget;
  private marchMat: ShaderMaterial;
  private blurMat: ShaderMaterial;
  private compMat: ShaderMaterial;
  private march: ShaderPass;
  private blur: ShaderPass;
  private composite: ShaderPass;
  private shadowKeys = ['', ''];

  constructor(camera: PerspectiveCamera, { steps = 32, scale = 0.5, octaves = 2 }: VolumetricOptions = {}) {
    super('VolumetricLightPass');
    this.needsDepthTexture = true;
    this.cam = camera;
    this.scale = scale;
    const rt = () =>
      new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false });
    this.rtA = rt();
    this.rtB = rt();
    this.rtA.texture.name = 'Volumetric.A';
    this.rtB.texture.name = 'Volumetric.B';
    const shared = {
      tDepth: { value: null as Texture | null },
      uInvProj: { value: new Matrix4() },
      uCamWorld: { value: new Matrix4() },
      uCamPos: { value: new Vector3() },
      uNear: { value: 0.5 },
      uFar: { value: 1400 },
    };
    this.marchMat = new ShaderMaterial({
      name: 'VolumetricMarch',
      vertexShader: VERT,
      fragmentShader: MARCH_FRAG,
      defines: { STEPS: steps, OCTAVES: octaves, GLOWS: GLOWS.length },
      depthWrite: false,
      depthTest: false,
      uniforms: {
        ...shared,
        uLightPos: { value: PENDANTS.map((p) => new Vector3(p.x, p.y, p.z)) },
        uLightColor: { value: PENDANTS.map(() => new Color()) },
        uDensity: { value: 0.005 },
        uTime: { value: 0 },
        uPhaseG: { value: 0.5 },
        uGlowPos: { value: GLOWS.map((g) => new Vector4(g.x, g.y, g.z, g.radius)) },
        uGlowColor: { value: GLOWS.map(() => new Color()) },
        uGlowDensity: { value: 0.0006 },
        uHaze: { value: 0.0009 },
        uHazeColor: { value: new Color('#2a1c24') },
        uShadowMatrix0: { value: new Matrix4() },
        uShadowMatrix1: { value: new Matrix4() },
        tShadow0: { value: null as Texture | null },
        tShadow1: { value: null as Texture | null },
      },
    });
    this.blurMat = new ShaderMaterial({
      name: 'VolumetricBlur',
      vertexShader: VERT,
      fragmentShader: BLUR_FRAG,
      depthWrite: false,
      depthTest: false,
      uniforms: { tInput: { value: null as Texture | null }, tDepth: shared.tDepth, uStep: { value: new Vector2() }, uNear: shared.uNear, uFar: shared.uFar },
    });
    this.compMat = new ShaderMaterial({
      name: 'VolumetricComposite',
      vertexShader: VERT,
      fragmentShader: COMPOSITE_FRAG,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        ...shared,
        inputBuffer: { value: null as Texture | null },
        tVolume: { value: this.rtA.texture },
        uVolSize: { value: new Vector2(1, 1) },
        uUpsample: { value: scale < 1 ? 1 : 0 },
      },
    });
    this.march = new ShaderPass(this.marchMat);
    this.blur = new ShaderPass(this.blurMat, 'tInput');
    this.composite = new ShaderPass(this.compMat, 'inputBuffer');
  }

  set mainCamera(value: PerspectiveCamera) {
    this.cam = value;
  }

  override setDepthTexture(depthTexture: Texture) {
    this.marchMat.uniforms.tDepth.value = depthTexture;
  }

  override setSize(width: number, height: number) {
    const w = Math.max(1, Math.round(width * this.scale));
    const h = Math.max(1, Math.round(height * this.scale));
    this.rtA.setSize(w, h);
    this.rtB.setSize(w, h);
    (this.compMat.uniforms.uVolSize.value as Vector2).set(w, h);
  }

  /** Binds each pendant's shadow map (once it has one), switching the sampler type to match. */
  private bindShadows() {
    const u = this.marchMat.uniforms;
    const d = this.marchMat.defines as Record<string, unknown>;
    let changed = false;
    for (let i = 0; i < 2; i++) {
      const light = lightState.pendants[i];
      const tex = light?.castShadow ? light.shadow.map?.depthTexture ?? null : null;
      const key = tex ? (tex.compareFunction !== null ? 'compare' : 'depth') : '';
      if (key !== this.shadowKeys[i]) {
        this.shadowKeys[i] = key;
        delete d[`USE_SHADOW${i}`];
        delete d[`SHADOW_COMPARE${i}`];
        if (key) d[`USE_SHADOW${i}`] = '';
        if (key === 'compare') d[`SHADOW_COMPARE${i}`] = '';
        changed = true;
      }
      u[`tShadow${i}`].value = tex;
      if (tex && light) (u[`uShadowMatrix${i}`].value as Matrix4).copy(light.shadow.matrix);
    }
    if (changed) this.marchMat.needsUpdate = true;
  }

  override render(renderer: WebGLRenderer, inputBuffer: WebGLRenderTarget | null, outputBuffer: WebGLRenderTarget | null) {
    const cam = this.cam;
    const mu = this.marchMat.uniforms;
    (mu.uInvProj.value as Matrix4).copy(cam.projectionMatrixInverse);
    (mu.uCamWorld.value as Matrix4).copy(cam.matrixWorld);
    (mu.uCamPos.value as Vector3).setFromMatrixPosition(cam.matrixWorld);
    mu.uNear.value = cam.near;
    mu.uFar.value = cam.far;
    mu.uTime.value = lightState.time;
    this.bindShadows();

    // The beams follow the pendants: their colour, their power and, in a bear market, their flicker.
    const colors = mu.uLightColor.value as Color[];
    for (let i = 0; i < colors.length; i++) {
      const light = lightState.pendants[i];
      colors[i].copy(lightState.pendantColor).multiplyScalar(light ? light.intensity / 2000 : 0);
    }
    const glowColors = mu.uGlowColor.value as Color[];
    GLOWS.forEach((g, i) => {
      const power = i < 4 ? lightState.neonPower : lightState.glowPower;
      glowColors[i].copy(tmpColor.set(g.color)).multiplyScalar(g.power * power);
    });
    const m = lightState.mood;
    (mu.uHazeColor.value as Color).setRGB(0.05 + 0.03 * m, 0.035 + 0.015 * m, 0.05 - 0.01 * m);

    this.march.render(renderer, null, this.rtA);
    const bu = this.blurMat.uniforms;
    bu.uStep.value.set(1 / this.rtA.width, 0);
    this.blur.render(renderer, this.rtA, this.rtB);
    bu.uStep.value.set(0, 1 / this.rtA.height);
    this.blur.render(renderer, this.rtB, this.rtA);

    this.compMat.uniforms.tVolume.value = this.rtA.texture;
    this.composite.renderToScreen = this.renderToScreen;
    this.composite.render(renderer, inputBuffer, outputBuffer);
  }

  override dispose() {
    this.rtA.dispose();
    this.rtB.dispose();
    this.march.dispose();
    this.blur.dispose();
    this.composite.dispose();
    super.dispose();
  }
}
