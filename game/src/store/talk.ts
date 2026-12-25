// Everything anybody at the table says out loud goes through here, whoever thought of it: a reaction to an event,
// a promise before a standoff, a line of banter. The people in the scene listen and show it over the right head.

export interface Said {
  key: number;
  seat: number;
  text: string;
  /** How long it stays up, in milliseconds. */
  ms: number;
}

type Ear = (said: Said) => void;
const ears = new Set<Ear>();
let key = 0;

/** Long enough to read twice, never long enough to be in the way. */
export const readingTime = (text: string) => Math.min(5200, Math.max(2400, 1500 + text.length * 55));

export function say(seat: number, text: string, ms = readingTime(text)): void {
  const said: Said = { key: ++key, seat, text, ms };
  for (const ear of ears) ear(said);
}

export function onSay(ear: Ear): () => void {
  ears.add(ear);
  return () => void ears.delete(ear);
}
