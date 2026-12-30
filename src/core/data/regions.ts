import type { RockKind, TreeKind } from './gathering';
import type { GoodId } from './goods';
import type { IsleId } from './sailing';

/** A part of a region: its middle, and how far it pulls. A place belongs to the part that pulls hardest. */
export type RegionPart = readonly [x: number, z: number, size: number];

/** What grows and lies somewhere. */
export interface Growth {
  /** Groups of trees, and how many stand in each. */
  groves: number;
  perGrove: number;
  stone: number;
  ore: number;
  iron: number;
  /** Rocks that hold four times as much. */
  veins: { ore: number; iron: number };
  hills: number;
}
/**
 * Iron lies on the outskirts of Homestead Isle. In the old middle there is tin in the same places, so
 * the rocks keep their numbers.
 */
export const HEART_TURNS: Partial<Record<RockKind, RockKind>> = { iron: 'tin' };
interface RegionInfo {
  name: string;
  trees: readonly TreeKind[];
  /** The far island that it covers. Without one it lies on Homestead Isle. */
  isle?: IsleId;
  /**
   * The old middle of Homestead Isle. Saves count the trees and rocks here one by one, so a change to
   * these numbers needs a migration.
   */
  heart?: Growth & { parts: readonly RegionPart[] };
  /** The rest of the land. New things can be added at the end without a migration. */
  wide?: Growth & { parts: readonly RegionPart[] };
  /** Rocks that hold something else here. They keep their number and place, so saves stay right. */
  turns?: Partial<Record<RockKind, RockKind>>;
  /** What the sea leaves on this shore in the morning, once the player knows it. */
  tide?: { good: GoodId; n: number };
}

/** "Up" on the screen and on the map is -x and -z. */
export const REGIONS = {
  vale: {
    name: 'Harbor Vale',
    trees: ['pine', 'round', 'block'],
    heart: {
      parts: [[-4, 6, 34]],
      groves: 9,
      perGrove: 9,
      stone: 6,
      ore: 4,
      iron: 0,
      veins: { ore: 0, iron: 0 },
      hills: 0,
    },
  },
  pines: {
    name: 'Whispering Pines',
    trees: ['pine', 'pineTall', 'pine', 'cone'],
    heart: {
      parts: [
        [-14, -64, 44],
        [18, -104, 34],
      ],
      groves: 34,
      perGrove: 12,
      stone: 9,
      ore: 16,
      iron: 5,
      veins: { ore: 4, iron: 1 },
      hills: 7,
    },
    wide: {
      parts: [[0, -172, 62]],
      groves: 44,
      perGrove: 13,
      stone: 14,
      ore: 16,
      iron: 6,
      veins: { ore: 4, iron: 1 },
      hills: 10,
    },
  },
  meadows: {
    name: 'Mill Meadows',
    trees: ['round', 'block'],
    heart: {
      parts: [
        [36, 38, 40],
        [30, 2, 20],
      ],
      groves: 13,
      perGrove: 6,
      stone: 10,
      ore: 10,
      iron: 3,
      veins: { ore: 2, iron: 0 },
      hills: 4,
    },
    wide: {
      parts: [[112, 96, 60]],
      groves: 20,
      perGrove: 7,
      stone: 16,
      ore: 14,
      iron: 2,
      veins: { ore: 4, iron: 0 },
      hills: 6,
    },
  },
  woods: {
    name: 'Amber Woods',
    trees: ['autumnRound', 'autumnBlock', 'autumnRound', 'round'],
    heart: {
      parts: [[94, 0, 40]],
      groves: 26,
      perGrove: 12,
      stone: 8,
      ore: 10,
      iron: 8,
      veins: { ore: 2, iron: 2 },
      hills: 6,
    },
    wide: {
      parts: [[196, -8, 68]],
      groves: 42,
      perGrove: 13,
      stone: 14,
      ore: 14,
      iron: 10,
      veins: { ore: 3, iron: 2 },
      hills: 9,
    },
  },
  highlands: {
    name: 'The Highlands',
    trees: ['cone', 'pineTall'],
    heart: {
      parts: [
        [78, -84, 46],
        [54, -52, 24],
      ],
      groves: 17,
      perGrove: 7,
      stone: 16,
      ore: 6,
      iron: 26,
      veins: { ore: 1, iron: 6 },
      hills: 30,
    },
    wide: {
      parts: [[142, -176, 66]],
      groves: 24,
      perGrove: 8,
      stone: 24,
      ore: 8,
      iron: 30,
      veins: { ore: 1, iron: 8 },
      hills: 40,
    },
  },
  golden: {
    name: 'The Golden Coast',
    isle: 'golden',
    trees: ['palm'],
    turns: { ore: 'gold' },
    tide: { good: 'gold', n: 3 },
    wide: {
      parts: [[-165, 290, 85]],
      groves: 22,
      perGrove: 7,
      stone: 14,
      ore: 22,
      iron: 4,
      veins: { ore: 8, iron: 0 },
      hills: 14,
    },
  },
  frost: {
    name: 'Frostfell',
    isle: 'frost',
    trees: ['snowPine', 'snowPine', 'snowCone'],
    turns: { iron: 'crystal' },
    tide: { good: 'crystal', n: 2 },
    wide: {
      parts: [[-270, -285, 92]],
      groves: 32,
      perGrove: 10,
      stone: 14,
      ore: 4,
      iron: 26,
      veins: { ore: 0, iron: 9 },
      hills: 22,
    },
  },
  blossom: {
    name: 'Blossom Isle',
    isle: 'blossom',
    trees: ['blossomRound', 'blossomBlock', 'blossomRound'],
    tide: { good: 'blossom', n: 3 },
    wide: {
      parts: [[300, 300, 80]],
      groves: 30,
      perGrove: 9,
      stone: 12,
      ore: 12,
      iron: 12,
      veins: { ore: 4, iron: 4 },
      hills: 6,
    },
  },
} as const satisfies Record<string, RegionInfo>;
export type RegionId = keyof typeof REGIONS;
export const REGION_IDS = Object.keys(REGIONS) as RegionId[];
export const regionInfo = (id: RegionId): RegionInfo => REGIONS[id];
/** The regions of Homestead Isle. */
export const HOME_REGIONS = REGION_IDS.filter((id) => !regionInfo(id).isle);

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
