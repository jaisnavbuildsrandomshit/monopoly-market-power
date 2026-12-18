import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  MeshToonMaterial,
  Object3D,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { inkMaterial, outline, toon, toonRamp } from './toon';
import { TABLE_TOP } from './Terrace';

// The world around the board: a floating island high in a cartoon sky.

export const SUN_DIR = new Vector3(0.45, 0.5, -0.74).normalize();
const rnd = (() => {
  let s = 1234567;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
})();
const dummy = new Object3D();

// ---------------------------------------------------------------------------
// Sky: bright gradient, a slowly turning sunburst and an outlined cartoon sun.
// ---------------------------------------------------------------------------

export function CartoonSky({ mood }: { mood: React.MutableRefObject<number> }) {
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uTop: { value: new Color() },
          uHorizon: { value: new Color() },
          uSun: { value: SUN_DIR.clone() },
          uTime: { value: 0 },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            gl_Position = p.xyww;
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uSun; uniform float uTime;
          varying vec3 vDir;
          void main() {
            vec3 d = normalize(vDir);
            float h = d.y;
            vec3 col = mix(uHorizon, uTop, smoothstep(-0.1, 0.65, h));
            float c = clamp(dot(d, uSun), -1.0, 1.0);
            vec3 ref = normalize(cross(uSun, vec3(0.0, 1.0, 0.0)));
            vec3 up2 = cross(ref, uSun);
            vec3 p = d - uSun * c;
            float ang = atan(dot(p, up2), dot(p, ref) + 1e-5);
            float rays = step(0.5, fract(ang / 6.2831853 * 18.0 + uTime * 0.012));
            col = mix(col, col * 1.1 + vec3(0.06, 0.05, 0.0), rays * smoothstep(-0.1, 0.8, c) * 0.6);
            col += vec3(1.0, 0.85, 0.45) * pow(max(c, 0.0), 24.0) * 0.45;
            float disc = smoothstep(0.9952, 0.9958, c);
            float ring = smoothstep(0.9938, 0.9944, c) - disc;
            col = mix(col, vec3(1.25, 1.05, 0.55), disc);
            col = mix(col, vec3(0.16, 0.1, 0.08), max(ring, 0.0));
            gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
          }`,
      }),
    [],
  );
  const bull = useMemo(() => ({ top: new Color('#2f95ff'), hor: new Color('#c4ecff') }), []);
  const bear = useMemo(() => ({ top: new Color('#5b5aa6'), hor: new Color('#d9c4ee') }), []);
  useFrame((state) => {
    const m = mood.current;
    (mat.uniforms.uTop.value as Color).copy(bear.top).lerp(bull.top, m);
    (mat.uniforms.uHorizon.value as Color).copy(bear.hor).lerp(bull.hor, m);
    mat.uniforms.uTime.value = state.clock.elapsedTime;
  });
  return (
    <mesh material={mat} frustumCulled={false} renderOrder={-10}>
      <sphereGeometry args={[600, 48, 24]} />
    </mesh>
  );
}

// ---------------------------------------------------------------------------
// Instanced helper: one draw call for the shapes, one for their ink shells.
// ---------------------------------------------------------------------------

interface Inst {
  p: Vector3;
  s: Vector3;
  r?: number;
  c?: string;
}

function Instanced({ geo, items, color, ink = 0.05, shadows = false }: { geo: BufferGeometry; items: Inst[]; color: string; ink?: number; shadows?: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  const hull = useRef<InstancedMesh>(null);
  const mat = useMemo(() => new MeshToonMaterial({ color: '#ffffff', gradientMap: toonRamp() }), []);
  useLayoutEffect(() => {
    const c = new Color();
    items.forEach((it, k) => {
      dummy.position.copy(it.p);
      dummy.scale.copy(it.s);
      dummy.rotation.set(0, it.r ?? 0, 0);
      dummy.updateMatrix();
      ref.current?.setMatrixAt(k, dummy.matrix);
      hull.current?.setMatrixAt(k, dummy.matrix);
      ref.current?.setColorAt(k, c.set(it.c ?? color));
    });
    for (const m of [ref.current, hull.current]) if (m) m.instanceMatrix.needsUpdate = true;
    if (ref.current?.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, [items, color]);
  return (
    <>
      <instancedMesh ref={ref} args={[geo, mat, items.length]} castShadow={shadows} receiveShadow={shadows} frustumCulled={false} />
      {ink > 0 ? <instancedMesh ref={hull} args={[geo, inkMaterial(ink), items.length]} frustumCulled={false} /> : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// Clouds: puffy clusters drifting around the island, above and below it.
// ---------------------------------------------------------------------------

function Clouds({ clusters }: { clusters: number }) {
  const group = useRef<Group>(null);
  const items = useMemo(() => {
    const out: Inst[] = [];
    for (let k = 0; k < clusters; k++) {
      const a = rnd() * Math.PI * 2;
      const r = 70 + rnd() * 230;
      const y = -70 + rnd() * 120;
      const size = 4 + rnd() * 7;
      const n = 5 + Math.floor(rnd() * 5);
      for (let j = 0; j < n; j++) {
        const t = (j / (n - 1) - 0.5) * 2;
        const s = size * (1 - Math.abs(t) * 0.45) * (0.8 + rnd() * 0.4);
        out.push({
          p: new Vector3(Math.cos(a) * r + t * size * 1.4, y + Math.abs(1 - Math.abs(t)) * size * 0.35, Math.sin(a) * r + (rnd() - 0.5) * size),
          s: new Vector3(s, s * 0.78, s),
          c: j % 3 === 0 ? '#ffffff' : '#fbfdff',
        });
      }
    }
    return out;
  }, [clusters]);
  const geo = useMemo(() => new SphereGeometry(1, 20, 14), []);
  useFrame((_, dt) => {
    if (group.current) group.current.rotation.y += dt * 0.006;
  });
  return (
    <group ref={group}>
      <Instanced geo={geo} items={items} color="#ffffff" ink={0.045} />
    </group>
  );
}

// ---------------------------------------------------------------------------
// The main island under the board.
// ---------------------------------------------------------------------------

function rockGeometry(radius: number, depth: number, seed: number): BufferGeometry {
  const g = new ConeGeometry(radius, depth, 18, 6, true);
  g.rotateX(Math.PI);
  g.translate(0, -depth / 2, 0);
  const pos = g.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const a = new Color('#b07a4c');
  const b = new Color('#8e5c38');
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const wob = Math.sin(i * 12.9898 + seed) * 0.5 + 0.5;
    if (y < -0.5) {
      pos.setX(i, pos.getX(i) * (0.9 + wob * 0.2));
      pos.setZ(i, pos.getZ(i) * (0.9 + wob * 0.2));
    }
    c.copy(Math.floor(-y / (depth / 6)) % 2 ? a : b);
    c.toArray(colors, i * 3);
  }
  g.setAttribute('color', new BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

const waterfallMat = () =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; varying vec2 vUv;
      void main() {
        float stripes = step(0.55, fract(vUv.y * 9.0 + uTime * 1.6 + sin(vUv.x * 18.0) * 0.08));
        vec3 col = mix(vec3(0.36, 0.72, 1.0), vec3(0.92, 0.98, 1.0), stripes);
        float edge = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
        float fade = smoothstep(0.0, 0.35, vUv.y);
        gl_FragColor = vec4(col, 0.92 * edge * fade);
      }`,
  });

