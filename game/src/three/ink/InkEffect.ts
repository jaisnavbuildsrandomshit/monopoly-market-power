import { BlendFunction, Effect, EffectAttribute } from 'postprocessing';
import { type PerspectiveCamera, Uniform, Vector2, type WebGLRenderer, type WebGLRenderTarget } from 'three';

// The ink. Lines are drawn where one thing ends in front of another and where a surface folds away sharply.
// Both are the same test: does the neighbouring pixel fall behind the plane this pixel lies on? A flat floor
// seen at a low angle passes it, so it stays clean. The line lies on the nearer thing, and how heavily a thing
// is inked is written in the alpha channel by its material (1 by default, 0 for sky, smoke and light).

const FRAGMENT = /* glsl */ `
uniform vec2 uTan;
uniform float uWeight;

vec3 mpAt(const in vec2 uv) {
  float z = getViewZ(readDepth(uv));
  return vec3((uv * 2.0 - 1.0) * uTan * -z, z);
}

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  vec3 col = inputColor.rgb;
  float inked = clamp(inputColor.a, 0.0, 1.0);
  if (inked > 0.02) {
    vec3 c = mpAt(uv);
    // Heavier lines on what is near, finer ones far away.
    float w = uWeight * clamp(62.0 / -c.z, 0.62, 1.55);
    vec2 d = texelSize * w;
    vec3 l = mpAt(uv - vec2(d.x, 0.0)), r = mpAt(uv + vec2(d.x, 0.0));
    vec3 b = mpAt(uv - vec2(0.0, d.y)), t = mpAt(uv + vec2(0.0, d.y));
    vec3 dx = abs(l.z - c.z) < abs(r.z - c.z) ? c - l : r - c;
    vec3 dy = abs(b.z - c.z) < abs(t.z - c.z) ? c - b : t - c;
    vec3 n = normalize(cross(dx, dy));
    float unit = w * 2.0 * uTan.y / resolution.y * -c.z;
    vec2 k = d * 0.7071;
    float fall = min(min(dot(n, l - c), dot(n, r - c)), min(dot(n, b - c), dot(n, t - c)));
    fall = min(fall, min(min(dot(n, mpAt(uv + k) - c), dot(n, mpAt(uv - k) - c)), min(dot(n, mpAt(uv + vec2(k.x, -k.y)) - c), dot(n, mpAt(uv + vec2(-k.x, k.y)) - c))));
    float e = smoothstep(0.62, 1.5, -fall / unit) * inked;
    // Coloured ink: a very dark version of what it outlines.
    col = mix(col, col * 0.05 + vec3(0.0045, 0.0025, 0.007), e);
  }
  outputColor = vec4(col, 1.0);
}
`;

export class InkEffect extends Effect {
  private readonly cam: PerspectiveCamera;
  constructor(camera: PerspectiveCamera, private readonly heavy = 1) {
    super('InkEffect', FRAGMENT, {
      blendFunction: BlendFunction.SRC,
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map<string, Uniform>([
        ['uTan', new Uniform(new Vector2(1, 1))],
        ['uWeight', new Uniform(1)],
      ]),
    });
    this.cam = camera;
  }
  override setSize(_width: number, height: number) {
    // The same drawing at every resolution: about a pixel and a half on a 1080-line picture.
    (this.uniforms.get('uWeight') as Uniform<number>).value = Math.max(0.85, (height / 1080) * 1.45) * this.heavy;
  }
  override update(_renderer: WebGLRenderer, _input: WebGLRenderTarget) {
    const t = Math.tan((this.cam.fov * Math.PI) / 360);
    (this.uniforms.get('uTan') as Uniform<Vector2>).value.set(t * this.cam.aspect, t);
  }
}
