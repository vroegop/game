import { VILLAGE, type CropId, type VillagerId } from '../data';
import type { Vec2 } from '../math';
import { Rng } from '../rng';
import type { Circle } from '../rules/path';
import type { MoveId } from '../sim/body';

/**
 * The village is drawn as the camera sees it: how far to the right of the square, and how far towards the camera.
 * High things stand at the back and low things in front, so the square stays in view.
 */
export type Place = readonly [right: number, front: number];

const HALF = Math.SQRT1_2;
/** The camera looks from the south-east. Whatever has turn 0 here faces it. */
const FACES_CAMERA = Math.PI / 4;
/** The square lies closer to the bay than the middle of the ground, so that the jetty is part of the village. */
export const SQUARE = { x: VILLAGE.ground.x - 20 * HALF, z: VILLAGE.ground.z + 20 * HALF } as const;
export const inVillage = ([right, front]: Place): Vec2 => ({
  x: SQUARE.x + (right + front) * HALF,
  z: SQUARE.z + (front - right) * HALF,
});
export const turned = (turn: number) => FACES_CAMERA + turn;
/** Paces from the middle of the square to its edge. */
export const PAVED = 6.4;

/** Houses and what belongs to them, that hide someone behind them. */
export type HouseId =
  | 'townhall'
  | 'tavern'
  | 'smithy'
  | 'market'
  | 'cottage'
  | 'cottageGold'
  | 'cottageTall'
  | 'cottageTallGold'
  | 'stables';
export type VillageTree = 'treeRound' | 'treeRoundAutumn' | 'treeBlockAutumn' | 'treeBlock';
export type VillageThing =
  | HouseId
  | VillageTree
  | 'bush'
  | 'caravan'
  | 'horse'
  | 'horseBrown'
  | 'hay'
  | 'vegetables'
  | 'fruit'
  | 'groceries'
  | 'openCrate'
  | 'cask'
  | 'bucket'
  | 'trough'
  | 'lumber'
  | 'well'
  | 'wheelbarrow'
  | 'stall'
  | 'flowerStall'
  | 'fountain'
  | 'statue'
  | 'arch'
  | 'signpost'
  | 'lampPost'
  | 'bench'
  | 'table'
  | 'flowerBox'
  | 'flowerBed'
  | 'fence'
  | 'wildflowers'
  | 'laundry'
  | 'beehive'
  | 'scarecrow'
  | 'anvil'
  | 'waystone'
  | 'boatOnLand'
  | 'plinth'
  | 'jetty';

export interface Standing extends Vec2 {
  readonly id: VillageThing;
  readonly turn: number;
  readonly size: number;
  /** Stands there from this step of the village on. */
  readonly step: number;
}

/** Half the width and half the depth that nobody walks through, in paces at size 1. Without it people walk over it. */
const SOLID: Partial<Record<VillageThing, readonly [wide: number, deep: number]>> = {
  townhall: [0.68, 0.74],
  tavern: [0.54, 0.6],
  smithy: [0.6, 0.55],
  market: [0.82, 0.6],
  cottage: [0.32, 0.37],
  cottageGold: [0.32, 0.37],
  cottageTall: [0.4, 0.48],
  cottageTallGold: [0.4, 0.48],
  stables: [0.8, 0.9],
  caravan: [0.3, 0.6],
  horse: [0.1, 0.32],
  horseBrown: [0.1, 0.32],
  hay: [0.2, 0.11],
  vegetables: [0.19, 0.1],
  fruit: [0.19, 0.1],
  groceries: [0.19, 0.1],
  openCrate: [0.12, 0.1],
  cask: [0.1, 0.1],
  bucket: [0.07, 0.07],
  trough: [0.19, 0.09],
  lumber: [0.33, 0.16],
  well: [0.3, 0.34],
  wheelbarrow: [0.4, 0.55],
  stall: [1.3, 0.75],
  flowerStall: [1.25, 0.6],
  fountain: [2.1, 2.1],
  signpost: [0.2, 0.2],
  lampPost: [0.16, 0.16],
  bench: [0.8, 0.3],
  table: [0.65, 0.65],
  flowerBox: [0.7, 0.25],
  fence: [1, 0.12],
  beehive: [0.35, 0.35],
  scarecrow: [0.25, 0.25],
  anvil: [0.45, 0.35],
  waystone: [0.75, 0.75],
  boatOnLand: [0.9, 1.7],
  plinth: [3.4, 1.5],
  treeRound: [0.4, 0.4],
  treeRoundAutumn: [0.4, 0.4],
  treeBlock: [0.4, 0.4],
  treeBlockAutumn: [0.4, 0.4],
};

