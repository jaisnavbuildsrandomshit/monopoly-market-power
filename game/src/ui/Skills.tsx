import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { sfx } from '../audio/sfx';
import { GROUPS, OWNABLE, SPACES } from '../engine/board';
import { rentFor } from '../engine/engine';
import { COLLECTION_MULT, frozenBy, frozenTargets, hasSkills, isFlying, prototypeCost, prototypeTargets, rechargeOf, skillBlock, type SkillDef, skillOf, SKILLS, skillWait, SLEIGHT_CASH, sleightTakesCard, sleightTargets } from '../engine/skills';
import { handOf, TRICKS } from '../engine/tricks';
import type { Action, GameEvent, GameState, SkillId } from '../engine/types';
import { controlsSeat } from '../net/online';
import { actorOf, isBusy, useGame } from '../store/gameStore';
import { CAST } from '../three/characters/cast';
import { LINES } from '../three/characters/lines';
import { money } from './format';
import { useVoice } from './hud/floor';
import { Portrait } from './Portrait';
import { handSeat, TrickHand } from './Tricks';
import '../styles/skills.css';

// Signature skills: a medal beside the trick cards that fills up while the skill recharges, a sheet to aim it, the
// moment everybody sees when one is used, and the small marks on the players' cards.

const ART: Record<SkillId, ReactNode> = {
  // Two wings and a loop.
  flight: <><path d="M6 30c9-1 14-5 18-13 4 8 9 12 18 13-8 3-13 3-18 0-5 3-10 3-18 0z" /><path d="M24 17c-6-3-6-10 0-11 6 1 6 8 0 11" /></>,
  // A card between two fingers.
  sleight: <><path d="M17 7l17 5-7 22-17-5z" /><path d="M27 40c6 1 10-3 11-9M22 17l5 6-7 3z" /></>,
  // A fist full of coins.
  collection: <><path d="M10 25v-6c0-3 5-3 5 0 0-4 6-4 6 0 0-4 6-4 6 0 0-3 5-3 5 0v9c0 8-5 12-11 12S10 36 10 28z" /><circle cx="37" cy="12" r="5" /><path d="M15 19v5M21 19v5M27 19v5" /></>,
  // A bulb with a gear in it.
  prototype: <><path d="M17 34c0-5-6-8-6-16a13 13 0 0 1 26 0c0 8-6 11-6 16zM18 40h12M21 45h6" /><circle cx="24" cy="18" r="4" /><path d="M24 11v3M24 22v3M17 18h3M28 18h3" /></>,
  // A snowflake on a coin.
  frozen: <><circle cx="24" cy="24" r="18" /><path d="M24 11v26M12.7 17.5l22.6 13M12.7 30.5l22.6-13M20.5 13.5L24 17l3.5-3.5M20.5 34.5L24 31l3.5 3.5" /></>,
  // A crown over a purse.
  levy: <><path d="M9 25l-2-15 9 7 8-11 8 11 9-7-2 15z" /><path d="M10 31h28M12 37h24" /></>,
};

const RING = 2 * Math.PI * 21;

/** The skill's own sign in a ring that fills up while it recharges. */
export function SkillMedal({ def, wait = 0, recharge = def.recharge }: { def: SkillDef; wait?: number; recharge?: number }) {
  const full = wait <= 0 ? 1 : Math.max(0, 1 - wait / recharge);
  return (
    <span className="skill-medal" aria-hidden>
      <svg className="skill-ring" viewBox="0 0 48 48">
        <circle cx="24" cy="24" r="21" />
        <circle className="fill" cx="24" cy="24" r="21" strokeDasharray={`${RING * full} ${RING}`} transform="rotate(-90 24 24)" />
      </svg>
      <svg className="skill-art" viewBox="0 0 48 48">
        {ART[def.id]}
      </svg>
      {wait > 0 ? <b>{wait}</b> : null}
    </span>
  );
}

const inRounds = (n: number) => `${n} round${n === 1 ? '' : 's'}`;

interface Choice {
  key: string;
  action: Action;
  name: string;
  note: string;
  color: string;
  owner?: number;
}

