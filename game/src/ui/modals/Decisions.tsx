import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { coverPlan } from '../../engine/ai';
import { GROUPS, MIN_BID, NETWORKS, OWNABLE, SPACES } from '../../engine/board';
import { cardById } from '../../engine/cards';
import { CONCEPTS } from '../../engine/concepts';
import { canMortgage, canSell, plantRefund, rentFor } from '../../engine/engine';
import { priceOf } from '../../engine/wheel';
import { Changed } from '../TableEvents';
import type { GameState, Player, TradeOffer } from '../../engine/types';
import { tradeDelta, valueOf } from '../../engine/valuation';
import { controlsSeat, useOnline } from '../../net/online';
import { sheetView } from '../../store/faceoff';
import { actorOf, isBusy, useGame } from '../../store/gameStore';
import { ShiftChart } from '../charts/Charts';
import { DeedCard } from '../DeedCard';
import { Portrait } from '../Portrait';
import { money, signed } from '../format';
import { GameOver } from './Panels';

export function Modal({ title, kicker, children, wide, onClose, tone, sheet, aside }: { title: string; kicker?: string; children: ReactNode; wide?: boolean; onClose?: () => void; tone?: string; sheet?: boolean; /** A picture beside the words. */ aside?: ReactNode }) {
  const id = useId();
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const pick = (q: string) => ref.current?.querySelector<HTMLElement>(q);
    (pick('[data-autofocus]') ?? pick('button.primary:not([disabled])') ?? pick('input, button:not([disabled])'))?.focus({ preventScroll: true });
  }, []);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!sheet || !el) return;
    const measure = () => (sheetView.top = 1 - (el.offsetHeight + 14) / Math.max(1, window.innerHeight));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      watch.disconnect();
      window.removeEventListener('resize', measure);
      sheetView.top = 1;
    };
  }, [sheet]);
  useEffect(() => {
    if (!onClose) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className={`modal-backdrop ${sheet ? 'sheet' : ''}`}>
      <section ref={ref} className={`modal ${wide ? 'wide' : ''} ${aside ? 'pictured' : ''}`} role="dialog" aria-modal="true" aria-labelledby={id} style={tone ? { ['--tone' as string]: tone } : undefined}>
        {aside ? <div className="modal-aside">{aside}</div> : null}
        {kicker ? <span className="kicker">{kicker}</span> : null}
        <h2 id={id}>{title}</h2>
        {children}
      </section>
    </div>
  );
}

/** A player's face in their own colour, with their name under it. */
function Face({ p, children }: { p: Player; children?: ReactNode }) {
  return (
    <span className="face" style={{ ['--pc' as string]: p.color }}>
      <Portrait kind={p.token} badge />
      <span className="face-name">{children ?? p.name}</span>
    </span>
  );
}

/** With more than one person at the device, sealed choices wait behind a hand-over screen. */
function PassGate({ game, player, children }: { game: GameState; player: number; children: ReactNode }) {
  const humans = game.players.filter((p, k) => !p.bankrupt && controlsSeat(game, k)).length;
  const [shownFor, setShownFor] = useState<number | null>(null);
  // Online, every player decides on their own screen: no hand-over needed.
  if (humans < 2 || shownFor === player || useOnline.getState().role !== 'local') return <>{children}</>;
  const p = game.players[player];
  return (
    <Modal title={`Pass the device to ${p.name}`} kicker="Private decision" tone={p.color}>
      <p>{p.name} has a private choice to make. Everyone else, look away.</p>
      <div className="modal-actions">
        <button className="btn primary big" onClick={() => setShownFor(player)}>
          I am {p.name}
        </button>
      </div>
    </Modal>
  );
}

