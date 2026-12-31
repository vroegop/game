import { TIER, type Tier } from './crafting';
import type { WoodId } from './goods';
import type { Needs } from './skills';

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
  'oak',
  'willow',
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
  'starPine',
] as const;
export type TreeKind = (typeof TREE_KINDS)[number];

interface Timber {
  gives: WoodId;
  /** How many logs with a flint axe. */
  yields: number;
  hits: number;
  /** The axe that is needed at least. Without a tier a sharp flint will do. */
  tier: Tier;
  /** The skill level that it takes. */
  needs?: Needs;
  xp: number;
}
const woodcutting = (level: number): Needs => ({ skill: 'woodcutting', level });
/** The better the wood, the harder the tree. */
export const TIMBER: Record<WoodId, Timber> = {
  wood: { gives: 'wood', yields: 2, hits: 8, tier: 0, xp: 40 },
  oak: { gives: 'oak', yields: 2, hits: 10, tier: TIER.copper, needs: woodcutting(10), xp: 70 },
  willow: { gives: 'willow', yields: 2, hits: 12, tier: TIER.bronze, needs: woodcutting(20), xp: 150 },
  amberwood: { gives: 'amberwood', yields: 2, hits: 14, tier: TIER.iron, needs: woodcutting(30), xp: 250 },
  blossom: {
    gives: 'blossom',
    yields: 2,
    hits: 16,
    tier: TIER.iron,
    needs: { ...woodcutting(40), unless: 'blossom' },
    xp: 500,
  },
  frostpine: { gives: 'frostpine', yields: 2, hits: 28, tier: TIER.steel, needs: woodcutting(50), xp: 1100 },
  starwood: {
    gives: 'starwood',
    yields: 2,
    hits: 64,
    tier: TIER.embersteel,
    needs: woodcutting(60),
    xp: 2200,
  },
};
/** Trees of better wood. All others give plain wood. */
const BETTER: Partial<Record<TreeKind, WoodId>> = {
  oak: 'oak',
  willow: 'willow',
  autumnRound: 'amberwood',
  autumnBlock: 'amberwood',
  blossomRound: 'blossom',
  blossomBlock: 'blossom',
  snowPine: 'frostpine',
  starPine: 'starwood',
};
/** What comes out of a tree, and what it takes. */
export const timberOf = (kind: TreeKind): Timber => TIMBER[BETTER[kind] ?? 'wood'];
/** Oaks and willows stand in the meadows, and willows wherever there is water this close. `groves` says what every next grove is. */
export const WOODS = { byWater: 9, groves: ['oak', 'willow', 'oak', null] } as const;
/** What a seed grows into on Homestead Isle. On a far island it becomes a tree of that island. */
export const PLANTED_KINDS: readonly TreeKind[] = ['pine', 'round', 'block'];

/** A sharp flint in the hand fells the first tree, slower than an axe. */
export const FLINT_POWER = 1.75;

interface RockInfo {
  hits: number;
  yields: number;
  tier: Tier;
  needs?: Needs;
  xp: number;
}
const mining = (level: number, unless: 'tin' | 'iron' | 'gold' | 'crystal' | 'star'): Needs => ({
  skill: 'mining',
  level,
  unless,
});
/**
 * `tier` is the pickaxe that is needed at least, and every next kind takes one blow more with that one.
 * `yields` is an average, before `TOOL_YIELD`. The part behind the point is a chance of one more.
 */
export const ROCKS: Record<'stone' | 'ore' | 'tin' | 'iron' | 'gold' | 'crystal' | 'star', RockInfo> = {
  stone: { hits: 10, yields: 2, tier: TIER.flint, xp: 40 },
  ore: { hits: 10, yields: 2.5, tier: TIER.flint, xp: 40 },
  tin: { hits: 12, yields: 1.25, tier: TIER.copper, needs: mining(10, 'tin'), xp: 90 },
  iron: { hits: 14, yields: 1.5, tier: TIER.bronze, needs: mining(20, 'iron'), xp: 170 },
  gold: { hits: 24, yields: 2.5, tier: TIER.iron, needs: mining(30, 'gold'), xp: 300 },
  crystal: { hits: 36, yields: 2, tier: TIER.steel, needs: mining(40, 'crystal'), xp: 800 },
  /** Mining opens them before anyone can melt them, because the metal of level 50 has no ore of its own. */
  star: { hits: 80, yields: 2, tier: TIER.embersteel, needs: mining(50, 'star'), xp: 2200 },
};
export type RockKind = keyof typeof ROCKS;
export const ROCK_KINDS = Object.keys(ROCKS) as RockKind[];
/**
 * Where stars fell in the Highlands: rocks in a small crater, with starwood around them. Every night one more falls
 * into a crater that is not full.
 */
export const CRATERS = { count: 6, stars: 3, trees: 6, room: 5.5 };
/** A vein is a large rock that takes three times the work and gives four times as much. */
export const VEIN = { hits: 3, yields: 4, size: 1.65 };

/** A standing tree drops a seed on the ground now and then, so a felled forest can always come back. */
export const SEED_FALL = { every: 30, most: 4, reach: 30 };
/** So many goods stay on the ground. Beyond that the oldest go, or a save would grow without end. */
export const MOST_LYING = 120;
