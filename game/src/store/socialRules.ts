import { isPrankKind, PRANK_KINDS, REACTIONS, type PrankKind } from '../net/protocol';

// The plain rules behind the social wheel: cooldowns, who may be pranked, and how sparingly the bots
// join in. Pure functions of their arguments (the clock and the dice are passed in) so they can be
// tested without a browser. Nothing here touches the game state.

export const EMOTE_COOLDOWN_MS = 1200;
export const PRANK_COOLDOWN_MS = 6000;
/** A receiver forgives a little network jitter when it checks a sender's cooldown. */
export const COOLDOWN_SLACK_MS = 500;

/** The emotes on the wheel: id (index into REACTIONS), label and the character clip it plays. */
export const EMOTES: { id: number; label: string; clip: string }[] = [
  { id: 0, label: 'Nice move', clip: 'clap' },
  { id: 1, label: 'Ouch', clip: 'ouch' },
  { id: 2, label: 'Hurry up', clip: 'hurry' },
  { id: 3, label: 'Good game', clip: 'bow' },
  { id: 4, label: 'Ha!', clip: 'laugh' },
  { id: 5, label: 'Slow clap', clip: 'slowclap' },
  { id: 6, label: 'Unbelievable!', clip: 'slam' },
  { id: 7, label: 'Wink', clip: 'wink' },
  { id: 8, label: 'Wake me up', clip: 'doze' },
];

export const THROWS: { kind: PrankKind; label: string; blurb: string }[] = [
  { kind: 'tomato', label: 'Tomato', blurb: 'Splat' },
  { kind: 'plane', label: 'Paper plane', blurb: 'Gentle bonk' },
  { kind: 'cork', label: 'Champagne cork', blurb: 'Pop' },
  { kind: 'chips', label: 'Fistful of chips', blurb: 'Shower' },
  { kind: 'rose', label: 'Rose', blurb: 'Very polite' },
];

export const isEmoteId = (id: unknown): id is number => typeof id === 'number' && Number.isInteger(id) && id >= 0 && id < REACTIONS.length;

/** Whether enough time has passed since `last` (a missing time counts as long ago). */
export function cooldownReady(last: number | undefined, now: number, cooldown: number): boolean {
  return last === undefined || now - last >= cooldown;
}

export interface SeatLike {
  bankrupt: boolean;
}

/** A throw is valid when `kind` is known and `to` is a living player other than `from`. */
export function prankValid(players: SeatLike[], kind: unknown, from: unknown, to: unknown): kind is PrankKind {
  if (!isPrankKind(kind)) return false;
  const seat = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < players.length;
  if (!seat(from) || !seat(to) || from === to) return false;
  return !players[to].bankrupt && !players[from].bankrupt;
}

/**
 * Checks a prank that arrived from the table. `from` must already be trusted: the host takes it from the
 * connection the message came in on (never from the message), a guest from the host's relay. Records the
 * sender's cooldown when the prank is good. Returns what to show and relay, or null.
 */
export function checkIncomingPrank(
  players: SeatLike[],
  from: number | undefined,
  kind: unknown,
  to: unknown,
  last: Map<number, number>,
  now: number,
): { kind: PrankKind; from: number; to: number } | null {
  if (from === undefined || !prankValid(players, kind, from, to)) return null;
  if (!cooldownReady(last.get(from), now, PRANK_COOLDOWN_MS - COOLDOWN_SLACK_MS)) return null;
  last.set(from, now);
  return { kind, from, to: to as number };
}

/** The seat a person sends from: their own camera seat, else the first human still in the game. */
export function senderSeat(camSeat: number, current: number, players: (SeatLike & { bot: unknown })[]): number | null {
  if (camSeat >= 0 && camSeat < players.length && !players[camSeat].bankrupt) return camSeat;
  const cur = players[current];
  if (cur && !cur.bot && !cur.bankrupt) return current;
  const i = players.findIndex((p) => !p.bot && !p.bankrupt);
  return i < 0 ? null : i;
}

