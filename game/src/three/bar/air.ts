import { Color, Vector3 } from 'three';

// The light in the bar, in three parts that were traced apart and are mixed live: lamps, neon, and what comes in
// from the street. The market sets the mix; storms, surges and lightning play on it.

export const M = 52.3; // game units in a metre
/** Blender's metres (z up, the first chair at −y) to game units. */
export const at = (x: number, y: number, z: number) => new Vector3(x * M, z * M - 40, -y * M);

export const air = {
  /** 0 clear … 1 storm: follows the mood slowly. */
  storm: 0,
  /** A lightning flash, 1 fading to 0. */
  flash: 0,
  /** Coloured light from fireworks far down the street. */
  burst: new Color(0, 0, 0),
  lamps: new Color(1, 1, 1),
  neon: new Color(1, 1, 1),
  street: new Color(1, 1, 1),
  time: 0,
};

/** Uniforms every surface lit by the traced picture shares. */
export const mixed = {
  uLamps: { value: air.lamps },
  uNeon: { value: air.neon },
  uStreet: { value: air.street },
  uTime: { value: 0 },
};

/** Traced light is stored as (kx/(1+kx))^(1/2.2): this undoes it. */
export const DECODE = /* glsl */ `
vec3 traced(vec3 e) {
  vec3 y = pow(min(e, vec3(0.988)), vec3(2.2));
  return y / (1.0 - y) / 2.5;
}
`;
