import { useGame } from '../store/gameStore';
import { reloadForNewBuild } from './recover';
import { type Connection, mayFetchAhead } from './rules';

// The page's side of the service worker (vite/sw.js). Everything here fails without a sound: the same
// build runs in sandboxed frames, where storage and workers throw, and in the desktop app.

/** This build's main script, which tells the worker and the reload guard which build the page is. */
const ENTRY = import.meta.url;

/** Only a built game on the web: not the dev server, the desktop app or a file on disk. */
const suitable = () => import.meta.env.PROD && (location.protocol === 'https:' || (location.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)));

function send(message: Record<string, unknown>) {
  navigator.serviceWorker.controller?.postMessage({ ...message, entry: ENTRY });
}

/** Asks for the rest of a whole game, when the line allows. */
function warm() {
  const connection = (navigator as Navigator & { connection?: Connection }).connection;
  if (mayFetchAhead(navigator.onLine, connection)) send({ type: 'warm', quality: useGame.getState().settings.quality });
}

/** Once the page has loaded and has nothing better to do. */
function whenIdle(run: () => void) {
  const later = () => window.setTimeout(() => (window.requestIdleCallback ? window.requestIdleCallback(run, { timeout: 5000 }) : run()), 3000);
  if (document.readyState === 'complete') later();
  else window.addEventListener('load', later, { once: true });
}

export function startOffline() {
  window.addEventListener('vite:preloadError', () => reloadForNewBuild(ENTRY));
  try {
    if (!suitable() || !('serviceWorker' in navigator)) return;
    let idle = false;
    const greet = () => {
      send({ type: 'hello' });
      send({ type: 'keep', urls: performance.getEntriesByType('resource').map((r) => r.name) });
      if (idle) warm();
    };
    navigator.serviceWorker.addEventListener('controllerchange', greet);
    navigator.serviceWorker.addEventListener('message', (e: MessageEvent<{ type?: string; complete?: boolean }>) => {
      if (e.data?.type === 'gone') reloadForNewBuild(ENTRY);
      // For automated checks.
      if (e.data?.type === 'warmed') document.documentElement.dataset.offline = e.data.complete ? 'ready' : 'partial';
    });
    navigator.serviceWorker.register('./sw.js').then(
      () => {
        greet();
        whenIdle(() => {
          idle = true;
          warm();
          useGame.subscribe((s, old) => s.settings.quality !== old.settings.quality && warm());
        });
      },
      () => undefined,
    );
  } catch {
    /* a sandboxed frame */
  }
}
