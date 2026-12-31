import type { RockKind, SitePlan, TreeKind } from './gathering';
import type { GoodId } from './goods';
import type { IsleId } from './sailing';

/** A part of a region: its middle, and how far it pulls. A place belongs to the part that pulls hardest. */
export type RegionPart = readonly [x: number, z: number, size: number];

/** What grows and lies somewhere. */
export interface Growth {
  /** Groups of trees, and how many stand in each. */
  groves: number;
  perGrove: number;
  /**
   * Rocks from before there were mining sites. They are gone, but the trees took their places after them, so without
   * these numbers every tree would move and saves would be wrong. What can be mined is in `sites`.
   */
  stone: number;
  ore: number;
  iron: number;
  veins: { ore: number; iron: number };
  hills: number;
}
/** Iron lies on the outskirts of Homestead Isle. In the old middle there is tin in its place. */
export const HEART_TURNS: Partial<Record<RockKind, RockKind>> = { iron: 'tin' };
interface RegionInfo {
  name: string;
  trees: readonly TreeKind[];
  /** What can be mined here, and how close together. */
  sites: SitePlan;
  /** The far island that it covers. Without one it lies on Homestead Isle. */
  isle?: IsleId;
  /**
   * The old middle of Homestead Isle. Saves count the trees and rocks here one by one, so a change to
   * these numbers needs a migration.
   */
  heart?: Growth & { parts: readonly RegionPart[] };
  /** The rest of the land. New things can be added at the end without a migration. */
  wide?: Growth & { parts: readonly RegionPart[] };
  /** Land from when the world grew. It has numbers after everything before it, so saves stay right. */
  far?: Growth & { parts: readonly RegionPart[] };
  /** What the sea leaves on this shore in the morning, once the player knows it. */
  tide?: { good: GoodId; n: number };
}

