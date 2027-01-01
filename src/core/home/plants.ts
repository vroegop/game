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
  ISLE_IDS,
  type IsletId,
  type OuterId,
  type PieceKind,
  type RockKind,
  type Tier,
  type TreeKind,
} from '../data';
import type { Vec2 } from '../math';
import type { Rng } from '../rng';
import { Near } from '../rules/near';
import {
  footprint,
  homeLayout,
  isleLayout,
  type Prop,
  type RockSpot,
  type Scenery,
  type Site,
  type TreeSpot,
} from './layout';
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
  /** How many times it still gives something, and how many when it is whole. */
  loads: number;
  readonly whole: number;
  /** Left of the load that the hero works on. */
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
/** Work for a tree, or for one load of a rock. */
export const hitsNeeded = (t: Target) => (t.type === 'tree' ? timberOf(t.kind) : ROCKS[t.kind]).hits;
/** What comes out of a tree, or in one load out of a rock, with a tool. On average. */
export const yieldOf = (t: Target, tool: Tier) =>
  (t.type === 'tree' ? timberOf(t.kind) : ROCKS[t.kind]).yields * TOOL_YIELD[tool];
/** Veins on land to live on get their loads back. Islets are renewed as a whole, and stars have to fall. */
export const isRestored = ({ whole, kind, outer }: Rock) =>
  whole > 1 && kind !== 'star' && !(outer && isIslet(outer));
/** Loads that come back in a night. */
const restored = ({ whole }: Rock) => Math.ceil(whole * VEIN.restores);
/** Saplings grow in small steps, so the player sees that something happened. */
export const saplingSize = (s: Sapling) =>
  s.size * (0.16 + 0.6 * (Math.floor((1 - Math.max(0, s.left) / TREE.growSeconds) * 6) / 6));

/** Veins that are not whole, by their number: how many loads they have left. */
type Veins = Record<string, number>;
/** What the player did on land across the water. */
export interface OuterState {
  /** How many times it got new rocks. Only islets do. */
  round: number;
  felled: number[];
  mined: number[];
  veins: Veins;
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
  /** Rocks that are gone for good. */
  mined: number[];
  veins: Veins;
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
  /** Where to mine. */
  readonly sites: readonly Site[];
  /** What miners left there. */
  readonly props: readonly Prop[];
  /** Empty veins. They are not in the way, and they come back after a night. */
  readonly rubble: Rock[] = [];
  /** Goes up when something appears or disappears. */
  version = 0;
  readonly outer: Readonly<Record<OuterId, Outer>>;
  private readonly felled: Set<number>;
  private readonly mined: Set<number>;
  /** Every place where a star can lie, with its number. */
  private readonly stars: readonly (RockSpot & { index: number })[];

  /**
   * `isBuiltOn` tells whether something of the player is this close to a place, for hills and what miners left.
   * `isCovered` tells whether something of the player stands on a tree or a rock.
   */
  constructor(
    state: PlantsState,
    isBuiltOn: (at: Vec2, r: number) => boolean = () => false,
    isCovered: (plant: Plant) => boolean = () => false,
  ) {
    this.felled = new Set(state.felled);
    this.mined = new Set(state.mined);
    const { trees, rocks, scenery, sites } = homeLayout();
    trees.forEach((t, index) => {
      if (!t.cleared && !this.felled.has(index)) this.addTree(t, index);
    });
    rocks.forEach((r, index) => {
      if (!this.mined.has(index)) this.addRock(r, index, undefined, state.veins[index]);
    });
    this.stars = rocks.flatMap((r, index) => (r.kind === 'star' ? [{ ...r, index }] : []));
    this.outer = Object.fromEntries(
      OUTER_IDS.map((id) => {
        const { round = 0, known = false, felled = [], mined = [] } = state.outer[id] ?? {};
        return [id, { round, known, felled: new Set(felled), mined: new Set(mined) }];
      }),
    ) as Record<OuterId, Outer>;
    const hills = [...scenery, ...OUTER_IDS.flatMap((id) => this.growOuter(id, state.outer[id]?.veins))];
    for (const p of state.planted) {
      if (p.left > 0) this.put({ ...p, type: 'sapling', index: null, r: 0.2 });
      else this.addTree(p, null);
    }
    this.sites = [...sites, ...ISLE_IDS.flatMap((id) => isleLayout(id).sites)];

    // Mining sites came later than many homes, and what the player has goes first.
    const isPlanted = (at: Vec2, r: number) =>
      state.planted.some((p) => Math.hypot(p.x - at.x, p.z - at.z) < r + 0.8);
    const isTaken = (at: Vec2, r: number) => isBuiltOn(at, r) || isPlanted(at, r);
    this.scenery = hills.filter((hill) => !hill.late || !footprint(hill).some((c) => isTaken(c, c.r + 1)));
    this.props = this.sites
      .flatMap((site) => site.props)
      .filter((prop) => !isTaken(prop, prop.r + 0.5) && (prop.id !== 'adit' || this.hasHill(prop)));
    for (const plant of [...this.list, ...this.rubble])
      if (plant.type === 'rock' && plant.index !== null && (isCovered(plant) || isPlanted(plant, plant.r)))
        this.forget(plant);
    // Trees come back where a site made room before, but not through a house.
    for (const tree of this.trees) if (tree.index !== null && isCovered(tree)) this.remove(tree);
  }

