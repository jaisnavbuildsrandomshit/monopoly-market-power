import type { PersonalityId, SeatConfig, TokenKind } from '../engine/types';
import { nearestFreeToken } from './lobby';
import { botLook } from './profile';
import type { Look } from './types';

export type DressedSeat = SeatConfig & { look?: Look };

/** The human's seat and three bots, as in the quick game. The player brings their favourite character and name; a bot who clashes moves to a free token. */
export function quickGameSeats(me: { name: string; token: TokenKind; look: Look }, colors: string[], seed: number): DressedSeat[] {
  const bots: { name: string; token: TokenKind; bot: PersonalityId }[] = [
    { name: 'Ada', token: 'diamond', bot: 'ada' },
    { name: 'Rex', token: 'bars', bot: 'rex' },
    { name: 'Penny', token: 'piggy', bot: 'penny' },
  ];
  const taken: TokenKind[] = [me.token];
  const seats: DressedSeat[] = [{ name: me.name || 'You', color: colors[0], token: me.token, bot: null, look: me.look }];
  bots.forEach((b, k) => {
    const token = nearestFreeToken(b.token, taken);
    taken.push(token);
    seats.push({ name: b.name, color: colors[k + 1], token, bot: b.bot, look: botLook(token, seed + (k + 1) * 7919) });
  });
  return seats;
}
