import { FORGE, HOLD, TIER, TIERS, toolGives, WARE_IDS, wareInfo, type Tier, type WareId } from './crafting';
import { entries, total, type GoodId, type Goods } from './goods';
import { XP, type Needs, type SkillId } from './skills';
import type { StonePerk } from './stones';
import { WORTH } from './surprises';
import type { Fighting } from './wildlands';

/** What the hero wears by body part, the head first. All five of one kind are a set. */
export const ARMOUR_SLOTS = ['helmet', 'plate', 'gloves', 'legs', 'boots'] as const;
export type ArmourSlot = (typeof ARMOUR_SLOTS)[number];
export const JEWEL_SLOTS = ['necklace', 'ring'] as const;
export type JewelSlot = (typeof JEWEL_SLOTS)[number];
/** One thing fits in each. Tools can only be swapped, because without them there is nothing to do. */
export type SlotId = WareId | ArmourSlot | JewelSlot;
export const SLOT_IDS: readonly SlotId[] = [...ARMOUR_SLOTS, ...JEWEL_SLOTS, ...WARE_IDS];
export const SLOTS: Record<SlotId, string> = {
  helmet: 'Head',
  plate: 'Chest',
  gloves: 'Hands',
  legs: 'Legs',
  boots: 'Feet',
  necklace: 'Necklace',
  ring: 'Ring',
  sword: 'Sword',
  bow: 'Bow',
  staff: 'Staff',
  axe: 'Axe',
  pick: 'Pickaxe',
  hoe: 'Hoe',
  rod: 'Rod',
};
export const isToolSlot = (slot: SlotId): slot is WareId => (WARE_IDS as readonly SlotId[]).includes(slot);
export const isArmourSlot = (slot: SlotId): slot is ArmourSlot =>
  (ARMOUR_SLOTS as readonly SlotId[]).includes(slot);

export const isJewelSlot = (slot: SlotId): slot is JewelSlot =>
  (JEWEL_SLOTS as readonly SlotId[]).includes(slot);

/** What something does in a fight and on foot. Armour for another way to fight needs one more line here, in
 * `STAT_WORDS` and in `POWER_OF`. */
export interface Stats {
  /** So many of these are a heart: `ARMOUR_PER_HEART`. */
  armour?: number;
  /** Part that blows with a sword are harder, such as 0.1. */
  power?: number;
  /** The same for arrows. */
  aim?: number;
  /** The same for spells. */
  spell?: number;
  /** Part that the hero walks faster. */
  pace?: number;
}
/** What jewelry does, away from fights. Parts, except for `pack`, which is in pieces. */
export type JewelPerk = 'harvest' | StonePerk;

export const ARMOUR_PER_HEART = 10;
/** What armour is made of, and so which way to fight it is for. */
export const MAKES = {
  metal: { name: 'Metal', by: 'melee' },
  leather: { name: 'Leather', by: 'ranged' },
  cloth: { name: 'Cloth', by: 'magic' },
} as const satisfies Record<string, { name: string; by: Fighting }>;
export type Make = keyof typeof MAKES;
/** Which stat makes a way to fight stronger. */
export const POWER_OF = { melee: 'power', ranged: 'aim', magic: 'spell' } as const satisfies Record<
  Fighting,
  keyof Stats
>;
/** Part that blows are harder in five pieces of the same kind, for the way to fight that it is made for. */
export const SET_POWER = 0.1;
/** Every piece of metal makes shooting and casting this much slower. */
export const METAL_SLOWS = 0.04;
/** Places in the gear bag, which weighs nothing, and in the gear chests, which all open the same storage. */
export const GEAR_BAG = 20;
export const GEAR_CHEST = 80;
/** Part of what the material is worth that the trader pays. */
export const RESALE = 0.75;

const METAL_BARS = {
  2: 'bar',
  3: 'bronzebar',
  4: 'ironbar',
  5: 'steelbar',
  6: 'froststeelbar',
  7: 'embersteelbar',
  8: 'starbar',
} as const satisfies Partial<Record<Tier, GoodId>>;
type Metal = keyof typeof METAL_BARS;
/** Every metal that armour is made of, from copper on. */
export const METALS = Object.keys(METAL_BARS).map(Number) as Metal[];

