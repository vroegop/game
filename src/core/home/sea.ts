import {
  boatInfo,
  ISLE_IDS,
  ISLET_IDS,
  isletInfo,
  VEIN,
  type BoatId,
  type IsletId,
  type OuterId,
  type RockKind,
  type TreeKind,
} from '../data';
import type { Vec2 } from '../math';
import { Rng } from '../rng';
import { Near, type Round } from '../rules/near';
import { Island } from './coast';
import { ISLE_LANDS, SETTLED } from './island';
import type { RockSpot, TreeSpot } from './layout';

/** The islets, in the order of the save. */
export const ISLET_LANDS: Record<IsletId, Island> = Object.fromEntries(
  ISLET_IDS.map((id) => {
    const { at, radius, seed } = isletInfo(id);
    return [id, new Island({ x: at[0], z: at[1], radius, seed, beach: 3 })];
  }),
) as Record<IsletId, Island>;
export const LANDS: readonly Island[] = [...SETTLED, ...Object.values(ISLET_LANDS)];

/** Paces from the closest coast. Below 0 is in the sea. */
export const inlandAt = (x: number, z: number) => {
  let most = -Infinity;
  for (const land of LANDS) most = Math.max(most, land.inland(x, z));
  return most;
};
/** The islet that a place belongs to, or null everywhere else. */
export const isletAt = ({ x, z }: Vec2): IsletId | null =>
  ISLET_IDS.find((id) => ISLET_LANDS[id].inland(x, z) > 0) ?? null;
/** The land across the water that a place belongs to, or null for Homestead Isle and open water. */
export const outerAt = ({ x, z }: Vec2): OuterId | null =>
  ISLE_IDS.find((id) => ISLE_LANDS[id].inland(x, z) > 0) ?? isletAt({ x, z });

const TREES: readonly TreeKind[] = ['pine', 'pineTall', 'round'];

/** What stands on an islet. Every `round` has the same amount in other places. */
export function isletLayout(id: IsletId, round: number): { trees: TreeSpot[]; rocks: RockSpot[] } {
  const { at, radius, trees: treeCount, rocks: rockCounts, vein } = isletInfo(id);
  const rng = new Rng(500 + ISLET_IDS.indexOf(id) * 131 + round * 17);
  const land = ISLET_LANDS[id];
  const taken = new Near<Round>();
  const trees: TreeSpot[] = [];
  const rocks: RockSpot[] = [];
  const place = (r: number, put: (x: number, z: number, turn: number) => void) => {
    for (let tries = 0; tries < 400; tries++) {
      const angle = rng.next() * Math.PI * 2;
      const d = Math.sqrt(rng.next()) * radius;
      const [x, z] = [at[0] + Math.cos(angle) * d, at[1] + Math.sin(angle) * d];
      // Tall things stay off the beach, so there is always a way around.
      if (land.inland(x, z) < land.beach + 0.8 || taken.around({ x, z }, r).length) continue;
      taken.add({ x, z, r });
      return put(x, z, rng.next() * Math.PI * 2);
    }
  };
  place(2.2, (x, z, turn) => rocks.push({ x, z, turn, kind: vein, size: VEIN.size }));
  for (const [kind, count] of Object.entries(rockCounts) as [RockKind, number][])
    for (let i = 0; i < count; i++) place(1.5, (x, z, turn) => rocks.push({ x, z, turn, kind, size: 1 }));
  for (let i = 0; i < treeCount; i++)
    place(0.95, (x, z, turn) =>
      trees.push({ x, z, turn, kind: rng.pick(TREES), size: rng.range(0.82, 1.1) }),
    );
  return { trees, rocks };
}

// ---------- The dock ----------

/** The dock runs from the beach of the harbor bay into the sea. */
export const DOCK = { x: -41, z: 21.4, heading: -0.274, length: 13, half: 1.25, height: 0.42 } as const;
const [SIN, COS] = [Math.sin(DOCK.heading), Math.cos(DOCK.heading)];
/** A place on the dock: paces from its start, and to the right. */
export const onDock = (along: number, right = 0): Vec2 => ({
  x: DOCK.x + SIN * along + COS * right,
  z: DOCK.z + COS * along - SIN * right,
});
const dockAt = ({ x, z }: Vec2) => {
  const [dx, dz] = [x - DOCK.x, z - DOCK.z];
  return { along: dx * SIN + dz * COS, right: dx * COS - dz * SIN };
};
/** Whether a place is on the planks, or closer to them than `margin`. */
export function isOnDock(p: Vec2, margin = 0): boolean {
  const { along, right } = dockAt(p);
  return along > -margin && along < DOCK.length + margin && Math.abs(right) < DOCK.half + margin;
}
/** The planks slope up from the beach. */
export function dockHeight(p: Vec2): number {
  if (!isOnDock(p, 0.3)) return 0;
  return DOCK.height * Math.min(1, Math.max(0, dockAt(p).along / 2.5));
}
/** At the end of the dock the water is deep enough for the big fish. */
export const atDockEnd = (p: Vec2) => isOnDock(p, 0.2) && dockAt(p).along > DOCK.length - 3;
/** Where a boat lies, beside the dock. */
export const mooringOf = (boat: BoatId) => ({ ...onDock(8, boatInfo(boat).berth), heading: DOCK.heading });
/** Where the player steps from the boat onto the dock. */
export const JETTY = onDock(8, 0.5);
