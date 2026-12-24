import { Color, DoubleSide, MeshBasicMaterial, type MeshBasicMaterialParameters, type Object3D, type Texture, Vector3, Vector4 } from 'three';
import { CEL } from '../ink/cel';
import { INKED, inkOut } from '../ink/inked';

// Paint for the people. They are drawn, not lit: every surface knows its own flat colour, the colour of its
// shadow and where its highlight sits, and one lamp per person decides which is which. No scene lights are
// evaluated, so a person costs about as much as a poster of them.
//
//   skin    two tones with a dotted border, warm in the shade; the head is shaded like a simpler shape than
//           it is, so a face stays a face instead of a map of bumps
//   hair    a flat colour, a deep one, and a comb-edged ring of light across the strands
//   cloth   flat, with a cool shadow; satin and leather get a hard gleam, velvet a pale edge, suits their stripes
//   metal   the bands a comic gives to gold: dark, mid, light, white
//
// All of them share a dithered fade and a clipping plane (a hat hides the hair above its brim).

/** Values shared by every material of one character. */
export interface Shared {
  /** 0 invisible … 1 solid (screen-door dither, so no sorting is needed). */
  uFade: { value: number };
  /** A plane in the bind pose; hair on its positive side is hidden. A zero normal is off. */
  uCover: { value: Vector4 };
  /** For the viewer's own arms: whatever lies this near (w) to either shoulder (xyz, x ≥ 0) is not drawn. */
  uCut: { value: Vector4 };
  /** The crease of the lap in the bind pose, and its size: no light from behind gets in there, also not once they stand up. */
  uHip: { value: Vector4 };
  /** Turns stored vertex positions back into bind-pose positions: xyz offset, w scale. */
  uUnpack: { value: Vector4 };
  /** The lamp this person is drawn by: a world position (xyz) and how bright it is (w, 1 is normal). */
  uKeyAt: { value: Vector4 };
  uKeyColor: { value: Color };
  /** The edge light from the other side: colour (rgb) and strength (a, 1 is normal). */
  uRim: { value: Vector4 };
  /** The middle of the head in the bind pose (xyz) and where the neck begins (w). */
  uHead: { value: Vector4 };
  /** The eyes from there (up, forward) and their distance apart. */
  uHead2: { value: Vector3 };
}

export const newShared = (): Shared => ({
  uFade: { value: 1 },
  uCover: { value: new Vector4(0, 0, 0, 0) },
  uCut: { value: new Vector4(0, 0, 0, 0) },
  uHip: { value: new Vector4(0, 0, 0, 0) },
  uUnpack: { value: new Vector4(0, 0, 0, 1) },
  uKeyAt: { value: new Vector4(-30, 90, 60, 1) },
  uKeyColor: { value: new Color('#fff1dc') },
  uRim: { value: new Vector4(1, 0.2, 0.5, 0.8) },
  uHead: { value: new Vector4(0, 0, 0, 1e6) },
  uHead2: { value: new Vector3(0, 0, 1) },
});

/** Where a person's lamp stands, seen from their head: over the right shoulder of whoever sits opposite. */
const KEY_FROM = new Vector3(-17, 21, -27);
const lampAt = new Vector3();
/** Lights one person. `root` is what they sit in (they face its −z), `head` where their head is. */
export function lightPerson(shared: Shared, root: Object3D, head: Vector3, strength = 1) {
  lampAt.copy(KEY_FROM).transformDirection(root.matrixWorld).multiplyScalar(KEY_FROM.length()).add(head);
  shared.uKeyAt.value.set(lampAt.x, lampAt.y, lampAt.z, strength);
}

