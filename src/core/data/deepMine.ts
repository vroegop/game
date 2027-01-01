import { TIER, type Tier } from './crafting';
import type { GoodId, Goods } from './goods';
import type { FolkId } from './folk';
import type { HelperId } from './helpers';
import type { DeedId } from './quests';
import type { StoneId } from './stones';

/** Who can work in the mine: helpers, and neighbours who live with the player. */
export type MinerId = HelperId | FolkId;

interface LayerInfo {
  name: string;
  /** What the player reads when they see it for the first time. */
  text: string;
  /** Metres below the ground where it ends, at a wall that only the player breaks. The last one never ends. */
  to: number;
  /** How much longer a metre takes than in the first layer. */
  tough: number;
  stone: StoneId;
  /** What the crew digs up, and how likely compared to the others. Goods that the player does not know stay away. */
  goods: readonly { good: GoodId; share: number; after?: DeedId }[];
  /** What it takes to break through the wall above it. */
  opens?: { cost: Goods; pick: Tier };
}

/**
 * The Deep Mine, from the top down. A new layer goes before the last one, which has no end.
 * It gives plain ore and metal, and never the best of it. That stays something to go out for.
 */
export const LAYERS = [
  {
    name: 'Old tunnels',
    text: 'The miners left in a hurry. Their lamps still hang here',
    to: 15,
    tough: 1,
    stone: 'amber',
    goods: [
      { good: 'stone', share: 4 },
      { good: 'ore', share: 4 },
      { good: 'tin', share: 2, after: 'tin' },
    ],
  },
  {
    name: 'Iron seams',
    text: 'Dark bands of iron, as far as the light goes',
    to: 40,
    tough: 2.5,
    stone: 'moonstone',
    goods: [
      { good: 'stone', share: 2 },
      { good: 'tin', share: 3, after: 'tin' },
      { good: 'iron', share: 5, after: 'iron' },
    ],
    opens: { cost: { oak: 12, nails: 12 }, pick: TIER.bronze },
  },
  {
    name: 'Root caves',
    text: 'The roots of the Great Oak reach all the way down here',
    to: 80,
    tough: 5,
    stone: 'jade',
    goods: [
      { good: 'ore', share: 3 },
      { good: 'tin', share: 3, after: 'tin' },
      { good: 'iron', share: 4, after: 'iron' },
    ],
    opens: { cost: { willow: 12, nails: 16 }, pick: TIER.iron },
  },
  {
    name: 'Drowned caves',
    text: 'A lake without a shore. Something glitters in it',
    to: 140,
    tough: 7,
    stone: 'aquamarine',
    goods: [
      { good: 'stone', share: 2 },
      { good: 'iron', share: 6, after: 'iron' },
      { good: 'gold', share: 2, after: 'gold' },
    ],
    opens: { cost: { willow: 16, ironbar: 4 }, pick: TIER.iron },
  },
  {
    name: 'Sunken halls',
    text: 'Somebody lived here, long before the village',
    to: 220,
    tough: 9,
    stone: 'sapphire',
    goods: [
      { good: 'ore', share: 3 },
      { good: 'iron', share: 4, after: 'iron' },
      { good: 'gold', share: 3, after: 'gold' },
    ],
    opens: { cost: { amberwood: 16, steelbar: 3 }, pick: TIER.steel },
  },
  {
    name: 'Crystal springs',
    text: 'Warm water, and walls that sing when you touch them',
    to: 320,
    tough: 11,
    stone: 'amethyst',
    goods: [
      { good: 'iron', share: 5, after: 'iron' },
      { good: 'gold', share: 3, after: 'gold' },
      { good: 'crystal', share: 2, after: 'crystal' },
    ],
    opens: { cost: { blossom: 12, steelbar: 6 }, pick: TIER.steel },
  },
  {
    name: 'The endless deep',
    text: 'Nobody knows how far it goes. The stones down here shine by themselves',
    to: Infinity,
    tough: 13,
    stone: 'diamond',
    goods: [
      { good: 'iron', share: 4, after: 'iron' },
      { good: 'gold', share: 4, after: 'gold' },
      { good: 'crystal', share: 2, after: 'crystal' },
    ],
    opens: { cost: { frostpine: 12, froststeelbar: 4 }, pick: TIER.froststeel },
  },
] as const satisfies readonly LayerInfo[];
export const layerInfo = (i: number): LayerInfo => LAYERS[i]!;
/** Metres below the ground where a layer begins. */
export const layerFrom = (i: number): number => (i ? layerInfo(i - 1).to : 0);

/** What makes the mine better, step by step. The first number of each is how it starts. */
export const MINE_UPGRADES = {
  picks: {
    name: 'Better picks',
    /** How fast a miner works. */
    values: [1, 1.25, 1.5, 1.8, 2.2],
    costs: [
      { wood: 15, bar: 8 },
      { oak: 15, bronzebar: 10 },
      { willow: 15, ironbar: 12 },
      { amberwood: 15, steelbar: 12 },
    ],
  },
  cart: {
    name: 'Larger cart',
    /** Pieces that fit in it. Precious stones always do. */
    values: [60, 100, 160, 240, 360],
    costs: [
      { oak: 20, nails: 20 },
      { willow: 20, ironbar: 4 },
      { amberwood: 20, steelbar: 4 },
      { blossom: 20, froststeelbar: 4 },
    ],
  },
  lamps: {
    name: 'Brighter lamps',
    /** How likely a piece is a precious stone. */
    values: [0.066, 0.085, 0.105, 0.125, 0.15],
    costs: [
      { stone: 15, bar: 6 },
      { nails: 20, bronzebar: 8 },
      { steelbar: 4, goldbar: 4 },
      { goldbar: 6, crystal: 8 },
    ],
  },
  lift: {
    name: 'Stronger lift',
    /** How many people can work down there. */
    values: [1, 2, 3],
    costs: [
      { oak: 20, nails: 20, ironbar: 5 },
      { amberwood: 20, nails: 40, steelbar: 8 },
    ],
  },
} as const satisfies Record<string, { name: string; values: readonly number[]; costs: readonly Goods[] }>;
export type MineUpgradeId = keyof typeof MINE_UPGRADES;
export const MINE_UPGRADE_IDS = Object.keys(MINE_UPGRADES) as MineUpgradeId[];
export const mineUpgrade = (
  id: MineUpgradeId,
): { name: string; values: readonly number[]; costs: readonly Goods[] } => MINE_UPGRADES[id];

export const DEEP_MINE = {
  /** Seconds that one miner needs for a piece, so the first cart is full after four hours. */
  piece: 240,
  /** Seconds for a metre of the first layer. */
  metre: 120,
  /** In the endless deep a metre takes twice as long after this many. */
  tougher: 300,
  /** How often a stone is the one of the layer, and not one from higher up. */
  own: 0.6,
  /** The first piece ever is the stone of the first layer, and comes after this part of the usual time. */
  first: 0.25,
  /** Every so many metres of the endless deep the crew finds an old chest with stones. */
  chest: { every: 50, stones: 5 },
  /** Blows that break the wall to the next layer. */
  blows: 7,
  /** XP for that, for every layer that is open already. */
  xp: 250,
  /** Gems that lie behind it. */
  gems: 5,
  /** A meal for the crew: how much faster they are, for how many seconds, and how many fit in the basket. */
  lunch: { meal: 'minerstew', pace: 1.5, lasts: 2 * 3600, most: 4 },
} as const;
