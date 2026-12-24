import { useMemo, useState } from 'react';
import { CAP_DIV, CAP_MULT, DIVIDEND_K, GROUPS, GROUP_IDS, MAX_LEVEL, NETWORKS, OWNABLE, SPACES, UTILITIES } from '../../engine/board';
import { demandQ, elasticityAt, surplus } from '../../engine/econ';
import {
  canBuild,
  canMortgage,
  canSell,
  cartelProfit,
  divMultFor,
  hhi,
  ownersOf,
  ownsGroup,
  plantCostFor,
  plantRefund,
  rentFor,
  repayCost,
  strategyOf,
  structureOf,
} from '../../engine/engine';
import { hasPlants } from '../../engine/tricks';
import type { GameState, GroupId, TradeOffer } from '../../engine/types';
import { tradeDelta } from '../../engine/valuation';
import { controlsSeat } from '../../net/online';
import { useGame } from '../../store/gameStore';
import { MarketChart, PayoffMatrix } from '../charts/Charts';
import { hhiLabel, money, shortScreen, signed, STRUCTURE_LABEL, times } from '../format';
import { IconClose } from '../icons';
import { Modal } from './Decisions';

const canManage = (g: GameState) => (g.phase === 'preRoll' || g.phase === 'postRoll' || g.phase === 'buy' || g.phase === 'debt') && controlsSeat(g, g.current);

