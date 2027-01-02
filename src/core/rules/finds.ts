import {
  CURIO_IDS,
  FIND_LEVELS,
  IN_TREES,
  mineralsIn,
  NEW_MINERAL,
  TREE_FIND,
  TREE_FINDS,
  type CurioId,
  type GeodeId,
  type MineralId,
  type TreeFindId,
  type TreeKind,
} from '../data';
import type { Rng } from '../rng';

/** What the player found in trees and in stones. */
export interface FindsState {
  curios: CurioId[];
  /** How many of each. */
  minerals: Partial<Record<MineralId, number>>;
}
export const newFinds = (): FindsState => ({ curios: [], minerals: {} });

/** Crowns that a nest can lie on, with a trunk below them that one can see. */
const LEAFY: readonly TreeKind[] = [
  'round',
  'block',
  'oak',
  'autumnRound',
  'autumnBlock',
  'blossomRound',
  'blossomBlock',
];
/** What fits on a tree. Bees take any crown that reaches far enough out. */
const fits = (id: TreeFindId, kind: TreeKind): boolean =>
  LEAFY.includes(kind) || (id === 'bees' && kind !== 'palm' && kind !== 'starPine');

/** The same number from 0 to 1 for the same tree every time. */
function chance(index: number, land: string, seed: number): number {
  let n = Math.imul(index + 1, 374761393) + Math.imul(seed + 1, 668265263);
  for (let i = 0; i < land.length; i++) n = Math.imul(n ^ land.charCodeAt(i), 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 2 ** 32;
}

/**
 * What is hidden in a tree, for somebody with this level of woodcutting. It follows from the number of the tree, so a save
 * never lists it. What the player planted is empty, or one could plant the same nest again and again.
 */
export function findsIn(
  { index, outer = 'home', kind }: { index: number | null; outer?: string; kind: TreeKind },
  level: number,
): readonly TreeFindId[] {
  if (index === null || level < FIND_LEVELS.nest.level) return NOTHING;
  let roll = chance(index, outer, 1);
  const main = TREE_FINDS.find((id) => (roll -= TREE_FIND[id].part) < 0);
  if (!main || !fits(main, kind)) return NOTHING;
  const both = level >= FIND_LEVELS.two.level && chance(index, outer, 2) < IN_TREES.two;
  const more = both ? TREE_FINDS.find((id) => id !== main && fits(id, kind)) : undefined;
  return (more ? [main, more] : [main]).filter((id) => level >= FIND_LEVELS[TREE_FIND[id].opens].level);
}
const NOTHING: readonly TreeFindId[] = [];

/** Something old that the player does not have yet, or null. */
export function findCurio(had: readonly CurioId[], rng: Rng): CurioId | null {
  const left = CURIO_IDS.filter((id) => !had.includes(id));
  return left.length && rng.chance(IN_TREES.curio) ? rng.pick(left) : null;
}

/** What glitters in a stone. New ones are more likely. */
export function crack(geode: GeodeId, had: FindsState['minerals'], rng: Rng): MineralId {
  const all = mineralsIn(geode).map((id) => ({ id, weight: had[id] ? 1 : NEW_MINERAL }));
  let roll = rng.next() * all.reduce((sum, { weight }) => sum + weight, 0);
  return (all.find(({ weight }) => (roll -= weight) < 0) ?? all[0]!).id;
}