/** "Up" on the screen and on the map is -x and -z. */
export const REGIONS = {
  vale: {
    name: 'Harbor Vale',
    trees: ['pine', 'round', 'block'],
    sites: { apart: 32, holds: { stone: 2, ore: 3, tin: 1 } },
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
    sites: { apart: 42, holds: { stone: 2, ore: 4, iron: 2 } },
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
    far: {
      parts: [
        [130, -430, 70],
        [200, -330, 60],
      ],
      groves: 70,
      perGrove: 13,
      stone: 37,
      ore: 41,
      iron: 17,
      veins: { ore: 10, iron: 3 },
      hills: 16,
    },
  },
  meadows: {
    name: 'Mill Meadows',
    trees: ['round', 'block'],
    sites: { apart: 46, holds: { stone: 3, ore: 4, iron: 1 } },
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
    sites: { apart: 48, holds: { stone: 2, ore: 3, iron: 2 } },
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
    far: {
      parts: [
        [330, -40, 95],
        [390, 60, 60],
      ],
      groves: 78,
      perGrove: 13,
      stone: 44,
      ore: 44,
      iron: 31,
      veins: { ore: 10, iron: 7 },
      hills: 16,
    },
  },
  highlands: {
    name: 'The Highlands',
    trees: ['cone', 'pineTall'],
    sites: { apart: 30, holds: { stone: 4, ore: 3, iron: 5 } },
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
    far: {
      parts: [[330, -300, 80]],
      groves: 34,
      perGrove: 8,
      stone: 58,
      ore: 24,
      iron: 68,
      veins: { ore: 3, iron: 17 },
      hills: 46,
    },
  },
  golden: {
    name: 'The Golden Coast',
    isle: 'golden',
    trees: ['palm'],
    sites: { apart: 42, holds: { gold: 4, stone: 3, iron: 1 } },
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
    far: {
      parts: [
        [-250, 390, 100],
        [-90, 500, 80],
      ],
      groves: 78,
      perGrove: 7,
      stone: 58,
      ore: 75,
      iron: 17,
      veins: { ore: 27, iron: 0 },
      hills: 24,
    },
  },
  frost: {
    name: 'Frostfell',
    isle: 'frost',
    trees: ['snowPine', 'snowPine', 'snowCone'],
    sites: { apart: 42, holds: { crystal: 5, stone: 3, ore: 1 } },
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
    far: {
      parts: [
        [-330, -420, 110],
        [-180, -450, 90],
      ],
      groves: 78,
      perGrove: 10,
      stone: 58,
      ore: 20,
      iron: 78,
      veins: { ore: 0, iron: 24 },
      hills: 40,
    },
  },
  blossom: {
    name: 'Blossom Isle',
    isle: 'blossom',
    trees: ['blossomRound', 'blossomBlock', 'blossomRound'],
    sites: { apart: 46, holds: { stone: 2, ore: 2, iron: 2 } },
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
    far: {
      parts: [
        [330, 440, 100],
        [470, 400, 90],
      ],
      groves: 74,
      perGrove: 9,
      stone: 51,
      ore: 48,
      iron: 48,
      veins: { ore: 14, iron: 14 },
      hills: 14,
    },
  },
  // What came when the world grew.
  giants: {
    name: 'The Old Forest',
    trees: ['pineTall', 'pineTall', 'pine', 'cone'],
    sites: { apart: 60, holds: { stone: 2, ore: 2, tin: 1, iron: 1 } },
    far: {
      parts: [
        [320, -590, 130],
        [230, -500, 80],
        [420, -520, 70],
      ],
      groves: 250,
      perGrove: 14,
      stone: 68,
      ore: 51,
      iron: 27,
      veins: { ore: 17, iron: 7 },
      hills: 26,
    },
  },
  heath: {
    name: 'The Heather Moors',
    trees: ['cone', 'pine'],
    sites: { apart: 42, holds: { stone: 3, ore: 2, tin: 2, iron: 2 } },
    far: {
      parts: [
        [520, -390, 105],
        [600, -330, 70],
      ],
      groves: 74,
      perGrove: 6,
      stone: 78,
      ore: 41,
      iron: 41,
      veins: { ore: 10, iron: 10 },
      hills: 48,
    },
  },
  lakes: {
    name: 'The Lakelands',
    trees: ['round', 'autumnRound', 'block'],
    sites: { apart: 54, holds: { stone: 2, ore: 3, tin: 1, iron: 1 } },
    far: {
      parts: [
        [480, -170, 130],
        [590, -140, 70],
      ],
      groves: 135,
      perGrove: 9,
      stone: 68,
      ore: 68,
      iron: 27,
      veins: { ore: 14, iron: 3 },
      hills: 14,
    },
  },
  downs: {
    name: 'The Sunlit Downs',
    trees: ['round', 'block'],
    sites: { apart: 54, holds: { stone: 3, ore: 3, tin: 1, iron: 1 } },
    far: {
      parts: [
        [790, -120, 120],
        [690, -20, 70],
      ],
      groves: 110,
      perGrove: 7,
      stone: 75,
      ore: 78,
      iron: 20,
      veins: { ore: 20, iron: 3 },
      hills: 14,
    },
  },
  crags: {
    name: 'The Stormcrags',
    trees: ['cone', 'pineTall', 'snowCone'],
    sites: { apart: 33, holds: { stone: 3, ore: 1, tin: 1, iron: 5 } },
    far: {
      parts: [
        [740, -510, 130],
        [830, -360, 70],
      ],
      groves: 165,
      perGrove: 8,
      stone: 150,
      ore: 27,
      iron: 136,
      veins: { ore: 7, iron: 34 },
      hills: 84,
    },
  },
  dunes: {
    name: 'The Sunken Dunes',
    isle: 'golden',
    trees: ['palm'],
    sites: { apart: 42, holds: { gold: 5, stone: 3, iron: 1 } },
    far: {
      parts: [
        [-360, 520, 110],
        [-180, 620, 90],
      ],
      groves: 62,
      perGrove: 5,
      stone: 68,
      ore: 95,
      iron: 24,
      veins: { ore: 34, iron: 0 },
      hills: 48,
    },
  },
  glacier: {
    name: 'The Crystal Reach',
    isle: 'frost',
    trees: ['snowCone', 'snowPine'],
    sites: { apart: 42, holds: { crystal: 6, stone: 3, ore: 1 } },
    far: {
      parts: [
        [-510, -560, 110],
        [-300, -600, 90],
        [-520, -400, 60],
      ],
      groves: 115,
      perGrove: 8,
      stone: 68,
      ore: 17,
      iron: 119,
      veins: { ore: 0, iron: 37 },
      hills: 60,
    },
  },
  petals: {
    name: 'The Petal Hills',
    isle: 'blossom',
    trees: ['blossomBlock', 'blossomRound'],
    sites: { apart: 42, holds: { stone: 3, ore: 2, iron: 2 } },
    far: {
      parts: [
        [430, 560, 100],
        [240, 610, 90],
      ],
      groves: 120,
      perGrove: 11,
      stone: 48,
      ore: 44,
      iron: 44,
      veins: { ore: 14, iron: 14 },
      hills: 48,
    },
  },
} as const satisfies Record<string, RegionInfo>;
export type RegionId = keyof typeof REGIONS;
export const REGION_IDS = Object.keys(REGIONS) as RegionId[];
export const regionInfo = (id: RegionId): RegionInfo => REGIONS[id];
/** The regions of Homestead Isle. */
export const HOME_REGIONS = REGION_IDS.filter((id) => !regionInfo(id).isle);

