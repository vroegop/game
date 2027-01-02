import type { Goods, GoodId } from './goods';
import type { SkillId } from './skills';

/** Tool tiers, from none to the best. Flint is what everyone starts with, and copper is the first metal. */
export const TIERS = [
  '',
  'Flint',
  'Copper',
  'Bronze',
  'Iron',
  'Steel',
  'Froststeel',
  'Embersteel',
  'Starmetal',
] as const;
export type Tier = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
/** The tiers by name, for rules that ask for one. */
export const TIER = {
  flint: 1,
  copper: 2,
  bronze: 3,
  iron: 4,
  steel: 5,
  froststeel: 6,
  embersteel: 7,
  starmetal: 8,
} as const;
export const BEST_TIER = (TIERS.length - 1) as Tier;
/** What one blow of an axe or pickaxe does. Up to bronze all are equally fast. */
export const TOOL_POWER = [0, 2, 2, 2, 3, 4, 6, 8, 11] as const satisfies Record<Tier, number>;
/** How much more comes out of a tree or rock. Copper and bronze give more, and better tools are faster. */
export const TOOL_YIELD = [1, 1, 1.2, 1.4, 1.4, 1.4, 1.4, 1.6, 1.8] as const satisfies Record<Tier, number>;
/** The first axe is a flint that gets its handle from the first tree. The pickaxe is made from these. */
export const FLINT_PICK_COST: Goods = { flint: 1, wood: 2 };

interface Smelting {
  gives: GoodId;
  needs: Goods;
  /** Seconds. */
  time: number;
  /** Smelting level that it takes. */
  level: number;
  /** It takes embers of a Great Fire that burns. */
  embers?: boolean;
}
/** Two minutes more for every metal, so bars are made while the player does something else. */
export const SMELT = {
  ore: { gives: 'bar', needs: { ore: 3, wood: 1 }, time: 60, level: 1 },
  tin: { gives: 'bronzebar', needs: { ore: 4, tin: 2, wood: 1 }, time: 120, level: 10 },
  iron: { gives: 'ironbar', needs: { iron: 4, wood: 1 }, time: 240, level: 20 },
  /** Hard wood burns hot enough to make steel. */
  steel: { gives: 'steelbar', needs: { iron: 4, oak: 3 }, time: 360, level: 30 },
  /** For furniture, houses and ships, never for tools. */
  gold: { gives: 'goldbar', needs: { gold: 4, wood: 1 }, time: 360, level: 30 },
  froststeel: { gives: 'froststeelbar', needs: { steelbar: 1, crystal: 4, wood: 1 }, time: 480, level: 40 },
  /** Embers of a Great Fire go into the furnace with it, so that has to burn first. */
  embersteel: {
    gives: 'embersteelbar',
    needs: { froststeelbar: 1, frostpine: 4 },
    time: 600,
    level: 50,
    embers: true,
  },
  starmetal: { gives: 'starbar', needs: { star: 5, starwood: 1 }, time: 720, level: 60 },
} satisfies Record<string, Smelting>;
export type OreId = keyof typeof SMELT;
export const ORE_IDS = Object.keys(SMELT) as OreId[];
export type BarId = (typeof SMELT)[OreId]['gives'];
export const BAR_IDS = ORE_IDS.map((ore) => SMELT[ore].gives);
/** Best metal first. */
export const SMELT_ORDER: readonly OreId[] = [
  'starmetal',
  'embersteel',
  'froststeel',
  'steel',
  'gold',
  'iron',
  'tin',
  'ore',
];

