import { FISH_IDS, FISHED_GEMS, fishInfo, FISHING, RARITIES, RARITY_IDS, WATERS, type FishId } from '../data';
import { clamp } from '../math';
import type { Rng } from '../rng';

/** What the player caught of one kind. */
export interface FishRecord {
  n: number;
  /** The biggest, in centimeters. */
  best: number;
}
export type FishBook = Partial<Record<FishId, FishRecord>>;

/** How good the water is at some distance from the first camp, from 0 to 1. */
export const richness = (paces: number) => Math.sqrt(clamp((paces - WATERS.near) / WATERS.far, 0, 1));

const mix = ([near, far]: readonly [number, number], rich: number) => near + (far - near) * rich;

export interface FishChance {
  id: FishId;
  /** From 0 to 1. All fish of the water together are 1. */
  chance: number;
}
/** Every fish that can bite here, the most likely first. Further from home rare ones are more likely. */
export function chancesOf(water: 'river' | 'sea', rich: number): FishChance[] {
  const total = RARITY_IDS.reduce((sum, id) => sum + mix(RARITIES[id].share, rich), 0);
  return RARITY_IDS.flatMap((rarity) => {
    const kinds = FISH_IDS.filter((id) => fishInfo(id).water === water && fishInfo(id).rarity === rarity);
    return kinds.map((id) => ({ id, chance: mix(RARITIES[rarity].share, rich) / total / kinds.length }));
  })
    .filter((f) => f.chance > 0)
    .sort((a, b) => b.chance - a.chance);
}

/** Which fish bites is left to chance. */
export function pickFish(water: 'river' | 'sea', rich: number, rng: Rng): FishId {
  const fishes = chancesOf(water, rich);
  let left = rng.next();
  return (fishes.find((f) => (left -= f.chance) < 0) ?? fishes[0]!).id;
}

/** Seconds that the ring takes to close, and seconds at its end in which a pull is perfect. */
export function challengeOf(fish: FishId, rich: number, level: number): { ring: number; window: number } {
  const { harder, slower } = RARITIES[fishInfo(fish).rarity];
  const behind = harder + rich * WATERS.harder - (level - 1);
  return {
    ring: FISHING.ring * (1 + slower + rich * WATERS.slower),
    window: clamp(FISHING.window - behind * FISHING.perLevel, FISHING.least, FISHING.most),
  };
}

/** How many gems come up instead of the fish. Mostly none. */
export function gemsFished(rich: number, rng: Rng): 0 | 1 | 2 {
  const more = 1 + (FISHED_GEMS.richer - 1) * rich;
  const roll = rng.next();
  if (roll < FISHED_GEMS.two * more) return 2;
  return roll < (FISHED_GEMS.two + FISHED_GEMS.one) * more ? 1 : 0;
}

/** Whole centimeters. Big ones are scarce, and less so in better water. */
export function sizeOf(fish: FishId, rich: number, rng: Rng): number {
  const { size } = fishInfo(fish);
  return Math.round(mix(size, rng.next() ** (2 - rich)));
}
