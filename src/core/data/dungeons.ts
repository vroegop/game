import { CAPTAIN_IDS, type CaptainId, type Rank } from './captains';
import type { Tier } from './crafting';
import type { IsleId } from './sailing';

/** How the halls below look. Its colors are in `palette.halls`. */
export type HallId = 'cellar' | 'roots' | 'chapel' | 'amber' | 'iron' | 'sand' | 'petal' | 'ice' | 'storm';

interface DungeonInfo {
  name: string;
  /** One line from whoever walled it up. It stands on the stone beside the entrance. */
  carved: string;
  /** The island where it is. Without one it lies on Homestead Isle. */
  isle?: IsleId;
  /** The middle of its entrance. */
  at: readonly [x: number, z: number];
  /** From 1 to 9. */
  difficulty: number;
  hall: HallId;
  /** How strong those in the first room are. Every room after it is one more. */
  danger: number;
  /** Rooms on the way to the captain, who waits in the last one. */
  rooms: number;
  /** A sword of this tier is about right. */
  sword: Tier;
}
/**
 * Old cellars and halls below the isles, where the skeletons come from. Somebody walled up every entrance. They stand in
 * the order of their difficulty, on open ground without trees, hills or rocks.
 */
export const DUNGEONS = {
  cellar: {
    name: 'The Rattling Cellar',
    carved: 'We heard them below the floor, so we left',
    at: [16, -28],
    difficulty: 1,
    hall: 'cellar',
    danger: 1,
    rooms: 5,
    sword: 2,
  },
  roots: {
    name: 'The Hollow Roots',
    carved: 'The trees grow fast here. Do not ask why',
    at: [-21, -130],
    difficulty: 2,
    hall: 'roots',
    danger: 3,
    rooms: 6,
    sword: 2,
  },
  chapel: {
    name: 'The Sunken Chapel',
    carved: 'The bell still rings at night',
    at: [122, 74],
    difficulty: 3,
    hall: 'chapel',
    danger: 5,
    rooms: 7,
    sword: 3,
  },
  amber: {
    name: 'The Amber Vaults',
    carved: 'Everything we saved lies below. So do they',
    at: [245, -42],
    difficulty: 4,
    hall: 'amber',
    danger: 7,
    rooms: 8,
    sword: 3,
  },
  iron: {
    name: 'The Iron Keep',
    carved: 'They wear our armour now',
    at: [148, -124],
    difficulty: 5,
    hall: 'iron',
    danger: 9,
    rooms: 4,
    sword: 4,
  },
  sand: {
    name: 'The Tomb of Tides',
    carved: 'The sea could not wash them away',
    isle: 'golden',
    at: [-216, 318],
    difficulty: 6,
    hall: 'sand',
    danger: 11,
    rooms: 4,
    sword: 5,
  },
  petal: {
    name: 'The Petal Catacombs',
    carved: 'We planted flowers over them. They woke up anyway',
    isle: 'blossom',
    at: [322, 360],
    difficulty: 7,
    hall: 'petal',
    danger: 14,
    rooms: 5,
    sword: 6,
  },
  ice: {
    name: 'The Frozen Halls',
    carved: 'The ice held them for a hundred winters',
    isle: 'frost',
    at: [-274, -338],
    difficulty: 8,
    hall: 'ice',
    danger: 17,
    rooms: 5,
    sword: 7,
  },
  storm: {
    name: 'The Storm Throne',
    carved: 'This is where the first one sat up',
    at: [745, -468],
    difficulty: 9,
    hall: 'storm',
    danger: 20,
    rooms: 5,
    sword: 8,
  },
} as const satisfies Record<string, DungeonInfo>;
export type DungeonId = keyof typeof DUNGEONS;
export const DUNGEON_IDS = Object.keys(DUNGEONS) as DungeonId[];
export const dungeonInfo = (id: DungeonId): DungeonInfo => DUNGEONS[id];
export const dungeonAt = (id: DungeonId) => ({ x: DUNGEONS[id].at[0], z: DUNGEONS[id].at[1] });
export const isDungeon = (id: string): id is DungeonId => id in DUNGEONS;

