import { useCallback, useEffect, useRef, useState } from 'react';
import { PERSONALITIES } from '../../engine/ai';
import { GROUPS, GROUP_IDS, OWNABLE, SPACES } from '../../engine/board';
import { netWorth } from '../../engine/engine';
import { PERKS } from '../../engine/perks';
import { hasSkills, skillOf, skillWait } from '../../engine/skills';
import { handOf } from '../../engine/tricks';
import type { GameState, Player } from '../../engine/types';
import { controlsSeat, useOnline } from '../../net/online';
import { REACTIONS } from '../../net/protocol';
import { useGame } from '../../store/gameStore';
import { money, signed } from '../format';
import { Portrait } from '../Portrait';
import { SkillMark, SkillTags } from '../Skills';
import { BountyBadge } from '../TableEvents';
import { useVoice } from './floor';
import { theirs } from './theirs';
import { useAnimatedNumber } from './useAnimatedNumber';
import { useDrop } from './useDrop';

/** A name plate for everybody at the table: face, name, cash, and whose turn it is. Press one to read all about them. */
export function Players({ game }: { game: GameState }) {
  const cash = useGame((s) => s.visual.cash);
  const [open, setOpen] = useState<number | null>(null);
  const plates = useRef<(HTMLButtonElement | null)[]>([]);
  const from = useRef<HTMLElement | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const panel = useGame((s) => s.panel);
  useEffect(() => setOpen(null), [panel]);
  const box = useDrop(open !== null, close, from);
  useVoice('panel', open !== null);
  return (
    <aside className={`players of-${game.players.length}`} aria-label="Players">
      {game.players.map((p) => (
        <Plate
          key={p.id}
          game={game}
          p={p}
          cash={cash[p.id] ?? p.cash}
          open={open === p.id}
          hold={(b) => void (plates.current[p.id] = b)}
          press={() => {
            from.current = plates.current[p.id];
            setOpen(open === p.id ? null : p.id);
          }}
        />
      ))}
      {open !== null && game.players[open] ? (
        <div className="player-sheet" role="dialog" aria-label={game.players[open].name} ref={box} style={{ ['--pc' as string]: game.players[open].color, ['--at' as string]: open }}>
          <About game={game} p={game.players[open]} close={close} />
        </div>
      ) : null}
    </aside>
  );
}

function Plate({ game, p, cash, open, hold, press }: { game: GameState; p: Player; cash: number; open: boolean; hold(b: HTMLButtonElement | null): void; press(): void }) {
  const shown = useAnimatedNumber(cash);
  const active = game.current === p.id && game.phase !== 'gameOver';
  const { firms, monos } = useHoldings(p.id);
  const reaction = useOnline((s) => s.reactions.filter((r) => r.seat === p.id).at(-1));
  return (
    <button ref={hold} className={`player ${active ? 'active' : ''} ${p.bankrupt ? 'out' : ''}`} style={{ ['--pc' as string]: p.color }} aria-current={active} aria-expanded={open} aria-haspopup="dialog" onClick={press}>
      {reaction ? (
        <span key={reaction.key} className="bubble" role="status">
          {REACTIONS[reaction.id]}
        </span>
      ) : null}
      <span className="player-token">
        <Portrait kind={p.token} badge />
        {game.bounty?.player === p.id ? <BountyBadge amount={game.bounty.amount} /> : null}
        <SkillMark game={game} player={p.id} />
      </span>
      <span className="player-id">
        <strong>{p.name}</strong>
        <small>{p.bankrupt ? 'Out of the game' : `${firms} firm${firms === 1 ? '' : 's'}${monos ? `, ${monos} monopol${monos > 1 ? 'ies' : 'y'}` : ''}`}</small>
      </span>
      <span className="player-cash">
        <strong>{p.bankrupt ? 'Out' : money(shown)}</strong>
        <small>worth {money(netWorth(game, p.id))}</small>
      </span>
      <span className="player-tags">
        <Tags game={game} p={p} />
      </span>
      <CashFlash cash={cash} />
    </button>
  );
}

