import type { TreeKind } from './gathering';

interface RegionInfo {
  name: string;
  /** Where its name stands on the map. */
  label: readonly [x: number, z: number];
  /** The parts it is made of: a place belongs to the closest one. */
  parts: readonly (readonly [x: number, z: number, size: number])[];
  trees: readonly TreeKind[];
  /** Groups of trees, and how many stand in each. */
  groves: number;
  perGrove: number;
  stone: number;
  ore: number;
  iron: number;
  /** Rocks that hold four times as much. */
  veins: { ore: number; iron: number };
}

/** The parts of Homestead Isle. "Up" on the screen and on the map is -x and -z. */
export const REGIONS = {
  vale: {
    name: 'Harbor Vale',
    label: [-12, -10],
    parts: [[-4, 6, 34]],
    trees: ['pine', 'round', 'block'],
    groves: 9,
    perGrove: 9,
    stone: 6,
    ore: 4,
    iron: 0,
    veins: { ore: 0, iron: 0 },
  },
  pines: {
    name: 'Whispering Pines',
    label: [-4, -84],
    parts: [
      [-14, -64, 44],
      [18, -104, 34],
    ],
    trees: ['pine', 'pineTall', 'pine', 'cone'],
    groves: 34,
    perGrove: 12,
    stone: 9,
    ore: 16,
    iron: 5,
    veins: { ore: 4, iron: 1 },
  },
  meadows: {
    name: 'Mill Meadows',
    label: [36, 22],
    parts: [
      [36, 38, 40],
      [30, 2, 20],
    ],
    trees: ['round', 'block'],
    groves: 13,
    perGrove: 6,
    stone: 10,
    ore: 10,
    iron: 3,
    veins: { ore: 2, iron: 0 },
  },
  woods: {
    name: 'Amber Woods',
    label: [86, -22],
    parts: [[94, 0, 40]],
    trees: ['autumnRound', 'autumnBlock', 'autumnRound', 'round'],
    groves: 26,
    perGrove: 12,
    stone: 8,
    ore: 10,
    iron: 8,
    veins: { ore: 2, iron: 2 },
  },
  highlands: {
    name: 'The Highlands',
    label: [58, -64],
    parts: [
      [78, -84, 46],
      [54, -52, 24],
    ],
    trees: ['cone', 'pineTall'],
    groves: 17,
    perGrove: 7,
    stone: 16,
    ore: 6,
    iron: 26,
    veins: { ore: 1, iron: 6 },
  },
} as const satisfies Record<string, RegionInfo>;
export type RegionId = keyof typeof REGIONS;
export const REGION_IDS = Object.keys(REGIONS) as RegionId[];
export const regionInfo = (id: RegionId): RegionInfo => REGIONS[id];

/** Tall ruins that can only be found by walking there. Each has a fire to rest at. What repairs them is in repairs.ts. */
export const LANDMARKS = {
  lighthouse: { name: 'The Old Lighthouse' },
  mill: { name: 'The Red Mill' },
  oak: { name: 'The Great Oak' },
  mine: { name: 'The Lost Mine' },
  wreck: { name: 'The Broken Ship' },
} as const;
export type LandmarkId = keyof typeof LANDMARKS;
export const LANDMARK_IDS = Object.keys(LANDMARKS) as LandmarkId[];
/** From this close a landmark counts as found. */
export const FIND_REACH = 9;