/** The captains take turns, and come back stronger after every third dungeon. */
export const captainOf = (id: DungeonId): CaptainId =>
  CAPTAIN_IDS[(DUNGEONS[id].difficulty - 1) % CAPTAIN_IDS.length]!;
export const rankOf = (id: DungeonId) => Math.ceil(DUNGEONS[id].difficulty / CAPTAIN_IDS.length) as Rank;
/** Where a captain of this rank is. */
export const dungeonOf = (captain: CaptainId, rank: Rank): DungeonId =>
  DUNGEON_IDS[(rank - 1) * CAPTAIN_IDS.length + CAPTAIN_IDS.indexOf(captain)]!;

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Clearing the rubble out of an entrance. A helper does it, or Rattle when nobody has time, and never the player. */
export const RUBBLE = {
  /** Seconds that it takes, by difficulty: from a moment to a whole day. */
  times: [MINUTE, 5 * MINUTE, 15 * MINUTE, 45 * MINUTE, 2 * HOUR, 4 * HOUR, 8 * HOUR, 14 * HOUR, DAY],
  /** Who only beat the one two levels lower gets through too, but it takes this much longer. */
  skipping: 2.5,
  /** How many levels may be skipped like that. */
  skips: 1,
  /** Nothing takes longer than this. */
  most: DAY,
  /** What one gem takes off, as `GEM_SKIPS` does for a furnace. These waits are far longer, so a gem does more. */
  gems: [
    { upTo: MINUTE, each: 10 },
    { upTo: 10 * MINUTE, each: MINUTE },
    { upTo: HOUR, each: 2 * MINUTE },
    { upTo: Infinity, each: 10 * MINUTE },
  ],
  /** Gems can also take off only so much. */
  part: HOUR,
} as const;

/** The entrance: a small crypt whose door looks at the camera. */
export const ENTRANCE = {
  /** Nobody walks through it. */
  radius: 2.1,
  /** From the middle to where the rubble lies, and where the hero stands to dig or to go in. */
  door: 2.6,
  rubble: 1.15,
  reach: 3.4,
  /** Nobody builds this close. */
  clear: 6.5,
  turn: Math.PI / 4,
  /** From this close it counts as found. */
  found: 13,
} as const;

/** What lies in the chest behind the captain: the first time, and every time after it. */
export const HOARD = {
  first: { gems: 5, gemsPerLevel: 5, coins: 40, coinsPerLevel: 60 },
  again: { gems: 1, gemsPerLevel: 1, coins: 15, coinsPerLevel: 15 },
} as const;
export function hoardOf(id: DungeonId, isFirst: boolean) {
  const { gems, gemsPerLevel, coins, coinsPerLevel } = isFirst ? HOARD.first : HOARD.again;
  const { difficulty } = DUNGEONS[id];
  return { gems: gems + gemsPerLevel * difficulty, coins: coins + coinsPerLevel * difficulty };
}

