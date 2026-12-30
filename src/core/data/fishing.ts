import type { Goods } from './goods';

/** There is only one piece of string in the world, near a landmark. */
export const ROD_COST: Goods = { wood: 3, string: 1 };

export const FISHING = {
  /** Fish at one spot. They are back every morning. */
  perSpot: 5,
  /** From the water's edge. */
  reach: 1.7,
  /** Seconds that the ring takes to close. With the cast and the catch, an easy fish takes ten seconds. */
  ring: 7.2,
  /** Seconds in which a pull is perfect, at fishing level 1 close to home. */
  window: 0.5,
  /** Every fishing level adds this, and everything that makes a fish harder takes levels off. */
  perLevel: 0.03,
  /** However hard or easy, the window stays between these. */
  least: 0.15,
  most: 1.2,
  /** The float dips this long before a pull is perfect. */
  warning: 0.7,
  /** After a miss, before the ring starts again. */
  again: 1.4,
  /** Fishing level from which every catch gives one fish more. */
  more: 15,
} as const;
/** How far from the first camp water gets better: from `near` paces, up to the best at `far` more. */
export const WATERS = {
  near: 20,
  far: 400,
  /** In the best water a fish is this many levels harder, and the ring takes this part longer. */
  harder: 8,
  slower: 0.4,
} as const;
/** The chance of gems instead of a fish. In the best water it is `richer` times as high. */
export const FISHED_GEMS = { one: 0.02, two: 0.01, richer: 3 } as const;

interface Rarity {
  name: string;
  /** Its share of the fish close to home, and in the best water. */
  share: readonly [near: number, far: number];
  /** Levels that it is harder than a common fish. */
  harder: number;
  /** Part that the ring takes longer. */
  slower: number;
  /** How much food it gives. */
  gives: number;
  xp: number;
}
export const RARITIES = {
  common: { name: 'Common', share: [80, 14], harder: 0, slower: 0, gives: 1, xp: 40 },
  uncommon: { name: 'Uncommon', share: [18, 38], harder: 3, slower: 0.12, gives: 2, xp: 60 },
  rare: { name: 'Rare', share: [2, 34], harder: 7, slower: 0.3, gives: 3, xp: 100 },
  legendary: { name: 'Legendary', share: [0, 14], harder: 12, slower: 0.6, gives: 5, xp: 200 },
} as const satisfies Record<string, Rarity>;
export type RarityId = keyof typeof RARITIES;
export const RARITY_IDS = Object.keys(RARITIES) as RarityId[];

interface FishInfo {
  name: string;
  rarity: RarityId;
  water: 'river' | 'sea';
  /** Where to find it, for the fish book. */
  lives: string;
  /** The smallest and the largest, in centimeters. */
  size: readonly [least: number, most: number];
}
/** In the order of the fish book. Every rarity needs at least one fish in both waters. */
export const FISH = {
  perch: { name: 'Perch', rarity: 'common', water: 'river', lives: 'All along the river', size: [12, 38] },
  bream: { name: 'Bream', rarity: 'common', water: 'river', lives: 'All along the river', size: [18, 55] },
  trout: {
    name: 'Trout',
    rarity: 'uncommon',
    water: 'river',
    lives: 'In the river, more often upstream',
    size: [22, 70],
  },
  pike: { name: 'Pike', rarity: 'rare', water: 'river', lives: 'Far up the river', size: [45, 125] },
  goldenCarp: {
    name: 'Golden carp',
    rarity: 'legendary',
    water: 'river',
    lives: 'Far up the river, once in a long while',
    size: [40, 95],
  },
  herring: { name: 'Herring', rarity: 'common', water: 'sea', lives: 'Off every coast', size: [15, 40] },
  mackerel: { name: 'Mackerel', rarity: 'common', water: 'sea', lives: 'Off every coast', size: [20, 58] },
  seaBass: {
    name: 'Sea bass',
    rarity: 'uncommon',
    water: 'sea',
    lives: 'At sea, more often far from home',
    size: [30, 98],
  },
  tuna: {
    name: 'Tuna',
    rarity: 'rare',
    water: 'sea',
    lives: 'Out at sea, near the far islands',
    size: [90, 260],
  },
  moonfish: {
    name: 'Moonfish',
    rarity: 'legendary',
    water: 'sea',
    lives: 'Near the far islands, once in a long while',
    size: [80, 190],
  },
} as const satisfies Record<string, FishInfo>;
export type FishId = keyof typeof FISH;
export const FISH_IDS = Object.keys(FISH) as FishId[];
export const fishInfo = (id: FishId): FishInfo => FISH[id];

/** Fishing level that opens the sea. */
export const SEA_LEVEL = 10;
