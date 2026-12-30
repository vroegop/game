export const SKILLS = {
  woodcutting: { name: 'Woodcutting', gives: 'Chop faster' },
  mining: { name: 'Mining', gives: 'Mine faster' },
  smithing: { name: 'Smithing', gives: 'Helpers work faster' },
  building: { name: 'Building', gives: 'Helpers work faster' },
  farming: { name: 'Farming', gives: 'Work the land faster, with more beds' },
  fishing: { name: 'Fishing', gives: 'More time for a perfect pull' },
  cooking: { name: 'Cooking', gives: 'Better meals, and more a day' },
  carrying: { name: 'Carrying', gives: 'More room in your backpack' },
  combat: { name: 'Combat', gives: 'Hit harder, more hearts' },
} as const;
export type SkillId = keyof typeof SKILLS;
/** What a skill has to be before something opens. */
export interface Needs {
  skill: SkillId;
  level: number;
}
export const SKILL_IDS = Object.keys(SKILLS) as SkillId[];

/** XP for the next level = base * growth^(level - 1). */
export const LEVEL_XP = { base: 50, growth: 1.1 };
export const SPEED_PER_LEVEL = 0.04;
export const COMBAT_PER_LEVEL = 0.1;

/** What trees, rocks and fish give stands with them, in gathering.ts and fishing.ts. */
export const XP = {
  smelt: { bar: 10, bronzebar: 13, ironbar: 15, goldbar: 40 },
  /** By tier. */
  forge: [0, 0, 40, 50, 60, 110, 160],
  build: 10,
  room: 40,
  storage: 20,
  /** For every piece that the player brings to a chest or on board. */
  stow: 1,
  ship: 60,
  harbor: 100,
  plant: 10,
  dock: 120,
  repairStep: 30,
  repair: 120,
  kill: 10,
  boss: 60,
};
