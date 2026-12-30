import type { Tier } from './crafting';
import type { GoodId } from './goods';

/** How far from a tree or rock the hero starts to work on it by themselves. */
export const REACH = 3.1;
/** How close they stand while working. */
export const WORK_DISTANCE = 0.72;
/** Seconds the thumb is off the screen before they start. */
export const SETTLE = 0.14;
/** Loose goods fly to the hero from this far. */
export const PICKUP = 3.6;
/** Flint is small and is picked up by walking close. */
export const PICKUP_SMALL = 1.9;
/** Goods from the hero's own work come from further, as long as they stand still. */
export const PICKUP_OWN = 9;

export const TREE = { seedChance: 0.1, growSeconds: 90 };
export const TREE_KINDS = [
  'pine',
  'pineTall',
  'round',
  'block',
  'cone',
  'autumnRound',
  'autumnBlock',
  'palm',
  'snowPine',
  'snowCone',
  'blossomRound',
  'blossomBlock',
] as const;
export type TreeKind = (typeof TREE_KINDS)[number];

interface Timber {
  gives: GoodId;
  /** How many logs. */
  yields: number;
  hits: number;
  /** The axe that is needed at least. Without a tier a sharp flint will do. */
  tier: Tier;
  xp: number;
}
const PLAIN: Timber = { gives: 'wood', yields: 4, hits: 6, tier: 0, xp: 40 };
const BLOSSOM: Timber = { gives: 'blossom', yields: 4, hits: 16, tier: 3, xp: 70 };
/** What comes out of a tree, and what it takes. */
export const timberOf = (kind: TreeKind): Timber => (kind.startsWith('blossom') ? BLOSSOM : PLAIN);
/** What a seed grows into on Homestead Isle. On a far island it becomes a tree of that island. */
export const PLANTED_KINDS: readonly TreeKind[] = ['pine', 'round', 'block'];

/** A sharp flint in the hand fells the first tree, slower than an axe. */
export const FLINT_POWER = 1.5;

/** `tier` is the pickaxe that is needed at least. */
export const ROCKS = {
  stone: { hits: 8, yields: 4, tier: 1, xp: 40 },
  ore: { hits: 8, yields: 5, tier: 1, xp: 40 },
  iron: { hits: 14, yields: 5, tier: 2, xp: 40 },
  gold: { hits: 21, yields: 5, tier: 3, xp: 70 },
  crystal: { hits: 33, yields: 4, tier: 4, xp: 100 },
} as const satisfies Partial<Record<GoodId, { hits: number; yields: number; tier: Tier; xp: number }>>;
export type RockKind = keyof typeof ROCKS;
/** A vein is a large rock that takes three times the work and gives four times as much. */
export const VEIN = { hits: 3, yields: 4, size: 1.65 };

/** A standing tree drops a seed on the ground now and then, so a felled forest can always come back. */
export const SEED_FALL = { every: 30, most: 4, reach: 30 };