export function Decisions() {
  const game = useGame((s) => s.game);
  const busy = useGame((s) => isBusy(s));
  if (!game || busy) return null;
  if (game.phase === 'gameOver') return <GameOver game={game} />;
  const p = game.pending;
  const actor = actorOf(game);
  const human = controlsSeat(game, actor);
  if (game.phase === 'card' && p?.kind === 'card') return <CardModal game={game} interactive={human} />;
  if (!human) return null;
  if (game.phase === 'buy' && p?.kind === 'buy') return <BuyModal game={game} space={p.space} />;
  if (game.phase === 'auction' && p?.kind === 'auction')
    return (
      <PassGate game={game} player={actor}>
        <AuctionModal key={actor} game={game} space={p.space} bidder={actor} />
      </PassGate>
    );
  if (game.phase === 'debt' && p?.kind === 'debt') return <DebtModal game={game} />;
  if (game.phase === 'duel' && p?.kind === 'duel') return <DuelModal game={game} />;
  if (game.phase === 'trade' && p?.kind === 'trade')
    return (
      <PassGate game={game} player={p.offer.to}>
        <TradeResponse game={game} offer={p.offer} />
      </PassGate>
    );
  return null;
}

function valueReason(game: GameState, player: number, i: number): string {
  const sp = SPACES[i];
  if (sp.kind === 'network') {
    const n = NETWORKS.filter((k) => game.props[k].owner === player).length;
    return n ? `You already run ${n} network${n > 1 ? 's' : ''}: network effects double the rent with each one.` : 'Networks get more valuable the more of them you own.';
  }
  if (sp.kind === 'utility') return 'A regulated natural monopoly: steady but capped returns.';
  const g = GROUPS[sp.group!];
  const others = g.members.filter((m) => m !== i);
  const mine = others.filter((m) => game.props[m].owner === player).length;
  if (mine === others.length) return `This completes ${g.name}: a monopoly, with pricing power and the right to build.`;
  const rivals = new Set(others.map((m) => game.props[m].owner).filter((o) => o !== null && o !== player));
  if (rivals.size === 1 && others.every((m) => game.props[m].owner !== null && game.props[m].owner !== player)) {
    return `Blocking value: ${game.players[[...rivals][0]!].name} owns the rest of ${g.name}.`;
  }
  if (mine) return `You would own ${mine + 1} of ${g.members.length} in ${g.name}.`;
  return `Open market: rent stays at the competitive price until someone controls ${g.name}.`;
}

function BuyModal({ game, space }: { game: GameState; space: number }) {
  const dispatch = useGame((s) => s.dispatch);
  const openPanel = useGame((s) => s.openPanel);
  const me = game.players[game.current];
  const sp = SPACES[space];
  const price = priceOf(game, space);
  const list = sp.price ?? 0;
  const value = valueOf(game, me.id, space);
  const after: GameState = structuredClone(game);
  after.props[space].owner = me.id;
  const rent = rentFor(after, space, 7);
  const visits = rent > 0 ? Math.ceil(price / rent) : 0;
  const g = sp.group ? GROUPS[sp.group] : null;
  const short = me.cash < price;
  return (
    <Modal sheet wide title={`Buy ${sp.name} for ${money(price)}?`} kicker={`${g ? g.name : sp.kind === 'network' ? 'Network' : 'Utility'}${price < list ? ' · clearance sale' : ''}`} tone={g?.color ?? '#9aa4b5'} aside={<DeedCard space={space} />}>
      <div className="econ-grid">
        <div className="econ-cell">
          <span>Worth to you</span>
          <strong className={value >= price ? 'good' : ''}>{money(value)}</strong>
          <p>{valueReason(game, me.id, space)}</p>
        </div>
        <div className="econ-cell">
          <span>Opportunity cost</span>
          <strong>
            <Changed was={list} now={price} />
          </strong>
          <p>Cash you can no longer spend on anything else. You would keep {money(Math.max(0, me.cash - price))}.</p>
        </div>
        <div className="econ-cell">
          <span>Payback</span>
          <strong>{visits ? `${visits} visits` : '—'}</strong>
          <p>
            At <Changed was={rentFor({ ...after, wheel: null, dynamic: false }, space, 7)} now={rent} /> a visit today. Plants and a monopoly shorten this a lot.
          </p>
        </div>
      </div>
      <div className="modal-actions">
        <button className="btn" data-hotkey="a" onClick={() => dispatch({ type: 'DECLINE' })}>
          Auction it instead <kbd>A</kbd>
        </button>
        <button className="btn primary" data-hotkey="b" disabled={short} onClick={() => dispatch({ type: 'BUY' })}>
          Buy for {money(price)} <kbd>B</kbd>
        </button>
      </div>
      {short ? (
        <p className="note warn">
          You are {money(price - me.cash)} short.{' '}
          <button className="link" onClick={() => openPanel('manage')}>
            Borrow against a property
          </button>{' '}
          or let it go to auction.
        </p>
      ) : null}
    </Modal>
  );
}