/** Nails hold houses, furniture and ships of better wood together. They are how a smith learns the trade. */
export const NAILS = {
  bar: { gives: 4, xp: 80, level: 1 },
  bronzebar: { gives: 6, xp: 260, level: 10 },
  ironbar: { gives: 8, xp: 520, level: 20 },
  steelbar: { gives: 10, xp: 900, level: 30 },
  froststeelbar: { gives: 12, xp: 2200, level: 40 },
  embersteelbar: { gives: 14, xp: 4800, level: 50 },
} satisfies Partial<Record<BarId, { gives: number; xp: number; level: number }>>;
export type NailBarId = keyof typeof NAILS;
/** Arrows take plain wood and one bar for their tips. Better metal makes more tips. The level is of crafting. */
export const ARROWS = {
  bar: { gives: 15, xp: 80, level: 1 },
  bronzebar: { gives: 20, xp: 260, level: 10 },
  ironbar: { gives: 25, xp: 520, level: 20 },
  steelbar: { gives: 30, xp: 900, level: 30 },
  froststeelbar: { gives: 35, xp: 2200, level: 40 },
  embersteelbar: { gives: 40, xp: 4800, level: 50 },
} satisfies Record<NailBarId, { gives: number; xp: number; level: number }>;
export const ARROW_WOOD = 2;
export const arrowCost = (bar: NailBarId): Goods => ({ wood: ARROW_WOOD, [bar]: 1 });
/** Feathers on ten arrows that are there already. They fly further, in a hunt and in a fight, and are shot first. */
export const FEATHERED = {
  cost: { arrow: 10, feather: 2 },
  gives: 10,
  xp: 60,
  level: 1,
  further: 1.25,
} as const satisfies { cost: Goods; gives: number; xp: number; level: number; further: number };
/** Every kind of arrow, the best one first. */
export const ARROW_IDS = ['featherarrow', 'arrow'] as const satisfies readonly GoodId[];
export type ArrowId = (typeof ARROW_IDS)[number];
/** Runes are cut out of stone. A bit of ice crystal in the ink makes three times as many. The level is of crafting. */
export const RUNES = {
  plain: { cost: { stone: 4 }, gives: 12, xp: 60, level: 1 },
  crystal: { cost: { stone: 4, crystal: 1 }, gives: 35, xp: 700, level: 30 },
} as const satisfies Record<string, { cost: Goods; gives: number; xp: number; level: number }>;
export type RuneId = keyof typeof RUNES;
export const RUNE_IDS = Object.keys(RUNES) as RuneId[];
/** Made once, and never used up. Studs and cloth cannot do without it. */
export const NEEDLE = { cost: { ironbar: 1 }, level: 20, xp: 400 } as const satisfies {
  cost: Goods;
  level: number;
  xp: number;
};
export const NAIL_BAR_IDS = Object.keys(NAILS) as NailBarId[];
/** Hammer blows for the nails of one bar. */
export const NAIL_BLOWS = 2;
/**
 * The strength that it takes to hold something of a tier. Half of what the other skills ask, because every level
 * also makes the backpack larger.
 */
export const HOLD = [1, 1, 1, 5, 10, 15, 20, 25, 30] as const satisfies Record<Tier, number>;

