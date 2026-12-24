import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, Color, ConeGeometry, DoubleSide, type Group, Mesh, MeshBasicMaterial, ShaderMaterial, TorusGeometry } from 'three';
import { useGame } from '../../store/gameStore';
import { INKED, inked } from '../ink/inked';
import { Deco, disposeModel, lit } from '../kit';
import { lightState } from '../lighting';
import { aboard, S } from './paint';

// The ring lamp over the table, high enough never to hide a face, and the light that falls from it.

/** Height of the ring, and its radius. */
const Y = 92;
const R = 30;

function ringModel() {
  const d = new Deco();
  const flat = { rx: Math.PI / 2 };
  d.ring('metal', S.brass, R, 2.6, 0, 0, 0, flat, Math.PI * 2, 48);
  d.ring('metal', S.brassDeep, R + 3.4, 1, 0, 2.4, 0, flat, Math.PI * 2, 48);
  d.ring('metal', S.brass, 11, 1.4, 0, 6, 0, flat, Math.PI * 2, 30);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const x = Math.sin(a);
    const z = Math.cos(a);
    d.rod('metal', S.brassDeep, 0.7, [x * 11, 6, z * 11], [x * R, 1, z * R], 5);
    d.lathe('matte', k % 2 ? S.wine : S.teal, [[0.6, 7], [1.6, 6], [4.4, 1], [4.7, 0]], x * R, -9.4, z * R, 14);
    d.ball('glow', lit('#ffe0a0', 2), 2.3, x * R, -9, z * R, 1, 1, 1, 10);
  }
  for (let k = 0; k < 4; k++) {
    const a = ((k + 0.5) / 4) * Math.PI * 2;
    d.rod('metal', S.brassDeep, 0.6, [Math.sin(a) * R, 2, Math.cos(a) * R], [Math.sin(a) * 8, 64, Math.cos(a) * 8], 5);
  }
  d.cyl('metal', S.brass, 1.6, 1.6, 62, 0, 4, 0, 10);
  d.ball('metal', S.brass, 4.4, 0, 0, 0, 1, 1.2, 1, 16);
  d.cyl('metal', S.brassDeep, 1.4, 0.2, 9, 0, -12, 0, 10);
  return aboard(d);
}

export function Lamp() {
  const parts = useMemo(() => {
    const beam = new Mesh(
      new ConeGeometry(47, Y + 2, 48, 1, true),
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
        uniforms: { uColor: { value: new Color('#ffdca0') }, uInked: INKED },
        vertexShader: 'varying vec3 vN;\nvarying vec3 vV;\nvarying float vH;\nvoid main() {\n  vec4 p = modelViewMatrix * vec4(position, 1.0);\n  vV = normalize(-p.xyz);\n  vN = normalize(normalMatrix * normal);\n  vH = uv.y;\n  gl_Position = projectionMatrix * p;\n}',
        fragmentShader: 'uniform vec3 uColor;\nvarying vec3 vN;\nvarying vec3 vV;\nvarying float vH;\nvoid main() {\n  float side = pow(abs(dot(normalize(vN), normalize(vV))), 2.0);\n  gl_FragColor = vec4(uColor * side * (0.012 + 0.052 * vH * vH), 0.0);\n  #include <colorspace_fragment>\n}',
      }),
    );
    beam.position.y = (Y + 2) / 2 - 1.5;
    beam.renderOrder = 24;
    const halo = new Mesh(new TorusGeometry(R - 3.4, 0.55, 8, 64).rotateX(Math.PI / 2), inked(new MeshBasicMaterial({ color: '#ffd089' }), 0.2));
    halo.position.y = -2.4;
    return { model: ringModel(), beam, halo };
  }, []);
  useEffect(
    () => () => {
      disposeModel(parts.model);
      parts.beam.geometry.dispose();
      parts.beam.material.dispose();
      parts.halo.geometry.dispose();
      parts.halo.material.dispose();
    },
    [parts],
  );
  const swing = useRef<Group>(null);
  useFrame((state) => {
    const p = lightState.pendantPower;
    parts.halo.material.color.copy(lightState.pendantColor).multiplyScalar(1.7 * p);
    parts.beam.material.uniforms.uColor.value.copy(lightState.pendantColor).multiplyScalar(p);
    // The ship sways a little; everything that hangs shows it.
    if (swing.current && !useGame.getState().settings.reduceMotion) {
      const t = state.clock.elapsedTime;
      swing.current.rotation.set(Math.sin(t * 0.43) * 0.012, 0, Math.sin(t * 0.31 + 1) * 0.014);
    }
  });
  return (
    <group position-y={162}>
      <group ref={swing}>
        <group position-y={Y - 162}>
          <primitive object={parts.model} />
          <primitive object={parts.halo} />
        </group>
        <group position-y={-162}>
          <primitive object={parts.beam} />
        </group>
      </group>
    </group>
  );
}
