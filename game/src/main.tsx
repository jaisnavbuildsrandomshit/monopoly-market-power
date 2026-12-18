import { createRoot } from 'react-dom/client';
import { App } from './App';
import { isGameState } from './store/persist';
import { useGame } from './store/gameStore';
import './styles/app.css';

declare global {
  interface Window {
    claude?: {
      hot?: {
        snapshot(fn: () => unknown): void;
        ready?(start: (data: unknown) => void): void;
        data?: unknown;
      };
    };
  }
}

function start(data: unknown) {
  // A republished artifact hands back the game that was in progress.
  const saved = (data as { game?: unknown } | null)?.game;
  if (isGameState(saved) && saved.phase !== 'gameOver') useGame.getState().restore(saved);
  document.getElementById('boot')?.remove();
  createRoot(document.getElementById('root')!).render(<App />);
}

// A handle for automated checks and the curious: window.marketPower.store.getState()
(window as unknown as { marketPower: unknown }).marketPower = { store: useGame };

const hot = window.claude?.hot;
hot?.snapshot(() => ({ game: useGame.getState().game }));
if (hot?.ready) hot.ready(start);
else start(hot?.data ?? {});
