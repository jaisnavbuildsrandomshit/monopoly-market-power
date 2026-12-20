// Online gaze: where each real player is looking, in their own seat's frame (yaw left/right, pitch
// up/down, radians). Kept in a plain map, not React state, so frequent updates never re-render anything.

export interface Gaze {
  yaw: number;
  pitch: number;
}

export const remoteGaze = new Map<number, Gaze>();

/** Whether a new gaze differs enough from the last one sent to be worth sending. */
export function gazeChanged(prev: Gaze | null, next: Gaze, eps = 0.04): boolean {
  if (!prev) return true;
  return Math.abs(prev.yaw - next.yaw) > eps || Math.abs(prev.pitch - next.pitch) > eps;
}

/** Converts a world look direction into a seat-frame gaze, given the seat's angle about y. */
export function toSeatGaze(dx: number, dy: number, dz: number, seatAngle: number): Gaze {
  // Undo the seat's turn: rotate the direction by −seatAngle about y.
  const c = Math.cos(-seatAngle);
  const s = Math.sin(-seatAngle);
  const x = dx * c + dz * s;
  const z = -dx * s + dz * c;
  return { yaw: Math.atan2(-x, -z), pitch: Math.atan2(dy, Math.hypot(x, z)) };
}
