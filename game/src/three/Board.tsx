import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  type Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  Path,
  PlaneGeometry,
  Shape,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GROUPS, OWNABLE, SPACES } from '../engine/board';
import { priceOf } from '../engine/wheel';
import { FONTS_READY } from '../fonts';
import { onGameEvent, useGame } from '../store/gameStore';
import { AskLight } from './AskLight';
import { keyAt, keySpeed, pressKey, ripple, rippleKeys } from './keys';
import { BOARD, INNER, onTile, POSES, SURFACE_Y, WHEEL_R } from './layout';
import { Marquee } from './Marquee';
import { Park } from './Park';
import { Ticker } from './Ticker';
import { scanned } from './bar/scan';
import { worn } from './kit';
import { ATLAS, buildAtlas, cellOf, flankOf } from './tileAtlas';
import { wheelView } from './Wheel';

const GAP = 0.06;
const BRASS = '#c9994c';
/** How tall a key is, and how far the bed they sit in lies below their faces. */
const KEY_H = 0.42;
const BED = -0.2;

/** A key: a rounded block with the print laid on it from above. */
function keyGeometry(w: number, d: number): BufferGeometry {
  const g = new RoundedBoxGeometry(w, KEY_H, d, 2, 0.06);
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const uv = g.getAttribute('uv');
  const side = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    uv.setXY(i, p.getX(i) / w + 0.5, 0.5 - p.getZ(i) / d);
    side[i] = n.getY(i) < 0.45 ? 1 : 0;
  }
  g.setAttribute('side', new Float32BufferAttribute(side, 1));
  return g;
}

/** Lacquer and foil on a key's face, plain dark lacquer down its sides, and a trace of light so the far names can be read. */
function keyMaterial(map: CanvasTexture): MeshPhysicalMaterial {
  const stuff = map.userData.stuff as CanvasTexture;
  const m = new MeshPhysicalMaterial({ map, roughnessMap: stuff, metalnessMap: stuff, roughness: 1, metalness: 1, clearcoat: 0.45, clearcoatRoughness: 0.16 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 cell;\nattribute vec3 flank;\nattribute float side;\nvarying vec3 vFlank;\nvarying float vSide;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = cell.xy + clamp(vMapUv, 0.004, 0.996) * cell.zw;\nvRoughnessMapUv = vMetalnessMapUv = vMapUv;\nvFlank = flank;\nvSide = side;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFlank;\nvarying float vSide;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vFlank, step(0.5, vSide));')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - step(0.5, vSide);\nroughnessFactor = mix(roughnessFactor, 0.5, step(0.5, vSide));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.045;');
  };
  m.customProgramCacheKey = () => 'board-keys';
  return m;
}

const REGULAR = POSES.map((_, i) => i).filter((i) => !POSES[i].corner);
const CORNERS = POSES.map((_, i) => i).filter((i) => POSES[i].corner);

