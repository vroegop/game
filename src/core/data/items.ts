import { FORGE, HOLD, TIERS, toolGives, WARE_IDS, wareInfo, type Tier, type WareId } from './crafting';
import { entries, type GoodId, type Goods } from './goods';
import { XP, type Needs } from './skills';
import { WORTH } from './surprises';

/** What the hero wears by body part, the head first. All five of one metal are a set. */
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

/** What something does in a fight and on foot. Armour for another way to fight needs one more line here. */
export interface Stats {
  /** So many of these are a heart: `ARMOUR_PER_HEART`. */
  armour?: number;
  /** Part that blows are harder, such as 0.1. */
  power?: number;
  /** Part that the hero walks faster. */
  pace?: number;
}
/** What jewelry does, away from fights. Parts, except for `pack`, which is in pieces. */
export type JewelPerk = 'rocks' | 'trees' | 'helpers' | 'fish' | 'harvest' | 'pack';

export const ARMOUR_PER_HEART = 10;
/** Part that blows are harder in five pieces of one metal. */
export const SET_POWER = 0.1;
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

interface JewelInfo {
  name: string;
  slot: JewelSlot;
  cost: Goods;
  level: number;
  perk: JewelPerk;
  power: number;
  text: string;
}
/** Gold is soft and useless for tools, and just right for this. */
const JEWELS = {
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

export type ItemId = `${WareId}${Exclude<Tier, 0>}` | `${ArmourSlot}${Metal}` | JewelId;
/** Everything there is to know about a kind of item. Something that is found or won simply has no `forge`. */
export interface ItemInfo {
  id: ItemId;
  name: string;
  slot: SlotId;
  /** How good it is among what fits in the same slot. Jewelry has none: every piece does something else. */
  tier: Tier;
  gives: string;
  stats: Stats;
  perk?: { id: JewelPerk; power: number };
  forge?: { cost: Goods; needs: readonly Needs[]; xp: number };
  /** Coins that the trader pays. */
  worth: number;
}

const percent = (part: number) => `${Math.round(part * 100)}%`;
const STAT_WORDS: Record<keyof Stats, (n: number) => string> = {
  armour: (n) => `Armour ${n}`,
  power: (n) => `Hits ${percent(n)} harder`,
  pace: (n) => `Walk ${percent(n)} faster`,
};
const worthOf = (cost: Goods) =>
  Math.max(1, Math.round(entries(cost).reduce((sum, [good, n]) => sum + (WORTH[good] ?? 1) * n, 0) * RESALE));
/** A bar gives the same XP in armour as in a tool. */
const barXp = (tier: Metal) => XP.forge[tier]! / Object.values(FORGE.axe.tiers[tier].cost)[0]!;

function collect(): Partial<Record<ItemId, ItemInfo>> {
  const all: Partial<Record<ItemId, ItemInfo>> = {};
  const add = (item: ItemInfo) => (all[item.id] = item);
  for (const slot of WARE_IDS) {
    const { name, tiers, skill = 'smithing' } = wareInfo(slot);
    for (const tier of [1, ...METALS] as Exclude<Tier, 0>[]) {
      const forging = tiers[tier];
      // Of flint there is only an axe and a pickaxe, and the first rod.
      if (!forging && (tier > 1 || slot === 'hoe' || slot === 'sword')) continue;
      const needs: Needs[] = [{ skill, level: forging?.level ?? 1 }];
      // A rod weighs next to nothing.
      if (slot !== 'rod') needs.push({ skill: 'carrying', level: HOLD[tier] });
      add({
        id: `${slot}${tier}`,
        name: slot === 'rod' && tier === 1 ? 'Fishing rod' : `${TIERS[tier]} ${name}`,
        slot,
        tier,
        gives: toolGives(slot, tier),
        stats: {},
        ...(forging && { forge: { cost: forging.cost, needs, xp: XP.forge[tier]! } }),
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
        gives: STAT_WORDS[stat](gives[i]!),
        stats: { [stat]: gives[i]! },
        forge: {
          cost,
          needs: [
            { skill: 'smithing', level },
            { skill: 'carrying', level: HOLD[tier] },
          ],
          xp: Math.round(barXp(tier) * bars[i]!),
        },
        worth: worthOf(cost),
      });
    }
  }
  for (const id of JEWEL_IDS) {
    const { name, slot, cost, level, perk, power, text } = JEWELS[id];
    add({
      id,
      name,
      slot,
      tier: 0,
      gives: text,
      stats: {},
      perk: { id: perk, power },
      forge: { cost, needs: [{ skill: 'smithing', level }], xp: level * 160 },
      worth: worthOf(cost),
    });
  }
  return all;
}
const ITEMS = collect() as Record<ItemId, ItemInfo>;
export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];
export const itemInfo = (id: ItemId): ItemInfo => ITEMS[id];
/** What fits in a slot and can be forged, the simplest first. */
export const forgedFor = (slot: SlotId): ItemInfo[] =>
  ITEM_IDS.map(itemInfo).filter((item) => item.slot === slot && item.forge);
/** A tool or a piece of armour of some metal. Null when there is none. */
export const itemOf = (slot: SlotId, tier: Tier): ItemInfo | null =>
  ITEMS[`${slot}${tier}` as ItemId] ?? null;
/** Five pieces of one metal. */
export const suitOf = (tier: Tier): ItemId[] => ARMOUR_SLOTS.map((slot) => `${slot}${tier}` as ItemId);
