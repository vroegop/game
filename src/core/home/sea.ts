import {
  boatInfo,
  isIslet,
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
import type { LandId } from '../rules/stock';
import { type Coast, inlandOf, Island } from './coast';
import { HOME_ISLAND, ISLE_LANDS, SETTLED } from './island';
import type { RockSpot, TreeSpot } from './layout';

/** The islets, in the order of the save. */
export const ISLET_LANDS: Record<IsletId, Island> = Object.fromEntries(
  ISLET_IDS.map((id) => {
    const { at, radius, seed } = isletInfo(id);
    return [id, new Island({ x: at[0], z: at[1], radius, seed, beach: 3 })];
  }),
) as Record<IsletId, Island>;
export const LANDS: readonly Coast[] = [...SETTLED, ...Object.values(ISLET_LANDS)];

/** Paces from the closest coast. Below 0 is in the sea. */
export const inlandAt = (x: number, z: number) => inlandOf(LANDS, x, z);
/** The islet that a place belongs to, or null everywhere else. */
export const isletAt = ({ x, z }: Vec2): IsletId | null =>
  ISLET_IDS.find((id) => ISLET_LANDS[id].atMost(x, z) > 0 && ISLET_LANDS[id].inland(x, z) > 0) ?? null;
/** The land across the water that a place belongs to, or null for Homestead Isle and open water. */
export const outerAt = ({ x, z }: Vec2): OuterId | null =>
  ISLE_IDS.find((id) => ISLE_LANDS[id].atMost(x, z) > 0 && ISLE_LANDS[id].inland(x, z) > 0) ??
  isletAt({ x, z });

/** The land that is closest to a place at sea. */
export function shoreAt({ x, z }: Vec2): OuterId | 'home' {
  let best: OuterId | 'home' = 'home';
  let most = HOME_ISLAND.inland(x, z);
  for (const [id, land] of Object.entries({ ...ISLE_LANDS, ...ISLET_LANDS }) as [OuterId, Coast][]) {
    const inland = land.inland(x, z);
    if (inland <= most) continue;
    most = inland;
    best = id;
  }
  return best;
}
/** The island whose chests someone can use at a place, or null at sea and on islets. */
export function landAt(at: Vec2): LandId | null {
  const outer = outerAt(at);
  if (!outer) return 'home';
  return isIslet(outer) ? null : outer;
}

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
  place(2.2, (x, z, turn) => rocks.push({ x, z, turn, kind: vein, size: VEIN.size[1], loads: VEIN.loads }));
  for (const [kind, count] of Object.entries(rockCounts) as [RockKind, number][])
    for (let i = 0; i < count; i++)
      place(1.5, (x, z, turn) => rocks.push({ x, z, turn, kind, size: 1, loads: 1 }));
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
/** The stones of the breakwater, seen from the start of the dock: along it, to the right, and their size. */
const STONES: readonly (readonly [step: number, along: number, right: number, r: number])[] = [
  [1, 15.6, -7.6, 1.15],
  [1, 17.3, -6, 1.3],
  [1, 18.7, -4.2, 1.1],
  [2, 14, -9.2, 1.2],
  [2, 19.7, -2.3, 1.25],
  [2, 12, -10.4, 1.1],
  [3, 20.2, -0.3, 1.2],
  [3, 9.9, -11.2, 1.25],
  [3, 7.7, -11.7, 1.1],
];
export interface Stone extends Vec2 {
  r: number;
  /** The step of the harbor that brings it. */
  step: number;
}
export const BREAKWATER: readonly Stone[] = STONES.map(([step, along, right, r]) => ({
  ...onDock(along, right),
  r,
  step,
}));
/** Where the player steps from the boat onto the dock. */
export const JETTY = onDock(8, 0.5);
