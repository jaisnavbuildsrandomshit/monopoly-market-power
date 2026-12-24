import { Color } from 'three';

// The light aboard, shared by the lamps themselves (World), the ship and the people. Positions are world units;
// the board's surface is at y = 0.

export const FLOOR_Y = -40;
/** The table top (the board sits on the cloth just above it) and its half-size. */
export const TABLE_TOP = -1.3;
export const TABLE_HALF = 29;

/** Live light state: World writes it every frame; the ship, the lamp and the people read it. */
export const lightState = {
  /** 0 = slump (dim, cold, flickering), 1 = boom (warm and lively). */
  mood: 0.85,
  /** Colour of the lamps and the multiplier for their brightness (flicker included). */
  pendantColor: new Color('#ffe2b4'),
  pendantPower: 1,
  /** Brightness of neon and bulbs (flicker included). */
  neonPower: 1,
  /** Seconds since start. */
  time: 0,
};

/** Ask for a fresh shadow map this frame (something that casts a shadow moved or changed). */
export const shadowDirty = { frames: 2 };
export function markShadowsDirty(frames = 2) {
  shadowDirty.frames = Math.max(shadowDirty.frames, frames);
}
