/** Verbs that follow a player's name somewhere in the game, and how they read after "You". */
const VERBS: Record<string, string> = Object.fromEntries(
  'advertises bids brings buys builds claims collects competes controls cuts draws earns freezes gets grows heads keeps lands lifts loses needs offers owes owns pays picks plays raises rolls saves sells stays takes wins'
    .split(' ')
    .map((v) => [v, v.slice(0, -1)])
    .concat([['is', 'are'], ['was', 'were'], ['has', 'have'], ['goes', 'go'], ['does', 'do'], ['touches', 'touch']]),
);

/** Sentences are written round a player's name. When the person at this device is simply called "You", the grammar follows. */
export function agree(text: string): string {
  if (!/\bYou\b/.test(text)) return text;
  return text
    // The verb after "You" (or after "You only", "You now"), and any second one joined on with "and".
    .replace(/\bYou (only |now )?(\w+)\b([^.:;]*)/g, (all, adverb = '', verb: string, rest: string) =>
      VERBS[verb] ? `You ${adverb}${VERBS[verb]}${rest.replace(/\band (\w+)\b/g, (joined, v: string) => (VERBS[v] ? `and ${VERBS[v]}` : joined))}` : all,
    )
    .replace(/([a-z,;] )You['’]s\b/g, '$1your')
    .replace(/\bYou['’]s\b/g, 'Your')
    .replace(/([a-z,;] )You\b/g, '$1you')
    .replace(/(bounty on you\b.*) from them\b/, '$1 from you');
}
