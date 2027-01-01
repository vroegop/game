import {
  CARRY,
  HEARTS,
  LEVEL_XP,
  SKILL_IDS,
  WEAPON_PER_LEVEL,
  WORK,
  type Needs,
  type SkillId,
} from '../data';

export type Xp = Record<SkillId, number>;
export const noXp = (): Xp => ({
  woodcutting: 0,
  mining: 0,
  smelting: 0,
  smithing: 0,
  building: 0,
  farming: 0,
  fishing: 0,
  hunting: 0,
  cooking: 0,
  carrying: 0,
  crafting: 0,
  combat: 0,
  swords: 0,
  archery: 0,
  magic: 0,
});

/** XP to get from a level to the next one. */
export function xpAfter(level: number): number {
  const { base, early, earlyGrowth, growth } = LEVEL_XP;
  const steps = level - 1;
  return Math.round(base * earlyGrowth ** Math.min(steps, early) * growth ** Math.max(0, steps - early));
}

/** The level for an amount of XP, and how far along the next one is (0 to 1). */
export function levelOf(xp: number): { level: number; progress: number } {
  let level = 1;
  let need = xpAfter(level);
  while (xp >= need) {
    xp -= need;
    level += 1;
    need = xpAfter(level);
  }
  return { level, progress: xp / need };
}

/** Whether skills are good enough for something. */
export const meets = (xp: Xp, needs?: Needs) => !needs || levelOf(xp[needs.skill]).level >= needs.level;

export const workSpeed = (xp: number) => 1 + Math.min(WORK.most, (levelOf(xp).level - 1) * WORK.perLevel);
/** What to multiply the wood or ore with: more than 1 once levels no longer make work faster. */
export const workYield = (xp: number) =>
  1 + Math.max(0, levelOf(xp).level - 1 - WORK.most / WORK.perLevel) * WORK.extraPerLevel;

/** Pieces that fit in the backpack. */
export const carryWith = (xp: number) => CARRY.first + (levelOf(xp).level - 1) * CARRY.perLevel;

/** Levels gained in all skills together. */
export const levelsGained = (xp: Xp) => SKILL_IDS.reduce((sum, id) => sum + levelOf(xp[id]).level - 1, 0);

/** `armour` is the hearts that it gives. */
export function maxHearts(combatXp: number, armour = 0): number {
  const grown = HEARTS.base + Math.floor((levelOf(combatXp).level - 1) / HEARTS.everyLevels);
  return Math.min(HEARTS.most, grown) + armour;
}

/** What to multiply every hit with, by the XP of the skill for that weapon. */
export const weaponSkill = (xp: number) => 1 + (levelOf(xp).level - 1) * WEAPON_PER_LEVEL;
