// Pure microeconomics in "index units": the competitive price c = 1 and the
// quantity demanded at that price Q(1) = 1. Demand is linear with a choke price πmax.

export const piMaxOf = (piM: number) => 2 * piM - 1;

/** Quantity demanded at price index π, normalised so Q(1) = 1. */
export function demandQ(piMax: number, pi: number): number {
  if (pi >= piMax) return 0;
  return Math.min(1, Math.max(0, (piMax - pi) / (piMax - 1)));
}

/** Point price elasticity of demand at π. */
export function elasticityAt(piMax: number, pi: number): number {
  if (pi >= piMax) return -Infinity;
  return -pi / (piMax - pi);
}

/** Marginal revenue at quantity q (inverse demand P = πmax − (πmax − 1)·q). */
export function marginalRevenue(piMax: number, q: number): number {
  return piMax - 2 * (piMax - 1) * q;
}

export interface Surplus {
  q: number;
  cs: number;
  ps: number;
  dwl: number;
}

/**
 * Welfare split at price π with marginal cost 1:
 * consumer surplus under demand above π, producer surplus (π − 1)·Q,
 * and the deadweight loss triangle between Q(π) and the competitive Q = 1.
 */
export function surplus(piMax: number, pi: number): Surplus {
  const p = Math.max(1, pi);
  const q = demandQ(piMax, p);
  return {
    q,
    cs: 0.5 * (piMax - p) * q,
    ps: (p - 1) * q,
    dwl: 0.5 * (p - 1) * (1 - q),
  };
}

/** Profit index (π − 1)·Q(π): maximised at πm = (πmax + 1)/2. */
export const profitIndex = (piMax: number, pi: number) => (pi - 1) * demandQ(piMax, pi);
