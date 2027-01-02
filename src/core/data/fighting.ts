import type { Tier } from './crafting';
import type { GoodId } from './goods';
import type { SkillId } from './skills';

export const HEARTS = { base: 5, everyLevels: 3, most: 9 } as const;
/** By sword tier. Without a sword the axe is used. */
export const SWORD_POWER = [1, 1, 2, 2.7, 3.4, 4.8, 6.6, 8.8, 11.5] as const satisfies Record<Tier, number>;
/** By bow tier. It hits one foe at a time from a safe distance, so it hits less hard than a sword. */
export const BOW_POWER = [0, 1, 1.7, 2.3, 2.9, 4.1, 5.6, 7.5, 9.8] as const satisfies Record<Tier, number>;
/** By staff tier. A spell also reaches who stands around its target. */
export const STAFF_POWER = [0, 1, 1.5, 2.1, 2.7, 3.8, 5.2, 7, 9.1] as const satisfies Record<Tier, number>;
export const WEAPON_POWER = { sword: SWORD_POWER, bow: BOW_POWER, staff: STAFF_POWER } as const;
export const STRIKE_REACH = 2.9;
/** The hero's own arrows turn a little towards who they are meant for. `half` is how close they have to pass. */
export const BOW = { reach: 11, speed: 24, half: 0.55, draw: 1.5 } as const;
/** Spells fly slower than arrows, and not as far. */
export const STAFF = { reach: 8.5, speed: 15, half: 0.6, cast: 1.25 } as const;
interface Spell {
  name: string;
  gives: string;
  /** Magic level that opens it. */
  level: number;
  /** Part of the power of the staff that its target gets. */
  power: number;
  /** It also hits everyone this close to the target, with `part` of that. */
  splash?: { radius: number; part: number };
  /** Seconds that everyone in the splash walks slower. */
  chill?: number;
  /** It jumps to the closest foe within reach, so many times, with `part` of its power. */
  jumps?: { times: number; reach: number; part: number };
}
/** One of these is chosen before each room, for the whole room. */
export const SPELLS = {
  fire: {
    name: 'Fire',
    gives: 'Bursts, and burns everyone around',
    level: 1,
    power: 1,
    splash: { radius: 1.9, part: 0.5 },
  },
  ice: {
    name: 'Ice',
    gives: 'Slows a whole group down',
    level: 10,
    power: 0.8,
    splash: { radius: 2.8, part: 0.35 },
    chill: 3.5,
  },
  lightning: {
    name: 'Lightning',
    gives: 'Jumps on to two others',
    level: 20,
    power: 1.05,
    jumps: { times: 2, reach: 5, part: 0.7 },
  },
} as const satisfies Record<string, Spell>;
export type SpellId = keyof typeof SPELLS;
export const SPELL_IDS = Object.keys(SPELLS) as SpellId[];
export const spellInfo = (id: SpellId): Spell => SPELLS[id];
/** How fast someone in the cold still walks. */
export const CHILLED = 0.45;
/** Part of the arrows shot in a room that the hero finds back after it. */
export const ARROWS_BACK = 0.5;
/** The closing ring takes `time` seconds. Between `from` and `to` a strike is perfect. */
export const RING = { time: 1.05, from: 0.66, to: 0.93 };
export const PERFECT_POWER = 3;

/** The three ways to fight, for the hero and for foes. */
export type Fighting = 'melee' | 'ranged' | 'magic';
interface WeaponInfo {
  by: Fighting;
  skill: SkillId;
  /** Every shot takes one of these. */
  uses?: GoodId;
}
/** What the hero can have in hand on a trip, and the skill that it trains. */
export const WEAPONS = {
  sword: { by: 'melee', skill: 'swords' },
  bow: { by: 'ranged', skill: 'archery', uses: 'arrow' },
  staff: { by: 'magic', skill: 'magic', uses: 'rune' },
} as const satisfies Record<string, WeaponInfo>;
export type WeaponId = keyof typeof WEAPONS;
export const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];
export const weaponInfo = (id: WeaponId): WeaponInfo => WEAPONS[id];
/** What a blow at the practice dummy teaches, and up to which level. */
export const PRACTICE = { xp: 4, upTo: 5 };
/** What hits each of them twice as hard. */
export const WEAK_TO: Record<Fighting, Fighting> = { melee: 'magic', ranged: 'melee', magic: 'ranged' };
export const WEAK_POWER = 2;
/** The weapon to take against somebody who fights like this. */
export const weaponAgainst = (style: Fighting): WeaponId =>
  WEAPON_IDS.find((id) => WEAPONS[id].by === WEAK_TO[style])!;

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
  /** It only hits who comes close, and its drum drives on everybody else. */
  drummer: {
    style: 'magic',
    hp: 4,
    speed: 2.1,
    from: 9.5,
    keeps: 5,
    reach: 2.5,
    windup: 1.1,
    rest: 0.5,
    size: 1.04,
  },
  /** Behind a shield as large as a door. It turns slowly, and light melts the shield. */
  bulwark: {
    style: 'melee',
    hp: 5,
    speed: 1.9,
    from: 1.95,
    keeps: 0,
    reach: 2.25,
    windup: 1.05,
    rest: 1.3,
    size: 1.14,
  },
} as const satisfies Record<string, FoeInfo>;
export type RankId = keyof typeof FOES;
/** Captains have their own numbers in captains.ts. */
export type FoeKind = RankId | 'boss';
export const foeInfo = (id: RankId): FoeInfo => FOES[id];

