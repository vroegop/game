import type { PieceId } from './building';
import type { GoodId, Goods } from './goods';
import type { DeedId } from './quests';

/** What a morning can bring: a storm, or new goods on the stall in the village. */
export type SurpriseId = 'storm' | 'trader';

/** Something that the player gets out of a chest or a swap. */
export interface Loot {
  goods?: Goods;
  seeds?: number;
  gems?: number;
  /** A drawing that shows how to build something. */
  plan?: PieceId;
  /** A map to a buried treasure. */
  map?: true;
}

/**
 * Some mornings bring a surprise. They begin after the first copper tool, with a storm. The first one on a
 * real day is a lucky one, and whoever knows the village finds something new on the stall that day for sure.
 */
export const SURPRISE = {
  /** The part of the day, 0 to 1, in which the weather for the night is made up. Clouds need the evening. */
  decided: 0.36,
  /** Seconds of play at home before there is something new to trade, so that napping brings nothing. */
  apart: 480,
  /** After twice that long there always is. */
  chance: 0.5,
  /** About one night in ten has a storm: never one of the first `calm` nights after the last, always the one after `most`. */
  storms: { calm: 7, chance: 0.3, most: 12 },
  /** A night with a storm takes this many seconds more. */
  stormNight: 4,
};

/** What a storm leaves on the beach. */
export const WRECK = {
  crates: 3,
  /** Blows that break one open. */
  blows: 2,
  /** How likely there is a chest too. On a lucky morning there always is. */
  chest: 0.35,
  driftwood: 3,
  nuggets: 2,
  /** Storms add nothing to a beach where this many things lie already. */
  most: 10,
};

/** What lies in a crate, how much of it, and what the player must have done to know it. */
export const FLOTSAM: Partial<Record<GoodId, { n: number; after?: DeedId }>> = {
  wood: { n: 5 },
  oak: { n: 4, after: 'oak' },
  willow: { n: 3, after: 'willow' },
  amberwood: { n: 3, after: 'amberwood' },
  stone: { n: 5 },
  ore: { n: 4 },
  tin: { n: 3, after: 'tin' },
  iron: { n: 3, after: 'iron' },
  blossom: { n: 3, after: 'blossom' },
  gold: { n: 2, after: 'gold' },
  crystal: { n: 2, after: 'crystal' },
};

interface ChestInfo {
  gems: readonly [least: number, most: number];
  seeds: readonly [least: number, most: number];
  /** How many kinds of goods lie in it. */
  kinds: number;
  map: number;
  plan: number;
}
/** `map` and `plan` are how likely those are, when the player can use one. */
export const CHESTS = {
  washed: { gems: [3, 5], seeds: [1, 2], kinds: 1, map: 0.5, plan: 0 },
  buried: { gems: [8, 14], seeds: [2, 4], kinds: 2, map: 0, plan: 0.5 },
} as const satisfies Record<string, ChestInfo>;
export type ChestId = keyof typeof CHESTS;

export const TREASURE = {
  /** Paces between the player and a new treasure. */
  near: 45,
  far: 170,
  /** From this close the player can dig. */
  reach: 1.7,
  blows: 4,
  /** How much of the map clears up around it. */
  reveals: 15,
  /** How likely it lies across the water, once the player has a boat for that. */
  abroad: 0.4,
};

/** What something is worth to the trader. They leave the rest alone. A bar is worth a little more than what goes into it. */
export const WORTH: Partial<Record<GoodId, number>> = {
  wood: 1,
  stone: 1.2,
  carrot: 1.5,
  ore: 2,
  oak: 2,
  potato: 2.5,
  tin: 3,
  willow: 3,
  fish: 3,
  onion: 3.5,
  bar: 8,
  iron: 4,
  amberwood: 4,
  tomato: 4,
  cotton: 3.7,
  cloth: 9,
  egg: 2.5,
  wool: 4,
  wheat: 4.5,
  blossom: 5,
  gold: 7,
  bronzebar: 17,
  flour: 9,
  crystal: 9,
  ironbar: 19,
  goldbar: 32,
  steelbar: 25,
  froststeelbar: 68,
  frostpine: 6,
  starwood: 9,
  star: 14,
  embersteelbar: 102,
  starbar: 88,
  pumpkin: 18,
};

