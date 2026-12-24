import { useGame } from '../store/gameStore';

// The game's own reduce-motion setting, handed to the stylesheets as a class on the page.
if (typeof document !== 'undefined') {
  const mark = (on: boolean) => document.documentElement.classList.toggle('still-motion', on);
  mark(useGame.getState().settings.reduceMotion);
  useGame.subscribe((s) => mark(s.settings.reduceMotion));
}