function AuctionModal({ game, space, bidder }: { game: GameState; space: number; bidder: number }) {
  const dispatch = useGame((s) => s.dispatch);
  const me = game.players[bidder];
  const value = valueOf(game, bidder, space);
  const [bid, setBid] = useState(Math.min(me.cash, Math.max(MIN_BID, Math.round(value / 10) * 10)));
  const sp = SPACES[space];
  const g = sp.group ? GROUPS[sp.group] : null;
  const p = game.pending?.kind === 'auction' ? game.pending : null;
  const done = p ? Object.keys(p.bids).length : 0;
  const clamp = (v: number) => Math.max(0, Math.min(me.cash, Math.round(v)));
  const valid = bid === 0 || (bid >= MIN_BID && bid <= me.cash);
  return (
    <Modal sheet wide title={`Sealed bid: ${sp.name}`} kicker={`${me.name === 'You' ? 'Your bid' : `${me.name} bids`} · ${done} of ${p?.bidders.length ?? 0} in`} tone={g?.color ?? me.color} aside={<DeedCard space={space} />}>
      <p>
        One secret bid each. The highest wins but pays only the <strong>second-highest bid</strong>, so bid exactly what it is worth to you.
      </p>
      <ul className="bidders" aria-label="Who has bid">
        {p?.bidders.map((b) => (
          <li key={b} className={p.bids[b] !== undefined ? 'in' : ''} style={{ ['--pc' as string]: game.players[b].color }}>
            <Portrait kind={game.players[b].token} />
            <span>{p.bids[b] !== undefined ? 'Bid sealed' : b === bidder ? 'Your bid' : 'Thinking'}</span>
          </li>
        ))}
      </ul>
      <dl className="bid-facts">
        <div>
          <dt>Worth to you</dt>
          <dd className="good">{money(value)}</dd>
        </div>
        <div>
          <dt>List price</dt>
          <dd>{money(sp.price ?? 0)}</dd>
        </div>
        <div>
          <dt>Your cash</dt>
          <dd>{money(me.cash)}</dd>
        </div>
        <p>{valueReason(game, bidder, space)}</p>
      </dl>
      <div className="bid-row">
        <button className="btn small" onClick={() => setBid((b) => clamp(b - 10))} aria-label="Bid $10 less">
          −10
        </button>
        <label className="field money-field">
          <span>Your bid (from {money(MIN_BID)})</span>
          <input
            id="auction-bid"
            type="number"
            inputMode="numeric"
            min={0}
            max={me.cash}
            step={5}
            value={bid}
            onChange={(e) => setBid(clamp(Number(e.target.value) || 0))}
          />
        </label>
        <button className="btn small" onClick={() => setBid((b) => clamp(b + 10))} aria-label="Bid $10 more">
          +10
        </button>
        <button className="btn small" onClick={() => setBid((b) => clamp(b + 50))} aria-label="Bid $50 more">
          +50
        </button>
        <button className="btn small" onClick={() => setBid(clamp(value))}>
          Bid my value
        </button>
      </div>
      <div className="modal-actions">
        <button className="btn" onClick={() => dispatch({ type: 'BID', player: bidder, amount: 0 })}>
          Pass
        </button>
        <button className="btn primary" disabled={!valid} onClick={() => dispatch({ type: 'BID', player: bidder, amount: bid })}>
          Seal bid of {money(bid)}
        </button>
      </div>
    </Modal>
  );
}

