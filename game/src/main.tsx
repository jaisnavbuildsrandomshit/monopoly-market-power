import { createRoot } from 'react-dom/client';
import { App } from './App';
import { isGameState } from './store/persist';
import { useGame } from './store/gameStore';
import { useOnline } from './net/online';
import { watchInstall } from './pwa/install';
import { startOffline } from './pwa/offline';
import { returnAfterReload } from './pwa/recover';
import { Rescue, Turbulence } from './ui/Rescue';
import './styles/tokens.css';
import './ui/hud/shape';
import './styles/app.css';
import './styles/portraits.css';
import './styles/noir.css';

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
  // An invite link (?join=CODE) opens straight onto the join screen.
  try {
    if (new URLSearchParams(location.search).get('join') && !useGame.getState().game) useGame.getState().goto('online');
  } catch {
    /* ignore */
  }
  returnAfterReload();
  document.getElementById('boot')?.remove();
  createRoot(document.getElementById('root')!).render(
    <Rescue instead={<Turbulence />}>
      <App />
    </Rescue>,
  );
}

// A handle for automated checks and the curious: window.marketPower.store.getState()
(window as unknown as { marketPower: unknown }).marketPower = { store: useGame, online: useOnline };

watchInstall();
startOffline();

const hot = window.claude?.hot;
hot?.snapshot(() => ({ game: useGame.getState().game }));
if (hot?.ready) hot.ready(start);
else start(hot?.data ?? {});
