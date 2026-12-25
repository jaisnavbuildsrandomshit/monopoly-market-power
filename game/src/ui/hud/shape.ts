// The three shapes of the screen, and how much of its edges the interface keeps for itself. Decided here once:
// the styles read it from <html data-shape>, the camera frames the faces and the board in what is left.

/** Upright, a phone on its side, or everything with room to spare. */
export type Shape = 'tall' | 'low' | 'desk';
export interface Room {
  top: number;
  right: number;
  bottom: number;
  left: number;
}
export interface Glass {
  w: number;
  h: number;
  shape: Shape;
  /** Pixels along each edge that belong to the interface. */
  room: Room;
}

export function shapeOf(w: number, h: number): Shape {
  if (w < h) return 'tall';
  return h <= 520 ? 'low' : 'desk';
}

const NONE: Room = { top: 0, right: 0, bottom: 0, left: 0 };

/** `safe`: the notch, the rounded corners and the bar along the bottom of a phone. */
export function glassOf(w: number, h: number, safe: Room = NONE): Glass {
  const shape = shapeOf(w, h);
  if (shape === 'tall') {
    // Two rows on top; below, the buttons, the road ahead, and the edge of the cards (a short phone gives the board more of that).
    const short = h < 700;
    return { w, h, shape, room: { top: 104 + safe.top, right: 0, bottom: (short ? 150 : 176) + Math.max(8, safe.bottom), left: 0 } };
  }
  if (shape === 'low') return { w, h, shape, room: { top: 6, right: 136 + safe.right, bottom: 74 + safe.bottom, left: 136 + safe.left } };
  return { w, h, shape, room: { top: 14, right: 0, bottom: 104, left: 0 } };
}

/** What the camera and the styles go by right now. */
export const glass: Glass = { w: 1280, h: 720, shape: 'desk', room: { ...NONE } };

const ears = new Set<() => void>();
export const onGlass = (ear: () => void) => {
  ears.add(ear);
  return () => void ears.delete(ear);
};
export const shapeNow = () => glass.shape;

if (typeof document !== 'undefined') {
  // A hidden strip of the page knows the safe area; it is asked only when the window changes.
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  const px = (v: string) => parseFloat(v) || 0;
  const read = () => {
    if (!probe.isConnected) document.body?.append(probe);
    const s = getComputedStyle(probe);
    const safe = { top: px(s.paddingTop), right: px(s.paddingRight), bottom: px(s.paddingBottom), left: px(s.paddingLeft) };
    Object.assign(glass, glassOf(window.innerWidth, window.innerHeight, safe));
    const root = document.documentElement;
    root.dataset.shape = glass.shape;
    root.style.setProperty('--room-top', `${glass.room.top}px`);
    root.style.setProperty('--room-bottom', `${glass.room.bottom}px`);
    for (const ear of ears) ear();
  };
  read();
  window.addEventListener('resize', read);
  // Some phones settle on their new size a moment after they have been turned, or woken up.
  window.addEventListener('orientationchange', () => window.setTimeout(read, 250));
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && read());
}