const VARYINGS = /* glsl */ `
varying vec3 vBind;
varying vec3 vInkN;
varying vec3 vInkP;
`;
const FRAG_PARS = /* glsl */ `
uniform float uFade;
uniform vec4 uCover;
uniform vec4 uCut;
uniform vec4 uHip;
uniform vec4 uKeyAt;
uniform vec3 uKeyColor;
uniform vec4 uRim;
uniform vec4 uHead;
uniform vec3 uHead2;
uniform float uInked;
${VARYINGS}
${CEL}
float mpDither(vec2 p) {
  // Interleaved gradient noise: an even screen-door pattern.
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}
`;
const FADE_MAIN = /* glsl */ `
if (uFade < 0.995 && mpDither(gl_FragCoord.xy) >= uFade) discard;
if (uCut.w > 0.0 && distance(vec3(abs(vBind.x), vBind.yz), uCut.xyz) < uCut.w) discard;
#ifdef MP_COVER
  if (dot(vBind, uCover.xyz) + uCover.w > 0.0) discard;
#endif
`;
/** Everything a surface needs to decide its tone. */
const SETUP = /* glsl */ `
vec3 N = normalize(vInkN) * (gl_FrontFacing ? 1.0 : -1.0);
vec3 V = normalize(vInkP);
vec3 kl = (viewMatrix * vec4(uKeyAt.xyz, 1.0)).xyz + vInkP;
vec3 up = viewMatrix[1].xyz;
vec3 L = normalize(kl);
vec3 across = -kl + up * dot(kl, up);
vec3 back = normalize(across / max(length(across), 1e-3) + up * 0.45);
float ndl = dot(N, L);
float facing = clamp(dot(N, V), 0.0, 1.0);
float ao = 1.0;
#ifdef USE_COLOR
  ao = clamp(max(vColor.r, max(vColor.g, vColor.b)), 0.0, 1.0);
#endif
/** The hard line of coloured light down the far side. */
float edge = mpTone(1.0 - facing, 0.60, 0.05) * smoothstep(0.02, 0.10, dot(N, back)) * smoothstep(0.28, 0.45, ao);
// A lap is one big flat surface under the lamp: it would flash white from hip to knee.
float mpLap = uHip.w > 0.0 ? smoothstep(6.5, 5.0, vBind.y - uHip.y) * smoothstep(-1.5, 0.5, uHip.z - vBind.z) : 0.0;
if (uHip.w > 0.0) edge *= smoothstep(0.85, 1.1, distance(vBind, uHip.xyz) / uHip.w) * (1.0 - mpLap * smoothstep(-1.5, 0.5, vBind.y - uHip.y));
vec3 rimLight = uRim.rgb * uRim.w * edge;
vec3 paint = diffuseColor.rgb;
vec3 lamp = uKeyColor * uKeyAt.w;
`;

interface Patch {
  key: string;
  /** Clip against the cover plane. */
  cover?: boolean;
  /** Shade the head like a simpler shape, 0 to 1. */
  round?: number;
  /** The mesh carries the direction of its strands. */
  strands?: boolean;
  /** The pattern needs texture coordinates. */
  uv?: boolean;
  uniforms?: Record<string, { value: unknown }>;
  pars?: string;
  /** Turns \`paint\` into \`outgoingLight\`. */
  shade: string;
  /** How heavily it is outlined. */
  ink: number;
}

