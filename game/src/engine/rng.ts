// mulberry32: tiny, fast and deterministic. The state is a plain number so it lives in JSON game state.

export function nextRandom(state: number): [value: number, next: number] {
  const a = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, a];
}

/** Integer in [0, n). */
export function nextInt(state: number, n: number): [value: number, next: number] {
  const [v, s] = nextRandom(state);
  return [Math.floor(v * n), s];
}

export function shuffled<T>(state: number, items: readonly T[]): [T[], number] {
  const out = items.slice();
  let s = state;
  for (let i = out.length - 1; i > 0; i--) {
    let j: number;
    [j, s] = nextInt(s, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return [out, s];
}

export const seedFrom = (n: number) => (Math.floor(n) >>> 0) ^ 0x9e3779b9;
