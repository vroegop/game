import type { GoodId, Goods } from './goods';
import type { IsleId } from './sailing';

/** There is only one piece of string in the world, near a landmark. */
export const ROD_COST: Goods = { wood: 3, string: 1 };

export const FISHING = {
  /** Fish at one spot. They are back every morning. */
  perSpot: 5,
  /** From the water's edge. */
  reach: 1.7,
  /** Seconds from the cast until a pull comes too late. With the cast and the catch, an easy fish takes ten seconds. */
  wait: 7.2,
  /** Seconds that the float is under water, which is when a pull is perfect, at fishing level 1 close to home. */
  window: 1,
  /** Every fishing level adds this, and everything that makes a fish harder takes levels off. */
  perLevel: 0.06,
  /** However hard or easy, the window stays between these. Nobody can react to less, and nothing else warns them. */
  least: 0.5,
  most: 2.4,
  /** Until the first catch, so that there is time to see what happens. */
  first: 2.5,
  /** The float jiggles this long before it goes under. */
  warning: 0.7,
  /** After a miss, before the next fish comes. */
  again: 1.4,
  /** Fishing level from which every catch gives one fish more. */
  more: 15,
} as const;
/** How far from the first camp water gets better: from `near` paces, up to the best at `far` more. */
export const WATERS = {
  near: 20,
  far: 400,
  /** In the best water a fish is this many levels harder, and it takes this part longer to bite. */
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
  /** Part that it takes longer to bite. */
  slower: number;
  /** Perfect pulls that it takes. A fish that takes more than one fights back. */
  pulls: number;
  /** How much food it gives. */
  gives: number;
  xp: number;
}
export const RARITIES = {
  common: { name: 'Common', share: [80, 14], harder: 0, slower: 0, pulls: 1, gives: 1, xp: 40 },
  uncommon: { name: 'Uncommon', share: [18, 38], harder: 3, slower: 0.12, pulls: 1, gives: 2, xp: 60 },
  rare: { name: 'Rare', share: [2, 34], harder: 7, slower: 0.3, pulls: 2, gives: 3, xp: 100 },
  legendary: { name: 'Legendary', share: [0, 14], harder: 12, slower: 0.6, pulls: 3, gives: 5, xp: 200 },
  /** The one legend of an island. It has a chance of its own, in `LEGENDS`. */
  legend: { name: 'One of a kind', share: [0, 0], harder: 30, slower: 0.6, pulls: 4, gives: 5, xp: 1500 },
} as const satisfies Record<string, Rarity>;
export type RarityId = keyof typeof RARITIES;
export const RARITY_IDS = Object.keys(RARITIES) as RarityId[];

/** A fish on the hook pulls back: the next pull comes in this part of the time, and `faster` with every pull. */
export const FIGHT = {
  wait: 0.45,
  faster: 0.88,
  /** Seconds between two pulls. */
  rest: 0.7,
  /** Misses that the line can take. The next one loses the fish. A better rod takes one more. */
  slack: 0,
} as const;
/** Every perfect catch in a row makes gems more likely, and a miss ends it. */
export const STREAK = { each: 0.1, most: 10 } as const;

/** What can hang on the hook. One is gone with every fish that bites. */
export const BAITS = {
  worm: { name: 'Worm', good: 'worm', level: 1, note: 'River fish love it' },
  minnow: { name: 'Small fish', good: 'fish', level: 8, note: 'For fish that eat fish' },
  dough: { name: 'Dough', good: 'flour', level: 12, note: 'Flour and water, for fish in quiet water' },
  glowcap: { name: 'Glowcap', good: 'glowcap', level: 20, note: 'For what swims in the dark' },
} as const satisfies Record<string, { name: string; good: GoodId; level: number; note: string }>;
export type BaitId = keyof typeof BAITS;
export const BAIT_IDS = Object.keys(BAITS) as BaitId[];
/** Fish that like the bait are this many times as likely. */
export const BAIT_PULL = 4;
/** Where bait comes from: a tree that falls, earth that is tilled, and the forest after dark. */
export const FORAGE = { worm: 0.35, tilled: 0.12, glowcaps: 3, near: 7, far: 30 } as const;

