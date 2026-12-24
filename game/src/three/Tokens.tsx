import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, type Group, type Mesh, type MeshBasicMaterial, type MeshStandardMaterial, Vector3 } from 'three';
import type { TokenKind } from '../engine/types';
import { useGame } from '../store/gameStore';
import { tokenWorld } from './CameraRig';
import { pressKey } from './keys';
import { POSES, tokenSpot, toWorld } from './layout';
import { DEFAULT_LOOK, type FinishId, type Look } from '../cosmetics/types';
import { loadMini, miniReady } from './characters/mini';
import { makePiece } from './tokenModels';
import { SKIN_TIME } from './skins';

export function Tokens() {
  const players = useGame((s) => s.game?.players);
  // One clock for every animated finish.
  useFrame((state) => {
    SKIN_TIME.value = state.clock.elapsedTime % 3600;
  });
  if (!players) return null;
  return (
    <>
      {players.map((p) => (
        <Token key={`${p.id}-${p.token}-${p.color}-${p.look?.piece}-${p.look?.finish}`} id={p.id} kind={p.token} color={p.color} look={p.look ?? DEFAULT_LOOK} />
      ))}
    </>
  );
}

/** Tokens read better from the overview a little larger than life. */
const TOKEN_SCALE = 1.22;
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const a = new Vector3();
const b = new Vector3();
const dir = new Vector3();

function slotOf(id: number, at: number): number {
  const st = useGame.getState();
  const g = st.game!;
  const here = g.players.filter((p) => !p.bankrupt && st.visual.pos[p.id] === at).map((p) => p.id);
  return Math.max(0, here.indexOf(id));
}

/** True once this character's miniature can be built (the ordinary piece stands in until then). */
export function useMini(kind: TokenKind, wanted: boolean) {
  const [ready, setReady] = useState(() => wanted && miniReady(kind));
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    setReady(miniReady(kind));
    loadMini(kind).then(() => live && setReady(true), () => undefined);
    return () => {
      live = false;
    };
  }, [kind, wanted]);
  return wanted && ready;
}

function Token({ id, kind, color, look }: { id: number; kind: TokenKind; color: string; look: Look }) {
  const finish: FinishId = look.finish;
  const mini = useMini(kind, look.piece === 'mini');
  const object = useMemo(() => makePiece(kind, color, finish, look), [kind, color, finish, look, mini]);
  const ref = useRef<Group>(null);
  const shock = useRef<Mesh>(null);
  const pos = useRef<Vector3 | null>(null);
  const heading = useRef(0);
  const lastHop = useRef(-1);
  const landedAt = useRef(-10);
  const scale = useRef(1);
  const glow = useMemo(() => new Color(color), [color]);

  useFrame((state, dt) => {
    const st = useGame.getState();
    const g = st.game;
    const root = ref.current;
    if (!g || !root) return;
    const me = g.players[id];
    const at = st.visual.pos[id] ?? 0;
    const rest = tokenSpot(at, slotOf(id, at));
    if (!pos.current) pos.current = rest.clone();

    let lift = 0;
    let stretch = 1;
    let wantHeading = Math.atan2(POSES[at].inward[0], POSES[at].inward[1]);
    const play = st.playing;
    const moving = play && play.event.t === 'move' && play.event.player === id ? play.event : null;

    if (moving && play) {
      const p = clamp01((st.now - play.start) / (play.dur * 1000));
      if (moving.kind === 'jump') {
        a.copy(rest);
        b.copy(tokenSpot(moving.path[moving.path.length - 1], 0));
        pos.current.lerpVectors(a, b, easeInOut(p));
        lift = 7 * 4 * p * (1 - p);
        heading.current += dt * 9;
        wantHeading = heading.current;
      } else {
        const n = moving.path.length;
        const f = Math.min(n - 1e-4, p * n);
        const k = Math.floor(f);
        const t = f - k;
        if (k !== lastHop.current) {
          if (lastHop.current >= 0) {
            landedAt.current = state.clock.elapsedTime;
            pressKey(moving.path[k - 1], 0.8);
          }
          lastHop.current = k;
        }
        a.copy(k === 0 ? rest : tokenSpot(moving.path[k - 1], 0));
        b.copy(tokenSpot(moving.path[k], 0));
        pos.current.lerpVectors(a, b, easeInOut(t));
        lift = 0.95 * 4 * t * (1 - t);
        stretch = 1 + 0.22 * Math.sin(Math.PI * t) - (t > 0.85 ? (t - 0.85) * 1.4 : 0);
        dir.subVectors(b, a);
        if (dir.lengthSq() > 1e-4) wantHeading = Math.atan2(dir.x, dir.z);
      }
    } else {
      if (lastHop.current >= 0) {
        landedAt.current = state.clock.elapsedTime;
        pressKey(at, 1.5);
        lastHop.current = -1;
      }
      pos.current.lerp(rest, 1 - Math.exp(-dt * 9));
    }

    // Smooth heading.
    let dh = wantHeading - heading.current;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    heading.current += dh * Math.min(1, dt * 10);

    const active = g.current === id && g.phase !== 'gameOver';
    const bob = active && !moving ? Math.sin(state.clock.elapsedTime * 2.4) * 0.06 + 0.08 : 0;
    scale.current += ((me.bankrupt ? 0 : 1) - scale.current) * Math.min(1, dt * 4);

    root.position.set(pos.current.x, pos.current.y + lift + bob, pos.current.z);
    root.rotation.y = heading.current;
    const k = scale.current * TOKEN_SCALE;
    root.scale.set(k / Math.sqrt(stretch), k * stretch, k / Math.sqrt(stretch));
    root.visible = scale.current > 0.02;
    toWorld(tokenWorld[id].copy(root.position));

    const ring = root.getObjectByName('ring') as Mesh | undefined;
    if (ring) {
      const mat = ring.material as MeshStandardMaterial;
      mat.emissive.copy(glow);
      mat.emissiveIntensity = active ? 0.45 + Math.sin(state.clock.elapsedTime * 5) * 0.3 : 0;
    }

    // Landing shockwave.
    const s = shock.current;
    if (s) {
      const age = state.clock.elapsedTime - landedAt.current;
      s.visible = age < 0.45;
      if (s.visible) {
        s.position.set(pos.current.x, pos.current.y + 0.02, pos.current.z);
        const k = 0.4 + age * 4.2;
        s.scale.set(k, k, k);
        (s.material as MeshBasicMaterial).opacity = 0.75 * (1 - age / 0.45);
      }
    }
  });

  return (
    <>
      <primitive ref={ref} object={object} />
      <mesh ref={shock} rotation-x={-Math.PI / 2} visible={false}>
        <ringGeometry args={[0.42, 0.5, 48]} />
        <meshBasicMaterial color={glow} transparent opacity={0} depthWrite={false} />
      </mesh>
    </>
  );
}
