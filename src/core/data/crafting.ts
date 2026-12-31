import type { Goods, GoodId } from './goods';
import type { SkillId } from './skills';

/** Tool tiers, from none to the best. Flint is what everyone starts with, and copper is the first metal. */
export const TIERS = ['', 'Flint', 'Copper', 'Bronze', 'Iron', 'Gold', 'Crystal'] as const;
export type Tier = 0 | 1 | 2 | 3 | 4 | 5 | 6;
/** The tiers by name, for rules that ask for one. */
export const TIER = { flint: 1, copper: 2, bronze: 3, iron: 4, gold: 5, crystal: 6 } as const;
export const BEST_TIER = (TIERS.length - 1) as Tier;
/** What one blow of an axe or pickaxe does. Up to bronze all are equally fast. */
export const TOOL_POWER = [0, 2, 2, 2, 3, 4, 6] as const satisfies Record<Tier, number>;
/** How much more comes out of a tree or rock. Copper and bronze give more, and better tools are faster. */
export const TOOL_YIELD = [1, 1, 1.2, 1.4, 1.4, 1.4, 1.4] as const satisfies Record<Tier, number>;
/** The first axe is a flint that gets its handle from the first tree. The pickaxe is made from these. */
export const FLINT_PICK_COST: Goods = { flint: 1, wood: 2 };

interface Smelting {
  gives: GoodId;
  needs: Goods;
  /** Seconds. */
  time: number;
  /** Smelting level that it takes. */
  level: number;
}
export const SMELT = {
  ore: { gives: 'bar', needs: { ore: 2, wood: 1 }, time: 8, level: 1 },
  tin: { gives: 'bronzebar', needs: { ore: 2, tin: 1, wood: 1 }, time: 11, level: 4 },
  iron: { gives: 'ironbar', needs: { iron: 2, wood: 1 }, time: 14, level: 7 },
  gold: { gives: 'goldbar', needs: { gold: 2, wood: 1 }, time: 30, level: 10 },
} satisfies Record<string, Smelting>;
export type OreId = keyof typeof SMELT;
export const ORE_IDS = Object.keys(SMELT) as OreId[];
export type BarId = (typeof SMELT)[OreId]['gives'];
export const BAR_IDS = ORE_IDS.map((ore) => SMELT[ore].gives);
/** Best metal first. */
export const SMELT_ORDER: readonly OreId[] = ['gold', 'iron', 'tin', 'ore'];
/** Bars that wait in a furnace. A twin furnace melts two at a time, and holds twice as many. */
export const FURNACE_QUEUE = 6;
/** One gem takes this off anything that takes time. */
export const GEM_SECONDS = 10;

/** Nails hold houses, furniture and ships of better wood together. They are how a smith learns the trade. */
export const NAILS = {
  bar: { gives: 4, xp: 10, level: 1 },
  bronzebar: { gives: 6, xp: 16, level: 3 },
  ironbar: { gives: 8, xp: 24, level: 7 },
} satisfies Partial<Record<BarId, { gives: number; xp: number; level: number }>>;
export type NailBarId = keyof typeof NAILS;
export const NAIL_BAR_IDS = Object.keys(NAILS) as NailBarId[];
/** Hammer blows for the nails of one bar. */
export const NAIL_BLOWS = 2;
/** The strength that it takes to hold something of a tier. */
export const HOLD = [1, 1, 1, 3, 5, 8, 12] as const satisfies Record<Tier, number>;

