import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Group, MathUtils, PMREMGenerator, Vector3 } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { DiceId, Look } from '../../cosmetics/types';
import type { TokenKind } from '../../engine/types';
import { useGame } from '../../store/gameStore';
import { CAST } from '../characters/cast';
import { dress, type Dressed } from '../characters/dress';
import { addProps, buildChair } from '../characters/furniture';
import { attachBody, buildControl, type Detail, loadModel } from '../characters/model';
import { Actor, setFade } from '../characters/motion';
import { makeDie } from '../Dice';
import { SKIN_TIME } from '../skins';
import { useMini } from '../Tokens';
import { makePiece } from '../tokenModels';

// The dressing-room stage: a velvet platform under theatre lights. The character sits in their own chair and
// wears every choice at once; the camera moves to whatever is being changed.

export interface WardrobeStageProps {
  token: TokenKind;
  color: string;
  look: Look;
  focus: 'body' | 'face' | 'piece' | 'dice';
}

const POSES = ['bow', 'wink', 'shimmy', 'hairflip', 'shades'];

/** A pair of dice, enlarged, resting on two different faces. */
function dicePair(skin: DiceId) {
  const g = new Group();
  for (const [x, z, ry, rx] of [
    [-4.4, 1, 0.5, 0],
    [4.2, -1.5, -0.35, Math.PI / 2],
  ]) {
    const d = makeDie(skin);
    d.position.set(x, 3.15, z);
    d.rotation.set(rx, 0, ry === 0.5 ? 0 : ry);
    if (ry === 0.5) d.rotation.y = ry;
    d.scale.setScalar(7);
    g.add(d);
  }
  return g;
}

/** Soft studio reflections: jewellery, satin and eyes need something to mirror. */
function Reflections() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const p = new PMREMGenerator(gl);
    const t = p.fromScene(new RoomEnvironment(), 0.03).texture;
    scene.environment = t;
    scene.environmentIntensity = 0.4;
    return () => {
      scene.environment = null;
      t.dispose();
      p.dispose();
    };
  }, [gl, scene]);
  return null;
}

