import { useEffect, useRef, useState } from 'react';
import { PERSONALITIES } from '../engine/ai';
import { BAIL, GROUPS, GROUP_IDS, NETWORK_RENT, SPACES, UTILITY_MULT, WAGE } from '../engine/board';
import { CONCEPTS } from '../engine/concepts';
import { elasticityAt } from '../engine/econ';
import { contractProgress, expansionFor, effectivePi, hhi, netWorth, plantCostFor, rentFor, structureOf } from '../engine/engine';
import { FINALE_MULT, isFinale, priceOf, wheelWageMult } from '../engine/wheel';
import { PERKS } from '../engine/perks';
import type { GameState, Player } from '../engine/types';
import { controlsSeat, useOnline } from '../net/online';
import { REACTIONS } from '../net/protocol';
import { SocialButton, SocialOverlay, SocialWheel } from './SocialWheel';
import { actorOf, everybodyOut, isBusy, useGame } from '../store/gameStore';
import { moodOf } from '../engine/mood';
import { BountyBadge, Changed, TableEventBanner, WheelChip } from './TableEvents';
import { handOf } from '../engine/tricks';
import { trickLine } from './Tricks';
import { skillLine, SkillMark, SkillTags, Sleeve } from './Skills';
import { hasSkills, skillOf } from '../engine/skills';
import { MarketChart } from './charts/Charts';
import { hhiLabel, money, STRUCTURE_LABEL, times } from './format';
import { agree } from './grammar';
import { IconBook, IconClose, IconDice, IconEye, IconFast, IconGear, IconLog, IconNext, IconOverhead, IconScales, IconTarget, IconTrade, IconTrendDown, IconTrendUp, IconBuild, IconVault } from './icons';
import { Portrait } from './Portrait';

export function useAnimatedNumber(value: number, ms = 600): number {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  const start = useRef(0);
  const target = useRef(value);
  useEffect(() => {
    from.current = shown;
    target.current = value;
    start.current = performance.now();
    let raf = 0;
    const step = () => {
      const t = Math.min(1, (performance.now() - start.current) / ms);
      const e = 1 - (1 - t) ** 3;
      setShown(Math.round(from.current + (target.current - from.current) * e));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, ms]);
  return shown;
}

export function Hud() {
  const game = useGame((s) => s.game);
  if (!game) return null;
  return (
    <div className="hud">
      <TopBar game={game} />
      <Players game={game} />
      <ActionBar game={game} />
      <TilePanel game={game} />
      <SocialWheel />
      <SocialOverlay />
      <TableEventBanner />
    </div>
  );
}

function TopBar({ game }: { game: GameState }) {
  const openPanel = useGame((s) => s.openPanel);
  const panel = useGame((s) => s.panel);
  const view = useGame((s) => s.settings.view);
  const updateSettings = useGame((s) => s.updateSettings);
  const fund = useAnimatedNumber(useGame((s) => s.visual.fund));
  const mood = moodOf(game);
  const bull = mood >= 0.6;
  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark">Market Power</span>
        {isFinale(game) ? (
          <span className="round finale" title="Every rent is doubled until the game ends">
            Last round · rents ×{FINALE_MULT}
          </span>
        ) : (
          <span className="round">
            Round {Math.min(game.round, game.maxRounds ?? game.round)}
            {game.maxRounds ? ` of ${game.maxRounds}` : ''}
          </span>
        )}
      </div>
      <div className="top-stats">
        <span className={`pill ${bull ? 'bull' : 'bear'}`} title="Market mood follows the active shocks">
          {bull ? <IconTrendUp size={16} /> : <IconTrendDown size={16} />}
          {bull ? 'Bull market' : 'Bear market'}
        </span>
        <span className="pill fund" title="Taxes and fines collect here; Public Park pays it to everyone">
          <IconVault size={16} /> Public Fund {money(fund)}
        </span>
        <WheelChip game={game} />
      </div>
      <nav className="top-actions" aria-label="Game menu">
        <OnlineControls />
        <SocialButton />
        <button
          className="icon-btn"
          onClick={() => updateSettings({ view: view === 'top' ? 'fpv' : 'top' })}
          aria-label={view === 'top' ? 'Sit down at your seat' : 'Stand over the table'}
          title={view === 'top' ? 'Sit down at your seat (V)' : 'Stand over the table (V)'}
        >
          {view === 'top' ? <IconEye /> : <IconOverhead />}
        </button>
        <button className="icon-btn" onClick={() => window.dispatchEvent(new Event('mp:recenter'))} aria-label="Look back at the board" title="Look back at the board (R)">
          <IconTarget />
        </button>
        <button className={`icon-btn ${panel === 'codex' ? 'on' : ''}`} onClick={() => openPanel(panel === 'codex' ? null : 'codex')} aria-label="Econ codex" title="Econ codex (C)">
          <IconBook />
          <span className="badge">{game.concepts.length}</span>
        </button>
        <button className={`icon-btn ${panel === 'log' ? 'on' : ''}`} onClick={() => openPanel(panel === 'log' ? null : 'log')} aria-label="Game log" title="Game log">
          <IconLog />
        </button>
        <button className={`icon-btn ${panel === 'settings' ? 'on' : ''}`} onClick={() => openPanel(panel === 'settings' ? null : 'settings')} aria-label="Settings" title="Settings">
          <IconGear />
        </button>
      </nav>
    </header>
  );
}