function patch(m: MeshBasicMaterial, shared: Shared, p: Patch): MeshBasicMaterial {
  m.toneMapped = true;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, { uInked: INKED }, p.uniforms ?? {});
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nuniform vec4 uUnpack;\nuniform vec4 uHead;\nuniform vec3 uHead2;\n${VARYINGS}${p.strands ? 'attribute vec4 tangent;\nvarying vec3 vStrand;\n' : ''}${p.uv ? 'varying vec2 vInkUv;\n' : ''}`)
      .replace('#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )', '#if 1')
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        vBind = position * uUnpack.w + uUnpack.xyz;
        ${p.uv ? 'vInkUv = uv;' : ''}
        ${
          p.round
            ? `{ // Above the neck the light sees something closer to an egg than to a face.
          vec3 o = (vBind - uHead.xyz - vec3(0.0, uHead2.x - 0.8, -0.4)) * vec3(1.0, 0.66, 1.0);
          float k = ${p.round.toFixed(2)} * smoothstep(uHead.w - 0.5, uHead.w + 2.0, vBind.y);
          objectNormal = normalize(mix(objectNormal, normalize(o), k));
        }`
            : ''
        }`,
      )
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>\nvInkN = normalize(transformedNormal);${p.strands ? '\nvec3 strandT = tangent.xyz;\n#ifdef USE_SKINNING\nstrandT = (skinMatrix * vec4(strandT, 0.0)).xyz;\n#endif\nstrandT = (modelViewMatrix * vec4(strandT, 0.0)).xyz;\nvStrand = cross(vInkN, strandT) * tangent.w;' : ''}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvInkP = -mvPosition.xyz;');
    // The normals must be ready before the skin is: three writes them just before it.
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `${p.cover ? '#define MP_COVER\n' : ''}#include <common>\n${FRAG_PARS}\n${p.strands ? 'varying vec3 vStrand;\n' : ''}${p.uv ? 'varying vec2 vInkUv;\n' : ''}${p.pars ?? ''}`)
      .replace('#include <alphahash_fragment>', FADE_MAIN)
      // Vertex colours are shade as well as tint, so every surface applies them its own way.
      .replace('#include <opaque_fragment>', `${SETUP}\n${p.shade}\n${inkOut(p.ink)}`);
  };
  m.customProgramCacheKey = () => `ink-${p.key}-${p.cover ? 1 : 0}`;
  return m;
}

const basic = (p: MeshBasicMaterialParameters) => new MeshBasicMaterial({ vertexColors: true, ...p });

export function skinMaterial(map: Texture, tint: Color, shared: Shared) {
  return patch(basic({ map, color: tint }), shared, {
    key: 'skin',
    cover: true,
    round: 0.5,
    ink: 0.85,
    shade: /* glsl */ `
    paint /= max(vec3(ao), vec3(0.02));
    float light = mpTone(ndl - (1.0 - ao) * 0.95, 0.06, 0.13);
    // Shade on skin is red before it is dark; in the creases it turns to ink.
    vec3 shadow = paint * vec3(0.60, 0.37, 0.42);
    shadow *= mix(0.55, 1.0, smoothstep(0.16, 0.30, ao));
    outgoingLight = mix(shadow, paint, light) * lamp;
    // One clean gleam on the brow, the nose and the shoulder.
    float gleam = pow(clamp(dot(N, normalize(L + V)), 0.0, 1.0), 38.0);
    outgoingLight += lamp * paint * 0.30 * smoothstep(0.60, 0.66, gleam) * light;
    outgoingLight = mix(outgoingLight, paint * 0.35 + rimLight, edge * min(1.0, uRim.w));
    `,
  });
}

export function eyeMaterial(map: Texture, shared: Shared) {
  return patch(basic({ map }), shared, {
    key: 'eye',
    cover: true,
    ink: 0.0,
    shade: /* glsl */ `
    paint /= max(vec3(ao), vec3(0.02));
    // The lid throws a clear shadow over the top of the eye.
    float open = smoothstep(0.10, 0.34, ao);
    float lid = max(1.0 - smoothstep(0.40, 0.52, ao), smoothstep(0.44, 0.52, N.y));
    outgoingLight = paint * mix(vec3(1.0), vec3(0.52, 0.50, 0.66), lid) * mix(0.25, 1.0, open) * lamp;
    // Two highlights, cut out of the page. Eyes without them look dead.
    vec3 r = reflect(-V, N);
    float big = smoothstep(0.962, 0.970, dot(r, normalize(vec3(-0.36, 0.50, 0.79))));
    float small = smoothstep(0.990, 0.993, dot(r, normalize(vec3(0.40, -0.34, 0.85))));
    outgoingLight = mix(outgoingLight, vec3(1.25), max(big, small * 0.8) * open);
    `,
  });
}

