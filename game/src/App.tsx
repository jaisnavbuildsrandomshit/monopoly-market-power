import { useEffect, useRef, useState } from 'react';
import { AudioDirector } from './audio/AudioDirector';
import { controlsSeat, useOnline } from './net/online';
import { OnlineLobby } from './ui/Online';
import { actorOf, isBusy, useGame } from './store/gameStore';
import { Stage } from './three/Stage';
import { Hud, LogPanel, Toasts } from './ui/Hud';
import { Coach } from './ui/Coach';
import { Decisions } from './ui/modals/Decisions';
import { ManagePanel, TradePanel } from './ui/modals/Manage';
import { CodexPanel, HelpPanel, SettingsPanel } from './ui/modals/Panels';
import { Setup, Title } from './ui/Title';
import { Wardrobe } from './ui/Wardrobe';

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
      {webgl ? screen === 'wardrobe' ? null : <Stage /> : <div className="no-webgl-bg" />}
      {!webgl || lost ? (
        <div className="gl-notice" role="alert">
          <strong>{lost ? 'The 3D view stopped.' : 'This browser could not start 3D graphics.'}</strong>
          <p>{lost ? 'Your graphics card reset. Your game is saved: reload the page to continue.' : 'Market Power needs WebGL 2. Try an up-to-date Chrome, Edge, Firefox or Safari, or turn on hardware acceleration.'}</p>
          {lost ? (
            <button className="btn primary" onClick={() => location.reload()}>
              Reload
            </button>
          ) : null}
        </div>
      ) : null}
      {screen === 'title' ? <Title /> : null}
      {screen === 'setup' ? <Setup /> : null}
      {screen === 'online' ? <OnlineLobby /> : null}
      {screen === 'wardrobe' ? <Wardrobe /> : null}
      {screen === 'game' ? <Hud /> : null}
      {screen === 'game' ? <Decisions /> : null}
      {screen === 'game' ? <Coach /> : null}
      {panel === 'codex' ? <CodexPanel /> : null}
      {panel === 'settings' ? <SettingsPanel /> : null}
      {panel === 'help' ? <HelpPanel /> : null}
      {panel === 'log' ? <LogPanel /> : null}
      {panel === 'manage' && screen === 'game' ? <ManagePanel /> : null}
      {panel === 'trade' && screen === 'game' ? <TradePanel /> : null}
      <Toasts />
      <AudioDirector />
    </div>
  );
}
