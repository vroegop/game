import { MEAL_IDS } from './food';
import type { DeedId } from './quests';
import type { SkillId } from './skills';

/** One thing to do for the mastery of a skill: a level to reach, or something to do so many times. */
export type Feat = { level: number } | { text: string; deed: DeedId; of: number };

/**
 * What it takes to master every skill. Five feats each, and every one is a star. The levels are behind the last thing that the
 * skill opens, so there is a goal when nothing opens any more. What the player did before counts too.
 */
export const MASTERY = {
  woodcutting: [
    { level: 30 },
    { text: 'Fell 300 trees', deed: 'tree', of: 300 },
    { text: 'Plant 25 trees', deed: 'plant', of: 25 },
    { text: 'Fell 25 starwoods', deed: 'starwood', of: 25 },
    { level: 65 },
  ],
  mining: [
    { level: 30 },
    { text: 'Break 500 loads of rock', deed: 'load', of: 500 },
    { text: 'Open 5 layers of the Deep Mine', deed: 'layer', of: 5 },
    { text: 'Mine 25 fallen stars', deed: 'star', of: 25 },
    { level: 65 },
  ],
  smelting: [
    { level: 30 },
    { text: 'Melt 300 bars', deed: 'bars', of: 300 },
    { text: 'Melt 40 bars of gold', deed: 'goldbars', of: 40 },
    { text: 'Melt 30 bars of starmetal', deed: 'starbars', of: 30 },
    { level: 65 },
  ],
  smithing: [
    { level: 30 },
    { text: 'Forge 500 nails', deed: 'nails', of: 500 },
    { text: 'Forge 20 pieces of armour, iron or better', deed: 'armor', of: 20 },
    { text: 'Forge 5 things of starmetal', deed: 'forge:starmetal', of: 5 },
    { level: 65 },
  ],
  building: [
    { level: 10 },
    { text: 'Close the walls of 10 houses', deed: 'room', of: 10 },
    { text: 'Give 40 walls or floors another style', deed: 'restyle', of: 40 },
    { text: 'Reach comfort 25', deed: 'furnish', of: 25 },
    { level: 20 },
  ],
  farming: [
    { level: 20 },
    { text: 'Harvest 300 beds', deed: 'harvest', of: 300 },
    { text: 'Grow 50 perfect crops', deed: 'perfect', of: 50 },
    { text: 'Have 10 young animals born', deed: 'young', of: 10 },
    { level: 35 },
  ],
  fishing: [
    { level: 30 },
    { text: 'Catch 300 fish', deed: 'fish', of: 300 },
    { text: 'Catch 10 fish in a row', deed: 'streak', of: 10 },
    { text: 'Catch all 5 legends', deed: 'legend', of: 5 },
    { level: 55 },
  ],
  hunting: [
    { level: 10 },
    { text: 'Bring home 40 deer and stags', deed: 'deer', of: 40 },
    { text: 'Bring home 15 stags', deed: 'stag', of: 15 },
    { text: 'Have the white stag bow to you 3 times', deed: 'whitestag', of: 3 },
    { level: 25 },
  ],
  cooking: [
    { level: 15 },
    { text: 'Cook 60 meals', deed: 'cooked', of: 60 },
    { text: 'Bake 20 loaves of bread', deed: 'bread', of: 20 },
    { text: 'Cook every meal there is', deed: 'meals', of: MEAL_IDS.length },
    { level: 30 },
  ],
  carrying: [
    { level: 20 },
    { text: 'Carry 2,500 pieces home', deed: 'hauled', of: 2500 },
    { text: 'Make more room in the chest 20 times', deed: 'upgrade', of: 20 },
    { text: 'Do 30 favours for neighbours', deed: 'favor', of: 30 },
    { level: 45 },
  ],
  crafting: [
    { level: 30 },
    { text: 'Make 1,000 arrows', deed: 'arrows', of: 1000 },
    { text: 'Make 500 runes', deed: 'runes', of: 500 },
    { text: 'Weave 60 pieces of cloth', deed: 'cloth', of: 60 },
    { level: 65 },
  ],
  combat: [
    { level: 12 },
    { text: 'Beat 150 skeletons with what they fear', deed: 'feared', of: 150 },
    { text: 'Win all 3 golden trophies', deed: 'golden', of: 3 },
    { text: 'Beat a dungeon of difficulty 8', deed: 'dungeon', of: 8 },
    { level: 35 },
  ],
  swords: [
    { level: 10 },
    { text: 'Beat 250 foes with your sword', deed: 'by:sword', of: 250 },
    { text: 'Land 100 perfect strikes', deed: 'perfectblow', of: 100 },
    { text: 'Beat 10 captains with your sword', deed: 'boss:sword', of: 10 },
    { level: 25 },
  ],
  archery: [
    { level: 10 },
    { text: 'Beat 250 foes with arrows', deed: 'by:bow', of: 250 },
    { text: 'Beat 50 mages with arrows', deed: 'fears:bow', of: 50 },
    { text: 'Beat 10 captains with your bow', deed: 'boss:bow', of: 10 },
    { level: 25 },
  ],
  magic: [
    { level: 10 },
    { text: 'Beat 250 foes with spells', deed: 'by:staff', of: 250 },
    { text: 'Beat 50 warriors with spells', deed: 'fears:staff', of: 50 },
    { text: 'Beat 10 captains with your staff', deed: 'boss:staff', of: 10 },
    { level: 25 },
  ],
} as const satisfies Record<SkillId, readonly [Feat, Feat, Feat, Feat, Feat]>;

/** So many stars give the cape of a skill, and all of them the cape of a master. */
export const CAPE_STARS = 3;
export const ALL_STARS = 5;
/** What the player can pick up for them, in gems. */
export const STAR_GEMS = { [CAPE_STARS]: 20, [ALL_STARS]: 60 } as const;
export type StarPrize = keyof typeof STAR_GEMS;

/** What somebody is called who mastered a skill. */
export const MASTERS: Record<SkillId, string> = {
  woodcutting: 'Master woodcutter',
  mining: 'Master miner',
  smelting: 'Master of the furnace',
  smithing: 'Master smith',
  building: 'Master builder',
  farming: 'Master farmer',
  fishing: 'Master fisher',
  hunting: 'Master hunter',
  cooking: 'Master cook',
  carrying: 'Strong as an ox',
  crafting: 'Master crafter',
  combat: 'Hero of the deep',
  swords: 'Master of swords',
  archery: 'Master archer',
  magic: 'Master mage',
};

/** Two capes that no single skill gives: for a full book, and for all skills mastered. */
export const GREAT_CAPES = {
  collector: {
    name: 'Cape of the collector',
    title: 'Collector of the Isles',
    how: 'Fill every page of your book',
  },
  keeper: { name: 'Cape of the keeper', title: 'Keeper of the Isles', how: 'Master every skill' },
} as const;
export type GreatCapeId = keyof typeof GREAT_CAPES;
export type CapeId = SkillId | GreatCapeId;
export const isGreatCape = (id: CapeId): id is GreatCapeId => id in GREAT_CAPES;
