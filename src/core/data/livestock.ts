import type { PieceId } from './building';
import type { GoodId } from './goods';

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
  /** The crop that they like best. It makes them happy, and nothing else. */
  loves: GoodId;
  /** Squares of a pen that one of them needs. */
  space: number;
  /** Squares that a pen can have: at first, one more for so many farming levels, and at most. */
  pen: { first: number; levels: number; most: number };
  /** Its life in nights that the player slept: when it is grown up, when it has no more young, and when it ends. */
  life: { grown: number; old: number; ends: number };
  /** Nights that it carries a young one, and that it rests before, and after the last one. Hens lay eggs instead. */
  carries: { nights: number; first: number; rests: number } | null;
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
}

/** What the player learns from taking the meat of an animal in a pen. What it gives is in `QUARRIES`, as on a hunt. */
export const MEAT_XP = 12;
/** Animals that live with the player. */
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
    space: 1,
    pen: { first: 4, levels: 2, most: 10 },
    life: { grown: 4, old: 40, ends: 50 },
    carries: null,
    xp: 6,
    coins: 48,
    walk: 0.75,
    run: 3.4,
    roams: 4.2,
    radius: 0.26,
    reach: 0.85,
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
    space: 2,
    pen: { first: 8, levels: 2, most: 14 },
    life: { grown: 8, old: 78, ends: 120 },
    carries: { nights: 5, first: 2, rests: 5 },
    xp: 16,
    coins: 100,
    walk: 0.85,
    run: 3.6,
    roams: 5.5,
    radius: 0.5,
    reach: 1.2,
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
    space: 3,
    pen: { first: 9, levels: 2, most: 15 },
    life: { grown: 10, old: 95, ends: 150 },
    carries: { nights: 7, first: 2, rests: 5 },
    xp: 10,
    coins: 160,
    walk: 1.1,
    run: 4,
    roams: 6.5,
    radius: 0.72,
    reach: 1.55,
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

/** A pen may hold so many times what it has room for. Then nobody has young ones. */
export const CROWD = 2;

/** Being friends is its own reward. */
export const BOND = {
  /** Petting counts once a day for each animal. So often makes a heart. */
  perHeart: 3,
  hearts: 5,
  xp: 2,
  /** Part of the friendship that goes on with the young one that takes over. */
  handedOn: 0.5,
};
export const YOUNG = {
  /** Coats: the last one is rare. The others mostly come from the parents. */
  coats: 4,
  rare: 0.04,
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