interface Forging {
  /** When it is not called after its metal. */
  name?: string;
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
/**
 * Every tier takes the wood of its level for the handle. A vein holds enough ore for a few bars, so a tool is worth
 * about one good trip to a mining site.
 */
export const FORGE = {
  axe: {
    name: 'axe',
    gives: 'Fells trees faster',
    tiers: {
      2: { cost: { bar: 5 }, gives: 'More wood from trees' },
      3: { cost: { bronzebar: 6, oak: 2 }, level: 11, gives: 'Even more wood from trees' },
      4: { cost: { ironbar: 8, willow: 3 }, level: 21 },
      5: { cost: { steelbar: 10, amberwood: 4 }, level: 31 },
      6: { cost: { froststeelbar: 10, blossom: 4 }, level: 41 },
      7: { cost: { embersteelbar: 10, frostpine: 5 }, level: 51 },
      8: { cost: { starbar: 12, starwood: 5 }, level: 61 },
    },
  },
  pick: {
    name: 'pickaxe',
    gives: 'Breaks rocks faster',
    tiers: {
      2: { cost: { bar: 5 }, gives: 'Breaks tin, more from rocks' },
      3: { cost: { bronzebar: 6, oak: 2 }, level: 10, gives: 'Breaks iron, more from rocks' },
      4: { cost: { ironbar: 8, willow: 3 }, level: 20 },
      5: { cost: { steelbar: 10, amberwood: 4 }, level: 30 },
      6: { cost: { froststeelbar: 10, blossom: 4 }, level: 40 },
      7: { cost: { embersteelbar: 10, frostpine: 5 }, level: 50 },
      8: { cost: { starbar: 12, starwood: 5 }, level: 60 },
    },
  },
  hoe: {
    name: 'hoe',
    starts: 'farming',
    gives: 'Works the land, with a larger watering can',
    tiers: {
      2: { cost: { bar: 4, wood: 2 }, gives: 'Works the land. A watering can comes with it' },
      3: { cost: { bronzebar: 5, oak: 3 }, level: 12, gives: 'Two patches with every stroke' },
      4: { cost: { ironbar: 6, willow: 3 }, level: 22, gives: 'Three patches with every stroke' },
      5: { cost: { steelbar: 8, amberwood: 4 }, level: 32, gives: 'Four patches with every stroke' },
      6: { cost: { froststeelbar: 8, blossom: 4 }, level: 42, gives: 'Six patches with every stroke' },
      7: { cost: { embersteelbar: 8, frostpine: 5 }, level: 52, gives: 'Eight patches with every stroke' },
      8: { cost: { starbar: 10, starwood: 5 }, level: 62, gives: 'Ten patches with every stroke' },
    },
  },
  sword: {
    name: 'sword',
    gives: 'Hits harder in a fight',
    tiers: {
      2: { cost: { bar: 6 } },
      3: { cost: { bronzebar: 8, oak: 1 }, level: 13 },
      4: { cost: { ironbar: 10, willow: 1 }, level: 23 },
      5: { cost: { steelbar: 12, amberwood: 2 }, level: 33 },
      6: { cost: { froststeelbar: 12, blossom: 2 }, level: 43 },
      7: { cost: { embersteelbar: 12, frostpine: 2 }, level: 53 },
      8: { cost: { starbar: 14, starwood: 2 }, level: 63 },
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
    2: { cost: { bar: 5, wood: 3 }, level: 5, gives: 'More time for a perfect pull' },
    3: { cost: { bronzebar: 6, willow: 3 }, level: 15, gives: 'A big fish may slip once' },
    4: { cost: { ironbar: 8, amberwood: 4 }, level: 35, gives: 'Big fish give up a pull sooner' },
  },
};
/** The bow asks for crafting, and is named after its wood. The bar is for its tips and its grip. */
const BOW: GearInfo = {
  name: 'bow',
  gives: 'Hits from far away',
  skill: 'crafting',
  starts: 'archery',
  tiers: {
    2: { name: 'Bow', cost: { bar: 2, wood: 10 }, gives: 'Shoots arrows' },
    3: { name: 'Oak bow', cost: { bronzebar: 3, oak: 10 }, level: 10 },
    4: { name: 'Willow bow', cost: { ironbar: 4, willow: 12 }, level: 20 },
    5: { name: 'Amberwood bow', cost: { steelbar: 5, amberwood: 12 }, level: 30 },
    6: { name: 'Blossom bow', cost: { froststeelbar: 5, blossom: 12 }, level: 40 },
    7: { name: 'Frostpine bow', cost: { embersteelbar: 5, frostpine: 14 }, level: 50 },
    8: { name: 'Starwood bow', cost: { starbar: 6, starwood: 14 }, level: 60 },
  },
};
/** The staff is named after its wood too. The bar holds the stone at its top. */
const STAFF: GearInfo = {
  name: 'staff',
  gives: 'Casts spells in a fight',
  skill: 'crafting',
  starts: 'magic',
  tiers: {
    2: { name: 'Staff', cost: { bar: 2, wood: 8, stone: 6 } },
    3: { name: 'Oak staff', cost: { bronzebar: 3, oak: 10 }, level: 11 },
    4: { name: 'Willow staff', cost: { ironbar: 4, willow: 12 }, level: 21 },
    5: { name: 'Amberwood staff', cost: { steelbar: 4, amberwood: 12, crystal: 2 }, level: 31 },
    6: { name: 'Blossom staff', cost: { froststeelbar: 4, blossom: 12, crystal: 3 }, level: 41 },
    7: { name: 'Frostpine staff', cost: { embersteelbar: 4, frostpine: 14, crystal: 4 }, level: 51 },
    8: { name: 'Starwood staff', cost: { starbar: 5, starwood: 14, star: 4 }, level: 61 },
  },
};
/** Every tool that the anvil makes. Armour and jewelry are in `items.ts`, and so are the tools as items. */
export type WareId = GearId | 'bow' | 'staff' | 'rod';
export const WARE_IDS: readonly WareId[] = [...GEAR_IDS, 'bow', 'staff', 'rod'];
const WARES: Record<WareId, GearInfo> = { ...FORGE, bow: BOW, staff: STAFF, rod: ROD };
export const wareInfo = (id: WareId): GearInfo => WARES[id];
/** From which tier a rod does something. A better one does all that the older ones do. */
export const RODS = { window: { from: 2, adds: 0.16 }, slack: { from: 3 }, strong: { from: 4 } } as const;
/** Hammer blows it takes to forge something. */
export const FORGE_BLOWS = 3;
/** Seconds that what was made lies on the anvil before the hero takes it. */
export const FORGE_SHOWN = 1.6;
export const toolGives = (id: WareId, tier: Tier): string =>
  wareInfo(id).tiers[tier]?.gives ?? wareInfo(id).gives;

/** An anvil and its coal fire are one piece. This far from its middle they lie, to its right and its left. */
export const FORGE_SPOTS = { metal: 0.46, fire: -0.46 } as const;
