/** Energy is measured in seconds of play at home. The daylight shows how much is left. */
export const ENERGY = {
  /** A day in a house without furniture. */
  day: 600,
  /** With less than this left, dusk falls and work slows down in steps, until it goes at `tiredPace`. */
  tired: 120,
  steps: 4,
  tiredPace: 0.5,
  /** Every kind of furniture in the player's house makes each day longer. */
  perFurnishing: 30,
  /** The player can go to bed after this much of the day. */
  sleepAfter: 60,
  /** A rest by the fire helps up to this part of a day. */
  fire: 0.5,
  /** Seconds that sleeping and resting take. */
  nightSeconds: 8,
  restSeconds: 5,
};
/** Furniture that makes the player's house cosy. */
export const FURNISHINGS = ['light', 'table', 'barrel', 'banner'] as const;

/** What the river leaves on its banks in a good morning. */
export const MORNING = { driftwood: 3, nuggets: 3, most: 6 };
