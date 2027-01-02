import type { PieceId } from './building';
import { FISH_POT } from './fishing';
import type { GoodId, WoodId } from './goods';
import type { Needs, SkillId } from './skills';
import type { Vec2 } from '../math';
import type { IsleId } from './sailing';

/** What woodcutting and mining open next to better trees and rocks. */
export const FIND_LEVELS = {
  /** A tree that is nearly through shakes, and a tap then fells it cleanly. */
  creak: { skill: 'woodcutting', level: 3 },
  /** Nests of bees and birds. */
  nest: { skill: 'woodcutting', level: 5 },
  hollow: { skill: 'woodcutting', level: 15 },
  elder: { skill: 'woodcutting', level: 25 },
  two: { skill: 'woodcutting', level: 45 },
  elderstar: { skill: 'woodcutting', level: 55 },
  glint: { skill: 'mining', level: 5 },
  geode: { skill: 'mining', level: 15 },
  bones: { skill: 'mining', level: 25 },
  farstone: { skill: 'mining', level: 35 },
  powder: { skill: 'mining', level: 45 },
  starstone: { skill: 'mining', level: 55 },
} as const satisfies Record<string, Needs>;
export type FindLevelId = keyof typeof FIND_LEVELS;
export const FIND_LEVEL_IDS = Object.keys(FIND_LEVELS) as FindLevelId[];

// ---------- The right moment ----------

/** A tap at the right moment gives more, and whoever does not tap loses nothing. */
export const KNACK = {
  /** So many blows before the last one a tree starts to shake. */
  blows: 2,
  /** The same for who has to learn it. */
  firstBlows: 4,
  /** Logs more for a clean fall. */
  logs: 1,
  /** How likely the next piece of a deposit gets a crack after one broke. */
  cracks: 0.3,
  /** Pieces that break together. */
  breaks: 2,
  /** How far beside the tree or the deposit a finger may land. Nobody aims well with a thumb. */
  slack: 1.1,
  /** How much faster the hero swings after the tap. */
  swing: 1.5,
  xp: 10,
  /** A hand shows where to tap until the player did it so many times. */
  lessons: 3,
} as const;

/** A keg of powder in a large deposit. */
export const POWDER = {
  /** Pieces that it breaks. */
  breaks: 5,
  /** Kegs until the player sleeps. */
  aDay: 3,
  /** Seconds until it bursts. */
  fuse: 1.7,
  /** Deposits with fewer pieces are too small for it. */
  from: 30,
} as const;

// ---------- What fills up by itself ----------

/** A bucket on a tree. It fills while the player is somewhere else, and also while the game is closed. */
export const SAP_TREE = { holds: 4, every: 1500, xp: 60 } as const;
/** Pieces that fill up slowly: what is in them, and what it teaches to take it out. */
export const POTS = {
  fishpot: {
    good: 'fish',
    skill: 'fishing',
    label: 'Empty the fish pot',
    full: 'There are fish in it',
    ...FISH_POT,
  },
  saptree: {
    good: 'syrup',
    skill: 'woodcutting',
    label: 'Take the syrup',
    full: 'There is syrup in it',
    ...SAP_TREE,
  },
} as const satisfies Partial<
  Record<
    PieceId,
    { good: GoodId; skill: SkillId; label: string; full: string; holds: number; every: number; xp: number }
  >
>;
export type PotId = keyof typeof POTS;
export const isPot = (id: PieceId): id is PotId => id in POTS;

// ---------- What a tree hides ----------

export const TREE_FINDS = ['bees', 'nest', 'hollow'] as const;
export type TreeFindId = (typeof TREE_FINDS)[number];
interface TreeFind {
  name: string;
  opens: FindLevelId;
  /** The part of all trees that has it. */
  part: number;
  xp: number;
}
/** About one tree in ten. Which ones follows from the place of a tree, so the player can see it from afar. */
export const TREE_FIND: Record<TreeFindId, TreeFind> = {
  bees: { name: 'Bees’ nest', opens: 'nest', part: 0.036, xp: 40 },
  nest: { name: 'Bird’s nest', opens: 'nest', part: 0.036, xp: 40 },
  hollow: { name: 'Hollow trunk', opens: 'hollow', part: 0.03, xp: 90 },
};
/** What is in them. */
export const IN_TREES = {
  honey: [1, 2],
  feathers: [1, 2],
  mushrooms: [1, 3],
  /** Coins in a hollow trunk, and more for every level of woodcutting. */
  coins: { from: 10, to: 20, perLevel: 1 },
  /** How likely something old lies in there, as long as the player misses one. */
  curio: 0.35,
  /** Of the trees with something in them, this part has two things. */
  two: 0.3,
} as const;