export function hairMaterial(color: Color, shared: Shared) {
  const light = color.r * 0.3 + color.g * 0.6 + color.b * 0.1;
  return patch(basic({ color }), shared, {
    key: 'hair',
    cover: true,
    round: 0.55,
    strands: true,
    ink: 0.7,
    uniforms: { uShine: { value: light < 0.06 ? new Color('#8fa4dc') : color.clone().lerp(new Color('#fff6e0'), 0.55) }, uDark: { value: light < 0.06 ? 0.30 : 0.42 } },
    pars: 'uniform vec3 uShine;\nuniform float uDark;\n',
    shade: /* glsl */ `
    float lock = ao;
    paint /= max(vec3(ao), vec3(0.02));
    float light = mpTone(ndl - (1.0 - lock) * 0.9, 0.02, 0.10);
    vec3 shadow = paint * vec3(uDark, uDark * 0.82, uDark * 1.05);
    outgoingLight = mix(shadow, paint, light);
    // The ring of light across the strands: where they turn through the line between the lamp and the eye.
    vec3 T = normalize(vStrand + vec3(1e-4));
    vec3 H = normalize(L * 0.55 + V + up * 0.25);
    float along = dot(T, H);
    float comb = (fract(lock * 37.0) - 0.5) * 0.09;
    float ring = 1.0 - smoothstep(0.075, 0.095, abs(along + 0.06 + comb));
    outgoingLight = mix(outgoingLight, uShine, ring * light * 0.62 * smoothstep(0.45, 0.62, lock));
    outgoingLight *= lamp;
    outgoingLight = mix(outgoingLight, rimLight + paint * 0.2, edge * min(1.0, uRim.w) * 0.9);
    `,
  });
}

export interface ClothSpec {
  /** Satin, leather, latex: how hard the gleam is, 0 to 1. */
  gloss?: number;
  /** Velvet and wool: a paler edge, 0 to 1. */
  velvet?: number;
  /** What the shadow is multiplied by. Cool by default. */
  shadow?: string;
  /** Stripes: spacing and width (a unit is 10 cm of cloth) and their colour. */
  stripes?: { gap: number; width: number; color: string };
  /** Overlapping scales that catch the light one by one (sequins, dragon scales, mail). */
  scales?: { size: number; color: string };
  /** Small four-pointed stars scattered over the cloth: spacing and colour. */
  stars?: { gap: number; color: string };
  double?: boolean;
}

