import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { GameEvent } from '../../engine/types';
import { onGameEvent, useGame } from '../../store/gameStore';
import { sfx } from '../../audio/sfx';
import { air } from './air';
import { Lamp } from './Lamp';
import { Room } from './Room';
import { fireworks, Street } from './Street';
import { Table } from './Table';

/** Cards that turn the weather. */
const BAD = new Set(['recession', 'coffee-blight', 'chip-shortage', 'oil-spike', 'new-substitute', 'price-war', 'rent-control', 'public-health', 'pollution-tax', 'antitrust-probe']);
const HUES = ['#ff5a3c', '#ffc24a', '#4ad8ff', '#ff5ac8', '#7dff8a'];

/** Thunder over the hills and fireworks over the strip: what the city makes of the news. */
function News() {
  const queue = useRef<{ at: number; hue: string }[]>([]);
  const thunder = useRef(8);
  const clock = useRef(0);
  useEffect(
    () =>
      onGameEvent((e: GameEvent, when) => {
        if (when !== 'start') return;
        const salute = (n: number, over: number) => {
          for (let k = 0; k < n; k++) queue.current.push({ at: clock.current + (k / Math.max(1, n)) * over + Math.random() * 0.3, hue: HUES[Math.floor(Math.random() * HUES.length)] });
        };
        if (e.t === 'monopoly') salute(5, 2.2);
        else if (e.t === 'finale') salute(5, 2);
        else if (e.t === 'gameOver') salute(16, 8);
        else if (e.t === 'bounty' && e.claimedBy !== null) salute(2, 0.5);
        else if ((e.t === 'card' && BAD.has(e.card)) || e.t === 'bankrupt' || e.t === 'antitrust') {
          air.flash = 1;
          sfx.play('thunder', 0.25);
        }
      }),
    [],
  );
  useFrame((_, dt) => {
    const step = Math.min(dt, 0.1);
    clock.current += step;
    air.flash = Math.max(0, air.flash - step * 2.6);
    air.burst.multiplyScalar(Math.exp(-step * 2.4));
    while (queue.current.length && queue.current[0].at <= clock.current) {
      const q = queue.current.shift()!;
      air.burst.add(tint.set(q.hue).multiplyScalar(0.5));
      if (!useGame.getState().settings.reduceMotion) fireworks.push({ hue: q.hue });
      sfx.play('pop', 0, 0.6);
    }
    if (air.storm > 0.55 && !useGame.getState().settings.reduceMotion) {
      thunder.current -= step;
      if (thunder.current <= 0) {
        air.flash = 1;
        sfx.play('thunder', 0.6 + Math.random(), 0.5);
        thunder.current = 7 + Math.random() * 11;
      }
    }
  });
  return null;
}
const tint = air.burst.clone();

/** The High Demand, late. */
export function Bar() {
  return (
    <group>
      <Room />
      <Street />
      <Table />
      <Lamp />
      <News />
    </group>
  );
}