function CardModal({ game, interactive }: { game: GameState; interactive: boolean }) {
  const dispatch = useGame((s) => s.dispatch);
  const openPanel = useGame((s) => s.openPanel);
  const p = game.pending;
  if (p?.kind !== 'card') return null;
  const card = cardById(p.card);
  const me = game.players[game.current];
  const concept = CONCEPTS[card.concept];
  const shock = card.deck === 'shock';
  return (
    <Modal title={card.title} kicker={`${shock ? 'Market Shock' : 'Policy Desk'} · drawn by ${me.name}`} tone={shock ? '#e2513a' : '#3157c9'}>
      <div className="card-face">
        <p className="card-text">{card.text}</p>
        {card.graph !== 'none' ? <ShiftChart kind={card.graph} height={190} /> : null}
        {concept ? (
          <button className="concept-chip" onClick={() => openPanel('codex', card.concept)}>
            Concept: {concept.title}
          </button>
        ) : null}
      </div>
      <div className="modal-actions">
        {interactive ? (
          <button className="btn primary" data-hotkey="space" onClick={() => dispatch({ type: 'ACK_CARD' })}>
            Apply card
          </button>
        ) : (
          <span className="note">{me.name} is reading the card…</span>
        )}
      </div>
    </Modal>
  );
}

