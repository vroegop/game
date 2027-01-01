import { isMeal, itemInfo, mealInfo, ORE_IDS, SMELT, usesOf, type GoodId, type Use } from '../data';
import type { HomeSim } from './home';

/** Whether the player could make or build it now, if they had the material. */
export function isUseOpen(home: HomeSim, use: Use): boolean {
  const { player, builder } = home;
  switch (use.type) {
    case 'piece':
      return builder.offers(use.id) && !home.lockOn(use.id);
    case 'item':
      return itemInfo(use.id).forge?.needs.every((needs) => player.meets(needs)) ?? true;
    case 'good': {
      if (isMeal(use.id)) return player.meets({ skill: 'cooking', level: mealInfo(use.id).level });
      const ore = ORE_IDS.find((id) => SMELT[id].gives === use.id);
      return !ore || player.meets({ skill: 'smelting', level: SMELT[ore].level });
    }
    default:
      return true;
  }
}

/**
 * What a material is for right now, and how much more of it opens later. Every kind of use has its first one before
 * any has its second, so that a few of them already show the variety.
 */
export function usesNow(home: HomeSim, good: GoodId): { now: Use[]; later: number } {
  const all = usesOf(good);
  const open = all.filter((use) => isUseOpen(home, use));
  const turn = (use: Use) => open.filter(({ type }) => type === use.type).indexOf(use);
  const now = open.toSorted((a, b) => turn(a) - turn(b));
  return { now, later: all.length - now.length };
}