/** Of the rivals, the one whose bearing is nearest the middle of the view (angles in radians, 0 = straight ahead). */
export function nearestToCentre(rivals: { seat: number; angle: number }[]): number | null {
  let best: number | null = null;
  let bestAbs = Infinity;
  for (const r of rivals) {
    const a = Math.abs(Math.atan2(Math.sin(r.angle), Math.cos(r.angle)));
    if (a < bestAbs) {
      bestAbs = a;
      best = r.seat;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Bots: they join in, but sparingly.
// ---------------------------------------------------------------------------

/** How often a bot answers when someone emotes or throws at it. */
export const BOT_ANSWER_CHANCE = 0.45;
export const BOT_ANSWER_DELAY_MS: [number, number] = [800, 1600];
/** A bot may throw at someone who charged it a rent above this, and only once per window across the whole game. */
export const BOT_RENT_GRUDGE = 150;
export const BOT_THROW_WINDOW_MS = 90_000;
/** Chance a bot throws when it has a grudge and the window allows it. */
export const BOT_GRUDGE_CHANCE = 0.5;

/** Whether a bot answers this time. `roll` is a random number in [0, 1). */
export const botAnswers = (roll: number) => roll < BOT_ANSWER_CHANCE;

/** The delay before a bot answers, from a random number in [0, 1). */
export const botAnswerDelay = (roll: number) => BOT_ANSWER_DELAY_MS[0] + roll * (BOT_ANSWER_DELAY_MS[1] - BOT_ANSWER_DELAY_MS[0]);

/** Emote ids (see EMOTES) a bot picks from when answering. */
const ANSWER_TO_EMOTE: Record<number, number[]> = {
  0: [3, 7],
  1: [4, 5],
  2: [8, 1],
  3: [3, 0],
  4: [4, 7],
  5: [6, 4],
  6: [4, 1],
  7: [7, 4],
  8: [2, 4],
};
const ANSWER_TO_PRANK: Record<PrankKind, number[]> = {
  tomato: [1, 4, 6],
  plane: [4, 7, 1],
  cork: [1, 6, 4],
  chips: [0, 4, 3],
  rose: [7, 3, 4],
};

export function botEmoteAnswer(to: { emote: number } | { prank: PrankKind }, roll: number): number {
  const list = 'emote' in to ? ANSWER_TO_EMOTE[to.emote] ?? [4] : ANSWER_TO_PRANK[to.prank] ?? [4];
  return list[Math.min(list.length - 1, Math.floor(roll * list.length))];
}

/** What a bot throws at someone who charged it a big rent. */
export const botGrudgeKind = (roll: number): PrankKind => PRANK_KINDS[Math.min(PRANK_KINDS.length - 1, Math.floor(roll * PRANK_KINDS.length))];

/** Whole-game limit on bot throws. */
export class BotThrowLimiter {
  private last: number | null = null;
  constructor(private windowMs = BOT_THROW_WINDOW_MS) {}
  canThrow(now: number): boolean {
    return this.last === null || now - this.last >= this.windowMs;
  }
  /** Records a throw; returns false (and records nothing) when the window has not passed. */
  take(now: number): boolean {
    if (!this.canThrow(now)) return false;
    this.last = now;
    return true;
  }
  reset() {
    this.last = null;
  }
}

/** Whether a rent payment is a reason for the paying bot to hold a grudge against the owner. */
export function rentGrudge(e: { from: unknown; to: unknown; amount: number; reason: string }, players: { bot: unknown; bankrupt: boolean }[]): { bot: number; owner: number } | null {
  if (typeof e.from !== 'number' || typeof e.to !== 'number' || e.from === e.to) return null;
  if (e.amount <= BOT_RENT_GRUDGE || !/^Rent/.test(e.reason)) return null;
  const bot = players[e.from];
  const owner = players[e.to];
  if (!bot?.bot || bot.bankrupt || !owner || owner.bankrupt) return null;
  return { bot: e.from, owner: e.to };
}

/** Bots stay quiet while the game waits on a person: a panel is open, or a decision belongs to a human. */
export function humanIsDeciding(panel: string | null, pendingActorIsHuman: boolean): boolean {
  return (panel !== null && panel !== 'log') || pendingActorIsHuman;
}

// ---------------------------------------------------------------------------
// Timing of a throw, shared by the 3D scene and the on-screen splat so they agree.
// ---------------------------------------------------------------------------

/** Seconds from the throw clip starting to the thing leaving the hand. */
export const THROW_DELAY = 0.45;

/** Flight time, 0.65 to 0.8 s, from a random number in [0, 1). */
export const flightSeconds = (seed: number) => 0.65 + 0.15 * Math.max(0, Math.min(1, seed));
