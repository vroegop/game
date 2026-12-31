import type { Tier } from './crafting';
import type { GoodId, Goods } from './goods';

interface Crop {
  /** Farming level that opens it. */
  level: number;
  /** Seconds until it is ripe without water. They pass while the game is closed too. */
  seconds: number;
  /** How many one bed gives. */
  gives: number;
  xp: number;
}
/** The id of a crop is the good that it gives. */
export const CROPS = {
  carrot: { level: 1, seconds: 5 * 60, gives: 2, xp: 8 },
  potato: { level: 4, seconds: 20 * 60, gives: 2, xp: 14 },
  onion: { level: 7, seconds: 60 * 60, gives: 2, xp: 24 },
  tomato: { level: 10, seconds: 2 * 60 * 60, gives: 3, xp: 36 },
  wheat: { level: 13, seconds: 4 * 60 * 60, gives: 3, xp: 50 },
  pumpkin: { level: 20, seconds: 24 * 60 * 60, gives: 1, xp: 160 },
} as const satisfies Record<string, Crop>;
export type CropId = keyof typeof CROPS;
export const CROP_IDS = Object.keys(CROPS) as CropId[];
export const cropInfo = (id: CropId): Crop => CROPS[id];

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
  /** Sideways, how many paces away one stroke still helps other beds. */
  stroke: 3,
  /** Paces from a river or the sea, and from a well, where the watering can fills up. */
  shore: 3.2,
  well: 3,
} as const;
export const bedsAt = (level: number) => Math.min(FIELD.most, FIELD.first + (level - 1) * FIELD.perLevel);

/** Beds that one stroke does, by the tier of the hoe. */
export const HOE_BEDS = [0, 0, 1, 2, 3, 4, 6] as const satisfies Record<Tier, number>;
/** Beds that a full watering can is enough for. It is made together with the hoe. */
export const CAN_HOLDS = [0, 0, 12, 18, 24, 32, 40] as const satisfies Record<Tier, number>;

/** What the repaired mill makes of wheat, in so many seconds. */
export const MILLING = { gives: 'flour', needs: { wheat: 2 }, time: 15, xp: 6 } as const satisfies {
  gives: GoodId;
  needs: Goods;
  time: number;
  xp: number;
};
