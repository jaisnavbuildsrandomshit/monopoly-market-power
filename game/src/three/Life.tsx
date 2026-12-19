import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BoxGeometry, CanvasTexture, Color, CylinderGeometry, InstancedMesh, MeshStandardMaterial, Object3D, SphereGeometry, SRGBColorSpace } from 'three';
import { useGame } from '../store/gameStore';
import { FONTS_READY } from '../fonts';
import { HALF } from './layout';

// Life in the model city: people walking the square and its paths, birds wheeling over the table,
// and an engraved brass plate on each side of the base.

const SQUARE = 6.9;
const WALKERS = 56;
const BIRDS = 7;

interface Walker {
  /** 0..4 laps the square's promenade; 4.. walks a path out and back. */
  route: number;
  s: number;
  speed: number;
  scale: number;
}

const SKIN = ['#f1c8a5', '#d9a47a', '#a8714d', '#6e4630', '#f5d6bc'];
const SHIRTS = ['#d9452f', '#2f6fd6', '#f2b632', '#2e9e5b', '#f4f2ec', '#8a5cc7', '#1f2326', '#e07b39', '#3fc7c0', '#e24fa0'];

/** Position and heading on a route at parameter s (in units of distance). */
function routeAt(w: Walker, s: number): [number, number, number] {
  if (w.route < 4) {
    // A lap of the promenade between the benches and the trees, walked one way or the other.
    const r = SQUARE + 0.45 + (w.route % 2) * 0.16;
    const side = r * 2;
    const per = side * 4;
    let t = (((w.route < 2 ? s : -s) % per) + per) % per;
    const edge = Math.floor(t / side);
    t -= edge * side;
    const a = -r + t;
    const pts: [number, number, number][] = [
      [a, r, 0],
      [r, -a, -Math.PI / 2],
      [-a, -r, Math.PI],
      [-r, a, Math.PI / 2],
    ];
    const [x, z, h] = pts[edge];
    return [x, z, w.route < 2 ? h + Math.PI / 2 : h - Math.PI / 2];
  }
  // Out along one of the four paths to the kerb and back.
  const p = (w.route - 4) % 4;
  const len = 9.2 - (SQUARE + 0.2);
  const t = s % (len * 2);
  const out = t < len;
  const d = SQUARE + 0.2 + (out ? t : len * 2 - t);
  const lane = (w.route % 2 ? 0.14 : -0.14) * (out ? 1 : -1);
  const pos: [number, number][] = [
    [lane, d],
    [d, lane],
    [lane, -d],
    [-d, lane],
  ];
  const head = [0, Math.PI / 2, Math.PI, -Math.PI / 2][p] + (out ? 0 : Math.PI);
  return [pos[p][0], pos[p][1], head];
}

function Walkers() {
  const torso = useRef<InstancedMesh>(null);
  const heads = useRef<InstancedMesh>(null);
  const legs = useRef<InstancedMesh>(null);
  const walkers = useMemo<Walker[]>(() => {
    let seed = 5;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    return Array.from({ length: WALKERS }, (_, i) => ({
      route: i < 34 ? i % 4 : 4 + (i % 8),
      s: rnd() * 60,
      speed: 0.16 + rnd() * 0.12,
      scale: 1.05 + rnd() * 0.2,
    }));
  }, []);
  const geo = useMemo(
    () => ({
      torso: new CylinderGeometry(0.017, 0.014, 0.05, 10),
      head: new SphereGeometry(0.016, 12, 8),
      leg: new CylinderGeometry(0.007, 0.006, 0.065, 6).translate(0, -0.0325, 0),
    }),
    [],
  );
  const mat = useMemo(() => new MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 }), []);
  const legMat = useMemo(() => new MeshStandardMaterial({ color: '#2a2f3a', roughness: 0.8 }), []);

  useLayoutEffect(() => {
    const c = new Color();
    walkers.forEach((_, i) => {
      torso.current?.setColorAt(i, c.set(SHIRTS[i % SHIRTS.length]));
      heads.current?.setColorAt(i, c.set(SKIN[(i * 7) % SKIN.length]));
    });
    if (torso.current?.instanceColor) torso.current.instanceColor.needsUpdate = true;
    if (heads.current?.instanceColor) heads.current.instanceColor.needsUpdate = true;
  }, [walkers]);

  const o = useMemo(() => new Object3D(), []);
  useFrame((_, dt) => {
    const reduce = useGame.getState().settings.reduceMotion;
    walkers.forEach((w, i) => {
      if (!reduce) w.s += w.speed * Math.min(dt, 0.1);
      const [x, z, h] = routeAt(w, w.s);
      const k = w.scale;
      const phase = w.s * 38 + i;
      const bob = Math.abs(Math.sin(phase)) * 0.004 * k;
      const y = 0.04 + 0.065 * k + bob;
      o.position.set(x, y + 0.025 * k, z);
      o.rotation.set(0, h, 0);
      o.scale.setScalar(k);
      o.updateMatrix();
      torso.current?.setMatrixAt(i, o.matrix);
      o.position.set(x, y + 0.066 * k, z);
      o.updateMatrix();
      heads.current?.setMatrixAt(i, o.matrix);
      for (const side of [0, 1]) {
        const swing = Math.sin(phase + side * Math.PI) * 0.45;
        o.position.set(x + Math.cos(h) * (side ? 0.008 : -0.008) * k, y, z - Math.sin(h) * (side ? 0.008 : -0.008) * k);
        o.rotation.set(swing, h, 0, 'YXZ');
        o.updateMatrix();
        legs.current?.setMatrixAt(i * 2 + side, o.matrix);
      }
    });
    for (const m of [torso.current, heads.current, legs.current]) if (m) m.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh ref={torso} args={[geo.torso, mat, WALKERS]} castShadow frustumCulled={false} />
      <instancedMesh ref={heads} args={[geo.head, mat, WALKERS]} castShadow frustumCulled={false} />
      <instancedMesh ref={legs} args={[geo.leg, legMat, WALKERS * 2]} castShadow frustumCulled={false} />
    </group>
  );
}

