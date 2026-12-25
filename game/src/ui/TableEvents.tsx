import { useEffect, useRef, useState } from 'react';
import { sfx } from '../audio/sfx';
import { GROUPS } from '../engine/board';
import { netWorth } from '../engine/engine';
import type { GameEvent, GameState } from '../engine/types';
import { WHEEL_INFO, wheelNow } from '../engine/wheel';
import { controlsSeat } from '../net/online';
import { eventDuration, paceOf } from '../store/director';
import { actorOf, isBusy, onGameEvent, useGame, type GameStore } from '../store/gameStore';
import { money } from './format';
import { useVoice } from './hud/floor';
import { IconTarget } from './icons';
import { SkillBanner } from './Skills';
import { TrickBanner } from './Tricks';
import '../styles/tableevents.css';

// What the interface shows for the table events: the wheel's banner and chip, the result of a

/** Share of the event spent spinning or rolling before the result shows. */
const REVEAL = 0.55;
/** How long a result stays after its event, in milliseconds. */
const HOLD = { wheel: 3500, trick: 1500, skill: 1900, finale: 2500, gameOver: 0, deal: 0 };
/** The opening deal is announced over its first cards; then the view of everybody's faces is clear. */
const DEAL_TITLE = 3;

type Shown = Extract<GameEvent, { t: keyof typeof HOLD }>;
const shows = (e: GameEvent): e is Shown => e.t in HOLD;

/** True once the event now playing has reached its result. */
const revealed = (s: GameStore) => !!s.playing && s.now - s.playing.start >= s.playing.dur * 1000 * REVEAL;

/** A choice is waiting for someone here: banners get out of its way. */
function decisionOpen(s: GameStore): boolean {
  const g = s.game;
  if (!g || isBusy(s) || !g.pending) return false;
  return g.pending.kind === 'card' || controlsSeat(g, actorOf(g));
}

/** "You" for the only person at this device, otherwise the player's name. */
function nameFor(g: GameState, id: number): string {
  const mine = g.players.filter((p) => !p.bot && controlsSeat(g, p.id));
  return mine.length === 1 && mine[0].id === id ? 'You' : (g.players[id]?.name ?? '');
}

export function TableEventBanner() {
  const game = useGame((s) => s.game);
  const live = useGame((s) => (s.playing && shows(s.playing.event) ? s.playing.event : null));
  const done = useGame(revealed);
  const open = useGame(decisionOpen);
  const [held, setHeld] = useState<Shown | null>(null);
  const [dealt, setDealt] = useState(0);

  useEffect(
    () =>
      onGameEvent((e, when) => {
        const st = useGame.getState();
        if (when === 'end') {
          if (shows(e) && HOLD[e.t]) setHeld(e);
          return;
        }
        const speed = paceOf(st, e);
        setDealt((n) => (e.t === 'deal' ? n + 1 : 0));
        if (e.t === 'wheel') {
          setHeld(null);
          sfx.play('wheelwin', eventDuration(e, speed) * REVEAL);
        } else if (e.t === 'deal' || e.t === 'trick' || e.t === 'skill') setHeld(null);
        else if (e.t === 'finale') {
          setHeld(null);
          sfx.play('finale');
        } else if (e.t === 'bounty') sfx.play(e.claimedBy === null ? 'stingGood' : 'chaching');
      }),
    [],
  );

  useEffect(() => {
    if (!held) return;
    const t = window.setTimeout(() => setHeld(null), HOLD[held.t]);
    return () => window.clearTimeout(t);
  }, [held]);
  useEffect(() => {
    if (open) setHeld(null);
  }, [open]);

  const e = live ?? held;
  const result = !live || done;
  useVoice('banner', !!e && !(e.t === 'deal' && dealt > DEAL_TITLE));
  return (
    <div className="te-banner-slot" role="status">
      {!game || !e ? null : e.t === 'wheel' ? <WheelBanner e={e} result={result} /> : e.t === 'trick' ? <TrickBanner game={game} e={e} name={(id) => nameFor(game, id)} /> : e.t === 'skill' ? <SkillBanner game={game} e={e} name={(id) => nameFor(game, id)} /> : e.t === 'finale' ? <FinaleBanner /> : e.t === 'deal' ? dealt > DEAL_TITLE ? null : <DealBanner /> : <WinnerBanner game={game} e={e} />}
    </div>
  );
}

