import { describe, expect, it } from 'vitest';
import { createGame } from '../src/engine/engine';
import { GROUPS } from '../src/engine/board';
import { SKILL_FIRST_ROUND } from '../src/engine/skills';
import type { Action, GameState, TokenKind, TrickId } from '../src/engine/types';
import { agree } from '../src/ui/grammar';
import { act, edit, own, seat } from './helpers';

// The lines the engine really writes about skills and tricks, as the person called "You" reads them.

/** Farmers Market, 12 squares from the start, and the coffee firms. */
const MARKET = 12;
const [COFFEE, OTHER] = GROUPS.coffee.members;

/** Player 0 is up and holds `hand`; player 1 holds `theirs`. Nobody owns anything. */
function table(names: string[], token: TokenKind, hand: TrickId[] = [], theirs: TrickId[] = [], dice: [number, number][] = []): GameState {
  const s = createGame({ seats: names.map((n, i) => ({ ...seat(n), token: i ? ('bars' as TokenKind) : token })), seed: 7, maxRounds: 25, perks: true, deal: true, dynamic: true, dice });
  return edit(s, (x) => {
    x.round = SKILL_FIRST_ROUND;
    for (const i of Object.keys(x.props)) x.props[+i] = { owner: null, level: 0, mortgaged: false };
    x.tricks!.hands = [hand, theirs];
  });
}

/** What the log says about one move, as it is shown. */
function said(s: GameState, a: Action) {
  const r = act(edit(s, (x) => { x.log = []; }), a);
  return { state: r.state, lines: r.state.log.map((l) => agree(l.text)) };
}

const me = ['You', 'Ruby'];
const them = ['Ruby', 'You'];
const skill = (names: string[], token: TokenKind, s: (t: GameState) => GameState = (t) => t, aim: { player?: number; space?: number } = {}, theirs: TrickId[] = []) =>
  said(s(table(names, token, [], theirs)), { type: 'SKILL', ...aim }).lines;
const flown = (t: GameState) => edit(t, (x) => { x.phase = 'postRoll'; });

describe('the log speaks to "You": signature skills', () => {
  it('second flight', () => {
    expect(skill(me, 'rocket', flown)).toContain('You take off for a second flight and land rent-free.');
    expect(skill(them, 'rocket', flown)).toContain('Ruby takes off for a second flight and lands rent-free.');
  });

  it('a touchdown on a rival’s firm', () => {
    const fly = (names: string[]) => {
      const t = own(table(names, 'rocket', [], [], [[6, 6]]), 1, MARKET);
      const up = act(flown(t), { type: 'SKILL' }).state;
      return said(up, { type: 'ROLL' }).lines;
    };
    expect(fly(me).find((l) => l.includes('touches') || l.includes('touch'))).toMatch(/^You only touch down at .+: no rent, \$\d+ saved\.$/);
    expect(fly(them).find((l) => l.includes('touch'))).toMatch(/^Ruby only touches down at /);
  });

  it('sleight of hand: a card or cash, from either side', () => {
    expect(skill(me, 'diamond', undefined, { player: 1 }, ['jet'])).toContain('You lift a trick card from Ruby.');
    expect(skill(them, 'diamond', undefined, { player: 1 }, ['jet'])).toContain('Ruby lifts a trick card from you.');
    expect(skill(me, 'diamond', undefined, { player: 1 })).toContain('You pick Ruby’s pocket and take $40.');
    expect(skill(them, 'diamond', undefined, { player: 1 })).toContain('Ruby picks your pocket and takes $40.');
  });

  it('collection day', () => {
    expect(skill(me, 'bars')).toContain('Collection day: rents paid to you are 3× until your next turn.');
    expect(skill(them, 'bars')).toContain('Collection day: rents paid to Ruby are 3× until Ruby’s next turn.');
  });

  it('prototype', () => {
    const mine = (t: GameState) => own(t, 0, COFFEE);
    expect(skill(me, 'gear', mine, { space: COFFEE }).join(' ')).toMatch(/You build a prototype plant at .+ for \$\d+\./);
    expect(skill(them, 'gear', mine, { space: COFFEE }).join(' ')).toMatch(/Ruby builds a prototype plant at /);
  });

  it('frozen assets, and the share that follows', () => {
    const firm = (t: GameState) => own(t, 1, MARKET);
    expect(skill(me, 'piggy', firm, { player: 1 })).toContain('You freeze Ruby’s assets: half of Ruby’s rents go to you.');
    expect(skill(them, 'piggy', firm, { player: 1 })).toContain('Ruby freezes your assets: half of your rents go to Ruby.');
    // Player 0 freezes player 1, then pays nothing themselves: the third seat does.
    const share = (names: string[]) => {
      const t = edit(own(table(names, 'piggy', [], [], [[6, 6]]), 1, MARKET), (x) => { x.skills!.active = [{ player: 1, skill: 'frozen', target: 0 }]; x.props[MARKET].owner = 0; x.current = 1; });
      return said(t, { type: 'ROLL' }).lines.find((l) => l.includes('frozen rent'));
    };
    expect(share(them)).toMatch(/^You take \$\d+ of Ruby’s frozen rent\.$/);
    expect(share(me)).toMatch(/^Ruby takes \$\d+ of your frozen rent\.$/);
  });

  it('royal levy', () => {
    expect(skill(me, 'crown')).toContain('You raise a royal levy and collect $25.');
    expect(skill(them, 'crown')).toContain('Ruby raises a royal levy and collects $25.');
  });
});