function choicesFor(g: GameState, me: number, id: SkillId): Choice[] {
  const rival = (p: number, note: string): Choice => ({ key: `${p}`, action: { type: 'SKILL', player: p }, name: g.players[p].name, note, color: g.players[p].color, owner: p });
  if (id === 'sleight')
    return sleightTargets(g, me)
      .sort((a, b) => handOf(g, b).length - handOf(g, a).length || g.players[b].cash - g.players[a].cash)
      .map((p) => {
        const n = handOf(g, p).length;
        return rival(p, sleightTakesCard(g, me, p) ? `one of ${n} card${n === 1 ? '' : 's'}` : `${money(Math.min(SLEIGHT_CASH, g.players[p].cash))} in cash`);
      });
  if (id === 'frozen') {
    const rents = (p: number) => OWNABLE.filter((i) => g.props[i].owner === p && !g.props[i].mortgaged).map((i) => rentFor(g, i, 7, null));
    return frozenTargets(g, me)
      .sort((a, b) => rents(b).reduce((t, r) => t + r, 0) - rents(a).reduce((t, r) => t + r, 0))
      .map((p) => {
        const r = rents(p);
        return rival(p, `${r.length} firm${r.length === 1 ? '' : 's'}, rents up to ${money(Math.max(...r))}`);
      });
  }
  if (id === 'prototype') {
    const after = (i: number) => rentFor({ ...g, props: { ...g.props, [i]: { ...g.props[i], level: g.props[i].level + 1 } } }, i, 7, null);
    return prototypeTargets(g, me)
      .map((i) => ({ i, now: rentFor(g, i, 7, null), then: after(i) }))
      .sort((a, b) => b.then - b.now - (a.then - a.now))
      .map(({ i, now, then }) => ({ key: `${i}`, action: { type: 'SKILL', space: i }, name: SPACES[i].name, note: `${money(prototypeCost(g, me, i))}, rent ${money(now)} → ${money(then)}`, color: GROUPS[SPACES[i].group!].color }));
  }
  return [];
}

export function SkillButton({ game }: { game: GameState }) {
  const busy = useGame((s) => isBusy(s));
  const panel = useGame((s) => s.panel);
  const dispatch = useGame((s) => s.dispatch);
  // It can be read at any time, and makes way for a decision of your own.
  const [wanted, setWanted] = useState(false);
  const asked = !busy && !!game.pending && controlsSeat(game, actorOf(game));
  const open = wanted && !asked && !panel;
  const seat = handSeat(game);
  useEffect(() => {
    if (wanted && !open) setWanted(false);
  }, [wanted, open]);
  if (seat === null || !hasSkills(game) || game.phase === 'gameOver') return null;
  const def = skillOf(game, seat);
  const wait = skillWait(game, seat);
  const no = busy ? 'Use your skill on your own turn.' : skillBlock(game, seat);
  const ready = !no && actorOf(game) === seat;
  const state = wait ? `ready in ${inRounds(wait)}` : ready ? 'ready' : 'charged';
  return (
    <>
      <button className={`skill-button ${ready ? 'ready' : ''} ${wait ? 'charging' : ''}`} aria-expanded={open} aria-label={`Your signature skill, ${def.name}: ${state}`} title={`${def.name} (${state}): ${def.text}`} onClick={() => setWanted(!open)}>
        <SkillMedal def={def} wait={wait} recharge={rechargeOf(game, seat)} />
        <span>{def.name}</span>
      </button>
      {open
        ? createPortal(
            <SkillSheet
              game={game}
              seat={seat}
              def={def}
              wait={wait}
              no={no}
              close={() => setWanted(false)}
              use={(a) => {
                setWanted(false);
                dispatch(a);
              }}
            />,
            document.body,
          )
        : null}
    </>
  );
}

/** What stands on top of the action bar: your trick cards and your skill. */
export function Sleeve({ game }: { game: GameState }) {
  return (
    <>
      <TrickHand game={game} />
      <SkillButton game={game} />
    </>
  );
}

function SkillSheet({ game, seat, def, wait, no, close, use }: { game: GameState; seat: number; def: SkillDef; wait: number; no: string | null; close(): void; use(a: Action): void }) {
  const choices = useMemo(() => (no ? [] : choicesFor(game, seat, def.id)), [game, seat, def.id, no]);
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
  const ask = { sleight: 'Whose sleeve?', frozen: 'Whose rents?', prototype: 'Which firm?', flight: '', collection: '', levy: '' }[def.id];
  return (
    <div className="trick-sheet skill-sheet" role="dialog" aria-label={def.name} ref={ref}>
      <SkillMedal def={def} wait={wait} recharge={rechargeOf(game, seat)} />
      <div className="trick-side">
        <h3 className="skill-title">{def.name}</h3>
        <p className="skill-text">{def.text}</p>
        {no ? <p className="trick-no">{no}</p> : ask ? <h3>{ask}</h3> : null}
        {choices.length ? (
          <div className="trick-choices">
            {choices.map((c) => (
              <button key={c.key} style={{ ['--gc' as string]: c.color }} onClick={() => use(c.action)}>
                {c.owner !== undefined ? <Portrait kind={game.players[c.owner].token} /> : <i />}
                <span>
                  <strong>{c.name}</strong>
                  <small>{c.note}</small>
                </span>
              </button>
            ))}
          </div>
        ) : null}
        <p className="trick-idea">
          {def.idea} Recharges in {inRounds(rechargeOf(game, seat))}.
        </p>
        <div className="trick-foot">
          {def.aim === 'nothing' && !no ? (
            <button className="btn primary" onClick={() => use({ type: 'SKILL' })}>
              Use it
            </button>
          ) : null}
          <button className="btn" onClick={close}>
            {no ? 'Close' : 'Not now'}
          </button>
        </div>
      </div>
    </div>
  );
}

