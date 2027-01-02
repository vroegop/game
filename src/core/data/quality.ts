import { FORGE_BLOWS } from './crafting';
import type { ArmourSlot } from './items';

/** How well something was forged: fine when every blow fell on gold, and now and then a masterpiece. */
export type Grade = 1 | 2;
export const GRADE = { fine: 1, master: 2 } as const;
interface GradeInfo {
  name: string;
  /** A weapon hits so much harder, a tool brings so much more, and jewelry does so much more. */
  power: number;
  /** Points of armour, and parts of a hundred on gloves, boots and hats. */
  armour: number;
  part: number;
  /** Beds that the can of a hoe waters, and seconds for a pull with a rod. */
  water: number;
  window: number;
  /** What a trader pays more. Less than goods cost at a stall, so nobody gets rich without work. */
  worth: number;
}
export const GRADES: Record<Grade, GradeInfo> = {
  1: { name: 'Fine', power: 0.05, armour: 1, part: 0.01, water: 2, window: 0.04, worth: 1.2 },
  2: { name: 'Masterpiece', power: 0.1, armour: 2, part: 0.02, water: 4, window: 0.08, worth: 1.6 },
};

/**
 * Metal glows on the anvil. After every blow its dark skin falls off, and the heat inside makes it glow again: dark red,
 * orange and gold. Then it cools, and begins again. Only the player strikes, and only blows on gold are good ones.
 */
export const HOT = {
  /** Seconds until it glows gold: a bit different every time, so nobody can strike by the clock. */
  rises: [1.15, 1.75],
  /** The last part of it, in which the hero lifts it from the coals onto the anvil. */
  carry: 0.3,
  /** Seconds that it stays gold, and how much longer with every level of smithing, up to `most`. */
  stays: 0.55,
  perLevel: 0.005,
  most: 0.8,
  /** Seconds that it cools, and that it lies there dark before it glows again. */
  fades: 0.55,
  rests: 0.35,
  /** A tap this early was meant for something else. */
  deaf: 0.25,
  /** How often a fine piece turns out a masterpiece. */
  masterpiece: 0.12,
  /** For whoever is still learning: it stays gold so long. */
  first: 1.1,
  /** The lesson comes back after so many times gold without a blow, or so many blows beside it in a row. */
  idle: 2,
  misses: 4,
  /** Seconds of walking that leave the work, so a thumb that taps beside the button does not. */
  leaves: 0.3,
} as const;
export const FINE_BLOWS = FORGE_BLOWS;

/** Names for masterpieces. A save knows them by number, so new ones go last. */
type NameKind = 'weapon' | 'tool' | 'armour' | 'jewel';
export const MASTER_NAMES: Record<NameKind, readonly string[]> = {
  weapon: [
    'Dawnbringer',
    'Lantern’s Edge',
    'Ember’s Promise',
    'Quiet Thunder',
    'The Last Word',
    'Nightfall',
    'Gull’s Cry',
    'Old Faithful',
    'Storm’s End',
    'Kindling',
    'Bright Farewell',
    'The Keeper’s Oath',
  ],
  tool: [
    'Early Riser',
    'Steady Hand',
    'Hearthwarmer',
    'The Good Neighbour',
    'Long Day’s Friend',
    'Mountain’s Worry',
    'Old Patience',
    'Honest Work',
    'Little Giant',
    'The Woodpecker',
    'Sunday Best',
    'Sweat and Song',
  ],
  armour: [
    'Hearthguard',
    'Stubborn Oak',
    'The Warm Wall',
    'Winter’s Answer',
    'Turtle’s Pride',
    'Safe Harbour',
    'Bear’s Blessing',
    'The Quiet Shell',
    'Stormcoat',
    'Lighthouse',
    'Grandfather’s Hug',
    'Not Today',
  ],
  jewel: [
    'Firefly',
    'Tidelight',
    'The Small Sun',
    'Mermaid’s Whisper',
    'First Star',
    'Honeydrop',
    'Evening Song',
    'The Lucky One',
  ],
};
export const nameKind = (slot: string): NameKind => {
  if (slot === 'sword' || slot === 'bow' || slot === 'staff') return 'weapon';
  if (slot === 'ring' || slot === 'necklace') return 'jewel';
  const worn: readonly string[] = ['helmet', 'plate', 'gloves', 'legs', 'boots'] satisfies ArmourSlot[];
  return worn.includes(slot) ? 'armour' : 'tool';
};
/** Every list is as long as this at least, so a name by number always exists. */
export const MASTER_NAME_COUNT = 12;
