import type { Vec2 } from '../math';
import { Rng } from '../rng';
import { Island } from '../home/coast';

const TURN = Math.PI * 2;
export const ARENA = new Island({ radius: 38, seed: 3.1 });
/** The gate home stands in the middle. */
export const WILD_GATE_POSTS = [
  { x: -1.5, z: 0, r: 0.6 },
  { x: 1.5, z: 0, r: 0.6 },
];
export const WILD_START = { x: 0, z: 5 };

export type SceneryId =
  | 'crypt'
  | 'grave'
  | 'gravestone'
  | 'lantern'
  | 'treeBare'
  | 'treePine'
  | 'treePineTall'
  | 'treeBlockAutumn'
  | 'treeRoundAutumn';
export interface Scenery extends Vec2 {
  readonly id: SceneryId;
  readonly r: number;
  readonly turn: number;
  readonly size: number;
}

/** Graves, lanterns and dark trees around the field. The same for every trip. */
export function arenaLayout(): Scenery[] {
  const rng = new Rng(23);
  const list: Scenery[] = [{ id: 'crypt', x: -5, z: -21, r: 3.4, size: 0.8, turn: 0 }];
  const graves: [x: number, z: number, id: SceneryId][] = [
    [-9, -8, 'gravestone'],
    [-11.5, -4, 'grave'],
    [9.5, -9, 'grave'],
    [12, -4, 'gravestone'],
    [-9, 10, 'grave'],
    [11, 9, 'gravestone'],
    [3, -13, 'gravestone'],
    [-13, 4, 'gravestone'],
  ];
  for (const [x, z, id] of graves) list.push({ id, x, z, r: 0.75, size: 1, turn: rng.range(-0.5, 0.5) });
  // Lanterns mark the edge of the field and light it.
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * TURN + 0.3;
    const x = Math.cos(angle) * 14.5;
    const z = Math.sin(angle) * 14.5;
    list.push({ id: 'lantern', x, z, r: 0.35, size: 0.95, turn: Math.atan2(-x, -z) });
  }
  const leafy: SceneryId[] = ['treePine', 'treePineTall', 'treeBlockAutumn', 'treeRoundAutumn'];
  for (let tries = 0, trees = 0; tries < 2500 && trees < 95; tries++) {
    const angle = rng.range(0, TURN);
    const d = rng.range(17, 34);
    const x = Math.cos(angle) * d;
    const z = Math.sin(angle) * d;
    const free = ARENA.inland(x, z) > 5 && list.every((o) => Math.hypot(o.x - x, o.z - z) >= o.r + 1.4);
    if (!free) continue;
    const id = rng.chance(0.3) ? 'treeBare' : rng.pick(leafy);
    list.push({ id, x, z, r: 0.45, size: rng.range(0.95, 1.4), turn: rng.range(0, TURN) });
    trees += 1;
  }
  return list;
}
