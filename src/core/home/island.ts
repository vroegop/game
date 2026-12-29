import type { Vec2 } from '../math';
import { Island } from './coast';
import { River } from './river';

/**
 * Homestead Isle: about 220 paces from coast to coast. The home of the player lies in the west of it,
 * around (0, 0), close to the bay where the river ends.
 */
export const HOME_ISLAND = new Island({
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
});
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
/** Dry land, at least `inland` paces from the sea and `bank` from the river. */
export const onLand = (x: number, z: number, inland: number, bank = 0) =>
  HOME_ISLAND.inland(x, z) >= inland && HOME_RIVER.edge(x, z) >= bank;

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