interface ArmourInfo {
  name: string;
  /** By metal, from copper on. A whole suit of iron takes 25 bars. */
  bars: readonly number[];
  /** Smithing level for copper and bronze. Every metal after that opens ten levels later. */
  levels: readonly [copper: number, bronze: number];
  stat: keyof Stats;
  /** By metal, from copper on. */
  gives: readonly number[];
}
const ARMOUR: Record<ArmourSlot, ArmourInfo> = {
  helmet: {
    name: 'helmet',
    bars: [3, 4, 5, 6, 6, 6, 6],
    levels: [4, 14],
    stat: 'armour',
    gives: [3, 6, 9, 12, 15, 18, 21],
  },
  plate: {
    name: 'chestplate',
    bars: [5, 6, 8, 9, 9, 9, 10],
    levels: [6, 15],
    stat: 'armour',
    gives: [4, 8, 12, 16, 20, 24, 28],
  },
  gloves: {
    name: 'gauntlets',
    bars: [2, 2, 3, 3, 3, 3, 4],
    levels: [2, 13],
    stat: 'power',
    gives: [0.04, 0.08, 0.12, 0.16, 0.2, 0.24, 0.28],
  },
  legs: {
    name: 'legguards',
    bars: [3, 4, 5, 6, 6, 6, 6],
    levels: [5, 15],
    stat: 'armour',
    gives: [3, 6, 9, 12, 15, 18, 21],
  },
  boots: {
    name: 'boots',
    bars: [2, 3, 4, 4, 4, 4, 4],
    levels: [3, 14],
    stat: 'pace',
    gives: [0.02, 0.03, 0.04, 0.05, 0.06, 0.07, 0.08],
  },
};

/** Leather comes plain first, and from iron on with studs. There is none of bronze. */
const STUDS = [2, 4, 5, 6, 7, 8] as const;
type Studs = (typeof STUDS)[number];
interface LeatherInfo {
  name: string;
  hides: number;
  /** Bars for the studs, from iron on. */
  bars: number;
  /** Crafting level for plain leather. Iron studs open twenty levels later, and every metal after that ten. */
  level: number;
  stats: Partial<Record<keyof Stats, readonly number[]>>;
}
/** It protects about two thirds as well as metal, walks faster, and is for who shoots. */
const LEATHER: Record<ArmourSlot, LeatherInfo> = {
  helmet: { name: 'hood', hides: 1, bars: 3, level: 4, stats: { armour: [2, 6, 8, 10, 12, 14] } },
  plate: { name: 'jerkin', hides: 2, bars: 4, level: 5, stats: { armour: [3, 8, 10, 13, 16, 18] } },
  gloves: {
    name: 'gloves',
    hides: 1,
    bars: 2,
    level: 1,
    stats: { aim: [0.05, 0.12, 0.16, 0.2, 0.24, 0.28] },
  },
  legs: { name: 'leggings', hides: 2, bars: 3, level: 3, stats: { armour: [2, 6, 8, 10, 12, 14] } },
  boots: {
    name: 'soft boots',
    hides: 1,
    bars: 2,
    level: 2,
    stats: { pace: [0.04, 0.07, 0.09, 0.11, 0.13, 0.15] },
  },
};

/** Cloth takes the needle, so it comes with iron. It is plain first, and has a trim of metal from steel on. */
const TRIMS = [4, 5, 6, 7, 8] as const;
type Trim = (typeof TRIMS)[number];
interface ClothInfo {
  name: string;
  cloth: number;
  /** Bars for the trim, from steel on. */
  bars: number;
  /** Added to the crafting level of the metal. */
  level: number;
  stats: Partial<Record<keyof Stats, readonly number[]>>;
}
/** It protects half as well as metal, and is for who casts spells. */
const CLOTH: Record<ArmourSlot, ClothInfo> = {
  helmet: {
    name: 'hat',
    cloth: 1,
    bars: 2,
    level: 3,
    stats: { armour: [4, 5, 6, 8, 9], spell: [0.04, 0.05, 0.06, 0.07, 0.08] },
  },
  plate: { name: 'robe', cloth: 3, bars: 3, level: 5, stats: { armour: [7, 9, 11, 13, 15] } },
  gloves: { name: 'mittens', cloth: 1, bars: 2, level: 1, stats: { spell: [0.1, 0.13, 0.16, 0.2, 0.24] } },
  legs: { name: 'trousers', cloth: 2, bars: 2, level: 4, stats: { armour: [4, 5, 6, 8, 9] } },
  boots: { name: 'shoes', cloth: 1, bars: 2, level: 2, stats: { pace: [0.06, 0.08, 0.1, 0.12, 0.14] } },
};

