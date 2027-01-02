import { ORE_IDS, SMELT, type BarId } from './crafting';
import { MILLING } from './farming';
import type { Goods, GoodId } from './goods';

/** Something that a station makes while the player does something else. */
export interface Job {
  gives: GoodId;
  needs: Goods;
  /** Seconds. */
  time: number;
  /** Smelting level that it takes. */
  level: number;
  /** It takes embers of a Great Fire that burns. */
  embers?: boolean;
}
/** What a loom makes of cotton, with thread that costs nothing. */
export const WEAVING = { gives: 'cloth', needs: { cotton: 2 }, time: 40, xp: 25 } as const satisfies {
  gives: GoodId;
  needs: Goods;
  time: number;
  xp: number;
};
/** Wool is as good as cotton. */
export const SPINNING = { ...WEAVING, needs: { wool: 2 } } as const;
/** Charcoal is made in the furnace itself, out of plain wood. */
export const CHARRING = {
  gives: 'charcoal',
  needs: { wood: 2 },
  time: 10,
  level: 5,
  xp: 12,
} as const satisfies Job & {
  xp: number;
};
/** Everything that can wait in a queue. */
export const JOBS = {
  ...SMELT,
  charcoal: CHARRING,
  flour: { ...MILLING, level: 1 },
  cloth: { ...WEAVING, level: 1 },
  woolcloth: { ...SPINNING, level: 1 },
} satisfies Record<string, Job>;
export type JobId = keyof typeof JOBS;
export const JOB_IDS = Object.keys(JOBS) as JobId[];
export type MadeId = BarId | 'charcoal' | 'flour' | 'cloth';

/** What can go into the furnace with the ore, one for every bar. The player switches each on and off. */
export const FLUXES = {
  charcoal: { good: 'charcoal', level: CHARRING.level, note: 'Bars melt faster' },
  sand: { good: 'sand', level: 15, note: 'Now and then a bar more' },
} as const satisfies Record<string, { good: GoodId; level: number; note: string }>;
export type FluxId = keyof typeof FLUXES;
export const FLUX_IDS = Object.keys(FLUXES) as FluxId[];
/** What gets better with smelting, between one metal and the next. */
export const HEAT_LEVELS = { hotter: 25, purer: 35, lasting: 45, both: 55 } as const;
export type HeatId = FluxId | keyof typeof HEAT_LEVELS;
/** What went in with a bar. How hot charcoal burns for it is decided then. */
export type Heated = FluxId | 'hotter';
export const HEATED = [...FLUX_IDS, 'hotter'] as const satisfies readonly Heated[];
export const HEAT = {
  /** The part of its time that a bar takes with charcoal. */
  charcoal: 0.75,
  hotter: 0.65,
  /** The chance of a bar more with sand. */
  sand: 0.2,
  purer: 0.33,
  /** The chance that charcoal is not used up. */
  lasting: 0.5,
} as const;
/** Fine sand lies on every beach: how often some comes up near the hero, how many, and how far from them it goes again. */
export const SAND = { every: 2.5, most: 7, from: 3, to: 13, gone: 34 } as const;

interface StationInfo {
  jobs: readonly JobId[];
  /** How many jobs fit in it at first. */
  places: number;
  /** Every upgrade makes the queue longer. It counts for all stations of a kind, also for later ones. */
  upgrades: readonly { places: number; cost: Goods }[];
  /** What the upgraded one is called on its card. */
  larger: string;
}
/** What works through a queue, also while the game is closed. */
export const STATIONS = {
  furnace: {
    jobs: [...ORE_IDS, 'charcoal'],
    places: 6,
    upgrades: [
      { places: 9, cost: { stone: 15, bar: 5 } },
      { places: 12, cost: { stone: 25, bronzebar: 8 } },
      { places: 16, cost: { stone: 40, ironbar: 10 } },
      { places: 20, cost: { stone: 60, steelbar: 8 } },
    ],
    larger: 'Larger furnace',
  },
  mill: {
    jobs: ['flour'],
    places: 6,
    upgrades: [
      { places: 10, cost: { oak: 20, bronzebar: 4 } },
      { places: 15, cost: { willow: 30, ironbar: 6 } },
    ],
    larger: 'Larger mill',
  },
  loom: {
    jobs: ['cloth', 'woolcloth'],
    places: 6,
    upgrades: [
      { places: 10, cost: { willow: 20, ironbar: 4 } },
      { places: 15, cost: { amberwood: 25, steelbar: 5 } },
    ],
    larger: 'Larger loom',
  },
} as const satisfies Record<string, StationInfo>;
export type StationId = keyof typeof STATIONS;
export const STATION_IDS = Object.keys(STATIONS) as StationId[];
export const stationInfo = (id: StationId): StationInfo => STATIONS[id];
/** A twin furnace melts two bars at a time, and has room for this many more. */
export const TWIN_PLACES = 6;

/**
 * There is one furnace at each campfire. The first is cheap. Another one makes every wait shorter, so it takes the
 * best of the far islands, and comes after every upgrade of the first. Who paid for it once can take it down and
 * build it again like the first.
 */
export const SECOND_FURNACE = {
  name: 'Another furnace',
  cost: { stone: 40, steelbar: 10, crystal: 12 } satisfies Goods,
  note: 'For another campfire, with a queue of its own',
};

/**
 * A better anvil sometimes saves a bar: `saves` is the chance for each bar that goes into something. An upgrade
 * counts for the anvil at every campfire.
 */
export const ANVIL = {
  larger: 'Better anvil',
  upgrades: [
    { saves: 0.05, cost: { stone: 15, bar: 8 } },
    { saves: 0.1, cost: { oak: 15, bronzebar: 10 } },
    { saves: 0.15, cost: { willow: 20, ironbar: 12 } },
    { saves: 0.2, cost: { amberwood: 20, steelbar: 10 } },
  ],
} as const satisfies { larger: string; upgrades: readonly { saves: number; cost: Goods }[] };
/** Everything that can be upgraded where it stands. */
export const UPGRADED_IDS = [...STATION_IDS, 'anvil'] as const;
export type UpgradedId = (typeof UPGRADED_IDS)[number];

/**
 * What one gem takes off a wait, in seconds: `up to` so long, every gem skips `each`. The longer something takes,
 * the more a gem skips, or nobody would ever pay for steel.
 */
export const GEM_SKIPS = [
  { upTo: 60, each: 10 },
  { upTo: 600, each: 60 },
  { upTo: Infinity, each: 120 },
] as const;
