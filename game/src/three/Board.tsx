import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import {
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
  CanvasTexture,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Object3D,
  Path,
  Shape,
  Vector3,
  type Mesh,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GROUPS, OWNABLE, SPACES } from '../engine/board';
import { priceOf } from '../engine/wheel';
import { FONTS_READY } from '../fonts';
import { useGame } from '../store/gameStore';
import { BOARD, INNER, onTile, POSES, SURFACE_Y, WHEEL_R } from './layout';
import { AskLight } from './AskLight';
import { Marquee } from './Marquee';
import { wheelView } from './Wheel';
import { surfaces } from './surfaces';
import { Park } from './Park';
import { ATLAS, buildAtlas, cellOf } from './tileAtlas';

const GAP = 0.06;

/** One quad per tile face, UV-mapped into the atlas, all in a single geometry. */
function tileFaces(): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  POSES.forEach((p, i) => {
    const hw = p.w / 2 - GAP;
    const hd = p.d / 2 - GAP;
    const cell = cellOf(i);
    const u0 = cell.x / ATLAS;
    const u1 = (cell.x + cell.w) / ATLAS;
    const vTop = 1 - cell.y / ATLAS;
    const vBot = 1 - (cell.y + cell.h) / ATLAS;
    // Local corners: (u along texture x, n toward the centre = texture up).
    const corners: [number, number, number, number][] = [
      [-hw, -hd, u0, vBot],
      [hw, -hd, u1, vBot],
      [hw, hd, u1, vTop],
      [-hw, hd, u0, vTop],
    ];
    const base = pos.length / 3;
    const cos = Math.cos(p.rotY);
    const sin = Math.sin(p.rotY);
    for (const [lx, ly, tu, tv] of corners) {
      // Plane lies flat: local x → world x, texture up → local −z; then rotate about Y.
      const x0 = lx;
      const z0 = -ly;
      pos.push(p.x + x0 * cos + z0 * sin, SURFACE_Y, p.z - x0 * sin + z0 * cos);
      uv.push(tu, tv);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Thin enamel slabs under each tile face so the gaps show the lacquer below. */
function tileBodies(): BufferGeometry {
  const parts = POSES.map((p) => {
    const g = new RoundedBoxGeometry(p.w - GAP * 1.6, 0.08, p.d - GAP * 1.6, 1, 0.03);
    g.rotateY(p.rotY);
    g.translate(p.x, SURFACE_Y - 0.045, p.z);
    return g;
  });
  return mergeGeometries(parts)!;
}

/** The base: a rounded block with a round opening for the wheel. */
function slabGeometry(size: number, depth: number, bevel: number): ExtrudeGeometry {
  const a = size / 2 - bevel;
  const r = 0.3;
  const s = new Shape();
  s.moveTo(-a + r, -a).lineTo(a - r, -a);
  s.quadraticCurveTo(a, -a, a, -a + r).lineTo(a, a - r);
  s.quadraticCurveTo(a, a, a - r, a).lineTo(-a + r, a);
  s.quadraticCurveTo(-a, a, -a, a - r).lineTo(-a, -a + r);
  s.quadraticCurveTo(-a, -a, -a + r, -a);
  s.holes.push(new Path().absarc(0, 0, WHEEL_R + bevel + 0.05, 0, Math.PI * 2, true));
  const g = new ExtrudeGeometry(s, { depth: depth - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 5, curveSegments: 16 });
  g.translate(0, 0, -depth / 2 + bevel).rotateX(-Math.PI / 2);
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / size + 0.5, uv.getY(i) / size + 0.5);
  return g;
}

const dummy = new Object3D();
const UP = new Vector3(0, 1, 0);

/** Oiled walnut for the base frame. */
function walnutTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#5a3b26';
  g.fillRect(0, 0, 1024, 256);
  let seed = 3;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let k = 0; k < 140; k++) {
    const y = rnd() * 256;
    g.strokeStyle = rnd() < 0.55 ? `rgba(30,16,8,${0.12 + rnd() * 0.18})` : `rgba(140,96,60,${0.08 + rnd() * 0.12})`;
    g.lineWidth = 0.8 + rnd() * 2.4;
    g.beginPath();
    for (let x = 0; x <= 1024; x += 16) {
      const yy = y + Math.sin(x * (0.004 + rnd() * 0.0004) + k) * (2 + rnd() * 3);
      if (x === 0) g.moveTo(x, yy);
      else g.lineTo(x, yy);
    }
    g.stroke();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function Board({ atlas }: { atlas?: CanvasTexture }) {
  const texture = useMemo(() => atlas ?? buildAtlas(), [atlas]);
  const faces = useMemo(tileFaces, []);
  const bodies = useMemo(tileBodies, []);
  const slab = useMemo(() => slabGeometry(BOARD + 1.4, 1.1, 0.24), []);
  const rim = useMemo(() => new RoundedBoxGeometry(BOARD + 2.2, 0.5, BOARD + 2.2, 4, 0.22), []);
  const inlay = useMemo(() => {
    const t = 0.22;
    const L = INNER * 2 + t;
    const parts = [
      new RoundedBoxGeometry(L, 0.16, t, 1, 0.03).translate(0, 0.08, INNER - t / 2),
      new RoundedBoxGeometry(L, 0.16, t, 1, 0.03).translate(0, 0.08, -INNER + t / 2),
      new RoundedBoxGeometry(t, 0.16, L, 1, 0.03).translate(INNER - t / 2, 0.08, 0),
      new RoundedBoxGeometry(t, 0.16, L, 1, 0.03).translate(-INNER + t / 2, 0.08, 0),
    ];
    return mergeGeometries(parts)!;
  }, []);

  // A casino edition: black on top, gold sides on a lacquer plinth, gold kerbs round the square.
  const maps = useMemo(() => ({ walnut: walnutTexture(), rough: surfaces.smudge(3), wear: surfaces.wear(2) }), []);
  const slabMats = useMemo(() => {
    const lacquer = new MeshPhysicalMaterial({ color: '#120b0e', roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.3 });
    const top = new MeshStandardMaterial({ color: '#1a1215', roughness: 0.5 });
    // An extruded shape: its flat faces, then its sides.
    const gold = new MeshStandardMaterial({ color: '#80591f', metalness: 1, roughness: 0.55, envMapIntensity: 0.8 });
    return { slab: [top, gold], plinth: lacquer };
  }, [maps]);
  const brass = useMemo(() => new MeshStandardMaterial({ color: '#c9a04e', metalness: 1, roughness: 0.26 }), []);
  const faceMat = useMemo(() => {
    const ormTex = texture.userData.orm as CanvasTexture | undefined;
    // A little light of its own: enamel looks lit from within, and the names stay readable at the dim edges.
    return new MeshStandardMaterial({
      map: texture,
      roughness: 1,
      metalness: ormTex ? 1 : 0,
      roughnessMap: ormTex ?? maps.rough,
      metalnessMap: ormTex ?? null,
      envMapIntensity: 1,
      emissive: '#ffffff',
      emissiveMap: texture,
      emissiveIntensity: 0.34,
    });
  }, [texture, maps]);

  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <group>
      <mesh geometry={slab} material={slabMats.slab} position={[0, -0.55, 0]} receiveShadow castShadow />
      {/* A lacquer plinth under the frame. */}
      <mesh geometry={rim} position={[0, -1.05, 0]} material={slabMats.plinth} receiveShadow castShadow />
      {/* Gold kerb around the square. */}
      <mesh geometry={inlay} material={brass} receiveShadow castShadow />
      <mesh geometry={bodies} receiveShadow castShadow>
        <meshPhysicalMaterial color="#1c1316" roughness={0.3} clearcoat={0.8} clearcoatRoughness={0.15} />
      </mesh>
      <mesh geometry={faces} material={faceMat} receiveShadow />
      <Park />
      <OwnerStrips />
      <SaleSigns />
      <Marquee />
      <MortgageVeils />
      <PowerCuts />
      <HoverTargets />
      <AskLight />
    </group>
  );
}

/** The industry of each ownable space, or null (networks and utilities). */
const GROUP_OF = OWNABLE.map((i) => SPACES[i].group ?? null);
/** Bar k of a tile's frame: the outer edge, the inner edge, and the two sides. */
const BARS = 4;

/**
 * Neon in the owner's colour along the outer edge of every owned tile, where it can be seen from the
 * chairs. When one player holds a whole industry the light runs right round each of its tiles.
 */
function OwnerStrips() {
  const ref = useRef<InstancedMesh>(null);
  const owner = useGame((s) => s.visual.owner);
  const players = useGame((s) => s.game?.players);
  const levels = useRef(new Float32Array(OWNABLE.length * BARS).fill(-1));
  const geo = useMemo(() => new RoundedBoxGeometry(1, 0.07, 1, 2, 0.03), []);
  const mat = useMemo(() => new MeshBasicMaterial({ toneMapped: false }), []);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );
  const state = useMemo(() => {
    const c = new Color();
    return OWNABLE.map((i, k) => {
      const o = owner[i];
      const held = o !== null && o !== undefined;
      const g = GROUP_OF[k];
      const color = held ? c.set(players?.[o]?.color ?? '#ffffff').clone() : null;
      return { color, all: held && g !== null && GROUPS[g].members.every((m) => owner[m] === o) };
    });
  }, [owner, players]);
  const last = useRef(state.map((s) => s.color ?? new Color('#ffffff')));

  useFrame((three, dt) => {
    const m = ref.current;
    if (!m) return;
    const lv = levels.current;
    const calm = useGame.getState().settings.reduceMotion;
    const t = three.clock.elapsedTime;
    const step = 1 - Math.exp(-dt * 7);
    let moved = false;
    OWNABLE.forEach((i, k) => {
      const { color, all } = state[k];
      if (color) last.current[k] = color;
      const p = POSES[i];
      const pulse = all && !calm ? 1.75 + 0.45 * Math.sin(t * 2.4 - (p.x + p.z) * 0.35) : 1.6;
      for (let b = 0; b < BARS; b++) {
        const at = k * BARS + b;
        const want = color && (b === 0 || all) ? 1 : 0;
        const first = lv[at] < 0;
        const now = first ? want : Math.abs(want - lv[at]) < 0.004 ? want : lv[at] + (want - lv[at]) * step;
        if (now !== lv[at]) {
          lv[at] = now;
          moved = true;
          const wide = p.w - GAP * 2;
          const deep = p.d - GAP * 2;
          const size = b === 0 ? 0.17 : 0.09;
          const n = b === 0 ? -deep / 2 + size / 2 : b === 1 ? deep / 2 - size / 2 : 0;
          const u = b < 2 ? 0 : (b === 2 ? -1 : 1) * (wide / 2 - size / 2);
          dummy.position.copy(onTile(i, u, n, SURFACE_Y + 0.02));
          dummy.quaternion.setFromAxisAngle(UP, p.rotY);
          const len = Math.max(0.0001, now);
          if (b < 2) dummy.scale.set(wide * len, 1, size);
          else dummy.scale.set(size, 1, deep * len);
          if (now === 0) dummy.scale.setScalar(0.0001);
          dummy.updateMatrix();
          m.setMatrixAt(at, dummy.matrix);
        }
        m.setColorAt(at, glowColor.copy(last.current[k]).multiplyScalar(pulse * (0.35 + 0.65 * Math.max(0, lv[at]))));
      }
    });
    if (moved) m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });

  return <instancedMesh ref={ref} args={[geo, mat, OWNABLE.length * BARS]} frustumCulled={false} />;
}
const glowColor = new Color();

