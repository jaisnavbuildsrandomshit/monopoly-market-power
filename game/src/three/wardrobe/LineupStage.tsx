import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { AdditiveBlending, BufferAttribute, Color, ConeGeometry, DoubleSide, Group, InstancedMesh, MathUtils, Matrix4, MeshBasicMaterial, PlaneGeometry, PMREMGenerator, ShaderMaterial, type SpotLight, Vector3 } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Look } from '../../cosmetics/types';
import { TOKEN_KINDS } from '../../engine/tokens';
import type { TokenKind } from '../../engine/types';
import { useGame } from '../../store/gameStore';
import { CAST } from '../characters/cast';
import { dress, type Dressed } from '../characters/dress';
import { addProps, buildChair } from '../characters/furniture';
import { attachBody, buildControl, type Detail, loadModel, type Model } from '../characters/model';
import { Actor, setFade } from '../characters/motion';

// Meet the players: the six high rollers in their chairs on a turning stage. Whoever is chosen comes round
// into the spotlight; everybody else waits in the half-light and watches you. One draw per material, small
// models for the ring and the detailed one only for the person in front.

export interface LineupProps {
  /** Who is in the spotlight. */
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

interface Player {
  token: TokenKind;
  root: Group;
  actor: Actor;
  worn: Dressed | null;
  born: number;
  detail: Detail | null;
  head: Vector3;
}

function Reflections() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const p = new PMREMGenerator(gl);
    const t = p.fromScene(new RoomEnvironment(), 0.03).texture;
    scene.environment = t;
    scene.environmentIntensity = 0.2;
    return () => {
      scene.environment = null;
      t.dispose();
      p.dispose();
    };
  }, [gl, scene]);
  return null;
}

/** A velvet curtain hung in a wide curve behind the stage: folds in the geometry, shade in the vertex colours. */
function curtain() {
  const g = new PlaneGeometry(1, 1, 260, 6);
  const p = g.getAttribute('position');
  const colors = new Float32Array(p.count * 3);
  const c = new Color();
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2.5;
    const v = p.getY(i) + 0.5;
    const fold = Math.sin(u * 44) * 0.6 + Math.sin(u * 17 + 1) * 0.4;
    const r = 172 + fold * (3.4 - v * 1.2);
    p.setXYZ(i, Math.sin(u) * r, v * 170 - 2, -Math.cos(u) * r + 20);
    c.setRGB(0.15, 0.01, 0.024).multiplyScalar((0.34 + 0.4 * (fold * 0.5 + 0.5)) * (0.35 + 0.65 * Math.exp(-(((v - 0.3) / 0.42) ** 2))) * (0.4 + 0.6 * Math.cos(Math.min(1.5, Math.abs(u)))));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new BufferAttribute(colors, 3));
  return g;
}

/** The visible beam of the spotlight: a soft cone, brightest at the lamp. */
function beam() {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: { uPower: { value: 1 } },
    vertexShader: 'varying float vY; varying vec3 vN; varying vec3 vE; void main(){ vY = uv.y; vec4 e = modelViewMatrix * vec4(position,1.); vE = normalize(-e.xyz); vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * e; }',
    fragmentShader: 'uniform float uPower; varying float vY; varying vec3 vN; varying vec3 vE; void main(){ float edge = pow(abs(dot(vN, vE)), 2.4); gl_FragColor = vec4(vec3(1., .78, .48) * edge * (.03 + .17 * vY * vY) * uPower, 1.); }',
  });
}

const BULBS = 60;

