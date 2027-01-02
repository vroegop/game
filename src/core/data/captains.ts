import type { PartId } from './goods';
import type { PieceId } from './building';
import type { BoostId, Fighting } from './fighting';

/** Every captain is met in three dungeons, and is stronger in each. */
export type Rank = 1 | 2 | 3;
export const MEDALS = ['', 'Bronze', 'Silver', 'Golden'] as const;
export const BEST_RANK = 3;

/** How a captain moves. The animations stand in `core/sim/body.ts`. */
interface Captain {
  name: string;
  title: string;
  /** How it fights, which says what hits it twice as hard (`WEAK_TO`). */
  style: Fighting;
  /** What to know before a fight, for the page at an entrance. */
  fights: string;
  /** What to do, when it climbs out of the ground. */
  tip: string;
  /** What it brings on higher ranks. */
  later: string;
  hp: number;
  speed: number;
  /** Seconds that its patch takes to fill, and the pause after a blow. */
  windup: number;
  rest: number;
  /** Radius of a blow. */
  radius: number;
  /** It strikes from this close. */
  from: number;
  size: number;
  drops: PartId;
}

/** In the order in which they come after each other. */
export const CAPTAINS = {
  grumm: {
    name: 'Grumm',
    title: 'the Hammer',
    style: 'melee',
    fights: 'Slow, and it hits a wide circle',
    tip: 'Leave the red, then hit back while the hammer is down',
    later: 'Its hammer shakes the ground around you',
    hp: 36,
    speed: 1.8,
    windup: 1.4,
    rest: 1.8,
    radius: 3.4,
    from: 3.3,
    size: 1.75,
    drops: 'ember',
  },
  skitter: {
    name: 'Skitter',
    title: 'the Leaper',
    style: 'ranged',
    fights: 'Fast, and it jumps on top of you',
    tip: 'Step aside. After a leap it is dizzy for a moment',
    later: 'It leaps twice in a row',
    hp: 28,
    speed: 3.3,
    windup: 1,
    rest: 0.9,
    radius: 2.3,
    from: 8,
    size: 1.45,
    drops: 'cog',
  },
  whisper: {
    name: 'Whisper',
    title: 'the Caller',
    style: 'magic',
    fights: 'It keeps away and calls others',
    tip: 'Run to it. When it falls, those it called fall too',
    later: 'It throws three spirits in a row',
    hp: 25,
    speed: 2.3,
    windup: 1.15,
    rest: 1.7,
    radius: 1.75,
    from: 11,
    size: 1.5,
    drops: 'glass',
  },
} as const satisfies Record<string, Captain>;
export type CaptainId = keyof typeof CAPTAINS;
export const CAPTAIN_IDS = Object.keys(CAPTAINS) as CaptainId[];
export const captainInfo = (id: CaptainId): Captain => CAPTAINS[id];

/** What they do besides walking up and striking. Times are in seconds. */
export const CAPTAIN_MOVES = {
  grumm: {
    /** The middle of the blow lies this far ahead. */
    ahead: 2.2,
    /** From this rank a ring runs outwards. Close by and far away are safe. */
    quakeFrom: 2,
    quake: { inner: 2.9, radius: 6.1, time: 1.05 },
  },
  skitter: {
    height: 2.3,
    dizzy: 1.7,
    twiceFrom: 2,
    between: 0.75,
    slash: { from: 2.3, radius: 2.4, time: 0.8 },
  },
  whisper: {
    /** It walks away from whoever comes closer than this. */
    keeps: 5.5,
    thriceFrom: 2,
    between: 0.42,
    /** How often it calls, how many come, and how many it can have. */
    callEvery: 10,
    calls: 2,
    most: 3,
    /** It vanishes when a third of its health is gone, and comes back this far away. */
    blink: 8,
    /** Where bells hang it makes copies of itself: how many, and how long after the last ones are gone. */
    copies: 2,
    copyEvery: 11,
  },
} as const;

/** Parts from a captain: `base` at the first rank, one more for every rank after it. */
export const PART_DROP = { base: 2, most: 5 };

interface Part {
  /** More than one of it, in words. */
  many: string;
  from: CaptainId;
  /** The piece that cannot be built without it. */
  builds: PieceId;
  /** Taken along on a trip, one of it starts the trip with this. */
  charm: BoostId;
}
export const PARTS: Record<PartId, Part> = {
  ember: { many: 'ember stones', from: 'grumm', builds: 'greatfurnace', charm: 'blade' },
  cog: { many: 'old gears', from: 'skitter', builds: 'greatchest', charm: 'guard' },
  glass: { many: 'spirit glass', from: 'whisper', builds: 'spiritlamp', charm: 'calm' },
};
