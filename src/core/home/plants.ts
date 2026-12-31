import {
  isIslet,
  regionInfo,
  timberOf,
  PLANTED_KINDS,
  ROCKS,
  OUTER_IDS,
  TOOL_YIELD,
  TREE,
  VEIN,
  type IsletId,
  type OuterId,
  type RockKind,
  type Tier,
  type TreeKind,
} from '../data';
import type { Vec2 } from '../math';
import type { Rng } from '../rng';
import { Near } from '../rules/near';
import { homeLayout, isleLayout, type RockSpot, type Scenery, type TreeSpot } from './layout';
import { isletLayout, outerAt } from './sea';

interface PlantBase extends Vec2 {
  /** Number in the island layout, or null for what the player planted. */
  readonly index: number | null;
  /** The land across the water that it stands on. Nothing means Homestead Isle. */
  readonly outer?: OuterId;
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
  t.type === 'tree' ? timberOf(t.kind).hits : ROCKS[t.kind].hits * (t.size > 1 ? VEIN.hits : 1);
/** How many times the usual comes out: a vein is a large rock. */
export const richness = (t: Target) => (t.type === 'rock' && t.size > 1 ? VEIN.yields : 1);
/** What comes out of a tree or rock with a tool, on average. */
export const yieldOf = (t: Target, tool: Tier) =>
  (t.type === 'tree' ? timberOf(t.kind) : ROCKS[t.kind]).yields * richness(t) * TOOL_YIELD[tool];
/** Saplings grow in small steps, so the player sees that something happened. */
export const saplingSize = (s: Sapling) =>
  s.size * (0.16 + 0.6 * (Math.floor((1 - Math.max(0, s.left) / TREE.growSeconds) * 6) / 6));

/** What the player did on land across the water. */
export interface OuterState {
  /** How many times it got new rocks. Only islets do. */
  round: number;
  felled: number[];
  mined: number[];
  /** The player has been there. */
  known: boolean;
}
interface Outer {
  round: number;
  known: boolean;
  readonly felled: Set<number>;
  readonly mined: Set<number>;
}

export interface PlantsState {
  outer: Partial<Record<OuterId, OuterState>>;
  felled: number[];
  mined: number[];
  /** `left` is 0 for a planted tree that has grown up. */
  planted: { x: number; z: number; kind: TreeKind; size: number; turn: number; left: number }[];
}

/** Paces around someone that are searched before the rest of the world. */
const CLOSE = 72;

/** Trees, rocks and saplings in the whole world. Only what changed is saved. */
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
  readonly outer: Readonly<Record<OuterId, Outer>>;
  private readonly felled: Set<number>;
  private readonly mined: Set<number>;
  /** Every place where a star can lie, with its number. */
  private readonly stars: readonly (RockSpot & { index: number })[];

  constructor(state: PlantsState) {
    this.felled = new Set(state.felled);
    this.mined = new Set(state.mined);
    const { trees, rocks, scenery } = homeLayout();
    trees.forEach((t, index) => {
      if (!this.felled.has(index)) this.addTree(t, index);
    });
    rocks.forEach((r, index) => {
      if (!this.mined.has(index)) this.addRock(r, index);
    });
    this.stars = rocks.flatMap((r, index) => (r.kind === 'star' ? [{ ...r, index }] : []));
    this.outer = Object.fromEntries(
      OUTER_IDS.map((id) => {
        const { round = 0, known = false, felled = [], mined = [] } = state.outer[id] ?? {};
        return [id, { round, known, felled: new Set(felled), mined: new Set(mined) }];
      }),
    ) as Record<OuterId, Outer>;
    this.scenery = [...scenery, ...OUTER_IDS.flatMap((id) => this.growOuter(id))];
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
    const outer = Object.fromEntries(
      Object.entries(this.outer).map(([id, { round, known, felled, mined }]) => [
        id,
        { round, known, felled: [...felled], mined: [...mined] },
      ]),
    );
    return { felled: [...this.felled], mined: [...this.mined], planted, outer };
  }

  get trees(): Tree[] {
    return this.list.filter((p) => p.type === 'tree');
  }
  has(plant: Plant): boolean {
    return this.near.around(plant, 0.1).includes(plant);
  }

  /** A seed grows into a tree of the land it is planted on, unless something was grafted on it. */
  plant(at: Vec2, rng: Rng, kind?: TreeKind): Sapling {
    const isle = outerAt(at);
    const kinds = isle && !isIslet(isle) ? regionInfo(isle).trees : PLANTED_KINDS;
    const sapling: Sapling = {
      type: 'sapling',
      index: null,
      x: at.x,
      z: at.z,
      r: 0.2,
      kind: kind ?? rng.pick(kinds),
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
    const gone = plant.outer ? this.outer[plant.outer] : { felled: this.felled, mined: this.mined };
    if (plant.index !== null) (plant.type === 'rock' ? gone.mined : gone.felled).add(plant.index);
    this.version += 1;
  }

  /** Places of stars that were broken. */
  get starsToFall(): readonly (RockSpot & { index: number })[] {
    return this.stars.filter(({ index }) => this.mined.has(index));
  }
  starFell({ index, ...spot }: RockSpot & { index: number }): void {
    this.mined.delete(index);
    this.addRock(spot, index);
    this.version += 1;
  }

  /** An islet without rocks gets new ones. Returns whether it did. */
  renewIslet(id: IsletId): boolean {
    const there = this.list.filter((p) => p.outer === id);
    if (there.some((p) => p.type === 'rock')) return false;
    for (const plant of there) this.remove(plant);
    const islet = this.outer[id];
    islet.round += 1;
    islet.felled.clear();
    islet.mined.clear();
    this.growOuter(id);
    return true;
  }
  /** Returns the hills that stand there. */
  private growOuter(id: OuterId): readonly Scenery[] {
    const { round, felled, mined } = this.outer[id];
    const { trees, rocks, scenery } = isIslet(id)
      ? { ...isletLayout(id, round), scenery: [] }
      : isleLayout(id);
    trees.forEach((t, index) => {
      if (!felled.has(index)) this.addTree(t, index, id);
    });
    rocks.forEach((r, index) => {
      if (!mined.has(index)) this.addRock(r, index, id);
    });
    return scenery;
  }

  nearest(from: Vec2, wanted: (plant: Plant) => boolean): Plant | null {
    // Most of what someone looks for is close by, and looking through a whole world takes long.
    const close = this.near.closest(from, wanted, CLOSE);
    if (close) return close;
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

  private addRock(spot: RockSpot, index: number, outer?: OuterId): void {
    const rock: Rock = {
      ...spot,
      type: 'rock',
      index,
      r: 1.05 * spot.size,
      hits: 0,
      ...(outer && { outer }),
    };
    rock.hits = hitsNeeded(rock);
    this.put(rock);
  }
  private addTree(t: TreeSpot, index: number | null, outer?: OuterId): Tree {
    const { x, z, kind, size, turn } = t;
    const at = { x, z, kind, size, turn, ...(outer && { outer }) };
    const tree: Tree = { type: 'tree', index, ...at, r: 0.42, hits: timberOf(kind).hits };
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
