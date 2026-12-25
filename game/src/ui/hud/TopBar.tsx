import { useEffect } from 'react';
import { moodOf } from '../../engine/mood';
import type { GameState } from '../../engine/types';
import { FINALE_MULT, isFinale } from '../../engine/wheel';
import { useOnline } from '../../net/online';
import { useGame } from '../../store/gameStore';
import { money } from '../format';
import { IconBook, IconEye, IconOverhead, IconTarget, IconTrendDown, IconTrendUp, IconVault } from '../icons';
import { SocialButton } from '../SocialWheel';
import { WheelChip } from '../TableEvents';
import { GameMenu } from './GameMenu';
import { useAnimatedNumber } from './useAnimatedNumber';
import { useShape } from './useShape';

export function TopBar({ game }: { game: GameState }) {
  const roomy = useShape() === 'desk';
  return (
    <header className="topbar">
      <div className="top-left">
        <Round game={game} />
        <WheelChip game={game} />
        {roomy ? <TableFacts game={game} /> : null}
      </div>
      <nav className="top-actions" aria-label="Game menu">
        <RoomChip />
        <SocialButton />
        {roomy ? <Shortcuts /> : null}
        <GameMenu game={game} />
      </nav>
    </header>
  );
}

function Round({ game }: { game: GameState }) {
  if (isFinale(game))
    return (
      <span className="round finale" title="Every rent is doubled until the game ends">
        Last round <b>×{FINALE_MULT}</b>
      </span>
    );
  const now = Math.min(game.round, game.maxRounds ?? game.round);
  return (
    <span className="round" aria-label={`Round ${now}${game.maxRounds ? ` of ${game.maxRounds}` : ''}`}>
      Round <b>{now}</b>
      {game.maxRounds ? <small>/{game.maxRounds}</small> : null}
    </span>
  );
}

/** The fund and the mood of the market: on the glass where there is room, in the menu where there is not. */
export function TableFacts({ game }: { game: GameState }) {
  const fund = useAnimatedNumber(useGame((s) => s.visual.fund));
  const bull = moodOf(game) >= 0.6;
  return (
    <>
      <span className="pill fund" title="Taxes and fines collect here. Whoever lands on Public Park shares it with everybody.">
        <IconVault size={16} /> Public Fund {money(fund)}
      </span>
      <span className={`pill ${bull ? 'bull' : 'bear'}`} title={bull ? 'Business is good: demand is up' : 'Business is slow: demand is down'}>
        {bull ? <IconTrendUp size={16} /> : <IconTrendDown size={16} />}
        {bull ? 'Good times' : 'Hard times'}
      </span>
    </>
  );
}

/** What a mouse reaches for most, without opening the menu. */
function Shortcuts() {
  const openPanel = useGame((s) => s.openPanel);
  const codex = useGame((s) => s.panel === 'codex');
  const top = useGame((s) => s.settings.view === 'top');
  const updateSettings = useGame((s) => s.updateSettings);
  return (
    <>
      <button className="icon-btn" onClick={() => updateSettings({ view: top ? 'fpv' : 'top' })} aria-label={top ? 'Sit down at your seat' : 'Stand over the table'} title={top ? 'Sit down (V)' : 'Stand over the table (V)'}>
        {top ? <IconEye /> : <IconOverhead />}
      </button>
      <button className="icon-btn" onClick={() => window.dispatchEvent(new Event('mp:recenter'))} aria-label="Look back at the board" title="Look back at the board (R)">
        <IconTarget />
      </button>
      <button className={`icon-btn ${codex ? 'on' : ''}`} onClick={() => openPanel(codex ? null : 'codex')} aria-label="Econ codex" title="Econ codex (C)">
        <IconBook />
      </button>
    </>
  );
}

/** Online games: the room code. (Reactions and throws live on the social wheel, in every kind of game.) */
export function RoomChip() {
  const role = useOnline((s) => s.role);
  const status = useOnline((s) => s.status);
  const code = useOnline((s) => s.code);
  // Reactions fade on their own; prune them so the cards clear.
  const count = useOnline((s) => s.reactions.length);
  useEffect(() => {
    if (!count) return;
    const t = window.setTimeout(() => {
      const now = performance.now();
      useOnline.setState((s) => ({ reactions: s.reactions.filter((r) => now - r.at < 3500) }));
    }, 3600);
    return () => window.clearTimeout(t);
  }, [count]);
  if (role === 'local' || status !== 'playing' || !code) return null;
  return (
    <span className="room-chip" title="Friends join with this code from Play online">
      <i className="live" aria-hidden="true" />
      Room {code}
    </span>
  );
}
