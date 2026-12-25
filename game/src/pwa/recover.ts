import { useOnline } from '../net/online';
import { useGame, type Screen } from '../store/gameStore';
import { mayReload } from './rules';

// A release replaces the files of the last one. A page opened before then may find one gone: load the new
// build and go back to where the player was.

const TRIED = 'market-power-reloaded';
const BACK = 'market-power-return';
const SCREENS: Screen[] = ['meet', 'setup', 'online', 'wardrobe', 'game'];

export function reloadForNewBuild(entry: string) {
  try {
    const before = sessionStorage.getItem(TRIED);
    if (!mayReload({ online: navigator.onLine, local: useOnline.getState().role === 'local', entry, before })) return;
    sessionStorage.setItem(TRIED, entry);
    sessionStorage.setItem(BACK, useGame.getState().screen);
    location.reload();
  } catch {
    /* without session storage a loop could not be ruled out: the Reload button remains */
  }
}

/** After such a reload: back to the same screen, the saved game continued. */
export function returnAfterReload() {
  try {
    const screen = sessionStorage.getItem(BACK) as Screen | null;
    sessionStorage.removeItem(BACK);
    if (!screen || !SCREENS.includes(screen)) return;
    if (screen === 'game') useGame.getState().continueSaved();
    else useGame.getState().goto(screen);
  } catch {
    /* ignore */
  }
}