function MainIsland({ trees }: { trees: number }) {
  const top = TABLE_TOP;
  const rock = useMemo(() => rockGeometry(30, 34, 3), []);
  const grass = useMemo(() => new CylinderGeometry(31.5, 30, 2.4, 64), []);
  const falls = useMemo(() => [0.4, 2.3, 4.2].map((a) => ({ a, mat: waterfallMat() })), []);
  useFrame((state) => {
    for (const f of falls) f.mat.uniforms.uTime.value = state.clock.elapsedTime;
  });
  const treeItems = useMemo(() => {
    const trunks: Inst[] = [];
    const crowns: Inst[] = [];
    for (let k = 0; k < trees; k++) {
      const a = (k / trees) * Math.PI * 2 + rnd() * 0.15;
      const r = 25.5 + rnd() * 4.5;
      if (Math.abs(Math.sin(a * 2)) < 0.12) continue; // keep the money stacks' corners clear
      const p = new Vector3(Math.cos(a) * r, top, Math.sin(a) * r);
      const h = 0.9 + rnd() * 0.9;
      trunks.push({ p: p.clone().add(new Vector3(0, h / 2, 0)), s: new Vector3(0.35, h, 0.35) });
      const cr = 0.85 + rnd() * 0.6;
      crowns.push({ p: p.clone().add(new Vector3(0, h + cr * 0.6, 0)), s: new Vector3(cr, cr * 1.1, cr), c: rnd() < 0.5 ? '#4fbf53' : '#3fa84a' });
      if (rnd() < 0.6) crowns.push({ p: p.clone().add(new Vector3(0.6, h + cr * 1.25, 0.2)), s: new Vector3(cr * 0.7, cr * 0.75, cr * 0.7), c: '#6fd65f' });
    }
    return { trunks, crowns };
  }, [trees, top]);
  const trunkGeo = useMemo(() => new CylinderGeometry(0.5, 0.7, 1, 10), []);
  const crownGeo = useMemo(() => new SphereGeometry(1, 18, 12), []);
  return (
    <group>
      <mesh geometry={grass} position={[0, top - 1.2, 0]} material={toon('#76d36a')} receiveShadow>
        <mesh geometry={grass} material={inkMaterial(0.14)} />
      </mesh>
      <mesh geometry={rock} position={[0, top - 2.4, 0]} receiveShadow>
        <meshToonMaterial vertexColors gradientMap={toonRamp()} />
        <mesh geometry={rock} material={inkMaterial(0.18)} />
      </mesh>
      {falls.map(({ a, mat }) => (
        <mesh key={a} position={[Math.cos(a) * 30.6, top - 23, Math.sin(a) * 30.6]} rotation-y={-a + Math.PI / 2} material={mat}>
          <planeGeometry args={[4.2, 44]} />
        </mesh>
      ))}
      <Instanced geo={trunkGeo} items={treeItems.trunks} color="#8a5a34" ink={0.06} shadows />
      <Instanced geo={crownGeo} items={treeItems.crowns} color="#4fbf53" ink={0.05} shadows />
    </group>
  );
}

