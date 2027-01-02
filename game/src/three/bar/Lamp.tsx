import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, Color, ConeGeometry, DoubleSide, type Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, Object3D, ShaderMaterial, SphereGeometry, CylinderGeometry, Vector2 } from 'three';
import { useGame } from '../../store/gameStore';
import { lightState } from '../lighting';
import { mixed } from './air';

// The enamel lamp that hangs over the table, and the cone of light it cuts out of the smoke.

/** The bulb's height; the spotlight in World hangs here too. */
export const LAMP_Y = 57;
const TOP = 132;

export function Lamp() {
  const parts = useMemo(() => {
    const shade = new Object3D();
    const enamel = new MeshPhysicalMaterial({ color: '#0f2a22', roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.12, side: DoubleSide });
    const inside = new MeshPhysicalMaterial({ color: '#e9dfc9', roughness: 0.6, side: DoubleSide, emissive: new Color('#ffb060'), emissiveIntensity: 0.6 });
    const iron = new MeshPhysicalMaterial({ color: '#191512', metalness: 0.8, roughness: 0.5 });
    const line = (p: [number, number][]) => p.map(([r, y]) => new Vector2(r, y));
    const add = (g: LatheGeometry | CylinderGeometry | SphereGeometry, m: MeshPhysicalMaterial | MeshBasicMaterial) => {
      const x = new Mesh(g, m);
      shade.add(x);
      return x;
    };
    add(new LatheGeometry(line([[14.6, 0], [14.9, 0.3], [14.3, 1.2], [9.5, 6.2], [4.2, 9.2], [3.2, 10.6], [3.2, 13], [1.4, 14.2], [0, 14.3]]), 56), enamel);
    add(new LatheGeometry(line([[14.4, 0.1], [13.9, 1.2], [9.2, 5.9], [4.0, 8.7], [0, 9]]), 48), inside);
    const cord = add(new CylinderGeometry(0.28, 0.28, TOP - 14, 6), iron);
    cord.position.y = (TOP - 14) / 2 + 14;
    const bulb = add(new SphereGeometry(1.9, 20, 14), new MeshBasicMaterial({ color: '#ffd7a0' }));
    bulb.position.y = 2.6;
    const beam = new Mesh(
      new ConeGeometry(58, LAMP_Y + 2, 64, 1, true).translate(0, -(LAMP_Y + 2) / 2, 0),
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
        uniforms: { uColor: { value: new Color('#ffb872') }, ...mixed },
        vertexShader: 'varying vec3 vN, vV, vW;\nvarying float vH;\nvoid main() {\n  vec4 w = modelMatrix * vec4(position, 1.0);\n  vW = w.xyz;\n  vec4 p = viewMatrix * w;\n  vV = normalize(-p.xyz);\n  vN = normalize(normalMatrix * normal);\n  vH = uv.y;\n  gl_Position = projectionMatrix * p;\n}',
        fragmentShader: `uniform vec3 uColor; uniform float uTime; varying vec3 vN, vV, vW; varying float vH;
          float h(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
          float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
          void main() {
            float side = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
            vec3 q = vW * 0.045 + vec3(uTime * 0.05, -uTime * 0.035, uTime * 0.03);
            float smoke = 0.45 + 0.9 * n(q) * n(q * 2.3 + 5.0);
            float fall = pow(max(vH, 0.0), 1.7) * 0.085 + 0.006; // smoothed edges can read just below 0: not a number, and bloom spreads it over the whole picture
            gl_FragColor = vec4(uColor * side * fall * smoke, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    );
    beam.renderOrder = 24;
    beam.frustumCulled = false;
    return { shade, beam, bulb: bulb.material as MeshBasicMaterial, inside };
  }, []);
  useEffect(
    () => () => {
      for (const o of [parts.shade, parts.beam])
        o.traverse((x) => {
          const m = x as Mesh;
          if (!m.isMesh) return;
          m.geometry.dispose();
          (m.material as MeshBasicMaterial).dispose();
        });
    },
    [parts],
  );
  const swing = useRef<Group>(null);
  useFrame((state) => {
    const p = lightState.pendantPower;
    parts.bulb.color.copy(lightState.pendantColor).multiplyScalar(7 * p);
    parts.inside.emissive.copy(lightState.pendantColor);
    parts.inside.emissiveIntensity = 0.6 * p;
    parts.beam.material.uniforms.uColor.value.copy(lightState.pendantColor).multiplyScalar(p);
    if (swing.current && !useGame.getState().settings.reduceMotion) {
      const t = state.clock.elapsedTime;
      swing.current.rotation.set(Math.sin(t * 0.61) * 0.006, 0, Math.sin(t * 0.47 + 1) * 0.007);
    }
  });
  return (
    <group position-y={TOP}>
      <group ref={swing}>
        <group position-y={LAMP_Y - TOP}>
          <primitive object={parts.shade} />
          <primitive object={parts.beam} />
        </group>
      </group>
    </group>
  );
}
