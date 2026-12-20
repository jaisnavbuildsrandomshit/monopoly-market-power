import { Color, type SpotLight } from 'three';

// The casino lounge's light, shared by the lights themselves (World), the room (Terrace), the set pieces
// (casino) and the volumetric pass. Positions are world units; the board's surface is at y = 0.

/** The lounge: a 400 × 400 hall (8 m square), floor at −40 and a coffered ceiling at 120. */
export const ROOM = 200;
export const FLOOR_Y = -40;
export const CEIL = 120;
/** The table top (the board sits on the felt just above it) and its half-size. */
export const TABLE_TOP = -1.3;
export const TABLE_HALF = 29;

/** Two low brass pendants over the table: the hero light, pooled on the board. */
export const PENDANTS: { x: number; y: number; z: number }[] = [
  { x: -6.5, y: 27, z: 0 },
  { x: 6.5, y: 27, z: 0 },
];
/** Cone half-angle and edge softness of each pendant (three's SpotLight angle and penumbra). */
export const PENDANT_ANGLE = 0.64;
export const PENDANT_PENUMBRA = 0.55;

export interface Neon {
  text: string;
  /** Centre of the sign, the wall it hangs on (rotation about y) and its width. */
  x: number;
  y: number;
  z: number;
  ry: number;
  w: number;
  color: string;
}

/** Our own neon signs, one on each wall. */
export const NEONS: Neon[] = [
  { text: 'MARKET POWER', x: 0, y: 78, z: -197, ry: 0, w: 130, color: '#ffb347' },
  { text: 'JACKPOT', x: -197, y: 74, z: -10, ry: Math.PI / 2, w: 96, color: '#ff3d9a' },
  { text: 'HIGH STAKES', x: 197, y: 74, z: 10, ry: -Math.PI / 2, w: 112, color: '#3fe0ff' },
  { text: 'ALL IN', x: 0, y: 76, z: 197, ry: Math.PI, w: 76, color: '#b06bff' },
];

/** Crystal chandeliers hanging from the coffers, away from the table. */
export const CHANDELIERS: { x: number; y: number; z: number; s: number }[] = [
  { x: -100, y: 88, z: -95, s: 1 },
  { x: 100, y: 88, z: -95, s: 1 },
  { x: 0, y: 90, z: 120, s: 1.15 },
];

/** Where a cigar smoulders in its ashtray on the table: the smoke plume rises from here. */
export const CIGAR = { x: 22.4, y: TABLE_TOP + 0.55, z: -21.6 };

/**
 * Glowing things whose light hangs in the smoke (the volumetric pass integrates each analytically):
 * neon signs, chandeliers and the bar's back light. `power` is relative.
 */
export const GLOWS: { x: number; y: number; z: number; color: string; power: number; radius: number }[] = [
  ...NEONS.map((n) => ({ x: n.x * 0.97, y: n.y, z: n.z * 0.97, color: n.color, power: 1, radius: 26 })),
  ...CHANDELIERS.map((c) => ({ x: c.x, y: c.y - 8, z: c.z, color: '#ffd9a0', power: 0.8, radius: 22 })),
  { x: 0, y: 18, z: -186, color: '#ffb36b', power: 0.55, radius: 34 },
];

/** Live light state: World writes it every frame; the volumetric pass and the set pieces read it. */
export const lightState = {
  pendants: [] as SpotLight[],
  /** 0 = bear market (dim, cold, flickering), 1 = bull market (warm and lively). */
  mood: 0.85,
  /** Pendant colour and the multiplier for its intensity (flicker included). */
  pendantColor: new Color('#ffcf8f'),
  pendantPower: 1,
  /** Neon and chandelier brightness multiplier (flicker included). */
  neonPower: 1,
  glowPower: 1,
  /** Seconds since start, for smoke drift and blinking. */
  time: 0,
};

/** Ask for a fresh shadow map this frame (something that casts a shadow moved or changed). */
export const shadowDirty = { frames: 2 };
export function markShadowsDirty(frames = 2) {
  shadowDirty.frames = Math.max(shadowDirty.frames, frames);
}
