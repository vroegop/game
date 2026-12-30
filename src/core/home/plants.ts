import { PLANTED_KINDS, ROCKS, TREE, VEIN, type RockKind, type TreeKind } from '../data';
import type { Vec2 } from '../math';
import type { Rng } from '../rng';
import { Near } from '../rules/near';
import { homeLayout, type Scenery } from './layout';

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
  /** 1, or larger for a vein. */
  readonly size: number;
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
export const hitsNeeded = (t: Target) =>
  t.type === 'tree' ? TREE.hits : ROCKS[t.kind].hits * (t.size > 1 ? VEIN.hits : 1);
/** What comes out of a rock. */
export const yieldOf = (rock: Rock) => ROCKS[rock.kind].yields * (rock.size > 1 ? VEIN.yields : 1);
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
  /** Those that still grow. */
  readonly saplings: Sapling[] = [];
  /** The same by place. */
  readonly near = new Near<Plant>();
  /** Hills and landmarks. They never change. */
  readonly scenery: readonly Scenery[];
  /** Goes up when something appears or disappears. */
  version = 0;
  private readonly felled: Set<number>;
  private readonly mined: Set<number>;

  constructor(state: PlantsState) {
    this.felled = new Set(state.felled);
    this.mined = new Set(state.mined);
    const { trees, rocks, scenery } = homeLayout();
    this.scenery = scenery;
    trees.forEach((t, index) => {
      if (!this.felled.has(index)) this.addTree(t, index);
    });
    rocks.forEach((r, index) => {
      if (this.mined.has(index)) return;
      const rock: Rock = { ...r, type: 'rock', index, r: 1.05 * r.size, hits: 0 };
      rock.hits = hitsNeeded(rock);
      this.put(rock);
    });
    for (const p of state.planted) {
      if (p.left > 0) this.put({ ...p, type: 'sapling', index: null, r: 0.2 });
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
  has(plant: Plant): boolean {
    return this.near.around(plant, 0.1).includes(plant);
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
    this.put(sapling);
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
    this.near.remove(plant);
    if (plant.type === 'sapling') this.saplings.splice(this.saplings.indexOf(plant), 1);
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
    this.put(tree);
    return tree;
  }
  private put(plant: Plant): void {
    this.list.push(plant);
    this.near.add(plant);
    if (plant.type === 'sapling') this.saplings.push(plant);
    this.version += 1;
  }
}
