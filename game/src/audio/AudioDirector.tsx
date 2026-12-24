import { useEffect } from 'react';
import { eventDuration } from '../store/director';
import { isFinale } from '../engine/wheel';
import { onGameEvent, useGame } from '../store/gameStore';
import { sfx } from './sfx';

/** Cards that hurt someone get the ominous stinger. */
const BAD_CARDS = new Set(['recession', 'coffee-blight', 'chip-shortage', 'oil-spike', 'new-substitute', 'price-war', 'rent-control', 'antitrust-probe', 'pollution-tax', 'infrastructure', 'tariff', 'gouging-law', 'public-health']);

/** Turns game events into sounds, and keeps the audio settings in step. */
export function AudioDirector() {
  const sound = useGame((s) => s.settings.sound);
  const music = useGame((s) => s.settings.music);
  const ambience = useGame((s) => s.settings.ambience);
  const volumes = useGame((s) => s.settings.volumes);

  useEffect(() => sfx.setEnabled(sound), [sound]);
  useEffect(() => sfx.setMusic(music), [music]);
  useEffect(() => sfx.setAmbience(ambience), [ambience]);
  useEffect(() => sfx.setVolumes(volumes), [volumes]);
  const finale = useGame((s) => s.screen === 'game' && !!s.game && s.game.phase !== 'gameOver' && isFinale(s.game) && !s.queue.some((e) => e.t === 'finale'));
  useEffect(() => sfx.setDriving(finale), [finale]);

  // A faint tick when the pointer moves onto a button, a click when one is pressed.
  useEffect(() => {
    let last = 0;
    const over = (e: PointerEvent) => {
      const b = (e.target as HTMLElement | null)?.closest?.('button:not([disabled])');
      if (!b || e.pointerType !== 'mouse') return;
      const now = performance.now();
      if (now - last > 70) sfx.play('tick');
      last = now;
    };
    const down = (e: PointerEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('button:not([disabled])')) sfx.play('click');
    };
    document.addEventListener('pointerover', over);
    document.addEventListener('pointerdown', down);
    return () => {
      document.removeEventListener('pointerover', over);
      document.removeEventListener('pointerdown', down);
    };
  }, []);

  useEffect(() => {
    const unlock = () => sfx.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(
    () =>
      onGameEvent((e, when) => {
        if (when !== 'start') return;
        const st = useGame.getState();
        const speed = Math.max(0.25, st.settings.speed);
        switch (e.t) {
          case 'dice':
            sfx.play('shake'); // the clacks are scheduled by the dice themselves, on each physics impact
            break;
          case 'move':
            if (e.kind === 'walk') {
              const seconds = eventDuration(e, speed);
              e.path.forEach((_, k) => {
                if (k % Math.max(1, Math.ceil(e.path.length / 12)) === 0) sfx.play('hop', seconds * k / e.path.length);
              });
              sfx.play('land', seconds);
            } else sfx.play('siren');
            break;
          case 'pay':
            if (e.amount > 0) sfx.play('paper');
            if (e.reason === 'Volume bonus') sfx.play('harp');
            if (e.amount >= 200 && e.reason.startsWith('Rent at')) sfx.play('chaching');
            break;
          case 'buy':
            sfx.play('buy');
            break;
          case 'deal':
            sfx.play('card');
            sfx.play('click', 0.3);
            break;
          case 'auction':
            if (e.winner !== null) sfx.play('buy');
            break;
          case 'build':
            sfx.play('build');
            break;
          case 'sell':
          case 'mortgage':
          case 'price':
          case 'strategy':
            sfx.play('click');
            break;
          case 'card': {
            sfx.play('card');
            sfx.play(BAD_CARDS.has(e.card) ? 'stingBad' : 'stingGood', 0.25);
            break;
          }
          case 'court':
            sfx.play('gavel');
            break;
          case 'antitrust':
            sfx.play('siren');
            sfx.play('gavel', 1.2);
            break;
          case 'monopoly':
            sfx.play('fanfare');
            sfx.play('cheer', 0.3);
            for (let k = 0; k < 6; k++) sfx.play('pop', 0.15 + k * 0.09);
            break;
          case 'payday':
            sfx.play('chaching');
            break;
          case 'trick':
            sfx.play('card');
            if (e.blocked) sfx.play('gavel', 0.6);
            else sfx.play(e.target === undefined ? 'stingGood' : 'stingBad', 0.25);
            break;
          case 'skill':
            // Bigger than a trick: a flourish first, then what it means for the others.
            sfx.play('card');
            sfx.play('fanfare', 0.1);
            if (e.skill === 'levy' || e.skill === 'collection') sfx.play('chaching', 0.7);
            else if (e.skill === 'frozen' || e.skill === 'sleight') sfx.play('stingBad', 0.7);
            else sfx.play('stingGood', 0.7);
            break;
          case 'draw':
            if (st.game && !st.game.players[e.player]?.bot) sfx.play('card', 0.2);
            break;
          case 'lunch':
            sfx.play('harp');
            break;
          case 'bankrupt':
            sfx.play('trombone');
            break;
          case 'heat':
            if (e.heat >= 70 && e.delta > 0) sfx.play('heartbeat');
            break;
          case 'turn':
            if (st.game && !st.game.players[e.player]?.bot) sfx.play('turn');
            break;
          case 'gameOver':
            sfx.play('fanfare');
            sfx.play('cheer', 0.4);
            for (let k = 0; k < 10; k++) sfx.play('pop', 0.2 + k * 0.08);
            break;
          default:
            break;
        }
      }),
    [],
  );
  return null;
}
