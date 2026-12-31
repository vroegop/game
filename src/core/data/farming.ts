import type { Tier } from './crafting';
import type { CropSeedId, GoodId, Goods } from './goods';
import type { IsletId, IsleId } from './sailing';

interface Crop {
  /** Farming level that opens it. */
  level: number;
  /** Seconds until it is ripe without water. They pass while the game is closed too. */
  seconds: number;
  xp: number;
}
/** The id of a crop is the good that it gives. */
export const CROPS = {
  carrot: { level: 1, seconds: 5 * 60, xp: 8 },
  potato: { level: 4, seconds: 20 * 60, xp: 14 },
  onion: { level: 7, seconds: 60 * 60, xp: 24 },
  /** Not to eat: a loom makes cloth of it. */
  cotton: { level: 8, seconds: 80 * 60, xp: 28 },
  tomato: { level: 10, seconds: 2 * 60 * 60, xp: 36 },
  wheat: { level: 13, seconds: 4 * 60 * 60, xp: 50 },
  pumpkin: { level: 20, seconds: 24 * 60 * 60, xp: 160 },
} as const satisfies Record<string, Crop>;
export type CropId = keyof typeof CROPS;
export const CROP_IDS = Object.keys(CROPS) as CropId[];
export const cropInfo = (id: CropId): Crop => CROPS[id];

export const seedOf = (crop: CropId): CropSeedId => `${crop}seed`;
/** What one bed gives. A seed grows into crops. A crop that is planted again goes to seed. */
export const HARVEST = { crops: 2, seeds: 3 } as const;

interface WildInfo {
  crops: readonly CropId[];
  /** How many stand there at most. */
  plants: number;
  /** Seeds in each of them. */
  gives: readonly [least: number, most: number];
  /** How many come up in a night. */
  back: number;
}
/** Wild crops, for seeds. The far islands have many more than the islets close to home. */
export const WILD: Record<IsletId | IsleId, WildInfo> = {
  copper: { crops: ['carrot', 'potato'], plants: 2, gives: [1, 2], back: 1 },
  gull: { crops: ['potato', 'onion'], plants: 2, gives: [1, 2], back: 1 },
  pine: { crops: ['carrot', 'onion', 'cotton', 'tomato'], plants: 3, gives: [1, 2], back: 1 },
  iron: { crops: ['onion', 'tomato'], plants: 3, gives: [2, 2], back: 1 },
  golden: { crops: ['tomato', 'cotton', 'wheat', 'carrot'], plants: 24, gives: [2, 4], back: 6 },
  frost: { crops: ['potato', 'onion', 'wheat'], plants: 24, gives: [3, 4], back: 6 },
  blossom: { crops: ['pumpkin', 'wheat', 'tomato'], plants: 24, gives: [3, 4], back: 6 },
};
/**
 * The first seeds of every crop are free. They wait on Homestead Isle from the level that opens the crop, and
 * come back only for someone who has nothing left of it.
 */
export const FIRST_WILD = {
  plants: 3,
  gives: 2,
  at: {
    carrot: [8, -9],
    potato: [-14, -52],
    onion: [36, 30],
    cotton: [60, -20],
    tomato: [84, 0],
    wheat: [70, 62],
    pumpkin: [100, 92],
  } satisfies Record<CropId, readonly [x: number, z: number]>,
} as const;
export const WILD_XP = 5;

export const FIELD = {
  /** Beds that a new farmer can look after, one more for every level, and never more than this. */
  first: 6,
  perLevel: 1,
  most: 40,
  /** Water leaves this part of the time that a crop still needs. */
  water: 0.5,
  /** XP for the work before the harvest. */
  xp: { till: 2, sow: 2, water: 3 },
  /** Part of the watered crops that grow perfect, and give twice as much. */
  perfect: 0.04,
  perfectPerLevel: 0.004,
  /** A scarecrow this close makes that much more likely. */
  scarecrow: { reach: 8, times: 2 },
  /** The hero starts on a bed from this far, and goes on to others from a bit further. */
  reach: 1.75,
  next: 3.4,
  /** Further than this from every bed the hero has left the field, and the choice of what to sow is gone. */
  leaves: 3.4,
  /** Seconds in which another choice still changes what was sown after the last one. */
  undo: 5,
  /** Sideways, how many paces away one stroke still helps other beds. */
  stroke: 3,
  /** Paces from a river or the sea, and from a well, where the watering can fills up. */
  shore: 3.2,
  well: 3,
} as const;
export const bedsAt = (level: number) => Math.min(FIELD.most, FIELD.first + (level - 1) * FIELD.perLevel);

/** Beds that one stroke does, by the tier of the hoe. */
export const HOE_BEDS = [0, 0, 1, 2, 3, 4, 6, 8, 10] as const satisfies Record<Tier, number>;
/** Beds that a full watering can is enough for. It is made together with the hoe. */
export const CAN_HOLDS = [0, 0, 12, 18, 24, 32, 40, 48, 60] as const satisfies Record<Tier, number>;

/** What the repaired mill makes of wheat, in so many seconds. */
export const MILLING = { gives: 'flour', needs: { wheat: 2 }, time: 15, xp: 6 } as const satisfies {
  gives: GoodId;
  needs: Goods;
  time: number;
  xp: number;
};