function WheelBanner({ e, result }: { e: Extract<Shown, { t: 'wheel' }>; result: boolean }) {
  const info = WHEEL_INFO[e.event];
  if (!result) {
    return (
      <div className="te-banner spinning">
        <i className="te-disc" aria-hidden="true" />
        <strong>The wheel is spinning…</strong>
      </div>
    );
  }
  return (
    <div className="te-banner" style={{ ['--wc' as string]: info.color }}>
      <span className="te-kicker">The Market Wheel · round {e.round}</span>
      <strong>{info.name}</strong>
      <p>{info.text(e.group)}</p>
      <small>{info.idea}</small>
    </div>
  );
}

function FinaleBanner() {
  return (
    <div className="te-banner finale">
      <span className="te-kicker">The last round</span>
      <strong>Every rent is doubled!</strong>
      <p>The richest player when it ends wins the game.</p>
      <small>With no tomorrow to worry about, nobody holds back.</small>
    </div>
  );
}

function DealBanner() {
  return (
    <div className="te-banner deal">
      <span className="te-kicker">The opening deal</span>
      <strong>Two firms each, on the house</strong>
    </div>
  );
}

function WinnerBanner({ game, e }: { game: GameState; e: Extract<Shown, { t: 'gameOver' }> }) {
  if (e.winner === null) return null;
  const who = nameFor(game, e.winner);
  const rounds = Math.min(game.round, game.maxRounds ?? game.round);
  return (
    <div className="te-banner winner" style={{ ['--wc' as string]: game.players[e.winner].color }}>
      <span className="te-kicker">Game over</span>
      <strong>{who === 'You' ? 'You win the table!' : `${who} wins the table!`}</strong>
      <p>
        Worth {money(netWorth(game, e.winner))} after {rounds} {rounds === 1 ? 'round' : 'rounds'}.
      </p>
    </div>
  );
}

/** The wheel's result for the rest of the round, in the top bar. Tap it for the sentence and the idea. */
export function WheelChip({ game }: { game: GameState }) {
  // Not before the banner has given the result away.
  const hidden = useGame((s) => s.queue.some((e) => e.t === 'wheel') || (s.playing?.event.t === 'wheel' && !revealed(s)));
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const w = wheelNow(game);
  useEffect(() => setOpen(false), [game.round, game.phase, game.current]);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (e.type === 'keydown' ? (e as KeyboardEvent).key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', away);
    return () => {
      window.removeEventListener('pointerdown', away);
      window.removeEventListener('keydown', away);
    };
  }, [open]);
  if (!w || hidden) return null;
  const info = WHEEL_INFO[w.event];
  const label = `${info.name}${w.group ? ` · ${GROUPS[w.group].name}` : ''}`;
  const text = info.text(w.group);
  return (
    <span className="te-chip-wrap" ref={ref} style={{ ['--wc' as string]: info.color }}>
      <button className="pill te-chip" title={`${text} ${info.idea}`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <i aria-hidden="true" />
        <span>{label}</span>
      </button>
      {open ? (
        <span className="te-pop">
          <span>{text}</span>
          <small>{info.idea}</small>
        </span>
      ) : null}
    </span>
  );
}

export function BountyBadge({ amount }: { amount: number }) {
  const text = `Bounty: the first rival to collect rent from this player wins ${money(amount)}. It grows every round nobody does.`;
  return (
    <span className="te-bounty" title={text} aria-label={text} role="img">
      <IconTarget size={13} />
      {money(amount)}
    </span>
  );
}

/** A number the wheel has changed, with the usual one struck through. */
export function Changed({ was, now }: { was: number; now: number }) {
  if (was === now) return <>{money(now)}</>;
  return (
    <>
      <s className="te-was">{money(was)}</s> {money(now)}
    </>
  );
}
