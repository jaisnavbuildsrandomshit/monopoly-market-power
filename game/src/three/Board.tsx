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
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Object3D,
  Quaternion,
  Vector3,
  type Mesh,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { OWNABLE } from '../engine/board';
import { useGame } from '../store/gameStore';
import { BOARD, INNER, POSES, SURFACE_Y } from './layout';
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
    const g = new RoundedBoxGeometry(p.w - GAP * 1.6, 0.08, p.d - GAP * 1.6, 2, 0.03);
    g.rotateY(p.rotY);
    g.translate(p.x, SURFACE_Y - 0.045, p.z);
    return g;
  });
  return mergeGeometries(parts)!;
}

const dummy = new Object3D();
const q = new Quaternion();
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
  const slab = useMemo(() => new RoundedBoxGeometry(BOARD + 1.4, 1.1, BOARD + 1.4, 4, 0.35), []);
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

  // A casino edition: a black lacquer frame on a brass plinth, dark marble between the plots, gold
  // kerbs round the square.
  const maps = useMemo(() => ({ walnut: walnutTexture(), rough: surfaces.smudge(3), wear: surfaces.wear(2) }), []);
  const slabMats = useMemo(() => {
    const lacquer = new MeshPhysicalMaterial({ color: '#120b0e', roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08, roughnessMap: maps.wear });
    const top = new MeshStandardMaterial({ color: '#1a1215', roughness: 0.5 });
    // Box faces: +x, −x, +y (top), −y, +z, −z.
    return [lacquer, lacquer, top, lacquer, lacquer, lacquer];
  }, [maps]);
  const brass = useMemo(() => new MeshStandardMaterial({ color: '#c9a04e', metalness: 1, roughness: 0.26 }), []);
  const faceMat = useMemo(() => {
    const ormTex = texture.userData.orm as CanvasTexture | undefined;
    return new MeshStandardMaterial({ map: texture, roughness: 1, metalness: ormTex ? 1 : 0, roughnessMap: ormTex ?? maps.rough, metalnessMap: ormTex ?? null, envMapIntensity: 1.3 });
  }, [texture, maps]);

  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <group>
      <mesh geometry={slab} material={slabMats} position={[0, -0.55, 0]} receiveShadow castShadow />
      {/* A brass plinth under the frame. */}
      <mesh geometry={rim} position={[0, -1.05, 0]} material={brass} receiveShadow castShadow />
      {/* Gold kerb around the square. */}
      <mesh geometry={inlay} material={brass} receiveShadow castShadow />
      <mesh geometry={bodies} receiveShadow castShadow>
        <meshPhysicalMaterial color="#1c1316" roughness={0.3} clearcoat={0.8} clearcoatRoughness={0.15} />
      </mesh>
      <mesh geometry={faces} material={faceMat} receiveShadow />
      <Park />
      <OwnerStrips />
      <MortgageVeils />
      <HoverTargets />
    </group>
  );
}

/** A glowing strip on the outer edge of every owned tile, in the owner's colour. */
function OwnerStrips() {
  const ref = useRef<InstancedMesh>(null);
  const owner = useGame((s) => s.visual.owner);
  const players = useGame((s) => s.game?.players);
  const scales = useRef<number[]>(OWNABLE.map(() => 0));
  const geo = useMemo(() => new RoundedBoxGeometry(1, 0.06, 0.16, 1, 0.03), []);
  const mat = useMemo(() => new MeshStandardMaterial({ roughness: 0.55 }), []);

  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const c = new Color();
    OWNABLE.forEach((i, k) => {
      const o = owner[i];
      const col = o !== null && o !== undefined && players ? players[o]?.color ?? '#ffffff' : '#ffffff';
      c.set(col);
      m.setColorAt(k, c);
    });
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [owner, players]);

  const init = useRef(false);
  useFrame((_, dt) => {
    const m = ref.current;
    if (!m) return;
    let dirty = false;
    OWNABLE.forEach((i, k) => {
      const target = owner[i] !== null && owner[i] !== undefined ? 1 : 0;
      const cur = scales.current[k];
      let next = cur + (target - cur) * Math.min(1, dt * 6);
      if (Math.abs(target - next) < 0.002) next = target;
      if (next === cur && init.current) return;
      scales.current[k] = next;
      dirty = true;
      const p = POSES[i];
      q.setFromAxisAngle(UP, p.rotY);
      dummy.position.set(p.x + p.inward[0] * (p.d / 2 - 0.14), SURFACE_Y + 0.03, p.z + p.inward[1] * (p.d / 2 - 0.14));
      dummy.quaternion.copy(q);
      dummy.scale.set(Math.max(0.0001, (p.w - 0.4) * next), 1, 1);
      dummy.updateMatrix();
      m.setMatrixAt(k, dummy.matrix);
    });
    init.current = true;
    if (dirty) m.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={ref} args={[geo, mat, OWNABLE.length]} frustumCulled={false} />;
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
