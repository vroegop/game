/**
 * Energy is measured in seconds of play at home. The daylight shows how much is left.
 * Until the player has had a bed, they only look tired and never slow down.
 */
export const ENERGY = {
  /** How long the player works at full speed in a house without comfort. */
  awake: 180,
  /** The first days are longer, so nobody has to sleep in the middle of learning something. */
  newcomer: [120, 120, 120, 80, 40] as readonly number[],
  /** Every level of comfort in the house where the player slept adds this. */
  perComfort: 20,
  /** After that dusk falls and work slows down in steps, for this long, until it goes at `tiredPace`. */
  tired: 60,
  steps: 4,
  tiredPace: 0.5,
  /** The same in a camp with a spirit lantern. */
  litPace: 0.8,
  /** The player can go to bed once this part of the time until they are tired is left, or less. */
  sleepFrom: 0.5,
  /** Short rests by a fire between two nights, and the part of the time until tired that each gives back. */
  shortRests: 2,
  restGives: 0.25,
  /** Seconds that sleeping and resting take. */
  nightSeconds: 8,
  restSeconds: 5,
  /** Seconds that furnaces and other queues move on meanwhile. */
  nightWork: 600,
  restWork: 60,
};

/** What the river leaves on its banks in a good morning. */
export const MORNING = { driftwood: 2, nuggets: 1, most: 6 };
