import { distance, type Vec2 } from '../math';
import type { HomeSim } from './home';

type Spots = readonly (readonly [x: number, z: number])[];

/** The number of the first place where nothing of the player stands. Homes from before keep everything they have. */
export function firstFree({ pieces, plants, plan }: HomeSim, spots: Spots, clear: number): number {
  const isFree = (at: Vec2) =>
    pieces.list.every((p) => distance(p, at) > clear + 1) &&
    plants.near.around(at, clear - 1).length === 0 &&
    (!plan.at || distance(plan.at, at) > clear + 3);
  return Math.max(
    0,
    spots.findIndex(([x, z]) => isFree({ x, z })),
  );
}
/** The side of something round that the hero stands on. */
export function edgeOf(round: Vec2, radius: number, hero: Vec2): Vec2 {
  const d = distance(round, hero) || 1;
  return { x: round.x + ((hero.x - round.x) * radius) / d, z: round.z + ((hero.z - round.z) * radius) / d };
}
