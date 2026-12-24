import { EquirectangularReflectionMapping, HalfFloatType, LightProbe, LinearFilter, Mesh, OrthographicCamera, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, SphericalHarmonics3, type Texture, Vector3, WebGLRenderTarget, type WebGLRenderer } from 'three';
import { air, DECODE, mixed } from './air';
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

export interface Ambient {
  light: LightProbe;
  /** Mixes the lamps, neon and street anew. */
  draw(): void;
}

/**
 * The same surroundings as nine numbers a colour, for weak devices: no more than which side the light comes from. The
 * lamps, neon and street are measured apart, once, so mixing them again costs nothing.
 */
export async function ambient(): Promise<Ambient> {
  const [a, b] = await Promise.all([picture(envUrl, { data: true, mips: false }), picture(envMaskUrl, { data: true, mips: false })]);
  const W = 512;
  const H = 256;
  const sheet = document.createElement('canvas');
  sheet.width = W;
  sheet.height = H;
  const page = sheet.getContext('2d', { willReadFrequently: true })!;
  const read = (t: Texture) => {
    page.drawImage(t.image as ImageBitmap, 0, 0, W, H);
    return page.getImageData(0, 0, W, H).data;
  };
  const pic = read(a);
  const mask = read(b);
  // What `traced` does in the shaders, for each of the 256 stored values.
  const traced = Float32Array.from({ length: 256 }, (_, i) => {
    const y = Math.min(i / 255, 0.988) ** 2.2;
    return Math.min(9, y / (1 - y) / 2.5);
  });
  const parts = [new SphericalHarmonics3(), new SphericalHarmonics3(), new SphericalHarmonics3()];
  const dir = new Vector3();
  const basis: number[] = [];
  // The pictures are stored upside down (see `picture`) and laid out as in the shader above.
  for (let j = 0; j < H; j++) {
    const lat = ((j + 0.5) / H - 0.5) * Math.PI;
    const solid = Math.cos(lat) * ((2 * Math.PI) / W) * (Math.PI / H);
    for (let i = 0; i < W; i++) {
      const turn = ((i + 0.5) / W - 0.75) * 2 * Math.PI;
      SphericalHarmonics3.getBasisAt(dir.set(Math.cos(lat) * Math.cos(turn), Math.sin(lat), Math.cos(lat) * Math.sin(turn)), basis);
      const at = (j * W + i) * 4;
      parts.forEach((part, k) => {
        const share = (mask[at + k] / 255) * solid;
        part.coefficients.forEach((c, n) => {
          const w = basis[n] * share;
          c.x += traced[pic[at]] * w;
          c.y += traced[pic[at + 1]] * w;
          c.z += traced[pic[at + 2]] * w;
        });
      });
    }
  }
  const light = new LightProbe();
  const by = [air.lamps, air.neon, air.street];
  const draw = () =>
    light.sh.coefficients.forEach((c, n) => {
      c.set(0, 0, 0);
      parts.forEach((part, k) => {
        const p = part.coefficients[n];
        c.x += p.x * by[k].r;
        c.y += p.y * by[k].g;
        c.z += p.z * by[k].b;
      });
    });
  draw();
  return { light, draw };
}
