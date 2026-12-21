import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Box3, BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import type { Look } from '../../cosmetics/types';
import type { TokenKind } from '../../engine/types';
import { useGame } from '../../store/gameStore';
import { buildCharacter, CAST } from '../characters/cast';
import { Actor } from '../characters/motion';
import { makeToken } from '../tokenModels';

// The dressing-room stage: a round velvet platform under a spotlight. The controller replaces this file
// with one that also dresses the character; this first version shows the character, the piece and the dice.

export interface WardrobeStageProps {
  token: TokenKind;
  color: string;
  look: Look;
  focus: 'body' | 'face' | 'piece' | 'dice';
}

const DICE: Record<Look['dice'], [string, number]> = { ivory: ['#f1e8d4', 0], casino: ['#b3202a', 0], onyx: ['#17171c', 0], emerald: ['#14825a', 0], gold: ['#e0b13c', 0.9], galaxy: ['#2a1a6a', 0.3], neon: ['#20f0c0', 0.1], wood: ['#8a5a2b', 0] };
const FINISH: Record<Look['finish'], [string, number]> = { classic: ['', 0.3], gold: ['#e0b13c', 1], chrome: ['#d8dde4', 1], jade: ['#2f9a6c', 0.2], ruby: ['#b3162f', 0.3], obsidian: ['#14141a', 0.6], neon: ['#2af0c8', 0.1], holo: ['#b9a8ff', 0.8], candy: ['#ff7ab6', 0.1], galaxy: ['#2a1a6a', 0.5], lava: ['#ff5a1f', 0.2], ice: ['#a8e4ff', 0.2] };

/** A pair of dice in the chosen colour. */
function makeDice(kind: Look['dice']): Group {
  const [c, metal] = DICE[kind];
  const mat = new MeshStandardMaterial({ color: c, metalness: metal, roughness: 0.3, emissive: kind === 'neon' ? c : '#000000', emissiveIntensity: 0.5 });
  const g = new Group();
  for (const [x, ry] of [[-4, 0.5], [4, -0.4]] as const) {
    const cube = new Mesh(new BoxGeometry(5, 5, 5), mat);
    cube.position.set(x, 3.5, 0);
    cube.rotation.set(0.5, ry, 0.3);
    cube.castShadow = true;
    g.add(cube);
  }
  return g;
}

/** The piece on the board: the token in the chosen finish, or a small version of the character. */
function makePiece(token: TokenKind, color: string, look: Look): Group {
  const g = new Group();
  if (look.piece === 'mini') {
    const mini = buildCharacter(token, color).root;
    mini.scale.multiplyScalar(0.35);
    g.add(mini);
    return g;
  }
  const t = makeToken(token, color);
  const [tint, metal] = FINISH[look.finish];
  if (tint) {
    const mat = new MeshStandardMaterial({ color: tint, metalness: metal, roughness: 0.25, emissive: look.finish === 'neon' || look.finish === 'lava' ? tint : '#000000', emissiveIntensity: 0.4 });
    t.traverse((o) => {
      if ((o as Mesh).isMesh && o.name !== 'ring') (o as Mesh).material = mat;
    });
  }
  t.scale.setScalar(16);
  g.add(t);
  return g;
}

function Scene({ token, color, look, focus }: WardrobeStageProps) {
  const camera = useThree((s) => s.camera);
  const reduce = useGame((s) => s.settings.reduceMotion);
  const spin = useRef({ yaw: 0.35, vel: 0, drag: false, lastX: 0 });
  const root = useRef<Group>(null);
  const built = useMemo(() => {
    const rig = buildCharacter(token, color);
    const box = new Box3().setFromObject(rig.root);
    rig.root.position.z = 9; // seated characters reach forward: centre them on the stage
    return { rig, actor: new Actor(rig, CAST[token], 0), mid: (box.max.y + box.min.y) / 2, head: new Vector3() };
  }, [token, color]);
  const piece = useMemo(() => makePiece(token, color, look), [token, color, look.piece, look.finish]); // eslint-disable-line react-hooks/exhaustive-deps
  const diceObj = useMemo(() => makeDice(look.dice), [look.dice]);

  // A short gesture whenever something changes.
  const key = JSON.stringify(look);
  useEffect(() => {
    built.actor.play(['bow', 'wink', 'shimmy'][key.length % 3]);
  }, [key, built]);

  // Drag to turn.
  useEffect(() => {
    const el = document.querySelector('.wd-stage canvas') as HTMLElement | null;
    if (!el) return;
    const s = spin.current;
    const down = (e: PointerEvent) => ((s.drag = true), (s.lastX = e.clientX), el.setPointerCapture(e.pointerId));
    const move = (e: PointerEvent) => s.drag && ((s.yaw += (e.clientX - s.lastX) * 0.012), (s.vel = 0), (s.lastX = e.clientX));
    const up = () => (s.drag = false);
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
  }, []);

  const aim = useMemo(() => new Vector3(), []);
  useFrame((state, dt) => {
    const s = spin.current;
    if (!s.drag && !reduce) s.yaw += dt * 0.35;
    if (root.current) root.current.rotation.y = s.yaw + Math.PI; // characters face -z
    built.actor.viewer.copy(camera.position);
    built.actor.update(Math.min(dt, 0.05), state.clock.elapsedTime, null);
    // Ease the camera toward the thing in focus.
    built.rig.bones.head.getWorldPosition(built.head);
    const want = { body: [0, built.mid + 6, 178], face: [0, built.head.y + 3, 95], piece: [0, 14, 52], dice: [0, 10, 46] }[focus];
    const k = 1 - Math.pow(0.002, dt);
    camera.position.lerp(aim.set(want[0], want[1], want[2]), k);
    camera.lookAt(0, focus === 'face' ? built.head.y : focus === 'body' ? built.mid : focus === 'piece' ? 7 : 4, 0);
  });

  return (
    <>
      <color attach="background" args={['#14080c']} />
      <hemisphereLight args={['#ffe9c4', '#2a0f18', 0.9]} />
      <spotLight position={[25, 120, 70]} angle={0.45} penumbra={0.7} intensity={26000} color="#fff0d0" castShadow />
      <pointLight position={[-30, 20, -20]} intensity={900} color="#ff4fa8" />
      <mesh position={[0, -1.2, 0]} receiveShadow>
        <cylinderGeometry args={[34, 36, 2.4, 64]} />
        <meshStandardMaterial color="#6e1530" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[32.2, 33.6, 64]} />
        <meshStandardMaterial color="#dcb460" metalness={1} roughness={0.3} />
      </mesh>
      <group ref={root}>
        {focus === 'piece' ? <primitive object={piece} /> : focus === 'dice' ? <primitive object={diceObj} /> : <primitive object={built.rig.root} />}
      </group>
    </>
  );
}

export function WardrobeStage(props: WardrobeStageProps) {
  return (
    <Canvas className="wd-canvas" shadows dpr={[1, 1.5]} camera={{ fov: 32, near: 1, far: 600, position: [0, 45, 178] }} gl={{ antialias: true }}>
      <Scene {...props} />
    </Canvas>
  );
}
