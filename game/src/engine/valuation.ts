import { GROUPS, NETWORKS, SPACES, UTILITIES } from './board';
import { repayCost } from './engine';
import type { GameState, TradeOffer } from './types';

export const LEGAL_CARD_VALUE = 50;

/**
 * What owning space i is worth to a player: list price, plus a premium for completing
 * (or nearly completing) a group, plus a blocking premium for denying a rival their monopoly.
 * Counts the player's other holdings, whether or not they already own i.
 */
export function valueOf(s: GameState, player: number, i: number): number {
  const sp = SPACES[i];
  const price = sp.price ?? 0;
  let v = price;
  if (sp.kind === 'network') {
    const others = NETWORKS.filter((k) => k !== i && s.props[k].owner === player).length;
    v = price * (1 + 0.35 * others);
  } else if (sp.kind === 'utility') {
    const others = UTILITIES.filter((k) => k !== i && s.props[k].owner === player).length;
    v = price * (others > 0 ? 1.2 : 0.9);
  } else if (sp.group) {
    const g = GROUPS[sp.group];
    const others = g.members.filter((m) => m !== i);
    const mine = others.filter((m) => s.props[m].owner === player).length;
    const rivalOwners = new Set(others.map((m) => s.props[m].owner).filter((o) => o !== null && o !== player));
    const groupPrice = g.members.reduce((t, m) => t + (SPACES[m].price ?? 0), 0);
    if (mine === others.length) v = price + 1.1 * groupPrice;
    else if (mine === others.length - 1 && rivalOwners.size === 0) v = price * 1.4;
    else if (rivalOwners.size === 1 && others.every((m) => s.props[m].owner !== null && s.props[m].owner !== player)) {
      v = price * 1.6; // blocking a rival's monopoly
    }
    v += s.props[i].level * g.plantCost * 0.5;
  }
  if (s.props[i].mortgaged) v -= repayCost(i) * 0.5;
  return Math.round(v);
}

/** Net gain of a trade for one party, by that party's own valuation. */
export function tradeDelta(s: GameState, offer: TradeOffer, player: number): number {
  const giving = player === offer.from ? offer.give : offer.get;
  const getting = player === offer.from ? offer.get : offer.give;
  const other = player === offer.from ? offer.to : offer.from;

  // Value what you receive as if the trade had happened.
  const after: GameState = structuredClone(s);
  for (const i of giving.spaces) after.props[i].owner = other;
  for (const i of getting.spaces) after.props[i].owner = player;

  let gain = getting.cash + getting.legal * LEGAL_CARD_VALUE;
  for (const i of getting.spaces) gain += valueOf(after, player, i);
  let loss = giving.cash + giving.legal * LEGAL_CARD_VALUE;
  for (const i of giving.spaces) loss += valueOf(s, player, i);

  // Handing a rival a fresh monopoly costs you far more than the property itself.
  for (const g of Object.values(GROUPS)) {
    const before = g.members.every((m) => s.props[m].owner === other);
    const now = g.members.every((m) => after.props[m].owner === other);
    if (!before && now) loss += 0.6 * g.members.reduce((t, m) => t + (SPACES[m].price ?? 0), 0);
  }
  return Math.round(gain - loss);
}