// ---------------------------------------------------------------------------
// A ring of small islands with toon towns.
// ---------------------------------------------------------------------------

function MiniIslands({ count }: { count: number }) {
  const data = useMemo(() => {
    const tops: Inst[] = [];
    const rocks: Inst[] = [];
    const houses: Inst[] = [];
    const roofs: Inst[] = [];
    const crowns: Inst[] = [];
    const palette = ['#ff6b57', '#ffd23f', '#4cc3ff', '#b18cff', '#ff7ab6', '#fff4dc', '#7ae582'];
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + rnd() * 0.4;
      const r = 78 + rnd() * 90;
      const y = -38 + rnd() * 55;
      const R = 6 + rnd() * 6;
      const c = new Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
      tops.push({ p: c.clone(), s: new Vector3(R, 1.6, R) });
      rocks.push({ p: c.clone().add(new Vector3(0, -0.8, 0)), s: new Vector3(R * 0.95, R * 1.3, R * 0.95), r: rnd() * 6 });
      const nh = 2 + Math.floor(rnd() * 4);
      for (let h = 0; h < nh; h++) {
        const ha = rnd() * Math.PI * 2;
        const hr = rnd() * R * 0.6;
        const w = 1.4 + rnd() * 1.2;
        const hh = 1.4 + rnd() * 2.6;
        const hp = c.clone().add(new Vector3(Math.cos(ha) * hr, 0.8 + hh / 2, Math.sin(ha) * hr));
        houses.push({ p: hp, s: new Vector3(w, hh, w), r: rnd() * 3, c: palette[Math.floor(rnd() * palette.length)] });
        roofs.push({ p: hp.clone().add(new Vector3(0, hh / 2 + 0.55, 0)), s: new Vector3(w * 0.9, 1.1, w * 0.9), r: Math.PI / 4, c: rnd() < 0.5 ? '#e2513a' : '#3157c9' });
      }
      for (let t = 0; t < 3; t++) {
        const ta = rnd() * Math.PI * 2;
        const tr = R * (0.55 + rnd() * 0.35);
        const s = 1 + rnd() * 0.8;
        crowns.push({ p: c.clone().add(new Vector3(Math.cos(ta) * tr, 1.6 + s, Math.sin(ta) * tr)), s: new Vector3(s, s * 1.2, s), c: '#4fbf53' });
      }
    }
    return { tops, rocks, houses, roofs, crowns };
  }, [count]);
  const topGeo = useMemo(() => new CylinderGeometry(1, 0.92, 1, 24), []);
  const rockGeo = useMemo(() => {
    const g = new ConeGeometry(1, 1, 9, 1, true);
    g.rotateX(Math.PI);
    g.translate(0, -0.5, 0);
    return g;
  }, []);
  const boxGeo = useMemo(() => new BoxGeometry(1, 1, 1), []);
  const roofGeo = useMemo(() => new ConeGeometry(0.75, 1, 4), []);
  const ballGeo = useMemo(() => new SphereGeometry(1, 14, 10), []);
  return (
    <group>
      <Instanced geo={topGeo} items={data.tops} color="#76d36a" ink={0.06} />
      <Instanced geo={rockGeo} items={data.rocks} color="#a26e44" ink={0.05} />
      <Instanced geo={boxGeo} items={data.houses} color="#fff4dc" ink={0.05} />
      <Instanced geo={roofGeo} items={data.roofs} color="#e2513a" ink={0.05} />
      <Instanced geo={ballGeo} items={data.crowns} color="#4fbf53" ink={0.06} />
    </group>
  );
}