/** Houses are this many times as large as in the kit, so that people fit through their doors. */
const HOUSE = 6;
const GOODS = 4.4;

type Put = readonly [id: VillageThing, right: number, front: number, turn?: number, size?: number];
const TOWN: readonly Put[] = [
  // Around the square.
  ['townhall', 0, -12.9, 0, HOUSE],
  ['tavern', -9.8, -5.6, 0.75, HOUSE],
  ['smithy', 10.4, -5.6, -0.6, HOUSE],
  ['market', -10.4, 5.6, 1.1, HOUSE * 0.88],
  ['stall', 7.1, 2.4, -0.5],
  ['fountain', 0, 0, 0, 0.92],
  // Homes behind it, and along the road.
  ['cottageTall', -8.9, -16.8, 0.34, HOUSE],
  ['cottageTallGold', 9.2, -16.4, -0.32, HOUSE],
  ['cottage', 17.4, -12.4, -0.5, HOUSE],
  ['cottage', 9.3, 15.6, -1, HOUSE],
  ['cottageGold', -8.4, 14.8, 1, HOUSE],
  ['stables', -10.6, 25, 1.15, HOUSE * 0.85],
];
/** Where the mammoth stands that the player digs up, part by part. */
const BONE_YARD: Place = [9, 32];
const DETAILS: readonly Put[] = [
  // The road in from the south.
  ['arch', 0.5, 23.4, 0],
  ['waystone', 4.9, 25.6],
  ['signpost', -2.9, 8.9, 0.2],
  ['signpost', -14.4, -10.6, 0.5],
  // Light.
  ['lampPost', -6.2, -3.4],
  ['lampPost', 6.2, -3.9],
  ['lampPost', -5.7, 4.9],
  ['lampPost', 4.7, 6.2],
  ['lampPost', -2.7, 12],
  ['lampPost', 3.6, 16.6],
  ['lampPost', -2.3, 21],
  ['lampPost', 12.4, 9.4],
  ['lampPost', -17.6, -1.7],
  ['lampPost', -5.5, -10.6],
  ['lampPost', 5.7, -9.9],
  // The square.
  ['bench', -3.9, 2.4, 1],
  ['bench', 3.6, 3, -0.95],
  ['bench', -3.9, -2.9, 2.2],
  ['flowerBox', 3.9, -3.2, -0.86],
  ['flowerBox', -3, -7.6, 0],
  ['flowerBox', 3, -7.6, 0],
  ['flowerBed', -4.9, -7.4],
  // The tavern.
  ['table', -6, -7.4, 0.4],
  ['table', -8.4, -10.6, 0.1],
  ['cask', -13.2, -1.6, 0, GOODS],
  ['cask', -13.9, -2.4, 0.7, GOODS],
  ['cask', -6.9, -1.6, 0.5, GOODS],
  // The market.
  ['vegetables', -7, 8.2, 1.1, GOODS],
  ['fruit', -7.7, 9.7, 0.9, GOODS],
  ['openCrate', -9, 10.3, 0.5, GOODS],
  ['groceries', -7.2, 2.4, 1.6, GOODS],
  // The forge.
  ['anvil', 6.9, -6.6, -0.6],
  ['lumber', 14.6, -1.4, -0.5, GOODS * 0.8],
  ['bucket', 7.9, -7.6, 0, GOODS * 1.1],
  // The trader.
  ['openCrate', 9.6, 4.3, -0.9, GOODS],
  ['cask', 8.6, 5.1, 0, GOODS * 0.9],
  // Homes and their gardens.
  ['well', -14, -14.6, 0.5, 3.4],
  ['flowerBox', -7.4, -12.9, 0.34],
  ['flowerBox', 10.9, -12.9, -0.32],
  ['flowerBed', -5.4, -19.4],
  ['laundry', 13.9, -17.4, -0.35],
  ['fence', 13.6, -9.4, -0.2],
  ['fence', 15.6, -8.9, -0.3],
  ['fence', 19.6, -7.9, -0.2],
  ['fence', 21.6, -7.5, -0.2],
  ['flowerBed', 14.3, -10.9],
  ['flowerBed', 20.8, -9.4],
  // Along the road: a garden on each side.
  ['fence', 4.5, 12.4, -1.4],
  ['fence', 4.8, 14.4, -1.4],
  ['fence', 5.4, 18.4, -1.2],
  ['fence', 6.8, 19.8, -0.3],
  ['fence', 8.8, 20.2, -0.1],
  ['flowerBed', 6.4, 12.2],
  ['flowerBed', 7.1, 18.4],
  ['fence', -4.3, 13.4, 1.45],
  ['fence', -4.2, 17.6, 1.5],
  ['fence', -4.4, 19.4, 1.4],
  ['fence', -5.6, 20.7, 0.3],
  ['fence', -7.5, 21.1, 0.1],
  ['flowerBed', -5.8, 18.7],
  ['flowerBed', -5.7, 11.7],
  ['beehive', -11.9, 17.4, 0.6],
  ['beehive', -12.7, 15.9, 0.9],
  // The stables.
  ['hay', -4.6, 25.2, 0.5, 5.4],
  ['hay', -4.9, 27, 1.7, 5.4],
  ['trough', -5.4, 30, 1.1, GOODS * 1.2],
  ['horseBrown', -2.9, 30.6, -1.4, 4],
  // Room for something large, across the road from the stables.
  ['plinth', ...BONE_YARD],
  // The bay.
  ['jetty', -23, 0.4, -Math.PI / 2],
  ['boatOnLand', -20, 6, 0.7],
  ['cask', -20.6, -2.4, 0.4, GOODS],
  ['openCrate', -19.4, -3, 0.9, GOODS],
  // The farm.
  ['scarecrow', 24.6, 5.4, -0.3],
  ['wheelbarrow', 16.8, 4.9, 0.9],
  ['hay', 15.4, 14.6, 0.4, 5.4],
  ['hay', 17.2, 16, -0.5, 5.4],
  ['vegetables', 15.6, 6.4, 1.2, GOODS],
  ['trough', 26.6, 14.6, 0, GOODS * 1.2],
];
const WOODS: readonly Put[] = [
  ['treeRoundAutumn', -4.4, -21.6, 1, 1.05],
  ['treeRound', 4.6, -20.6, 2, 1.1],
  ['treeBlockAutumn', 0.4, -22.6, 0.4, 1],
  ['treeRoundAutumn', 13.4, -21.6, 3, 1.1],
  ['treeRound', 19, -18.4, 1.2, 1],
  ['treeBlockAutumn', 24, -14.6, 2.2, 1.1],
  ['treeRoundAutumn', 26.8, -9.4, 0.2, 1.05],
  ['treeRound', 15.6, -5, 0.7, 0.8],
  ['treeBlock', 35, -8, 1, 1.1],
  ['treeRoundAutumn', 38, 0, 2, 1.15],
  ['treeBlockAutumn', 38.4, 9, 3, 1],
  ['treeRound', 36, 17, 0, 1.1],
  ['treeRoundAutumn', 29, 21.6, 1, 1],
  ['treeRound', 20, 22.6, 2, 1.05],
  ['treeBlockAutumn', 12.6, 23.6, 0.5, 0.95],
  ['treeRoundAutumn', 8.8, 27.4, 4, 1.05],
  ['treeRound', -16, 12.4, 1, 0.95],
  ['treeRoundAutumn', -17.6, 20, 2, 1.05],
  ['treeRound', -16.4, -7, 0.3, 0.85],
  ['bush', -4.6, -10.9, 0, 1.4],
  ['bush', 5, -11.6, 1, 1.5],
  ['bush', -13.2, -9.4, 2, 1.4],
  ['bush', 14, -6.4, 0, 1.4],
  ['bush', 13, 18, 1, 1.6],
  ['bush', -13.4, 10, 2, 1.7],
  ['bush', -12.8, 12.6, 0, 1.4],
  ['bush', 4.4, 21.6, 0.5, 1.5],
  ['bush', -3.7, 23.4, 2, 1.6],
  ['bush', 22.4, -12, 0, 1.6],
  ['bush', 5.3, 23.3, 2.5, 1.3],
];
/** Flowers that grew by themselves. */
const FLOWERS: readonly Place[] = [
  [-3.4, 7.4],
  [-6.6, -5],
  [4.9, -6.9],
  [-1.6, -8.2],
  [1.7, -8.3],
  [7, 6.6],
  [-2.3, 9.8],
  [2.2, 8.4],
  [-2, 14.2],
  [3, 13.6],
  [2.8, 19],
  [-2.4, 17.6],
  [-2, 22.6],
  [3, 24.6],
  [-7.6, -1.2],
  [-10.6, 1],
  [-12.4, -1.2],
  [-15, 1.6],
  [-16.8, -0.9],
  [-18.8, 1.8],
  [-9.4, -9.8],
  [-10, -13],
  [8, -13.4],
  [12.4, -9.8],
  [16, -9.6],
  [9.6, -1],
  [11.4, 0],
  [13.6, 4.4],
  [10.8, 9.4],
  [14.6, 9.8],
  [18.6, 9.4],
  [-6, 13],
  [6.6, 13.6],
  [-6.2, 17],
  [6, 20.6],
  [-3, 28],
  [4, 29.6],
  [22.2, 1.2],
  [29.6, 6.6],
  [-12.2, 8.4],
  [-4.6, 22.2],
  [12.2, 12.4],
];
/** What the village adds when it grows, step by step. */
const LATER: readonly (readonly Put[])[] = [
  [
    ['flowerStall', 6.6, 8.3, -0.7],
    ['flowerBox', 8.7, 10.4, -0.7],
    ['flowerBox', 5, 10.2, -0.4],
  ],
  [
    ['caravan', 12.6, 2.6, -0.85, 5],
    ['horse', 12.8, 6.8, -1.9, 4],
    ['hay', 15.3, 1.6, 0.7, 4.6],
  ],
  [['statue', 0, 0, 0, 0.92]],
];