function DebtModal({ game }: { game: GameState }) {
  const dispatch = useGame((s) => s.dispatch);
  const [confirm, setConfirm] = useState(false);
  const plan = useMemo(() => coverPlan(game), [game]);
  const p = game.pending;
  if (p?.kind !== 'debt') return null;
  const me = game.players[game.current];
  const to = typeof p.to === 'number' ? game.players[p.to].name : p.to === 'fund' ? 'the Public Fund' : 'the bank';
  const mine = OWNABLE.filter((i) => game.props[i].owner === me.id);
  const sellable = mine.filter((i) => !canSell(game, me.id, i));
  const borrowable = mine.filter((i) => !canMortgage(game, me.id, i));
  const short = Math.max(0, p.amount - me.cash);
  const raise = () => plan?.forEach((a) => dispatch(a));
  return (
    <Modal sheet title={`You owe ${money(p.amount)} to ${to}`} kicker={p.reason} tone="#ff6b57" wide aside={typeof p.to === 'number' ? <Face p={game.players[p.to]}>{game.players[p.to].name} is waiting</Face> : undefined}>
      <p>
        Cash {money(me.cash)}. {short ? (plan ? `You are ${money(short)} short: sell plants or borrow against firms, or let us pick the least painful.` : `You are ${money(short)} short, and everything you own would not cover it.`) : 'You can pay now.'}
      </p>
      {sellable.length || borrowable.length ? (
        <ul className="asset-list">
          {sellable.map((i) => (
            <li key={`s${i}`}>
              <span>
                Plant at {SPACES[i].name} (level {game.props[i].level})
              </span>
              <button className="btn small" onClick={() => dispatch({ type: 'SELL', space: i })}>
                Sell {signed(plantRefund(game, me.id, SPACES[i].group!))}
              </button>
            </li>
          ))}
          {borrowable.map((i) => (
            <li key={`m${i}`}>
              <span>{SPACES[i].name}</span>
              <button className="btn small" onClick={() => dispatch({ type: 'MORTGAGE', space: i })}>
                Borrow {signed(Math.round((SPACES[i].price ?? 0) / 2))}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="note">Nothing left to sell or borrow against.</p>
      )}
      <div className="modal-actions">
        {confirm ? (
          <button className="btn danger" onClick={() => dispatch({ type: 'BANKRUPT' })}>
            Confirm bankruptcy
          </button>
        ) : (
          <button className="btn danger ghost" onClick={() => setConfirm(true)}>
            Declare bankruptcy
          </button>
        )}
        {short && plan ? (
          <button className="btn primary" data-autofocus onClick={raise}>
            Raise {money(short)} for me
          </button>
        ) : null}
        <button className={`btn ${short ? '' : 'primary'}`} disabled={!!short} onClick={() => dispatch({ type: 'PAY_DEBT' })}>
          Pay {money(p.amount)}
        </button>
      </div>
    </Modal>
  );
}

const DUEL_ODDS = { win: '42%', tie: '17%', lose: '42%' };

function DuelModal({ game }: { game: GameState }) {
  const dispatch = useGame((s) => s.dispatch);
  const p = game.pending;
  const me = game.players[game.current];

  // D gambles. Enter pays, also when no button has the focus.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || useGame.getState().panel) return;
      const on = (e.target as HTMLElement | null)?.tagName;
      if (on === 'INPUT' || on === 'SELECT' || on === 'TEXTAREA') return;
      if (e.key === 'd' || e.key === 'D') dispatch({ type: 'DUEL', accept: true });
      else if (e.key === 'Enter' && on !== 'BUTTON') dispatch({ type: 'DUEL', accept: false });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch]);

  if (p?.kind !== 'duel') return null;
  const owner = game.players[p.owner];
  return (
    <Modal sheet title={`You owe ${owner.name} ${money(p.rent)}`} kicker={`${me.name} at ${SPACES[p.space].name}`} tone={owner.color}>
      <div className="versus" aria-hidden>
        <Face p={me} />
        <b>vs</b>
        <Face p={owner} />
      </div>
      <p>Pay up, or roll one die each. On average you pay the same: only the risk changes.</p>
      <ul className="odds" aria-label="If you roll">
        <li className="win" style={{ flexGrow: 15 }}>
          <b>{DUEL_ODDS.win}</b>
          <span>Roll higher: pay nothing</span>
        </li>
        <li className="tie" style={{ flexGrow: 6 }}>
          <b>{DUEL_ODDS.tie}</b>
          <span>Equal: {money(p.rent)}</span>
        </li>
        <li className="lose" style={{ flexGrow: 15 }}>
          <b>{DUEL_ODDS.lose}</b>
          <span>Lower: pay {money(p.rent * 2)}</span>
        </li>
      </ul>
      {me.cash < p.rent * 2 ? <p className="note warn">You have {money(me.cash)} in cash{me.cash < p.rent ? ', less than the rent.' : ', less than double the rent.'}</p> : null}
      <div className="modal-actions te-duel-buttons">
        <button className="btn primary big" data-autofocus onClick={() => dispatch({ type: 'DUEL', accept: false })}>
          Pay {money(p.rent)} <kbd>Enter</kbd>
        </button>
        <button className="btn big" onClick={() => dispatch({ type: 'DUEL', accept: true })}>
          Double or nothing <kbd>D</kbd>
        </button>
      </div>
    </Modal>
  );
}

function sideText(side: TradeOffer['give']): string {
  const parts = side.spaces.map((i) => SPACES[i].name);
  if (side.cash) parts.push(money(side.cash));
  if (side.legal) parts.push(`${side.legal} Legal Team card${side.legal > 1 ? 's' : ''}`);
  return parts.join(', ') || 'nothing';
}

function TradeResponse({ game, offer }: { game: GameState; offer: TradeOffer }) {
  const dispatch = useGame((s) => s.dispatch);
  const from = game.players[offer.from];
  const me = game.players[offer.to];
  const delta = tradeDelta(game, offer, me.id);
  return (
    <Modal sheet title={`${from.name} offers a trade`} kicker={`For ${me.name}`} tone={from.color}>
      <div className="trade-summary faced">
        <div>
          <Face p={from}>{from.name} gives</Face>
          <strong>{sideText(offer.give)}</strong>
        </div>
        <div>
          <Face p={me}>You give</Face>
          <strong>{sideText(offer.get)}</strong>
        </div>
      </div>
      <p className={`note ${delta >= 0 ? 'good' : 'warn'}`}>
        By your own valuation this trade is worth {signed(delta)} to you. Check what it does for {from.name} too.
      </p>
      <div className="modal-actions">
        <button className="btn" data-autofocus onClick={() => dispatch({ type: 'RESPOND_TRADE', accept: false })}>
          Decline
        </button>
        <button className="btn primary" onClick={() => dispatch({ type: 'RESPOND_TRADE', accept: true })}>
          Accept
        </button>
      </div>
    </Modal>
  );
}

