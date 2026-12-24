import { CustomToneMapping, MeshPhysicalMaterial, ShaderChunk, type WebGLRenderer } from 'three';

// The lowest setting, for weak devices. Two things make it cheap without anybody having to know about it: surfaces do
// without their second layers (varnish, nap, shimmer, grain), and the film look that the other settings get from a
// pass over the finished picture is worked out as each point is drawn.

export const plain = { on: false };

for (const layer of ['clearcoat', 'sheen', 'iridescence', 'anisotropy'] as const) {
  const own = Object.getOwnPropertyDescriptor(MeshPhysicalMaterial.prototype, layer);
  if (!own?.get) continue;
  const read = own.get;
  Object.defineProperty(MeshPhysicalMaterial.prototype, layer, {
    ...own,
    get(this: MeshPhysicalMaterial) {
      return plain.on ? 0 : read.call(this);
    },
  });
}

/** The curve of film.ts: contrast round a low pivot, cool shadows, warm lights. */
ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 CustomToneMapping( vec3 color ) {
  vec3 c = pow( clamp( AgXToneMapping( color ), 0.0, 1.0 ), vec3( 0.4545 ) );
  c = mix( vec3( dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) ), c, 1.16 );
  c = clamp( mix( c, c * c * ( 3.0 - 2.0 * c ), 0.40 ), 0.0, 1.0 );
  c *= mix( vec3( 0.93, 0.99, 1.05 ), vec3( 1.01, 1.0, 0.985 ), smoothstep( 0.02, 0.62, dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) ) );
  return pow( c, vec3( 2.2 ) );
}`,
);

/** For a canvas without passes of its own. */
export function printed(gl: WebGLRenderer) {
  gl.toneMapping = CustomToneMapping;
}
