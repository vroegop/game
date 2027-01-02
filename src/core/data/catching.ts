import type { LivestockId } from './livestock';

/** Where hens live in the wild, and how many together. Saves count them in this order, so new ones come at the end. */
export const WILD_HENS: readonly { at: readonly [x: number, z: number]; hens: number }[] = [
  { at: [11, -30], hens: 3 },
  { at: [28, 33], hens: 3 },
  { at: [93, 10], hens: 3 },
  { at: [84, -104], hens: 3 },
  { at: [-110, 258], hens: 3 },
  { at: [250, 262], hens: 3 },
];
/** Where pairs of sheep graze. Each stays where the player left it. */
export const WILD_SHEEP: readonly (readonly [x: number, z: number])[] = [
  [-36, -28],
  [12, 46],
  [120, -72],
  [300, -180],
  [-126, 262],
  [262, 250],
];

/** A wild hen: as fast as the player, but it runs in a circle and stumbles now and then. */
export const HEN = {
  walk: 0.75,
  run: 6,
  /** How far it goes from its place while nobody comes, and the circle it runs in. */
  roams: 3,
  circle: 6,
  /** From this close it runs. Whoever comes slowly gets closer first. */
  notices: 3.6,
  calmly: 1.9,
  /** Out of sight for so long, or this far away, and it calms down. */
  calms: 2.5,
  lost: 10,
  /** Seconds between two stumbles, how long each takes, and how fast it still is. */
  stumbles: { least: 2.6, most: 4.4, lasts: 0.75, speed: 0.16 },
  /** The ring shows from this close, and stays until the hen is a little further away. */
  reach: 2.3,
  slips: 3.5,
  /**
   * Seconds from the first flutter until it is too late, the part at the end in which it hops and a tap is right, and
   * how much later still counts. Before the hop it beats its wings for a moment, which says to get ready.
   */
  ring: 1.25,
  window: 0.36,
  flutters: 0.5,
  late: 0.06,
  /** Farming makes the right part longer, by so much at level 60. */
  calmer: 0.1,
  /** Seconds between two rings, and that the hero lies on the ground after a miss. */
  again: 0.45,
  trips: 0.55,
  /** How much faster it is right after a miss, and for how long. */
  fright: 1.35,
  bolts: 0.9,
  /** From a hunter they all run to a place this far away. */
  flees: 9,
  xp: 12,
} as const;

/** Sheep walk away from whoever comes, straight ahead and slower than the player. */
export const SHEEP = {
  /** Paces a second: when the player is right behind them, and when they only just notice somebody. */
  walk: 4.9,
  stroll: 2.2,
  run: 6.6,
  /** From this close they start to walk. They go on until the player is further away. */
  starts: 4.6,
  stops: 6.8,
  /** Too close, and they run ahead for so many seconds. */
  scared: 1.9,
  bolts: 1.5,
  /** The same when a hunter scared them. */
  flees: 3.8,
  /** How far apart a pair stays. */
  apart: 1.25,
  /** From this close they see an open gate, when they walk that way already. */
  seesGate: 7,
  /** When one is in the pen, the other goes in by itself from this close to the gate. */
  joins: 7,
  /** Nights until other sheep come to where a pair was. */
  returns: 3,
  xp: 16,
} as const;

/** A cow on a rope walks behind the player. */
export const LASSO = {
  /** How far it is thrown, and how long it flies. */
  reach: 6,
  flies: 0.42,
  /** The cow starts to walk when the rope is this long, and it slips off when it is this long. */
  rope: 2.5,
  slips: 10,
  /** Its pace through the gate when the hero stands still in the pen. */
  enters: 1.8,
  run: 8.5,
  xp: 14,
} as const;

/** What quests count when somebody from the wild moves in. */
export const CAUGHT = { hen: 'catchhen', sheep: 'catchsheep', cow: 'homecow' } as const satisfies Record<
  LivestockId,
  string
>;
