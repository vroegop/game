/** Everything that goes in the backpack and the chest. Lists and stowing follow this order. */
export const GOODS = {
  wood: { name: 'Wood' },
  stone: { name: 'Stone' },
  ore: { name: 'Copper ore' },
  bar: { name: 'Copper bar' },
  tin: { name: 'Tin ore' },
  bronzebar: { name: 'Bronze bar' },
  iron: { name: 'Iron ore' },
  ironbar: { name: 'Iron bar' },
  blossom: { name: 'Blossom wood' },
  gold: { name: 'Gold ore' },
  goldbar: { name: 'Gold bar' },
  crystal: { name: 'Ice crystal' },
  flint: { name: 'Flint' },
  ember: { name: 'Ember stone' },
  cog: { name: 'Old gear' },
  glass: { name: 'Spirit glass' },
  string: { name: 'String' },
  carrot: { name: 'Carrots' },
  potato: { name: 'Potatoes' },
  onion: { name: 'Onions' },
  tomato: { name: 'Tomatoes' },
  wheat: { name: 'Wheat' },
  pumpkin: { name: 'Pumpkins' },
  flour: { name: 'Flour' },
  worm: { name: 'Worm' },
  glowcap: { name: 'Glowcap' },
  fish: { name: 'Fish' },
  grilled: { name: 'Grilled fish' },
  platter: { name: 'Fish platter' },
  stew: { name: 'Fish stew' },
  roast: { name: 'Blossom roast' },
  feast: { name: 'Feast' },
  carrotsoup: { name: 'Carrot soup' },
  minerstew: { name: 'Miner’s stew' },
  fisherpie: { name: 'Fisher’s pie' },
  tomatosoup: { name: 'Tomato soup' },
  bread: { name: 'Fresh bread' },
  pumpkinpie: { name: 'Pumpkin pie' },
} as const;

export type GoodId = keyof typeof GOODS;
export const GOOD_IDS = Object.keys(GOODS) as GoodId[];
/** Only the captains of the Wildlands have these. There is always room for them. */
export const PART_IDS = ['ember', 'cog', 'glass'] as const satisfies readonly GoodId[];
export type PartId = (typeof PART_IDS)[number];
export const isPart = (good: GoodId): good is PartId => (PART_IDS as readonly GoodId[]).includes(good);
/** An amount per kind of goods: a price, a stock, or what is missing. */
export type Goods = Partial<Record<GoodId, number>>;
/** What can lie on the ground. Seeds are not goods: they take no space. */
export type LooseId = GoodId | 'seed';

export const entries = (goods: Goods) => Object.entries(goods) as [GoodId, number][];
export const total = (goods: Goods) => Object.values(goods).reduce((a, b) => a + b, 0);

/**
 * How much of one kind of goods the player can own, carried and stored together: without a chest,
 * with one, and after each upgrade. Every kind has its own limit, so a lot of wood never blocks stone.
 */
export const STORAGE = [10, 20, 40, 80, 160, 320] as const;
/** A clockwork chest holds this many times as much of everything. */
export const GREAT_CHEST = 1.5;
/** Gems for each upgrade, on top of a full stock of the goods themselves. */
export const UPGRADE_GEMS = [5, 15, 40, 100] as const;