function Set({ lead }: { lead: React.RefObject<number> }) {
  const reduce = useGame((s) => s.settings.reduceMotion);
  const drape = useMemo(curtain, []);
  const drapeMat = useMemo(() => new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }), []);
  const cone = useMemo(() => new ConeGeometry(40, 176, 40, 1, true), []);
  const coneMat = useMemo(beam, []);
  const bulbs = useRef<InstancedMesh>(null);
  const tint = useMemo(() => new Color(), []);
  useEffect(() => {
    const m = new Matrix4();
    for (let k = 0; k < BULBS; k++) {
      const a = (k / BULBS) * Math.PI * 2;
      bulbs.current?.setMatrixAt(k, m.makeTranslation(Math.sin(a) * 96.4, -1.4, Math.cos(a) * 96.4));
    }
    if (bulbs.current) bulbs.current.instanceMatrix.needsUpdate = true;
    return () => {
      drape.dispose();
      drapeMat.dispose();
      cone.dispose();
      coneMat.dispose();
    };
  }, [drape, drapeMat, cone, coneMat]);
  const beat = useRef(-1);
  useFrame(({ clock }) => {
    coneMat.uniforms.uPower.value = lead.current!;
    // The rim lights chase round the stage, ten steps a second at most.
    const step = reduce ? 0 : Math.floor(clock.elapsedTime * 7);
    const mesh = bulbs.current;
    if (!mesh || step === beat.current) return;
    beat.current = step;
    for (let k = 0; k < BULBS; k++) mesh.setColorAt(k, tint.set('#ffb45a').multiplyScalar(reduce || (k + step) % 4 === 0 ? 2.4 : 0.55));
    mesh.instanceColor!.needsUpdate = true;
  });
  return (
    <>
      <mesh geometry={drape} material={drapeMat} />
      <mesh position={[0, -2, 0]} receiveShadow>
        <cylinderGeometry args={[95, 98, 4, 72]} />
        <meshStandardMaterial color="#1d070d" roughness={0.42} />
      </mesh>
      <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[91, 93.4, 96]} />
        <meshStandardMaterial color="#dcb460" metalness={1} roughness={0.3} />
      </mesh>
      <mesh position={[0, -4, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[220, 48]} />
        <meshStandardMaterial color="#12060a" roughness={0.6} />
      </mesh>
      <instancedMesh ref={bulbs} args={[undefined, undefined, BULBS]} frustumCulled={false}>
        <sphereGeometry args={[1.1, 8, 6]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <mesh geometry={cone} material={coneMat} position={[0, 87, RING + 2]} renderOrder={5} />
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
  const rich = quality !== 'low' && quality !== 'medium';
  const index = TOKEN_KINDS.indexOf(front);
  const latest = useRef({ front, looks });
  latest.current = { front, looks };
  const lead = useRef(1);
  const key = useRef<SpotLight>(null);

  const ring = useMemo(() => new Group(), []);
  const cast = useMemo<Player[]>(
    () =>
      TOKEN_KINDS.map((token, k) => {
        const rig = buildControl(token);
        addProps(rig, CAST[token].id);
        const actor = new Actor(rig, CAST[token], 0);
        actor.lap = true;
        actor.idleLook = { kind: 'viewer', point: new Vector3() };
        const root = new Group();
        root.position.set(Math.sin(k * STEP) * RING, 0, Math.cos(k * STEP) * RING);
        root.rotation.y = k * STEP + Math.PI; // they face −z, so this turns them outward
        root.add(rig.root, buildChair('#d9b45c'));
        ring.add(root);
        return { token, root, actor, worn: null, born: -1, detail: null, head: new Vector3(0, 60, 0) };
      }),
    [ring],
  );

  // Bodies arrive one at a time, whoever is nearest the light first. The shaders are ready before anyone shows.
  useEffect(() => {
    let live = true;
    const start = TOKEN_KINDS.indexOf(latest.current.front);
    const order = [0, 1, 5, 2, 4, 3].map((d) => cast[(start + d) % N]);
    void (async () => {
      for (const p of order) {
        const model = await loadModel(p.token, 'lite').catch(() => null);
        if (!live) return;
        if (!model || p.detail) continue;
        attachBody(p.actor.rig, model, latest.current.looks[p.token]);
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

  // The person in the light gets the detailed body once they have been there a moment.
  useEffect(() => {
    if (!rich) return;
    let live = true;
    const p = cast[index];
    const swap = async () => {
      await new Promise((r) => window.setTimeout(r, 500));
      const model: Model | null = live ? await loadModel(p.token, 'full').catch(() => null) : null;
      if (!live || !model || p.detail !== 'lite' || p.born < 0) return;
      p.actor.rig.dispose();
      attachBody(p.actor.rig, model, latest.current.looks[p.token]);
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

  useEffect(() => {
    key.current?.target.position.set(0, 40, RING);
    key.current?.target.updateMatrixWorld();
  }, []);

  const turn = useRef(-index * STEP);
  const frame = useRef(0);
  const compact = size.width < 860;
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    frame.current++;
    // The short way round to whoever was picked.
    const want = -index * STEP;
    const gap = Math.atan2(Math.sin(want - turn.current), Math.cos(want - turn.current));
    turn.current += reduce ? gap : gap * (1 - Math.exp(-dt * 5.5));
    ring.rotation.y = turn.current;
    // The light dips while the stage turns and comes up on the new face.
    lead.current += ((Math.abs(gap) > 0.12 ? 0.15 : 1) - lead.current) * (1 - Math.exp(-dt * 7));
    if (key.current) key.current.intensity = 44000 * lead.current;
    const cam = state.camera;
    cast.forEach((p, k) => {
      const isFront = k === index;
      if (p.born >= 0) p.born += Math.min(delta, 0.3); // real time: a slow machine must not fade slowly too
      // Those in the shade move at a third of the rate, and never on the same frame.
      const every = isFront ? 1 : 3;
      if (p.born >= 0 && (frame.current + k) % every === 0) {
        p.actor.viewer.copy(cam.position);
        p.actor.update(dt * every, t, null);
        p.worn?.update(dt * every, t);
        const shown = MathUtils.clamp(p.born / 0.45, 0, 1);
        if (p.born < 2) setFade(p.actor.rig, shown);
        p.worn?.show(shown > 0.5);
      } else if (p.born < 0) p.worn?.show(false);
      if (isFront) p.actor.rig.bones.head.getWorldPosition(p.head);
    });
    const sway = reduce ? 0 : Math.sin(t * 0.3) * 2.2;
    cam.position.set(sway, 62, compact ? 310 : 248);
    cam.lookAt(0, compact ? 58 : 44, RING);
  });

  // The panel covers the left side of a wide window and the lower half of a narrow one: put the stage in what is left.
  useEffect(() => {
    const cam = camera as typeof camera & { setViewOffset(fw: number, fh: number, x: number, y: number, w: number, h: number): void; clearViewOffset(): void };
    const { width: w, height: h } = size;
    const low = h < 520 && w > h;
    cam.setViewOffset(w, h, compact && !low ? 0 : -Math.min(230, w * 0.17), compact && !low ? h * 0.25 : h * 0.02, w, h);
    return () => cam.clearViewOffset();
  }, [camera, size, compact]);

  return (
    <>
      <color attach="background" args={['#0c0407']} />
      <Reflections />
      <hemisphereLight args={['#ffd9c0', '#2a0f18', 0.14]} />
      <spotLight ref={key} position={[26, 150, 170]} angle={0.21} penumbra={0.8} intensity={44000} color="#ffe2bd" castShadow={rich} shadow-mapSize={[1024, 1024]} shadow-normalBias={0.06} shadow-bias={-0.0004} shadow-camera-near={60} shadow-camera-far={260} />
      <pointLight position={[-70, 70, 30]} intensity={3400} color="#ff4fa8" />
      <pointLight position={[74, 74, 26]} intensity={3000} color="#55d8ff" />
      <Set lead={lead} />
      <primitive object={ring} />
      {/* Simple shapes to click on: testing against the bodies would be slow. */}
      <Picker ring={ring} onPick={onPick} />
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
  return (
    <Canvas className="meet-canvas" shadows={rich} dpr={[1, rich ? 1.6 : 1.1]} camera={{ fov: 27, near: 10, far: 700, position: [0, 62, 248] }} gl={{ antialias: true, powerPreference: 'high-performance', stencil: false }}>
      <Scene {...props} />
    </Canvas>
  );
}