function Players({ game }: { game: GameState }) {
  const cash = useGame((s) => s.visual.cash);
  return (
    <aside className="players" aria-label="Players">
      {game.players.map((p) => (
        <PlayerCard key={p.id} game={game} p={p} cash={cash[p.id] ?? p.cash} />
      ))}
    </aside>
  );
}

function PlayerCard({ game, p, cash }: { game: GameState; p: Player; cash: number }) {
  const shown = useAnimatedNumber(cash);
  const active = game.current === p.id && game.phase !== 'gameOver';
  // Counted as the table shows them, so a firm joins the card when its deed lands.
  const owner = useGame((s) => s.visual.owner);
  const firms = owner.filter((o) => o === p.id).length;
  const monos = GROUP_IDS.filter((g) => GROUPS[g].members.every((i) => owner[i] === p.id)).length;
  const worth = netWorth(game, p.id);
  const heat = Math.round(p.heat);
  const reaction = useOnline((s) => s.reactions.filter((r) => r.seat === p.id).at(-1));
  const perk = game.perks ? PERKS[p.token] : null;
  return (
    <article className={`player ${active ? 'active' : ''} ${p.bankrupt ? 'out' : ''}`} style={{ ['--pc' as string]: p.color }} aria-current={active} title={perk ? `${perk.name}: ${perk.text}${hasSkills(game) ? ` ${skillOf(game, p.id).name}: ${skillOf(game, p.id).text}` : ''}` : undefined}>
      {reaction ? (
        <span key={reaction.key} className="bubble" role="status">
          {REACTIONS[reaction.id]}
        </span>
      ) : null}
      <div className="player-top">
        <span className="player-token">
          <Portrait kind={p.token} badge />
          {game.bounty?.player === p.id ? <BountyBadge amount={game.bounty.amount} /> : null}
          <SkillMark game={game} player={p.id} />
        </span>
        <div className="player-id">
          <strong>{p.name}</strong>
          <span>
            {p.bankrupt ? 'Bankrupt' : p.bot ? PERSONALITIES[p.bot].title.replace(/^The /, '') : (perk?.name ?? 'Person')}
          </span>
        </div>
        <div className="player-cash">
          <strong>{money(shown)}</strong>
          <span>worth {money(worth)}</span>
        </div>
      </div>
      {!p.bankrupt ? (
        <>
          {game.simple ? null : <div className="heat" title={`Regulatory heat ${heat}/100. At 100 regulators fine you.`}>
            <span className="heat-label">Heat</span>
            <span className="heat-track">
              <i style={{ width: `${Math.min(100, heat)}%` }} className={heat >= 70 ? 'hot' : heat >= 40 ? 'warm' : ''} />
            </span>
            <span className="heat-num">{heat}</span>
          </div>}
          <div className="player-tags">
            {firms ? <span>{firms} firm{firms > 1 ? 's' : ''}</span> : null}
            {monos ? <span className="tag-mono">{monos} monopol{monos > 1 ? 'ies' : 'y'}</span> : null}
            {p.inCourt ? <span className="tag-court">In court</span> : null}
            {p.decree ? <span className="tag-court">Consent decree {p.decree}</span> : null}
            {handOf(game, p.id).length ? <span title="Tricks up their sleeve">{handOf(game, p.id).length} trick{handOf(game, p.id).length > 1 ? 's' : ''}</span> : null}
            {game.tricks?.covered[p.id] ? <span className="tag-mono">Free lunch</span> : null}
            <SkillTags game={game} player={p.id} />
            {p.legal ? <span>Legal team ×{p.legal}</span> : null}
          </div>
        </>
      ) : null}
    </article>
  );
}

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

