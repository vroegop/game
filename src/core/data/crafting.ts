import type { Goods, GoodId } from './goods';

/** Tool tiers: none, flint, copper, iron. */
export const TIERS = ['', 'Flint', 'Copper', 'Iron'] as const;
export type Tier = 0 | 1 | 2 | 3;
export const TOOL_POWER = [0, 2, 4, 7] as const;
/** The first axe is a flint that gets its handle from the first tree. The pickaxe is made from these. */
export const FLINT_PICK_COST: Goods = { flint: 1, wood: 2 };

interface Smelting {
  gives: GoodId;
  needs: Goods;
  /** Seconds. */
  time: number;
}
export const SMELT = {
  ore: { gives: 'bar', needs: { ore: 2, wood: 1 }, time: 8 },
  iron: { gives: 'ironbar', needs: { iron: 2, wood: 1 }, time: 14 },
} satisfies Record<string, Smelting>;
export type OreId = keyof typeof SMELT;
/** Best metal first: a furnace takes iron before copper. */
export const SMELT_ORDER: readonly OreId[] = ['iron', 'ore'];
export const FURNACE_QUEUE = 6;
/** One gem takes this off anything that takes time. */
export const GEM_SECONDS = 10;

export const FORGE = {
  axe: { name: 'axe', gives: 'Fells trees faster', cost: { 2: { bar: 3 }, 3: { ironbar: 3 } } },
  pick: { name: 'pickaxe', gives: 'Breaks rocks faster', cost: { 2: { bar: 3 }, 3: { ironbar: 3 } } },
  sword: { name: 'sword', gives: 'Hits harder in the Wildlands', cost: { 2: { bar: 4 }, 3: { ironbar: 4 } } },
  armor: { name: 'armour', gives: 'Two more hearts', cost: { 3: { ironbar: 5 } } },
} satisfies Record<string, { name: string; gives: string; cost: Partial<Record<Tier, Goods>> }>;
export type GearId = keyof typeof FORGE;
export const GEAR_IDS = Object.keys(FORGE) as GearId[];
export type Gear = Record<GearId, Tier>;
/** Hammer blows it takes to forge something. */
export const FORGE_BLOWS = 3;
