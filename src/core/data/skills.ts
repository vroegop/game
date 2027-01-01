import type { GoodId } from './goods';
import type { DeedId } from './quests';

export const SKILLS = {
  woodcutting: { name: 'Woodcutting', gives: 'Chop faster, later more wood' },
  mining: { name: 'Mining', gives: 'Mine faster, later more ore' },
  smelting: { name: 'Smelting', gives: 'Melt better metals' },
  smithing: { name: 'Smithing', gives: 'Forge better tools and armour' },
  building: { name: 'Building', gives: 'Helpers bring back more' },
  farming: { name: 'Farming', gives: 'Work the land faster, on more land' },
  fishing: { name: 'Fishing', gives: 'More time for a perfect pull' },
  hunting: { name: 'Hunting', gives: 'Quieter steps, a steadier bow' },
  cooking: { name: 'Cooking', gives: 'Better meals, and more a day' },
  /** What the player can carry, and which tools they can hold. */
  carrying: { name: 'Strength', gives: 'Hold better tools, carry more' },
  /** Making things of leather and cloth, bows and staffs, and what they use up. */
  crafting: { name: 'Crafting', gives: 'Make bows, staffs and clothes' },
  /** Every foe that falls trains this, whatever weapon hit it. */
  combat: { name: 'Combat', gives: 'More hearts, better boosts' },
  swords: { name: 'Swords', gives: 'Hit harder with a sword' },
  archery: { name: 'Archery', gives: 'Hit harder with a bow' },
  magic: { name: 'Magic', gives: 'Stronger spells, and new ones' },
} as const;
export type SkillId = keyof typeof SKILLS;
/** They only count in a fight. */
export const FIGHTING: readonly SkillId[] = ['combat', 'swords', 'archery', 'magic'];
/** What a skill has to be before something opens. */
export interface Needs {
  skill: SkillId;
  level: number;
  /** Whoever did this before there were levels for it may go on. */
  unless?: DeedId;
}
export const SKILL_IDS = Object.keys(SKILLS) as SkillId[];

/**
 * XP for the next level: `base` for the first one, and `growth` times as much for every one after it.
 * The first `early` steps grow faster, so a new player is quick to see something and later levels take their time.
 */
export const LEVEL_XP = { base: 50, early: 8, earlyGrowth: 1.2, growth: 1.1 };
/** Levels make work faster up to `most`. Every level after that gives more wood and ore instead, on average. */
export const WORK = { perLevel: 0.025, most: 0.25, extraPerLevel: 0.02 };
/** How much harder every level of a weapon hits. */
export const WEAPON_PER_LEVEL = 0.1;

/** What trees, rocks and fish give stands with them, in gathering.ts and fishing.ts. */
export const XP = {
  smelt: {
    bar: 60,
    bronzebar: 110,
    ironbar: 255,
    steelbar: 540,
    goldbar: 420,
    froststeelbar: 1500,
    embersteelbar: 3300,
    starbar: 5250,
  },
  /** By tier. */
  forge: [0, 0, 200, 500, 1200, 5000, 8000, 18000, 32000],
  build: 10,
  room: 40,
  storage: 20,
  /** A longer queue. */
  station: 40,
  /** Trees and rocks also make strong, by this part of the XP that they give. */
  labour: 0.1,
  /** For every piece that the player brings to a chest, on board or to where it is used. Better materials are heavier. */
  stow: {
    oak: 2,
    tin: 2,
    willow: 3,
    iron: 3,
    amberwood: 4,
    gold: 4,
    blossom: 5,
    crystal: 5,
    frostpine: 6,
    starwood: 7,
    star: 8,
  } as Partial<Record<GoodId, number>>,
  ship: 60,
  harbor: 100,
  plant: 10,
  dock: 120,
  repairStep: 30,
  repair: 120,
  /** For every blow in the rubble of an entrance. */
  rubble: 2,
  kill: 10,
  boss: 60,
};