function ActionBar({ game }: { game: GameState }) {
  const busy = useGame((s) => isBusy(s));
  const playing = useGame((s) => s.playing);
  const seating = useGame((s) => !s.playing && s.queue[0]?.t === 'deal');
  const finish = useGame((s) => s.finish);
  const local = useOnline((s) => s.role === 'local');
  const dispatch = useGame((s) => s.dispatch);
  const openPanel = useGame((s) => s.openPanel);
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
      <div className="actionbar">
        <Sleeve game={game} />
        <div className="bar-note">
          <IconScales size={18} /> Under antitrust review: roll doubles to leave, or settle. Try {me.courtTries + 1} of 3.
        </div>
        <div className="bar-buttons">
          <button className="btn" disabled={me.cash < BAIL} onClick={() => dispatch({ type: 'PAY_BAIL' })}>
            Pay {money(BAIL)} settlement
          </button>
          {me.legal ? (
            <button className="btn" onClick={() => dispatch({ type: 'USE_LEGAL' })}>
              Use Legal Team
            </button>
          ) : null}
          <button className="btn primary" data-hotkey="space" onClick={() => dispatch({ type: 'ROLL' })}>
            <IconDice /> Roll for doubles
          </button>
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
        <Sleeve game={game} />
        <div className="bar-note" style={{ ['--pc' as string]: me.color }}>
          <Portrait kind={me.token} />
          <span>
            {industries !== null ? (
              <strong title="Hold active firms in three industries at round end">
                $60 contract · {industries >= 3 ? 'Ready' : industries + '/3 industries'}
              </strong>
            ) : <><strong>{me.name}</strong>, {roll ? (game.extraRoll ? 'doubles: roll again' : 'your turn') : 'manage your firms or end your turn'}</>}
          </span>
        </div>
        <div className="bar-buttons">
          <button className="btn" onClick={() => openPanel('manage')}>
            <IconBuild /> Manage
          </button>
          <button className="btn" onClick={() => openPanel('trade')}>
            <IconTrade /> Trade
          </button>
          {expansion ? (
            <button className="btn charter" disabled={me.cash < expansion.price}
              title="One expansion in rounds 2–4. Buy before a rival takes it."
              onClick={() => dispatch({ type: 'EXPAND' })}>
              {expansion.completes ? 'Complete' : 'Expand'} · {SPACES[expansion.space].name} {money(expansion.price)}
            </button>
          ) : null}
          {roll ? (
            <button className="btn primary" data-hotkey="space" onClick={() => dispatch({ type: 'ROLL' })}>
              <IconDice /> Roll dice
            </button>
          ) : (
            <button className="btn primary" data-hotkey="space" onClick={() => dispatch({ type: 'END_TURN' })}>
              End turn <IconNext />
            </button>
          )}
        </div>
      </div>
    );
  }
  return null;
}

export function describeSpace(game: GameState, i: number): string {
  const sp = SPACES[i];
  switch (sp.kind) {
    case 'start':
      return `Pass or land here to collect your ${money(WAGE * wheelWageMult(game))} wage plus the economic profit your firms earned from the wider market, minus plant upkeep.`;
    case 'court':
      return 'Players under antitrust review wait here. Everyone else is just observing the hearing.';
    case 'park':
      return `Land here and the Public Fund (${money(game.fund)}) is shared equally by every player: a public good.`;
    case 'raid':
      return 'Regulators raid your offices. Go straight to Antitrust Court.';
    case 'policy':
      return 'Draw a Policy Desk card: price controls, taxes, subsidies, antitrust.';
    case 'shock':
      return 'Draw a Market Shock card: supply and demand curves shift.';
    case 'salesTax':
      return 'Pay $100 into the Public Fund. Who really bears a tax depends on elasticity.';
    case 'carbonTax':
      return 'Pay $50 plus $10 for every plant you run: a Pigouvian tax on pollution.';
    case 'network':
      return `Network effects: rent is ${NETWORK_RENT.map((r) => `$${r}`).join(', ')} for 1–4 networks owned.`;
    case 'utility':
      return `A natural monopoly with a regulated price: rent is the dice total × ${UTILITY_MULT[0]}, or × ${UTILITY_MULT[1]} with both utilities.`;
    default:
      return GROUPS[sp.group!].story;
  }
}

