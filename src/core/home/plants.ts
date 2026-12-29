import { PLANTED_KINDS, ROCKS, TREE, type RockKind, type TreeKind } from '../data';
import type { Vec2 } from '../math';
import type { Rng } from '../rng';
import { homeLayout } from './island';

interface PlantBase extends Vec2 {
  /** Number in the island layout, or null for what the player planted. */
  readonly index: number | null;
  readonly turn: number;
  /** Radius in which nobody can walk. */
  readonly r: number;
}
export interface Tree extends PlantBase {
  readonly type: 'tree';
  readonly kind: TreeKind;
  readonly size: number;
  hits: number;
}
export interface Rock extends PlantBase {
  readonly type: 'rock';
  readonly kind: RockKind;
  hits: number;
}
export interface Sapling extends PlantBase {
  readonly type: 'sapling';
  readonly kind: TreeKind;
  /** The size it will have as a tree. */
  readonly size: number;
  /** Seconds until it is a tree. */
  left: number;
}
export type Plant = Tree | Rock | Sapling;
/** Something the hero can work on. */
export type Target = Tree | Rock;

export const isOwn = (plant: Plant) => plant.type !== 'rock' && plant.index === null;
export const hitsNeeded = (t: Target) => (t.type === 'tree' ? TREE.hits : ROCKS[t.kind].hits);
/** Saplings grow in small steps, so the player sees that something happened. */
export const saplingSize = (s: Sapling) =>
  s.size * (0.16 + 0.6 * (Math.floor((1 - Math.max(0, s.left) / TREE.growSeconds) * 6) / 6));

export interface PlantsState {
  felled: number[];
  mined: number[];
  /** `left` is 0 for a planted tree that has grown up. */
  planted: { x: number; z: number; kind: TreeKind; size: number; turn: number; left: number }[];
}

/** Trees, rocks and saplings on the home island. Only what changed is saved. */
export class Plants {
  readonly list: Plant[] = [];
  /** Goes up when something appears or disappears. */
  version = 0;
  private readonly felled: Set<number>;
  private readonly mined: Set<number>;

  constructor(state: PlantsState) {
    this.felled = new Set(state.felled);
    this.mined = new Set(state.mined);
    const { trees, rocks } = homeLayout();
    trees.forEach((t, index) => {
      if (!this.felled.has(index)) this.addTree(t, index);
    });
    rocks.forEach((r, index) => {
      if (this.mined.has(index)) return;
      this.list.push({ ...r, type: 'rock', index, r: 1.05, hits: ROCKS[r.kind].hits });
    });
    for (const p of state.planted) {
      if (p.left > 0) this.list.push({ ...p, type: 'sapling', index: null, r: 0.2 });
      else this.addTree(p, null);
    }
  }

  save(): PlantsState {
    const planted: PlantsState['planted'] = [];
    for (const p of this.list) {
      if (p.type === 'rock' || p.index !== null) continue;
      const { x, z, kind, size, turn } = p;
      planted.push({ x, z, kind, size, turn, left: p.type === 'sapling' ? Math.max(0.001, p.left) : 0 });
    }
    return { felled: [...this.felled], mined: [...this.mined], planted };
  }

  get trees(): Tree[] {
    return this.list.filter((p) => p.type === 'tree');
  }
  get saplings(): Sapling[] {
    return this.list.filter((p) => p.type === 'sapling');
  }
  has(plant: Plant): boolean {
    return this.list.includes(plant);
  }

  plant(at: Vec2, rng: Rng): Sapling {
    const sapling: Sapling = {
      type: 'sapling',
      index: null,
      x: at.x,
      z: at.z,
      r: 0.2,
      kind: rng.pick(PLANTED_KINDS),
      size: rng.range(0.85, 1.05),
      turn: rng.range(0, Math.PI * 2),
      left: TREE.growSeconds,
    };
    this.list.push(sapling);
    this.version += 1;
    return sapling;
  }

  /** The sapling is done growing and becomes a tree like any other. */
  grownUp(sapling: Sapling): Tree {
    this.remove(sapling);
    return this.addTree(sapling, null);
  }

  remove(plant: Plant): void {
    const i = this.list.indexOf(plant);
    if (i < 0) return;
    this.list.splice(i, 1);
    if (plant.index !== null) (plant.type === 'rock' ? this.mined : this.felled).add(plant.index);
    this.version += 1;
  }

  nearest(from: Vec2, wanted: (plant: Plant) => boolean): Plant | null {
    let best: Plant | null = null;
    let shortest = Infinity;
    for (const p of this.list) {
      const d = Math.hypot(p.x - from.x, p.z - from.z);
      if (d >= shortest || !wanted(p)) continue;
      shortest = d;
      best = p;
    }
    return best;
  }

  private addTree(t: Vec2 & { kind: TreeKind; size: number; turn: number }, index: number | null): Tree {
    const { x, z, kind, size, turn } = t;
    const tree: Tree = { type: 'tree', index, x, z, kind, size, turn, r: 0.42, hits: TREE.hits };
    this.list.push(tree);
    this.version += 1;
    return tree;
  }
}
