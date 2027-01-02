// People talk without a sound: what they say is in their speech balloon. This is how their mouth moves meanwhile.

export type Line = 'talk' | 'laugh' | 'yelp' | 'gasp' | 'grumble' | 'cackle' | 'snore' | 'cheer' | 'hmm' | 'sniff' | 'ooh';

export interface Syllable {
  /** Start and end, in seconds from now. */
  a: number;
  b: number;
  /** How wide the mouth opens, 0..1. */
  v: number;
}

/** The syllables of a line, for somebody who says `pace` of them in a second. */
export function say(line: Line, pace: number): Syllable[] {
  const syl: Syllable[] = [];
  const push = (a: number, len: number, v: number) => syl.push({ a, b: a + len, v });
  const gap = 1 / pace;
  switch (line) {
    case 'laugh':
    case 'cackle':
      for (let k = 0; k < (line === 'cackle' ? 7 : 5); k++) push(k * gap * 0.9, gap * 0.55, 1 - k * 0.08);
      break;
    case 'yelp':
      push(0, 0.42, 1);
      break;
    case 'gasp':
      push(0, 0.3, 0.8);
      break;
    case 'ooh':
      push(0, 0.55, 0.9);
      push(0.62, 0.4, 0.8);
      break;
    case 'hmm':
      push(0, 0.5, 0.6);
      break;
    case 'sniff':
      push(0, 0.12, 0.4);
      push(0.18, 0.12, 0.4);
      break;
    case 'snore':
      push(0, 1.1, 0.7);
      break;
    case 'grumble':
      for (let k = 0; k < 5; k++) push(k * gap, gap * 0.8, 0.8);
      break;
    case 'cheer':
      for (let k = 0; k < 3; k++) push(k * gap * 1.2, gap, 1);
      push(3 * gap * 1.2, 0.5, 1);
      break;
    default: {
      // A sentence: 4 to 8 syllables, the last one stretched.
      const n = 4 + Math.floor(Math.random() * 5);
      for (let k = 0; k < n; k++) push(k * gap, gap * (k === n - 1 ? 1.6 : 0.6 + Math.random() * 0.4), 0.7 + Math.random() * 0.3);
    }
  }
  return syl;
}
