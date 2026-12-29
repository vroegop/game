import type { RockKind } from './gathering';
import type { Goods } from './goods';

/** The dock can be paid for in parts. */
export const DOCK_COST: Goods = { wood: 40, stone: 20, bar: 6 };
export const RAFT_COST: Goods = { wood: 20 };

export const RAFT = {
  speed: 8.5,
  /** Radians per second. */
  turn: 2.6,
  /** Paces from the closest coast. Further out needs a better boat. */
  reach: 52,
} as const;

export const SEA_FISHING = {
  /** Fishing level that opens it. */
  level: 10,
  /** Fish in one catch. */
  catch: 2,
  /** Seconds until a bite. Longer than in the river. */
  wait: [2.4, 5.4],
} as const;

interface IsletInfo {
  name: string;
  /** The middle. */
  at: readonly [x: number, z: number];
  radius: number;
  seed: number;
  trees: number;
  rocks: Partial<Record<RockKind, number>>;
  /** One large rock of this kind. */
  vein: RockKind;
}
/** Small islands around Homestead Isle. A mined out one has new rocks after a night. */
export const ISLETS = {
  copper: {
    name: 'Copper Rock',
    at: [-82, 80],
    radius: 15,
    seed: 2.1,
    trees: 5,
    rocks: { ore: 7, stone: 3 },
    vein: 'ore',
  },
  pine: {
    name: 'Pine Islet',
    at: [4, 124],
    radius: 17,
    seed: 4.7,
    trees: 22,
    rocks: { stone: 6 },
    vein: 'stone',
  },
  gull: {
    name: 'Gull Islet',
    at: [-126, -8],
    radius: 14,
    seed: 0.6,
    trees: 6,
    rocks: { stone: 3, ore: 3, iron: 3 },
    vein: 'ore',
  },
  iron: {
    name: 'Iron Tooth',
    at: [-112, -102],
    radius: 16,
    seed: 3.3,
    trees: 3,
    rocks: { iron: 8, stone: 3 },
    vein: 'iron',
  },
} as const satisfies Record<string, IsletInfo>;
export type IsletId = keyof typeof ISLETS;
export const ISLET_IDS = Object.keys(ISLETS) as IsletId[];
export const isletInfo = (id: IsletId): IsletInfo => ISLETS[id];
