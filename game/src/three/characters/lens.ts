import { type Camera, Matrix4, type Vector3 } from 'three';

// The seated view is a wide one, and a wide lens stretches whoever sits near the edge of the picture: a head
// 40° off the axis comes out a third too wide. Squeezing a character by the same amount, across the line of
// sight, gives everyone round the table their own face back (phones do this to group photos).

/** Never squeeze more than this, however far to the side someone is. */
const LIMIT = 0.72;

/**
 * The squeeze for a character whose head is at `head`, as a world matrix. Points at `pivot` stay where they
 * are (the hands on the table), so what moves is the chair.
 */
export function portraitLens(out: Matrix4, camera: Camera, head: Vector3, pivot: Vector3): Matrix4 {
  const e = camera.matrixWorld.elements;
  const x = head.x - camera.position.x;
  const y = head.y - camera.position.y;
  const z = head.z - camera.position.z;
  const depth = -(x * e[8] + y * e[9] + z * e[10]);
  const across = x * e[0] + y * e[1] + z * e[2];
  const s = depth > 4 ? Math.max(LIMIT, depth / Math.hypot(depth, across)) : 1;
  // The level direction across the line of sight.
  const d = Math.hypot(x, z) || 1;
  const tx = z / d;
  const tz = -x / d;
  const a = 1 + (s - 1) * tx * tx;
  const b = (s - 1) * tx * tz;
  const c = 1 + (s - 1) * tz * tz;
  return out.set(a, 0, b, pivot.x - a * pivot.x - b * pivot.z, 0, 1, 0, 0, b, 0, c, pivot.z - b * pivot.x - c * pivot.z, 0, 0, 0, 1);
}