/** Things that somebody hid in a tree and forgot. Each is found once. */
export const CURIOS = {
  compass: { name: 'Brass compass', tells: 'It points at the sea, whichever way you turn.' },
  woodenhorse: { name: 'Wooden horse', tells: 'One ear is chewed. Somebody loved it.' },
  silverlocket: { name: 'Silver locket', tells: 'Two people by a fire, painted with one hair.' },
  spyglass: { name: 'Old spyglass', tells: 'There is a fingerprint on the glass, and it is not yours.' },
  tinwhistle: { name: 'Tin whistle', tells: 'It still plays. The birds answer.' },
  brasskey: { name: 'Brass key', tells: 'It fits no lock on the isles. Not one that you know of.' },
} as const;
export type CurioId = keyof typeof CURIOS;
export const CURIO_IDS = Object.keys(CURIOS) as CurioId[];

// ---------- Elder trees ----------

type Spot = readonly [x: number, z: number];
interface ElderInfo {
  name: string;
  /** What the sign on the map and the book say about where it stands. */
  where: string;
  needs: Needs;
  /** It takes the first one that is free. Nobody can build there. */
  spots: readonly [Spot, Spot];
}
const woodcutting = (level: number): Needs => ({ skill: 'woodcutting', level });
/** One tree for every wood, high above the rest. They stay where they are and give heartwood. */
export const ELDERS: Record<WoodId, ElderInfo> = {
  wood: {
    name: 'Elder Greenwood',
    where: 'In Whispering Pines, not far behind the camp',
    needs: woodcutting(FIND_LEVELS.elder.level),
    spots: [
      [-20, -85],
      [70, -188],
    ],
  },
  oak: {
    name: 'Elder Oak',
    where: 'Deep in Whispering Pines, where oaks grow between the pines',
    needs: woodcutting(FIND_LEVELS.elder.level),
    spots: [
      [-37, -144],
      [233, -79],
    ],
  },
  willow: {
    name: 'Elder Willow',
    where: 'Close to the river, at the foot of the Highlands',
    needs: woodcutting(FIND_LEVELS.elder.level),
    spots: [
      [40, -51],
      [85, -88],
    ],
  },
  amberwood: {
    name: 'Elder Amber',
    where: 'At the edge of the Amber Woods',
    needs: woodcutting(30),
    spots: [
      [81, 18],
      [120, -7],
    ],
  },
  blossom: {
    name: 'Elder Blossom',
    where: 'On Blossom Isle, on the side of the camp',
    needs: woodcutting(40),
    spots: [
      [309, 241],
      [336, 338],
    ],
  },
  frostpine: {
    name: 'Elder Frostpine',
    where: 'On Frostfell, in the snow near the shore',
    needs: woodcutting(50),
    spots: [
      [-279, -207],
      [-212, -353],
    ],
  },
  starwood: {
    name: 'Elder Star',
    where: 'In the Highlands, where the stars fell',
    needs: woodcutting(FIND_LEVELS.elderstar.level),
    spots: [
      [184, -134],
      [111, -189],
    ],
  },
};
export const ELDER = {
  /** Pieces of heartwood in a tree that nobody cut for a while. One grows back in a night. */
  holds: 5,
  grows: 1,
  /** Blows for one piece. */
  blows: 6,
  /** What falls down beside the heartwood: logs of its own wood, and a mushroom now and then. */
  logs: 2,
  mushroom: 0.4,
  /** XP for a piece, as a part of the XP that a tree of this wood gives. */
  xp: 2,
  leastXp: 150,
  /** Radius in which nobody can walk, and how far from it the hero can work. */
  radius: 1.55,
  reach: 1.5,
  /** Nobody builds this close, and no other tree grows here. */
  clear: 4.2,
  /** From this close the player finds it. */
  finds: 15,
} as const;

// ---------- What a deposit hides ----------

