import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Group, Mesh, MeshBasicMaterial, Quaternion, RingGeometry, SphereGeometry, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sfx } from '../audio/sfx';
import { useGame } from '../store/gameStore';
import { diceWorld, SEAT_ANGLE } from './CameraRig';
import { AXES, DIE, FACE_ON_AXIS, faceFix, simulateThrow, topFace, toThreeQuat, type Throw } from './diceSim';
import { SURFACE_Y, toWorld } from './layout';
import { DEFAULT_LOOK, type DiceId } from '../cosmetics/types';
import { diceMaterials } from './skins';
import { diceHand } from './DiceHand';

const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]],
};

function pipGeometry() {
  const parts: SphereGeometry[] = [];
  const s = DIE * 0.24;
  AXES.forEach((ax, k) => {
    const value = FACE_ON_AXIS[k];
    const u = Math.abs(ax.x) > 0 ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0);
    const v = Math.abs(ax.y) > 0 ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0);
    for (const [a, b] of PIPS[value]) {
      const g = new SphereGeometry(0.078, 24, 16);
      g.scale(Math.abs(ax.x) > 0 ? 0.35 : 1, Math.abs(ax.y) > 0 ? 0.35 : 1, Math.abs(ax.z) > 0 ? 0.35 : 1);
      const c = ax.clone().multiplyScalar(DIE / 2 - 0.005).addScaledVector(u, a * s).addScaledVector(v, b * s);
      g.translate(c.x, c.y, c.z);
      parts.push(g);
    }
  });
  return mergeGeometries(parts)!;
}

let bodyGeo: RoundedBoxGeometry | null = null;
let pipGeo: ReturnType<typeof pipGeometry> | null = null;

export function makeDie(skin: DiceId = 'ivory') {
  const g = new Group();
  bodyGeo ??= new RoundedBoxGeometry(DIE, DIE, DIE, 10, 0.13);
  pipGeo ??= pipGeometry();
  const mats = diceMaterials(skin);
  const body = new Mesh(bodyGeo, mats.body);
  body.castShadow = true;
  body.receiveShadow = true;
  const pips = new Mesh(pipGeo, mats.pip);
  body.name = 'body';
  pips.name = 'pips';
  g.add(body, pips);
  return g;
}

/** Puts a dice skin on a die. */
function dress(d: Group, skin: DiceId) {
  const mats = diceMaterials(skin);
  (d.getObjectByName('body') as Mesh).material = mats.body;
  (d.getObjectByName('pips') as Mesh).material = mats.pip;
}

const UP = new Vector3(0, 1, 0);
const spin = new Quaternion();

/** Pose die k at frame f of a throw, turned so the throw comes from the roller's side of the table. */
function poseDie(d: Group, thr: Throw, fix: Quaternion, f: number, k: number, angle: number) {
  const [x, y, z] = thr.pos[f][k];
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  d.position.set(x * c + z * s, y, -x * s + z * c);
  spin.setFromAxisAngle(UP, angle);
  d.quaternion.copy(spin).multiply(toThreeQuat(thr.rot[f][k])).multiply(fix);
}

/** Where the dice wait for their roller, in the frame of the roller's seat (a corner of the square in front of them). */
const REST: Vector3[] = [new Vector3(5.2, SURFACE_Y + DIE / 2, 4.7), new Vector3(6.3, SURFACE_Y + DIE / 2, 5.3)];
const restPos = new Vector3();
const restQ = new Quaternion();
const damp = (lambda: number, dt: number) => 1 - Math.exp(-lambda * dt);

