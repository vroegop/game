import { CELL, roleOf } from '../data';
import type { Vec2 } from '../math';
import { DOOR_HALF, WALL_GAP, type Placed } from './grid';

/**
 * Finds a way round trees, rocks and walls, and through doorways. It works on a raster of half
 * units, so the middle of every doorway is a point on it.
 */
const STEP = 0.5;
const at = (v: number) => Math.round(v / STEP);
const keyOf = (i: number, j: number) => (i + 4096) * 8192 + j + 4096;
/** The raster is worked out in squares of this many points. */
const PATCH = 16;
const DIAGONAL = Math.SQRT2;
const AROUND = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, DIAGONAL],
  [1, -1, DIAGONAL],
  [-1, 1, DIAGONAL],
  [-1, -1, DIAGONAL],
] as const;
/** Extra cost to squeeze past furniture, so that nobody is ever locked in by a bed. */
const SQUEEZE = 12;
/** Extra cost to step out of something that was built around you. */
const ESCAPE = 40;

export interface Circle extends Vec2 {
  r: number;
  /** Furniture. It can be squeezed past when there is no other way. */
  soft?: boolean;
}

/** What stands in the way of a round body. */
export class Ground {
  private readonly cost = new Map<number, number>();
  private readonly surveyed = new Set<number>();
  private readonly radius: number;
  private readonly around: (p: Vec2, reach: number) => readonly Circle[];
  private readonly inside: (x: number, z: number) => boolean;

  /** `around` finds what stands near a place. Only the parts someone asks about are worked out. */
  constructor(
    radius: number,
    around: (p: Vec2, reach: number) => readonly Circle[],
    walls: readonly Placed[],
    inside: (x: number, z: number) => boolean = () => true,
  ) {
    this.radius = radius;
    this.around = around;
    this.inside = inside;
    for (const w of walls) {
      this.each(w, 1.5, (i, j) => {
        const dx = Math.abs(i * STEP - w.x);
        const dz = Math.abs(j * STEP - w.z);
        const [along, off] = w.turn ? [dz, dx] : [dx, dz];
        if (along > CELL / 2 + radius * 0.6 || off >= radius + WALL_GAP - 1e-6) return;
        if (roleOf(w.id) !== 'door' || along >= DOOR_HALF) this.mark(i, j, Infinity);
      });
    }
  }

  /** Works out one square of the raster. */
  private survey(a: number, b: number): void {
    const half = (PATCH * STEP) / 2;
    const middle = { x: a * PATCH * STEP + half, z: b * PATCH * STEP + half };
    const mine = (i: number) => Math.floor(i / PATCH);
    for (const c of this.around(middle, half * Math.SQRT2 + this.radius)) {
      const reach = c.r + this.radius;
      this.each(c, reach, (i, j) => {
        if (mine(i) !== a || mine(j) !== b) return;
        if (Math.hypot(i * STEP - c.x, j * STEP - c.z) < reach) this.mark(i, j, c.soft ? SQUEEZE : Infinity);
      });
    }
  }

  /** Extra cost of a raster point: 0 is free, Infinity is blocked. */
  extra(i: number, j: number): number {
    const [a, b] = [Math.floor(i / PATCH), Math.floor(j / PATCH)];
    const patch = keyOf(a, b);
    if (!this.surveyed.has(patch)) {
      this.surveyed.add(patch);
      this.survey(a, b);
    }
    return this.inside(i * STEP, j * STEP) ? (this.cost.get(keyOf(i, j)) ?? 0) : Infinity;
  }

  /** The free spot closest to a point, or null when there is none within reach. */
  freeSpot(p: Vec2, reach = 3): Vec2 | null {
    let best: Vec2 | null = null;
    let nearest = Infinity;
    this.each(p, reach, (i, j) => {
      const d = Math.hypot(i * STEP - p.x, j * STEP - p.z);
      if (d >= nearest || this.extra(i, j)) return;
      nearest = d;
      best = { x: i * STEP, z: j * STEP };
    });
    return best;
  }