/** The rooms below, in squares of `cell` paces. */
export const HALLS = {
  cell: 4,
  /** Where the stairs are, a room with skeletons, and the hall of the captain. */
  entry: 3,
  room: [5, 6],
  throne: 7,
  corridor: 2,
  /** Half of a wall, and half of the opening of a door. */
  wall: 0.5,
  opening: 1.05,
  /** The fight begins this far beyond the door. */
  begins: 2.6,
  pillar: 0.75,
} as const;
/** Heavy casks that the hero pushes, and that roll away from a blow. They hold floor plates down. */
export const CASK = {
  radius: 0.72,
  /** Paces per second while somebody pushes, and after a blow. */
  pushed: 3.3,
  rolled: 14,
  /** How much of its speed it loses per second, and keeps when it meets a wall. */
  slows: 6.5,
  bounce: 0.35,
  /** It stays this far from every wall, so the hero always fits behind it. */
  margin: 1.5,
  /** A plate takes it from this close. */
  plate: 0.85,
  /** A blow from this close rolls it, when it lies this far to the side at most, in radians. */
  reach: 2.5,
  aside: 1.15,
  /** It turns to what it may be meant for within this angle. */
  aims: 0.42,
  /** From this speed on it runs somebody over. A blow is worth so much of one by the hero. */
  hurts: 4.5,
  power: 2,
  /** Seconds that a captain sees stars after it broke on them. */
  dizzy: 1.6,
  /** Seconds until another one rolls out of the wall for one that broke or got lost. */
  again: 2.4,
  /** Seconds without luck until Rattle shows what to do. */
  hint: 35,
} as const;
/** The great casks around Grumm. The hammer gets stuck in one, and then it takes more harm for so long. */
export const TUN = { radius: 1.75, dizzy: 4.2, open: 1.75 } as const;
/** Flowers that hold a light. Roots flee from it, and skeletons cannot stand it. */
export const LIGHT = {
  /** Nobody walks through a flower. */
  radius: 0.45,
  /** From this close a light jumps over, and it does not jump back until the hero was this far away. */
  touch: 1.45,
  leaves: 2.3,
  /** How far a bud shines, for how many seconds, and how long it sleeps after that. */
  shines: 4.6,
  lasts: 9,
  sleeps: 7,
  /** Seconds that skeletons do nothing when one opens beside them, and how much harder blows are in its light. */
  dazzles: 1.3,
  weakens: 1.4,
  /** Seconds that Skitter sees nothing after it landed in the light. */
  blinds: 3.4,
} as const;
/** Bells that somebody strikes with whatever is in hand. */
export const BELL = {
  radius: 0.5,
  /** From so close, and when the hero looks at it: half an angle in radians. */
  reach: 1.9,
  ahead: 1.1,
  /** Seconds between two strokes, and before the one in a fight has its voice back. */
  rests: 0.7,
  sleeps: 12,
  /** Seconds that skeletons stand still when it rings, and that Whisper does. */
  stops: 2.6,
  /** Seconds in which water runs in or out. Ways over it open at once. */
  flows: 1.1,
  stuns: 3.4,
} as const;
/** Lenses of amber that lead sunlight through a hall. A blow turns them. */
export const BEAM = {
  /** Of a lens, and of the lock that light has to fall on. */
  radius: 0.6,
  lock: 0.55,
  /** Half as wide as the light, for who stands in it. */
  half: 0.3,
  /** From so close, and when the hero looks at it: half an angle in radians. */
  reach: 2,
  ahead: 1.1,
  /** Radians per second in a puzzle, and in a fight. */
  turns: 6.5,
  swings: 3.4,
  /** In a fight its light goes this much further than whoever it is meant for. */
  past: 0.5,
  /** Seconds until it turns again, in a puzzle and in a fight. */
  rests: 0.4,
  sleeps: 4.5,
  /** Seconds of light that amber needs to melt. */
  melts: 0.9,
  /** What light does to skeletons: blows by the hero, every so many seconds. */
  burns: 0.9,
  every: 0.45,
} as const;
/** The coat of amber that Grumm wears in the vaults: what goes through it, and seconds without it after light took it off. */
export const COAT = { lets: 0.14, off: 7, stuns: 2.6 } as const;
/** What a solved puzzle or a hidden room gives: coins that lie around, and sometimes a gem. */
export const FOUND = {
  puzzle: { coins: 4, gems: 0 },
  hidden: { coins: 9, gems: 2 },
  prize: { coins: 5 },
} as const;
/** Barrels and crates break with any blow. What may be in one. */
export const LOOT = { coin: 0.45, heart: 0.08, reach: 2.3 } as const;

/** A small skeleton that comes out through a crack, and shows the way back to it. */
export const SCOUT = {
  name: 'Rattle',
  /** Seconds between two visits, and until the first. */
  every: 150,
  first: 12,
  /** It comes up this far above the player in the picture, and at most this far to the side: a phone is narrow. */
  ahead: [6, 7.5],
  aside: 3.4,
  /** And only while the player is this close to a fire of their own. */
  fromCamp: 34,
  /** It runs off when the player comes this close, and waits when they are left behind. */
  shy: 4,
  waits: 9.5,
  /** It goes on alone, or back into the ground, when the player is further away than this for so long. */
  lost: 30,
  gives: 14,
  /** Seconds that it stays when nobody follows. */
  stays: 45,
  speed: 6.6,
  /** From here on a dungeon is too far away to show. */
  furthest: 320,
} as const;