/** All 36 spaces in two draws. Each rides on a spring: it dips when a piece lands and jumps when it is sold. */
function Keys({ map }: { map: CanvasTexture }) {
  const parts = useMemo(() => {
    const mat = keyMaterial(map);
    const make = (list: number[]) => {
      const { w, d } = POSES[list[0]];
      const g = keyGeometry(w - GAP * 1.6, d - GAP * 1.6);
      const cells = new Float32Array(list.length * 4);
      const flanks = new Float32Array(list.length * 3);
      const c = new Color();
      list.forEach((i, k) => {
        const r = cellOf(i);
        cells.set([r.x / ATLAS, 1 - (r.y + r.h) / ATLAS, r.w / ATLAS, r.h / ATLAS], k * 4);
        c.set(flankOf(i));
        flanks.set([c.r, c.g, c.b], k * 3);
      });
      g.setAttribute('cell', new InstancedBufferAttribute(cells, 4));
      g.setAttribute('flank', new InstancedBufferAttribute(flanks, 3));
      const mesh = new InstancedMesh(g, mat, list.length);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      return { list, mesh };
    };
    const sets = [make(REGULAR), make(CORNERS)];
    return { mat, sets };
  }, [map]);
  const place = (only: boolean) => {
    for (const { list, mesh } of parts.sets) {
      let moved = false;
      list.forEach((i, k) => {
        if (only && !keyAt[i] && !keySpeed[i]) return;
        const p = POSES[i];
        dummy.position.set(p.x, SURFACE_Y - KEY_H / 2 + keyAt[i], p.z);
        dummy.quaternion.setFromAxisAngle(UP, p.rotY);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        mesh.setMatrixAt(k, dummy.matrix);
        moved = true;
      });
      if (moved) mesh.instanceMatrix.needsUpdate = true;
    }
  };
  useLayoutEffect(() => {
    place(false);
    return () => {
      for (const { mesh } of parts.sets) {
        mesh.geometry.dispose();
        mesh.dispose();
      }
      parts.mat.dispose();
    };
  }, [parts]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(
    () =>
      onGameEvent((e, when) => {
        if (when !== 'start') return;
        if (e.t === 'buy') pressKey(e.space, -1.1);
        else if (e.t === 'build') pressKey(e.space, 1.3);
        else if (e.t === 'monopoly') GROUPS[e.group].members.forEach((m) => rippleKeys(m, 1));
        else if (e.t === 'finale' || e.t === 'gameOver') rippleKeys(useGame.getState().game?.current ?? 0, 1.4);
      }),
    [],
  );
  useFrame((_, raw) => {
    const dt = Math.min(0.033, raw);
    if (useGame.getState().settings.reduceMotion) {
      keyAt.fill(0);
      keySpeed.fill(0);
      return;
    }
    if (ripple.t < 1.2) {
      const before = ripple.t * 26;
      ripple.t += dt;
      const now = ripple.t * 26;
      for (let i = 0; i < 36; i++) {
        const gap = Math.abs(i - ripple.from);
        const far = Math.min(gap, 36 - gap);
        if (far >= before && far < now) pressKey(i, -0.7 * ripple.force);
      }
    }
    let any = false;
    for (let i = 0; i < 36; i++) {
      if (!keyAt[i] && !keySpeed[i]) continue;
      any = true;
    }
    if (!any) return;
    place(true);
    for (let i = 0; i < 36; i++) {
      if (!keyAt[i] && !keySpeed[i]) continue;
      keySpeed[i] += (-260 * keyAt[i] - 13 * keySpeed[i]) * dt;
      keyAt[i] = Math.max(-0.16, Math.min(0.3, keyAt[i] + keySpeed[i] * dt));
      if (Math.abs(keyAt[i]) < 0.002 && Math.abs(keySpeed[i]) < 0.03) {
        keyAt[i] = 0;
        keySpeed[i] = 0;
        const p = POSES[i];
        const set = p.corner ? parts.sets[1] : parts.sets[0];
        dummy.position.set(p.x, SURFACE_Y - KEY_H / 2, p.z);
        dummy.quaternion.setFromAxisAngle(UP, p.rotY);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        set.mesh.setMatrixAt(set.list.indexOf(i), dummy.matrix);
        set.mesh.instanceMatrix.needsUpdate = true;
      }
    }
  });
  return (
    <>
      <primitive object={parts.sets[0].mesh} />
      <primitive object={parts.sets[1].mesh} />
    </>
  );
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
  // Wood is laid on in its real size: along each side, and across the top.
  const uv = g.getAttribute('uv');
  const at = g.getAttribute('position');
  const n = g.getAttribute('normal');
  for (let i = 0; i < uv.count; i++) {
    if (Math.abs(n.getY(i)) > 0.6) uv.setXY(i, at.getX(i) / size, at.getZ(i) / size);
    else uv.setXY(i, (Math.abs(n.getX(i)) > Math.abs(n.getZ(i)) ? at.getZ(i) : at.getX(i)) / size, at.getY(i) / size);
  }
  return g;
}

const dummy = new Object3D();
const UP = new Vector3(0, 1, 0);

export function Board({ atlas }: { atlas?: CanvasTexture }) {
  const texture = useMemo(() => atlas ?? buildAtlas(), [atlas]);
  const slab = useMemo(() => slabGeometry(BOARD + 1.4, 1.1, 0.2), []);
  const rim = useMemo(() => new RoundedBoxGeometry(BOARD + 2.4, 0.5, BOARD + 2.4, 3, 0.2), []);
  const kerb = useMemo(() => {
    const t = 0.24;
    const L = INNER * 2 + t;
    const h = 0.34;
    return mergeGeometries([
      new RoundedBoxGeometry(L, h, t, 1, 0.04).translate(0, 0, INNER - t / 2),
      new RoundedBoxGeometry(L, h, t, 1, 0.04).translate(0, 0, -INNER + t / 2),
      new RoundedBoxGeometry(t, h, L, 1, 0.04).translate(INNER - t / 2, 0, 0),
      new RoundedBoxGeometry(t, h, L, 1, 0.04).translate(-INNER + t / 2, 0, 0),
    ])!;
  }, []);
  // A bed of dark wood for the keys in a walnut frame, brass round the foot and round the square.
  const mats = useMemo(
    () => ({
      slab: [scanned('ebony', { repeat: [0.8, 0.8], color: '#5a5048', roughness: 0.9 }), scanned('walnut', { repeat: [0.8, 0.8], color: '#8d5c3c', roughness: 0.85, clearcoat: 0.7, clearcoatRoughness: 0.14 })],
      brass: worn(new MeshStandardMaterial({ color: BRASS, metalness: 1, roughness: 0.26 }), 1, 1.2),
    }),
    [],
  );
  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <group>
      <mesh geometry={slab} material={mats.slab} position={[0, BED - 0.55, 0]} receiveShadow castShadow />
      <mesh geometry={rim} position={[0, -1.12, 0]} material={mats.brass} receiveShadow castShadow />
      <mesh geometry={kerb} material={mats.brass} receiveShadow castShadow />
      <Keys map={texture} />
      <Park />
      <Ticker />
      <NamePlates />
      <OwnerStrips />
      <SaleSigns />
      <group position-y={BED}>
        <Marquee />
      </group>
      <MortgageVeils />
      <PowerCuts />
      <HoverTargets />
      <AskLight />
    </group>
  );
}

