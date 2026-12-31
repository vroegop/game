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
/** Everything that can wait in a queue. */
export const JOBS = { ...SMELT, flour: { ...MILLING, level: 1 } } satisfies Record<string, Job>;
export type JobId = keyof typeof JOBS;
export const JOB_IDS = Object.keys(JOBS) as JobId[];
export type MadeId = BarId | 'flour';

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
    jobs: ORE_IDS,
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
} as const satisfies Record<string, StationInfo>;
export type StationId = keyof typeof STATIONS;
export const STATION_IDS = Object.keys(STATIONS) as StationId[];
export const stationInfo = (id: StationId): StationInfo => STATIONS[id];
/** A twin furnace melts two bars at a time, and has room for this many more. */
export const TWIN_PLACES = 6;

/**
 * The first furnace is cheap. A second one halves every wait, so it takes the best of the far islands, and comes
 * after every upgrade of the first. Who paid for it once can take it down and build it again like the first.
 */
export const SECOND_FURNACE = {
  name: 'Second furnace',
  cost: { stone: 40, steelbar: 10, crystal: 12 } satisfies Goods,
  note: 'Works beside the first, with a queue of its own',
};
export const MOST_FURNACES = 2;

/** One gem takes this many seconds off anything that takes time. */
export const GEM_SECONDS = 10;
