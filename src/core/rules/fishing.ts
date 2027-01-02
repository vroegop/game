import {
  BAIT_PULL,
  DEEP,
  FIGHT,
  FISH_IDS,
  FISHED_GEMS,
  FISHING,
  FISHING_LEVELS,
  fishInfo,
  HOUR_PULL,
  isLegend,
  LEGENDS,
  RARITIES,
  RODS,
  STREAK,
  WATERS,
  type BaitId,
  type FishId,
  type FishingIsle,
  type Tier,
} from '../data';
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
/** Everything that decides what can bite. */
export interface Waters {
  /** Deep water has the fish of the sea too. */
  kind: 'river' | 'sea' | 'deep';
  /** How good the water is, from 0 to 1. */
  rich: number;
  /** Jewelry that rare fish like. It counts as much as water further from home, but they are not harder to catch. */
  charm?: number;
  isle: FishingIsle | null;
  night: boolean;
  storm: boolean;
  level: number;
  bait: BaitId | null;
  /** Legends that were caught already. There is only one of each. */
  gone: readonly FishId[];
}

/** Whether a fish is here now, for this player. */
function swims(id: FishId, { kind, isle, night, storm, level, bait, gone }: Waters): boolean {
  const fish = fishInfo(id);
  if (fish.water !== kind && !(kind === 'deep' && fish.water === 'sea')) return false;
  if (fish.isle && fish.isle !== isle) return false;
  if (fish.when && !(fish.when === 'night' ? night : storm)) return false;
  if (isLegend(id))
    return level >= (fish.level ?? FISHING_LEVELS.legends) && bait === fish.bait && !gone.includes(id);
  return !fish.when || level >= FISHING_LEVELS.night;
}
const isMore = <T>(a: T | undefined, b: T | null) => a !== undefined && a === b;

/** Every fish that can bite here, the most likely first. Further from home rare ones are more likely. */
export function chancesOf(waters: Waters): FishChance[] {
  const rich = Math.min(1, waters.rich + (waters.charm ?? 0));
  const here = FISH_IDS.filter((id) => swims(id, waters));
  const weights = here
    .filter((id) => !isLegend(id))
    .map((id) => {
      const { rarity, when, bait } = fishInfo(id);
      // Kinds that are always there share the chance of their rarity.
      const usual = here.filter((o) => fishInfo(o).rarity === rarity && !fishInfo(o).when).length;
      let weight = mix(RARITIES[rarity].share, rich) / Math.max(1, usual);
      if (when) weight *= HOUR_PULL[when];
      if (isMore(bait, waters.bait)) weight *= BAIT_PULL;
      return { id, weight };
    });
  const legends = here.filter(isLegend);
  const total = weights.reduce((sum, { weight }) => sum + weight, 0);
  const rest = 1 - legends.length * LEGENDS.chance;
  return [
    ...weights.map(({ id, weight }) => ({ id, chance: (weight / total) * rest })),
    ...legends.map((id) => ({ id, chance: LEGENDS.chance })),
  ]
    .filter((f) => f.chance > 0)
    .sort((a, b) => b.chance - a.chance);
}

/** Which fish bites is left to chance. */
export function pickFish(waters: Waters, rng: Rng): FishId {
  const fishes = chancesOf(waters);
  let left = rng.next();
  return (fishes.find((f) => (left -= f.chance) < 0) ?? fishes[0]!).id;
}

/** Perfect pulls that a fish takes with this rod. */
export function pullsOf(fish: FishId, rod: Tier): number {
  const { pulls } = RARITIES[fishInfo(fish).rarity];
  // Even with the best rod a fight stays a fight.
  return pulls > 2 && rod >= RODS.strong.from ? pulls - 1 : pulls;
}
/** Misses that lose a fish on the hook. */
export const slackOf = (rod: Tier) => FIGHT.slack + (rod >= RODS.slack.from ? 1 : 0);

/**
 * Seconds that a fish takes, and seconds at their end in which the float is under water and a pull is perfect.
 * `pulled` is how often the player pulled this fish already: it is quicker then.
 */
export function challengeOf(
  fish: FishId,
  { rich, level }: Pick<Waters, 'rich' | 'level'>,
  rod: Tier = 1,
  pulled = 0,
): { wait: number; window: number } {
  const { rarity, water } = fishInfo(fish);
  const { harder, slower } = RARITIES[rarity];
  const deep = water === 'deep' ? DEEP.harder : 0;
  const behind = harder + deep + rich * WATERS.harder - (level - 1);
  const quicker = FIGHT.faster ** pulled;
  const better = rod >= RODS.window.from ? RODS.window.adds : 0;
  const window = Math.min(FISHING.window - behind * FISHING.perLevel, FISHING.most);
  return {
    wait: FISHING.wait * (1 + slower + rich * WATERS.slower) * (pulled ? FIGHT.wait * quicker : 1),
    window: Math.max(FISHING.least, window * quicker) + better,
  };
}

/** How many gems come up instead of the fish. Mostly none. A streak of perfect catches helps. */
export function gemsFished(rich: number, rng: Rng, streak = 0): 0 | 1 | 2 {
  const more = (1 + (FISHED_GEMS.richer - 1) * rich) * (1 + Math.min(streak, STREAK.most) * STREAK.each);
  const roll = rng.next();
  if (roll < FISHED_GEMS.two * more) return 2;
  return roll < (FISHED_GEMS.two + FISHED_GEMS.one) * more ? 1 : 0;
}

/** Whole centimeters. Big ones are scarce, and less so in better water. */
export function sizeOf(fish: FishId, rich: number, rng: Rng): number {
  const { size } = fishInfo(fish);
  return Math.round(mix(size, rng.next() ** (2 - rich)));
}