describe('the log speaks to "You": trick cards', () => {
  const play = (names: string[], a: Omit<Extract<Action, { type: 'TRICK' }>, 'type'>, owned: [number, number][] = [], theirs: TrickId[] = []) => {
    let t = table(names, 'rocket', [a.trick], theirs);
    for (const [p, i] of owned) t = own(t, p, i);
    return said(t, { type: 'TRICK', ...a });
  };

  it('free lunch, and the meal itself', () => {
    const eat = (names: string[]) => {
      const t = own(table(names, 'rocket', ['lunch'], [], [[6, 6]]), 1, MARKET);
      const r = said(t, { type: 'TRICK', trick: 'lunch' });
      return [...r.lines, ...said(r.state, { type: 'ROLL' }).lines];
    };
    expect(eat(me)).toContain('You play Free lunch: the next rent is on the house.');
    expect(eat(me).join(' ')).toMatch(/Free lunch: You pay nothing at .+ and save \$\d+\./);
    expect(eat(them).join(' ')).toMatch(/Free lunch: Ruby pays nothing at .+ and saves \$\d+\./);
  });

  it('private jet', () => {
    expect(play(me, { trick: 'jet', total: 7 }).lines).toContain('You take the private jet.');
  });

  it('ad campaign', () => {
    expect(play(me, { trick: 'hype', group: 'coffee' }, [[0, COFFEE]]).lines.join(' ')).toMatch(/^You advertise .+: rents there are 2× until the end of next round\./);
    expect(play(them, { trick: 'hype', group: 'coffee' }, [[0, COFFEE]]).lines.join(' ')).toMatch(/^Ruby advertises /);
  });

  it('power cut, and the dark firm', () => {
    expect(play(me, { trick: 'blackout', space: COFFEE }, [[1, COFFEE]]).lines.join(' ')).toMatch(/^You cut the power at /);
    expect(play(them, { trick: 'blackout', space: COFFEE }, [[1, COFFEE]]).lines.join(' ')).toMatch(/^Ruby cuts the power at /);
    expect(agree('MegaMart has no power, so You pays no rent.')).toBe('MegaMart has no power, so you pay no rent.');
  });

  it('tax audit', () => {
    expect(play(me, { trick: 'audit', player: 1 }).lines).toContain('You have Ruby audited and take $100.');
    expect(play(them, { trick: 'audit', player: 1 }).lines).toContain('Ruby has you audited and takes $100.');
  });

  it('hostile takeover, even one that completes a set', () => {
    const set = GROUPS.coffee.members.map((i): [number, number] => [i === OTHER ? 1 : 0, i]);
    const mine = play(me, { trick: 'takeover', space: OTHER }, set).lines;
    expect(mine.join(' ')).toMatch(/You take over .+ from Ruby for \$\d+\./);
    expect(mine.join(' ')).toMatch(/You now own all of .+: a monopoly\./);
    expect(play(them, { trick: 'takeover', space: OTHER }, set).lines.join(' ')).toMatch(/Ruby takes over .+ from you for \$\d+\./);
  });

  it('a good lawyer', () => {
    expect(play(me, { trick: 'audit', player: 1 }, [], ['lawyer']).lines).toContain('Ruby’s lawyer stopped your tax audit.');
    expect(play(them, { trick: 'audit', player: 1 }, [], ['lawyer']).lines).toContain('Your lawyer stopped Ruby’s tax audit.');
  });

  it('the line over the table when a rent is saved', () => {
    expect(agree('Free lunch: You saves $50')).toBe('Free lunch: You save $50');
    expect(agree('Second flight: You saves $50')).toBe('Second flight: You save $50');
  });
});
