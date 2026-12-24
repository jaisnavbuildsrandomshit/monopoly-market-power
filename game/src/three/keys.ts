// The spaces of the board are fat keys on springs. Whoever wants one to move says so here; Board.tsx moves them.

/** How far each key is from its rest (negative is pressed in), and how fast it is going. */
export const keyAt = new Float32Array(36);
export const keySpeed = new Float32Array(36);

/** Pushes a key down (or, with a negative force, makes it jump). */
export function pressKey(space: number, force = 1) {
  keySpeed[space] -= force * 1.9;
}

/** Runs a ripple round the board from one space, both ways. */
export const ripple = { from: 0, t: 99, force: 0 };
export function rippleKeys(from: number, force = 1) {
  ripple.from = from;
  ripple.t = 0;
  ripple.force = force;
}