/** A red price over the printed one on every firm that is for sale at a discount this round. */
function SaleSigns() {
  const ref = useRef<Mesh>(null);
  const shown = useRef('');
  const owner = useGame((s) => s.visual.owner);
  const game = useGame((s) => s.game);
  const { canvas, tex } = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 896;
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 8;
    return { canvas, tex };
  }, []);
  // One sign per ownable space, lying on its price plate.
  const geo = useMemo(() => {
    const pos: number[] = [];
    const uv: number[] = [];
    OWNABLE.forEach((i, k) => {
      const u0 = (k % 4) / 4;
      const v0 = 1 - Math.floor(k / 4) / 7;
      for (const [u, n, s, v] of [
        [-1.05, -1.53, u0, v0 - 1 / 7],
        [1.05, -1.53, u0 + 0.25, v0 - 1 / 7],
        [1.05, -0.98, u0 + 0.25, v0],
        [-1.05, -0.98, u0, v0],
      ]) {
        // Tile coordinates run with the direction of play; the lettering runs the other way.
        const at = onTile(i, -u, n, SURFACE_Y + 0.008);
        pos.push(at.x, at.y, at.z);
        uv.push(s, v);
      }
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    g.setIndex([]);
    return g;
  }, []);
  useEffect(
    () => () => {
      geo.dispose();
      tex.dispose();
    },
    [geo, tex],
  );
  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    const on = !!game && wheelView.live?.event === 'sale';
    const list = on ? OWNABLE.map((_, k) => k).filter((k) => owner[OWNABLE[k]] == null) : [];
    const key = list.join();
    if (key === shown.current) return;
    shown.current = key;
    m.visible = list.length > 0;
    if (!list.length || !game) return;
    geo.setIndex(list.flatMap((k) => [k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3]));
    const draw = () => {
      const c = canvas.getContext('2d')!;
      for (const k of list) {
        const x = (k % 4) * 256;
        const y = Math.floor(k / 4) * 128;
        c.fillStyle = '#d3122b';
        c.fillRect(x, y, 256, 128);
        c.strokeStyle = '#ffd98a';
        c.lineWidth = 8;
        c.strokeRect(x + 6, y + 6, 244, 116);
        c.fillStyle = '#ffffff';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.font = '800 84px "Inter Variable", system-ui, sans-serif';
        c.fillText(`$${priceOf(game, OWNABLE[k])}`, x + 128, y + 69);
      }
      tex.needsUpdate = true;
    };
    draw();
    FONTS_READY.then(draw);
  });
  return (
    <mesh ref={ref} geometry={geo} visible={false} frustumCulled={false} receiveShadow>
      <meshStandardMaterial map={tex} emissive="#ffffff" emissiveMap={tex} emissiveIntensity={0.35} roughness={0.5} side={DoubleSide} />
    </mesh>
  );
}