/** Counted as the table shows them, so a firm joins the plate when its deed lands. */
function useHoldings(player: number) {
  const owner = useGame((s) => s.visual.owner);
  return {
    firms: owner.filter((o) => o === player).length,
    monos: GROUP_IDS.filter((g) => GROUPS[g].members.every((i) => owner[i] === player)).length,
  };
}

/** Money that has just come or gone rises off the plate. */
function CashFlash({ cash }: { cash: number }) {
  const before = useRef(cash);
  const [flash, setFlash] = useState<{ key: number; by: number } | null>(null);
  useEffect(() => {
    const by = cash - before.current;
    before.current = cash;
    if (by) setFlash((f) => ({ key: (f?.key ?? 0) + 1, by }));
  }, [cash]);
  if (!flash) return null;
  return (
    <span key={flash.key} className={`cash-flash ${flash.by > 0 ? 'up' : 'down'}`} aria-hidden="true" onAnimationEnd={() => setFlash(null)}>
      {signed(flash.by)}
    </span>
  );
}

function Tags({ game, p }: { game: GameState; p: Player }) {
  if (p.bankrupt) return null;
  return (
    <>
      {p.inCourt ? <span className="tag-court">In court</span> : null}
      {p.decree ? <span className="tag-court">Consent decree {p.decree}</span> : null}
      {game.tricks?.covered[p.id] ? <span className="tag-mono">Free lunch</span> : null}
      <SkillTags game={game} player={p.id} />
    </>
  );
}

/** All there is to know about somebody: what they own, what they are good at, what they hold. */
function About({ game, p, close }: { game: GameState; p: Player; close(): void }) {
  const select = useGame((s) => s.select);
  const perk = game.perks ? PERKS[p.token] : null;
  const skill = hasSkills(game) ? skillOf(game, p.id) : null;
  const wait = skill ? skillWait(game, p.id) : 0;
  const cards = handOf(game, p.id).length;
  const heat = Math.round(p.heat);
  const say = !p.bot && controlsSeat(game, p.id) ? (text: string) => text : theirs;
  const firms = OWNABLE.filter((i) => game.props[i].owner === p.id);
  return (
    <>
      <header>
        <span className="player-token">
          <Portrait kind={p.token} badge />
        </span>
        <div>
          <strong>{p.name}</strong>
          <small>{p.bot ? PERSONALITIES[p.bot].title : 'A person'}</small>
        </div>
        <div className="about-worth">
          <strong>{money(p.cash)}</strong>
          <small>worth {money(netWorth(game, p.id))}</small>
        </div>
      </header>
      <div className="player-tags">
        <Tags game={game} p={p} />
        {cards ? <span>{cards} trick{cards > 1 ? 's' : ''} up the sleeve</span> : null}
        {p.legal ? <span>Legal team ×{p.legal}</span> : null}
        {game.simple || p.bankrupt ? null : <span className={heat >= 70 ? 'tag-court' : ''}>Heat {heat} of 100</span>}
      </div>
      {firms.length ? (
        <div className="about-firms">
          {firms.map((i) => (
            <button
              key={i}
              style={{ ['--band' as string]: SPACES[i].group ? GROUPS[SPACES[i].group!].color : '#a99a86' }}
              onClick={() => {
                close();
                select(i);
              }}
            >
              {SPACES[i].name}
              {game.props[i].level ? <b aria-label={`${game.props[i].level} plants`}>+{game.props[i].level}</b> : null}
            </button>
          ))}
        </div>
      ) : (
        <p>No firms{p.bankrupt ? ' left' : ' yet'}.</p>
      )}
      {perk ? (
        <p>
          <b>{perk.name}.</b> {say(perk.text)}
        </p>
      ) : null}
      {skill ? (
        <p>
          <b>{skill.name}</b> <em>{wait ? `(back in ${wait} round${wait > 1 ? 's' : ''})` : '(ready)'}</em>. {say(skill.text)}
        </p>
      ) : null}
      <button className="btn small" onClick={close}>
        Close
      </button>
    </>
  );
}
