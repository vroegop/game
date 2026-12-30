import {
  GATE,
  REGION_IDS,
  regionInfo,
  REGIONS,
  VEIN,
  type LandmarkId,
  type RegionId,
  type RockKind,
  type TreeKind,
} from '../data';
import type { Vec2 } from '../math';
import { Rng } from '../rng';
import { Near, type Round } from '../rules/near';
import { CAMP, HOME_ISLAND, onLand } from './island';

const TURN = Math.PI * 2;

export interface TreeSpot extends Vec2 {
  kind: TreeKind;
  size: number;
  turn: number;
}
export interface RockSpot extends Vec2 {
  kind: RockKind;
  turn: number;
  /** 1, or larger for a vein. */
  size: number;
}
export type HillId = 'hillSmall' | 'hillSquare' | 'hillLong';
/** Something that always stands where it is. */
export interface Scenery extends Vec2 {
  id: HillId | LandmarkId;
  turn: number;
  size: number;
}

/** Where nobody can walk, as circles seen from the middle of the thing: right, forward, radius. */
const FOOTPRINTS: Record<Scenery['id'], readonly (readonly [x: number, z: number, r: number])[]> = {
  hillSmall: [[0, 0, 2.2]],
  hillSquare: [
    [0, 0, 4],
    [2.2, 2.2, 1.9],
    [2.2, -2.2, 1.9],
    [-2.2, 2.2, 1.9],
    [-2.2, -2.2, 1.9],
  ],
  hillLong: [
    [0, 0, 3.1],
    [3, 0, 3.1],
    [-3, 0, 3.1],
    [4.6, 1.5, 1.6],
    [4.6, -1.5, 1.6],
    [-4.6, 1.5, 1.6],
    [-4.6, -1.5, 1.6],
  ],
  lighthouse: [[0, 0, 2.3]],
  mill: [[0, 0, 2.9]],
  oak: [[0, 0, 1.5]],
  mine: [[0, 0, 4.6]],
  wreck: [
    [0, 0, 1.9],
    [0, 2.6, 1.7],
    [0, -2.6, 1.7],
  ],
};
/** What lies around a ruin until the player clears it, in the same way. */
const CLUTTER: Partial<Record<LandmarkId, readonly (readonly [x: number, z: number, r: number])[]>> = {
  lighthouse: [[0.2, 2.5, 1.5]],
  mill: [[0, 3.6, 1.2]],
};
export const clutterOf = (id: LandmarkId): Round[] => {
  const { x, z, turn } = LANDMARK_SPOTS[id];
  return circles(CLUTTER[id] ?? [], { x, z, turn, size: 1 });
};
export const footprint = (thing: Scenery): Round[] => circles(FOOTPRINTS[thing.id], thing);
function circles(
  list: readonly (readonly [x: number, z: number, r: number])[],
  { x, z, turn, size }: Omit<Scenery, 'id'>,
): Round[] {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return list.map(([u, v, r]) => ({
    x: x + (u * cos + v * sin) * size,
    z: z + (v * cos - u * sin) * size,
    r: r * size,
  }));
}

export const LANDMARK_SPOTS: Record<LandmarkId, Vec2 & { turn: number; fire: Vec2 }> = {
  lighthouse: { x: -58, z: 12, turn: 0, fire: { x: -52.5, z: 13 } },
  mill: { x: 40, z: 42, turn: 0.5, fire: { x: 44, z: 46.5 } },
  oak: { x: 96, z: 2, turn: 0, fire: { x: 98.5, z: 6 } },
  mine: { x: 82, z: -98, turn: 0.7, fire: { x: 87, z: -91.5 } },
  wreck: { x: 124.5, z: -66, turn: 0.5, fire: { x: 117.5, z: -62 } },
};
/** Where the player can cook and rest: at the camp, and at every landmark. */
export const FIRES: readonly Vec2[] = [CAMP, ...Object.values(LANDMARK_SPOTS).map((spot) => spot.fire)];

/** Which part of the island a place belongs to. The borders wind a little. */
export function regionAt(x: number, z: number): RegionId {
  const u = x + 5 * Math.sin(z * 0.11) + 2 * Math.sin(z * 0.31);
  const v = z + 5 * Math.sin(x * 0.12 + 2) + 2 * Math.sin(x * 0.27);
  let best: RegionId = 'vale';
  let least = Infinity;
  for (const id of REGION_IDS)
    for (const [px, pz, size] of REGIONS[id].parts) {
      const d = Math.hypot(u - px, v - pz) / size;
      if (d >= least) continue;
      least = d;
      best = id;
    }
  return best;
}

