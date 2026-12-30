import type { Tier } from './crafting';

export const HEARTS = { base: 5, everyLevels: 3, most: 9, armor: [0, 0, 0, 0, 2, 3, 4] } as const;
/** By sword tier. Without a sword the axe is used. */
export const SWORD_POWER = [1, 1, 2, 2.7, 3.4, 4.8, 6.6] as const satisfies Record<Tier, number>;
export const STRIKE_REACH = 2.9;
/** The closing ring takes `time` seconds. Between `from` and `to` a strike is perfect. */
export const RING = { time: 1.05, from: 0.66, to: 0.93 };
export const PERFECT_POWER = 3;

export const FOES = {
  minion: { hp: 2, speed: 2.8, reach: 1.75, windup: 0.75, rest: 0.9, size: 1 },
  warrior: { hp: 4, speed: 2.4, reach: 1.95, windup: 0.85, rest: 1.1, size: 1.06 },
  boss: { hp: 24, speed: 2.1, reach: 3.3, windup: 1.25, rest: 1.7, size: 1.75 },
} as const;
export type FoeKind = keyof typeof FOES;
/** Per wave: more health and quicker blows, down to `fastest` of the normal windup. */
export const TOUGHER = { hp: 0.12, haste: 0.025, fastest: 0.62 };
export const BOSS_EVERY = 5;
export const BOOST_EVERY = 2;

/** Picked during a trip, gone after it. `once` boosts can be taken a single time. */
interface Boost {
  name: string;
  gives: string;
  once: boolean;
  /** Combat level that opens it. */
  level?: number;
}
export const BOOSTS = {
  blade: { name: 'Whetstone', gives: 'Every hit is 35% harder', once: false },
  heal: { name: 'Hearty stew', gives: 'Heal 3 hearts now', once: false },
  reach: { name: 'Long arm', gives: 'Strike from further away', once: true },
  calm: { name: 'Steady hand', gives: 'More time for a perfect hit', once: true },
  feet: { name: 'Quick feet', gives: 'Walk 15% faster', once: false },
  wave: { name: 'Shockwave', gives: 'Perfect hits throw everyone back', once: true },
  luck: { name: 'Gem finder', gives: 'One foe in four drops an extra gem', once: false },
  guard: { name: 'Sturdy shield', gives: 'The first blow of every wave does nothing', once: true, level: 4 },
  fury: { name: 'Fury', gives: 'Every perfect hit in a row is 20% harder', once: true, level: 8 },
  thief: { name: 'Life thief', gives: 'Every tenth foe gives a heart back', once: true, level: 12 },
  frost: { name: 'Cold blade', gives: 'Foes you hit walk half as fast', once: true, level: 16 },
} as const satisfies Record<string, Boost>;
export const boostInfo = (id: BoostId): Boost => BOOSTS[id];
/** What the boosts above do, in numbers. */
export const BOOST_POWER = { fury: 0.2, furyMost: 5, thief: 10, frost: 0.5 };
export type BoostId = keyof typeof BOOSTS;
export const BOOST_IDS = Object.keys(BOOSTS) as BoostId[];
