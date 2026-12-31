import type { GoodId, Goods } from './goods';

/** A campfire burns wood once the player has a home beside it. Before that it burns by itself. */
export const FIRE = {
  /** The most that lies on it. */
  holds: 10,
  /** What a day and a night burn. The player finds out in the morning. */
  perDay: 2,
  /** What lies there when the player gets a home: enough for the first days. */
  first: 6,
  /** To make a new fire after the old one went out. */
  light: { wood: 2 } satisfies Goods,
  /** With wood for this many nights or fewer, a sign asks for more. */
  low: 1,
} as const;

/** What can burn, and for how much plain wood it counts. The button that fills the fire takes only plain wood. */
export const FUEL: Partial<Record<GoodId, number>> = {
  wood: 1,
  oak: 2,
  willow: 2,
  amberwood: 3,
  blossom: 3,
  frostpine: 4,
  starwood: 5,
};
export const FUEL_IDS = Object.keys(FUEL) as GoodId[];