export function Dice() {
  const dice = useMemo(() => [makeDie(), makeDie()], []);
  // Double or nothing: a ring in each player's colour runs under the die that is theirs.
  const rings = useMemo(
    () =>
      [0, 1].map(() => {
        const r = new Mesh(new RingGeometry(0.74, 0.9, 48).rotateX(-Math.PI / 2), new MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }));
        r.visible = false;
        r.renderOrder = 3;
        return r;
      }),
    [],
  );
  const anim = useRef<{ id: number; thr: Throw; fix: Quaternion[]; angle: number } | null>(null);
  const settled = useRef(false);
  const skin = useRef<(DiceId | null)[]>([null, null]);
  /** Whose die is whose, while a double or nothing is on the table. */
  const duel = useRef<[number, number] | null>(null);
  const roller = useRef(0);
  const placed = useRef(false);

  useFrame((_, dt) => {
    const st = useGame.getState();
    const game = st.game;
    const play = st.playing;
    // Waiting for a roll with nothing happening: the dice belong to whoever's turn it is.
    const canGlide = !!game && game.phase === 'preRoll' && !play && st.queue.length === 0;
    const thrown = play && (play.event.t === 'dice' || play.event.t === 'duel') ? play.event : null;
    if (thrown) {
      roller.current = thrown.player;
      duel.current = thrown.t === 'duel' ? [thrown.player, thrown.owner] : null;
    }
    else if (!anim.current || canGlide) {
      roller.current = game?.current ?? 0;
      duel.current = null;
    }
    dice.forEach((d, k) => {
      const whose = duel.current ? duel.current[k] : roller.current;
      const want: DiceId = game?.players[whose]?.look?.dice ?? DEFAULT_LOOK.dice;
      if (skin.current[k] !== want) {
        skin.current[k] = want;
        dress(d, want);
      }
      const ring = rings[k];
      ring.visible = !!duel.current;
      if (duel.current) (ring.material as MeshBasicMaterial).color.set(game?.players[whose]?.color ?? '#ffffff').multiplyScalar(1.7);
    });

    if (diceHand.holding) {
      dice.forEach((d, k) => {
        d.position.copy(diceHand.pos[k]);
        d.quaternion.copy(diceHand.quat[k]);
      });
      toWorld(diceWorld.addVectors(dice[0].position, dice[1].position).multiplyScalar(0.5));
      diceHand.sync(dice[0], dice[1], roller.current);
      return;
    }
    if (play && thrown) {
      const e = thrown;
      // The numbers of a double or nothing are shown sooner, so the dice must have stopped by then.
      const rollFor = e.t === 'duel' ? 0.55 : 0.86;
      if (!anim.current || anim.current.id !== play.id) {
        const seed = (st.game?.seed ?? 1) * 31 + play.id * 7919;
        // A throw made by hand on this device carries its gesture; every other throw is the ordinary one.
        const thr = simulateThrow(seed, diceHand.takeGesture(e.player));
        const last = thr.rot.length - 1;
        const fix = [0, 1].map((k) => faceFix(topFace(toThreeQuat(thr.rot[last][k])), e.d[k]));
        anim.current = { id: play.id, thr, fix, angle: SEAT_ANGLE[e.player % 4] };
        settled.current = false;
        // Clacks land exactly where the physics says a die hit something.
        const playback = (play.dur * rollFor) / Math.max(0.001, thr.seconds);
        for (const hit of thr.impacts.slice(0, 14)) sfx.play('clack', hit.t * playback, hit.strength);
      }
      const { thr, fix, angle } = anim.current;
      const p = Math.max(0, Math.min(1, (st.now - play.start) / (play.dur * 1000) / rollFor));
      const f = Math.min(thr.pos.length - 1, Math.floor(p * (thr.pos.length - 1)));
      dice.forEach((d, k) => {
        poseDie(d, thr, fix[k], f, k, angle);
        rings[k].position.set(d.position.x, SURFACE_Y + 0.012, d.position.z);
      });
      toWorld(diceWorld.addVectors(dice[0].position, dice[1].position).multiplyScalar(0.5));
      diceHand.sync(dice[0], dice[1], roller.current);
      return;
    }
    if (anim.current && !settled.current) {
      // Hold the final pose so the result stays readable.
      const { thr, fix, angle } = anim.current;
      const f = thr.pos.length - 1;
      dice.forEach((d, k) => poseDie(d, thr, fix[k], f, k, angle));
      settled.current = true;
    }

    // Before a roll the dice wait by the roller's hand (for everyone: a bot's dice slide to its seat too).
    const angle = SEAT_ANGLE[(game?.current ?? 0) % 4];
    const glide = canGlide;
    if (glide || !placed.current) {
      const k0 = placed.current ? damp(7, dt) : 1;
      dice.forEach((d, k) => {
        restPos.copy(REST[k]).applyAxisAngle(UP, angle);
        restQ.setFromAxisAngle(UP, angle + (k ? 0.5 : -0.3));
        d.position.lerp(restPos, k0);
        // Turn to lie flat: keep only the turn about the vertical, eased.
        d.quaternion.slerp(restQ, k0);
        d.position.y = Math.max(SURFACE_Y + DIE / 2, d.position.y);
      });
      placed.current = true;
    }
    toWorld(diceWorld.addVectors(dice[0].position, dice[1].position).multiplyScalar(0.5));
    diceHand.sync(dice[0], dice[1], roller.current);
  });

  return (
    <>
      <primitive object={dice[0]} />
      <primitive object={dice[1]} />
      <primitive object={rings[0]} />
      <primitive object={rings[1]} />
    </>
  );
}
