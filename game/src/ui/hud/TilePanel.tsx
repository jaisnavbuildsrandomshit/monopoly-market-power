import { GROUPS, NETWORK_RENT, SPACES, UTILITY_MULT, WAGE } from '../../engine/board';
import { elasticityAt } from '../../engine/econ';
import { effectivePi, hhi, plantCostFor, rentFor, structureOf } from '../../engine/engine';
import type { GameState } from '../../engine/types';
import { priceOf, wheelWageMult } from '../../engine/wheel';
import { useGame } from '../../store/gameStore';
import { MarketChart } from '../charts/Charts';
import { hhiLabel, money, STRUCTURE_LABEL, times } from '../format';
import { IconClose } from '../icons';
import { Changed } from '../TableEvents';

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

export function TilePanel({ game }: { game: GameState }) {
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
