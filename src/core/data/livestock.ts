import type { PieceId } from './building';
import type { GoodId, Goods } from './goods';

interface Stock {
  /** What each one is called, and some of them. */
  name: string;
  herd: string;
  young: string;
  /** Where they live. */
  home: PieceId;
  gives: GoodId;
  /** Pieces at a time, and how many times somebody can be late before it stops. */
  n: number;
  holds: number;
  /** Seconds for one time, and what it eats for that. They pass while the game is closed too. */
  every: number;
  eats: number;
  /** What the trough holds. */
  trough: number;
  /** The crop that they like best, which counts double. */
  loves: GoodId;
  /** Places in the home: at first, one more for so many farming levels, and at most. */
  places: { first: number; levels: number; most: number };
  /** Seconds until a young one is grown up. */
  grows: number;
  /** XP for what it gives. */
  xp: number;
  /** What the village pays for one that was born here. */
  coins: number;
  /** How it walks: paces a second, how far it goes, its size, and from how close the hero can reach it. */
  walk: number;
  run: number;
  roams: number;
  radius: number;
  reach: number;
  /** These move in together with the home. The others are invited. */
  first: number;
}

/** Animals that live with the player. They are never hurt here: meat only comes from the wild. */
export const LIVESTOCK = {
  hen: {
    name: 'Hen',
    herd: 'Hens',
    young: 'chick',
    home: 'henhouse',
    gives: 'egg',
    n: 1,
    holds: 3,
    every: 10 * 60,
    eats: 1,
    trough: 24,
    loves: 'wheat',
    places: { first: 3, levels: 5, most: 6 },
    grows: 30 * 60,
    xp: 6,
    coins: 12,
    walk: 0.75,
    run: 3.4,
    roams: 4.2,
    radius: 0.26,
    reach: 0.85,
    first: 2,
  },
  sheep: {
    name: 'Sheep',
    herd: 'Sheep',
    young: 'lamb',
    home: 'sheepfold',
    gives: 'wool',
    n: 2,
    holds: 1,
    every: 30 * 60,
    eats: 3,
    trough: 36,
    loves: 'carrot',
    places: { first: 3, levels: 6, most: 5 },
    grows: 60 * 60,
    xp: 16,
    coins: 25,
    walk: 0.85,
    run: 3.6,
    roams: 5.5,
    radius: 0.5,
    reach: 1.2,
    first: 2,
  },
  cow: {
    name: 'Cow',
    herd: 'Cows',
    young: 'calf',
    home: 'cowshed',
    gives: 'milk',
    n: 1,
    holds: 2,
    every: 20 * 60,
    eats: 3,
    trough: 36,
    loves: 'pumpkin',
    places: { first: 2, levels: 6, most: 4 },
    grows: 90 * 60,
    xp: 10,
    coins: 40,
    walk: 1.1,
    run: 4,
    roams: 6.5,
    radius: 0.72,
    reach: 1.55,
    first: 0,
  },
} as const satisfies Record<string, Stock>;
export type LivestockId = keyof typeof LIVESTOCK;
export const LIVESTOCK_IDS = Object.keys(LIVESTOCK) as LivestockId[];
export const livestockInfo = (id: LivestockId): Stock => LIVESTOCK[id];
/** Who lives in a piece, or null when it is no home for animals. */
export const livesIn = (piece: PieceId): LivestockId | null =>
  LIVESTOCK_IDS.find((id) => LIVESTOCK[id].home === piece) ?? null;

/** What one piece of a crop is worth in the trough. Nobody eats onions, and cotton is for the loom. */
export const FEED = {
  carrot: 2,
  potato: 3,
  tomato: 4,
  wheat: 5,
  pumpkin: 12,
} as const satisfies Partial<Record<GoodId, number>>;
export type FeedId = keyof typeof FEED;
export const FEED_IDS = Object.keys(FEED) as FeedId[];
export const feedOf = (crop: FeedId, who: LivestockId) =>
  FEED[crop] * (LIVESTOCK[who].loves === crop ? 2 : 1);

/** A cow from the wild comes along for these. */
export const INVITE: Goods = { carrot: 6 };

export const BOND = {
  /** Petting counts once a day for each animal. So often makes a heart. */
  perHeart: 3,
  hearts: 5,
  xp: 2,
  /** How likely every heart makes it that an animal gives twice as much. */
  double: 0.08,
};
export const YOUNG = {
  /** How likely a home with food, two grown ones and a place has a young one in the morning. */
  chance: 0.35,
  /** Coats: the last one is rare. The others mostly come from the parents. */
  coats: 4,
  rare: 0.03,
  /** Every heart in the home makes a rare one a little more likely. */
  rarePerHeart: 0.002,
  likeParent: 0.8,
  /** A rare one is worth this many times as much. */
  rareWorth: 4,
  /** How large a new one is. */
  size: 0.5,
};

export const ANIMAL_NAMES: Record<LivestockId, readonly string[]> = {
  hen: [
    'Pip',
    'Hazel',
    'Biscuit',
    'Dot',
    'Olive',
    'Clover',
    'Peach',
    'Maple',
    'Ginger',
    'Tilly',
    'Waffle',
    'Penny',
    'Sunny',
    'Button',
    'Fig',
    'Cricket',
  ],
  sheep: [
    'Cloud',
    'Nettle',
    'Woolly',
    'Bramble',
    'Misty',
    'Pudding',
    'Barley',
    'Snowball',
    'Moss',
    'Dolly',
    'Thistle',
    'Marble',
    'Puff',
    'Willow',
  ],
  cow: [
    'Bella',
    'Daisy',
    'Buttercup',
    'Rosie',
    'Molly',
    'Poppet',
    'Honey',
    'Bluebell',
    'Nora',
    'Mabel',
    'Toffee',
    'Flora',
  ],
};
