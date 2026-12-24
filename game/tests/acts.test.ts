import { describe, expect, it } from 'vitest';
import { BIOS } from '../src/cosmetics/bios';
import { EMOTES } from '../src/store/socialRules';
import { ACTS } from '../src/three/characters/acts';
import { CAST } from '../src/three/characters/cast';
import { STANCES } from '../src/three/characters/stances';

const WHO = Object.values(CAST).map((c) => c.id);
/** Everything the table can ask of somebody (Characters.tsx, Pranks.tsx). */
const ASKED = ['skill', 'throw', 'buy', 'pay', 'collect', 'take', 'scheme', 'victory', 'jawdrop', 'payday', 'handshake', 'ouch', 'yelp', 'clap', 'brow', 'laugh', 'slam', 'win', 'slowclap', 'offer', 'owed', 'dare', 'bow', ...EMOTES.map((e) => e.clip)];
const has = (name: string, who: string) => name in ACTS || `${name}_${who}` in ACTS;

describe('nobody moves like anybody else', () => {
  it('everybody has their own version of every reaction', () => {
    for (const kind of new Set(ASKED)) {
      const own = WHO.map((w) => ACTS[`${kind}_${w}`]);
      expect(own.map((c, i) => (c ? '' : `${kind}_${WHO[i]}`)).filter(Boolean)).toEqual([]);
      expect(new Set(own).size, kind).toBe(WHO.length);
    }
  });

  it('habits and introductions exist', () => {
    for (const c of Object.values(CAST)) for (const g of [...c.gags, ...BIOS[c.token].clips]) expect(has(g, c.id), `${c.id}: ${g}`).toBe(true);
  });

  it('everybody sits in their own ways', () => {
    const seen = new Set<string>();
    for (const w of WHO) {
      expect(STANCES[w].table.length).toBeGreaterThanOrEqual(4);
      for (const s of STANCES[w].table) {
        const pose = JSON.stringify([s.R.at, s.L.at, s.R.shape, s.L.shape]);
        expect(seen.has(pose), `${w} sits like somebody else`).toBe(false);
        seen.add(pose);
      }
    }
  });

  it('gestures run forward in time and end where they began', () => {
    for (const [name, c] of Object.entries(ACTS)) {
      for (const track of [c.handR, c.handL, c.wristR, c.wristL, c.shapeR, c.shapeL, c.chest, c.head, c.stand]) {
        if (!track) continue;
        const at = (track as [number, unknown][]).map(([t]) => t);
        expect([...at].sort((a, b) => a - b), name).toEqual(at);
        expect(at[at.length - 1], name).toBeLessThanOrEqual(c.dur + 1e-6);
      }
      for (const s of [c.shapeR, c.shapeL]) if (s) expect([s[0][1], s[s.length - 1][1]], name).toEqual([null, null]);
      // Whatever a gesture takes out it puts away again.
      const out = new Map<string, boolean>();
      for (const [, cue] of c.cues ?? []) if ('prop' in cue) out.set(cue.prop, cue.show);
      expect([...out.values()].some(Boolean), name).toBe(false);
    }
  });
});
