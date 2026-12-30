import { TIER, type Tier } from './crafting';
import type { GoodId } from './goods';

/** How far from a tree or rock the hero starts to work on it by themselves. */
export const REACH = 3.1;
/** How far away a tapped tree or rock may be, and how far beside it a finger may land. */
export const TAP_REACH = 7;
export const TAP_SLACK = 0.6;
/** A finger on a tree covers this height, and on a rock only this part of it. */
export const TAP_HEIGHT = 2.6;
export const TAP_ROCK = 0.35;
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
  /** How many logs with a flint axe. */
  yields: number;
  hits: number;
  /** The axe that is needed at least. Without a tier a sharp flint will do. */
  tier: Tier;
  xp: number;
}
const PLAIN: Timber = { gives: 'wood', yields: 2, hits: 8, tier: 0, xp: 40 };
const BLOSSOM: Timber = { gives: 'blossom', yields: 2, hits: 15, tier: TIER.iron, xp: 70 };
/** What comes out of a tree, and what it takes. */
export const timberOf = (kind: TreeKind): Timber => (kind.startsWith('blossom') ? BLOSSOM : PLAIN);
/** What a seed grows into on Homestead Isle. On a far island it becomes a tree of that island. */
export const PLANTED_KINDS: readonly TreeKind[] = ['pine', 'round', 'block'];

/** A sharp flint in the hand fells the first tree, slower than an axe. */
export const FLINT_POWER = 1.75;

/**
 * `tier` is the pickaxe that is needed at least, and every next kind takes one blow more with that one.
 * `yields` is an average, before `TOOL_YIELD`. The part behind the point is a chance of one more.
 */
export const ROCKS = {
  stone: { hits: 10, yields: 2, tier: TIER.flint, xp: 40 },
  ore: { hits: 10, yields: 2.5, tier: TIER.flint, xp: 40 },
  tin: { hits: 12, yields: 1.25, tier: TIER.copper, xp: 45 },
  iron: { hits: 14, yields: 1.5, tier: TIER.bronze, xp: 55 },
  gold: { hits: 24, yields: 2.5, tier: TIER.iron, xp: 70 },
  crystal: { hits: 36, yields: 2, tier: TIER.gold, xp: 100 },
} as const satisfies Partial<Record<GoodId, { hits: number; yields: number; tier: Tier; xp: number }>>;
export type RockKind = keyof typeof ROCKS;
/** A vein is a large rock that takes three times the work and gives four times as much. */
export const VEIN = { hits: 3, yields: 4, size: 1.65 };

/** A standing tree drops a seed on the ground now and then, so a felled forest can always come back. */
export const SEED_FALL = { every: 30, most: 4, reach: 30 };
/** So many goods stay on the ground. Beyond that the oldest go, or a save would grow without end. */
export const MOST_LYING = 120;
