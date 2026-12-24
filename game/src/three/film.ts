import { BlendFunction, Effect } from 'postprocessing';
import { Uniform, Vector3 } from 'three';

// What a camera and a lab add: a printed contrast curve, cool shadows and warm lights, a darker margin, grain.

const FRAGMENT = /* glsl */ `
uniform float uGrain, uVignette, uContrast, uSat, uLift;
uniform vec3 uShadow, uLight;
float fh(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = pow(clamp(inputColor.rgb, 0.0, 1.0), vec3(1.0 / 2.2));
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSat);
  // An S-curve round a low pivot keeps faces open while the corners sink.
  vec3 s = c * c * (3.0 - 2.0 * c);
  c = mix(c, s, uContrast);
  c = c * (1.0 - uLift) + uLift;
  c *= mix(uShadow, uLight, smoothstep(0.02, 0.62, l));
  vec2 q = uv - 0.5;
  q.x *= mix(1.0, aspect, 0.35);
  c *= 1.0 - uVignette * smoothstep(0.16, 0.78, dot(q, q) * 1.9);
  float g = fh(uv * resolution + fract(time * 7.13) * 471.0) + fh(uv * resolution + fract(time * 5.31) * 913.0) - 1.0;
  c += g * uGrain * (0.35 + 0.65 * (1.0 - l));
  outputColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(2.2)), inputColor.a);
}`;

export class FilmEffect extends Effect {
  constructor({ grain = 0.03, vignette = 0.5, contrast = 0.42, saturation = 1.12, lift = 0.008 } = {}) {
    super('FilmEffect', FRAGMENT, {
      blendFunction: BlendFunction.SRC,
      uniforms: new Map<string, Uniform>([
        ['uGrain', new Uniform(grain)],
        ['uVignette', new Uniform(vignette)],
        ['uContrast', new Uniform(contrast)],
        ['uSat', new Uniform(saturation)],
        ['uLift', new Uniform(lift)],
        ['uShadow', new Uniform(new Vector3(0.93, 0.99, 1.05))],
        ['uLight', new Uniform(new Vector3(1.03, 1.0, 0.965))],
      ]),
    });
  }
}
