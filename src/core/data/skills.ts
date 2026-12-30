export const SKILLS = {
  woodcutting: { name: 'Woodcutting', gives: 'Chop faster' },
  mining: { name: 'Mining', gives: 'Mine faster' },
  smithing: { name: 'Smithing', gives: 'Helpers work faster' },
  building: { name: 'Building', gives: 'Helpers work faster' },
  fishing: { name: 'Fishing', gives: 'Fish bite sooner' },
  cooking: { name: 'Cooking', gives: 'Better meals, and more a day' },
  combat: { name: 'Combat', gives: 'Hit harder, more hearts' },
} as const;
export type SkillId = keyof typeof SKILLS;
export const SKILL_IDS = Object.keys(SKILLS) as SkillId[];

/** XP for the next level = base * growth^(level - 1). */
export const LEVEL_XP = { base: 50, growth: 1.1 };
export const SPEED_PER_LEVEL = 0.04;
export const COMBAT_PER_LEVEL = 0.1;

export const XP = {
  tree: 40,
  rock: 40,
  smelt: 10,
  forge: 40,
  build: 10,
  room: 40,
  storage: 20,
  plant: 10,
  dock: 120,
  repairStep: 30,
  repair: 120,
  fish: 40,
  kill: 10,
  boss: 60,
};
