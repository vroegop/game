import { HOME_LAKES, HOME_LOBES, ISLE_IDS, isleInfo, type IsleId, type Lobe } from '../data';
import type { Vec2 } from '../math';
import { type Coast, inlandOf, Island, type IslandPlan, Landmass } from './coast';
import { River } from './river';

/**
 * The middle of Homestead Isle, which was the whole island at first. Everything in it stands where it stood,
 * because saves count it. The home of the player lies in the west of it, around (0, 0), close to the bay where
 * the river ends.
 */
const HEART: IslandPlan = {
  x: 30,
  z: -30,
  radius: 106,
  seed: 1.4,
  beach: 4.5,
  waves: [
    [0.05, 2],
    [0.045, 3],
    [0.035, 5],
    [0.018, 9],
    [0.012, 17],
  ],
  bays: [
    // The harbor bay, with a cape on each side.
    { angle: 2.36, width: 0.2, depth: 17 },
    { angle: 2.02, width: 0.13, depth: -10 },
    { angle: 2.74, width: 0.14, depth: -8 },
    // The cove in the east.
    { angle: -0.35, width: 0.16, depth: 15 },
    { angle: 0.75, width: 0.1, depth: 9 },
    { angle: -2.1, width: 0.14, depth: 12 },
  ],
};
export const HEARTLAND = new Island(HEART);
const outline = ({ at: [x, z], radius, seed }: Lobe) => new Island({ x, z, radius, seed, beach: 4.5 });
/**
 * Homestead Isle as it was before the world grew: about 350 by 450 paces, with the west coast of the heartland.
 * Everything in it stands where it stood, because saves count that too.
 */
export const OLD_HOMESTEAD = new Island({
  ...HEART,
  capes: [
    // Whispering Pines, the Highlands, Amber Woods and Mill Meadows, with a fjord between each two.
    { angle: -1.72, width: 0.76, length: 122 },
    { angle: -0.93, width: 0.7, length: 138 },
    { angle: 0.02, width: 0.8, length: 140 },
    { angle: 0.86, width: 0.6, length: 108 },
  ],
});
/** Homestead Isle: about 1050 by 850 paces. It grew to the north and east, so the harbor lies where it always was. */
export const HOME_ISLAND: Coast = new Landmass(
  [OLD_HOMESTEAD, ...HOME_LOBES.map(outline)],
  HOME_LAKES.map(outline),
);
/** The far islands as they were before the world grew. */
export const OLD_ISLES = Object.fromEntries(ISLE_IDS.map((id) => [id, outline(isleInfo(id))])) as Record<
  IsleId,
  Island
>;
/** The far islands. They grew away from Homestead Isle, so a voyage is as long as it was. */
export const ISLE_LANDS = Object.fromEntries(
  ISLE_IDS.map((id) => [id, new Landmass([OLD_ISLES[id], ...isleInfo(id).lobes.map(outline)])]),
) as Record<IsleId, Coast>;
/** Land that stays as it is, where the player can build and live. */
export const SETTLED: readonly Coast[] = [HOME_ISLAND, ...Object.values(ISLE_LANDS)];
/** Paces from the closest coast of an island to live on. */
export const settledInland = (x: number, z: number) => inlandOf(SETTLED, x, z);
/** Paces from the water. */
export const WALKABLE = 1.3;
export const BUILDABLE = 5;

/** From the highlands in the east to the harbor bay in the west, past the camp. The only place with flint. */
export const HOME_RIVER = new River({
  bends: [
    [98, -86, 0.8],
    [90, -80, 1.1],
    [82, -78, 1.2],
    [73, -71, 1.2],
    [67, -61, 1.3],
    [58, -55, 1.2],
    [48, -47, 1.3],
    [42, -36, 1.4],
    [33, -29, 1.3],
    [24, -23.5, 1.2],
    [17.6, -14.5, 1.1],
    [15.4, -9, 1.2],
    [12.6, -3.4, 1.35],
    [8.4, 1.8, 1.45],
    [4.4, 6, 1.5],
    [-1, 8.9, 1.55],
    [-6.6, 11.4, 1.6],
    [-11.4, 15.6, 1.9],
    [-15.2, 20.4, 2.3],
    [-20, 26, 2.7],
    [-27, 31, 3.4],
    [-34, 37, 4.6],
    [-42, 44, 6],
  ],
  fords: [
    { x: 11, z: -1.2 },
    { x: -3.6, z: 10 },
    { x: -17.6, z: 23.4 },
    { x: 29, z: -26.4 },
    { x: 46, z: -43 },
    { x: 62, z: -57.6 },
    { x: 78, z: -75.6 },
  ],
});
/** Dry land to live on, at least `inland` paces from the sea and `bank` from the river. */
export const onLand = (x: number, z: number, inland: number, bank = 0) =>
  settledInland(x, z) >= inland && HOME_RIVER.edge(x, z) >= bank;

/** The fire everything starts around. It stands aside, so there is open ground to build on. */
export const CAMP: Vec2 = { x: -6, z: 5.6 };
export const SEAT: Vec2 = { x: CAMP.x - 1.7, z: CAMP.z - 0.3 };
export const START: Vec2 = { x: -3.7, z: 5.4 };
/** The first flint, in sight of the start. */
export const FIRST_FLINT: Vec2 = { x: 1.2, z: 5.3 };
/** What stands at the camp and cannot be moved. */
export const CAMP_OBSTACLES = [
  { ...CAMP, r: 0.95 },
  { ...SEAT, r: 0.6 },
];
