import { Vector4 } from 'three';

// The weather is the market. World writes the mood (0 slump … 1 boom); events light fireworks and lightning.

export const weather = {
  /** 0 clear … 1 storm: follows the mood slowly. */
  storm: 0,
  /** A lightning flash, 1 fading to 0. */
  flash: 0,
  /** Where the bolt stands, as a share of a full turn from the bow. */
  boltAt: 0,
  /** Up to four rockets: x a share of a full turn from the bow, y elevation (radians), z seconds since it burst, w hue. */
  bursts: [new Vector4(0, 0, 99, 0), new Vector4(0, 0, 99, 0), new Vector4(0, 0, 99, 0), new Vector4(0, 0, 99, 0)],
};

let next = 0;
/** Sends up one rocket, seen from the seat that looks along `toward` (a share of a full turn from the bow). */
export function rocket(toward = 0) {
  const b = weather.bursts[next++ % weather.bursts.length];
  b.set(toward + (Math.random() - 0.5) * 0.2, 0.03 + Math.random() * 0.13, 0, Math.random());
}

export function lightning(toward = 0) {
  weather.flash = 1;
  weather.boltAt = toward + (Math.random() - 0.5) * 0.16;
}
