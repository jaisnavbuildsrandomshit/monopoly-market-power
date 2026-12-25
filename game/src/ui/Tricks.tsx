import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { GROUPS, SPACES } from '../engine/board';
import { rentFor } from '../engine/engine';
import { priceOf } from '../engine/wheel';
import { auditTargets, blackoutTargets, handOf, hypeTargets, takeoverPrice, takeoverTargets, trickBlock, TRICKS } from '../engine/tricks';
import type { Action, GameEvent, GameState, TrickId } from '../engine/types';
import { controlsSeat } from '../net/online';
import { actorOf, isBusy, useGame } from '../store/gameStore';
import { sfx } from '../audio/sfx';
import { money } from './format';
import { useVoice } from './hud/floor';
import { Portrait } from './Portrait';
import '../styles/tricks.css';

// The tricks up your sleeve: a small hand of cards above the action bar, a sheet to aim one, and the card
// everybody sees when it is played.

const ART: Record<TrickId, ReactNode> = {
  lunch: <><path d="M6 40h36M9 36a15 15 0 0 1 30 0z" /><circle cx="24" cy="18" r="2.6" /></>,
  jet: <path d="M5 27l38-15-9 27-10-8-6 7-1-10z" />,
  blackout: <path d="M27 5L11 27h11l-3 16 18-24H25z" />,
  takeover: <path d="M11 43V6M11 8c9-5 15 5 26 0v18c-11 5-17-5-26 0" />,
  hype: <><path d="M8 20v9h7l17 9V11l-17 9z" /><path d="M38 18c3 4 3 9 0 13" /></>,
  audit: <><circle cx="21" cy="21" r="12" /><path d="M30 30l12 12M24 16c-6-3-8 4-3 5s4 8-3 5M21 13v16" /></>,
  lawyer: <path d="M24 6v35M14 42h20M9 13h30M9 13L3 28h12zM39 13l-6 15h12z" />,
};

export function TrickCard({ id, small = false }: { id: TrickId; small?: boolean }) {
  const t = TRICKS[id];
  return (
    <span className={`trick ${small ? 'small' : ''}`} style={{ ['--tc' as string]: t.color }}>
      <svg viewBox="0 0 48 48" aria-hidden>
        {ART[id]}
      </svg>
      <strong>{t.name}</strong>
      {small ? null : <span>{t.text}</span>}
    </span>
  );
}

/** Whose hand to show on this device: the person deciding, or the only person here. */
export function handSeat(g: GameState): number | null {
  const people = g.players.filter((p) => !p.bot && !p.bankrupt && controlsSeat(g, p.id));
  return people.length === 1 ? people[0].id : (people.find((p) => p.id === g.current)?.id ?? null);
}

interface Choice {
  key: string;
  action: Action;
  name: string;
  note: string;
  color: string;
  owner?: number;
}

function choicesFor(g: GameState, me: number, id: TrickId): Choice[] {
  const firm = (space: number, note: string): Choice => {
    const group = SPACES[space].group;
    return { key: `${space}`, action: { type: 'TRICK', trick: id, space }, name: SPACES[space].name, note, color: group ? GROUPS[group].color : '#d9b45c', owner: g.props[space].owner ?? undefined };
  };
  const byRent = (a: number, b: number) => rentFor(g, b, 7, me) - rentFor(g, a, 7, me);
  switch (id) {
    case 'blackout':
      return blackoutTargets(g, me).sort(byRent).map((i) => firm(i, `rent ${money(rentFor(g, i, 7, me))}`));
    case 'takeover':
      return takeoverTargets(g, me).sort(byRent).map((i) => {
        const group = SPACES[i].group;
        const completes = !!group && GROUPS[group].members.every((m) => m === i || g.props[m].owner === me);
        return firm(i, `${money(takeoverPrice(i))}${completes ? ', completes your set' : ''}`);
      });
    case 'hype':
      return hypeTargets(g, me).map((group) => ({ key: group as string, action: { type: 'TRICK', trick: id, group }, name: GROUPS[group].name, note: `${GROUPS[group].members.filter((i) => g.props[i].owner === me).length} of ${GROUPS[group].members.length} firms are yours`, color: GROUPS[group].color }));
    case 'audit':
      return auditTargets(g, me).map((p) => ({ key: `${p}`, action: { type: 'TRICK', trick: id, player: p }, name: g.players[p].name, note: `${money(g.players[p].cash)} in cash`, color: g.players[p].color, owner: p }));
    case 'jet':
      return Array.from({ length: 11 }, (_, k) => {
        const total = k + 2;
        const i = (g.players[me].pos + total) % SPACES.length;
        const sp = SPACES[i];
        const o = g.props[i]?.owner;
        const note = sp.price === undefined ? '' : o === null || o === undefined ? `for sale, ${money(priceOf(g, i))}` : o === me ? 'yours' : `rent ${money(rentFor(g, i, total, me))}`;
        return { key: `${total}`, action: { type: 'TRICK', trick: id, total }, name: `${total} · ${sp.name}`, note, color: sp.group ? GROUPS[sp.group].color : '#d9b45c', owner: o ?? undefined };
      });
    default:
      return [];
  }
}

