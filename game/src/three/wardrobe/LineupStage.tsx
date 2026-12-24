import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Color, Group, InstancedMesh, MathUtils, Matrix4, Vector3 } from 'three';
import type { Look } from '../../cosmetics/types';
import { TOKEN_KINDS } from '../../engine/tokens';
import type { TokenKind } from '../../engine/types';
import { useGame } from '../../store/gameStore';
import { CAST } from '../characters/cast';
import { dress, type Dressed } from '../characters/dress';
import { buildChair } from '../bar/chair';
import { addProps } from '../characters/furniture';
import { addThings } from '../characters/things';
import { lightPerson, SOFT_EDGES } from '../characters/materials';
import { attachBody, buildControl, type Detail, loadModel, type Model, outside } from '../characters/model';
import { Actor, setFade } from '../characters/motion';
import { Lens, SIGN, Studio } from '../bar/Studio';
import { plain as simple, printed } from '../plain';

// Meet the players: the six high rollers in their chairs on a turning stage. Whoever is chosen comes round to
// the front, and the page behind takes on their colour; everybody else waits in the dark and watches you. One
// draw per material, small models for the ring and the detailed one only for the person in front.

export interface LineupProps {
  /** Who is in front. */
  front: TokenKind;
  looks: Record<TokenKind, Look>;
  /** The colour of each character's seat, or null when they are not playing. */
  colors: Record<TokenKind, string | null>;
  /** A gesture to play now: a new `id` starts it. */
  act: { id: number; token: TokenKind; clip: string };
  onPick(token: TokenKind): void;
}

const N = TOKEN_KINDS.length;
const STEP = (Math.PI * 2) / N;
const RING = 66;
const BULBS = 48;

interface Player {
  token: TokenKind;
  root: Group;
  actor: Actor;
  worn: Dressed | null;
  born: number;
  detail: Detail | null;
  head: Vector3;
  /** 1 in front, 0 in the dark. */
  lit: number;
}

/** The turning stage: a brass-edged disc with bulbs that chase round its rim. */
function Floor() {
  const reduce = useGame((s) => s.settings.reduceMotion);
  const bulbs = useRef<InstancedMesh>(null);
  const tint = useMemo(() => new Color(), []);
  useEffect(() => {
    const m = new Matrix4();
    for (let k = 0; k < BULBS; k++) {
      const a = (k / BULBS) * Math.PI * 2;
      bulbs.current?.setMatrixAt(k, m.makeTranslation(Math.sin(a) * 97.5, -3, Math.cos(a) * 97.5));
    }
    if (bulbs.current) bulbs.current.instanceMatrix.needsUpdate = true;
  }, []);
  const beat = useRef(-1);
  useFrame(({ clock }) => {
    const step = reduce ? 0 : Math.floor(clock.elapsedTime * 6);
    const mesh = bulbs.current;
    if (!mesh || step === beat.current) return;
    beat.current = step;
    for (let k = 0; k < BULBS; k++) mesh.setColorAt(k, tint.set(reduce || (k + step) % 4 === 0 ? '#ffe9b0' : '#c8741e'));
    mesh.instanceColor!.needsUpdate = true;
  });
  return (
    <>
      <mesh position={[0, -3, 0]}>
        <cylinderGeometry args={[96, 96, 6, 72]} />
        <meshStandardMaterial color="#1c0d0b" roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[88, 92, 96]} />
        <meshStandardMaterial color="#b98544" metalness={1} roughness={0.32} />
      </mesh>
      <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[40, 42, 72]} />
        <meshStandardMaterial color="#b98544" metalness={1} roughness={0.32} />
      </mesh>
      <instancedMesh ref={bulbs} args={[undefined, undefined, BULBS]} frustumCulled={false}>
        <sphereGeometry args={[1.7, 10, 8]} />
        <meshBasicMaterial />
      </instancedMesh>
    </>
  );
}