function Scene({ token, color, look, focus }: WardrobeStageProps) {
  const camera = useThree((s) => s.camera);
  const canvas = useThree((s) => s.gl.domElement);
  const reduce = useGame((s) => s.settings.reduceMotion);
  const detail: Detail = useGame((s) => s.settings.quality === 'low' || s.settings.quality === 'medium') ? 'lite' : 'full';
  const spin = useRef({ yaw: 0.35, drag: false, lastX: 0, idle: 9 });
  const turn = useRef<Group | null>(null);

  // The character: posed at once, visible when the sculpted body has arrived.
  const seat = useMemo(() => {
    const rig = buildControl(token);
    addProps(rig, CAST[token].id);
    const actor = new Actor(rig, CAST[token], 0);
    actor.lap = true;
    actor.idleLook = { kind: 'viewer', point: new Vector3() }; // no board here: they look at you
    const chair = buildChair('#d9b45c');
    return { rig, actor, chair, head: new Vector3(), born: -1 };
  }, [token]);
  const latest = useRef(look);
  latest.current = look;
  useEffect(() => {
    let live = true;
    loadModel(token, detail).then(
      (m) => {
        if (!live) return;
        attachBody(seat.rig, m, latest.current);
        seat.born = 0;
      },
      (e) => console.error('Could not load a character', e),
    );
    return () => {
      live = false;
      seat.rig.dispose();
      seat.born = -1;
    };
  }, [seat, token, detail]);
  // New colours swap materials; new things to wear are built fresh.
  useEffect(() => seat.rig.model?.restyle(look), [seat, look.outfit, look.hair, look.skin]); // eslint-disable-line react-hooks/exhaustive-deps
  const worn = useRef<Dressed | null>(null);
  useEffect(() => {
    const d = dress(seat.rig, token, look, color);
    worn.current = d;
    return () => {
      worn.current = null;
      d.dispose();
    };
  }, [seat, token, color, look.head, look.hat, look.eyewear, look.neck, look.aura]); // eslint-disable-line react-hooks/exhaustive-deps

  const mini = useMini(token, look.piece === 'mini');
  const piece = useMemo(() => {
    const p = makePiece(token, color, look.finish, look);
    p.scale.setScalar(16);
    return p;
  }, [token, color, look, mini]);
  const dice = useMemo(() => dicePair(look.dice), [look.dice]);

  // A short gesture whenever something changes.
  const key = JSON.stringify(look);
  const nth = useRef(0);
  useEffect(() => {
    if (nth.current++) seat.actor.play(POSES[nth.current % POSES.length]);
  }, [key, seat]);

  // Drag to turn.
  useEffect(() => {
    const s = spin.current;
    const down = (e: PointerEvent) => {
      s.drag = true;
      s.lastX = e.clientX;
      canvas.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!s.drag) return;
      s.yaw += (e.clientX - s.lastX) * 0.012;
      s.lastX = e.clientX;
      s.idle = 0;
    };
    const up = () => (s.drag = false);
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    return () => {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
    };
  }, [canvas]);

  const aim = useMemo(() => new Vector3(), []);
  const eye = useMemo(() => new Vector3(0, 0, 0), []);
  const person = focus === 'body' || focus === 'face';
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const time = state.clock.elapsedTime;
    SKIN_TIME.value = time % 3600;
    const s = spin.current;
    s.idle += dt;
    if (person) {
      // People sway gently toward the camera after a while; objects keep turning.
      if (!s.drag && s.idle > 2.5 && !reduce) s.yaw += (Math.sin(time * 0.35) * 0.42 - Math.atan2(Math.sin(s.yaw), Math.cos(s.yaw))) * Math.min(1, dt * 0.9);
    } else if (!s.drag && !reduce) s.yaw += dt * 0.5;
    if (turn.current) turn.current.rotation.y = s.yaw + (person ? Math.PI : 0); // characters face −z
    if (person) {
      seat.actor.viewer.copy(camera.position);
      seat.actor.update(dt, time, null);
      worn.current?.update(dt, time);
      if (seat.born >= 0) seat.born += dt;
      const shown = MathUtils.clamp(seat.born / 0.5, 0, 1);
      setFade(seat.actor.rig, shown);
      worn.current?.show(shown > 0.5);
      seat.rig.bones.head.getWorldPosition(seat.head);
    }
    const y = seat.head.y || 62;
    const want = focus === 'face' ? [0, y + 2, 74, y + 1.5] : focus === 'body' ? [0, 57, 166, 37.5] : focus === 'piece' ? [0, 20, 48, 8] : [0, 22, 40, 4];
    const k = 1 - Math.pow(0.002, dt);
    camera.position.lerp(aim.set(want[0], want[1], want[2]), k);
    eye.lerp(aim.set(0, want[3], 0), k);
    camera.lookAt(eye);
  });

  return (
    <>
      <color attach="background" args={['#14080c']} />
      <Reflections />
      <hemisphereLight args={['#ffe3cf', '#2a0f18', 0.7]} />
      <spotLight position={[42, 116, 88]} angle={0.42} penumbra={0.7} intensity={38000} color="#ffe2bd" castShadow shadow-mapSize={[2048, 2048]} shadow-normalBias={0.06} shadow-bias={-0.0004} shadow-camera-near={40} shadow-camera-far={260} />
      <pointLight position={[-58, 62, -40]} intensity={5200} color="#ff4fa8" />
      <pointLight position={[60, 70, -46]} intensity={4600} color="#55d8ff" />
      <mesh position={[0, -1.2, 0]} receiveShadow>
        <cylinderGeometry args={[37, 39, 2.4, 96]} />
        <meshStandardMaterial color="#5d1029" roughness={0.92} />
      </mesh>
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[34.6, 36.2, 96]} />
        <meshStandardMaterial color="#dcb460" metalness={1} roughness={0.3} />
      </mesh>
      <group ref={turn}>
        {person ? (
          <group position={[0, 0, 6]}>
            <primitive object={seat.rig.root} />
            <primitive object={seat.chair} />
          </group>
        ) : (
          <primitive object={focus === 'piece' ? piece : dice} />
        )}
      </group>
    </>
  );
}

export function WardrobeStage(props: WardrobeStageProps) {
  return (
    <Canvas className="wd-canvas" shadows dpr={[1, 1.75]} camera={{ fov: 26, near: 1, far: 600, position: [0, 58, 176] }} gl={{ antialias: true }}>
      <Scene {...props} />
    </Canvas>
  );
}