interface JewelInfo {
  name: string;
  slot: JewelSlot;
  cost: Goods;
  level: number;
  /** Without one it only holds a stone. */
  perk?: JewelPerk;
  power?: number;
  text: string;
}
/** Gold is soft and useless for tools, and just right for this. The plain ones come before it, for a first stone. */
const JEWELS = {
  plainring: {
    name: 'Plain ring',
    slot: 'ring',
    cost: { bronzebar: 2 },
    level: 10,
    text: 'Waits for a precious stone',
  },
  plainnecklace: {
    name: 'Plain necklace',
    slot: 'necklace',
    cost: { bronzebar: 3 },
    level: 13,
    text: 'Waits for a precious stone',
  },
  minerring: {
    name: 'Miner’s ring',
    slot: 'ring',
    cost: { goldbar: 3, ironbar: 2 },
    level: 31,
    perk: 'rocks',
    power: 0.1,
    text: '10% more from every rock',
  },
  forestring: {
    name: 'Forester’s ring',
    slot: 'ring',
    cost: { goldbar: 3, amberwood: 4 },
    level: 33,
    perk: 'trees',
    power: 0.1,
    text: '10% more from every tree',
  },
  harvestring: {
    name: 'Harvest ring',
    slot: 'ring',
    cost: { goldbar: 4, blossom: 4 },
    level: 40,
    perk: 'harvest',
    power: 0.15,
    text: '15% chance that a bed gives twice as much',
  },
  fishercharm: {
    name: 'Fisher’s pendant',
    slot: 'necklace',
    cost: { goldbar: 4, willow: 4 },
    level: 32,
    perk: 'fish',
    power: 0.2,
    text: 'Rare fish bite more often',
  },
  carrierchain: {
    name: 'Carrier’s chain',
    slot: 'necklace',
    cost: { goldbar: 5, steelbar: 2 },
    level: 36,
    perk: 'pack',
    power: 8,
    text: 'Room for 8 more in your backpack',
  },
  helperbell: {
    name: 'Helper’s bell',
    slot: 'necklace',
    cost: { goldbar: 6, crystal: 4 },
    level: 42,
    perk: 'helpers',
    power: 0.25,
    text: 'Helpers work 25% faster',
  },
} as const satisfies Record<string, JewelInfo>;
export type JewelId = keyof typeof JEWELS;
export const JEWEL_IDS = Object.keys(JEWELS) as JewelId[];

export type ItemId =
  | `${WareId}${Exclude<Tier, 0>}`
  | `${ArmourSlot}${Metal}`
  | `leather${ArmourSlot}${Studs}`
  | `cloth${ArmourSlot}${Trim}`
  | JewelId;
/** Everything there is to know about a kind of item. Something that is found or won simply has no `forge`. */
export interface ItemInfo {
  id: ItemId;
  name: string;
  slot: SlotId;
  /** How good it is among what fits in the same slot. Jewelry has none: every piece does something else. */
  tier: Tier;
  /** Of armour only. */
  make?: Make;
  gives: string;
  stats: Stats;
  perk?: { id: JewelPerk; power: number };
  /** `trains` is the skill that gets the XP. Studs take a needle. */
  forge?: { cost: Goods; needs: readonly Needs[]; xp: number; trains: SkillId; needle?: boolean };
  /** Coins that the trader pays. */
  worth: number;
}

