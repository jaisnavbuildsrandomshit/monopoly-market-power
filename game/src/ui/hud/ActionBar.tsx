import { useEffect } from 'react';
import { BAIL, GROUPS, SPACES } from '../../engine/board';
import { contractProgress, expansionFor } from '../../engine/engine';
import type { GameState } from '../../engine/types';
import { controlsSeat, useOnline } from '../../net/online';
import { actorOf, everybodyOut, isBusy, useGame } from '../../store/gameStore';
import { money } from '../format';
import { agree } from '../grammar';
import { IconBuild, IconDice, IconFast, IconNext, IconScales, IconTrade } from '../icons';
import { Portrait } from '../Portrait';
import { skillLine, Sleeve } from '../Skills';
import { StandoffNote, toChoose } from '../Standoff';
import { trickLine } from '../Tricks';
import { Road } from './Road';

function statusOf(game: GameState, ev: ReturnType<typeof useGame.getState>['playing']): string {
  const e = ev?.event;
  const name = (id: number) => game.players[id]?.name ?? '';
  if (!e) return '';
  switch (e.t) {
    case 'dice':
      return `${name(e.player)} rolled ${e.d[0]} + ${e.d[1]}${e.d[0] === e.d[1] ? ', doubles' : ''}`;
    case 'move':
      return `${name(e.player)} heads to ${SPACES[e.path[e.path.length - 1]].name}`;
    case 'pay':
      return e.reason;
    case 'buy':
      return `${name(e.player)} bought ${SPACES[e.space].name}`;
    case 'deal':
      return `${name(e.player)} is dealt ${SPACES[e.space].name}, worth ${money(SPACES[e.space].price ?? 0)}`;
    case 'build':
      return `Plant ${e.level} rises at ${SPACES[e.space].name}`;
    case 'monopoly':
      return `${name(e.player)} controls ${GROUPS[e.group].name}`;
    case 'court':
      return `${name(e.player)} is under antitrust review`;
    case 'wheel':
      return 'The Market Wheel';
    case 'trick':
      return trickLine(e, name);
    case 'skill':
      return skillLine(e, name);
    case 'lunch':
      return `${e.flight ? 'Second flight' : 'Free lunch'}: ${name(e.player)} saves ${money(e.saved)}`;
    case 'finale':
      return 'The last round: rents are doubled';
    case 'standoff':
      return 'The bell rings: a standoff';
    case 'reveal':
      return 'Cards on the table';
    case 'bounty':
      return e.claimedBy !== null ? `${name(e.claimedBy)} claims the bounty` : e.grown ? `The bounty on ${name(e.player)} grows to ${money(e.amount)}` : `A bounty on ${name(e.player)}`;
    case 'auction':
      return e.winner === null ? `Nobody wanted ${SPACES[e.space].name}` : `${name(e.winner)} wins ${SPACES[e.space].name} for ${money(e.price)}`;
    case 'antitrust':
      return `${name(e.player)} is fined ${money(e.fine)}`;
    case 'park':
      return `The Public Fund pays everybody ${money(e.each)}`;
    case 'bankrupt':
      return `${name(e.player)} is bankrupt`;
    case 'payday':
      return `Payday for ${name(e.player)}: ${e.net >= 0 ? '+' : '−'}${money(Math.abs(e.net))}`;
    default:
      return '';
  }
}

/** Tells the styles what stands along the bottom right now and how high it is, so that subtitles go right above it. */
function useBar(kind: 'status' | 'turn' | 'road') {
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.bar = kind;
    const bar = document.querySelector<HTMLElement>('.actionbar');
    if (!bar) return;
    const measure = () => root.style.setProperty('--bar-h', `${bar.offsetHeight}px`);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(bar);
    return () => watch.disconnect();
  }, [kind]);
}

/** Hurries the table along until a person has to act. Only where nobody else is watching at their own pace. */
function SpeedUp() {
  const rush = useGame((s) => s.rush);
  const setRush = useGame((s) => s.setRush);
  const local = useOnline((s) => s.role === 'local');
  if (!local) return null;
  return (
    <button className={`btn speedup ${rush ? 'on' : ''}`} aria-pressed={rush} title="Speed up until it is your turn (Space)" onClick={() => setRush(!rush)}>
      <IconFast size={16} /> {rush ? 'Fast' : 'Speed up'}
    </button>
  );
}