// ---------------------------------------------------------------------------
// Hot-air balloons, a blimp with a banner, and birds.
// ---------------------------------------------------------------------------

function stripes(a: string, b: string) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d')!;
  for (let k = 0; k < 8; k++) {
    g.fillStyle = k % 2 ? a : b;
    g.fillRect(k * 32, 0, 32, 64);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function Balloon({ colors, radius, height, speed, phase }: { colors: [string, string]; radius: number; height: number; speed: number; phase: number }) {
  const ref = useRef<Group>(null);
  const obj = useMemo(() => {
    const g = new Group();
    const env = new Mesh(new SphereGeometry(3, 28, 20), new MeshToonMaterial({ map: stripes(colors[0], colors[1]), gradientMap: toonRamp() }));
    env.scale.set(1, 1.18, 1);
    env.position.y = 4.6;
    const neck = new Mesh(new CylinderGeometry(1.1, 0.5, 1.4, 16), toon(colors[1]));
    neck.position.y = 1.4;
    const basket = new Mesh(new BoxGeometry(1.2, 0.9, 1.2), toon('#a8743f'));
    basket.position.y = -0.5;
    g.add(env, neck, basket);
    for (const [x, z] of [
      [-0.5, -0.5],
      [0.5, -0.5],
      [-0.5, 0.5],
      [0.5, 0.5],
    ]) {
      const rope = new Mesh(new CylinderGeometry(0.03, 0.03, 1.6, 4), toon('#5a3a22'));
      rope.position.set(x, 0.6, z);
      rope.userData.noInk = true;
      g.add(rope);
    }
    return outline(g, 0.05);
  }, [colors]);
  useFrame((state) => {
    const t = state.clock.elapsedTime * speed + phase;
    ref.current?.position.set(Math.cos(t) * radius, height + Math.sin(t * 3) * 1.5, Math.sin(t) * radius);
  });
  return <primitive ref={ref} object={obj} />;
}

function Blimp() {
  const ref = useRef<Group>(null);
  const banner = useRef<Mesh>(null);
  const obj = useMemo(() => {
    const g = new Group();
    const hull = new Mesh(new SphereGeometry(2.6, 32, 20), toon('#f2f4f7'));
    hull.scale.set(3.2, 1, 1);
    const band = new Mesh(new CylinderGeometry(2.65, 2.65, 1.2, 32, 1, true), toon('#ff6b57'));
    band.rotation.z = Math.PI / 2;
    band.scale.set(1, 1, 1);
    const gondola = new Mesh(new BoxGeometry(2.6, 0.9, 1.1), toon('#3157c9'));
    gondola.position.y = -2.6;
    g.add(hull, band, gondola);
    for (const [y, z, rz] of [
      [1.6, 0, 0],
      [-1.6, 0, 0],
      [0, 1.6, Math.PI / 2],
      [0, -1.6, Math.PI / 2],
    ]) {
      const fin = new Mesh(new BoxGeometry(2.2, 0.18, 1.6), toon('#ff6b57'));
      fin.position.set(-7.4, y, z);
      fin.rotation.x = rz;
      g.add(fin);
    }
    return outline(g, 0.06);
  }, []);
  const bannerTex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 192;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff4dc';
    g.fillRect(0, 0, 1024, 192);
    g.strokeStyle = '#2a1a14';
    g.lineWidth = 14;
    g.strokeRect(7, 7, 1010, 178);
    g.font = '400 118px "Lilita One", system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#e2513a';
    g.fillText('MARKET POWER', 512, 102);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, []);
  useFrame((state) => {
    const t = state.clock.elapsedTime * 0.05;
    const r = 96;
    if (ref.current) {
      ref.current.position.set(Math.cos(t) * r, 34 + Math.sin(t * 4) * 2, Math.sin(t) * r);
      ref.current.rotation.y = -t - Math.PI / 2;
    }
    if (banner.current) banner.current.rotation.x = Math.sin(state.clock.elapsedTime * 3) * 0.12;
  });
  return (
    <group ref={ref}>
      <primitive object={obj} />
      <mesh ref={banner} position={[-17, -0.6, 0]}>
        <planeGeometry args={[14, 2.6, 8, 1]} />
        <meshBasicMaterial map={bannerTex} side={DoubleSide} />
      </mesh>
      <mesh position={[-9.8, -0.6, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.04, 0.04, 2.6, 4]} />
        <meshBasicMaterial color="#2a1a14" />
      </mesh>
    </group>
  );
}