export function ManagePanel() {
  const game = useGame((s) => s.game);
  const dispatch = useGame((s) => s.dispatch);
  const openPanel = useGame((s) => s.openPanel);
  const [pricing, setPricing] = useState<GroupId | null>(null);
  if (!game) return null;
  const me = game.players[game.current];
  const active = canManage(game);
  const turnPhase = (game.phase === 'preRoll' || game.phase === 'postRoll') && controlsSeat(game, game.current);
  const groups = GROUP_IDS.filter((g) => GROUPS[g].members.some((m) => game.props[m].owner === me.id));
  const others = [...NETWORKS, ...UTILITIES].filter((i) => game.props[i].owner === me.id);

  const loanButton = (i: number) =>
    game.props[i].mortgaged ? (
      <button className="btn small" disabled={!turnPhase || me.cash < repayCost(i)} onClick={() => dispatch({ type: 'UNMORTGAGE', space: i })}>
        Repay {money(repayCost(i))}
      </button>
    ) : (
      <button className="btn small ghost" disabled={!!canMortgage(game, me.id, i)} title={canMortgage(game, me.id, i) ?? ''} onClick={() => dispatch({ type: 'MORTGAGE', space: i })}>
        Borrow {signed(Math.round((SPACES[i].price ?? 0) / 2))}
      </button>
    );

  return (
    <aside className="side-panel manage" aria-label="Manage your firms">
      <header>
        <div>
          <span className="kicker">{me.name}</span>
          <h3>Your firms</h3>
        </div>
        <button className="icon-btn" onClick={() => openPanel(null)} aria-label="Close">
          <IconClose />
        </button>
      </header>
      {!active ? <p className="note">You can manage firms on your own turn.</p> : null}
      {!groups.length && !others.length ? <p className="note">You do not own any firms yet. Land on one and buy it, or win it at auction.</p> : null}
      {groups.map((g) => {
        const def = GROUPS[g];
        const st = structureOf(game, g);
        const mono = st === 'monopoly' && ownsGroup(game, me.id, g);
        const price = game.groups[g].price;
        return (
          <section key={g} className="manage-group" style={{ ['--band' as string]: def.color }}>
            <header>
              <h4>{def.name}</h4>
              <span className={`struct-badge ${st}`}>{STRUCTURE_LABEL[st]}</span>
            </header>
            <p className="note">
              HHI {hhi(game, g).toLocaleString('en-US')}, {hhiLabel(hhi(game, g)).toLowerCase()}.{' '}
              {st === 'open' ? 'While any firm is unowned, entry keeps prices at the competitive level.' : null}
            </p>
            {mono ? (
              <div className="price-row">
                <span>
                  Price {times(price)} cost{Math.abs(price - def.piM) < 0.01 ? ' (MR = MC)' : price > def.piM ? ' (above MR = MC)' : ' (below MR = MC)'}
                </span>
                <button className="btn small primary" disabled={!turnPhase} onClick={() => setPricing(g)}>
                  Set price
                </button>
              </div>
            ) : null}
            {!game.simple && st === 'oligopoly' && ownersOf(game, g).includes(me.id) ? (
              <div className="strategy">
                <div className="segmented small" role="radiogroup" aria-label={`Strategy in ${def.name}`}>
                  {(['collude', 'compete'] as const).map((s) => (
                    <label key={s} className={strategyOf(game, g, me.id) === s ? 'on' : ''}>
                      <input type="radio" name={`strat-${g}`} id={`strat-${g}-${s}`} disabled={!turnPhase} checked={strategyOf(game, g, me.id) === s} onChange={() => dispatch({ type: 'SET_STRATEGY', group: g, strategy: s })} />
                      <strong>{s === 'collude' ? 'Collude' : 'Compete'}</strong>
                    </label>
                  ))}
                </div>
                <PayoffMatrix mine={strategyOf(game, g, me.id)} theirs={ownersOf(game, g).filter((o) => o !== me.id).every((o) => strategyOf(game, g, o) === 'collude') ? 'collude' : 'compete'} profit={cartelProfit(game, g)} />
                <p className="note">Paid at your payday. Colluding raises your regulatory heat by 6 a turn.</p>
              </div>
            ) : null}
            <ul className="firm-list">
              {def.members
                .filter((m) => game.props[m].owner === me.id)
                .map((m) => {
                  const pr = game.props[m];
                  const nextRent = pr.level < MAX_LEVEL ? Math.round((SPACES[m].rent ?? 0) * price * (CAP_MULT[pr.level + 1] - CAP_MULT[pr.level])) : 0;
                  return (
                    <li key={m}>
                      <div className="firm-name">
                        <strong>{SPACES[m].name}</strong>
                        <span className="pips" aria-label={`${pr.level} plants`}>
                          {Array.from({ length: MAX_LEVEL }, (_, k) => (
                            <i key={k} className={k < pr.level ? 'on' : ''} />
                          ))}
                        </span>
                        <span className="firm-rent">{pr.mortgaged ? 'Mortgaged' : `Rent ${money(rentFor(game, m, 7))}`}</span>
                      </div>
                      <div className="firm-buttons">
                        {mono ? (
                          <button
                            className="btn small"
                            disabled={!turnPhase || !!canBuild(game, me.id, m)}
                            title={canBuild(game, me.id, m) ?? `Next plant adds about ${money(nextRent)} rent per visit`}
                            onClick={() => dispatch({ type: 'BUILD', space: m })}
                            >
                            Build {money(plantCostFor(game, me.id, def.id))}
                          </button>
                        ) : null}
                        {/* A prototype can stand in a set you do not own, so it must be sellable there too. */}
                        {mono || pr.level > 0 ? (
                          <button className="btn small ghost" disabled={!!canSell(game, me.id, m)} onClick={() => dispatch({ type: 'SELL', space: m })}>
                            Sell {signed(plantRefund(game, me.id, def.id))}
                          </button>
                        ) : null}
                        {loanButton(m)}
                      </div>
                    </li>
                  );
                })}
            </ul>
          </section>
        );
      })}
      {others.length ? (
        <section className="manage-group" style={{ ['--band' as string]: '#9aa4b5' }}>
          <header>
            <h4>Networks and utilities</h4>
          </header>
          <ul className="firm-list">
            {others.map((i) => (
              <li key={i}>
                <div className="firm-name">
                  <strong>{SPACES[i].name}</strong>
                  <span className="firm-rent">{game.props[i].mortgaged ? 'Mortgaged' : `Rent ${money(rentFor(game, i, 7))}`}</span>
                </div>
                <div className="firm-buttons">{loanButton(i)}</div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {pricing ? <PricingModal game={game} group={pricing} onClose={() => setPricing(null)} /> : null}
    </aside>
  );
}

function PricingModal({ game, group, onClose }: { game: GameState; group: GroupId; onClose: () => void }) {
  const dispatch = useGame((s) => s.dispatch);
  const def = GROUPS[group];
  const [pi, setPi] = useState(game.groups[group].price);
  const me = game.players[game.current];
  const preview: GameState = useMemo(() => {
    const s = structuredClone(game);
    s.groups[group].price = pi;
    return s;
  }, [game, group, pi]);
  const dividend = def.members.reduce((t, m) => {
    const c = SPACES[m].rent ?? 0;
    return t + c * DIVIDEND_K * (pi - 1) * demandQ(def.piMax, pi) * CAP_DIV[game.props[m].level] * divMultFor(game, group);
  }, 0);
  const dwl = def.members.reduce((t, m) => t + (SPACES[m].rent ?? 0) * DIVIDEND_K * surplus(def.piMax, pi).dwl * CAP_DIV[game.props[m].level], 0);
  const x = (pi - 1) / (def.piMax - 1);
  const heat = 20 * Math.max(0, x - 0.3);
  const el = elasticityAt(def.piMax, pi);
  return (
    <Modal title={`Set the ${def.name} price`} kicker={`${me.name} · monopoly pricing`} tone={def.color} wide onClose={onClose}>
      <MarketChart piMax={def.piMax} pi={pi} piM={def.piM} height={shortScreen() ? 140 : 250} />
      <label className="field slider-field">
        <span>
          Price: <strong>{times(pi)}</strong> marginal cost
        </span>
        <input
          id="price-slider"
          type="range"
          min={1}
          max={def.piMax}
          step={0.01}
          value={pi}
          onChange={(e) => setPi(Number(e.target.value))}
          aria-valuetext={`${pi.toFixed(2)} times cost`}
        />
        <span className="slider-marks">
          <button className="link" onClick={() => setPi(1)}>
            P = MC
          </button>
          <button className="link" onClick={() => setPi(def.piM)}>
            MR = MC ({times(def.piM)})
          </button>
          <button className="link" onClick={() => setPi(def.piMax)}>
            Choke price
          </button>
        </span>
      </label>
      <div className="econ-grid">
        <div className="econ-cell">
          <span>Rent per visit</span>
          <strong>{def.members.map((m) => money(rentFor(preview, m, 7))).join(' · ')}</strong>
          <p>What rivals pay when they land here.</p>
        </div>
        <div className="econ-cell">
          <span>Market dividend</span>
          <strong>{money(dividend)}</strong>
          <p>Economic profit per payday from the wider market; it peaks at MR = MC.</p>
        </div>
        <div className="econ-cell">
          <span>Deadweight loss</span>
          <strong className="bad">{money(dwl)}</strong>
          <p>Trades that no longer happen because the price is above cost.</p>
        </div>
        <div className="econ-cell">
          <span>Elasticity here</span>
          <strong>{Number.isFinite(el) ? el.toFixed(2) : '−∞'}</strong>
          <p>{Math.abs(el) > 1 ? 'Elastic: a price rise loses a lot of buyers.' : 'Inelastic: buyers stick around.'}</p>
        </div>
        <div className="econ-cell" hidden={!!game.simple}>
          <span>Heat per turn</span>
          <strong className={heat > 4 ? 'bad' : ''}>+{heat.toFixed(1)}</strong>
          <p>Minus 4 decay. Regulators act at 100.</p>
        </div>
      </div>
      <div className="modal-actions">
        <button className="btn" onClick={onClose}>
          Cancel
        </button>
        <button
          className="btn primary"
          onClick={() => {
            dispatch({ type: 'SET_PRICE', group, price: pi });
            onClose();
          }}
        >
          Set price at {times(pi)}
        </button>
      </div>
    </Modal>
  );
}

const tradeable = (g: GameState, player: number) =>
  OWNABLE.filter((i) => {
    if (g.props[i].owner !== player) return false;
    const grp = SPACES[i].group;
    return !grp || !hasPlants(g, player, grp);
  });

export function TradePanel() {
  const game = useGame((s) => s.game);
  const dispatch = useGame((s) => s.dispatch);
  const openPanel = useGame((s) => s.openPanel);
  const me = game?.players[game.current];
  const partners = game ? game.players.filter((p) => p.id !== game.current && !p.bankrupt) : [];
  const [to, setTo] = useState(partners[0]?.id ?? 0);
  const [give, setGive] = useState<number[]>([]);
  const [get, setGet] = useState<number[]>([]);
  const [giveCash, setGiveCash] = useState(0);
  const [getCash, setGetCash] = useState(0);
  if (!game || !me) return null;
  const them = game.players[to];
  const turnPhase = (game.phase === 'preRoll' || game.phase === 'postRoll') && controlsSeat(game, game.current);
  const offer: TradeOffer = { from: me.id, to, give: { spaces: give, cash: giveCash, legal: 0 }, get: { spaces: get, cash: getCash, legal: 0 } };
  const empty = !give.length && !get.length && !giveCash && !getCash;
  const delta = empty ? 0 : tradeDelta(game, offer, me.id);
  const toggle = (list: number[], set: (v: number[]) => void, i: number) => set(list.includes(i) ? list.filter((x) => x !== i) : [...list, i]);
  const chips = (owner: number, list: number[], set: (v: number[]) => void) => {
    const items = tradeable(game, owner);
    if (!items.length) return <p className="note">Nothing tradeable (groups with plants cannot be traded).</p>;
    return (
      <div className="chip-list">
        {items.map((i) => (
          <button key={i} className={`prop-chip ${list.includes(i) ? 'on' : ''}`} style={{ ['--band' as string]: SPACES[i].group ? GROUPS[SPACES[i].group!].color : '#9aa4b5' }} aria-pressed={list.includes(i)} onClick={() => toggle(list, set, i)}>
            {SPACES[i].name}
            {game.props[i].mortgaged ? ' (mortgaged)' : ''}
          </button>
        ))}
      </div>
    );
  };
  return (
    <aside className="side-panel trade" aria-label="Propose a trade">
      <header>
        <div>
          <span className="kicker">{me.name}</span>
          <h3>Propose a trade</h3>
        </div>
        <button className="icon-btn" onClick={() => openPanel(null)} aria-label="Close">
          <IconClose />
        </button>
      </header>
      {!turnPhase ? <p className="note">Trades are proposed on your own turn.</p> : null}
      <label className="field">
        <span>Trade with</span>
        <select
          id="trade-partner"
          value={to}
          onChange={(e) => {
            setTo(Number(e.target.value));
            setGet([]);
            setGetCash(0);
          }}
        >
          {partners.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <section className="trade-side">
        <h4>You give</h4>
        {chips(me.id, give, setGive)}
        <label className="field money-field">
          <span>Cash (you have {money(me.cash)})</span>
          <input id="trade-give-cash" type="number" inputMode="numeric" min={0} max={me.cash} step={10} value={giveCash} onChange={(e) => setGiveCash(Math.max(0, Math.min(me.cash, Math.round(Number(e.target.value) || 0))))} />
        </label>
      </section>
      <section className="trade-side">
        <h4>{them?.name ?? 'They'} gives</h4>
        {them ? chips(them.id, get, setGet) : null}
        <label className="field money-field">
          <span>Cash ({them?.name} has {money(them?.cash ?? 0)})</span>
          <input id="trade-get-cash" type="number" inputMode="numeric" min={0} max={them?.cash ?? 0} step={10} value={getCash} onChange={(e) => setGetCash(Math.max(0, Math.min(them?.cash ?? 0, Math.round(Number(e.target.value) || 0))))} />
        </label>
      </section>
      <p className={`note ${delta >= 0 ? 'good' : 'warn'}`}>{empty ? 'Pick what changes hands.' : `By your own valuation this trade is worth ${signed(delta)} to you.`}</p>
      <button
        className="btn primary"
        disabled={!turnPhase || empty}
        onClick={() => {
          if (!dispatch({ type: 'PROPOSE_TRADE', offer })) {
            setGive([]);
            setGet([]);
            setGiveCash(0);
            setGetCash(0);
            openPanel(null);
          }
        }}
      >
        Propose trade
      </button>
    </aside>
  );
}