/**
 * How many in a room shoot or cast, from which danger on, and how many of them stand there together.
 * With more of them there is no safe place left.
 */
export const MIX = {
  warrior: { from: 3, share: 0.1, more: 0.1, most: 0.5 },
  archer: { from: 3, share: 0.2, together: 1, twoFrom: 6 },
  mage: { from: 4, share: 0.16, together: 1, twoFrom: 11 },
  drummer: { together: 1, twoFrom: 14 },
  bulwark: { together: 1, twoFrom: 8 },
} as const;
/** While a drum sounds: how much of a windup is left, and how much faster everybody walks. Seconds between two beats. */
export const DRUM = { windup: 0.74, pace: 1.32, every: 0.22 } as const;
/** Seconds that archers and mages walk back before they strike anyway. */
export const RETREAT = 1.1;
/** An arrow flies in a straight line, so one step aside is enough. `half` is half the width of its red line. */
export const ARROW = { speed: 13, half: 0.5, hits: 0.5 };
/** The part of a quick blow that goes past a shield. A perfect strike breaks through it, and so does a spell. */
export const SHIELDED = 0.5;
/** The large shield: what goes past it from the front, half of the angle that it covers, and how fast its bearer turns. */
export const BULWARK = { lets: 0.15, covers: 1.05, turns: 1.7 } as const;

/** What to do about each kind. It shows until the player beat a few of them. */
export const FOE_TIPS: Partial<Record<RankId, string>> = {
  warrior: 'Spells go past shields and hit twice as hard',
  archer: 'Step off the red line. Your sword hits archers hard',
  mage: 'Leave the circle. Arrows hit mages hard',
  drummer: 'Its drum drives the others on. Arrows hit it hard',
  bulwark: 'Get behind that shield, or let sunlight melt it',
};
export const TIPS_UNTIL = 2;
/** Per step of danger: more health and quicker blows, down to `fastest` of the normal windup. */
export const TOUGHER = { hp: 0.12, haste: 0.025, fastest: 0.62 };
/** Everybody has half as much health more after every so many steps of danger. */
export const STAGE = 5;
/** How many wait in a room, and how many stand beside a captain. Some carry a gem. */
export const COMPANY = {
  first: 2,
  perRoom: 1.5,
  perLevel: 1.2,
  guards: 2,
  guardsPerLevel: 0.7,
  gems: 1,
  gemsPerLevel: 0.34,
} as const;

/** Picked during a trip, gone after it. `once` boosts can be taken a single time. */
interface Boost {
  name: string;
  gives: string;
  once: boolean;
  /** Combat level that opens it. */
  level?: number;
  /** Only offered to who brought this weapon, or any two. */
  with?: WeaponId | 'two';
}
export const BOOSTS = {
  blade: { name: 'Whetstone', gives: 'Every hit is 35% harder', once: false },
  heal: { name: 'Hearty stew', gives: 'Heal 3 hearts now', once: false },
  reach: { name: 'Long arm', gives: 'Strike from further away', once: true },
  calm: { name: 'Steady hand', gives: 'More time for a perfect hit', once: true },
  feet: { name: 'Quick feet', gives: 'Walk 15% faster', once: false },
  wave: { name: 'Shockwave', gives: 'Perfect hits throw everyone back', once: true },
  luck: { name: 'Gem finder', gives: 'One foe in four drops an extra gem', once: false },
  guard: { name: 'Sturdy shield', gives: 'The first blow in every room does nothing', once: true, level: 4 },
  fury: { name: 'Fury', gives: 'Every perfect hit in a row is 20% harder', once: true, level: 8 },
  thief: { name: 'Life thief', gives: 'Every tenth foe gives a heart back', once: true, level: 12 },
  frost: { name: 'Cold blade', gives: 'Foes you hit walk half as fast', once: true, level: 16 },
  sweep: { name: 'Wide swing', gives: 'Every blow also hits who stands close by, half as hard', once: true },
  twin: {
    name: 'Twin arrows',
    gives: 'Every shot sends a free arrow to another foe',
    once: true,
    with: 'bow',
  },
  surge: {
    name: 'Rune surge',
    gives: 'Every third spell is twice as hard and takes no rune',
    once: true,
    with: 'staff',
  },
  hands: {
    name: 'Quick hands',
    gives: 'The first hit with another weapon is twice as hard',
    once: true,
    with: 'two',
  },
} as const satisfies Record<string, Boost>;
export const boostInfo = (id: BoostId): Boost => BOOSTS[id];
/** What the boosts above do, in numbers. */
export const BOOST_POWER = {
  fury: 0.2,
  furyMost: 5,
  thief: 10,
  frost: 0.5,
  sweep: 0.5,
  surge: 3,
  surgePower: 2,
  hands: 2,
};
export type BoostId = keyof typeof BOOSTS;
export const BOOST_IDS = Object.keys(BOOSTS) as BoostId[];