/** Fish that only come at night or before a storm are this many times as likely then. Storms are rare. */
export const HOUR_PULL = { night: 3, storm: 9 } as const;
/** The part of the day after which it is dark enough for night fish. */
export const NIGHT_FROM = 0.5;
/** Fishing levels that open the rest of the water. The sea is `SEA_LEVEL`. */
export const FISHING_LEVELS = { night: 20, legends: 30, deep: 40, most: 45, master: 50 } as const;
/** Water this far from every coast is deep. It takes a rod of iron, and fish are this many levels harder. */
export const DEEP = { from: 45, harder: 14 } as const;
/** How likely the legend bites when everything is right. */
export const LEGENDS = { chance: 0.04, reach: 40 } as const;

/** Islands with fish of their own. */
export type FishingIsle = 'home' | IsleId;
interface FishInfo {
  name: string;
  rarity: RarityId;
  water: 'river' | 'sea' | 'deep';
  /** Where to find it, for the collection book. */
  lives: string;
  /** The smallest and the largest, in centimeters. */
  size: readonly [least: number, most: number];
  /** Only around this island. */
  isle?: FishingIsle;
  /** Only after dark, or before a storm. */
  when?: 'night' | 'storm';
  /** What it likes. A legend takes nothing else. */
  bait?: BaitId;
  /** Fishing level from which it bites, when that is not the level of its water or hour. */
  level?: number;
}
/** In the order of the collection book. Every rarity up to rare needs a fish in both waters that is always there. */
export const FISH = {
  perch: { name: 'Perch', rarity: 'common', water: 'river', lives: 'All along the river', size: [12, 38] },
  bream: {
    name: 'Bream',
    rarity: 'common',
    water: 'river',
    lives: 'All along the river. Likes dough',
    size: [18, 55],
    bait: 'dough',
  },
  trout: {
    name: 'Trout',
    rarity: 'uncommon',
    water: 'river',
    lives: 'In the river, more often upstream. Likes worms',
    size: [22, 70],
    bait: 'worm',
  },
  carp: {
    name: 'Mirror carp',
    rarity: 'uncommon',
    water: 'river',
    lives: 'In quiet parts of the river. Likes dough',
    size: [30, 90],
    bait: 'dough',
  },
  eel: {
    name: 'River eel',
    rarity: 'uncommon',
    water: 'river',
    lives: 'In the river, after dark. Likes worms',
    size: [40, 110],
    when: 'night',
    bait: 'worm',
  },
  pike: {
    name: 'Pike',
    rarity: 'rare',
    water: 'river',
    lives: 'Far up the river. Eats small fish',
    size: [45, 125],
    bait: 'minnow',
  },
  catfish: {
    name: 'Catfish',
    rarity: 'rare',
    water: 'river',
    lives: 'On the bottom of the river, after dark. Likes glowcaps',
    size: [60, 180],
    when: 'night',
    bait: 'glowcap',
  },
  salmon: {
    name: 'Storm salmon',
    rarity: 'rare',
    water: 'river',
    lives: 'Swims up the river when a storm is coming',
    size: [50, 130],
    when: 'storm',
    bait: 'minnow',
  },
  goldenCarp: {
    name: 'Golden carp',
    rarity: 'legendary',
    water: 'river',
    lives: 'Far up the river, once in a long while. Likes worms',
    size: [40, 95],
    bait: 'worm',
  },
  herring: { name: 'Herring', rarity: 'common', water: 'sea', lives: 'Off every coast', size: [15, 40] },
  mackerel: { name: 'Mackerel', rarity: 'common', water: 'sea', lives: 'Off every coast', size: [20, 58] },
  seaBass: {
    name: 'Sea bass',
    rarity: 'uncommon',
    water: 'sea',
    lives: 'At sea, more often far from home. Eats small fish',
    size: [30, 98],
    bait: 'minnow',
  },
  sunbream: {
    name: 'Sun bream',
    rarity: 'uncommon',
    water: 'sea',
    lives: 'Only around the Golden Coast',
    size: [25, 70],
    isle: 'golden',
  },
  icecod: {
    name: 'Ice cod',
    rarity: 'uncommon',
    water: 'sea',
    lives: 'Only around Frostfell',
    size: [40, 120],
    isle: 'frost',
  },
  petalfish: {
    name: 'Petal fish',
    rarity: 'uncommon',
    water: 'sea',
    lives: 'Only around Blossom Isle',
    size: [18, 52],
    isle: 'blossom',
  },
  lanternfish: {
    name: 'Lantern fish',
    rarity: 'uncommon',
    water: 'sea',
    lives: 'At sea, after dark. Likes glowcaps',
    size: [14, 48],
    when: 'night',
    bait: 'glowcap',
  },
  tuna: {
    name: 'Tuna',
    rarity: 'rare',
    water: 'sea',
    lives: 'Out at sea, near the far islands. Eats small fish',
    size: [90, 260],
    bait: 'minnow',
  },
  marlin: {
    name: 'Storm marlin',
    rarity: 'rare',
    water: 'sea',
    lives: 'Jumps at sea when a storm is coming',
    size: [150, 380],
    when: 'storm',
    bait: 'minnow',
  },
  moonfish: {
    name: 'Moonfish',
    rarity: 'legendary',
    water: 'sea',
    lives: 'Near the far islands, once in a long while. Likes glowcaps',
    size: [80, 190],
    bait: 'glowcap',
  },
  halibut: {
    name: 'Great halibut',
    rarity: 'rare',
    water: 'deep',
    lives: 'In deep water, far from every coast',
    size: [120, 290],
  },
  oarfish: {
    name: 'Oarfish',
    rarity: 'legendary',
    water: 'deep',
    lives: 'In deep water, far from every coast. Likes glowcaps',
    size: [300, 820],
    bait: 'glowcap',
  },
  mossback: {
    name: 'Old Mossback',
    rarity: 'legend',
    water: 'river',
    lives: 'The legend of Homestead Isle. Lies in the river after dark, and takes only a worm',
    size: [190, 260],
    isle: 'home',
    when: 'night',
    bait: 'worm',
  },
  sunscale: {
    name: 'Sunscale',
    rarity: 'legend',
    water: 'sea',
    lives: 'The legend of the Golden Coast. Hunts small fish',
    size: [240, 330],
    isle: 'golden',
    bait: 'minnow',
  },
  frostfang: {
    name: 'Frostfang',
    rarity: 'legend',
    water: 'sea',
    lives: 'The legend of Frostfell. Hunts small fish after dark',
    size: [280, 390],
    isle: 'frost',
    when: 'night',
    bait: 'minnow',
  },
  petalqueen: {
    name: 'The Petal Queen',
    rarity: 'legend',
    water: 'sea',
    lives: 'The legend of Blossom Isle. Comes after dark for a glowcap',
    size: [170, 240],
    isle: 'blossom',
    when: 'night',
    bait: 'glowcap',
  },
  deepking: {
    name: 'King of the Deep',
    rarity: 'legend',
    water: 'deep',
    lives: 'In deep water after dark, for a glowcap. Only a master can hook it',
    size: [600, 900],
    when: 'night',
    bait: 'glowcap',
    level: FISHING_LEVELS.master,
  },
} as const satisfies Record<string, FishInfo>;
export type FishId = keyof typeof FISH;
export const FISH_IDS = Object.keys(FISH) as FishId[];
export const fishInfo = (id: FishId): FishInfo => FISH[id];
export const isLegend = (id: FishId) => fishInfo(id).rarity === 'legend';

/** What a fish pot holds, and the seconds that every fish takes to swim in, also while the game is closed. */
export const FISH_POT = { holds: 6, every: 900, xp: 15, fromWater: 5 } as const;

/** Fishing level that opens the sea. */
export const SEA_LEVEL = 10;