export const TRADER = {
  name: 'Juno',
  /** Of the storage of one kind of goods, the most that they ask for. */
  asks: 0.6,
  /** They live from it. */
  profit: 1.2,
  seeds: { n: 3, worth: 5 },
  plan: 45,
  map: 32,
  /** Gems that they pay for an order, for what it is worth. */
  pays: 0.25,
  leastGems: 3,
  hello: [
    'Welcome to Lantern Cove! I am Juno. I sailed from shore to shore, until I found this one. What do you have too much of?',
    'There you are! The boats came in last night, and the stall is full again.',
    'I saw your fire from the jetty. Have a look, it is all fresh.',
    'I kept something nice for you. Well, it was too large for my cabin.',
    'The children asked when you would come. I said soon. I am always right.',
  ],
  /** On the pages with coins. */
  counter: {
    buy: 'Coins only over here. They keep their worth on every shore.',
    sell: 'I buy nearly everything! What you cooked or made brings the most.',
  },
  bye: 'New goods come in with the morning tide.',
} as const;

/** What the trader sells for coins. Crop seeds are of something that the player grew before. */
export const COIN_WARES = {
  worms: { n: 6, coins: 30 },
  glowcaps: { n: 3, coins: 60 },
  /** For each seed, this part of what the crop costs. */
  cropSeeds: { n: 6, share: 0.7 },
  treeSeeds: { n: 3, coins: 75 },
  /** Kinds of materials from `STAPLES` and `FROM_AFAR`. Every step of the village adds one. */
  goods: 2,
  plan: 300,
  map: 180,
} as const;

/** Swaps for something that the player needs a lot of. */
export const STAPLES: readonly { good: GoodId; n: number; after?: DeedId }[] = [
  { good: 'wood', n: 12 },
  { good: 'stone', n: 10 },
  { good: 'ore', n: 8 },
  { good: 'oak', n: 8, after: 'oak' },
  { good: 'tin', n: 5, after: 'forge:bronze' },
  { good: 'willow', n: 6, after: 'willow' },
  { good: 'iron', n: 5, after: 'iron' },
];
/** Things from far away. The player can get them from the trader a little sooner than from the land. */
export const FROM_AFAR: readonly { good: GoodId; n: number; after: DeedId }[] = [
  { good: 'tin', n: 4, after: 'forge' },
  { good: 'iron', n: 4, after: 'forge:bronze' },
  { good: 'blossom', n: 4, after: 'iron' },
  { good: 'gold', n: 3, after: 'sailboat' },
  { good: 'crystal', n: 2, after: 'gold' },
];
/** What the trader asks for on behalf of someone else, for gems. */
export const ORDERS: readonly { good: GoodId; n: number; after: DeedId; who: string; worth?: number }[] = [
  { good: 'bar', n: 4, after: 'forge', who: 'A tinker down south wants four copper bars.' },
  { good: 'stone', n: 15, after: 'forge', who: 'Someone builds a harbour, and needs stone.' },
  { good: 'fish', n: 4, after: 'fish', who: 'My crew ate everything. Four fresh fish, please!' },
  {
    good: 'grilled',
    n: 3,
    after: 'eat',
    who: 'They still talk about your grilled fish on the mainland.',
    worth: 6,
  },
  { good: 'bronzebar', n: 3, after: 'forge:bronze', who: 'A bell maker pays well for bronze.' },
  { good: 'ironbar', n: 2, after: 'armor', who: 'An old knight wants to mend a suit of armour.' },
  { good: 'blossom', n: 5, after: 'blossom', who: 'A fiddle maker dreams of blossom wood.' },
  { good: 'goldbar', n: 2, after: 'gold', who: 'A queen has lost her crown. Say no more.' },
  { good: 'oak', n: 10, after: 'oak', who: 'A cooper is out of oak, and the wine will not wait.' },
  {
    good: 'willow',
    n: 8,
    after: 'willow',
    who: 'They weave the best baskets where I am from. From willow, of course.',
  },
  { good: 'amberwood', n: 6, after: 'amberwood', who: 'A concert hall wants a floor of amberwood.' },
  { good: 'nails', n: 24, after: 'nails', worth: 1, who: 'A shipyard ran out of nails. A shipyard!' },
  { good: 'egg', n: 6, after: 'egg', worth: 4, who: 'A baker promised a wedding cake, and has no eggs.' },
  { good: 'wool', n: 6, after: 'wool', who: 'Winter is coming up north, and nobody has mittens.' },
  { good: 'amber', n: 5, after: 'setstone', worth: 4, who: 'A scholar pays for amber with a fly in it.' },
  { good: 'moonstone', n: 4, after: 'setstone', worth: 6, who: 'A bride wants moonstones in her hair.' },
];
