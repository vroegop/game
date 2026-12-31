import { cropInfo, FIELD, HARVEST, seedOf, type CropId, type GoodId } from '../data';
import type { Rng } from '../rng';

/** The earth of one field bed. */
export interface Soil {
  tilled: boolean;
  crop: CropId | null;
  /** Seconds until the crop is ripe. 0 is ripe, and it waits for as long as the player likes. */
  left: number;
  /** Rain and the watering can do this once for every crop. */
  wet: boolean;
  /** A crop was planted here, and it goes to seed. */
  seeds: boolean;
  /** Known when it is ripe. */
  perfect: boolean;
}
export const newSoil = (): Soil => ({
  tilled: false,
  crop: null,
  left: 0,
  wet: false,
  seeds: false,
  perfect: false,
});
/** Soil that is known to have a crop on it. */
export type Grown = Soil & { crop: CropId };

/** What a bed needs next. */
export type Chore = 'till' | 'sow' | 'water' | 'harvest';

export const isRipe = (soil: Soil): soil is Grown => soil.crop !== null && soil.left <= 0;
export function choreOf(soil: Soil): Chore | null {
  if (!soil.tilled) return 'till';
  if (!soil.crop) return 'sow';
  if (soil.left <= 0) return 'harvest';
  return soil.wet ? null : 'water';
}

/** What goes in the earth for a harvest of crops, or for one of seeds. */
export const sownFor = (crop: CropId, seeds: boolean): GoodId => (seeds ? crop : seedOf(crop));
/** What comes out of it. */
export const givenBy = ({ crop, seeds }: Grown): GoodId => (seeds ? seedOf(crop) : crop);

export function sow(soil: Soil, crop: CropId, seeds = false): void {
  soil.crop = crop;
  soil.seeds = seeds;
  // Earth that is wet from the rain helps from the start.
  soil.left = cropInfo(crop).seconds * (soil.wet ? FIELD.water : 1);
  soil.perfect = false;
}
/** Halves the time that is left. A second time does nothing. */
export function water(soil: Soil): boolean {
  if (soil.wet || !soil.tilled) return false;
  soil.wet = true;
  if (soil.crop) soil.left *= FIELD.water;
  return true;
}
/** Part of the crops that grow perfect at a farming level. */
export const perfectShare = (level: number, scarecrow: boolean) =>
  (FIELD.perfect + (level - 1) * FIELD.perfectPerLevel) * (scarecrow ? FIELD.scarecrow.times : 1);

/** Lets time pass. Returns true at the moment that the crop is ripe. */
export function grow(soil: Soil, seconds: number, share: number, rng: Rng): boolean {
  if (!soil.crop || soil.left <= 0) return false;
  soil.left = Math.max(0, soil.left - seconds);
  if (soil.left > 0) return false;
  soil.perfect = soil.wet && rng.chance(share);
  return true;
}
/** How far a crop is, 0 to 1. */
export function grownPart({ crop, left, wet }: Soil): number {
  if (!crop) return 0;
  return Math.min(1, Math.max(0, 1 - left / (cropInfo(crop).seconds * (wet ? FIELD.water : 1))));
}
/** Takes the crop out. The earth has to be tilled again. Returns how many there are. */
export function harvest(soil: Grown): number {
  const n = (soil.seeds ? HARVEST.seeds : HARVEST.crops) * (soil.perfect ? 2 : 1);
  Object.assign(soil, newSoil());
  return n;
}
