// The shapes a hand can take. Every finger curls on its own, they spread, and the thumb can swing round to meet
// their tips, so a hand can hold a pencil, lie on a rail or hang from a wrist and look like it.

/** Curl of thumb, index, middle, ring and little finger (0 straight, about 1.7 in the palm), spread, thumb swing. */
export type Shape = [number, number, number, number, number, number, number];

/** Nobody's fingers rest at the same height: they fold a little more toward the little finger. */
export const SHAPES = {
  rest: [0.34, 0.3, 0.42, 0.52, 0.6, -0.06, 0.1],
  /** Lying over the rail with the fingertips on the cloth. */
  drape: [0.25, 0.14, 0.24, 0.32, 0.36, -0.04, 0.05],
  loose: [0.45, 0.55, 0.72, 0.84, 0.92, -0.08, 0.15],
  flat: [0.12, 0.1, 0.1, 0.12, 0.16, -0.05, 0],
  splay: [0.05, 0.02, 0.04, 0.05, 0.06, 0.22, -0.2],
  fist: [1.25, 1.75, 1.8, 1.8, 1.75, -0.1, 0.85],
  /** A fist nobody means: what a chin rests on. */
  softfist: [0.9, 1.25, 1.35, 1.42, 1.45, -0.09, 0.6],
  point: [1.05, 0.04, 1.45, 1.6, 1.6, -0.05, 0.75],
  two: [1.1, 0.06, 0.08, 1.55, 1.6, -0.14, 0.8],
  gun: [0.02, 0.05, 0.12, 1.55, 1.6, -0.12, -0.25],
  /** Thumb and forefinger tip to tip, the others fanned away. */
  pinch: [0.85, 0.98, 0.72, 0.5, 0.32, 0.05, 0.72],
  /** Something small between thumb and two fingers. */
  tips: [0.7, 0.86, 0.86, 0.95, 1.02, -0.07, 0.85],
  /** Round a tumbler or a mug. */
  wrap: [0.55, 0.72, 0.78, 0.84, 0.92, -0.03, 0.55],
  /** Under the bowl of a glass, the stem between the fingers. */
  stem: [0.62, 0.7, 0.82, 1.0, 1.12, -0.06, 0.8],
  /** A small handle, the little finger out of the way. */
  teacup: [0.78, 1.02, 0.95, 0.78, 0.18, 0.02, 0.75],
  temple: [0.75, 0.08, 0.22, 1.35, 1.5, -0.12, 0.35],
  steeple: [0.12, 0.04, 0.06, 0.06, 0.08, 0.02, 0],
  /** Fingers through one another or folded over the other hand. */
  clasp: [0.5, 0.88, 0.9, 0.92, 0.95, -0.05, 0.35],
  claw: [0.45, 0.72, 0.78, 0.76, 0.7, 0.05, 0.2],
  limp: [0.3, 0.42, 0.6, 0.72, 0.8, -0.08, 0.05],
  cup: [0.5, 0.5, 0.56, 0.62, 0.7, -0.08, 0.45],
  thumbup: [-0.1, 1.7, 1.75, 1.75, 1.7, -0.1, -0.35],
} satisfies Record<string, Shape>;

export type ShapeName = keyof typeof SHAPES;

export const shapeOf = (s: ShapeName | Shape | undefined): Shape => (s === undefined ? SHAPES.rest : typeof s === 'string' ? SHAPES[s] : s);

/** A shape from the older one-number grip: 0 flat … 1.7 a fist. */
export function gripShape(g: number, out: Shape): Shape {
  out[0] = g * 0.8;
  for (let i = 0; i < 4; i++) out[i + 1] = g * (0.9 + i * 0.07);
  out[5] = 0.02;
  out[6] = Math.min(0.8, Math.max(0, g - 0.35) * 0.7);
  return out;
}

export function mixShape(a: Shape, b: Shape, t: number, out: Shape): Shape {
  for (let i = 0; i < 7; i++) out[i] = a[i] + (b[i] - a[i]) * t;
  return out;
}