const percent = (part: number) => `${Math.round(part * 100)}%`;
const STAT_WORDS: Record<keyof Stats, (n: number) => string> = {
  armour: (n) => `Armour ${n}`,
  power: (n) => `Sword hits ${percent(n)} harder`,
  aim: (n) => `Arrows hit ${percent(n)} harder`,
  spell: (n) => `Spells hit ${percent(n)} harder`,
  pace: (n) => `Walk ${percent(n)} faster`,
};
/** Juno does not trade in everything, such as hides. That counts for next to nothing. */
const worthOf = (cost: Goods) =>
  Math.max(1, Math.round(entries(cost).reduce((sum, [good, n]) => sum + (WORTH[good] ?? 1) * n, 0) * RESALE));
/** The part that a bow or a staff teaches of what a tool does. */
const BOW_XP = 0.6;
/** For a hide in a plain piece of leather. */
const LEATHER_XP = 30;
/** For a piece of cloth in something plain. */
const CLOTH_XP = 160;
/** A bar gives the same XP in armour as in a tool. */
const barXp = (tier: Metal) => XP.forge[tier]! / Object.values(FORGE.axe.tiers[tier].cost)[0]!;

function statsAt(by: LeatherInfo['stats'], i: number): Pick<ItemInfo, 'stats' | 'gives'> {
  const all = Object.entries(by).map(([stat, values]) => [stat, values[i]!]) as [keyof Stats, number][];
  return {
    stats: Object.fromEntries(all),
    gives: all.map(([stat, n]) => STAT_WORDS[stat](n)).join('. '),
  };
}

function collect(): Partial<Record<ItemId, ItemInfo>> {
  const all: Partial<Record<ItemId, ItemInfo>> = {};
  const add = (item: ItemInfo) => (all[item.id] = item);
  for (const slot of WARE_IDS) {
    const { name, tiers, skill = 'smithing' } = wareInfo(slot);
    for (const tier of [1, ...METALS] as Exclude<Tier, 0>[]) {
      const forging = tiers[tier];
      // Of flint there is only an axe and a pickaxe, and the first rod.
      if (!forging && (tier > 1 || !['axe', 'pick', 'rod'].includes(slot))) continue;
      const needs: Needs[] = [{ skill, level: forging?.level ?? 1 }];
      // A rod weighs next to nothing.
      if (slot !== 'rod') needs.push({ skill: 'carrying', level: HOLD[tier] });
      add({
        id: `${slot}${tier}`,
        name: forging?.name ?? (slot === 'rod' && tier === 1 ? 'Fishing rod' : `${TIERS[tier]} ${name}`),
        slot,
        tier,
        gives: toolGives(slot, tier),
        stats: {},
        ...(forging && {
          forge: {
            cost: forging.cost,
            needs,
            // Most of a bow and a staff is wood.
            xp: XP.forge[tier]! * (slot === 'bow' || slot === 'staff' ? BOW_XP : 1),
            trains: skill === 'crafting' ? skill : 'smithing',
          },
        }),
        worth: forging ? worthOf(forging.cost) : 1,
      });
    }
  }
  for (const slot of ARMOUR_SLOTS) {
    const { name, bars, levels, stat, gives } = ARMOUR[slot];
    for (const [i, tier] of METALS.entries()) {
      const cost: Goods = { [METAL_BARS[tier]]: bars[i]! };
      const level = levels[i] ?? levels[1] + 10 * (i - 1);
      add({
        id: `${slot}${tier}`,
        name: `${TIERS[tier]} ${name}`,
        slot,
        tier,
        make: 'metal',
        gives: STAT_WORDS[stat](gives[i]!),
        stats: { [stat]: gives[i]! },
        forge: {
          cost,
          needs: [
            { skill: 'smithing', level },
            { skill: 'carrying', level: HOLD[tier] },
          ],
          xp: Math.round(barXp(tier) * bars[i]!),
          trains: 'smithing',
        },
        worth: worthOf(cost),
      });
    }
    const leather = LEATHER[slot];
    for (const [i, tier] of STUDS.entries()) {
      const plain = tier === TIER.copper;
      const cost: Goods = { hide: leather.hides, ...(!plain && { [METAL_BARS[tier]]: leather.bars }) };
      add({
        id: `leather${slot}${tier}`,
        name: plain ? `Leather ${leather.name}` : `${TIERS[tier]} studded ${leather.name}`,
        slot,
        tier,
        make: 'leather',
        ...statsAt(leather.stats, i),
        forge: {
          cost,
          needs: [{ skill: 'crafting', level: plain ? leather.level : 10 * (tier - 2) + leather.level }],
          xp: plain ? LEATHER_XP * leather.hides : Math.round(barXp(tier) * leather.bars),
          trains: 'crafting',
          needle: !plain,
        },
        worth: worthOf(cost),
      });
    }
    const cloth = CLOTH[slot];
    for (const [i, tier] of TRIMS.entries()) {
      const plain = tier === TIER.iron;
      const cost: Goods = { cloth: cloth.cloth, ...(!plain && { [METAL_BARS[tier]]: cloth.bars }) };
      add({
        id: `cloth${slot}${tier}`,
        name: plain ? `Cloth ${cloth.name}` : `${TIERS[tier]} trimmed ${cloth.name}`,
        slot,
        tier,
        make: 'cloth',
        ...statsAt(cloth.stats, i),
        forge: {
          cost,
          needs: [{ skill: 'crafting', level: 10 * (tier - 2) + cloth.level }],
          xp: plain ? CLOTH_XP * cloth.cloth : Math.round(barXp(tier) * cloth.bars),
          trains: 'crafting',
          needle: true,
        },
        worth: worthOf(cost),
      });
    }
  }
  for (const id of JEWEL_IDS) {
    const { name, slot, cost, level, perk, power = 0, text }: JewelInfo = JEWELS[id];
    add({
      id,
      name,
      slot,
      tier: 0,
      gives: text,
      stats: {},
      ...(perk && { perk: { id: perk, power } }),
      forge: {
        cost,
        needs: [{ skill: 'smithing', level }],
        // A plain one teaches as much as its bars do in a tool.
        xp: perk ? level * 160 : Math.round(barXp(TIER.bronze) * total(cost)),
        trains: 'smithing',
      },
      worth: worthOf(cost),
    });
  }
  return all;
}
const ITEMS = collect() as Record<ItemId, ItemInfo>;
export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];
export const itemInfo = (id: ItemId): ItemInfo => ITEMS[id];
/** The tools or the metal for a slot, the simplest first. */
export const forgedFor = (slot: SlotId): ItemInfo[] =>
  ITEM_IDS.map(itemInfo).filter(
    (item) => item.slot === slot && item.forge && (!item.make || item.make === 'metal'),
  );
