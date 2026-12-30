import {
  BOOST_EVERY,
  BOOST_IDS,
  boostInfo,
  BEST_RANK,
  BOSS_EVERY,
  CAPTAIN_IDS,
  PART_DROP,
  TOUGHER,
  type BoostId,
  type CaptainId,
  type FoeKind,
  type Rank,
} from '../data';
import type { Rng } from '../rng';

export interface Newcomer {
  kind: FoeKind;
  /** Carries a gem. */
  gem: boolean;
  /** Which captain it is. */
  captain?: CaptainId;
}

export const isBossWave = (n: number) => n % BOSS_EVERY === 0;
export const givesBoost = (n: number) => n % BOOST_EVERY === 0;
/** Foes get tougher after every captain. */
export const stageOf = (n: number) => Math.floor((n - 1) / BOSS_EVERY);

/** How strong the captain of wave n is. From the third on they are at their strongest. */
export const rankAt = (n: number) => Math.min(BEST_RANK, 1 + stageOf(n)) as Rank;
/** The hunted captain comes first, and the others take turns after it. */
export function captainAt(n: number, prey: CaptainId): CaptainId {
  const turn = CAPTAIN_IDS.indexOf(prey) + stageOf(n);
  return CAPTAIN_IDS[turn % CAPTAIN_IDS.length]!;
}
/** Parts that the captain of wave n leaves behind. */
export const partsAt = (n: number) => Math.min(PART_DROP.most, PART_DROP.base + stageOf(n));

/** Who comes in wave n, in order. As many carry gems as the number of the wave, up to a limit. */
export function newWave(n: number, rng: Rng, prey: CaptainId): Newcomer[] {
  const count = isBossWave(n) ? 3 + Math.floor(n / 2) : n + 2;
  const warriors = Math.min(0.55, (n - 2) * 0.1);
  const list = Array.from({ length: count }, (): Newcomer => ({
    kind: rng.next() < warriors ? 'warrior' : 'minion',
    gem: false,
  }));
  const carriers = Math.min(n, count, 4 + stageOf(n));
  for (const foe of rng.shuffle(list).slice(0, carriers)) foe.gem = true;
  return isBossWave(n) ? [{ kind: 'boss', gem: true, captain: captainAt(n, prey) }, ...list] : list;
}

/** Foes on the field at the same time, and seconds between two arrivals. */
export const mostAtOnce = (n: number) => Math.min(9, 2 + n);
export const arrivalGap = (n: number) => Math.max(0.5, 1.6 - n * 0.12);

/** Health in wave n of someone who starts with `hp`. */
export const healthAt = (hp: number, n: number) => hp * (1 + stageOf(n) * 0.5) * (1 + (n - 1) * TOUGHER.hp);
/** Seconds that a blow takes in wave n when it starts with `seconds`. */
export const windupAt = (seconds: number, n: number) =>
  seconds * Math.max(TOUGHER.fastest, 1 - n * TOUGHER.haste);
export const bossGems = (n: number) => 3 + stageOf(n);

/** Three to choose from. Some open with the combat level. */
export function offerBoosts(rng: Rng, taken: readonly BoostId[], level: number): BoostId[] {
  const open = BOOST_IDS.filter((id) => {
    const { once, level: needed = 1 } = boostInfo(id);
    return level >= needed && !(once && taken.includes(id));
  });
  return rng.shuffle(open).slice(0, 3);
}

/** What the player takes home of gems, and of each kind of part. Being overwhelmed costs half. */
export const kept = (n: number, safe: boolean) => (safe ? n : Math.ceil(n / 2));