function Birds() {
  const bodies = useRef<InstancedMesh>(null);
  const wings = useRef<InstancedMesh>(null);
  const geo = useMemo(
    () => ({
      body: new SphereGeometry(0.06, 10, 8).scale(1, 0.7, 2.2),
      wing: new BoxGeometry(0.34, 0.008, 0.12).translate(0.17, 0, 0),
    }),
    [],
  );
  const mat = useMemo(() => new MeshStandardMaterial({ color: '#3b3f45', roughness: 0.8 }), []);
  const o = useMemo(() => new Object3D(), []);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    for (let i = 0; i < BIRDS; i++) {
      const a = t * (0.16 + i * 0.012) + i * 0.9;
      const r = 9 + (i % 3) * 3;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r * 0.8;
      const y = 7.5 + Math.sin(t * 0.5 + i) * 0.8 + i * 0.25;
      const head = -a;
      o.position.set(x, y, z);
      o.rotation.set(0, head, 0);
      o.scale.setScalar(1);
      o.updateMatrix();
      bodies.current?.setMatrixAt(i, o.matrix);
      const flap = Math.sin(t * 9 + i * 1.7) * 0.6;
      for (const side of [0, 1]) {
        o.position.set(x, y, z);
        o.rotation.set(0, head + (side ? Math.PI : 0), side ? -flap : flap, 'YXZ');
        o.updateMatrix();
        wings.current?.setMatrixAt(i * 2 + side, o.matrix);
      }
    }
    if (bodies.current) bodies.current.instanceMatrix.needsUpdate = true;
    if (wings.current) wings.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group>
      <instancedMesh ref={bodies} args={[geo.body, mat, BIRDS]} castShadow frustumCulled={false} />
      <instancedMesh ref={wings} args={[geo.wing, mat, BIRDS * 2]} castShadow frustumCulled={false} />
    </group>
  );
}

/** Engraved brass plates on the four sides of the walnut base. */
function Plates() {
  const mat = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 96;
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    const draw = () => {
      const g = c.getContext('2d')!;
      const grad = g.createLinearGradient(0, 0, 0, 96);
      grad.addColorStop(0, '#e6c578');
      grad.addColorStop(0.5, '#c9a24f');
      grad.addColorStop(1, '#a9853c');
      g.fillStyle = grad;
      g.fillRect(0, 0, 512, 96);
      g.strokeStyle = 'rgba(70,50,20,0.6)';
      g.lineWidth = 3;
      g.strokeRect(8, 8, 496, 80);
      g.fillStyle = 'rgba(60,42,16,0.85)';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 40px "Bricolage Grotesque", system-ui, sans-serif';
      g.fillText('MARKET POWER', 256, 42);
      g.font = '600 18px "Inter Variable", system-ui, sans-serif';
      g.fillText('A model city at 1:500', 256, 74);
      tex.needsUpdate = true;
    };
    draw();
    FONTS_READY.then(draw);
    return new MeshStandardMaterial({ map: tex, metalness: 0.85, roughness: 0.3 });
  }, []);
  const geo = useMemo(() => new BoxGeometry(3.2, 0.6, 0.04), []);
  const d = HALF + 0.72;
  return (
    <group>
      {[0, -Math.PI / 2, Math.PI, Math.PI / 2].map((ry) => (
        <mesh key={ry} geometry={geo} material={mat} rotation-y={ry} position={[Math.sin(ry) * d, -0.55, Math.cos(ry) * d]} castShadow />
      ))}
    </group>
  );
}

export function Life() {
  return (
    <>
      <Walkers />
      <Birds />
      <Plates />
    </>
  );
}
