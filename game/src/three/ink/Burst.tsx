import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferAttribute, BufferGeometry, Color, Mesh, ShaderMaterial, Vector2 } from 'three';
import { useGame } from '../../store/gameStore';
import { INKED } from './inked';

/**
 * The page behind a person: rays in two tones of their colour turning slowly round them, a pale halo and rows
 * of printer's dots that thin out toward it. It fills the picture and is always behind everything.
 */
export function Burst({ color, at = [0.5, 0.55] }: { color: string; at?: [number, number] }) {
  const mesh = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const m = new ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { uA: { value: new Color(color) }, uAt: { value: new Vector2(...at) }, uTime: { value: 0 }, uInked: INKED, uSize: { value: new Vector2(1, 1) } },
      vertexShader: 'varying vec2 vUv;\nvoid main() {\n  vUv = position.xy * 0.5 + 0.5;\n  gl_Position = vec4(position.xy, 1.0, 1.0);\n}',
      fragmentShader: /* glsl */ `
        uniform vec3 uA;
        uniform vec2 uAt;
        uniform vec2 uSize;
        uniform float uTime;
        uniform float uInked;
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - uAt) * vec2(uSize.x / uSize.y, 1.0);
          float r = length(p);
          float a = atan(p.y, p.x) / 6.2831853 * 22.0 + uTime * 0.16;
          float w = fwidth(a) * step(fwidth(a), 0.5);
          float ray = smoothstep(0.25 - w, 0.25 + w, abs(fract(a) - 0.5));
          vec3 hi = mix(uA, vec3(1.0, 0.86, 0.56), 0.28);
          vec3 lo = uA * vec3(0.52, 0.42, 0.62);
          vec3 col = mix(lo, hi, ray);
          col = mix(col, mix(vec3(1.0, 0.95, 0.82), uA, 0.18), 1.0 - smoothstep(0.24, 0.245, r + 0.012 * sin(a * 12.566)));
          // Dots: large in the corners, gone near the middle.
          float cell = 13.0 * uSize.y / 1080.0 + 2.0;
          vec2 q = mat2(0.7071, -0.7071, 0.7071, 0.7071) * gl_FragCoord.xy / cell;
          float dotR = clamp((r - 0.42) * 0.95, 0.0, 0.62);
          float d = length(fract(q) - 0.5);
          col = mix(col, lo * 0.42, (1.0 - smoothstep(dotR - 0.07, dotR + 0.07, d)) * step(0.02, dotR));
          gl_FragColor = vec4(col, 1.0 - uInked);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const o = new Mesh(g, m);
    o.frustumCulled = false;
    o.renderOrder = -10;
    return o;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const want = useMemo(() => new Color(color), [color]);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
    [mesh],
  );
  useFrame(({ gl }, dt) => {
    const u = mesh.material.uniforms;
    u.uA.value.lerp(want, 1 - Math.exp(-dt * 6));
    u.uAt.value.set(...at);
    if (!useGame.getState().settings.reduceMotion) u.uTime.value += Math.min(dt, 0.1);
    gl.getDrawingBufferSize(u.uSize.value);
  });
  return <primitive object={mesh} />;
}

/** The colour of the page behind each of the six. */
export const PAGE: Record<string, string> = { rocket: '#ff7a2e', diamond: '#e0142f', bars: '#f2a81e', gear: '#0fa39a', piggy: '#3f74e0', crown: '#7a3fd0' };
