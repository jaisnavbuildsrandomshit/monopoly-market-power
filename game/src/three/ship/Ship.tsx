import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { GameEvent } from '../../engine/types';
import { onGameEvent, useGame } from '../../store/gameStore';
import { sfx } from '../../audio/sfx';
import { camSeat } from '../CameraRig';
import { SEAT_ANGLE } from '../seating';
import { Band } from './Band';
import { Lamp } from './Lamp';
import { Salon } from './Salon';
import { Sky } from './Sky';
import { Table } from './Table';
import { lightning, rocket, weather } from './weather';

/** Cards that turn the weather. */
const BAD = new Set(['recession', 'coffee-blight', 'chip-shortage', 'oil-spike', 'new-substitute', 'price-war', 'rent-control', 'public-health', 'pollution-tax', 'antitrust-probe']);

/** Where the viewer is looking, as a share of a full turn from the bow. */
const ahead = () => -SEAT_ANGLE[Math.max(0, camSeat.seat) % 4] / (Math.PI * 2);

/** Rockets and thunder: what the city makes of the news. */
function News() {
  const queue = useRef<number[]>([]);
  const thunder = useRef(8);
  const clock = useRef(0);
  useEffect(
    () =>
      onGameEvent((e: GameEvent, when) => {
        if (when !== 'start') return;
        const salute = (n: number, over: number) => {
          for (let k = 0; k < n; k++) queue.current.push(clock.current + (k / Math.max(1, n)) * over + Math.random() * 0.3);
        };
        if (e.t === 'monopoly') salute(4, 1.6);
        else if (e.t === 'finale') salute(5, 2);
        else if (e.t === 'gameOver') salute(16, 8);
        else if (e.t === 'bounty' && e.claimedBy !== null) salute(2, 0.5);
        else if ((e.t === 'card' && BAD.has(e.card)) || e.t === 'bankrupt' || e.t === 'antitrust') {
          lightning(ahead());
          sfx.play('thunder', 0.25);
        }
      }),
    [],
  );
  useFrame((_, dt) => {
    const step = Math.min(dt, 0.1);
    clock.current += step;
    weather.flash = Math.max(0, weather.flash - step * 2.4);
    while (queue.current.length && queue.current[0] <= clock.current) {
      queue.current.shift();
      rocket(ahead());
      sfx.play('pop', 0, 0.6);
    }
    if (weather.storm > 0.55 && !useGame.getState().settings.reduceMotion) {
      thunder.current -= step;
      if (thunder.current <= 0) {
        lightning(ahead() + (Math.random() - 0.5) * 0.2);
        sfx.play('thunder', 0.6 + Math.random(), 0.5);
        thunder.current = 7 + Math.random() * 11;
      }
    }
  });
  return null;
}

/** The airship High Demand, the city under it and the weather outside. */
export function Ship() {
  return (
    <group>
      <Sky />
      <Salon />
      <Band />
      <Table />
      <Lamp />
      <News />
    </group>
  );
}
