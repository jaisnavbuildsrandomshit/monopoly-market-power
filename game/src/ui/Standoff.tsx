import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { STANDOFFS } from '../engine/standoffs';
import type { Choice } from '../engine/standoffGames';
import type { GameEvent, GameState, Player } from '../engine/types';
import { controlsSeat } from '../net/online';
import { isBusy, onGameEvent, useGame } from '../store/gameStore';
import { beatOf, brokeWord, PROMISE_AT, PROMISE_GAP, turnedNow, type Bell, type Reveal } from '../store/standoffBeats';
import { promisesOf, replyTo } from '../store/standoffTalk';
import { say } from '../store/talk';
import { signed } from './format';
import { agree } from './grammar';
import { Modal } from './modals/Modal';
import { Portrait } from './Portrait';
import { MARKS } from './standoffMarks';
import '../styles/standoff.css';

// A standoff on the glass: the bell, the cards to choose from, and what came of it. The same things happen on the
// table (three/StandoffCards.tsx) and on the faces (three/characters/standoffActs.ts), to the same clock.

/** The result stays this long after its event, or until the next thing happens. */
const HOLD = 4000;
/** A tap that was meant for whatever was here before the cards came up does not play one. */
const SETTLE = 350;

/** The seat at this device that still has to choose a card, or null. */
export function toChoose(g: GameState): number | null {
  const p = g.pending;
  if (p?.kind !== 'standoff') return null;
  return p.seats.find((x) => p.picks[x] === undefined && controlsSeat(g, x)) ?? null;
}

/** Whether this player's card is down and waits to be turned over. */
export const cardDown = (g: GameState, seat: number) => g.pending?.kind === 'standoff' && g.pending.picks[seat] !== undefined;

/** Each card of a hand has an ink of its own, so that they are easy to tell apart. */
const INKS = ['#8c2230', '#1d5c4d', '#9a5f12', '#274a78', '#6a2c66'];
const ink = (k: number) => ({ ['--suit' as string]: INKS[k % INKS.length] }) as CSSProperties;

function Picture({ card }: { card: Choice }) {
  const strokes = MARKS[card.mark];
  if (!strokes.length) return null;
  return (
    <svg className="st-mark" viewBox="0 0 24 24" aria-hidden>
      {strokes.map((s, k) => (s.line ? <path key={k} d={s.d} fill="none" stroke="currentColor" strokeWidth={s.line} strokeLinecap="round" strokeLinejoin="round" /> : <path key={k} d={s.d} fill="currentColor" />))}
    </svg>
  );
}