/** On its plinth, with its long side to the camera. It looks to the right. */
export const MAMMOTH = { ...inVillage(BONE_YARD), turn: turned(0), top: 0.18, size: 1 } as const;

const stand =
  (step: number) =>
  ([id, right, front, turn = 0, size = 1]: Put): Standing => ({
    id,
    ...inVillage([right, front]),
    turn: turned(turn),
    size,
    step,
  });
export const VILLAGE_THINGS: readonly Standing[] = [
  ...[...TOWN, ...DETAILS, ...WOODS].map(stand(0)),
  ...FLOWERS.map(([right, front], i) => stand(0)(['wildflowers', right, front, i, 0.9 + (i % 4) * 0.12])),
  ...LATER.flatMap((list, i) => list.map(stand(i + 1))),
];
export const isHouse = (id: VillageThing): id is HouseId => TOWN.some(([one]) => one === id) && !OPEN.has(id);
/** In `TOWN`, but nobody can be hidden by it. */
const OPEN = new Set<VillageThing>(['stall', 'fountain']);

// ---------- Fields ----------

export interface VillageBed extends Vec2 {
  readonly turn: number;
  readonly crop: CropId;
  readonly ripe: boolean;
}
/** Rows of beds: what grows in them, their first corner, and how many to the right and towards the camera. */
const PLOTS: readonly (readonly [crop: CropId, right: number, front: number, wide: number, deep: number])[] =
  [
    ['wheat', 19, -5.6, 4, 3],
    ['pumpkin', 29, -5.6, 2, 3],
    ['carrot', 19, 2.4, 2, 3],
    ['tomato', 27, 2.4, 3, 2],
    ['potato', 19, 10.4, 3, 2],
    ['wheat', 27, 8.4, 3, 2],
  ];
