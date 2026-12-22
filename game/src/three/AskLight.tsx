import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BufferGeometry, Color, ConeGeometry, DoubleSide, Float32BufferAttribute, type Mesh, MeshStandardMaterial, ShaderMaterial } from 'three';
import { useGame } from '../store/gameStore';
import { POSES, SURFACE_Y } from './layout';

// A shaft of light over the square somebody is deciding about, so everybody at the table can see which
// firm is for sale, under the hammer or worth a gamble.

const HEIGHT = 3.4;
const GOLD = '#ffc766';

/** Four walls of a unit box, open at both ends and a little wider at the top; v runs from the board up. */
function shaft(): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const corner = [
    [-0.5, -0.5],
    [0.5, -0.5],
    [0.5, 0.5],
    [-0.5, 0.5],
  ];
  for (let k = 0; k < 4; k++) {
    const a = corner[k];
    const b = corner[(k + 1) % 4];
    const at = pos.length / 3;
    for (const [[x, z], u] of [
      [a, k],
      [b, k + 1],
    ] as [number[], number][]) {
      pos.push(x, 0, z, x * 1.12, 1, z * 1.12);
      uv.push(u, 0, u, 1);
    }
    idx.push(at, at + 1, at + 2, at + 2, at + 1, at + 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export function AskLight() {
  const ref = useRef<Mesh>(null);
  const arrow = useRef<Mesh>(null);
  const power = useRef(0);
  const at = useRef(-1);
  const geo = useMemo(shaft, []);
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
        toneMapped: false,
        uniforms: { uColor: { value: new Color(GOLD) }, uPower: { value: 0 }, uTime: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uPower;
          uniform float uTime;
          varying vec2 vUv;
          void main() {
            float fall = pow(1.0 - vUv.y, 2.4);
            float edge = smoothstep(0.06, 0.0, vUv.y) * 1.6;
            float drift = 0.82 + 0.18 * sin(vUv.x * 9.0 + uTime * 1.3) * sin(vUv.x * 23.0 - uTime * 0.7);
            gl_FragColor = vec4((uColor * fall * 1.5 * drift + mix(uColor, vec3(1.0), 0.5) * edge * 1.5) * uPower, 1.0);
          }`,
      }),
    [],
  );
  // A four-sided gold arrowhead hangs over it, bobbing: this one.
  const tip = useMemo(() => new ConeGeometry(0.42, 0.72, 4).rotateX(Math.PI), []);
  const gold = useMemo(() => new MeshStandardMaterial({ color: '#ffc860', metalness: 1, roughness: 0.22, emissive: '#c87a18', emissiveIntensity: 0.9 }), []);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
      tip.dispose();
      gold.dispose();
    },
    [geo, mat, tip, gold],
  );

  useFrame((state, dt) => {
    const m = ref.current;
    if (!m) return;
    const { game, playing, settings } = useGame.getState();
    const p = game?.pending;
    const space = !playing && p && (p.kind === 'buy' || p.kind === 'auction' || p.kind === 'duel') ? p.space : -1;
    // It goes out before it comes up somewhere else.
    if (space >= 0 && space !== at.current && power.current < 0.05) at.current = space;
    const want = space >= 0 && space === at.current ? 1 : 0;
    power.current += (want - power.current) * (1 - Math.exp(-dt * 7));
    m.visible = power.current > 0.01 && at.current >= 0;
    if (arrow.current) arrow.current.visible = m.visible;
    if (!m.visible) return;
    const pose = POSES[at.current];
    m.position.set(pose.x, SURFACE_Y + 0.03, pose.z);
    m.rotation.y = pose.rotY;
    m.scale.set(pose.w - 0.04, HEIGHT * (0.6 + 0.4 * power.current), pose.d - 0.04);
    const t = state.clock.elapsedTime;
    if (arrow.current) {
      const calm = settings.reduceMotion;
      arrow.current.position.set(pose.x, SURFACE_Y + 2.5 + (calm ? 0 : Math.abs(Math.sin(t * 2.6)) * 0.45), pose.z);
      arrow.current.rotation.y = calm ? Math.PI / 4 : t * 1.4;
      arrow.current.scale.setScalar(power.current);
    }
    mat.uniforms.uTime.value = settings.reduceMotion ? 0 : t;
    mat.uniforms.uPower.value = power.current * (settings.reduceMotion ? 1 : 0.86 + 0.14 * Math.sin(t * 3.2));
    mat.uniforms.uColor.value.set(p?.kind === 'duel' ? (game?.players[p.owner].color ?? GOLD) : GOLD);
  });

  return (
    <>
      <mesh ref={ref} geometry={geo} material={mat} visible={false} renderOrder={4} />
      <mesh ref={arrow} geometry={tip} material={gold} visible={false} />
    </>
  );
}
