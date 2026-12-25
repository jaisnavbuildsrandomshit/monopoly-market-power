import { useEffect, useRef, useState } from 'react';
import { skillBlock } from '../engine/skills';
import { handOf } from '../engine/tricks';
import type { GameEvent, GameState } from '../engine/types';
import { controlsSeat } from '../net/online';
import { actorOf, isBusy, onGameEvent, useGame } from '../store/gameStore';
import { loadJSON, saveJSON } from '../store/persist';
import { useVoice } from './hud/floor';
import { usePointAt } from './hud/usePointAt';

// The first-game coach: a short, friendly tip the first time each thing happens to you (your first roll,
// your first chance to buy, the first rent you pay or collect...). Each tip shows once, ever.

const SEEN_KEY = 'market-power-coach-v1';

interface Tip {
  id: string;
  title: string;
  text: string;
  /** What it talks about: it stands next to it, and that glows. */
  at?: string;
}

const TIPS: Record<string, Tip> = {
  roll: { id: 'roll', at: '.actionbar .btn.primary', title: 'Your turn', text: 'Roll to move. Buy firms to collect rent. Highest net worth wins.' },
  trick: { id: 'trick', at: '.trick-hand', title: 'Tricks up your sleeve', text: 'These cards are yours to play, one a turn. Every payday brings another. A rival with a good lawyer can stop you.' },
  skill: { id: 'skill', at: '.skill-button', title: 'Your signature skill is charged', text: 'This gold medal is your character’s big move. Tap it to use it. Then it needs a few rounds to recharge. Your rivals have theirs too.' },
  buy: { id: 'buy', at: '.modal-backdrop.sheet .modal', title: 'Buy it?', text: 'Own this firm and everyone who lands here pays you rent. Cheap firms pay for themselves fastest. Pass, and it goes to auction.' },
  auction: { id: 'auction', at: '.modal-backdrop.sheet .modal', title: 'Sealed-bid auction', text: 'Everyone bids in secret. The highest bid wins, but only pays the second-highest bid, so bid what it is really worth to you.' },
  card: { id: 'card', title: 'A card', text: 'Market shocks and policy cards shake up the economy. Some help you, some hurt everyone.' },
  end: { id: 'end', at: '.actionbar .btn.primary', title: 'Done?', text: 'End your turn or open Manage to build and set prices.' },
  rentPaid: { id: 'rentPaid', at: '.players', title: 'You paid rent', text: 'Someone else owns that firm. Own every firm in a colour set and you get a monopoly: then you set the price.' },
  rentGot: { id: 'rentGot', at: '.players', title: 'Rent collected', text: 'A rival landed on your firm and paid you rent. More firms, more rent.' },
  monopoly: { id: 'monopoly', at: '.actionbar .bar-buttons .btn', title: 'A monopoly', text: 'You own the whole set. Open Manage to set your price: higher prices earn more per visit, but too high and customers stay away.' },
  wheel: { id: 'wheel', at: '.te-chip', title: 'The Market Wheel', text: 'It spins at the start of every round and changes one thing until the round ends. Tap this to read it again.' },
  bounty: { id: 'bounty', at: '.te-bounty', title: 'A price on the leader', text: 'Whoever is far ahead gets a bounty. The first rival to collect any rent from them wins it from the bank, and it grows every round nobody does.' },
  finale: { id: 'finale', at: '.round', title: 'The last round', text: 'Every rent counts double now, so one landing can still turn the game. When the round ends, the highest net worth wins: cash, firms and plants together.' },
  court: { id: 'court', at: '.actionbar .bar-buttons', title: 'Antitrust court', text: 'Pay the fine to get out now, or try to roll doubles. Too much market power draws the regulator.' },
};

function useSeen(): [Set<string>, (id: string) => void] {
  const [seen, setSeen] = useState<Set<string>>(() => new Set(loadJSON<{ ids: string[] }>(SEEN_KEY, { ids: [] }).ids));
  const mark = (id: string) =>
    setSeen((prev) => {
      const next = new Set(prev);
      next.add(id);
      saveJSON(SEEN_KEY, { ids: [...next] });
      return next;
    });
  return [seen, mark];
}

/** Which tip the current state calls for (if the local player is the one acting). */
function tipForState(g: GameState, busy: boolean): string | null {
  if (busy || g.phase === 'gameOver') return null;
  const actor = actorOf(g);
  if (!controlsSeat(g, actor)) return null;
  const p = g.pending;
  if (p?.kind === 'buy') return 'buy';
  if (p?.kind === 'auction') return 'auction';
  if (p?.kind === 'card') return 'card';
  if (g.players[g.current]?.inCourt && g.phase === 'preRoll') return 'court';
  if (g.phase === 'preRoll') return 'roll';
  if (g.phase === 'postRoll') return 'end';
  return null;
}

export function Coach() {
  const on = useGame((s) => s.settings.coach);
  const updateSettings = useGame((s) => s.updateSettings);
  const game = useGame((s) => s.game);
  const busy = useGame((s) => isBusy(s));
  // An open panel has the floor; the tip waits until it is closed.
  const reading = useGame((s) => s.panel !== null);
  const [seen, mark] = useSeen();
  const [eventTips, setEventTips] = useState<string[]>([]);

  // Tips that follow an event: rent, a monopoly, the wheel, a bounty.
  useEffect(
    () =>
      onGameEvent((e: GameEvent, phase) => {
        if (phase !== 'end') return;
        const g = useGame.getState().game;
        if (!g) return;
        const mine = (i: number) => controlsSeat(g, i);
        const later = (id: string) => setEventTips((all) => (all.includes(id) ? all : [...all, id]));
        if (e.t === 'wheel' || e.t === 'bounty' || e.t === 'finale') later(e.t);
        else if (e.t === 'pay' && (e.space !== undefined || e.reason.startsWith('Rent at')) && typeof e.from === 'number' && typeof e.to === 'number') {
          if (mine(e.from)) later('rentPaid');
          else if (mine(e.to)) later('rentGot');
        } else if (e.t === 'monopoly' && mine(e.player)) later('monopoly');
      }),
    [],
  );

  const state = game ? tipForState(game, busy) : null;
  const charged = !!game && (state === 'roll' || state === 'end') && seen.has('roll') && skillBlock(game, game.current) === null;
  const now = charged && !seen.has('skill') ? 'skill' : game && state === 'roll' && seen.has('roll') && handOf(game, game.current).length ? 'trick' : state;
  const waiting = eventTips.find((id) => !seen.has(id));
  const pick = waiting ?? now;
  const tip = on && game && !reading && pick && !seen.has(pick) ? TIPS[pick] : null;
  const box = useRef<HTMLElement>(null);
  const speaks = useVoice('tip', tip !== null);
  usePointAt(box, speaks ? tip?.at : undefined, `${tip?.id} ${speaks}`);
  if (!tip || !speaks) return null;
  const close = () => mark(tip.id);
  return (
    <aside className="coach" role="note" aria-live="polite" ref={box}>
      <span className="coach-badge">Dealer’s tip</span>
      <strong>{tip.title}</strong>
      <p>{tip.text}</p>
      <div className="coach-actions">
        <button className="btn small primary" onClick={close}>
          Got it
        </button>
        <button className="btn small ghost" onClick={() => updateSettings({ coach: false })}>
          No more tips
        </button>
      </div>
    </aside>
  );
}
