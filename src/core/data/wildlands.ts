import type { Tier } from './crafting';
import type { SkillId } from './skills';

export const HEARTS = { base: 5, everyLevels: 3, most: 9 } as const;
/** By sword tier. Without a sword the axe is used. */
export const SWORD_POWER = [1, 1, 2, 2.7, 3.4, 4.8, 6.6, 8.8, 11.5] as const satisfies Record<Tier, number>;
/** By bow tier. It hits one foe at a time from a safe distance, so it hits less hard than a sword. */
export const BOW_POWER = [0, 1, 1.7, 2.3, 2.9, 4.1, 5.6, 7.5, 9.8] as const satisfies Record<Tier, number>;
export const STRIKE_REACH = 2.9;
/** The hero's own arrows turn a little towards who they are meant for. `half` is how close they have to pass. */
export const BOW = { reach: 11, speed: 24, half: 0.55, draw: 1.5 } as const;
/** Part of the arrows of a wave that the hero finds back after it. */
export const ARROWS_BACK = 0.5;
/** The closing ring takes `time` seconds. Between `from` and `to` a strike is perfect. */
export const RING = { time: 1.05, from: 0.66, to: 0.93 };
export const PERFECT_POWER = 3;

/** The three ways to fight, for the hero and for foes. */
export type Fighting = 'melee' | 'ranged' | 'magic';
/** What the hero can have in hand on a trip, and the skill that it trains. */
export const WEAPONS = {
  sword: { by: 'melee', skill: 'swords' },
  bow: { by: 'ranged', skill: 'archery' },
} as const satisfies Record<string, { by: Fighting; skill: SkillId }>;
export type WeaponId = keyof typeof WEAPONS;
export const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];
/** What a blow at the practice dummy teaches, and up to which level. */
export const PRACTICE = { xp: 4, upTo: 5 };
/** What hits each of them twice as hard. */
export const WEAK_TO: Record<Fighting, Fighting> = { melee: 'magic', ranged: 'melee', magic: 'ranged' };
export const WEAK_POWER = 2;

interface FoeInfo {
  style: Fighting;
  hp: number;
  speed: number;
  /** It strikes from this close, and walks back from whoever comes closer than `keeps`. */
  from: number;
  keeps: number;
  /** Radius of a blow or a spell, and how far an arrow flies. */
  reach: number;
  /** Seconds that the red takes to fill, and the pause after it. */
  windup: number;
  rest: number;
  size: number;
}
export const FOES = {
  minion: {
    style: 'melee',
    hp: 2,
    speed: 2.8,
    from: 1.57,
    keeps: 0,
    reach: 1.75,
    windup: 0.75,
    rest: 0.9,
    size: 1,
  },
  /** With a shield. */
  warrior: {
    style: 'melee',
    hp: 4,
    speed: 2.4,
    from: 1.75,
    keeps: 0,
    reach: 1.95,
    windup: 0.85,
    rest: 1.1,
    size: 1.06,
  },
  archer: {
    style: 'ranged',
    hp: 3,
    speed: 2.5,
    from: 8,
    keeps: 4,
    reach: 11,
    windup: 1.05,
    rest: 2,
    size: 1,
  },
  mage: {
    style: 'magic',
    hp: 3,
    speed: 2.2,
    from: 7.5,
    keeps: 4,
    reach: 1.6,
    windup: 1.15,
    rest: 2.3,
    size: 1.02,
  },
} as const satisfies Record<string, FoeInfo>;
export type RankId = keyof typeof FOES;
/** Captains have their own numbers in captains.ts. */
export type FoeKind = RankId | 'boss';
export const foeInfo = (id: RankId): FoeInfo => FOES[id];

/**
 * How many of a wave shoot or cast, from which wave on, and how many of them stand on the field together.
 * With more of them there is no safe place left.
 */
export const MIX = {
  warrior: { from: 3, share: 0.1, more: 0.1, most: 0.5 },
  archer: { from: 3, share: 0.2, together: 1, twoFrom: 6 },
  mage: { from: 4, share: 0.16, together: 1, twoFrom: 11 },
} as const;
/** Seconds that archers and mages walk back before they strike anyway. */
export const RETREAT = 1.1;
/** An arrow flies in a straight line, so one step aside is enough. `half` is half the width of its red line. */
export const ARROW = { speed: 13, half: 0.5, hits: 0.5 };
/** The part of a quick blow that goes past a shield. A perfect strike breaks through it, and so does a spell. */
export const SHIELDED = 0.5;

/** What to do about each kind. It shows until the player beat a few of them. */
export const FOE_TIPS: Partial<Record<RankId, string>> = {
  warrior: 'Strike shields when the rings meet',
  archer: 'Step off the red line. Your sword hits archers hard',
  mage: 'Leave the circle. Arrows hit mages hard',
};
export const TIPS_UNTIL = 2;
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
