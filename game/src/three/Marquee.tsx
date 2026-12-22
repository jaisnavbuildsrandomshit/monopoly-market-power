import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, type InstancedMesh, MeshBasicMaterial, Object3D, SphereGeometry } from 'three';
import { GROUPS } from '../engine/board';
import type { GameEvent } from '../engine/types';
import { WHEEL_INFO } from '../engine/wheel';
import { useGame } from '../store/gameStore';
import { C, Deco, disposeModel } from './kit';
import { wheelView } from './Wheel';

// The bulbs round the edge of the board, like the sign outside a theatre. They are quiet between events:
// the side of the player whose turn it is glows in that player's colour. When something happens they run.

const SIDE = 18;
const COUNT = SIDE * 4;
/** Distance of the bulbs from the middle, and the gap between them. */
const AT = 13.31;
const GAP = (AT * 2) / SIDE;

/** Bulb positions in order round the board, clockwise from the near left corner; `seat` is whose side it is. */
const BULBS = Array.from({ length: COUNT }, (_, k) => {
  const side = Math.floor(k / SIDE);
  const u = -AT + GAP * (k % SIDE);
  // Seat 0 is the near side (+z), 1 the left, 2 the far side, 3 the right.
  const [x, z] = [
    [-u, AT],
    [-AT, -u],
    [u, -AT],
    [AT, u],
  ][side];
  return { x, z, seat: side };
});

const WARM = new Color('#ffb45a');
const OFF = new Color('#3a1a08');
const c = new Color();
const c2 = new Color();

/** Events that set the bulbs running, for how long (seconds), and in whose colour. */
function show(e: GameEvent, colorOf: (p: number) => string): { colors: string[]; secs: number } | null {
  switch (e.t) {
    case 'monopoly':
      return { colors: [colorOf(e.player), GROUPS[e.group].color], secs: 3.2 };
    case 'duel':
      return { colors: [colorOf(e.player), colorOf(e.owner)], secs: 3 };
    case 'bounty':
      return { colors: [colorOf(e.claimedBy ?? e.player), '#ffd27a'], secs: 2 };
    case 'finale':
      return { colors: ['#ff2f45', '#ffd27a'], secs: 4.5 };
    case 'gameOver':
      return { colors: [e.winner === null ? '#ff2f45' : colorOf(e.winner), '#ffd27a'], secs: 9 };
    default:
      return null;
  }
}

export function Marquee() {
  const ref = useRef<InstancedMesh>(null);
  const geo = useMemo(() => new SphereGeometry(0.125, 14, 10), []);
  const mat = useMemo(() => new MeshBasicMaterial({ toneMapped: false }), []);
  const cups = useMemo(() => {
    const d = new Deco();
    for (const b of BULBS) d.cyl('metal', C.gold, 0.15, 0.19, 0.07, b.x, 0, b.z, 12);
    return d.build();
  }, []);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
      disposeModel(cups);
    },
    [geo, mat, cups],
  );
  const levels = useRef<Float32Array>(new Float32Array(COUNT * 3));
  const run = useRef<{ id: number; colors: string[]; until: number } | null>(null);
  const placed = useRef(false);

  useFrame((state, dt) => {
    const m = ref.current;
    if (!m) return;
    if (!placed.current) {
      const o = new Object3D();
      BULBS.forEach((b, k) => {
        o.position.set(b.x, 0.13, b.z);
        o.updateMatrix();
        m.setMatrixAt(k, o.matrix);
        m.setColorAt(k, WARM);
      });
      m.instanceMatrix.needsUpdate = true;
      placed.current = true;
    }
    const st = useGame.getState();
    const t = state.clock.elapsedTime;
    const calm = st.settings.reduceMotion;
    const players = st.game?.players;
    const colorOf = (p: number) => players?.[p]?.color ?? '#ffffff';
    const play = st.playing;
    if (play && run.current?.id !== play.id) {
      const s = show(play.event, colorOf);
      if (s) run.current = { id: play.id, colors: s.colors, until: t + s.secs };
    }
    const now = run.current && t < run.current.until ? run.current : null;
    const turn = st.game && st.game.phase !== 'gameOver' ? st.game.current : -1;
    const lv = levels.current;
    const k0 = 1 - Math.exp(-dt * 16);
    for (let k = 0; k < COUNT; k++) {
      const b = BULBS[k];
      if (wheelView.spin > 0) {
        // Lights chasing round the table with the ball.
        const on = calm ? 0.5 : Math.max(0, Math.cos(((k / COUNT) * 6 + t * (0.5 + wheelView.spin * 1.6)) * Math.PI * 2)) ** 2;
        c.copy(OFF).lerp(WARM, on).multiplyScalar(0.5 + on * 2.2);
      } else if (now) {
        const beat = calm ? 0 : Math.floor(t * 7);
        c.set(now.colors[(k + beat) % 2]).multiplyScalar((k + beat) % 2 ? 2.2 : 0.7);
      } else {
        const mine = b.seat === turn;
        const wave = calm ? 0.5 : 0.5 + 0.5 * Math.cos(k * 1.1 - t * 2.2);
        if (mine) c.set(colorOf(turn)).multiplyScalar(1.1 + 0.9 * wave);
        else {
          c.copy(WARM).multiplyScalar(0.5 + 0.25 * wave);
          if (wheelView.live && k % 3 === 0) c.lerp(c2.set(WHEEL_INFO[wheelView.live.event].color).multiplyScalar(1.3), 0.7);
        }
      }
      lv[k * 3] += (c.r - lv[k * 3]) * k0;
      lv[k * 3 + 1] += (c.g - lv[k * 3 + 1]) * k0;
      lv[k * 3 + 2] += (c.b - lv[k * 3 + 2]) * k0;
      m.setColorAt(k, c.setRGB(lv[k * 3], lv[k * 3 + 1], lv[k * 3 + 2]));
    }
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });

  return (
    <group>
      <primitive object={cups} />
      <instancedMesh ref={ref} args={[geo, mat, COUNT]} frustumCulled={false} />
    </group>
  );
}