const Check = () => (
  <svg viewBox="0 0 16 16" aria-hidden>
    <path d="M2.5 8.5l3.5 3.5l7.5-8" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const Cross = () => (
  <svg viewBox="0 0 16 16" aria-hidden>
    <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);

/** "kept 2 of 3": how good somebody's word has been tonight. */
function Record({ p }: { p: Player }) {
  const kept = p.stats.wordsKept ?? 0;
  const all = kept + (p.stats.wordsBroken ?? 0);
  if (!all) return <span className="st-record none">no promises yet</span>;
  return (
    <span className={`st-record ${kept < all ? 'broke' : 'kept'}`} aria-label={`has kept ${kept} of ${all} promises`}>
      {kept < all ? <Cross /> : <Check />}
      kept {kept} of {all}
    </span>
  );
}

// ---------------------------------------------------------------------------
// The choice
// ---------------------------------------------------------------------------

export function StandoffSheet({ game, seat }: { game: GameState; seat: number }) {
  const dispatch = useGame((s) => s.dispatch);
  const [talking, setTalking] = useState(false);
  const born = useRef(0);
  useEffect(() => void (born.current = performance.now()), []);
  const p = game.pending?.kind === 'standoff' ? game.pending : null;
  const def = p ? STANDOFFS[p.id] : null;
  const cards = p && def ? def.choices(p) : [];
  const play = (choice: number) => {
    if (cards[choice] && performance.now() - born.current > SETTLE) dispatch({ type: 'PICK', player: seat, choice });
  };

  // The number keys play the cards from left to right.
  const latest = useRef(play);
  latest.current = play;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || useGame.getState().panel) return;
      const k = Number(e.key);
      if (k >= 1 && k <= 5) latest.current(k - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!p || !def) return null;
  const mine = p.words[seat];
  return (
    <Modal sheet className={`st-sheet cards-${cards.length}`} title={def.name} kicker={`Standoff · round ${game.round}`}>
      <div className="st-body">
        <div className="st-brief">
          <p className="st-rule" data-autofocus tabIndex={-1}>
            {def.rule(p)}
          </p>
          <ul className="st-rivals" aria-label="What the others say">
            {p.seats
              .filter((x) => x !== seat)
              .map((x) => {
                const them = game.players[x];
                const word = p.words[x];
                return (
                  <li key={x} style={{ ['--pc' as string]: them.color }}>
                    <Portrait kind={them.token} />
                    <span className="st-who">
                      <strong>{them.name}</strong>
                      <Record p={them} />
                    </span>
                    {def.nice === null ? null : <span className={`st-says ${word === undefined ? 'quiet' : ''}`}>{word === undefined ? 'says nothing' : `“${cards[word].label}”`}</span>}
                  </li>
                );
              })}
          </ul>
        </div>
        <div className="st-play">
          <div className="st-hand" role="group" aria-label="Your cards. One tap plays a card, face down.">
            {cards.map((c, k) => (
              <button key={k} className="st-card" style={ink(k)} onClick={() => play(k)} aria-label={`${c.label}. ${c.note}`} aria-keyshortcuts={`${k + 1}`}>
                <i className="st-key" aria-hidden>
                  {k + 1}
                </i>
                <Picture card={c} />
                <strong>{c.label}</strong>
                <span>{c.note}</span>
              </button>
            ))}
          </div>
          {def.nice === null ? null : (
            <div className="st-talk">
              {mine !== undefined ? (
                <p role="status">
                  You promised “{cards[mine].label}”. Now play any card you like.
                </p>
              ) : talking ? (
                <>
                  <span>I will…</span>
                  {cards.map((c, k) => (
                    <button key={k} className="btn small" onClick={() => dispatch({ type: 'SAY', player: seat, choice: k })}>
                      {c.label}
                    </button>
                  ))}
                </>
              ) : (
                <button className="link" onClick={() => setTalking(true)}>
                  Promise something first
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

/** The slim line once your card is down. */
export function StandoffNote({ game }: { game: GameState }) {
  const p = game.pending?.kind === 'standoff' ? game.pending : null;
  if (!p) return null;
  const mine = p.seats.some((x) => controlsSeat(game, x));
  return (
    <div className="actionbar status st-note">
      <span>
        {mine ? 'Your card is down. Waiting for the others' : 'The others are choosing their cards'}
        <span className="dots" />
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// The bell and the result
// ---------------------------------------------------------------------------

const isStandoff = (e: GameEvent | undefined): e is Bell | Reveal => e?.t === 'standoff' || e?.t === 'reveal';

/** What is said around a standoff goes up over the heads: the promises while the bell rings, yours, and an answer to it. */
function useTalk() {
  const due = useGame((s) => (s.playing?.event.t === 'standoff' ? Math.max(0, Math.floor((beatOf(s.playing, s.now) - PROMISE_AT) / PROMISE_GAP) + 1) : -1));
  const said = useRef(0);
  const bell = useRef<Bell | null>(null);
  useEffect(() => {
    const e = useGame.getState().playing?.event;
    if (e?.t === 'standoff' && e !== bell.current) {
      bell.current = e;
      said.current = 0;
    }
    if (!bell.current) return;
    const all = promisesOf(bell.current);
    // Hurried along, the last ones speak as the bell stops.
    const until = due < 0 ? all.length : Math.min(due, all.length);
    for (; said.current < until; said.current++) say(all[said.current].seat, all[said.current].text);
  }, [due]);

  const words = useGame((s) => (s.game?.pending?.kind === 'standoff' ? s.game.pending.words : null));
  const heard = useRef<Record<number, number> | null>(null);
  useEffect(() => {
    const before = heard.current;
    heard.current = words;
    const g = useGame.getState().game;
    const p = g?.pending;
    if (!words || !before || !g || p?.kind !== 'standoff') return;
    const who = p.seats.find((x) => !g.players[x].bot && words[x] !== undefined && words[x] !== before[x]);
    if (who === undefined) return;
    say(who, STANDOFFS[p.id].choices(p)[words[who]].pledge[0]);
    const answer = replyTo(g, who);
    if (!answer) return;
    const t = window.setTimeout(() => say(answer.seat, answer.text), 750);
    return () => window.clearTimeout(t);
  }, [words]);
}

export function StandoffShow() {
  useTalk();
  const game = useGame((s) => s.game);
  const live = useGame((s) => (isStandoff(s.playing?.event) ? s.playing.event : null));
  const turned = useGame(turnedNow);
  const waiting = useGame((s) => !isBusy(s) && s.game?.phase === 'standoff');
  const [held, setHeld] = useState<Reveal | null>(null);

  // The result stays for a while, but it never outlives the next thing that happens, nor a tap that asks for the view back.
  useEffect(
    () =>
      onGameEvent((e, when) => {
        if (e.t === 'reveal') setHeld(when === 'end' ? e : null);
        else if (when === 'start' && e.t !== 'pay' && e.t !== 'concept' && e.t !== 'turn' && e.t !== 'bounty') setHeld(null);
      }),
    [],
  );
  useEffect(() => {
    if (!held) return;
    const away = () => setHeld(null);
    const t = window.setTimeout(away, HOLD);
    window.addEventListener('pointerdown', away);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('pointerdown', away);
    };
  }, [held]);

  if (!game) return null;
  const e = live ?? held;
  return (
    <>
      <div className={`st-hush ${live || waiting ? 'on' : ''}`} aria-hidden />
      <div className="st-slot" role="status">
        {e?.t === 'standoff' ? <BellBanner e={e} /> : e?.t === 'reveal' ? <ResultBanner game={game} e={e} turned={live ? turned : e.seats.length + 1} /> : null}
      </div>
    </>
  );
}

function BellBanner({ e }: { e: Bell }) {
  const def = STANDOFFS[e.id];
  return (
    <div className="st-panel st-bell">
      <svg viewBox="0 0 24 24" aria-hidden>
        <path d="M12 3a1.5 1.5 0 0 1 1.5 1.5v.7c3 .8 4.5 3.2 4.5 6.3v3.5l2 2.5v1h-16v-1l2-2.5v-3.5c0 -3.1 1.5 -5.5 4.5 -6.3v-.7a1.5 1.5 0 0 1 1.5 -1.5zM9.5 19.5h5a2.5 2.3 0 0 1 -5 0z" fill="currentColor" />
      </svg>
      <span className="kicker">Standoff · round {e.round}</span>
      <strong>{def.name}</strong>
      <p>{def.rule(e)}</p>
    </div>
  );
}

function ResultBanner({ game, e, turned }: { game: GameState; e: Reveal; turned: number }) {
  const def = STANDOFFS[e.id];
  const cards = def.choices(e);
  const over = turned > e.seats.length;
  return (
    <div className={`st-panel st-result ${over ? 'over' : ''}`}>
      <ul>
        {e.seats.map((seat, k) => {
          const p = game.players[seat];
          const gain = e.gains[seat];
          const promised = e.words[seat];
          const open = turned > k;
          return (
            <li key={seat} className={`${open ? 'open' : ''} ${over ? (gain > 0 ? 'won' : gain < 0 ? 'lost' : 'even') : ''}`} style={{ ['--pc' as string]: p.color, ...ink(e.picks[seat]) }}>
              <Portrait kind={p.token} />
              <span className="st-flip" aria-label={open ? `${p.name}: ${cards[e.picks[seat]].label}` : `${p.name}: card still down`}>
                <i className="st-back" />
                <b aria-hidden>{cards[e.picks[seat]].face}</b>
              </span>
              <strong className="st-gain">{over ? (gain ? signed(gain) : '$0') : p.name}</strong>
              {open && promised !== undefined ? (
                <span className={`st-word ${brokeWord(e, seat) ? 'broke' : 'kept'}`}>
                  {brokeWord(e, seat) ? <Cross /> : <Check />}
                  {brokeWord(e, seat) ? 'lied' : 'honest'}
                </span>
              ) : (
                <span className="st-word" />
              )}
            </li>
          );
        })}
      </ul>
      <p className="st-line">{over ? agree(e.line) : def.name}</p>
      <p className="st-lesson">{over ? e.lesson : 'Cards on the table…'}</p>
    </div>
  );
}