interface Forging {
  cost: Goods;
  /** Smithing level that opens it, or a level of the `skill` of the thing. */
  level?: number;
  /** What this tier does, when that is not what the others do. */
  gives?: string;
}
interface GearInfo {
  name: string;
  gives: string;
  /** Whose levels open it. Without one it is smithing. */
  skill?: SkillId;
  /** The skill that begins with the first one. The anvil shows it on top until then. */
  starts?: SkillId;
  tiers: Partial<Record<Tier, Forging>>;
}
/** Every tier takes the wood of its time for the handle. Crystal needs gold too: every far island has a part in the best. */
export const FORGE = {
  axe: {
    name: 'axe',
    gives: 'Fells trees faster',
    tiers: {
      2: { cost: { bar: 3 }, gives: 'More wood from trees' },
      3: { cost: { bronzebar: 3, oak: 2 }, level: 3, gives: 'Even more wood from trees' },
      4: { cost: { ironbar: 3, willow: 3 }, level: 7 },
      5: { cost: { goldbar: 3, maple: 4 }, level: 10 },
      6: { cost: { crystal: 6, goldbar: 2, blossom: 4 }, level: 15 },
    },
  },
  pick: {
    name: 'pickaxe',
    gives: 'Breaks rocks faster',
    tiers: {
      2: { cost: { bar: 3 }, gives: 'Breaks tin, more from rocks' },
      3: { cost: { bronzebar: 3, oak: 2 }, level: 3, gives: 'Breaks iron, more from rocks' },
      4: { cost: { ironbar: 3, willow: 3 }, level: 7 },
      5: { cost: { goldbar: 3, maple: 4 }, level: 10 },
      6: { cost: { crystal: 6, goldbar: 2, blossom: 4 }, level: 14 },
    },
  },
  hoe: {
    name: 'hoe',
    starts: 'farming',
    gives: 'Works the land, with a larger watering can',
    tiers: {
      2: { cost: { bar: 2, wood: 2 }, gives: 'Works the land. A watering can comes with it' },
      3: { cost: { bronzebar: 2, oak: 3 }, level: 3, gives: 'Two beds with every stroke' },
      4: { cost: { ironbar: 2, willow: 3 }, level: 7, gives: 'Three beds with every stroke' },
      5: { cost: { goldbar: 2, maple: 4 }, level: 10, gives: 'Four beds with every stroke' },
      6: { cost: { crystal: 5, goldbar: 2, blossom: 4 }, level: 15, gives: 'Six beds with every stroke' },
    },
  },
  sword: {
    name: 'sword',
    gives: 'Hits harder in the Wildlands',
    tiers: {
      2: { cost: { bar: 4 } },
      3: { cost: { bronzebar: 4, oak: 1 }, level: 3 },
      4: { cost: { ironbar: 4, willow: 1 }, level: 7 },
      5: { cost: { goldbar: 4, maple: 2 }, level: 11 },
      6: { cost: { crystal: 8, goldbar: 2, blossom: 2 }, level: 16 },
    },
  },
  armor: {
    name: 'armour',
    gives: 'More hearts in the Wildlands',
    tiers: {
      4: { cost: { ironbar: 5 }, level: 7 },
      5: { cost: { goldbar: 7 }, level: 12 },
      6: { cost: { crystal: 12, goldbar: 4 }, level: 18 },
    },
  },
} satisfies Record<string, GearInfo>;
export type GearId = keyof typeof FORGE;
export const GEAR_IDS = Object.keys(FORGE) as GearId[];
export const gearInfo = (id: GearId): GearInfo => FORGE[id];
export type Gear = Record<GearId, Tier>;
/**
 * The rod is not gear: the first one is made by the river. The anvil makes it better, and fishing opens that.
 * What a rod does is in `RODS`.
 */
const ROD: GearInfo = {
  name: 'rod',
  gives: 'Catches fish',
  skill: 'fishing',
  tiers: {
    2: { cost: { bar: 3, wood: 3 }, level: 5, gives: 'More time for a perfect pull' },
    3: { cost: { bronzebar: 4, willow: 3 }, level: 15, gives: 'Big fish may slip once more' },
    4: { cost: { ironbar: 6, maple: 4 }, level: 35, gives: 'Big fish give up a pull sooner' },
  },
};
/** Everything that the anvil makes better. */
export type WareId = GearId | 'rod';
export const WARE_IDS: readonly WareId[] = [...GEAR_IDS, 'rod'];
export const wareInfo = (id: WareId): GearInfo => (id === 'rod' ? ROD : gearInfo(id));
/** From which tier a rod does something. A better one does all that the older ones do. */
export const RODS = { window: { from: 2, adds: 0.08 }, slack: { from: 3 }, strong: { from: 4 } } as const;
/** Hammer blows it takes to forge something. */
export const FORGE_BLOWS = 3;
export const gearGives = (id: WareId, tier: Tier): string =>
  wareInfo(id).tiers[tier]?.gives ?? wareInfo(id).gives;
