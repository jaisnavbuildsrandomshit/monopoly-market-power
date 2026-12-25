import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { CONCEPT_IDS } from '../../engine/concepts';
import type { GameState } from '../../engine/types';
import { useOnline } from '../../net/online';
import { useGame, type Panel } from '../../store/gameStore';
import { IconBook, IconEye, IconGear, IconHelp, IconLog, IconMenu, IconMusic, IconOverhead, IconSound, IconTarget } from '../icons';
import { useVoice } from './floor';
import { TableFacts } from './TopBar';
import { useDrop } from './useDrop';

// Everything that is not needed every turn, behind one button.

export function GameMenu({ game }: { game: GameState }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const button = useRef<HTMLButtonElement>(null);
  const box = useDrop(open, close, button);
  useVoice('panel', open);
  // A window that opens on top has the floor.
  const panel = useGame((s) => s.panel);
  useEffect(() => setOpen(false), [panel, game.phase]);
  return (
    <>
      <button ref={button} className={`icon-btn menu-btn ${open ? 'on' : ''}`} aria-label="Menu" aria-haspopup="dialog" aria-expanded={open} title="Menu" onClick={() => setOpen((o) => !o)}>
        <IconMenu />
      </button>
      {open ? (
        <div className="game-menu" role="dialog" aria-label="Menu" ref={box}>
          <Rows game={game} close={close} />
        </div>
      ) : null}
    </>
  );
}

function Rows({ game, close }: { game: GameState; close(): void }) {
  const openPanel = useGame((s) => s.openPanel);
  const settings = useGame((s) => s.settings);
  const update = useGame((s) => s.updateSettings);
  const room = useOnline((s) => (s.role !== 'local' && s.status === 'playing' ? s.code : null));
  const top = settings.view === 'top';
  const go = (panel: Panel) => () => {
    close();
    openPanel(panel);
  };
  const row = (icon: ReactNode, title: string, note: string, onClick: () => void) => (
    <button key={title} className="menu-row" onClick={onClick}>
      {icon}
      <span>
        <strong>{title}</strong>
        <small>{note}</small>
      </span>
    </button>
  );
  const flip = (icon: ReactNode, title: string, key: 'sound' | 'music') => (
    <button key={key} className={`menu-flip ${settings[key] ? 'on' : ''}`} aria-pressed={settings[key]} onClick={() => update({ [key]: !settings[key] })}>
      {icon}
      {title} <b>{settings[key] ? 'on' : 'off'}</b>
    </button>
  );
  return (
    <>
      <div className="menu-rows">
        {row(top ? <IconEye /> : <IconOverhead />, top ? 'Sit down' : 'Stand up', top ? 'Back to your chair' : 'See the board like a map', () => {
          update({ view: top ? 'fpv' : 'top' });
          close();
        })}
        {row(<IconTarget />, 'Look back', 'Eyes on the board', () => {
          window.dispatchEvent(new Event('mp:recenter'));
          close();
        })}
        {row(<IconBook />, 'Econ codex', `${game.concepts.filter((c) => CONCEPT_IDS.includes(c)).length} of ${CONCEPT_IDS.length} ideas met`, go('codex'))}
        {row(<IconLog />, 'Game log', 'Who did what', go('log'))}
        {row(<IconHelp />, 'How to play', 'The rules, briefly', go('help'))}
        {row(<IconGear />, 'Settings', 'Picture, speed, leave', go('settings'))}
      </div>
      <div className="menu-flips">
        {flip(<IconSound size={18} />, 'Sound', 'sound')}
        {flip(<IconMusic size={18} />, 'Music', 'music')}
      </div>
      <div className="menu-facts">
        <TableFacts game={game} />
        {room ? <span className="pill">Room {room}</span> : null}
      </div>
    </>
  );
}
