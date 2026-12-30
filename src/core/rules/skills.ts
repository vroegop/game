import {
  CARRY,
  COMBAT_PER_LEVEL,
  HEARTS,
  LEVEL_XP,
  SKILL_IDS,
  SPEED_PER_LEVEL,
  SWORD_POWER,
  type Needs,
  type SkillId,
  type Tier,
} from '../data';

export type Xp = Record<SkillId, number>;
export const noXp = (): Xp => ({
  woodcutting: 0,
  mining: 0,
  smithing: 0,
  building: 0,
  farming: 0,
  fishing: 0,
  cooking: 0,
  carrying: 0,
  combat: 0,
});

/** The level for an amount of XP, and how far along the next one is (0 to 1). */
export function levelOf(xp: number): { level: number; progress: number } {
  let level = 1;
  let need = LEVEL_XP.base;
  while (xp >= need) {
    xp -= need;
    level += 1;
    need = Math.round(LEVEL_XP.base * LEVEL_XP.growth ** (level - 1));
  }
  return { level, progress: xp / need };
}

/** Whether skills are good enough for something. */
export const meets = (xp: Xp, needs?: Needs) => !needs || levelOf(xp[needs.skill]).level >= needs.level;

export const workSpeed = (xp: number) => 1 + (levelOf(xp).level - 1) * SPEED_PER_LEVEL;

/** Pieces that fit in the backpack. */
export const carryWith = (xp: number) => CARRY.first + (levelOf(xp).level - 1) * CARRY.perLevel;

/** Levels gained in all skills together. */
export const levelsGained = (xp: Xp) => SKILL_IDS.reduce((sum, id) => sum + levelOf(xp[id]).level - 1, 0);

export function maxHearts(combatXp: number, armor: Tier): number {
  const grown = HEARTS.base + Math.floor((levelOf(combatXp).level - 1) / HEARTS.everyLevels);
  return Math.min(HEARTS.most, grown) + HEARTS.armor[armor];
}

export const strikePower = (combatXp: number, sword: Tier) =>
  SWORD_POWER[sword] * (1 + (levelOf(combatXp).level - 1) * COMBAT_PER_LEVEL);
