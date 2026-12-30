import {
  BOOST_EVERY,
  BOOST_IDS,
  boostInfo,
  BOSS_EVERY,
  FOES,
  TOUGHER,
  type BoostId,
  type FoeKind,
} from '../data';
import type { Rng } from '../rng';

export interface Newcomer {
  kind: FoeKind;
  /** Carries a gem. */
  gem: boolean;
}

export const isBossWave = (n: number) => n % BOSS_EVERY === 0;
export const givesBoost = (n: number) => n % BOOST_EVERY === 0;
/** Foes get tougher after every captain. */
export const stageOf = (n: number) => Math.floor((n - 1) / BOSS_EVERY);

/** Who comes in wave n, in order. As many carry gems as the number of the wave, up to a limit. */
export function newWave(n: number, rng: Rng): Newcomer[] {
  const count = isBossWave(n) ? 3 + Math.floor(n / 2) : n + 2;
  const warriors = Math.min(0.55, (n - 2) * 0.1);
  const list = Array.from({ length: count }, (): Newcomer => ({
    kind: rng.next() < warriors ? 'warrior' : 'minion',
    gem: false,
  }));
  const carriers = Math.min(n, count, 4 + stageOf(n));
  for (const foe of rng.shuffle(list).slice(0, carriers)) foe.gem = true;
  return isBossWave(n) ? [{ kind: 'boss', gem: true }, ...list] : list;
}

/** Foes on the field at the same time, and seconds between two arrivals. */
export const mostAtOnce = (n: number) => Math.min(9, 2 + n);
export const arrivalGap = (n: number) => Math.max(0.5, 1.6 - n * 0.12);

export const foeHealth = (kind: FoeKind, n: number) =>
  FOES[kind].hp * (1 + stageOf(n) * 0.5) * (1 + (n - 1) * TOUGHER.hp);
export const foeWindup = (kind: FoeKind, n: number) =>
  FOES[kind].windup * Math.max(TOUGHER.fastest, 1 - n * TOUGHER.haste);
export const bossGems = (n: number) => 3 + stageOf(n);

/** Three to choose from. Some open with the combat level. */
export function offerBoosts(rng: Rng, taken: readonly BoostId[], level: number): BoostId[] {
  const open = BOOST_IDS.filter((id) => {
    const { once, level: needed = 1 } = boostInfo(id);
    return level >= needed && !(once && taken.includes(id));
  });
  return rng.shuffle(open).slice(0, 3);
}

/** What the player takes home. Being overwhelmed costs half the gems. */
export const gemsKept = (gems: number, safe: boolean) => (safe ? gems : Math.ceil(gems / 2));
