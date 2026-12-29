import { GATE, type RockKind, type TreeKind } from '../data';
import type { Vec2 } from '../math';
import { Rng } from '../rng';

const TURN = Math.PI * 2;

/** A round island with a wavy coast. The renderer and the water shader use the same formula. */
export class Island {
  readonly radius: number;
  readonly seed: number;
  constructor(radius: number, seed: number) {
    this.radius = radius;
    this.seed = seed;
  }
  /** Distance from the middle to the water line in a direction. */
  coast(angle: number): number {
    const wave =
      0.07 * Math.sin(3 * angle + this.seed) +
      0.05 * Math.sin(5 * angle + this.seed * 2) +
      0.025 * Math.sin(9 * angle);
    return this.radius * (1 + wave);
  }
  /** `share` is the part of the island that counts: 1 is the water line, 0.89 where the grass ends. */
  contains(x: number, z: number, share: number): boolean {
    return Math.hypot(x, z) < this.coast(Math.atan2(z, x)) * share;
  }
}

export const HOME_ISLAND = new Island(27, 1.4);
/** Shares of the island, from the water inward. */
export const WALKABLE = 0.95;
export const BUILDABLE = 0.885;

/** The fire everything starts around. */
export const CAMP: Vec2 = { x: -3, z: -1 };
export const TENT: Vec2 = { x: CAMP.x - 2.6, z: CAMP.z - 1.8 };
export const SEAT: Vec2 = { x: CAMP.x + 0.4, z: CAMP.z + 1.75 };
export const START: Vec2 = { x: -0.9, z: 1 };
/** What stands at the camp and cannot be moved. */
export const CAMP_OBSTACLES = [
  { ...CAMP, r: 0.95 },
  { ...TENT, r: 1.35 },
  { ...SEAT, r: 0.6 },
];

export interface TreeSpot extends Vec2 {
  kind: TreeKind;
  size: number;
  turn: number;
}
export interface RockSpot extends Vec2 {
  kind: RockKind;
  turn: number;
}

/** What grows on the home island. It is the same every time, so a save only lists what changed. */
export function homeLayout(): { trees: TreeSpot[]; rocks: RockSpot[] } {
  const rng = new Rng(11);
  const trees: TreeSpot[] = [];
  const rocks: RockSpot[] = [];
  const taken: { x: number; z: number; r: number }[] = [
    { x: GATE.x, z: GATE.z, r: 3 },
    { ...CAMP, r: 2.4 },
  ];
  const free = (x: number, z: number, r: number) =>
    HOME_ISLAND.contains(x, z, 0.89) && taken.every((o) => Math.hypot(o.x - x, o.z - z) >= o.r + r);
  const tree = (x: number, z: number, kind: TreeKind, size: number) => {
    trees.push({ x, z, kind, size, turn: rng.next() * TURN });
    taken.push({ x, z, r: 0.8 });
  };
  const rock = (x: number, z: number, kind: RockKind) => {
    rocks.push({ x, z, kind, turn: rng.next() * TURN });
    taken.push({ x, z, r: 1.3 });
  };

  // The first things a player meets are placed by hand.
  tree(3.6, -2.2, 'pine', 0.95);
  tree(5.6, 0.6, 'pine', 1);
  tree(1, -6.4, 'pine', 1.05);
  tree(-6.2, 3.4, 'round', 0.9);
  tree(3.6, 6.8, 'block', 0.95);
  for (const [x, z] of [
    [-7.4, -4.6],
    [-9.8, -1.4],
    [-4.4, -8.4],
  ] as const)
    rock(x, z, 'stone');
  for (const [x, z] of [
    [-11.8, -5.4],
    [-9.4, -8.6],
    [-14, -2],
    [-13.4, -8.8],
  ] as const)
    rock(x, z, 'ore');
  for (const [x, z] of [
    [-3.4, -17.4],
    [0.6, -19.4],
    [-7, -18.8],
    [3.4, -16.6],
  ] as const)
    rock(x, z, 'iron');

  // Trees stand in groves with open ground between them, which leaves room to build.
  const groves: [x: number, z: number, radius: number, kind: TreeKind][] = [
    [13, -13, 6, 'pine'],
    [16, 2, 6, 'pineTall'],
    [10, 13, 6.5, 'round'],
    [-4, 17, 6.5, 'block'],
    [-15, 11, 6, 'round'],
    [-18, 1, 4.5, 'cone'],
    [-1, -13, 4, 'pine'],
  ];
  for (const [gx, gz, radius, kind] of groves) {
    for (let tries = 0, planted = 0; tries < 160 && planted < 10; tries++) {
      const angle = rng.next() * TURN;
      const d = Math.sqrt(rng.next()) * radius;
      const x = gx + Math.cos(angle) * d;
      const z = gz + Math.sin(angle) * d;
      if (!free(x, z, 0.95)) continue;
      const mixed = rng.next() < 0.7 ? kind : rng.pick<TreeKind>(['round', 'pine', 'block']);
      tree(x, z, mixed, 0.82 + rng.next() * 0.3);
      planted += 1;
    }
  }
  const scattered: [kind: RockKind, count: number][] = [
    ['ore', 6],
    ['iron', 5],
    ['stone', 6],
  ];
  for (const [kind, count] of scattered) {
    for (let tries = 0, placed = 0; tries < 400 && placed < count; tries++) {
      const north = kind === 'iron';
      const x = north ? -12 + rng.next() * 26 : -22 + rng.next() * 40;
      const z = north ? -24 + rng.next() * 9 : -20 + rng.next() * 40;
      if (Math.hypot(x, z) <= 11 || !free(x, z, 1.7)) continue;
      rock(x, z, kind);
      placed += 1;
    }
  }
  return { trees, rocks };
}