/** Everything on Homestead Isle. It is the same every time, so a save only lists what changed. */
export function homeLayout(): { trees: TreeSpot[]; rocks: RockSpot[]; scenery: Scenery[] } {
  const rng = new Rng(11);
  const trees: TreeSpot[] = [];
  const rocks: RockSpot[] = [];
  const scenery: Scenery[] = [];
  const taken = new Near<Round>([
    { x: GATE.x, z: GATE.z, r: 3 },
    { ...CAMP, r: 2.8 },
    // Open ground for the first house.
    { x: -3, z: -1, r: 3.6 },
    ...FIRES.slice(1).map((fire) => ({ ...fire, r: 2.4 })),
  ]);
  const free = (x: number, z: number, r: number) =>
    onLand(x, z, HOME_ISLAND.beach + 0.3, r) && !taken.around({ x, z }, r).length;
  const tree = (x: number, z: number, kind: TreeKind, size: number) => {
    trees.push({ x, z, kind, size, turn: rng.next() * TURN });
    taken.add({ x, z, r: 0.8 });
  };
  const rock = (x: number, z: number, kind: RockKind, size = 1) => {
    rocks.push({ x, z, kind, size, turn: rng.next() * TURN });
    taken.add({ x, z, r: 1.3 * size });
  };
  const stand = (thing: Scenery) => {
    scenery.push(thing);
    for (const round of footprint(thing)) taken.add(round);
  };

  // The first things a player meets are placed by hand.
  tree(3.6, -2.2, 'pine', 0.95);
  tree(5.6, 0.6, 'pine', 1);
  tree(1, -6.4, 'pine', 1.05);
  tree(-9.6, 3.2, 'round', 0.9);
  tree(-5, -5.2, 'pine', 0.9);
  const byHand: [kind: RockKind, spots: [x: number, z: number][]][] = [
    [
      'stone',
      [
        [-7.4, -4.6],
        [-9.8, -1.4],
        [-4.4, -8.4],
        [12, 4],
      ],
    ],
    [
      'ore',
      [
        [-11.8, -5.4],
        [-9.4, -8.6],
        [-14, -2],
        [-13.4, -8.8],
        [-19, 6],
      ],
    ],
    [
      'iron',
      [
        [-3.4, -19.4],
        [0.6, -21.4],
        [-7, -20.8],
        [3.4, -18.6],
      ],
    ],
  ];
  for (const [kind, spots] of byHand) for (const [x, z] of spots) rock(x, z, kind);
  const grove = (gx: number, gz: number, radius: number, kinds: readonly TreeKind[], most: number) => {
    const main = rng.pick(kinds);
    for (let tries = 0, planted = 0; tries < most * 9 && planted < most; tries++) {
      const angle = rng.next() * TURN;
      const d = Math.sqrt(rng.next()) * radius;
      const x = gx + Math.cos(angle) * d;
      const z = gz + Math.sin(angle) * d;
      if (!free(x, z, 0.95)) continue;
      tree(x, z, rng.chance(0.65) ? main : rng.pick(kinds), rng.range(0.82, 1.14));
      planted += 1;
    }
  };
  // Trees stand in groves with open ground between them, which leaves room to build.
  grove(13, -13, 6, ['pine'], 10);
  grove(16, 2, 5, ['pine', 'pineTall'], 7);
  grove(10, 13, 6, ['round'], 9);
  grove(-15, 9, 4, ['round', 'block'], 6);
  grove(-18, -3, 4, ['cone', 'pine'], 6);
  grove(-1, -13, 4, ['pine'], 9);

  for (const [id, { x, z, turn }] of Object.entries(LANDMARK_SPOTS) as [
    LandmarkId,
    (typeof LANDMARK_SPOTS)[LandmarkId],
  ][])
    stand({ id, x, z, turn, size: 1 });

  /** A place in a region, away from the first camp. */
  const somewhere = (region: RegionId, accept: (x: number, z: number) => boolean): Vec2 | null => {
    const { parts } = REGIONS[region];
    for (let tries = 0; tries < 260; tries++) {
      const [px, pz, size] = rng.pick<readonly [number, number, number]>(parts);
      const x = px + rng.range(-1.4, 1.4) * size;
      const z = pz + rng.range(-1.4, 1.4) * size;
      if (Math.hypot(x, z) > 21 && regionAt(x, z) === region && accept(x, z)) return { x, z };
    }
    return null;
  };
  // Rocky hills, with room to walk between them.
  const hills: [region: RegionId, count: number][] = [
    ['highlands', 30],
    ['pines', 7],
    ['woods', 6],
    ['meadows', 4],
  ];
  for (const [region, count] of hills)
    for (let i = 0; i < count; i++) {
      const id = rng.pick<HillId>(['hillSmall', 'hillSquare', 'hillLong', 'hillSquare']);
      const turn = rng.int(0, 3) * (Math.PI / 2) + rng.range(-0.25, 0.25);
      const size = rng.range(0.85, 1.15);
      const fits = (x: number, z: number) =>
        footprint({ id, x, z, turn, size }).every((c) => free(c.x, c.z, c.r + 1.5));
      const at = somewhere(region, fits);
      if (at) stand({ id, ...at, turn, size });
    }
  for (const region of REGION_IDS) {
    const { trees: kinds, groves, perGrove, stone, ore, iron, veins } = regionInfo(region);
    for (const [kind, count] of Object.entries(veins) as [RockKind, number][])
      for (let i = 0; i < count; i++) {
        const at = somewhere(region, (x, z) => free(x, z, 3.2));
        if (at) rock(at.x, at.z, kind, VEIN.size);
      }
    // Trees and rocks take turns, so that both get good places.
    const left: [RockKind, number][] = [
      ['stone', stone],
      ['ore', ore],
      ['iron', iron],
    ];
    for (const [kind, count] of left)
      for (let placed = 0; placed < count;) {
        const at = somewhere(region, (x, z) => free(x, z, 1.7));
        if (!at) break;
        // Rocks stand in twos and threes.
        for (let i = rng.int(1, 3); i > 0 && placed < count; i--) {
          const x = at.x + rng.range(-3, 3);
          const z = at.z + rng.range(-3, 3);
          if (!free(x, z, 1.5)) continue;
          rock(x, z, kind);
          placed += 1;
        }
      }
    for (let i = 0; i < groves; i++) {
      const at = somewhere(region, (x, z) => free(x, z, 1));
      if (at) grove(at.x, at.z, rng.range(5, 9), kinds, Math.round(perGrove * rng.range(0.7, 1.3)));
    }
  }
  return { trees, rocks, scenery };
}