/** One line saying who did what to whom. */
export function skillLine(e: Extract<GameEvent, { t: 'skill' }>, name: (id: number) => string): string {
  const who = name(e.player);
  const them = e.target !== undefined ? name(e.target) : '';
  const you = who === 'You';
  const poss = (n: string) => (n === 'You' ? 'your' : `${n}’s`);
  const Poss = (n: string) => (n === 'You' ? 'Your' : `${n}’s`);
  switch (e.skill) {
    case 'flight':
      return `${who} ${you ? 'fly' : 'flies'} again and ${you ? 'land' : 'lands'} rent-free.`;
    case 'sleight': {
      const from = them === 'You' ? 'you' : them;
      // Which card it was is between the two of them.
      if (e.trick) return `${who} ${you ? 'lift' : 'lifts'} ${you || them === 'You' ? `“${TRICKS[e.trick].name}”` : 'a trick card'} from ${from}.`;
      return `${who} ${you ? 'pick' : 'picks'} ${poss(them)} pocket: ${money(e.amount ?? 0)}.`;
    }
    case 'collection':
      return `${Poss(who)} rents are ${COLLECTION_MULT}× until ${you ? 'your' : 'their'} next turn.`;
    case 'prototype':
      return `${who} ${you ? 'build' : 'builds'} a prototype at ${SPACES[e.space!].name}.`;
    case 'frozen':
      return `Half of ${poss(them)} rents now ${you ? 'come to you' : `go to ${who}`}.`;
    case 'levy':
      return `Every rival pays ${you ? 'you' : who}: ${money(e.amount ?? 0)} in all.`;
  }
}

export function SkillBanner({ game, e, name }: { game: GameState; e: Extract<GameEvent, { t: 'skill' }>; name: (id: number) => string }) {
  const p = game.players[e.player];
  const def = SKILLS[p.token];
  const them = e.target !== undefined ? game.players[e.target] : null;
  const words = LINES[CAST[p.token].id].skill;
  return (
    <div className="te-skill" style={{ ['--pc' as string]: p.color }}>
      <div className="te-skill-who">
        <Portrait kind={p.token} />
        <SkillMedal def={def} />
        {them ? <Portrait kind={them.token} /> : null}
      </div>
      <span className="te-kicker">Signature skill</span>
      <strong>{def.name}</strong>
      <p>{skillLine(e, name)}</p>
      <q>{words[(e.player + game.round) % words.length]}</q>
    </div>
  );
}

/** On a player's portrait: their skill is charged. */
export function SkillMark({ game, player }: { game: GameState; player: number }) {
  if (!hasSkills(game) || game.players[player].bankrupt || skillWait(game, player) > 0) return null;
  const def = skillOf(game, player);
  const text = `${def.name} is charged: ${def.text}`;
  return (
    <span className="skill-mark" title={text} aria-label={text} role="img">
      <svg viewBox="0 0 48 48" aria-hidden>
        {ART[def.id]}
      </svg>
    </span>
  );
}

/** What a skill is doing to a player right now, as tags on their card. */
export function SkillTags({ game, player }: { game: GameState; player: number }) {
  if (!hasSkills(game)) return null;
  const by = frozenBy(game, player);
  return (
    <>
      {game.skills!.active.some((a) => a.player === player && a.skill === 'collection') ? <span className="tag-mono">Rents {COLLECTION_MULT}×</span> : null}
      {isFlying(game, player) && game.current === player ? <span className="tag-mono">Rent-free flight</span> : null}
      {by !== null ? <span className="tag-court">Half to {game.players[by].name}</span> : null}
    </>
  );
}
