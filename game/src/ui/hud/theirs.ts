/** Rules are written to the reader ("You pay 20% less rent"). About somebody else they read like this. */
export const theirs = (text: string): string =>
  text
    .replace(/\bcost you\b/g, 'cost them')
    .replace(/\byours\b/g, 'theirs')
    .replace(/\bYour\b/g, 'Their')
    .replace(/\byour\b/g, 'their')
    .replace(/\bYou\b/g, 'They')
    .replace(/\byou\b/g, 'they');
