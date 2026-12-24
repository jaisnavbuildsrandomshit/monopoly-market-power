// Who sits where. A seat is a player's number; its angle turns the pose of the chair at the near side (+z) round the table.

/** Near, left, far and right side of the table as seen from the first chair. Changed only by `seatPlayers`. */
export const SEAT_ANGLE = [0, -Math.PI / 2, Math.PI, Math.PI / 2];

/**
 * Two players sit face to face; more go round the table. Called before the scene is built: the answer names the
 * arrangement, and the scene is built afresh when it changes.
 */
export function seatPlayers(count: number): 'duel' | 'round' {
  const duel = count === 2;
  SEAT_ANGLE[1] = duel ? Math.PI : -Math.PI / 2;
  SEAT_ANGLE[2] = duel ? -Math.PI / 2 : Math.PI;
  return duel ? 'duel' : 'round';
}

/** The side of the table a seat is on: 0 near, 1 left, 2 far, 3 right. */
export const sideOf = (seat: number): number => ((Math.round(-SEAT_ANGLE[seat % 4] / (Math.PI / 2)) % 4) + 4) % 4;