function TilePanel({ game }: { game: GameState }) {
  const selected = useGame((s) => s.selected);
  const select = useGame((s) => s.select);
  const panel = useGame((s) => s.panel);
  if (selected === null || panel) return null;
  const sp = SPACES[selected];
  const pr = game.props[selected];
  const g = sp.group ? GROUPS[sp.group] : null;
  const owner = pr?.owner !== null && pr?.owner !== undefined ? game.players[pr.owner] : null;
  const structure = sp.group ? structureOf(game, sp.group) : null;
  const pi = sp.group ? effectivePi(game, sp.group) : 1;
  // The same numbers without the Market Wheel, to strike through.
  const usual: GameState = { ...game, wheel: null, dynamic: false }; // without the wheel or the finale
  return (
    <aside className="tile-panel" aria-label={`${sp.name} details`}>
      <header style={{ ['--band' as string]: g?.color ?? '#c9b48a' }}>
        <div>
          <span className="kicker">{g ? g.name : sp.kind === 'network' ? 'Network' : sp.kind === 'utility' ? 'Utility' : 'Board space'}</span>
          <h3>{sp.name}</h3>
        </div>
        <button className="icon-btn" onClick={() => select(null)} aria-label="Close">
          <IconClose />
        </button>
      </header>
      <p className="story">{describeSpace(game, selected)}</p>
      {sp.price ? (
        <dl className="facts">
          <div>
            <dt>Price</dt>
            <dd>
              <Changed was={sp.price} now={priceOf(game, selected)} />
            </dd>
          </div>
          <div>
            <dt>Owner</dt>
            <dd style={{ color: owner?.color }}>{owner ? owner.name : 'For sale'}</dd>
          </div>
          {pr && owner ? (
            <div>
              <dt>Rent now</dt>
              <dd>{pr.mortgaged ? 'Mortgaged' : <Changed was={rentFor(usual, selected, 7)} now={rentFor(game, selected, 7)} />}</dd>
            </div>
          ) : null}
          {g ? (
            <div>
              <dt>Plant cost</dt>
              <dd>
                <Changed was={plantCostFor(usual, game.current, sp.group!)} now={plantCostFor(game, game.current, sp.group!)} />
              </dd>
            </div>
          ) : null}
        </dl>
      ) : null}
      {g && structure && sp.group ? (
        <>
          <div className="structure">
            <span className={`struct-badge ${structure}`}>{STRUCTURE_LABEL[structure]}</span>
            <span className="hhi">
              HHI {hhi(game, sp.group).toLocaleString('en-US')} · {hhiLabel(hhi(game, sp.group))}
            </span>
          </div>
          <p className="note">
            Elasticity at cost {elasticityAt(g.piMax, 1).toFixed(2)} ({Math.abs(elasticityAt(g.piMax, 1)) > 1 ? 'elastic' : 'inelastic'}). Price now {times(pi)} cost; a monopolist would charge {times(g.piM)}.
          </p>
          <MarketChart piMax={g.piMax} pi={pi} piM={g.piM} height={190} />
        </>
      ) : null}
    </aside>
  );
}

export function Toasts() {
  const toasts = useGame((s) => s.toasts);
  const dismiss = useGame((s) => s.dismissToast);
  const openPanel = useGame((s) => s.openPanel);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`} style={t.color ? { ['--tc' as string]: t.color } : undefined}>
          <div className="toast-body">
            <strong>{t.title}</strong>
            <p>{agree(t.text)}</p>
            {t.concept && CONCEPTS[t.concept] ? (
              <button className="link" onClick={() => openPanel('codex', t.concept)}>
                Open in the codex
              </button>
            ) : null}
          </div>
          <button className="icon-btn small" onClick={() => dismiss(t.id)} aria-label="Dismiss">
            <IconClose size={16} />
          </button>
        </div>
      ))}
    </div>
  );
}

export function LogPanel() {
  const game = useGame((s) => s.game);
  const openPanel = useGame((s) => s.openPanel);
  if (!game) return null;
  const entries = game.log.slice(-60).reverse();
  return (
    <aside className="side-panel" aria-label="Game log">
      <header>
        <h3>Game log</h3>
        <button className="icon-btn" onClick={() => openPanel(null)} aria-label="Close">
          <IconClose />
        </button>
      </header>
      <ol className="log">
        {entries.map((l, k) => (
          <li key={k} style={{ ['--pc' as string]: l.player !== null ? game.players[l.player]?.color : undefined }}>
            <span className="log-round">R{l.round}</span> {agree(l.text)}
          </li>
        ))}
      </ol>
    </aside>
  );
}

/** Online games: the room code. (Reactions and throws live on the social wheel, in every kind of game.) */
function OnlineControls() {
  const role = useOnline((s) => s.role);
  const status = useOnline((s) => s.status);
  const code = useOnline((s) => s.code);
  // Reactions fade on their own; prune them so the cards clear.
  const count = useOnline((s) => s.reactions.length);
  useEffect(() => {
    if (!count) return;
    const t = window.setTimeout(() => {
      const now = performance.now();
      useOnline.setState((s) => ({ reactions: s.reactions.filter((r) => now - r.at < 3500) }));
    }, 3600);
    return () => window.clearTimeout(t);
  }, [count]);
  if (role === 'local' || status !== 'playing' || !code) return null;
  return (
    <span className="room-chip" title="Friends join with this code from Play online">
      <i className="live" aria-hidden="true" />
      Room {code}
    </span>
  );
}
