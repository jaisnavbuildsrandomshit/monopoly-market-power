import { EquirectangularReflectionMapping, HalfFloatType, LinearFilter, Mesh, OrthographicCamera, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, type Texture, WebGLRenderTarget, type WebGLRenderer } from 'three';
import { DECODE, mixed } from './air';
import { picture } from './load';
import envUrl from '../../assets/bar/env.webp?url';
import envMaskUrl from '../../assets/bar/env.mask.webp?url';

export interface Surrounding {
  texture: Texture;
  /** Mixes the lamps, neon and street anew. */
  draw(): void;
  dispose(): void;
}

/** What the middle of the table sees all round, as soft light and reflections for everything that is really there. */
export async function surround(gl: WebGLRenderer): Promise<Surrounding> {
  const [a, b] = await Promise.all([picture(envUrl, { data: true, mips: false }), picture(envMaskUrl, { data: true, mips: false })]);
  const pmrem = new PMREMGenerator(gl);
  const flat = new WebGLRenderTarget(512, 256, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
  flat.texture.mapping = EquirectangularReflectionMapping;
  const mat = new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: { uPic: { value: a }, uMask: { value: b }, ...mixed },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    // The picture's middle is the way the first chair looks (−z); three reads an equirect from +x at the quarter.
    fragmentShader: `uniform sampler2D uPic, uMask; uniform vec3 uLamps, uNeon, uStreet; varying vec2 vUv;\n${DECODE}\nvoid main() { vec2 uv = vec2(fract(vUv.x + 0.25), vUv.y); vec3 m = texture2D(uMask, uv).rgb; gl_FragColor = vec4(min(traced(texture2D(uPic, uv).rgb), vec3(9.0)) * (m.r * uLamps + m.g * uNeon + m.b * uStreet), 1.0); }`,
  });
  const page = new Scene();
  const sheet = new Mesh(new PlaneGeometry(2, 2), mat);
  sheet.frustumCulled = false;
  page.add(sheet);
  const cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  let out: WebGLRenderTarget | null = null;
  const draw = () => {
    const old = gl.getRenderTarget();
    gl.setRenderTarget(flat);
    gl.render(page, cam);
    gl.setRenderTarget(old);
    // The typings ask for a cube target; what comes back, and what may be used again, is a plain one.
    out = pmrem.fromEquirectangular(flat.texture, out as unknown as undefined);
  };
  draw();
  return {
    get texture() {
      return out!.texture;
    },
    draw,
    dispose() {
      out?.dispose();
      flat.dispose();
      mat.dispose();
      sheet.geometry.dispose();
      pmrem.dispose();
    },
  };
}