export function TrickHand({ game }: { game: GameState }) {
  const busy = useGame((s) => isBusy(s));
  const panel = useGame((s) => s.panel);
  const dispatch = useGame((s) => s.dispatch);
  const [open, setOpen] = useState<TrickId | null>(null);
  const seat = handSeat(game);
  const hand = seat === null ? [] : handOf(game, seat);
  const mine = seat !== null && !busy && actorOf(game) === seat && game.current === seat && !game.pending;
  // A card can be read at any time, and makes way for a decision of your own.
  const asked = !busy && !!game.pending && controlsSeat(game, actorOf(game));
  const shown = open && hand.includes(open) && !asked && !panel ? open : null;
  useEffect(() => {
    if (open && !shown) setOpen(null);
  }, [open, shown]);
  if (seat === null || !hand.length || game.phase === 'gameOver') return null;
  const ready = mine && hand.some((id) => trickBlock(game, seat, id) === null);
  return (
    <>
      <div className="trick-sleeve">
      <div className={`trick-hand ${mine ? 'live' : ''} ${ready ? 'ready' : ''}`} aria-label="Your tricks">
        {hand.map((id, k) => (
          <button key={`${id}${hand.slice(0, k).filter((x) => x === id).length}`} style={{ ['--k' as string]: k - (hand.length - 1) / 2 }} aria-expanded={shown === id} title={TRICKS[id].text} onClick={() => setOpen(shown === id ? null : id)}>
            <TrickCard id={id} small />
          </button>
        ))}
      </div>
      </div>
      {shown ? createPortal(
        <TrickSheet
          key={shown}
          game={game}
          seat={seat}
          id={shown}
          close={() => setOpen(null)}
          play={(a) => {
            setOpen(null);
            dispatch(a);
          }}
        />,
        document.body,
      ) : null}
    </>
  );
}

function TrickSheet({ game, seat, id, close, play }: { game: GameState; seat: number; id: TrickId; close(): void; play(a: Action): void }) {
  const t = TRICKS[id];
  const no = trickBlock(game, seat, id);
  const choices = useMemo(() => (no ? [] : choicesFor(game, seat, id)), [game, seat, id, no]);
  const ref = useRef<HTMLDivElement>(null);
  useVoice('panel', true);
  useEffect(() => {
    sfx.play('card');
    ref.current?.querySelector<HTMLElement>('.trick-choices button, .primary, .btn')?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const ask = { rivalFirm: 'Whose lights go out?', takeover: 'Which firm do you want?', industry: 'What are you advertising?', rival: 'Who gets audited?', total: 'Where to?', nothing: '', keep: '' }[t.aim];
  return (
    <div className="trick-sheet" role="dialog" aria-label={t.name} ref={ref}>
      <TrickCard id={id} />
      <div className="trick-side">
        {no ? <p className="trick-no">{no}</p> : null}
        {ask && !no ? <h3>{ask}</h3> : null}
        {choices.length ? (
          <div className={`trick-choices ${t.aim === 'total' ? 'totals' : ''}`}>
            {choices.map((c) => (
              <button key={c.key} style={{ ['--gc' as string]: c.color }} onClick={() => play(c.action)}>
                {c.owner !== undefined ? <Portrait kind={game.players[c.owner].token} /> : <i />}
                <span>
                  <strong>{c.name}</strong>
                  <small>{c.note}</small>
                </span>
              </button>
            ))}
          </div>
        ) : null}
        <p className="trick-idea">{t.idea}</p>
        <div className="trick-foot">
          {t.aim === 'nothing' && !no ? (
            <button className="btn primary" onClick={() => play({ type: 'TRICK', trick: id })}>
              Play it
            </button>
          ) : null}
          <button className="btn" onClick={close}>
            Keep it
          </button>
        </div>
      </div>
    </div>
  );
}

/** One line saying who did what to whom. */
export function trickLine(e: Extract<GameEvent, { t: 'trick' }>, name: (id: number) => string): string {
  const who = name(e.player);
  const them = e.target !== undefined ? name(e.target) : '';
  const verb = (one: string, you: string) => `${who} ${who === 'You' ? you : one}`;
  const poss = (n: string) => (n === 'You' ? 'your' : `${n}’s`);
  if (e.blocked) return `${them === 'You' ? 'Your' : `${them}’s`} lawyer sends ${who === 'You' ? 'you' : who} packing.`;
  switch (e.trick) {
    case 'lunch':
      return `${verb('owes', 'owe')} nothing on the next rent.`;
    case 'jet':
      return `${verb('picks', 'pick')} the next roll.`;
    case 'blackout':
      return `${verb('cuts', 'cut')} the power at ${poss(them)} ${SPACES[e.space!].name}.`;
    case 'takeover':
      return `${verb('takes', 'take')} ${SPACES[e.space!].name} from ${them === 'You' ? 'you' : them}.`;
    case 'hype':
      return `${GROUPS[e.group!].name} rents double for ${who === 'You' ? 'you' : who}.`;
    case 'audit':
      return `${verb('has', 'have')} ${them === 'You' ? 'you' : them} audited.`;
    default:
      return '';
  }
}

export function TrickBanner({ game, e, name }: { game: GameState; e: Extract<GameEvent, { t: 'trick' }>; name: (id: number) => string }) {
  const p = game.players[e.player];
  const them = e.target !== undefined ? game.players[e.target] : null;
  return (
    <div className={`te-trick ${e.blocked ? 'blocked' : ''}`} style={{ ['--tc' as string]: TRICKS[e.trick].color }}>
      <TrickCard id={e.trick} />
      <div className="te-trick-who">
        <Portrait kind={p.token} />
        {them ? (
          <>
            <i aria-hidden>{e.blocked ? '✕' : '➜'}</i>
            <Portrait kind={them.token} />
          </>
        ) : null}
      </div>
      <p>{trickLine(e, name)}</p>
      {e.blocked ? <b className="stamp">Blocked</b> : null}
    </div>
  );
}
