/** Everything that goes in the backpack and the chest. Stowing follows this order. */
export const GOODS = {
  wood: { name: 'Wood' },
  stone: { name: 'Stone' },
  ore: { name: 'Copper ore' },
  bar: { name: 'Copper bar' },
  iron: { name: 'Iron ore' },
  ironbar: { name: 'Iron bar' },
  stick: { name: 'Stick' },
  flint: { name: 'Flint' },
} as const;

export type GoodId = keyof typeof GOODS;
export const GOOD_IDS = Object.keys(GOODS) as GoodId[];
/** An amount per kind of goods: a price, a stock, or what is missing. */
export type Goods = Partial<Record<GoodId, number>>;
/** What can lie on the ground. Seeds are not goods: they take no space. */
export type LooseId = GoodId | 'seed';

export const entries = (goods: Goods) => Object.entries(goods) as [GoodId, number][];
export const total = (goods: Goods) => Object.values(goods).reduce((a, b) => a + b, 0);

/** What fits on the hero's back. */
export const PACK_SIZE = 10;
/** Backpack and chest together, per chest level. */
export const CAPACITY = [10, 30, 60, 120, 240] as const;
/** Wood for chest level 1, 2, 3 and 4. */
export const CHEST_COST = [8, 20, 40, 80] as const;