/** The part of a far island that boats reach first has the name of the island. */
export const isWholeIsle = (id: RegionId) => regionInfo(id).isle === id;

/**
 * Open ground by a sheltered bay, for the trading village: nothing grows here and no rock lies here. The water is
 * to the west and south-west, about 45 paces from the middle.
 */
export const VILLAGE_GROUND = { x: 332, z: -6, radius: 42 } as const;

/**
 * Old stones with a light in them, in land that is far from everything. Finding one shows the land around it on the
 * map, and the player can move there quickly from then on.
 */
interface WaystoneInfo {
  name: string;
  at: readonly [x: number, z: number];
}
export const WAYSTONES = {
  fjord: { name: 'Fjord Stone', at: [235, -300] },
  root: { name: 'Root Stone', at: [255, -540] },
  owl: { name: 'Owl Stone', at: [420, -640] },
  mirror: { name: 'Mirror Stone', at: [450, -160] },
  amber: { name: 'Amber Stone', at: [370, 40] },
  heather: { name: 'Heather Stone', at: [560, -375] },
  thunder: { name: 'Thunder Stone', at: [790, -540] },
  lark: { name: 'Lark Stone', at: [745, -60] },
  sunrise: { name: 'Sunrise Stone', at: [900, -190] },
  palm: { name: 'Palm Stone', at: [-270, 400] },
  dune: { name: 'Dune Stone', at: [-240, 620] },
  snow: { name: 'Snow Stone', at: [-330, -400] },
  ice: { name: 'Ice Stone', at: [-520, -550] },
  petal: { name: 'Petal Stone', at: [440, 450] },
  lantern: { name: 'Lantern Stone', at: [270, 600] },
} as const satisfies Record<string, WaystoneInfo>;
export type WaystoneId = keyof typeof WAYSTONES;
export const WAYSTONE_IDS = Object.keys(WAYSTONES) as WaystoneId[];
export const waystoneAt = (id: WaystoneId) => ({ x: WAYSTONES[id].at[0], z: WAYSTONES[id].at[1] });
export const WAYSTONE = {
  /** How far around it the map clears up. */
  shows: 90,
  /** For whoever finds it, so that the next move is paid for. */
  gems: 5,
  /** Nobody walks through it, and trees and rocks leave room. */
  radius: 1.1,
  clear: 5,
} as const;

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
/** From this close a landmark or a waystone counts as found. */
export const FIND_REACH = 9;