const BED = 2;
export const VILLAGE_BEDS: readonly VillageBed[] = PLOTS.flatMap(([crop, right, front, wide, deep], plot) => {
  const rng = new Rng(40 + plot);
  return Array.from({ length: wide * deep }, (_, i) => ({
    ...inVillage([right + (i % wide) * BED, front + Math.floor(i / wide) * BED]),
    turn: turned(0),
    crop,
    ripe: rng.chance(0.78),
  }));
});

// ---------- Roads ----------

/** Lines that people walk, and half their width. */
export const VILLAGE_ROADS: readonly { half: number; line: readonly Vec2[] }[] = (
  [
    [
      1.5,
      [
        [0, 5],
        [0.2, 11],
        [0.9, 17],
        [0.5, 23.4],
        [1.4, 31],
        [3.6, 38],
      ],
    ],
    [
      1.2,
      [
        [-4, -4.6],
        [-7, -8.6],
        [-11.4, -11.6],
        [-16.4, -13.4],
      ],
    ],
    [
      1.2,
      [
        [-5, 0],
        [-14, 0.2],
        [-24, 0.4],
      ],
    ],
    [
      1.1,
      [
        [2.4, 5],
        [6, 6.4],
        [12, 7.8],
        [17, 8.4],
        [25, 7.4],
      ],
    ],
    [
      1.1,
      [
        [4.4, -4.6],
        [6.4, -9],
        [9.4, -11.6],
        [15.6, -7.6],
      ],
    ],
    [
      1,
      [
        [0.6, 19],
        [-3.4, 22.6],
        [-6, 23.6],
      ],
    ],
    [
      0.9,
      [
        [-7, -8.6],
        [-7.9, -13],
      ],
    ],
    [
      0.8,
      [
        [0.8, 16],
        [6.4, 16],
      ],
    ],
    [
      0.8,
      [
        [0.8, 15.4],
        [-5.6, 15.4],
      ],
    ],
  ] as const
).map(([half, line]) => ({ half, line: line.map(inVillage) }));

