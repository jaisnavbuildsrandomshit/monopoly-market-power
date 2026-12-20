import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  RepeatWrapping,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  type Object3D,
} from 'three';
import { useFontsReady } from './CenterProps';
import { foliageMaterial, frondGeometry } from './foliage';
import { Kit } from './kit';
import { CEIL, CHANDELIERS, FLOOR_Y, lightState, NEONS, PENDANTS, ROOM, TABLE_HALF, TABLE_TOP, type Neon } from './lighting';

// The high-roller lounge at night: velvet walls over mahogany panelling, a coffered ceiling with crystal
// chandeliers, our own neon signs, a backlit bar, slot machines and a roulette table melting into the
// dark, and in the middle a felt card table under two low brass pendants. Everything is drawn in code.

export { FLOOR_Y, TABLE_HALF, TABLE_TOP };

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new CanvasTexture(c);
  if (srgb) t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function rng(seed: number) {
  let s = seed % 2147483647 || 7;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

const tile = (t: CanvasTexture, rx: number, ry: number) => {
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(rx, ry);
  return t;
};

// ---------------------------------------------------------------------------
// Surfaces.
// ---------------------------------------------------------------------------

/** Casino carpet: a deep burgundy ground, a gold lattice and teal medallions, worn soft. */
function carpet(): CanvasTexture {
  return canvas(512, 512, (g) => {
    g.fillStyle = '#3b0c16';
    g.fillRect(0, 0, 512, 512);
    const r = rng(11);
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = `rgba(${r() < 0.5 ? '20,0,6' : '90,24,34'},${0.25 * r()})`;
      g.fillRect(r() * 512, r() * 512, 1.5, 1.5);
    }
    g.strokeStyle = '#a7823a';
    g.lineWidth = 5;
    for (const o of [0, 256]) {
      g.beginPath();
      g.moveTo(o, 0);
      g.lineTo(o + 256, 256);
      g.lineTo(o, 512);
      g.lineTo(o - 256, 256);
      g.closePath();
      g.stroke();
    }
    const medal = (x: number, y: number) => {
      g.fillStyle = '#17474a';
      g.beginPath();
      g.arc(x, y, 58, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#c69b45';
      g.lineWidth = 4;
      g.stroke();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        g.fillStyle = k % 2 ? '#c69b45' : '#7a1d2a';
        g.beginPath();
        g.ellipse(x + Math.cos(a) * 30, y + Math.sin(a) * 30, 16, 7, a, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#e0b85c';
      g.beginPath();
      g.arc(x, y, 10, 0, Math.PI * 2);
      g.fill();
    };
    medal(256, 256);
    for (const [x, y] of [
      [0, 0],
      [512, 0],
      [0, 512],
      [512, 512],
    ])
      medal(x, y);
    g.fillStyle = '#c69b45';
    for (const [x, y] of [
      [256, 0],
      [0, 256],
      [512, 256],
      [256, 512],
    ]) {
      g.beginPath();
      g.arc(x, y, 9, 0, Math.PI * 2);
      g.fill();
    }
  });
}

/** Velvet damask: a deep red ground with a darker, slightly glossy flock pattern. */
function damask(): CanvasTexture {
  return canvas(512, 512, (g) => {
    g.fillStyle = '#5c0f1c';
    g.fillRect(0, 0, 512, 512);
    g.fillStyle = '#430913';
    const motif = (cx: number, cy: number, s: number) => {
      g.save();
      g.translate(cx, cy);
      g.scale(s, s);
      g.beginPath();
      g.moveTo(0, -120);
      g.bezierCurveTo(60, -80, 70, -20, 20, 10);
      g.bezierCurveTo(80, 30, 70, 100, 0, 130);
      g.bezierCurveTo(-70, 100, -80, 30, -20, 10);
      g.bezierCurveTo(-70, -20, -60, -80, 0, -120);
      g.fill();
      for (const sx of [-1, 1]) {
        g.beginPath();
        g.ellipse(sx * 62, -10, 26, 52, sx * 0.5, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    };
    motif(128, 128, 0.85);
    motif(384, 384, 0.85);
    motif(384, -128, 0.85);
    motif(-128, 384, 0.85);
    motif(128, 640, 0.85);
    motif(640, 128, 0.85);
    const r = rng(5);
    for (let i = 0; i < 5000; i++) {
      g.fillStyle = `rgba(255,120,140,${0.03 * r()})`;
      g.fillRect(r() * 512, r() * 512, 1, 2);
    }
  });
}

/** Mahogany: red-brown with long grain lines and a few darker figure streaks. */
function mahogany(): CanvasTexture {
  return canvas(512, 512, (g) => {
    const grad = g.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0, '#3d1a10');
    grad.addColorStop(0.5, '#4a2014');
    grad.addColorStop(1, '#391710');
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 512);
    const r = rng(3);
    for (let i = 0; i < 160; i++) {
      const x = r() * 512;
      g.strokeStyle = `rgba(${r() < 0.6 ? '20,6,2' : '110,52,30'},${0.12 + 0.2 * r()})`;
      g.lineWidth = 0.5 + r() * 2.5;
      g.beginPath();
      g.moveTo(x, 0);
      for (let y = 0; y <= 512; y += 32) g.lineTo(x + Math.sin(y * 0.02 + i) * 5 * r(), y);
      g.stroke();
    }
  });
}

/** The card table's felt: deep green with fibres, gold lines round the board and a chip ring at each seat. */
function felt(): CanvasTexture {
  const S = 2048;
  const k = S / (TABLE_HALF * 2);
  return canvas(S, S, (g) => {
    const grad = g.createRadialGradient(S / 2, S / 2, S * 0.1, S / 2, S / 2, S * 0.75);
    grad.addColorStop(0, '#13553b');
    grad.addColorStop(1, '#0b3a28');
    g.fillStyle = grad;
    g.fillRect(0, 0, S, S);
    const r = rng(17);
    for (let i = 0; i < 60000; i++) {
      g.fillStyle = r() < 0.5 ? `rgba(0,20,10,${0.18 * r()})` : `rgba(80,160,120,${0.08 * r()})`;
      const x = r() * S;
      const y = r() * S;
      g.fillRect(x, y, 1 + r() * 2, 1);
    }
    g.strokeStyle = '#c9a24e';
    g.lineWidth = 6;
    const ring = (half: number) => g.strokeRect(S / 2 - half * k, S / 2 - half * k, half * 2 * k, half * 2 * k);
    ring(14.4);
    g.lineWidth = 2.5;
    ring(15.2);
    ring(25.2);
    g.fillStyle = '#c9a24e';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `700 ${Math.round(1.25 * k)}px "Bricolage Grotesque", system-ui, sans-serif`;
    for (let s = 0; s < 4; s++) {
      g.save();
      g.translate(S / 2, S / 2);
      g.rotate((s * Math.PI) / 2);
      // A chip ring in front of each seat and the house rule printed in gold.
      g.beginPath();
      g.arc(-9 * k, 21.5 * k, 2.4 * k, 0, Math.PI * 2);
      g.lineWidth = 3;
      g.stroke();
      g.fillText('HIGH  ROLLERS  ONLY', 0, 23.6 * k);
      g.restore();
    }
  });
}

/** Three reels of our own symbols for a slot machine's glass, glowing. */
function slotScreen(seed: number): CanvasTexture {
  return canvas(256, 160, (g) => {
    g.fillStyle = '#120812';
    g.fillRect(0, 0, 256, 160);
    const r = rng(seed);
    const symbols = ['7', '$', '★', '♦', 'BAR', '♣'];
    const colors = ['#ff3b3b', '#58ff9a', '#ffd23f', '#5fd3ff', '#ffffff', '#ff7ad9'];
    for (let c = 0; c < 3; c++) {
      const x = 20 + c * 76;
      const grad = g.createLinearGradient(0, 18, 0, 142);
      grad.addColorStop(0, '#5c4a54');
      grad.addColorStop(0.5, '#fff8ec');
      grad.addColorStop(1, '#5c4a54');
      g.fillStyle = grad;
      g.fillRect(x, 18, 64, 124);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      for (let row = -1; row <= 1; row++) {
        const i = Math.floor(r() * symbols.length);
        const sym = symbols[i];
        g.fillStyle = colors[i] === '#ffffff' ? '#1a1a1a' : colors[i];
        g.font = `800 ${sym === 'BAR' ? 22 : 40}px "Bricolage Grotesque", system-ui, sans-serif`;
        g.fillText(sym, x + 32, 80 + row * 44);
      }
    }
    g.strokeStyle = '#ffcf5a';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(10, 80);
    g.lineTo(246, 80);
    g.stroke();
  });
}

/** A neon sign: glowing tubes of the text on a transparent ground. */
function neonTexture(n: Neon): CanvasTexture {
  const W = 1024;
  const H = Math.round((W * 0.26 * 90) / n.w);
  return canvas(W, Math.max(180, H), (g) => {
    const h = Math.max(180, H);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let size = Math.round(h * 0.62);
    g.font = `800 ${size}px "Bricolage Grotesque", system-ui, sans-serif`;
    while (g.measureText(n.text).width > W * 0.9 && size > 20) {
      size -= 4;
      g.font = `800 ${size}px "Bricolage Grotesque", system-ui, sans-serif`;
    }
    g.lineJoin = 'round';
    // The glow halo, then the coloured tube, then the hot white core.
    for (const [blur, width, alpha] of [
      [40, 14, 0.5],
      [18, 9, 0.8],
    ] as const) {
      g.shadowColor = n.color;
      g.shadowBlur = blur;
      g.strokeStyle = n.color;
      g.globalAlpha = alpha;
      g.lineWidth = width;
      g.strokeText(n.text, W / 2, h / 2);
    }
    g.globalAlpha = 1;
    g.shadowBlur = 6;
    g.lineWidth = 3.5;
    g.strokeStyle = '#fff6ea';
    g.strokeText(n.text, W / 2, h / 2);
    // A thin neon border.
    g.shadowBlur = 16;
    g.lineWidth = 5;
    g.strokeStyle = n.color;
    g.strokeRect(14, 14, W - 28, h - 28);
  });
}

// ---------------------------------------------------------------------------
// The card table under the pendants.
// ---------------------------------------------------------------------------

function CasinoTable() {
  const ready = useFontsReady();
  const feltMap = useMemo(() => (ready ? felt() : null), [ready]);
  const parts = useMemo(() => {
    const leather = new MeshPhysicalMaterial({ color: '#2a120c', roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.35, sheen: 0.5, sheenColor: '#8a4a30', sheenRoughness: 0.5 });
    const brass = new MeshStandardMaterial({ color: '#c9a04e', metalness: 1, roughness: 0.28 });
    const wood = new MeshPhysicalMaterial({ map: tile(mahogany(), 2, 1), roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2 });
    const kit = new Kit();
    const R = 1.7;
    const edge = TABLE_HALF - R;
    const y = TABLE_TOP + 0.55;
    // The padded leather rail: four bolsters and rounded corners.
    for (let s = 0; s < 4; s++) {
      const a = (s * Math.PI) / 2;
      const cap = new CapsuleGeometry(R, edge * 2, 8, 24);
      cap.rotateZ(Math.PI / 2);
      kit.add(cap, leather, Math.sin(a) * edge, y, Math.cos(a) * edge, a);
    }
    // Tufting buttons along the rail.
    for (let s = 0; s < 4; s++) {
      const a = (s * Math.PI) / 2;
      for (let t = -edge + 3; t <= edge - 3; t += 4.4) {
        const x = Math.cos(a) * t + Math.sin(a) * (edge + 0.2);
        const z = -Math.sin(a) * t + Math.cos(a) * (edge + 0.2);
        kit.ball(brass, 0.2, x, y + R * 0.92, z);
      }
    }
    // Brass edge band and a mahogany apron below.
    kit.box(TABLE_HALF * 2 + 0.6, 0.5, TABLE_HALF * 2 + 0.6, brass, 0, TABLE_TOP - 1.3, 0);
    kit.box(TABLE_HALF * 2 - 1, 3.4, TABLE_HALF * 2 - 1, wood, 0, TABLE_TOP - 4.7, 0);
    // A fluted pedestal on a stepped foot.
    kit.cyl(7.5, 9, TABLE_TOP - 4.7 - (FLOOR_Y + 3.2), wood, 0, FLOOR_Y + 3.2, 0, 32);
    kit.cyl(9.4, 9.4, 0.7, brass, 0, TABLE_TOP - 5.4, 0, 32);
    kit.cyl(19, 22, 2.4, wood, 0, FLOOR_Y + 0.8, 0, 40);
    kit.cyl(22.2, 22.2, 0.8, brass, 0, FLOOR_Y, 0, 40);
    return { obj: kit.build(), base: new BoxGeometry(TABLE_HALF * 2 - 2, 1.6, TABLE_HALF * 2 - 2) };
  }, []);
  return (
    <group>
      <primitive object={parts.obj} />
      <mesh geometry={parts.base} position={[0, TABLE_TOP - 0.8, 0]} receiveShadow castShadow>
        <meshStandardMaterial color="#0d3b29" roughness={1} />
      </mesh>
      {feltMap ? (
        <mesh rotation-x={-Math.PI / 2} position={[0, TABLE_TOP + 0.01, 0]} receiveShadow>
          <planeGeometry args={[TABLE_HALF * 2 - 2, TABLE_HALF * 2 - 2]} />
          <meshPhysicalMaterial map={feltMap} roughness={0.95} sheen={1} sheenColor="#4fb88a" sheenRoughness={0.6} />
        </mesh>
      ) : null}
    </group>
  );
}

/** The two low pendants: green enamel shades, brass rods to the ceiling and a glowing bulb inside. */
function Pendants() {
  const geo = useMemo(() => {
    const pts = [
      [0.6, 3.2],
      [1.4, 3.0],
      [2.6, 2.2],
      [4.2, 0.8],
      [5.4, 0],
      [5.5, -0.15],
    ].map(([r, y]) => new Vector2(r, y));
    return new LatheGeometry(pts, 48);
  }, []);
  const mats = useMemo(
    () => ({
      shade: new MeshPhysicalMaterial({ color: '#0f3d2c', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.12, side: DoubleSide }),
      inner: new MeshBasicMaterial({ color: new Color('#fff1d6').multiplyScalar(1.6), side: DoubleSide, toneMapped: false }),
      brass: new MeshStandardMaterial({ color: '#c9a04e', metalness: 1, roughness: 0.3 }),
      bulb: new MeshBasicMaterial({ color: new Color('#fff4e0').multiplyScalar(6), toneMapped: false }),
    }),
    [],
  );
  const bulbs = useRef<Mesh[]>([]);
  useFrame(() => {
    const p = lightState.pendantPower;
    for (const b of bulbs.current) if (b) (b.material as MeshBasicMaterial).color.copy(lightState.pendantColor).multiplyScalar(6 * p);
  });
  return (
    <group>
      {PENDANTS.map((p, i) => (
        <group key={i} position={[p.x, p.y, p.z]}>
          <mesh geometry={geo} material={mats.shade} castShadow={false} />
          <mesh geometry={geo} material={mats.inner} scale={[0.97, 0.97, 0.97]} position-y={-0.08} />
          <mesh
            ref={(m) => {
              if (m) bulbs.current[i] = m;
            }}
            position-y={1.2}
            material={mats.bulb}
          >
            <sphereGeometry args={[0.9, 16, 12]} />
          </mesh>
          <mesh position-y={3.6} material={mats.brass}>
            <cylinderGeometry args={[0.7, 0.9, 1.2, 16]} />
          </mesh>
          <mesh position-y={(CEIL - p.y) / 2 + 3.6} material={mats.brass}>
            <cylinderGeometry args={[0.16, 0.16, CEIL - p.y - 4, 8]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------
// The room.
// ---------------------------------------------------------------------------

const WAINSCOT = 5; // top of the panelling (y)

function Room() {
  const built = useMemo(() => {
    const W = ROOM * 2;
    const wallH = CEIL - FLOOR_Y;
    const velvet = new MeshPhysicalMaterial({ map: tile(damask(), 7, 2.2), roughness: 0.85, sheen: 1, sheenColor: '#ff6a7c', sheenRoughness: 0.45 });
    const wood = new MeshPhysicalMaterial({ map: tile(mahogany(), 4, 1), roughness: 0.4, clearcoat: 0.7, clearcoatRoughness: 0.25 });
    const panel = new MeshPhysicalMaterial({ map: tile(mahogany(), 1, 1), roughness: 0.35, clearcoat: 0.9, clearcoatRoughness: 0.2, color: '#d8b8a8' });
    const brass = new MeshStandardMaterial({ color: '#c9a04e', metalness: 1, roughness: 0.3 });
    const ceilingMat = new MeshStandardMaterial({ color: '#1c0e12', roughness: 0.9 });
    const coffer = new MeshPhysicalMaterial({ map: tile(mahogany(), 6, 1), roughness: 0.45, clearcoat: 0.5, color: '#c8a090' });
    const kit = new Kit();
    for (let s = 0; s < 4; s++) {
      const ry = (s * Math.PI) / 2;
      const c = Math.cos(ry);
      const sn = Math.sin(ry);
      // In the wall's frame x runs along it and the wall faces +z (into the room) at z = -ROOM.
      const place = (geo: BoxGeometry | CylinderGeometry, m: MeshStandardMaterial, x: number, y: number, z: number, rz = 0) => {
        kit.add(geo, m, x * c + z * sn, y, -x * sn + z * c, ry, 0, rz);
      };
      // Velvet above, mahogany wainscot below, a brass rail between and a skirting board at the floor.
      place(new BoxGeometry(W, CEIL - WAINSCOT, 1), velvet, 0, (CEIL + WAINSCOT) / 2, -ROOM - 0.5);
      place(new BoxGeometry(W, WAINSCOT - FLOOR_Y, 2), wood, 0, (WAINSCOT + FLOOR_Y) / 2, -ROOM + 0.5);
      place(new BoxGeometry(W, 1.2, 3.4), wood, 0, WAINSCOT + 0.6, -ROOM + 1.2);
      const rail = new CylinderGeometry(0.5, 0.5, W, 10);
      place(rail, brass, 0, WAINSCOT + 1.6, -ROOM + 2.6, Math.PI / 2);
      place(new BoxGeometry(W, 4, 2.6), wood, 0, FLOOR_Y + 2, -ROOM + 1.8);
      // Raised panels in the wainscot and pilasters with sconces up the velvet.
      for (let x = -ROOM + 25; x < ROOM - 10; x += 50) {
        place(new BoxGeometry(40, 30, 1), panel, x, (WAINSCOT + FLOOR_Y) / 2 + 1, -ROOM + 1.8);
        place(new BoxGeometry(7, wallH - 4, 3.2), wood, x - 25, (CEIL + FLOOR_Y) / 2, -ROOM + 1.6);
      }
      // A crown moulding under the ceiling.
      place(new BoxGeometry(W, 4, 4.5), wood, 0, CEIL - 2, -ROOM + 2.2);
    }
    // Coffered ceiling: a grid of deep mahogany beams.
    for (let v = -ROOM + 50; v < ROOM; v += 50) {
      kit.box(W, 7, 5, coffer, 0, CEIL - 7, v);
      kit.box(5, 7, W, coffer, v, CEIL - 7, 0);
    }
    const obj = kit.build();
    return { obj, ceilingMat, W };
  }, []);
  const floorMat = useMemo(() => new MeshPhysicalMaterial({ map: tile(carpet(), 14, 14), roughness: 0.96, sheen: 0.6, sheenColor: '#a0303c', sheenRoughness: 0.8 }), []);
  return (
    <group>
      <primitive object={built.obj} />
      <mesh rotation-x={-Math.PI / 2} position={[0, FLOOR_Y, 0]} material={floorMat} receiveShadow>
        <planeGeometry args={[built.W, built.W]} />
      </mesh>
      <mesh rotation-x={Math.PI / 2} position={[0, CEIL, 0]} material={built.ceilingMat}>
        <planeGeometry args={[built.W, built.W]} />
      </mesh>
      {/* A warm cove light along the crown moulding. */}
      {[0, 1, 2, 3].map((s) => (
        <mesh key={s} rotation-y={(s * Math.PI) / 2} position={[Math.sin((s * Math.PI) / 2) * -(ROOM - 4.8), CEIL - 4.4, Math.cos((s * Math.PI) / 2) * -(ROOM - 4.8)]}>
          <boxGeometry args={[built.W - 10, 0.5, 0.3]} />
          <meshBasicMaterial color={new Color('#ffb46b').multiplyScalar(1.4)} toneMapped={false} />
        </mesh>
      ))}
      <Sconces />
    </group>
  );
}

/** Brass wall sconces with glowing tulip shades on every pilaster. */
function Sconces() {
  const spots = useMemo(() => {
    const out: { x: number; z: number; ry: number }[] = [];
    for (let s = 0; s < 4; s++) {
      const ry = (s * Math.PI) / 2;
      for (let x = -ROOM + 50; x < ROOM - 10; x += 100) {
        const z = -ROOM + 4.5;
        out.push({ x: x * Math.cos(ry) + z * Math.sin(ry), z: -x * Math.sin(ry) + z * Math.cos(ry), ry });
      }
    }
    return out;
  }, []);
  const mat = useMemo(() => new MeshBasicMaterial({ color: new Color('#ffcf94').multiplyScalar(2.2), toneMapped: false }), []);
  return (
    <group>
      {spots.map((p, i) => (
        <group key={i} position={[p.x, 52, p.z]} rotation-y={p.ry}>
          <mesh material={mat} position-y={2.5}>
            <cylinderGeometry args={[2.2, 1.2, 4, 16, 1, true]} />
          </mesh>
          <mesh position={[0, 0, -1.5]}>
            <boxGeometry args={[0.6, 0.6, 3]} />
            <meshStandardMaterial color="#c9a04e" metalness={1} roughness={0.3} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Neons() {
  const ready = useFontsReady();
  const signs = useMemo(
    () =>
      ready
        ? NEONS.map((n) => {
            const tex = neonTexture(n);
            const h = (n.w * tex.image.height) / tex.image.width;
            const mat = new MeshBasicMaterial({ map: tex, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
            return { n, h, mat };
          })
        : [],
    [ready],
  );
  useFrame(() => {
    const p = lightState.neonPower;
    for (const s of signs) s.mat.color.setScalar(2.6 * p);
  });
  return (
    <group>
      {signs.map(({ n, h, mat }) => (
        <group key={n.text} position={[n.x, n.y, n.z]} rotation-y={n.ry}>
          <mesh position-z={-0.6}>
            <boxGeometry args={[n.w + 6, h + 4, 1]} />
            <meshStandardMaterial color="#0c0709" roughness={0.6} />
          </mesh>
          <mesh material={mat} position-z={0.2}>
            <planeGeometry args={[n.w, h]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Chandeliers() {
  const built = useMemo(() => {
    const brass = new MeshStandardMaterial({ color: '#d4ab55', metalness: 1, roughness: 0.22 });
    const crystal = new MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.02, metalness: 0.1, clearcoat: 1, iridescence: 0.7, iridescenceIOR: 1.6, envMapIntensity: 3, emissive: '#ffe2b8', emissiveIntensity: 0.25 });
    const bulb = new MeshBasicMaterial({ color: new Color('#ffe3b3').multiplyScalar(4), toneMapped: false });
    const drop = new OctahedronGeometry(1, 0);
    drop.scale(0.55, 1.3, 0.55);
    drop.userData.shared = true;
    const kit = new Kit();
    for (const c of CHANDELIERS) {
      kit.rod(brass, 0.25, [c.x, CEIL, c.z], [c.x, c.y + 6, c.z]);
      for (let tier = 0; tier < 3; tier++) {
        const r = (16 - tier * 4.5) * c.s;
        const y = c.y - tier * 5;
        kit.add(new TorusGeometry(r, 0.35, 8, 48), brass, c.x, y, c.z, 0, Math.PI / 2);
        const n = Math.round(r * 2.2);
        for (let k = 0; k < n; k++) {
          const a = (k / n) * Math.PI * 2;
          kit.put(drop, crystal, c.x + Math.cos(a) * r, y - 2.2, c.z + Math.sin(a) * r, 1, 1, 1, a);
          kit.put(drop, crystal, c.x + Math.cos(a) * r, y - 4.8, c.z + Math.sin(a) * r, 0.7, 0.7, 0.7, a);
          if (k % 3 === 0) kit.ball(bulb, 0.6, c.x + Math.cos(a) * r, y + 1, c.z + Math.sin(a) * r, 1.4);
        }
      }
      kit.put(drop, crystal, c.x, c.y - 16, c.z, 2.4, 2.4, 2.4);
    }
    const obj = kit.build();
    obj.traverse((o) => {
      o.castShadow = false;
    });
    return obj;
  }, []);
  return <primitive object={built} />;
}

// ---------------------------------------------------------------------------
// Set pieces: slot machines, roulette, the bar and the palms.
// ---------------------------------------------------------------------------

const SLOTS: { x: number; z: number; ry: number; seed: number }[] = [
  ...[-120, -78, -36, 36, 78, 120].map((z, i) => ({ x: -184, z, ry: Math.PI / 2, seed: i + 1 })),
  ...[-110, -68, 68, 110].map((x, i) => ({ x, z: 184, ry: Math.PI, seed: i + 11 })),
];

function SlotMachines() {
  const ready = useFontsReady();
  const built = useMemo(() => {
    const lacquers = ['#7a0f1f', '#3b1466', '#0f3a5c'].map((c) => new MeshPhysicalMaterial({ color: c, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08, metalness: 0.3 }));
    const chrome = new MeshStandardMaterial({ color: '#e6e6ea', metalness: 1, roughness: 0.12 });
    const black = new MeshStandardMaterial({ color: '#0b0a0c', roughness: 0.4 });
    const knob = new MeshPhysicalMaterial({ color: '#d1142a', roughness: 0.15, clearcoat: 1 });
    // An arched top: a half cylinder running front to back, its round side up.
    const arch = new CylinderGeometry(15, 15, 20, 32, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2);
    const kit = new Kit();
    SLOTS.forEach((s, i) => {
      const lac = lacquers[i % 3];
      const local = (x: number, y: number, z: number): [number, number, number] => [s.x + x * Math.cos(s.ry) + z * Math.sin(s.ry), y, s.z - x * Math.sin(s.ry) + z * Math.cos(s.ry)];
      const at = (geo: BoxGeometry | CylinderGeometry | SphereGeometry, m: MeshStandardMaterial, x: number, y: number, z: number) => {
        const [wx, wy, wz] = local(x, y, z);
        kit.add(geo, m, wx, wy, wz, s.ry);
      };
      at(new BoxGeometry(30, 34, 24), black, 0, FLOOR_Y + 17, 0);
      at(new BoxGeometry(31, 4, 25), chrome, 0, FLOOR_Y + 35, 0.5);
      at(new BoxGeometry(30, 50, 20), lac, 0, FLOOR_Y + 62, -2);
      at(arch, lac, 0, FLOOR_Y + 87, -2);
      at(new BoxGeometry(26, 3, 9), chrome, 0, FLOOR_Y + 37.5, 9);
      // The pull handle on the right.
      at(new CylinderGeometry(0.8, 0.8, 22, 10), chrome, 16.5, FLOOR_Y + 66, 0);
      at(new SphereGeometry(2.4, 16, 12), knob, 16.5, FLOOR_Y + 78, 0);
    });
    return { obj: kit.build() };
  }, []);
  const screens = useMemo(() => (ready ? SLOTS.map((s) => new MeshBasicMaterial({ map: slotScreen(s.seed * 7), toneMapped: false, color: new Color(1.4, 1.4, 1.4) })) : []), [ready]);
  const toppers = useMemo(() => SLOTS.map((_, i) => new MeshBasicMaterial({ color: new Color(['#ff3d6e', '#ffd23f', '#4ff0ff'][i % 3]), toneMapped: false })), []);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    toppers.forEach((m, i) => {
      const blink = 0.55 + 0.45 * Math.sin(t * (2.2 + (i % 4) * 0.7) + i * 1.9);
      m.color.set(['#ff3d6e', '#ffd23f', '#4ff0ff'][i % 3]).multiplyScalar(1.2 + 2.6 * blink * lightState.neonPower);
    });
  });
  return (
    <group>
      <primitive object={built.obj} />
      {SLOTS.map((s, i) => (
        <group key={i} position={[s.x, 0, s.z]} rotation-y={s.ry}>
          {screens[i] ? (
            <mesh position={[0, FLOOR_Y + 66, 8.1]} material={screens[i]}>
              <planeGeometry args={[22, 14]} />
            </mesh>
          ) : null}
          <mesh position={[0, FLOOR_Y + 98, -2]} material={toppers[i]}>
            <boxGeometry args={[24, 5, 12]} />
          </mesh>
          {[-8, 0, 8].map((x) => (
            <mesh key={x} position={[x, FLOOR_Y + 39.4, 10]} material={toppers[(i + x / 8 + 3) % toppers.length]}>
              <cylinderGeometry args={[1.4, 1.4, 0.8, 16]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function Roulette() {
  const wheel = useRef<Object3D>(null);
  const built = useMemo(() => {
    const wood = new MeshPhysicalMaterial({ map: tile(mahogany(), 2, 1), roughness: 0.35, clearcoat: 0.8 });
    const feltM = new MeshStandardMaterial({ color: '#0e4a33', roughness: 1 });
    const brass = new MeshStandardMaterial({ color: '#c9a04e', metalness: 1, roughness: 0.3 });
    const kit = new Kit();
    const cx = 148;
    const cz = -40;
    kit.box(44, 4, 104, wood, cx, TABLE_TOP - 4, cz);
    kit.box(40, 0.6, 100, feltM, cx, TABLE_TOP, cz);
    for (const [x, z] of [
      [-18, -46],
      [18, -46],
      [-18, 46],
      [18, 46],
    ])
      kit.cyl(2, 2.4, TABLE_TOP - 4 - FLOOR_Y, wood, cx + x, FLOOR_Y, cz + z, 16);
    kit.cyl(17, 15, 5, wood, cx, TABLE_TOP, cz - 30, 48);
    kit.add(new TorusGeometry(16.5, 0.6, 8, 64), brass, cx, TABLE_TOP + 5, cz - 30, 0, Math.PI / 2);
    // Velvet rope on brass posts round the table.
    for (let k = 0; k < 6; k++) {
      const z = cz - 60 + k * 24;
      kit.post(brass, 1, 34, cx - 34, FLOOR_Y, z, 12);
      kit.ball(brass, 1.8, cx - 34, FLOOR_Y + 35, z);
    }
    return { obj: kit.build(), center: [cx, TABLE_TOP + 5, cz - 30] as const };
  }, []);
  const wheelMap = useMemo(
    () =>
      canvas(512, 512, (g) => {
        g.translate(256, 256);
        const n = 37;
        for (let k = 0; k < n; k++) {
          g.beginPath();
          g.moveTo(0, 0);
          g.arc(0, 0, 250, (k / n) * Math.PI * 2, ((k + 1) / n) * Math.PI * 2);
          g.fillStyle = k === 0 ? '#0c7a3e' : k % 2 ? '#b3121f' : '#141012';
          g.fill();
        }
        g.fillStyle = '#5b2a14';
        g.beginPath();
        g.arc(0, 0, 150, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#d4ab55';
        g.lineWidth = 6;
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          g.beginPath();
          g.moveTo(0, 0);
          g.lineTo(Math.cos(a) * 150, Math.sin(a) * 150);
          g.stroke();
        }
      }),
    [],
  );
  useFrame((_, dt) => {
    if (wheel.current) wheel.current.rotation.y += dt * 0.6;
  });
  return (
    <group>
      <primitive object={built.obj} />
      <group ref={wheel} position={[built.center[0], built.center[1] - 0.6, built.center[2]]}>
        <mesh rotation-x={-Math.PI / 2} receiveShadow>
          <circleGeometry args={[15, 64]} />
          <meshPhysicalMaterial map={wheelMap} roughness={0.25} clearcoat={1} />
        </mesh>
        <mesh position-y={2}>
          <coneGeometry args={[2, 4, 16]} />
          <meshStandardMaterial color="#d4ab55" metalness={1} roughness={0.2} />
        </mesh>
      </group>
    </group>
  );
}

function Bar() {
  const built = useMemo(() => {
    const wood = new MeshPhysicalMaterial({ map: tile(mahogany(), 6, 1), roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 });
    const marble = new MeshPhysicalMaterial({ color: '#1a1416', roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });
    const brass = new MeshStandardMaterial({ color: '#c9a04e', metalness: 1, roughness: 0.28 });
    const glow = new MeshBasicMaterial({ color: new Color('#ff9a4a').multiplyScalar(0.75), toneMapped: false });
    const leather = new MeshPhysicalMaterial({ color: '#4a0f16', roughness: 0.45, clearcoat: 0.5 });
    const kit = new Kit();
    const z = -158;
    kit.box(190, 52, 16, wood, 0, FLOOR_Y, z);
    kit.box(196, 2.4, 20, marble, 0, FLOOR_Y + 52, z - 1);
    kit.add(new CylinderGeometry(0.8, 0.8, 186, 10), brass, 0, FLOOR_Y + 8, z + 10, 0, 0, Math.PI / 2);
    for (let x = -80; x <= 80; x += 32) {
      kit.post(brass, 0.9, 30, x, FLOOR_Y, z + 22, 12);
      kit.cyl(5.2, 5.2, 3.6, leather, x, FLOOR_Y + 30, z + 22, 24);
      kit.add(new TorusGeometry(4, 0.4, 8, 24), brass, x, FLOOR_Y + 12, z + 22, 0, Math.PI / 2);
    }
    // The back bar: a glowing panel behind three shelves of bottles.
    kit.box(170, 70, 1, glow, 0, FLOOR_Y + 62, -198.5);
    for (let s = 0; s < 3; s++) kit.box(172, 1.4, 10, wood, 0, FLOOR_Y + 60 + s * 20, -194);
    kit.box(180, 56, 12, wood, 0, FLOOR_Y, -192);
    const r = rng(23);
    const bottle = new LatheGeometry(
      [
        [0, 0],
        [2.2, 0],
        [2.3, 0.3],
        [2.3, 8],
        [2.0, 9],
        [0.9, 10.5],
        [0.8, 14],
        [0.95, 14.4],
        [0, 14.4],
      ].map(([a, b]) => new Vector2(a, b)),
      16,
    );
    bottle.userData.shared = true;
    const glassMats = ['#2c6b3a', '#7a3d12', '#d8d2c0', '#5c1020', '#c78d2c', '#2a3d6b'].map(
      (c) => new MeshPhysicalMaterial({ color: c, roughness: 0.05, metalness: 0, clearcoat: 1, transmission: 0, envMapIntensity: 2.5, emissive: c, emissiveIntensity: 0.35 }),
    );
    for (let s = 0; s < 3; s++) {
      for (let x = -80; x <= 80; x += 6 + r() * 2) {
        const sc = 0.8 + r() * 0.5;
        kit.put(bottle, glassMats[Math.floor(r() * glassMats.length)], x, FLOOR_Y + 60.7 + s * 20, -194, sc, sc * (0.9 + r() * 0.35), sc, r() * 6);
      }
    }
    return kit.build();
  }, []);
  return <primitive object={built} />;
}

function Palms() {
  const built = useMemo(() => {
    const brass = new MeshStandardMaterial({ color: '#b8913f', metalness: 1, roughness: 0.32 });
    const bark = new MeshStandardMaterial({ color: '#5a4030', roughness: 0.95 });
    const frond = foliageMaterial({ kind: 'frond', color: '#3d7a3a', sway: 0.012, translucency: 0.5, base: 0 });
    const kit = new Kit();
    const spots = [
      [-176, -176],
      [176, -176],
      [-176, 176],
      [176, 176],
      [-112, -168],
      [112, -168],
    ];
    spots.forEach(([x, z], i) => {
      kit.cyl(10, 7, 22, brass, x, FLOOR_Y, z, 32);
      kit.cyl(10.4, 10.4, 1.4, brass, x, FLOOR_Y + 22, z, 32);
      const h = 60 + (i % 3) * 12;
      for (let k = 0; k < 9; k++) kit.cyl(2.1 - k * 0.12, 2.3 - k * 0.12, h / 9, bark, x + Math.sin(k * 0.7) * 0.6, FLOOR_Y + 22 + (k * h) / 9, z, 10);
      // Fronds stay separate meshes: their sway pivots on the mesh origin, the top of the trunk.
      const fan = new Mesh(frondGeometry(14, i + 3, 34, 9), frond);
      fan.position.set(x, FLOOR_Y + 22 + h, z);
      fan.rotation.y = i * 0.9;
      fan.castShadow = true;
      kit.extras.push(fan);
    });
    return kit.build();
  }, []);
  return <primitive object={built} />;
}

/** The lounge, the table and every set piece around it. */
export function Lounge() {
  return (
    <group>
      <Room />
      <CasinoTable />
      <Pendants />
      <Neons />
      <Chandeliers />
      <SlotMachines />
      <Roulette />
      <Bar />
      <Palms />
    </group>
  );
}
