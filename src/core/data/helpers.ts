/** Helpers pick up fallen branches. They never fell a tree: only the player changes the world. */
export const HELPER_NAMES = ['Fern', 'Bram'] as const;
export const HELPER = {
  /** Seconds one helper needs for one log. */
  secondsPerLog: 36,
  /** Extra speed for every level the player has gained, in any skill. */
  perLevel: 0.03,
  /** They rest when there is this much of what they bring, so the player always has room left. */
  stopAt: 0.8,
  /** Most logs that wait for a helper to bring them in. */
  mostWaiting: 40,
  speed: 2.5,
  /** While the game is closed they take turns to rest, so they bring in this much of the usual. */
  awayPace: 0.5,
  /** They gather beneath trees this close to their own bed. */
  reach: 14,
};
