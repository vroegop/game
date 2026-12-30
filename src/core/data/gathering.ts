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

export const TREE = { hits: 6, wood: 4, seedChance: 0.1, growSeconds: 90 };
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
export const PLANTED_KINDS: readonly TreeKind[] = ['pine', 'round', 'block'];

/** A sharp flint in the hand fells the first tree, slower than an axe. */
export const FLINT_POWER = 1.5;

/** `tier` is the pickaxe that is needed at least. */
export const ROCKS = {
  stone: { hits: 8, yields: 4, tier: 1 },
  ore: { hits: 8, yields: 5, tier: 1 },
  iron: { hits: 14, yields: 5, tier: 2 },
} as const;
export type RockKind = keyof typeof ROCKS;
/** A vein is a large rock that takes three times the work and gives four times as much. */
export const VEIN = { hits: 3, yields: 4, size: 1.65 };

/** A standing tree drops a seed on the ground now and then, so a felled forest can always come back. */
export const SEED_FALL = { every: 30, most: 4, reach: 30 };
