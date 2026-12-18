import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import {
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
  type CanvasTexture,
  type Mesh,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GROUPS, OWNABLE, SPACES } from '../engine/board';
import { useGame } from '../store/gameStore';
import { BOARD, INNER, POSES, SURFACE_Y } from './layout';
import { surfaces } from './surfaces';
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

/** Glowing industry strips on the inner edge of each property, colour baked into vertex colours (HDR). */
function groupBands(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (const sp of SPACES) {
    if (sp.kind !== 'property') continue;
    const p = POSES[sp.index];
    const g = new RoundedBoxGeometry(p.w - 0.34, 0.05, 0.12, 1, 0.02);
    g.translate(0, 0, -(p.d / 2 - 0.2));
    g.rotateY(p.rotY);
    g.translate(p.x, SURFACE_Y + 0.02, p.z);
    const col = new Color(GROUPS[sp.group!].color).multiplyScalar(2.6);
    const n = g.getAttribute('position').count;
    const colors = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) col.toArray(colors, k * 3);
    g.setAttribute('color', new BufferAttribute(colors, 3));
    parts.push(g);
  }
  return mergeGeometries(parts)!;
}

const dummy = new Object3D();
const q = new Quaternion();
const UP = new Vector3(0, 1, 0);

export function Board({ atlas }: { atlas?: CanvasTexture }) {
  const texture = useMemo(() => atlas ?? buildAtlas(), [atlas]);
  const faces = useMemo(tileFaces, []);
  const bodies = useMemo(tileBodies, []);
  const bands = useMemo(groupBands, []);
  const slab = useMemo(() => new RoundedBoxGeometry(BOARD + 1.4, 1.1, BOARD + 1.4, 4, 0.35), []);
  const rim = useMemo(() => new RoundedBoxGeometry(BOARD + 2.2, 0.5, BOARD + 2.2, 4, 0.22), []);
  const inlay = useMemo(() => {
    const t = 0.09;
    const L = INNER * 2 + t;
    const parts = [
      new RoundedBoxGeometry(L, 0.04, t, 1, 0.015).translate(0, 0.012, INNER),
      new RoundedBoxGeometry(L, 0.04, t, 1, 0.015).translate(0, 0.012, -INNER),
      new RoundedBoxGeometry(t, 0.04, L, 1, 0.015).translate(INNER, 0.012, 0),
      new RoundedBoxGeometry(t, 0.04, L, 1, 0.015).translate(-INNER, 0.012, 0),
    ];
    return mergeGeometries(parts)!;
  }, []);

  // Micro-surface detail: smudges and swirls in the lacquer, linen emboss in the printed card.
  const maps = useMemo(
    () => ({
      slabRough: surfaces.smudge(3),
      slabPeel: surfaces.peel(12),
      slabSwirl: surfaces.swirl(1),
      brassRough: surfaces.wear(3),
      faceLinen: surfaces.linen(5),
      faceRough: surfaces.smudge(5),
      facePeel: surfaces.peel(8),
    }),
    [],
  );

  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <group>
      {/* Lacquered slab: deep emerald with a clear coat that mirrors the sky. */}
      <mesh geometry={slab} position={[0, -0.55, 0]} receiveShadow castShadow>
        <meshPhysicalMaterial
          color="#0b3b2e"
          roughness={0.78}
          roughnessMap={maps.slabRough}
          metalness={0.05}
          clearcoat={0.6}
          clearcoatRoughness={0.4}
          clearcoatRoughnessMap={maps.slabSwirl}
          clearcoatNormalMap={maps.slabPeel}
          clearcoatNormalScale={[0.18, 0.18]}
        />
      </mesh>
      {/* Brass rim. */}
      <mesh geometry={rim} position={[0, -1.05, 0]} receiveShadow>
        <meshPhysicalMaterial color="#c99a46" roughness={0.44} roughnessMap={maps.brassRough} metalness={1} clearcoat={0.4} clearcoatRoughness={0.22} />
      </mesh>
      <mesh geometry={inlay} receiveShadow>
        <meshStandardMaterial color="#e0b35c" roughness={0.36} roughnessMap={maps.brassRough} metalness={1} />
      </mesh>
      <mesh geometry={bodies} receiveShadow castShadow>
        <meshPhysicalMaterial color="#efe6d2" roughness={0.5} clearcoat={0.5} clearcoatRoughness={0.3} />
      </mesh>
      <mesh geometry={faces} receiveShadow>
        <meshPhysicalMaterial
          map={texture}
          roughness={0.8}
          roughnessMap={maps.faceRough}
          normalMap={maps.faceLinen}
          normalScale={[0.35, 0.35]}
          clearcoat={0.35}
          clearcoatRoughness={0.38}
          clearcoatNormalMap={maps.facePeel}
          clearcoatNormalScale={[0.12, 0.12]}
        />
      </mesh>
      <mesh geometry={bands}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </mesh>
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
  const mat = useMemo(() => new MeshBasicMaterial({ toneMapped: false }), []);

  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const c = new Color();
    OWNABLE.forEach((i, k) => {
      const o = owner[i];
      const col = o !== null && o !== undefined && players ? players[o]?.color ?? '#ffffff' : '#ffffff';
      c.set(col).multiplyScalar(2.2);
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
      dummy.position.set(p.x - p.inward[0] * (p.d / 2 - 0.22), SURFACE_Y + 0.03, p.z - p.inward[1] * (p.d / 2 - 0.22));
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
