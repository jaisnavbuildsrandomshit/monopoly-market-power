import { claim, useFloor } from './hud/floor';
import '../styles/dice.css';

// A small hint beside the dice, shown the first two times a player could throw them and never again
// once they have. Remembered in localStorage.

const KEY = 'market-power-roll-hint-v1';

interface Memory {
  /** How many times the chance to throw has come up with the hint showing. */
  shown: number;
  thrown: boolean;
}

function read(): Memory {
  try {
    const m = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Memory>;
    return { shown: Number.isFinite(m.shown) ? Number(m.shown) : 0, thrown: m.thrown === true };
  } catch {
    return { shown: 0, thrown: false };
  }
}
function write(m: Memory) {
  try {
    localStorage.setItem(KEY, JSON.stringify(m));
  } catch {
    /* private mode: the hint just comes back next time */
  }
}

/** Call when the player throws the dice by hand: the hint is done for good. */
export function markThrown() {
  write({ ...read(), thrown: true });
}

/**
 * The hint itself, drawn straight into the page (it follows the dice every frame, so it stays out of
 * React). `active`: the dice can be grabbed right now. `held`: they are in the hand. `x`, `y`: screen
 * position of the dice in CSS pixels, or null when they are off screen.
 */
export function createRollHint(parent: HTMLElement) {
  const el = document.createElement('div');
  el.className = 'roll-hint';
  el.setAttribute('role', 'note');
  el.textContent = 'Grab the dice and throw';
  el.style.display = 'none';
  parent.appendChild(el);
  let wasActive = false;
  let half = 0; // half its width, measured once: it never runs off the side of a phone
  let show = false;
  let release: (() => void) | null = null;
  return {
    update(active: boolean, held: boolean, x: number | null, y: number | null) {
      if (active && !wasActive) {
        // A new chance to throw: the hint shows on the first two.
        const m = read();
        show = !m.thrown && m.shown < 2;
        if (show) write({ ...m, shown: m.shown + 1 });
      }
      if (!active) show = false;
      wasActive = active;
      const wants = show && active && !held && x !== null && y !== null;
      if (wants && !release) release = claim('hint');
      else if (!wants && release) {
        release();
        release = null;
      }
      const visible = wants && useFloor.getState().voice === 'hint';
      el.style.display = visible ? '' : 'none';
      if (visible) {
        half ||= el.offsetWidth / 2 + 8;
        el.style.left = `${Math.round(Math.min(Math.max(x!, half), Math.max(half, parent.clientWidth - half)))}px`;
        el.style.top = `${Math.round(y! - 64)}px`;
      }
    },
    dispose() {
      release?.();
      el.remove();
    },
  };
}
