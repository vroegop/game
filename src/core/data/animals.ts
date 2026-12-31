import type { GoodId, Goods } from './goods';

/** Where cows graze on the isles, and how many. Saves count them in this order, so new herds come at the end. */
export const HERDS: readonly { at: readonly [x: number, z: number]; cows: number }[] = [
  // Mill Meadows, in sight of who walks east from the first camp.
  { at: [34, 8], cows: 4 },
  { at: [70, 44], cows: 4 },
  { at: [118, 76], cows: 3 },
  // Whispering Pines and the Highlands.
  { at: [-22, -136], cows: 3 },
  { at: [66, -216], cows: 4 },
  // Amber Woods and the lakes.
  { at: [210, -112], cows: 4 },
  { at: [322, -164], cows: 4 },
  // The Golden Coast and Blossom Isle.
  { at: [-114, 224], cows: 4 },
  { at: [-106, 308], cows: 3 },
  { at: [230, 284], cows: 4 },
];

export const COW = {
  /** What it leaves behind. */
  gives: { beef: 1, hide: 1 } satisfies Goods,
  milk: 'milk' satisfies GoodId,
  /** Farming teaches how to treat an animal, and a fight with one makes a little stronger. */
  milkXp: 10,
  blowXp: 2,
  fallXp: 4,
  /** Blows with bare hands or flint. Every tier of the weapon adds a part of a blow. */
  health: 5,
  perTier: 0.2,
  /** Seconds in peace until it is well again. */
  heals: 15,
  /** How far it goes from the middle of the herd, and how far the herd runs from a fight. */
  roams: 8,
  flees: 13,
  walk: 1.15,
  run: 5.2,
  /** From this close it stops to look at the hero. */
  notices: 4.5,
} as const;