export function ActionBar({ game }: { game: GameState }) {
  const busy = useGame((s) => isBusy(s));
  const playing = useGame((s) => s.playing);
  const seating = useGame((s) => !s.playing && s.queue[0]?.t === 'deal');
  const finish = useGame((s) => s.finish);
  const local = useOnline((s) => s.role === 'local');
  const dispatch = useGame((s) => s.dispatch);
  const openPanel = useGame((s) => s.openPanel);
  const mine = !busy && game.current === actorOf(game) && controlsSeat(game, game.current);
  useBar(!mine ? 'status' : game.phase === 'preRoll' && !game.players[game.current].inCourt ? 'road' : 'turn');
  if (game.phase === 'gameOver') return null;
  if (local && everybodyOut(game) && playing?.event.t !== 'bankrupt') {
    return (
      <div className="actionbar status out">
        <span>{game.players.filter((p) => !p.bot).length > 1 ? 'Everybody here is out.' : 'You are out.'} The others play on.</span>
        <button className="btn primary" onClick={finish}>
          See who wins <IconNext />
        </button>
      </div>
    );
  }
  const actor = actorOf(game);
  const who = game.players[actor];
  const me = game.players[game.current];

  if (busy) {
    // The winner's moment has the screen to itself.
    if (playing?.event.t === 'gameOver') return null;
    const text = seating ? 'Everybody is taking a seat…' : agree(statusOf(game, playing));
    return (
      <div className="actionbar status">
        <Sleeve game={game} />
        {text ? <span>{text}</span> : <span className="dots" aria-label="Playing" />}
        {seating ? null : <SpeedUp />}
      </div>
    );
  }
  // The sheet has the floor while you choose; then it is up to the others.
  if (game.pending?.kind === 'standoff') return toChoose(game) === null ? <StandoffNote game={game} /> : null;
  if (!controlsSeat(game, actor)) {
    return (
      <div className="actionbar status">
        <Sleeve game={game} />
        <span className="thinking" style={{ ['--pc' as string]: who.color }}>
          <Portrait kind={who.token} /> {who.bot ? `${who.name} is thinking` : `Waiting for ${who.name}`}
          <span className="dots" />
        </span>
        <SpeedUp />
      </div>
    );
  }
  if (actor !== game.current) return null;

  if (game.phase === 'preRoll' && me.inCourt) {
    return (
      <div className="actionbar court">
        <div className="bar-main">
          <Sleeve game={game} />
          <div className="bar-note">
            <IconScales size={18} /> In court. Roll doubles to walk free, or settle. Try {me.courtTries + 1} of 3.
          </div>
          <div className="bar-buttons">
            <button className="btn" disabled={me.cash < BAIL} onClick={() => dispatch({ type: 'PAY_BAIL' })}>
              Settle for {money(BAIL)}
            </button>
            {me.legal ? (
              <button className="btn" onClick={() => dispatch({ type: 'USE_LEGAL' })}>
                Call your lawyers
              </button>
            ) : null}
            <button className="btn primary" data-hotkey="space" onClick={() => dispatch({ type: 'ROLL' })}>
              <IconDice /> Try doubles
            </button>
          </div>
        </div>
      </div>
    );
  }
  if (game.phase === 'preRoll' || game.phase === 'postRoll') {
    const roll = game.phase === 'preRoll';
    const expansion = expansionFor(game);
    const industries = contractProgress(game, me.id);
    return (
      <div className="actionbar turn">
        <div className="bar-main">
          <Sleeve game={game} />
          {industries !== null ? (
            <div className="bar-note" title="Own working firms in three industries when the round ends and the city pays you $60.">
              City contract, $60: {industries >= 3 ? 'yours when the round ends' : `${industries} of 3 industries`}
            </div>
          ) : null}
          <div className="bar-buttons">
            <button className="btn" onClick={() => openPanel('manage')}>
              <IconBuild /> Manage
            </button>
            <button className="btn" onClick={() => openPanel('trade')}>
              <IconTrade /> Trade
            </button>
            {roll ? (
              <button className="btn primary" data-hotkey="space" onClick={() => dispatch({ type: 'ROLL' })}>
                <IconDice /> {game.extraRoll ? 'Roll again' : 'Roll dice'}
              </button>
            ) : (
              <button className="btn primary" data-hotkey="space" onClick={() => dispatch({ type: 'END_TURN' })}>
                End turn <IconNext />
              </button>
            )}
          </div>
        </div>
        {expansion ? (
          <button
            className="btn charter"
            disabled={me.cash < expansion.price}
            title="One expansion in rounds 2 to 4. Buy before a rival takes it."
            onClick={() => dispatch({ type: 'EXPAND' })}
          >
            <IconBuild /> {expansion.completes ? 'Complete' : 'Expand'}: {SPACES[expansion.space].name}, {money(expansion.price)}
          </button>
        ) : null}
        {roll ? <Road game={game} /> : null}
      </div>
    );
  }
  return null;
}
