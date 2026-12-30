import type { RockKind } from './gathering';
import type { Goods } from './goods';

/** The dock can be paid for in parts. */
export const DOCK_COST: Goods = { wood: 40, stone: 20, bar: 6 };
interface BoatInfo {
  name: string;
  cost: Goods;
  speed: number;
  /** Radians per second. */
  turn: number;
  /** Paces from the closest coast. Further out needs a better boat. */
  reach: number;
  /** Paces from the coast where it can still float. */
  draught: number;
  /** From the middle of the dock to the middle of the boat beside it. */
  berth: number;
  /** Height of the deck, seen from the ground. */
  deck: number;
}
/** Every boat is better than the one before it, and takes its place. */
export const BOATS = {
  raft: {
    name: 'Raft',
    cost: { wood: 20 },
    speed: 8.5,
    turn: 2.6,
    reach: 52,
    draught: 1.9,
    berth: 2.75,
    deck: -0.14,
  },
  sailboat: {
    name: 'Sailboat',
    cost: { wood: 40, ironbar: 8 },
    speed: 14,
    turn: 2.2,
    reach: Infinity,
    draught: 2.4,
    berth: 3.5,
    deck: 0.3,
  },
} as const satisfies Record<string, BoatInfo>;
export type BoatId = keyof typeof BOATS;
export const BOAT_IDS = Object.keys(BOATS) as BoatId[];
export const boatInfo = (id: BoatId): BoatInfo => BOATS[id];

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

interface IsleInfo {
  name: string;
  at: readonly [x: number, z: number];
  radius: number;
  seed: number;
  /** The fire near the shore that boats from home reach first. */
  fire: readonly [x: number, z: number];
}
/** Large islands far out. They are land to live on: nothing here is renewed, and everything built stays. */
export const ISLES = {
  golden: { name: 'The Golden Coast', at: [-165, 290], radius: 88, seed: 5.2, fire: [-139, 238] },
  frost: { name: 'Frostfell', at: [-270, -285], radius: 94, seed: 1.9, fire: [-230, -243] },
  blossom: { name: 'Blossom Isle', at: [300, 300], radius: 82, seed: 3.8, fire: [263, 263] },
} as const satisfies Record<string, IsleInfo>;
export type IsleId = keyof typeof ISLES;
export const ISLE_IDS = Object.keys(ISLES) as IsleId[];
export const isleInfo = (id: IsleId): IsleInfo => ISLES[id];

/** Land across the water. */
export type OuterId = IsletId | IsleId;
export const OUTER_IDS: readonly OuterId[] = [...ISLET_IDS, ...ISLE_IDS];
export const isIslet = (id: OuterId): id is IsletId => id in ISLETS;
export const outerName = (id: OuterId): string => (isIslet(id) ? isletInfo(id) : isleInfo(id)).name;

/** The part of the sea that can be explored, in paces. The map clears up in squares of `cell`. */
export const WORLD = { x: -410, z: -438, size: 880, cell: 8 } as const;
