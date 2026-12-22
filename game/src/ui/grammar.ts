/** Verbs that follow a player's name somewhere in the game, and how they read after "You". */
const VERBS: Record<string, string> = Object.fromEntries(
  'bids brings buys builds claims collects competes controls draws earns gets grows heads keeps loses needs offers owes owns pays rolls sells stays takes wins'
    .split(' ')
    .map((v) => [v, v.slice(0, -1)])
    .concat([['is', 'are'], ['was', 'were'], ['has', 'have'], ['goes', 'go'], ['does', 'do']]),
);

/** Sentences are written round a player's name. When the person at this device is simply called "You", the grammar follows. */
export function agree(text: string): string {
  if (!/\bYou\b/.test(text)) return text;
  return text
    .replace(/\bYou (\w+)\b/g, (all, verb: string) => (VERBS[verb] ? `You ${VERBS[verb]}` : all))
    .replace(/([a-z,;] )You['’]s\b/g, '$1your')
    .replace(/\bYou['’]s\b/g, 'Your')
    .replace(/([a-z,;] )You\b/g, '$1you')
    .replace(/(bounty on you\b.*) from them\b/, '$1 from you');
}