/** Mortgaged tiles sit under a dark veil. */
function MortgageVeils() {
  const ref = useRef<InstancedMesh>(null);
  const mortgaged = useGame((s) => s.visual.mortgaged);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const mat = new Matrix4();
    OWNABLE.forEach((i, k) => {
      const p = POSES[i];
      const on = !!mortgaged[i];
      dummy.position.set(p.x, SURFACE_Y + 0.012, p.z);
      dummy.rotation.set(-Math.PI / 2, p.rotY, 0, 'YXZ');
      dummy.scale.setScalar(on ? 1 : 0.0001);
      dummy.updateMatrix();
      mat.copy(dummy.matrix);
      m.setMatrixAt(k, mat);
    });
    m.instanceMatrix.needsUpdate = true;
  }, [mortgaged]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, OWNABLE.length]} frustumCulled={false}>
      <planeGeometry args={[2.2, 3.2]} />
      <meshBasicMaterial color="#120d14" transparent opacity={0.58} depthWrite={false} side={DoubleSide} />
    </instancedMesh>
  );
}

/** A firm without power: a warning stamped across its square until the lights come back. */
function PowerCuts() {
  const ref = useRef<InstancedMesh>(null);
  const shut = useGame((s) => (s.game?.effects ?? []).map((e) => (e.kind === 'closed' ? e.space : -1)).filter((i) => i >= 0).join());
  const map = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 320;
    const g = c.getContext('2d')!;
    g.fillStyle = 'rgba(12, 8, 18, 0.72)';
    g.fillRect(0, 0, 256, 320);
    g.translate(128, 160);
    g.rotate(-0.2);
    g.fillStyle = '#ffc531';
    g.fillRect(-150, -44, 300, 88);
    g.fillStyle = '#17131c';
    for (let x = -170; x < 170; x += 36) for (const y of [-44, 32]) g.fill(new Path2D(`M${x} ${y + 12}l12 -12h16l-12 12z`));
    g.font = '800 40px "Bricolage Grotesque", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('NO POWER', 0, 2);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => () => map.dispose(), [map]);
  const list = shut ? shut.split(',').map(Number).slice(0, 8) : [];
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    list.forEach((i, k) => {
      const p = POSES[i];
      dummy.position.set(p.x, SURFACE_Y + 0.02, p.z);
      dummy.rotation.set(-Math.PI / 2, p.rotY, 0, 'YXZ');
      dummy.scale.set(p.w * 0.94, p.d * 0.94, 1);
      dummy.updateMatrix();
      m.setMatrixAt(k, dummy.matrix);
    });
    m.count = list.length;
    m.instanceMatrix.needsUpdate = true;
  }, [shut]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, 8]} count={0} visible={list.length > 0} frustumCulled={false} renderOrder={2}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={map} transparent depthWrite={false} />
    </instancedMesh>
  );
}

