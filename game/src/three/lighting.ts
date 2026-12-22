import { Color, type SpotLight } from 'three';

// The casino lounge's light, shared by the lights themselves (World), the room (Terrace), the set pieces
// (casino) and the volumetric pass. Positions are world units; the board's surface is at y = 0.

/** The lounge: a 480 × 480 hall (9.6 m square), floor at −40 and a coffered ceiling at 165. Built in Blender (tools/casino). */
export const ROOM = 240;
export const FLOOR_Y = -40;
export const CEIL = 165;
/** The table top (the board sits on the felt just above it) and its half-size. */
export const TABLE_TOP = -1.3;
export const TABLE_HALF = 29;

/** Two brass pendants over the table: the hero light, pooled on the board. The shades' rims stay above
 * y 32, so they never hide the face of the player across the table. */
export const PENDANTS: { x: number; y: number; z: number }[] = [
  { x: -6.5, y: 33.4, z: 0 },
  { x: 6.5, y: 33.4, z: 0 },
];
/** Cone half-angle and edge softness of each pendant (three's SpotLight angle and penumbra). */
export const PENDANT_ANGLE = 0.55;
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

/** Our own neon signs, one on each wall (positions match the model). */
export const NEONS: Neon[] = [
  { text: 'MARKET POWER', x: 0, y: 131, z: -236, ry: 0, w: 135, color: '#ffb347' },
  { text: 'MARKETS', x: -236, y: 130, z: 0, ry: Math.PI / 2, w: 115, color: '#ff3d9a' },
  { text: 'HIGH STAKES', x: 236, y: 130, z: -10, ry: -Math.PI / 2, w: 125, color: '#3fe0ff' },
  { text: 'ALL IN', x: 0, y: 131, z: 236, ry: Math.PI, w: 95, color: '#b06bff' },
];

/** Crystal chandeliers hanging from the coffered ceiling, away from the table. */
export const CHANDELIERS: { x: number; y: number; z: number; s: number }[] = [
  { x: -96, y: 98, z: -96, s: 1 },
  { x: 96, y: 98, z: -96, s: 1 },
  { x: 0, y: 98, z: 96, s: 1 },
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
  { x: 0, y: 40, z: -222, color: '#ffb36b', power: 0.55, radius: 34 },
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