function Scene({ front, looks, colors, act, onPick }: LineupProps) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const size = useThree((s) => s.size);
  const quality = useGame((s) => s.settings.quality);
  const reduce = useGame((s) => s.settings.reduceMotion);
  const plain = quality === 'low';
  const rich = !plain && quality !== 'medium';
  const index = TOKEN_KINDS.indexOf(front);
  const latest = useRef({ front, looks });
  latest.current = { front, looks };

  const ring = useMemo(() => new Group(), []);
  const cast = useMemo<Player[]>(
    () =>
      TOKEN_KINDS.map((token, k) => {
        const rig = buildControl(token);
        addProps(rig, CAST[token].id);
        addThings(rig, CAST[token].id);
        const actor = new Actor(rig, CAST[token], 0);
        actor.lap = true;
        actor.idleLook = { kind: 'viewer', point: new Vector3() };
        const root = new Group();
        root.position.set(Math.sin(k * STEP) * RING, 0, Math.cos(k * STEP) * RING);
        root.rotation.y = k * STEP + Math.PI; // they face −z, so this turns them outward
        root.add(rig.root, buildChair());
        ring.add(root);
        return { token, root, actor, worn: null, born: -1, detail: null, head: new Vector3(0, 60, 0), lit: 0 };
      }),
    [ring],
  );

  // Bodies arrive one at a time, whoever is nearest the front first. The shaders are ready before anyone shows.
  useEffect(() => {
    let live = true;
    const start = TOKEN_KINDS.indexOf(latest.current.front);
    const order = [0, 1, 5, 2, 4, 3].map((d) => cast[(start + d) % N]);
    void (async () => {
      for (const p of order) {
        const model = await loadModel(p.token, 'lite').catch(() => null);
        if (!live) return;
        if (!model || p.detail) continue;
        attachBody(p.actor.rig, model, latest.current.looks[p.token], outside(p.token, latest.current.looks[p.token]));
        p.detail = 'lite';
        setFade(p.actor.rig, 0);
        await gl.compileAsync(p.root, camera, scene).catch(() => null);
        if (!live) return;
        p.born = 0;
      }
    })();
    return () => {
      live = false;
      for (const p of cast) {
        p.worn?.dispose();
        p.actor.rig.dispose();
        p.born = -1;
        p.detail = null;
      }
    };
  }, [cast, gl, camera, scene]);

  // The person in front gets the detailed body once they have been there a moment.
  useEffect(() => {
    if (!rich) return;
    let live = true;
    const p = cast[index];
    const swap = async () => {
      await new Promise((r) => window.setTimeout(r, 500));
      const model: Model | null = live ? await loadModel(p.token, 'full').catch(() => null) : null;
      if (!live || !model || p.detail !== 'lite' || p.born < 0) return;
      p.actor.rig.dispose();
      attachBody(p.actor.rig, model, latest.current.looks[p.token], outside(p.token, latest.current.looks[p.token]));
      p.detail = 'full';
      p.born = 9;
    };
    void swap();
    return () => {
      live = false;
    };
  }, [cast, index, rich]);

  // Clothes: colours swap materials, things to wear are built when they change.
  const worn = useRef(new Map<TokenKind, string>());
  useEffect(() => {
    for (const p of cast) {
      const look = looks[p.token];
      const color = colors[p.token] ?? '#d9b45c';
      const now = JSON.stringify([look, color]);
      if (worn.current.get(p.token) === now) continue;
      worn.current.set(p.token, now);
      p.actor.rig.model?.restyle(look);
      p.worn?.dispose();
      p.worn = dress(p.actor.rig, p.token, look, color);
    }
  }, [cast, looks, colors]);

  useEffect(() => {
    if (act.id) cast[TOKEN_KINDS.indexOf(act.token)].actor.play(act.clip, true);
  }, [act, cast]);

  const turn = useRef(-index * STEP);
  const frame = useRef(0);
  /** Their own time: it slows down with the picture, so that a blink stays a blink on a slow machine. */
  const clock = useRef(0);
  const compact = size.width < 860;
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = (clock.current += dt);
    frame.current++;
    // The short way round to whoever was picked.
    const want = -index * STEP;
    const gap = Math.atan2(Math.sin(want - turn.current), Math.cos(want - turn.current));
    turn.current += reduce ? gap : gap * (1 - Math.exp(-dt * 5.5));
    ring.rotation.y = turn.current;
    const cam = state.camera;
    cast.forEach((p, k) => {
      const isFront = k === index;
      if (p.born >= 0) p.born += Math.min(delta, 0.3); // real time: a slow machine must not fade slowly too
      // Those in the dark move at a third of the rate, and never on the same frame.
      const every = isFront ? 1 : 3;
      if (p.born >= 0 && (frame.current + k) % every === 0) {
        p.actor.viewer.copy(cam.position);
        p.actor.update(dt * every, t, null);
        p.worn?.update(dt * every, t);
        const shown = MathUtils.clamp(p.born / 0.45, 0, 1);
        if (p.born < 2) setFade(p.actor.rig, shown);
        p.worn?.show(shown > 0.5);
      } else if (p.born < 0) p.worn?.show(false);
      p.lit += ((isFront && Math.abs(gap) < 0.5 ? 1 : 0) - p.lit) * (1 - Math.exp(-dt * 7));
      const lamp = p.actor.rig.model?.shared;
      if (lamp) {
        p.actor.rig.bones.head.getWorldPosition(p.head);
        lightPerson(lamp, p.root, p.head, 0.1 + 0.3 * p.lit);
      }
    });
    const sway = reduce ? 0 : Math.sin(t * 0.3) * 2.2;
    cam.position.set(sway, 60, compact ? 300 : 236);
    cam.lookAt(0, compact ? 58 : 45, RING);
  });

  // The panel covers the left side of a wide window and the lower half of a narrow one: put the stage in what is left.
  const { width: w, height: h } = size;
  const low = h < 520 && w > h;
  const right = compact && !low ? 0 : Math.min(230, w * 0.17);
  const up = compact && !low ? h * 0.25 : h * 0.02;
  useEffect(() => {
    const cam = camera as typeof camera & { setViewOffset(fw: number, fh: number, x: number, y: number, w: number, h: number): void; clearViewOffset(): void };
    cam.setViewOffset(w, h, -right, up, w, h);
    return () => cam.clearViewOffset();
  }, [camera, w, h, right, up]);

  return (
    <>
      <Studio sign={SIGN[front]} from={[-34, 122, RING + 88]} at={[0, 46, RING]} shadow={plain ? 0 : 1024} />
      <Floor />
      <primitive object={ring} />
      {/* Simple shapes to click on: testing against the bodies would be slow. */}
      <Picker ring={ring} onPick={onPick} />
      {!plain && <Lens />}
    </>
  );
}