// ---------- The bay ----------

/** The jetty runs from the beach into the bay. */
const JETTY_START: Place = [-23, 0.4];
export const VILLAGE_JETTY = {
  ...inVillage(JETTY_START),
  heading: turned(-Math.PI / 2),
  length: 15,
  half: 1.05,
  height: 0.42,
} as const;
const [SIN, COS] = [Math.sin(VILLAGE_JETTY.heading), Math.cos(VILLAGE_JETTY.heading)];
const onJetty = ({ x, z }: Vec2) => {
  const [dx, dz] = [x - VILLAGE_JETTY.x, z - VILLAGE_JETTY.z];
  return { along: dx * SIN + dz * COS, right: dx * COS - dz * SIN };
};
export function isOnJetty(p: Vec2, margin = 0): boolean {
  const { along, right } = onJetty(p);
  return (
    along > -margin && along < VILLAGE_JETTY.length + margin && Math.abs(right) < VILLAGE_JETTY.half + margin
  );
}
/** The planks slope up from the beach. */
export function jettyHeight(p: Vec2): number {
  if (!isOnJetty(p, 0.3)) return 0;
  return VILLAGE_JETTY.height * Math.min(1, Math.max(0, onJetty(p).along / 2.5));
}
/** Where Juno's boat lies, on the side of the camera. */
export const JUNO_BERTH = { ...inVillage([-36, 4.4]), heading: turned(-Math.PI / 2) } as const;

/** Where a quick move ends: on the road, just outside the gate, with the whole village ahead. */
export const VILLAGE_GATE: Vec2 = inVillage([1.8, 26.6]);

// ---------- What is in the way ----------

const ROUND = 0.9;
/** Circles along the walls of something square. A round body slides along them. */
function wallsOf({ id, x, z, turn, size }: Standing): Circle[] {
  const solid = SOLID[id];
  if (!solid) return [];
  const [wide, deep] = [solid[0] * size, solid[1] * size];
  if (id === 'fountain') return [{ x, z, r: wide }];
  const r = Math.min(ROUND, wide, deep);
  const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
  const rows = (half: number) => {
    const reach = half - r;
    const n = Math.max(1, Math.ceil((reach * 2) / (r * 1.1)) + (reach > 0.01 ? 1 : 0));
    return Array.from({ length: n }, (_, i) => (n === 1 ? 0 : -reach + (i / (n - 1)) * reach * 2));
  };
  const [across, along] = [rows(wide), rows(deep)];
  return across.flatMap((u, i) =>
    along.flatMap((v, j) => {
      const inside = i > 0 && i < across.length - 1 && j > 0 && j < along.length - 1;
      return inside ? [] : [{ x: x + cos * u + sin * v, z: z - sin * u + cos * v, r }];
    }),
  );
}
const archPosts = (arch: Standing): Circle[] =>
  [-ARCH_HALF, ARCH_HALF].map((side) => ({
    x: arch.x + Math.cos(arch.turn) * side,
    z: arch.z - Math.sin(arch.turn) * side,
    r: 0.35,
  }));
/** From the middle of the gate to its posts. */
export const ARCH_HALF = 2.5;
/** Everything that stands in the way at a step of the village. */
export const villageObstacles = (step: number): Circle[] =>
  VILLAGE_THINGS.filter((thing) => thing.step === step).flatMap((thing) =>
    thing.id === 'arch' ? archPosts(thing) : wallsOf(thing),
  );

