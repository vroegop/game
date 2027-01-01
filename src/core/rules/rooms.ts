import {
  BOOST_IDS,
  boostInfo,
  captainOf,
  COMPANY,
  DUNGEONS,
  MIX,
  PART_DROP,
  STAGE,
  TOUGHER,
  type BoostId,
  type CaptainId,
  type DungeonId,
  type FoeKind,
  type Rank,
  type RankId,
  type WeaponId,
} from '../data';
import type { Rng } from '../rng';

export interface Newcomer {
  kind: FoeKind;
  /** Carries a gem. */
  gem: boolean;
  /** Which captain it is. */
  captain?: CaptainId;
}

/** How dangerous a room is, counted from 1. Everything below grows with it. */
export const dangerOf = (id: DungeonId, room: number) => DUNGEONS[id].danger + Math.max(0, room - 1);
/** The last room is the hall of the captain. */
export const isThrone = (id: DungeonId, room: number) => room === DUNGEONS[id].rooms;
/** Foes get much tougher every few steps. */
export const stageOf = (danger: number) => Math.floor((danger - 1) / STAGE);
/** Parts that a captain of this rank leaves behind. */
export const partsOf = (rank: Rank) => Math.min(PART_DROP.most, PART_DROP.base + rank - 1);

/** Who a number from 0 to 1 stands for where the danger is n. */
function rankIn(n: number, roll: number): RankId {
  const { warrior, archer, mage } = MIX;
  const archers = n >= archer.from ? archer.share : 0;
  const casters = archers + (n >= mage.from ? mage.share : 0);
  if (roll < archers) return 'archer';
  if (roll < casters) return 'mage';
  const shields =
    n >= warrior.from ? Math.min(warrior.most, warrior.share + (n - warrior.from) * warrior.more) : 0;
  return roll < casters + (1 - casters) * shields ? 'warrior' : 'minion';
}
/** How many of a kind may stand in a room together. Beside a captain there is one at most. */
export function togetherAt(kind: FoeKind, danger: number, besideCaptain: boolean): number {
  if (kind !== 'archer' && kind !== 'mage') return Infinity;
  const { together, twoFrom } = MIX[kind];
  return danger >= twoFrom && !besideCaptain ? together + 1 : together;
}

/** Who waits in a room, in order. */
export function companyOf(id: DungeonId, room: number, rng: Rng): Newcomer[] {
  const danger = dangerOf(id, room);
  const { difficulty } = DUNGEONS[id];
  const throne = isThrone(id, room);
  const { first, perRoom, perLevel, guards, guardsPerLevel } = COMPANY;
  const count = Math.floor(
    throne ? guards + guardsPerLevel * difficulty : first + perRoom * room + perLevel * difficulty,
  );
  const list = Array.from({ length: count }, (): Newcomer => ({
    kind: rankIn(danger, rng.next()),
    gem: false,
  }));
  const carriers = Math.min(count, COMPANY.gems + Math.floor(difficulty * COMPANY.gemsPerLevel));
  for (const foe of rng.shuffle(list).slice(0, carriers)) foe.gem = true;
  return throne ? [{ kind: 'boss', gem: true, captain: captainOf(id) }, ...list] : list;
}

/** Foes in a room at the same time, and seconds between two arrivals. */
export const mostAtOnce = (n: number) => Math.min(9, 2 + n);
export const arrivalGap = (n: number) => Math.max(0.5, 1.6 - n * 0.12);

/** Health of someone who starts with `hp`. */
export const healthAt = (hp: number, n: number) => hp * (1 + stageOf(n) * 0.5) * (1 + (n - 1) * TOUGHER.hp);
/** Seconds that a blow takes when it starts with `seconds`. */
export const windupAt = (seconds: number, n: number) =>
  seconds * Math.max(TOUGHER.fastest, 1 - n * TOUGHER.haste);
export const captainGems = (rank: Rank) => 2 + rank;

/** Three to choose from. Some open with the combat level, and some only suit one weapon. */
export function offerBoosts(
  rng: Rng,
  taken: readonly BoostId[],
  level: number,
  weapons: readonly WeaponId[],
): BoostId[] {
  const open = BOOST_IDS.filter((id) => {
    const { once, level: needed = 1, with: suits } = boostInfo(id);
    if (suits && (suits === 'two' ? weapons.length < 2 : !weapons.includes(suits))) return false;
    return level >= needed && !(once && taken.includes(id));
  });
  return rng.shuffle(open).slice(0, 3);
}

/** What the player takes home of gems, and of each kind of part. Being overwhelmed costs half. */
export const kept = (n: number, safe: boolean) => (safe ? n : Math.ceil(n / 2));