/** Invisible hit boxes for hover and click, plus a glowing frame on the hovered tile. */
function HoverTargets() {
  const select = useGame((s) => s.select);
  const frame = useRef<Mesh>(null);
  const hovered = useRef<number | null>(null);
  const selected = useGame((s) => s.selected);
  const ring = useMemo(() => {
    const g = new RoundedBoxGeometry(1, 0.03, 1, 1, 0.01);
    return g;
  }, []);

  useFrame((state) => {
    const f = frame.current;
    if (!f) return;
    const i = hovered.current ?? selected;
    f.visible = i !== null;
    if (i === null) return;
    const p = POSES[i];
    f.position.set(p.x, SURFACE_Y + 0.004, p.z);
    f.rotation.set(0, p.rotY, 0);
    f.scale.set(p.w + 0.12, 1, p.d + 0.12);
    const mat = f.material as MeshBasicMaterial;
    mat.opacity = 0.55 + 0.25 * Math.sin(state.clock.elapsedTime * 4);
  });

  const onMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    hovered.current = e.object.userData.index as number;
    document.body.style.cursor = 'pointer';
  };
  const onOut = () => {
    hovered.current = null;
    document.body.style.cursor = '';
  };
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    // A drag is the player looking around, not picking a tile.
    if (e.delta > 6) return;
    const i = e.object.userData.index as number;
    select(useGame.getState().selected === i ? null : i);
  };

  return (
    <group>
      {POSES.map((p, i) => (
        <mesh
          key={i}
          position={[p.x, SURFACE_Y + 0.06, p.z]}
          rotation={[0, p.rotY, 0]}
          userData={{ index: i }}
          onPointerMove={onMove}
          onPointerOut={onOut}
          onClick={onClick}
        >
          <boxGeometry args={[p.w - 0.05, 0.12, p.d - 0.05]} />
          <meshBasicMaterial visible={false} />
        </mesh>
      ))}
      <mesh ref={frame} geometry={ring} renderOrder={2}>
        <meshBasicMaterial color={new Color('#ffe7a6').multiplyScalar(2)} transparent opacity={0.6} toneMapped={false} depthWrite={false} />
      </mesh>
    </group>
  );
}

export const boardPoint = (i: number) => new Vector3(POSES[i].x, SURFACE_Y, POSES[i].z);