  private hasHill(at: Vec2): boolean {
    return this.scenery.some((thing) =>
      footprint(thing).some((c) => Math.hypot(c.x - at.x, c.z - at.z) < c.r + 1),
    );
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
        { round, known, felled: [...felled], mined: [...mined], veins: this.veinsOf(id as OuterId) },
      ]),
    );
    return { felled: [...this.felled], mined: [...this.mined], veins: this.veinsOf(), planted, outer };
  }
  private veinsOf(land?: OuterId): Veins {
    const veins: Veins = {};
    for (const p of [...this.list, ...this.rubble])
      if (p.type === 'rock' && p.outer === land && p.loads < p.whole) veins[p.index!] = p.loads;
    return veins;
  }

  /** Everything with more than one load, also when it is empty. */
  get deposits(): Rock[] {
    return [...this.list, ...this.rubble].filter((p): p is Rock => p.type === 'rock' && p.whole > 1);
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

  private takeAway(plant: Plant): boolean {
    const i = this.list.indexOf(plant);
    if (i < 0) return false;
    this.list.splice(i, 1);
    this.near.remove(plant);
    return true;
  }
  remove(plant: Plant): void {
    if (!this.takeAway(plant)) return;
    if (plant.type === 'sapling') this.saplings.splice(this.saplings.indexOf(plant), 1);
    const gone = plant.outer ? this.outer[plant.outer] : { felled: this.felled, mined: this.mined };
    if (plant.index !== null) (plant.type === 'rock' ? gone.mined : gone.felled).add(plant.index);
    this.version += 1;
  }

  /** One load comes out of a rock. Returns whether it was the last. */
  mine(rock: Rock): boolean {
    rock.loads -= 1;
    if (rock.loads > 0) {
      rock.hits = hitsNeeded(rock);
      return false;
    }
    if (isRestored(rock)) {
      this.takeAway(rock);
      this.rubble.push(rock);
      this.version += 1;
    } else this.remove(rock);
    return true;
  }
  /** In the night veins get some loads back. What was built on an empty one ends it. */
  restoreVeins(isCovered: (plant: Plant) => boolean, times = 1): void {
    for (const p of this.list)
      if (p.type === 'rock' && p.loads < p.whole && isRestored(p))
        p.loads = Math.min(p.whole, p.loads + restored(p) * times);
    for (const rock of this.rubble.splice(0)) {
      if (isCovered(rock)) {
        this.minedOn(rock).add(rock.index!);
        continue;
      }
      rock.loads = Math.min(rock.whole, restored(rock) * times);
      rock.hits = hitsNeeded(rock);
      this.put(rock);
    }
    this.version += 1;
  }
  /** Takes a rock out of the world for good. */
  private forget(rock: Rock): void {
    const i = this.rubble.indexOf(rock);
    if (i < 0) return this.remove(rock);
    this.rubble.splice(i, 1);
    this.minedOn(rock).add(rock.index!);
  }
  private minedOn({ outer }: Rock): Set<number> {
    return outer ? this.outer[outer].mined : this.mined;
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
  private growOuter(id: OuterId, veins: Veins = {}): readonly Scenery[] {
    const { round, felled, mined } = this.outer[id];
    const { trees, rocks, scenery } = isIslet(id)
      ? { ...isletLayout(id, round), scenery: [] }
      : isleLayout(id);
    trees.forEach((t, index) => {
      if (!t.cleared && !felled.has(index)) this.addTree(t, index, id);
    });
    rocks.forEach((r, index) => {
      if (!mined.has(index)) this.addRock(r, index, id, veins[index]);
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

  private addRock({ loads: whole, ...spot }: RockSpot, index: number, outer?: OuterId, left = whole): void {
    const rock: Rock = {
      ...spot,
      type: 'rock',
      index,
      r: 1.05 * spot.size,
      loads: Math.min(left, whole),
      whole,
      hits: ROCKS[spot.kind].hits,
      ...(outer && { outer }),
    };
    if (rock.loads) this.put(rock);
    else this.rubble.push(rock);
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

/** How much room a piece takes on the ground, from its middle. */
export const sizeOf = (kind: PieceKind) => (kind === 'seed' ? 0.5 : kind === 'edge' ? 0.35 : 0.75);
/** Whether a plant stands where a piece of this kind is or would come. */
export function isInWay(plant: Plant, kind: PieceKind, at: Vec2): boolean {
  const room = kind === 'seed' ? 0.8 : plant.type === 'rock' ? 1.15 * plant.size : 0.55;
  return Math.hypot(plant.x - at.x, plant.z - at.z) < room + sizeOf(kind);
}
