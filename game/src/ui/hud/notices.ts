import type { Toast } from '../../store/gameStore';

// Notices are read one after another, the ones that matter first. What has waited too long is old news and is dropped.

export interface Waiting {
  toast: Toast;
  /** When it joined the line, in milliseconds. */
  since: number;
}

const RANK: Record<Toast['kind'], number> = { error: 0, news: 1, concept: 2, insight: 3 };
/** How long each kind is still worth saying. */
const FRESH: Record<Toast['kind'], number> = { error: 4000, news: 9000, concept: 26000, insight: 12000 };
const LINE = 6;

/** Adds what is new, drops what is stale. */
export function lineUp(line: Waiting[], toasts: Toast[], seen: ReadonlySet<number>, now: number): Waiting[] {
  const fresh = line.filter((w) => now - w.since < FRESH[w.toast.kind]);
  for (const toast of toasts) if (!seen.has(toast.id)) fresh.push({ toast, since: now });
  return fresh.sort((a, b) => RANK[a.toast.kind] - RANK[b.toast.kind] || a.since - b.since).slice(0, LINE);
}

/** Long enough to read it once without hurry; shorter while others wait. */
export function showFor(toast: Toast, waiting: number): number {
  const read = Math.min(6500, Math.max(2600, 1400 + (toast.title.length + toast.text.length) * 42));
  return waiting > 1 ? read * 0.7 : read;
}
