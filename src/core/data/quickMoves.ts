/** Moving quickly to a place on the same island, from the map. */
export const QUICK_MOVE = {
  /** Gems for the first one, and the least that one costs. */
  gems: 5,
  /** Every move makes the next one so many times as expensive. */
  grows: 2,
  /** Seconds until the price is divided by that again. They pass while the game is closed too. */
  cools: 60 * 60,
} as const;
/** What a move costs after so many others. */
export const quickMovePrice = (moves: number) => QUICK_MOVE.gems * QUICK_MOVE.grows ** moves;