/** Round stones that are opened at the anvil. Nobody knows before what is in them. */
export const GEODES = {
  geode: { opens: 'geode', part: 0.05, coins: 30, xp: 60 },
  /** In the deposits of the far isles. */
  farstone: { opens: 'farstone', part: 0.05, coins: 80, xp: 200 },
  /** In fallen stars. */
  starstone: { opens: 'starstone', part: 0.12, coins: 200, xp: 700 },
} as const satisfies Record<string, { opens: FindLevelId; part: number; coins: number; xp: number }>;
export type GeodeId = keyof typeof GEODES;
export const GEODE_IDS = Object.keys(GEODES) as GeodeId[];

/** What glitters in them, and in which kind. */
export const MINERALS = {
  rosequartz: { name: 'Rose quartz', in: 'geode' },
  citrine: { name: 'Citrine', in: 'geode' },
  malachite: { name: 'Malachite', in: 'geode' },
  bluelace: { name: 'Blue lace', in: 'geode' },
  smokequartz: { name: 'Smoky quartz', in: 'geode' },
  garnet: { name: 'Garnet', in: 'geode' },
  tidecrystal: { name: 'Tide crystal', in: 'farstone' },
  suncrystal: { name: 'Sun crystal', in: 'farstone' },
  icerose: { name: 'Ice rose', in: 'farstone' },
  petalstone: { name: 'Petal stone', in: 'farstone' },
  nightbloom: { name: 'Nightbloom', in: 'starstone' },
  stardust: { name: 'Stardust', in: 'starstone' },
} as const satisfies Record<string, { name: string; in: GeodeId }>;
export type MineralId = keyof typeof MINERALS;
export const MINERAL_IDS = Object.keys(MINERALS) as MineralId[];
export const mineralsIn = (geode: GeodeId): readonly MineralId[] =>
  MINERAL_IDS.filter((id) => MINERALS[id].in === geode);
/** How much more likely one is that the player does not have yet. */
export const NEW_MINERAL = 2.5;

// ---------- Old bones ----------

interface BoneInfo {
  name: string;
  isle: IsleId | 'home';
  where: string;
  spots: readonly [Spot, Spot];
}
/** The parts of a mammoth, two on each island. Together they stand in Lantern Cove. */
export const BONES = {
  forelegs: {
    name: 'Front legs',
    isle: 'home',
    where: 'In the Mill Meadows',
    spots: [
      [114, 105],
      [285, -315],
    ],
  },
  ribs: {
    name: 'Ribs',
    isle: 'home',
    where: 'In the Amber Woods, far from the camp',
    spots: [
      [421, 6],
      [179, -411],
    ],
  },
  hindlegs: {
    name: 'Back legs',
    isle: 'golden',
    where: 'On the Golden Coast',
    spots: [
      [-138, 304],
      [-106, 436],
    ],
  },
  tail: {
    name: 'Tail',
    isle: 'golden',
    where: 'In the Sunken Dunes',
    spots: [
      [-358, 592],
      [-95, 634],
    ],
  },
  spine: {
    name: 'Spine',
    isle: 'blossom',
    where: 'On Blossom Isle',
    spots: [
      [416, 323],
      [399, 416],
    ],
  },
  neck: {
    name: 'Neck',
    isle: 'blossom',
    where: 'In the Petal Hills',
    spots: [
      [304, 636],
      [220, 628],
    ],
  },
  skull: {
    name: 'Skull',
    isle: 'frost',
    where: 'On Frostfell',
    spots: [
      [-208, -281],
      [-311, -273],
    ],
  },
  tusks: {
    name: 'Tusks',
    isle: 'frost',
    where: 'In the Crystal Reach',
    spots: [
      [-475, -507],
      [-375, -547],
    ],
  },
} as const satisfies Record<string, BoneInfo>;
export type BoneId = keyof typeof BONES;
export const BONE_IDS = Object.keys(BONES) as BoneId[];
export const DIG = {
  blows: 24,
  /** Blows after which more of it shows. */
  steps: 4,
  radius: 1.3,
  reach: 1.7,
  clear: 3.6,
  finds: 15,
  xp: 450,
  gems: 10,
  /** For the whole animal. */
  allGems: 50,
} as const;

/** Places that stay free of trees, for what was there before anybody else. */
export const OLD_PLACES: readonly (Vec2 & { r: number })[] = [
  ...Object.values(ELDERS).flatMap(({ spots }) => spots.map(([x, z]) => ({ x, z, r: ELDER.clear }))),
  ...Object.values(BONES).flatMap(({ spots }) => spots.map(([x, z]) => ({ x, z, r: DIG.clear }))),
];