export function clothMaterial(color: Color, c: ClothSpec, shared: Shared, cover = false) {
  const m = basic({ color, ...(c.double ? { side: DoubleSide } : {}) });
  const uniforms: Record<string, { value: unknown }> = {
    uShade: { value: new Color(c.shadow ?? '#8b78b4') },
    uGloss: { value: c.gloss ?? 0 },
    uVelvet: { value: c.velvet ?? 0 },
  };
  if (c.stripes) uniforms.uStripe = { value: new Vector4(...new Color(c.stripes.color).toArray(), c.stripes.width / c.stripes.gap) };
  if (c.stripes) uniforms.uStripeGap = { value: c.stripes.gap };
  if (c.scales) uniforms.uScale = { value: new Vector4(...new Color(c.scales.color).toArray(), 1 / c.scales.size) };
  if (c.stars) uniforms.uStar = { value: new Vector4(...new Color(c.stars.color).toArray(), 1 / c.stars.gap) };
  return patch(m, shared, {
    key: `cloth${c.stripes ? '-s' : ''}${c.scales ? '-q' : ''}${c.stars ? '-t' : ''}`,
    cover,
    uv: !!(c.stripes || c.scales || c.stars),
    ink: 1,
    uniforms,
    pars: `uniform vec3 uShade;\nuniform float uGloss;\nuniform float uVelvet;\n${c.stripes ? 'uniform vec4 uStripe;\nuniform float uStripeGap;\n' : ''}${c.scales ? 'uniform vec4 uScale;\n' : ''}${c.stars ? 'uniform vec4 uStar;\n' : ''}`,
    shade: /* glsl */ `
    paint /= max(vec3(ao), vec3(0.02));
    ${
      c.stripes
        ? /* glsl */ `{
      float u = vInkUv.x / uStripeGap, aa = fwidth(u);
      float line = 1.0 - smoothstep(uStripe.w * 0.5 - aa * 0.5, uStripe.w * 0.5 + aa, abs(fract(u) - 0.5));
      paint = mix(paint, uStripe.rgb, line);
    }`
        : ''
    }
    ${
      c.stars
        ? /* glsl */ `{
      vec2 p = vInkUv * uStar.w;
      vec2 cell = floor(p);
      float h = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453), g = fract(h * 57.31);
      vec2 q = abs(fract(p) - vec2(0.3 + 0.4 * h, 0.3 + 0.4 * g));
      float star = 1.0 - smoothstep(0.0, 0.012 + 0.5 * fwidth(p.x), q.x * q.y * 6.0 + max(q.x, q.y) * 0.075 - 0.011 * (0.5 + g));
      paint = mix(paint, uStar.rgb, star * step(0.35, h));
    }`
        : ''
    }
    float light = mpTone(ndl - (1.0 - ao) * 0.9, 0.05, 0.12);
    float deep = 1.0 - mpTone(ndl + (ao - 1.0) * 0.8, -0.42, 0.14);
    vec3 shadow = paint * uShade * uShade * mix(1.0, 0.5, deep);
    outgoingLight = mix(shadow, paint, light);
    ${
      c.scales
        ? /* glsl */ `{
      vec2 p = vInkUv * uScale.w;
      float px = max(length(dFdx(p)), length(dFdy(p)));
      p.x += 0.5 * mod(floor(p.y), 2.0);
      vec2 cell = floor(p), q = fract(p) - vec2(0.5, 0.62);
      float near = 1.0 - smoothstep(0.35, 0.9, px);
      float h = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
      float rim = smoothstep(0.40, 0.50, length(q));
      float lit = step(0.80, fract(h + dot(N.xy, vec2(1.7, 2.3)) + V.x * 2.0));
      outgoingLight = mix(outgoingLight, outgoingLight * 0.45, rim * near);
      outgoingLight = mix(outgoingLight, uScale.rgb, lit * (1.0 - rim) * mix(0.35, 1.0, near) * mix(0.25, 1.0, light));
    }`
        : ''
    }
    float gloss = uGloss * (1.0 - 0.9 * mpLap);
    float h = pow(clamp(dot(N, normalize(L + V)), 0.0, 1.0), 150.0);
    outgoingLight = mix(outgoingLight, mix(paint, vec3(1.0), 0.75), gloss * smoothstep(0.50, 0.58, h) * light);
    // A second, broken gleam from the window side makes satin and leather read as wet ink.
    float w = pow(clamp(dot(N, normalize(back + V * 0.6)), 0.0, 1.0), 60.0);
    outgoingLight = mix(outgoingLight, mix(paint, uRim.rgb, 0.6), gloss * 0.55 * smoothstep(0.62, 0.70, w));
    outgoingLight = mix(outgoingLight, mix(paint, vec3(1.0), 0.28), uVelvet * mpTone(1.0 - facing, 0.62, 0.22) * light);
    outgoingLight *= lamp;
    outgoingLight = mix(outgoingLight, rimLight + paint * 0.15, edge * min(1.0, uRim.w));
    `,
  });
}