/** The game's name, engraved in small brass plates on the four sides of the frame. */
function NamePlates() {
  const { mat, geo } = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 128;
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 8;
    const draw = () => {
      const g = c.getContext('2d')!;
      g.fillStyle = BRASS;
      g.fillRect(0, 0, 1024, 128);
      g.strokeStyle = '#2a1c0c';
      g.lineWidth = 3;
      g.strokeRect(14, 14, 996, 100);
      g.fillStyle = '#1c120a';
      for (const x of [34, 990]) {
        g.beginPath();
        g.arc(x, 64, 7, 0, 7);
        g.fill();
      }
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '600 74px "Barlow Condensed", sans-serif';
      g.letterSpacing = '22px';
      g.fillText('MARKET POWER', 523, 68);
      tex.needsUpdate = true;
    };
    draw();
    void FONTS_READY.then(draw);
    const d = BOARD / 2 + 0.71;
    const geo = mergeGeometries([0, -Math.PI / 2, Math.PI, Math.PI / 2].map((ry) => new PlaneGeometry(4.8, 0.6).rotateY(ry).translate(Math.sin(ry) * d, BED - 0.55, Math.cos(ry) * d)))!;
    return { mat: worn(new MeshStandardMaterial({ map: tex, metalness: 1, roughness: 0.32 }), 1, 1.2), geo };
  }, []);
  return <mesh geometry={geo} material={mat} />;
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
  const geo = useMemo(() => new BoxGeometry(1, 0.13, 1), []);
  const mat = useMemo(() => new MeshBasicMaterial(), []);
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
      const pulse = all && !calm ? 2.2 + 0.5 * Math.sin(t * 2.4 - (p.x + p.z) * 0.35) : 1.7;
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
          const size = b === 0 ? 0.075 : 0.05;
          const n = b === 0 ? -deep / 2 + size / 2 : b === 1 ? deep / 2 - size / 2 : 0;
          const u = b < 2 ? 0 : (b === 2 ? -1 : 1) * (wide / 2 - size / 2);
          dummy.position.copy(onTile(i, u, b === 0 ? n - 0.05 : n, b === 0 ? SURFACE_Y - 0.06 : SURFACE_Y + 0.01));
          dummy.quaternion.setFromAxisAngle(UP, p.rotY);
          const len = Math.max(0.0001, now);
          if (b < 2) dummy.scale.set(wide * len, b === 0 ? 2.4 : 1, size);
          else dummy.scale.set(size, 1, deep * len);
          if (now === 0) dummy.scale.setScalar(0.0001);
          dummy.updateMatrix();
          m.setMatrixAt(at, dummy.matrix);
        }
        m.setColorAt(at, neon(glowColor, last.current[k]).multiplyScalar(pulse * (0.35 + 0.65 * Math.max(0, lv[at]))));
      }
    });
    if (moved) m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });

  return <instancedMesh ref={ref} args={[geo, mat, OWNABLE.length * BARS]} frustumCulled={false} />;
}
const glowColor = new Color();
/** A light of that colour: its weaker channels give way, so it glows instead of looking painted. */
const neon = (to: Color, c: Color) => {
  const top = Math.max(c.r, c.g, c.b, 0.01);
  return to.setRGB((c.r / top) ** 1.7, (c.g / top) ** 1.7, (c.b / top) ** 1.7);
};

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
        c.fillStyle = '#efe6d2';
        c.fillRect(x, y, 256, 128);
        c.strokeStyle = '#8e131c';
        c.lineWidth = 7;
        c.strokeRect(x + 9, y + 9, 238, 110);
        c.fillStyle = '#16110e';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.font = '700 88px "Barlow Condensed", sans-serif';
        c.fillText(`$${priceOf(game, OWNABLE[k])}`, x + 128, y + 68);
      }
      tex.needsUpdate = true;
    };
    draw();
    FONTS_READY.then(draw);
  });
  return (
    <mesh ref={ref} geometry={geo} visible={false} frustumCulled={false} receiveShadow>
      <meshStandardMaterial map={tex} emissive="#ffffff" emissiveMap={tex} emissiveIntensity={0.12} roughness={0.7} side={DoubleSide} />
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
    g.fillStyle = '#d9a21c';
    g.fillRect(-150, -44, 300, 88);
    g.fillStyle = '#17131c';
    for (let x = -170; x < 170; x += 36) for (const y of [-44, 32]) g.fill(new Path2D(`M${x} ${y + 12}l12 -12h16l-12 12z`));
    g.font = '700 54px "Barlow Condensed", sans-serif';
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
