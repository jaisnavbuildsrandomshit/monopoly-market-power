import './fonts';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { AudioDirector } from './audio/AudioDirector';
import { controlsSeat, useOnline } from './net/online';

import { actorOf, isBusy, useGame } from './store/gameStore';

import { Rescue } from './ui/Rescue';
import { Setup, Title } from './ui/Title';

const OnlineLobby = lazy(() => import('./ui/Online').then(m => ({default: m.OnlineLobby})));
const FlatBoard = lazy(() => import('./ui/FlatBoard').then(m => ({default: m.FlatBoard})));
const Stage = lazy(() => import('./three/Stage').then(m => ({default: m.Stage})));
const Hud = lazy(() => import('./ui/Hud').then(m => ({default: m.Hud})));
const LogPanel = lazy(() => import('./ui/hud/LogPanel').then(m => ({default: m.LogPanel})));
const Toasts = lazy(() => import('./ui/hud/Toasts').then(m => ({default: m.Toasts})));
const Coach = lazy(() => import('./ui/Coach').then(m => ({default: m.Coach})));
const Decisions = lazy(() => import('./ui/modals/Decisions').then(m => ({default: m.Decisions})));
const ManagePanel = lazy(() => import('./ui/modals/Manage').then(m => ({default: m.ManagePanel})));
const TradePanel = lazy(() => import('./ui/modals/Manage').then(m => ({default: m.TradePanel})));
const CodexPanel = lazy(() => import('./ui/modals/Codex').then(m => ({default: m.CodexPanel})));
const HelpPanel = lazy(() => import('./ui/modals/Help').then(m => ({default: m.HelpPanel})));
const SettingsPanel = lazy(() => import('./ui/modals/Settings').then(m => ({default: m.SettingsPanel})));
const Meet = lazy(() => import('./ui/Meet').then(m => ({default: m.Meet})));
const Wardrobe = lazy(() => import('./ui/Wardrobe').then(m => ({default: m.Wardrobe})));

function hasWebGL2(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!c.getContext('webgl2');
  } catch {
    return false;
  }
}

/** Keyboard: Space = the primary action on screen (or hurry the rivals along), B = buy, A = auction, C = codex, V = sit or stand, R = look back at the board, Esc = close. */
function useHotkeys() {
  const hurried = useRef(-1e9);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
      const st = useGame.getState();
      if (e.key === 'Escape') {
        if (st.panel) st.openPanel(null);
        else if (st.selected !== null) st.select(null);
        return;
      }
      if (st.screen === 'game' && (e.key === 'v' || e.key === 'V')) {
        st.updateSettings({ view: st.settings.view === 'top' ? 'fpv' : 'top' });
        return;
      }
      if (st.screen === 'game' && (e.key === 'r' || e.key === 'R')) {
        window.dispatchEvent(new Event('mp:recenter'));
        return;
      }
      if (st.screen !== 'game' || !st.game) return;
      if (isBusy(st) || !controlsSeat(st.game, actorOf(st.game))) {
        // Nothing to decide: Space hurries the table along instead.
        if (e.key === ' ' && !e.repeat && t?.tagName !== 'BUTTON' && useOnline.getState().role === 'local' && st.game.phase !== 'gameOver') {
          e.preventDefault();
          hurried.current = e.timeStamp;
          st.setRush(!st.rush);
        }
        return;
      }
      // One more tap to hurry, just as your own turn begins, must not roll the dice for you.
      if (e.key === ' ' && e.timeStamp - hurried.current < 500) return;
      const click = (key: string) => {
        const btn = document.querySelector<HTMLButtonElement>(`[data-hotkey="${key}"]:not([disabled])`);
        if (btn) {
          e.preventDefault();
          btn.click();
        }
      };
      if ((e.key === ' ' || e.key === 'Enter') && t?.tagName === 'BUTTON') return;
      if (e.key === ' ' || e.key === 'Enter') click('space');
      else if (e.key === 'b' || e.key === 'B') click('b');
      else if (e.key === 'a' || e.key === 'A') click('a');
      else if (e.key === 'c' || e.key === 'C') st.openPanel(st.panel === 'codex' ? null : 'codex');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

export function App() {
  const screen = useGame((s) => s.screen);
  const panel = useGame((s) => s.panel);
  const [webgl] = useState(hasWebGL2);
  // Checks and online rooms can observe readiness without mounting a renderer in the menu.
  useEffect(() => {
    if (screen !== 'game') useGame.getState().tick(performance.now());
  }, [screen]);
  const map = useGame(s => s.settings.flatBoard);
  const [lost, setLost] = useState(false);
  useHotkeys();

  useEffect(() => {
    const onLost = (e: Event) => {
      e.preventDefault();
      setLost(true);
    };
    document.addEventListener('webglcontextlost', onLost, true);
    return () => document.removeEventListener('webglcontextlost', onLost, true);
  }, []);

  return (
    <div className={`app screen-${screen}`}>
      {screen === 'game' && (
        <Suspense fallback={<div className="preparing" role="status">Setting the table…</div>}>
          {webgl && !lost && !map ? <Rescue instead={<FlatBoard />}><Stage /></Rescue> : <FlatBoard />}
        </Suspense>
      )}
      {screen === 'title' ? <Title /> : null}
      {screen === 'setup' ? <Setup /> : null}
      <Suspense fallback={<div className="preparing" role="status">Loading…</div>}>
      {screen === 'meet' ? <Meet webgl={webgl && !lost} /> : null}
      {screen === 'online' ? <OnlineLobby /> : null}
      {screen === 'wardrobe' && (webgl && !lost ? <Wardrobe /> :
        <div className="gl-notice" role="alert">The wardrobe needs 3D graphics.
          <button className="btn" onClick={() => useGame.getState().goto('title')}>Back to menu</button>
        </div>)}
      {screen === 'game' ? <Hud /> : null}
      {screen === 'game' ? <Decisions /> : null}
      {screen === 'game' ? <Coach /> : null}
      {panel === 'codex' ? <CodexPanel /> : null}
      {panel === 'settings' ? <SettingsPanel /> : null}
      {panel === 'help' ? <HelpPanel /> : null}
      {panel === 'log' ? <LogPanel /> : null}
      {panel === 'manage' && screen === 'game' ? <ManagePanel /> : null}
      {panel === 'trade' && screen === 'game' ? <TradePanel /> : null}
      {screen === 'game' && <Toasts />}
      </Suspense>
      <AudioDirector />
    </div>
  );
}