  /** Whether a body can walk in a straight line. */
  clearLine(a: Vec2, b: Vec2): boolean {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2) || 1;
    for (let s = 0; s <= steps; s++) {
      // Every raster point around the spot has to be free.
      const i = (a.x + ((b.x - a.x) * s) / steps) / STEP;
      const j = (a.z + ((b.z - a.z) * s) / steps) / STEP;
      for (const u of [Math.floor(i + 0.08), Math.ceil(i - 0.08)])
        for (const v of [Math.floor(j + 0.08), Math.ceil(j - 0.08)]) if (this.extra(u, v)) return false;
    }
    return true;
  }

  private mark(i: number, j: number, cost: number): void {
    const key = keyOf(i, j);
    if ((this.cost.get(key) ?? 0) < cost) this.cost.set(key, cost);
  }

  private each(p: Vec2, reach: number, visit: (i: number, j: number) => void): void {
    const n = Math.ceil(reach / STEP);
    const a = at(p.x);
    const b = at(p.z);
    for (let i = a - n; i <= a + n; i++) for (let j = b - n; j <= b + n; j++) visit(i, j);
  }
}

interface HeapNode {
  score: number;
  i: number;
  j: number;
}

/** Smallest score first. */
class Heap {
  private readonly items: HeapNode[] = [];
  get size(): number {
    return this.items.length;
  }
  push(node: HeapNode): void {
    const { items } = this;
    let k = items.push(node) - 1;
    while (k > 0) {
      const parent = (k - 1) >> 1;
      if (items[parent]!.score <= items[k]!.score) break;
      this.swap(parent, k);
      k = parent;
    }
  }
  pop(): HeapNode {
    const { items } = this;
    const top = items[0]!;
    const last = items.pop()!;
    if (!items.length) return top;
    items[0] = last;
    for (let k = 0; ;) {
      let least = k;
      for (const child of [2 * k + 1, 2 * k + 2])
        if (child < items.length && items[child]!.score < items[least]!.score) least = child;
      if (least === k) return top;
      this.swap(least, k);
      k = least;
    }
  }
  private swap(a: number, b: number): void {
    const { items } = this;
    [items[a], items[b]] = [items[b]!, items[a]!];
  }
}

/** A* over the raster. Returns points to walk to, or null when the goal cannot be reached. */
export function findPath(ground: Ground, from: Vec2, to: Vec2, mostSteps = 20_000): Vec2[] | null {
  const goalI = at(to.x);
  const goalJ = at(to.z);
  const guess = (i: number, j: number) => {
    const a = Math.abs(i - goalI);
    const b = Math.abs(j - goalJ);
    return Math.max(a, b) + (DIAGONAL - 1) * Math.min(a, b);
  };
  const start = { i: at(from.x), j: at(from.z) };
  const walked = new Map([[keyOf(start.i, start.j), 0]]);
  const back = new Map<number, { i: number; j: number }>();
  const done = new Set<number>();
  const heap = new Heap();
  heap.push({ score: guess(start.i, start.j), ...start });

  while (heap.size && done.size < mostSteps) {
    const { i, j } = heap.pop();
    const key = keyOf(i, j);
    if (done.has(key)) continue;
    done.add(key);
    if (i === goalI && j === goalJ) {
      const points = [{ x: to.x, z: to.z }];
      for (let c = back.get(key); c; c = back.get(keyOf(c.i, c.j)))
        points.push({ x: c.i * STEP, z: c.j * STEP });
      points.push({ x: from.x, z: from.z });
      return shorten(ground, points.reverse());
    }
    // Someone who already stands in the way of something may always step out.
    const stuck = ground.extra(i, j) === Infinity;
    for (const [di, dj, length] of AROUND) {
      const u = i + di;
      const v = j + dj;
      const extra = ground.extra(u, v);
      const isGoal = u === goalI && v === goalJ;
      if (extra === Infinity && !isGoal && !stuck) continue;
      const cutsCorner = di !== 0 && dj !== 0 && (ground.extra(u, j) || ground.extra(i, v));
      if (cutsCorner && !stuck) continue;
      const cost = walked.get(key)! + length + (extra === Infinity ? ESCAPE : extra);
      const next = keyOf(u, v);
      if (cost >= (walked.get(next) ?? Infinity)) continue;
      walked.set(next, cost);
      back.set(next, { i, j });
      heap.push({ score: cost + guess(u, v), i: u, j: v });
    }
  }
  return null;
}

/** Drops the points that a straight walk can skip. */
function shorten(ground: Ground, points: Vec2[]): Vec2[] {
  const out: Vec2[] = [];
  let i = 0;
  while (i < points.length - 1) {
    let j = points.length - 1;
    while (j > i + 1 && !ground.clearLine(points[i]!, points[j]!)) j -= 1;
    out.push(points[j]!);
    i = j;
  }
  return out;
}
