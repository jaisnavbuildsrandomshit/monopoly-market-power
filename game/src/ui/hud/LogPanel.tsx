import { useGame } from '../../store/gameStore';
import { agree } from '../grammar';
import { IconClose } from '../icons';

export function LogPanel() {
  const game = useGame((s) => s.game);
  const openPanel = useGame((s) => s.openPanel);
  if (!game) return null;
  const entries = game.log.slice(-60).reverse();
  return (
    <aside className="side-panel" aria-label="Game log">
      <header>
        <h3>Game log</h3>
        <button className="icon-btn" onClick={() => openPanel(null)} aria-label="Close">
          <IconClose />
        </button>
      </header>
      <ol className="log">
        {entries.map((l, k) => (
          <li key={k} style={{ ['--pc' as string]: l.player !== null ? game.players[l.player]?.color : undefined }}>
            <span className="log-round">R{l.round}</span> {agree(l.text)}
          </li>
        ))}
      </ol>
    </aside>
  );
}
