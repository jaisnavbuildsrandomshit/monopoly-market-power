import { Vector3 } from 'three';
import { TABLE_TOP } from './lighting';

// Board geometry. Origin at the centre, board surface at y = 0.
// 36 spaces, start corner at bottom-right (+x, +z), play runs clockwise as seen from above
// the bottom edge (toward −x first).

export const BOARD = 26;
export const CORNER = 3.4;
export const TILE_W = 2.4;
export const TILE_D = 3.4;
export const HALF = BOARD / 2;
export const RING = HALF - CORNER / 2; // 11.3: centre line of the tile ring
export const INNER = HALF - CORNER; // 9.6: inner edge of the tile ring
export const SURFACE_Y = 0.07;
/** The round opening in the middle that holds the Market Wheel. */
export const WHEEL_R = 7.2;

/**
 * Everything that stands on the board is laid out in board units (below) and drawn this much larger, inside
 * one scaled group (see Stage) that rests on the table top. The camera, the players and the light live in
 * world units: toWorld and toBoard go between the two (in place).
 */
export const BOARD_SCALE = 1.42;
export const BOARD_LIFT = TABLE_TOP * (1 - BOARD_SCALE);
export const toWorld = (v: Vector3): Vector3 => {
  v.multiplyScalar(BOARD_SCALE);
  v.y += BOARD_LIFT;
  return v;
};
export const toBoard = (v: Vector3): Vector3 => {
  v.y -= BOARD_LIFT;
  return v.divideScalar(BOARD_SCALE);
};
/** The board's playing surface in the world. */
export const SURFACE_WORLD = SURFACE_Y * BOARD_SCALE + BOARD_LIFT;
/** Half the board's outer frame in the world. */
export const FRAME_WORLD = 14.1 * BOARD_SCALE;

export interface SpacePose {
  /** Tile centre on the board surface. */
  x: number;
  z: number;
  /** Rotation about Y so that local −z points toward the board centre. */
  rotY: number;
  /** Unit vector along the edge (direction of play) and toward the centre. */
  along: [number, number];
  inward: [number, number];
  corner: boolean;
  w: number;
  d: number;
}

const SIDE_ROT = [0, -Math.PI / 2, Math.PI, Math.PI / 2];
const SIDE_ALONG: [number, number][] = [
  [-1, 0],
  [0, -1],
  [1, 0],
  [0, 1],
];
const SIDE_IN: [number, number][] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
const CORNER_POS: [number, number][] = [
  [RING, RING],
  [-RING, RING],
  [-RING, -RING],
  [RING, -RING],
];

export function spacePose(i: number): SpacePose {
  const side = Math.floor(i / 9) % 4;
  const k = i % 9;
  const [cx, cz] = CORNER_POS[side];
  const along = SIDE_ALONG[side];
  const inward = SIDE_IN[side];
  if (k === 0) return { x: cx, z: cz, rotY: SIDE_ROT[side], along, inward, corner: true, w: CORNER, d: CORNER };
  const offset = CORNER / 2 + (k - 0.5) * TILE_W;
  return {
    x: cx + along[0] * offset,
    z: cz + along[1] * offset,
    rotY: SIDE_ROT[side],
    along,
    inward,
    corner: false,
    w: TILE_W,
    d: TILE_D,
  };
}

export const POSES = Array.from({ length: 36 }, (_, i) => spacePose(i));

/** A point on tile i in tile coordinates: u along the edge, n toward the centre (both in world units). */
export function onTile(i: number, u: number, n: number, y = SURFACE_Y): Vector3 {
  const p = POSES[i];
  return new Vector3(p.x + p.along[0] * u + p.inward[0] * n, y, p.z + p.along[1] * u + p.inward[1] * n);
}

/**
 * A tile reads, from the board centre outward: the building lot, the sidewalk, then the printed sign
 * (see tileAtlas). Tokens stand on the sidewalk in a 2×2 grid, in front of the building and behind
 * the sign, so the name stays readable from the player's chair.
 */
export function tokenSpot(i: number, slot: number): Vector3 {
  const p = POSES[i];
  const u = (slot % 2 === 0 ? -1 : 1) * (p.corner ? 0.62 : 0.52);
  const n = p.corner ? (slot < 2 ? -0.05 : -0.55) : slot < 2 ? 0.34 : -0.14;
  return onTile(i, u, n);
}

/** The middle of the building lot on space i (where its shop, tower or landmark stands). */
export function lotSpot(i: number): Vector3 {
  return onTile(i, 0, POSES[i].corner ? 0.92 : 1.14);
}

/** Where plant k (0–3) of a level 1–4 firm stands, or the flagship (k = −1), on the lot. */
export function plantSpot(i: number, k: number): Vector3 {
  if (k < 0) return lotSpot(i);
  return onTile(i, -0.75 + k * 0.5, 1.15);
}

export const BANK_SPOT = new Vector3(7.9, 0.9, 7.7);
/** The two decks of cards (x, z): Market Shock and Policy Desk. */
export const DECK_AT: [number, number][] = [
  [-7.75, -7.6],
  [7.75, -7.6],
];
export const FUND_SPOT = new Vector3(-7.9, 0.4, 7.7);