/** Jewellery, buttons, teeth: the colour is in the vertices. */
export function trinketMaterial(kind: 'metal' | 'gem' | 'gloss' | 'pearl' | 'teeth' | 'fuzz' | 'dyed', shared: Shared) {
  const m = basic(kind === 'fuzz' ? { side: DoubleSide } : {});
  const SHADE: Record<typeof kind, string> = {
    // The bands a comic gives to gold.
    metal: /* glsl */ `
    float y = reflect(-V, N).y + (ndl - 0.3) * 0.35;
    outgoingLight = paint * mix(vec3(0.30, 0.20, 0.22), vec3(0.78, 0.70, 0.66), smoothstep(-0.36, -0.30, y));
    outgoingLight = mix(outgoingLight, paint * 1.12, smoothstep(0.02, 0.08, y));
    outgoingLight = mix(outgoingLight, mix(paint, vec3(1.0), 0.8) * 1.15, smoothstep(0.56, 0.62, y) * (1.0 - smoothstep(0.80, 0.86, y)));
    outgoingLight *= lamp;
    outgoingLight = mix(outgoingLight, rimLight, edge * 0.6 * min(1.0, uRim.w));`,
    gem: /* glsl */ `
    float cut = fract(dot(N, vec3(2.7, 3.9, 1.3)) + V.x * 1.5);
    outgoingLight = paint * (cut < 0.35 ? 0.45 : cut < 0.75 ? 1.0 : 1.5);
    outgoingLight = mix(outgoingLight, vec3(1.5), step(0.90, cut));
    outgoingLight *= lamp;`,
    gloss: /* glsl */ `
    float light = mpTone(ndl, 0.05, 0.10);
    outgoingLight = paint * mix(vec3(0.42, 0.36, 0.55), vec3(1.0), light);
    float h = pow(clamp(dot(N, normalize(L + V)), 0.0, 1.0), 40.0);
    outgoingLight = mix(outgoingLight, vec3(1.0), 0.85 * smoothstep(0.5, 0.58, h));
    outgoingLight *= lamp;
    outgoingLight = mix(outgoingLight, rimLight, edge * min(1.0, uRim.w));`,
    // Everything somebody far away has on.
    dyed: /* glsl */ `
    float light = mpTone(ndl, 0.05, 0.12);
    outgoingLight = paint * mix(vec3(0.40, 0.34, 0.56), vec3(1.0), light) * lamp;
    outgoingLight = mix(outgoingLight, rimLight, edge * min(1.0, uRim.w));`,
    pearl: /* glsl */ `
    float light = mpTone(ndl, 0.02, 0.10);
    outgoingLight = paint * mix(vec3(0.62, 0.56, 0.72), vec3(1.0), light);
    float h = pow(clamp(dot(N, normalize(L + V)), 0.0, 1.0), 60.0);
    outgoingLight = mix(outgoingLight, vec3(1.25), smoothstep(0.5, 0.58, h)) * lamp;`,
    teeth: /* glsl */ `
    outgoingLight = paint / max(ao, 0.05) * mix(vec3(0.20, 0.08, 0.10), vec3(1.0), smoothstep(0.34, 0.48, ao)) * lamp;`,
    // Brows and lashes are strokes of the pen.
    fuzz: /* glsl */ `
    outgoingLight = paint * lamp;`,
  };
  return patch(m, shared, { key: `trinket-${kind}`, cover: kind === 'teeth' || kind === 'fuzz', ink: { metal: 0.9, gem: 0.6, gloss: 0.9, pearl: 0.9, teeth: 0, fuzz: 0, dyed: 0.9 }[kind], shade: SHADE[kind] });
}

/** Spectacles: a wash of colour with two strokes of light across it. */
export function glassMaterial(color: Color, shared: Shared) {
  const m = basic({ color, transparent: true, depthWrite: false, vertexColors: false });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uFade: shared.uFade });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vInkUv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvInkUv = uv;');
    s.fragmentShader = `uniform float uFade;\nvarying vec2 vInkUv;\n${s.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float slant = vInkUv.x + vInkUv.y * 0.55;
      float gleam = max(smoothstep(0.40, 0.42, slant) * (1.0 - smoothstep(0.56, 0.58, slant)), smoothstep(0.63, 0.65, slant) * (1.0 - smoothstep(0.69, 0.71, slant)));
      gl_FragColor = vec4(mix(outgoingLight, vec3(1.0, 0.97, 0.86), gleam), mix(0.42, 0.62, gleam) * uFade);`,
    )}`;
  };
  m.customProgramCacheKey = () => 'ink-glass';
  return m;
}
