import type { Goods, GoodId } from './goods';

/** Tool tiers, from none to the best. */
export const TIERS = ['', 'Flint', 'Copper', 'Iron', 'Gold', 'Crystal'] as const;
export type Tier = 0 | 1 | 2 | 3 | 4 | 5;
export const BEST_TIER = (TIERS.length - 1) as Tier;
export const TOOL_POWER = [0, 2, 4, 7, 11, 16] as const satisfies Record<Tier, number>;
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
  gold: { gives: 'goldbar', needs: { gold: 2, wood: 1 }, time: 30 },
} satisfies Record<string, Smelting>;
export type OreId = keyof typeof SMELT;
export const ORE_IDS = Object.keys(SMELT) as OreId[];
export type BarId = (typeof SMELT)[OreId]['gives'];
export const BAR_IDS = ORE_IDS.map((ore) => SMELT[ore].gives);
/** Best metal first: a furnace takes iron before copper. */
export const SMELT_ORDER: readonly OreId[] = ['gold', 'iron', 'ore'];
export const FURNACE_QUEUE = 6;
/** One gem takes this off anything that takes time. */
export const GEM_SECONDS = 10;

interface Forging {
  cost: Goods;
  /** Smithing level that opens it. */
  level?: number;
}
interface GearInfo {
  name: string;
  gives: string;
  tiers: Partial<Record<Tier, Forging>>;
}
/** Gold needs blossom wood, and crystal needs gold: every far island has a part in the best gear. */
export const FORGE = {
  axe: {
    name: 'axe',
    gives: 'Fells trees faster',
    tiers: {
      2: { cost: { bar: 3 } },
      3: { cost: { ironbar: 3 } },
      4: { cost: { goldbar: 3, blossom: 4 }, level: 10 },
      5: { cost: { crystal: 6, goldbar: 2, blossom: 4 }, level: 17 },
    },
  },
  pick: {
    name: 'pickaxe',
    gives: 'Breaks rocks faster',
    tiers: {
      2: { cost: { bar: 3 } },
      3: { cost: { ironbar: 3 } },
      4: { cost: { goldbar: 3, blossom: 4 }, level: 9 },
      5: { cost: { crystal: 6, goldbar: 2, blossom: 4 }, level: 16 },
    },
  },
  sword: {
    name: 'sword',
    gives: 'Hits harder in the Wildlands',
    tiers: {
      2: { cost: { bar: 4 } },
      3: { cost: { ironbar: 4 } },
      4: { cost: { goldbar: 4, blossom: 2 }, level: 11 },
      5: { cost: { crystal: 8, goldbar: 2, blossom: 2 }, level: 18 },
    },
  },
  armor: {
    name: 'armour',
    gives: 'More hearts in the Wildlands',
    tiers: {
      3: { cost: { ironbar: 5 } },
      4: { cost: { goldbar: 6, blossom: 4 }, level: 12 },
      5: { cost: { crystal: 12, goldbar: 4 }, level: 20 },
    },
  },
} satisfies Record<string, GearInfo>;
export type GearId = keyof typeof FORGE;
export const GEAR_IDS = Object.keys(FORGE) as GearId[];
export const gearInfo = (id: GearId): GearInfo => FORGE[id];
export type Gear = Record<GearId, Tier>;
/** Hammer blows it takes to forge something. */
export const FORGE_BLOWS = 3;
