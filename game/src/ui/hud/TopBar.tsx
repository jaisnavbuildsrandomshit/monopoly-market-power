import { useEffect } from 'react';
import { moodOf } from '../../engine/mood';
import type { GameState } from '../../engine/types';
import { FINALE_MULT, isFinale } from '../../engine/wheel';
import { useOnline } from '../../net/online';
import { useGame } from '../../store/gameStore';
import { money } from '../format';
import { IconBook, IconEye, IconGear, IconLog, IconOverhead, IconTarget, IconTrendDown, IconTrendUp, IconVault } from '../icons';
import { SocialButton } from '../SocialWheel';
import { WheelChip } from '../TableEvents';
import { useAnimatedNumber } from './useAnimatedNumber';

export function TopBar({ game }: { game: GameState }) {
  const openPanel = useGame((s) => s.openPanel);
  const panel = useGame((s) => s.panel);
  const view = useGame((s) => s.settings.view);
  const updateSettings = useGame((s) => s.updateSettings);
  const fund = useAnimatedNumber(useGame((s) => s.visual.fund));
  const mood = moodOf(game);
  const bull = mood >= 0.6;
  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark">Market Power</span>
        {isFinale(game) ? (
          <span className="round finale" title="Every rent is doubled until the game ends">
            Last round · rents ×{FINALE_MULT}
          </span>
        ) : (
          <span className="round">
            Round {Math.min(game.round, game.maxRounds ?? game.round)}
            {game.maxRounds ? ` of ${game.maxRounds}` : ''}
          </span>
        )}
      </div>
      <div className="top-stats">
        <span className={`pill ${bull ? 'bull' : 'bear'}`} title="Market mood follows the active shocks">
          {bull ? <IconTrendUp size={16} /> : <IconTrendDown size={16} />}
          {bull ? 'Bull market' : 'Bear market'}
        </span>
        <span className="pill fund" title="Taxes and fines collect here; Public Park pays it to everyone">
          <IconVault size={16} /> Public Fund {money(fund)}
        </span>
        <WheelChip game={game} />
      </div>
      <nav className="top-actions" aria-label="Game menu">
        <OnlineControls />
        <SocialButton />
        <button
          className="icon-btn"
          onClick={() => updateSettings({ view: view === 'top' ? 'fpv' : 'top' })}
          aria-label={view === 'top' ? 'Sit down at your seat' : 'Stand over the table'}
          title={view === 'top' ? 'Sit down at your seat (V)' : 'Stand over the table (V)'}
        >
          {view === 'top' ? <IconEye /> : <IconOverhead />}
        </button>
        <button className="icon-btn" onClick={() => window.dispatchEvent(new Event('mp:recenter'))} aria-label="Look back at the board" title="Look back at the board (R)">
          <IconTarget />
        </button>
        <button className={`icon-btn ${panel === 'codex' ? 'on' : ''}`} onClick={() => openPanel(panel === 'codex' ? null : 'codex')} aria-label="Econ codex" title="Econ codex (C)">
          <IconBook />
          <span className="badge">{game.concepts.length}</span>
        </button>
        <button className={`icon-btn ${panel === 'log' ? 'on' : ''}`} onClick={() => openPanel(panel === 'log' ? null : 'log')} aria-label="Game log" title="Game log">
          <IconLog />
        </button>
        <button className={`icon-btn ${panel === 'settings' ? 'on' : ''}`} onClick={() => openPanel(panel === 'settings' ? null : 'settings')} aria-label="Settings" title="Settings">
          <IconGear />
        </button>
      </nav>
    </header>
  );
}

/** Online games: the room code. (Reactions and throws live on the social wheel, in every kind of game.) */
function OnlineControls() {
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