/** Where people walk, build and farm, so that nothing grows there. */
export const villageGround = (): Circle[] => [
  { ...SQUARE, r: PAVED + 0.6 },
  ...VILLAGE_THINGS.flatMap(wallsOf),
  ...VILLAGE_BEDS.map(({ x, z }) => ({ x, z, r: 1.4 })),
  ...VILLAGE_ROADS.flatMap(({ half, line }) =>
    line.slice(1).flatMap((to, i) => {
      const from = line[i]!;
      const n = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / half);
      return Array.from({ length: n + 1 }, (_, k) => ({
        x: from.x + ((to.x - from.x) * k) / n,
        z: from.z + ((to.z - from.z) * k) / n,
        r: half * 0.85,
      }));
    }),
  ),
];

// ---------- People ----------

/** Something that someone does in a place, for a while. */
export interface Stop {
  at: Vec2;
  /** Where they look. */
  to: Vec2;
  /** What they do there, over and over. Without it they only stand. */
  act?: MoveId;
  sits?: 'bench' | 'ground';
  seconds: number;
}
interface Day {
  work: readonly Stop[];
  evening: Stop;
}
type Spot = readonly [at: Place, to: Place, seconds: number, act?: MoveId];
const stop = ([at, to, seconds, act]: Spot): Stop => ({
  at: inVillage(at),
  to: inVillage(to),
  seconds,
  ...(act ? { act } : {}),
});
const seat = (at: Place, to: Place, sits: 'bench' | 'ground'): Stop => ({
  at: inVillage(at),
  to: inVillage(to),
  sits,
  seconds: 40,
});
const ELDER_BENCH = seat([-3.9, 2.4], [-1, 4.4], 'bench');

export const VILLAGER_DAYS: Record<VillagerId, Day> = {
  elder: { work: [ELDER_BENCH], evening: ELDER_BENCH },
  smith: {
    work: [
      stop([[6, -5.6], [6.9, -6.6], 16, 'hammer']),
      stop([[7.1, -8.3], [7.9, -7.6], 3, 'use']),
      stop([[6, -5.6], [6.9, -6.6], 14, 'hammer']),
      stop([[12.6, 0], [14.6, -1.4], 5, 'pickUp']),
    ],
    evening: stop([[-4.9, -6.6], [-6, -7.4], 30, 'use']),
  },
  farmer: {
    work: [
      stop([[17.4, 3.4], [19, 3.4], 10, 'dig']),
      stop([[24.4, 3.6], [27, 3.4], 8, 'sow']),
      stop([[24.2, 11.4], [23, 11.4], 9, 'pour']),
      stop([[15.6, 4.9], [16.8, 4.9], 5, 'pickUp']),
      stop([[17.4, -3.6], [19, -3.6], 9, 'dig']),
    ],
    evening: stop([[-7.4, -9.4], [-8.4, -10.6], 30, 'use']),
  },
  keeper: {
    work: [
      stop([[-5.8, 8.6], [-7, 8.2], 7, 'use']),
      stop([[-5.9, 2.6], [-7.2, 2.4], 6, 'use']),
      stop([[-4.9, -6.4], [-6, -7.4], 6, 'use']),
      stop([[-6.4, 10.1], [-7.7, 9.7], 8, 'pickUp']),
    ],
    evening: stop([[-7.1, -8.4], [-6, -7.4], 30]),
  },
  gardener: {
    work: [
      stop([[3.2, -4.1], [3.9, -3.2], 6, 'pour']),
      stop([[3, -6.6], [3, -7.6], 6, 'pour']),
      stop([[5.9, 10.9], [6.4, 12.2], 8, 'dig']),
      stop([[-4.2, 11.4], [-5.7, 11.7], 7, 'pour']),
      stop([[-3, -6.6], [-3, -7.6], 5, 'pour']),
    ],
    evening: seat([3.6, 3], [1, 5], 'bench'),
  },
  girl: { work: [], evening: seat([-2.2, 4.4], [-3.9, 2.4], 'ground') },
  boy: { work: [], evening: seat([-3.6, 4.9], [-3.9, 2.4], 'ground') },
};
/** Where children run to while they play tag, in any order. */
export const PLAYGROUND: readonly Vec2[] = (
  [
    [0, 4.4],
    [4.2, 0.6],
    [1.6, -5],
    [-2, -5],
    [-4.8, 0.2],
    [-0.8, 8.4],
    [1, 11.6],
    [3.2, 5],
  ] as const
).map(inVillage);