function Picker({ ring, onPick }: { ring: Group; onPick(t: TokenKind): void }) {
  const g = useRef<Group>(null);
  useFrame(() => {
    if (g.current) g.current.rotation.y = ring.rotation.y;
  });
  return (
    <group ref={g}>
      {TOKEN_KINDS.map((t, k) => (
        <mesh key={t} position={[Math.sin(k * STEP) * RING, 36, Math.cos(k * STEP) * RING]} onClick={(e) => (e.stopPropagation(), onPick(t))} onPointerOver={() => (document.body.style.cursor = 'pointer')} onPointerOut={() => (document.body.style.cursor = '')}>
          <cylinderGeometry args={[17, 17, 72, 8]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

export function LineupStage(props: LineupProps) {
  const quality = useGame((s) => s.settings.quality);
  const rich = quality !== 'low' && quality !== 'medium';
  const plain = quality === 'low';
  SOFT_EDGES.value = 1;
  simple.on = plain;
  return (
    <Canvas key={plain ? 'plain' : 'film'} shadows={plain ? false : 'soft'} className="meet-canvas" dpr={[1, rich ? 1.6 : 1.1]} flat={!plain} camera={{ fov: 27, near: 10, far: 700, position: [0, 62, 248] }} gl={{ antialias: plain, powerPreference: 'high-performance', stencil: false }} onCreated={({ gl }) => plain && printed(gl)}>
      <Scene {...props} />
    </Canvas>
  );
}
