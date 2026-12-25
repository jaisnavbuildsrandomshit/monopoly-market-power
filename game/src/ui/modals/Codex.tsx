import { useState } from 'react';
import { CONCEPT_IDS, CONCEPTS } from '../../engine/concepts';
import { useGame } from '../../store/gameStore';
import { ShiftChart } from '../charts/Charts';
import { IconClose } from '../icons';

export function CodexPanel() {
  const game = useGame((s) => s.game);
  const focus = useGame((s) => s.codexFocus);
  const openPanel = useGame((s) => s.openPanel);
  const unlocked = new Set(game?.concepts ?? []);
  const [open, setOpen] = useState<string | null>(focus ?? null);
  const current = open ? CONCEPTS[open] : null;
  return (
    <aside className="side-panel codex" aria-label="Econ codex">
      <header>
        <div>
          <span className="kicker">{game ? `${unlocked.size} of ${CONCEPT_IDS.length} met in this game` : `${CONCEPT_IDS.length} concepts`}</span>
          <h3>Econ codex</h3>
        </div>
        <button className="icon-btn" onClick={() => openPanel(null)} aria-label="Close">
          <IconClose />
        </button>
      </header>
      {current && open ? (
        <article className="concept">
          <button className="link" onClick={() => setOpen(null)}>
            All concepts
          </button>
          <h4>{current.title}</h4>
          <p>{current.body}</p>
          <p className="in-game">
            <strong>In this game:</strong> {current.inGame}
          </p>
          {current.graph !== 'none' ? <ShiftChart kind={current.graph} height={200} /> : null}
        </article>
      ) : (
        <ul className="concept-list">
          {CONCEPT_IDS.map((id) => (
            <li key={id}>
              <button className={`concept-row ${unlocked.has(id) ? 'met' : ''}`} onClick={() => setOpen(id)}>
                <span className="dot" aria-hidden />
                {CONCEPTS[id].title}
                {game && unlocked.has(id) ? <span className="met-tag">met</span> : null}
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