function Birds({ count }: { count: number }) {
  const ref = useRef<InstancedMesh>(null);
  const geo = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, -1, 0.15, -0.35, -0.2, 0, 0.1, 0, 0, 0, 1, 0.15, -0.35, 0.2, 0, 0.1]), 3));
    g.computeVertexNormals();
    return g;
  }, []);
  const birds = useMemo(
    () =>
      Array.from({ length: count }, (_, k) => {
        const flock = Math.floor(k / 7);
        return { flock, off: new Vector3((k % 7) * 1.6 - 5, ((k % 7) % 2) * 0.8, Math.abs((k % 7) - 3) * 1.4), phase: rnd() * 6 };
      }),
    [count],
  );
  useFrame((state) => {
    const m = ref.current;
    if (!m) return;
    const t = state.clock.elapsedTime;
    birds.forEach((b, k) => {
      const a = t * (0.06 + b.flock * 0.015) + b.flock * 2.1;
      const r = 48 + b.flock * 16;
      dummy.position.set(Math.cos(a) * r + b.off.x, 14 + b.flock * 7 + b.off.y + Math.sin(t + b.flock) * 2, Math.sin(a) * r + b.off.z);
      dummy.rotation.set(0, -a, 0);
      const flap = Math.sin(t * 9 + b.phase);
      dummy.scale.set(1.1, flap * 1.2, 1.1);
      dummy.updateMatrix();
      m.setMatrixAt(k, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[geo, undefined, count]} frustumCulled={false}>
      <meshBasicMaterial color="#2a1a14" side={DoubleSide} />
    </instancedMesh>
  );
}

export function SkyIsland({ detail }: { detail: number }) {
  // detail 0 (phones) … 2 (desktop): how much of the world to draw.
  const balloons = useMemo(
    () =>
      [
        { colors: ['#ff6b57', '#ffd23f'], radius: 52, height: 9, speed: 0.05, phase: 0 },
        { colors: ['#4cc3ff', '#fff4dc'], radius: 66, height: 18, speed: 0.04, phase: 2 },
        { colors: ['#b18cff', '#ff7ab6'], radius: 58, height: -6, speed: 0.045, phase: 4 },
        { colors: ['#7ae582', '#ffd23f'], radius: 84, height: 26, speed: 0.035, phase: 1 },
        { colors: ['#ff7ab6', '#4cc3ff'], radius: 72, height: 2, speed: 0.03, phase: 5.2 },
      ] as { colors: [string, string]; radius: number; height: number; speed: number; phase: number }[],
    [],
  );
  return (
    <group>
      <MainIsland trees={detail >= 1 ? 34 : 20} />
      <Clouds clusters={detail >= 2 ? 44 : detail === 1 ? 30 : 18} />
      <MiniIslands count={detail >= 1 ? 9 : 5} />
      {balloons.slice(0, detail >= 1 ? 5 : 3).map((b, k) => (
        <Balloon key={k} {...b} />
      ))}
      <Blimp />
      <Birds count={detail >= 1 ? 21 : 14} />
    </group>
  );
}

