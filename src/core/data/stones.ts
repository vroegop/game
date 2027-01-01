import type { GoodId } from './goods';

/** What a precious stone does in a ring or a necklace, away from fights. Parts, except for `day` and `pack`. */
export type StonePerk = 'day' | 'pack' | 'trees' | 'fish' | 'rocks' | 'helpers' | 'learn';

interface StoneInfo {
  perk: StonePerk;
  /** By size, the smallest first. */
  powers: readonly [number, number, number, number];
  /** What it does, with the power filled in. */
  text: (power: string) => string;
}
/**
 * Precious stones from the Deep Mine, from the top down. They have nothing to do with gems, which are red and pay
 * for time. Each stone does one thing, and is found in a layer of its own.
 */
export const STONES = {
  amber: {
    perk: 'day',
    powers: [8, 15, 25, 40],
    text: (n) => `Days are ${n} seconds longer`,
  },
  moonstone: {
    perk: 'pack',
    powers: [3, 6, 10, 16],
    text: (n) => `Room for ${n} more in your backpack`,
  },
  jade: {
    perk: 'trees',
    powers: [0.04, 0.08, 0.13, 0.2],
    text: (n) => `${n} more from every tree`,
  },
  aquamarine: {
    perk: 'fish',
    powers: [0.08, 0.15, 0.25, 0.4],
    text: (n) => `Rare fish bite ${n} more often`,
  },
  sapphire: {
    perk: 'rocks',
    powers: [0.04, 0.08, 0.13, 0.2],
    text: (n) => `${n} more from every rock`,
  },
  amethyst: {
    perk: 'helpers',
    powers: [0.08, 0.15, 0.25, 0.4],
    text: (n) => `Helpers and miners work ${n} faster`,
  },
  diamond: {
    perk: 'learn',
    powers: [0.03, 0.06, 0.1, 0.15],
    text: (n) => `All work teaches you ${n} more`,
  },
} as const satisfies Partial<Record<GoodId, StoneInfo>>;
export type StoneId = keyof typeof STONES;
export const STONE_IDS = Object.keys(STONES) as StoneId[];
export const isStone = (good: GoodId): good is StoneId => (STONE_IDS as readonly GoodId[]).includes(good);

/** A stone grows with more of the same kind. `cost` is what each size takes on top of the one before. */
export const STONE_SIZES = [
  { name: 'Small', cost: 1 },
  { name: 'Fine', cost: 4 },
  { name: 'Large', cost: 10 },
  { name: 'Flawless', cost: 25 },
] as const;
export type StoneSize = 1 | 2 | 3 | 4;
export const LARGEST_STONE = STONE_SIZES.length as StoneSize;
/** A stone as it sits in a piece of jewelry. */
export interface SetStone {
  id: StoneId;
  size: StoneSize;
}

export const stonePower = ({ id, size }: SetStone): number => STONES[id].powers[size - 1]!;
/** Such as "Fine jade". */
export const stoneName = ({ id, size }: SetStone): string => `${STONE_SIZES[size - 1]!.name} ${id}`;
export function stoneGives(stone: SetStone): string {
  const { perk, text } = STONES[stone.id];
  const n = stonePower(stone);
  return text(perk === 'day' || perk === 'pack' ? `${n}` : `${Math.round(n * 100)}%`);
}
/** How many loose stones went into one of this size. They all come back when it is taken out. */
export const stonesIn = (size: StoneSize): number =>
  STONE_SIZES.slice(0, size).reduce((sum, { cost }) => sum + cost, 0);
