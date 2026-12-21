// Side bets on the next roll: the house always wins. Pure odds, shared by the engine and the interface.

export type BetKind = 'under' | 'seven' | 'over';

export const BET_KINDS: BetKind[] = ['under', 'seven', 'over'];
export const MIN_STAKE = 10;
export const MAX_STAKE = 100;
export const STAKE_STEP = 10;

/** Ways to roll each total out of 36: under 7 is 2–6, over 7 is 8–12. */
const WAYS: Record<BetKind, number> = { under: 15, seven: 6, over: 15 };
/** Winnings per $1 staked (the stake itself comes back too). */
const PAYS: Record<BetKind, number> = { under: 1, seven: 4, over: 1 };

export const BET_LABEL: Record<BetKind, string> = { under: 'Under 7', seven: 'Exactly 7', over: 'Over 7' };

export const betChance = (bet: BetKind) => WAYS[bet] / 36;
/** Pays N to 1. */
export const betPayout = (bet: BetKind) => PAYS[bet];
/** Expected result per $1 staked: chance × payout − (1 − chance). About −0.167 for every bet. */
export const betEdge = (bet: BetKind) => betChance(bet) * PAYS[bet] - (1 - betChance(bet));
/** Expected result of a stake, in dollars. */
export const betEV = (bet: BetKind, stake: number) => stake * betEdge(bet);

export function betWins(bet: BetKind, total: number): boolean {
  return bet === 'under' ? total < 7 : bet === 'over' ? total > 7 : total === 7;
}

export const validStake = (n: number) => Number.isInteger(n) && n >= MIN_STAKE && n <= MAX_STAKE && n % STAKE_STEP === 0;

/** The most a player with this cash may stake (0 when they cannot cover the minimum). */
export const maxStakeFor = (cash: number) => Math.min(MAX_STAKE, Math.floor(Math.max(0, cash) / STAKE_STEP) * STAKE_STEP);