/** A tool or a piece of metal armour. Null when there is none. */
export const itemOf = (slot: SlotId, tier: Tier): ItemInfo | null =>
  ITEMS[`${slot}${tier}` as ItemId] ?? null;

export type SuitId = `metal${Metal}` | `leather${Studs}` | `cloth${Trim}`;
export interface SuitInfo {
  id: SuitId;
  make: Make;
  tier: Tier;
  /** Such as "Iron" or "Steel studded". */
  name: string;
  /** Five pieces, the head first. */
  items: readonly ItemId[];
}
function suitName(make: Make, tier: Metal): string {
  if (make === 'leather') return tier === TIER.copper ? 'Leather' : `${TIERS[tier]} studded`;
  if (make === 'cloth') return tier === TIER.iron ? 'Cloth' : `${TIERS[tier]} trimmed`;
  return TIERS[tier];
}
const suitOf = (make: Make, tier: Metal): SuitInfo => ({
  id: `${make}${tier}` as SuitId,
  make,
  tier,
  name: suitName(make, tier),
  items: ARMOUR_SLOTS.map((slot) => `${make === 'metal' ? '' : make}${slot}${tier}` as ItemId),
});
/** Everything that is a set when all five pieces of it are worn. */
const SUITS = Object.fromEntries(
  [
    ...METALS.map((tier) => suitOf('metal', tier)),
    ...STUDS.map((tier) => suitOf('leather', tier)),
    ...TRIMS.map((tier) => suitOf('cloth', tier)),
  ].map((suit) => [suit.id, suit]),
) as Record<SuitId, SuitInfo>;
export const SUIT_IDS = Object.keys(SUITS) as SuitId[];
export const suitInfo = (id: SuitId): SuitInfo => SUITS[id];
/** The suit that a piece of armour belongs to. */
export const suitWith = (id: ItemId): SuitInfo | null =>
  Object.values(SUITS).find(({ items }) => items.includes(id)) ?? null;
