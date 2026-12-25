// Where the eye has to be so that everything worth seeing lies in the part of the screen the interface leaves free:
// the head across the table right under the top edge of it, the near side of the board on the bottom edge. Worked out
// when the window changes, never per frame. Everything here is in the frame of the first chair (it looks along −z).

import type { Glass } from '../ui/hud/shape';

/** An eye `R` away from a point on the table `t` in front of its middle, looking down on it by `pitch`. */
export interface Pose {
  /** Degrees, from top to bottom. */
  fov: number;
  pitch: number;
  t: number;
  R: number;
}
type P3 = [x: number, y: number, z: number];

/** The top of a tall head across the table, and of one at the side. */
export const CROWN: P3 = [0, 35, -33];
export const SIDE_CROWN: P3 = [36, 34, 0];
/** Half the board with its frame, and the height of its face. */
const EDGE = 19.9;
const FACE = 0.65;
export const NEAR: P3 = [EDGE, FACE, EDGE];
export const FAR: P3 = [EDGE, FACE, -EDGE];

const rad = Math.PI / 180;

/** Where a point lands on the screen, in pixels from the top left. */
export function project(pose: Pose, g: Glass, [x, y, z]: P3): { x: number; y: number } {
  const ey = pose.R * Math.sin(pose.pitch);
  const ez = pose.t + pose.R * Math.cos(pose.pitch);
  const dy = y - ey;
  const dz = z - ez;
  const cos = Math.cos(pose.pitch);
  const sin = Math.sin(pose.pitch);
  const depth = Math.max(0.01, -dz * cos - dy * sin);
  const up = dy * cos - dz * sin;
  const focal = g.h / 2 / Math.tan((pose.fov * rad) / 2);
  return { x: g.w / 2 + (x / depth) * focal, y: g.h / 2 - (up / depth) * focal };
}

/** The x between lo and hi where a rising function passes zero (one of the ends when it does not). */
function rise(f: (x: number) => number, lo: number, hi: number): number {
  for (let k = 0; k < 36; k++) {
    const mid = (lo + hi) / 2;
    if (f(mid) < 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

const poseFrom = (ey: number, ez: number, pitch: number, fov: number): Pose => ({ fov, pitch, R: ey / Math.sin(pitch), t: ez - ey / Math.tan(pitch) });
const angleTo = (ey: number, ez: number, [, y, z]: P3) => Math.atan2(ey - y, ez - z);

/** In the chair, on a wide screen: the eye stays where a person sits, the lens and the tilt do the rest. */
function sitting(g: Glass): Pose {
  // Less wide: a little further back, so that the two at the sides stay in the picture.
  const back = Math.min(9, Math.max(0, 1.85 - g.w / g.h) * 14);
  const ey = 31 + back * 0.35;
  const ez = 47.5 + back;
  const over = -angleTo(ey, ez, CROWN);
  const under = angleTo(ey, ez, NEAR);
  const above = 0.5 - (g.room.top + 6) / g.h;
  const below = 0.5 - (g.room.bottom + 4) / g.h;
  const pitch = rise((p) => Math.tan(p + over) * below - Math.tan(under - p) * above, 0.15, under - 0.05);
  const fov = Math.min(74, (2 * Math.atan(Math.tan(pitch + over) / (2 * above))) / rad);
  return poseFrom(ey, ez, pitch, fov);
}

/**
 * Over an upright screen: the board as wide as the screen, and seen as steeply as the height allows, so that it can
 * be read. When the height is short the eye sinks to its lowest seat and then moves back.
 */
function leaning(g: Glass): Pose {
  const fov = g.w / g.h > 0.68 ? 56 : 64;
  const half = Math.tan((fov * rad) / 2);
  const crownAt = Math.atan((1 - (2 * (g.room.top + 6)) / g.h) * half);
  const floor = g.h - g.room.bottom - 4;
  const at = (rise: number, far: number): Pose => {
    const ey = FACE + far * Math.sin(rise);
    const ez = far * Math.cos(rise);
    return poseFrom(ey, ez, angleTo(ey, ez, CROWN) + crownAt, fov);
  };
  const wide = (e: number) => rise((far) => g.w - 3 - project(at(e, far), g, NEAR).x, 30, 220);
  const low = 36 * rad;
  const steep = rise((e) => project(at(e, wide(e)), g, NEAR).y - floor, low, 51 * rad);
  if (steep > low + 0.01) return at(steep, wide(steep));
  const far = rise((d) => floor - project(at(low, d), g, NEAR).y, wide(low), 260);
  return at(low, far);
}

/** Leaning back for a standoff: every face, and the cards between them, above the sheet that asks. */
function gathered(g: Glass): Pose {
  const fov = 60;
  const ey = 38;
  const ez = 60;
  const crownAt = Math.atan((1 - (2 * (g.room.top + 22)) / g.h) * Math.tan((fov * rad) / 2));
  return poseFrom(ey, ez, angleTo(ey, ez, CROWN) + crownAt, fov);
}

/** Standing over the table: the board like a map, as large as the free part of the screen lets it be. */
function standing(g: Glass): Pose {
  const { room } = g;
  const fov = g.shape === 'tall' ? 46 : 38;
  const pitch = 1.12;
  const mid = (room.top + g.h - room.bottom) / 2;
  const placed = (R: number): Pose => ({ fov, pitch, R, t: rise((t) => mid - (project({ fov, pitch, R, t }, g, NEAR).y + project({ fov, pitch, R, t }, g, FAR).y) / 2, -30, 30) });
  const fits = (R: number) => {
    const p = placed(R);
    const near = project(p, g, NEAR);
    const side = g.shape === 'tall' ? 4 : 250;
    return Math.min(g.w - side - near.x, g.h - room.bottom - 6 - near.y, project(p, g, FAR).y - room.top - 6);
  };
  return placed(rise(fits, 40, 260));
}

let last: { key: string; pose: Pose } | null = null;
/** The resting pose for this screen: seated, standing, or leaning back because everybody is choosing. */
export function poseFor(g: Glass, top: boolean, meeting = false): Pose {
  const { room } = g;
  const key = `${g.w} ${g.h} ${room.top} ${room.right} ${room.bottom} ${room.left} ${top} ${meeting}`;
  if (last?.key !== key) last = { key, pose: top ? standing(g) : g.shape === 'tall' ? leaning(g) : meeting ? gathered(g) : sitting(g) };
  return last.pose;
}
