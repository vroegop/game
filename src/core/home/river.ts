import type { Vec2 } from '../math';
import { Near, type Round } from '../rules/near';

interface Bend extends Vec2 {
  /** From the middle to the water's edge. */
  half: number;
}
export interface RiverPlan {
  /** From the source to under the sea. The river flows smoothly through these. */
  bends: readonly (readonly [x: number, z: number, half: number])[];
  /** Places to cross, over flat stones. */
  fords: readonly Vec2[];
}
export interface RiverPoint extends Bend {
  /** Which way the water flows. */
  heading: number;
  /** From the source. */
  along: number;
}

/** Length of the river that a ford covers. */
export const FORD_LENGTH = 3.4;
const PER_BEND = 10;

const curve = (a: number, b: number, c: number, d: number, k: number) =>
  0.5 * (2 * b + (c - a) * k + (2 * a - 5 * b + 4 * c - d) * k * k + (3 * b - a - 3 * c + d) * k ** 3);

/** A river as plain data: a line of points with a width. The land, the water and the paths all read it. */
export class River {
  readonly points: RiverPoint[] = [];
  readonly fords: readonly RiverPoint[];
  /** What nobody can walk through: the river as a row of round ponds, without the fords. */
  readonly deep: (Vec2 & { r: number })[];
  /** Circles around pieces of the river, to skip the ones that are far away. */
  private readonly reaches: (Vec2 & { r: number; from: number; to: number })[] = [];
  private readonly ponds: Near<Round>;

  constructor({ bends, fords }: RiverPlan) {
    const at = (i: number) => bends[Math.max(0, Math.min(bends.length - 1, i))]!;
    let along = 0;
    for (let i = 0; i < bends.length - 1; i++)
      for (let j = 0; j < PER_BEND; j++) {
        const k = j / PER_BEND;
        const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
        const x = curve(a[0], b[0], c[0], d[0], k);
        const z = curve(a[1], b[1], c[1], d[1], k);
        const before = this.points.at(-1);
        if (before) {
          along += Math.hypot(x - before.x, z - before.z);
          before.heading = Math.atan2(x - before.x, z - before.z);
        }
        this.points.push({ x, z, half: b[2] + (c[2] - b[2]) * k, heading: before?.heading ?? 0, along });
      }
    this.fords = fords.map((ford) => this.nearest(ford));
    this.deep = this.points
      .filter((p) => this.fords.every((f) => Math.abs(f.along - p.along) > FORD_LENGTH / 2 + p.half * 0.6))
      .map(({ x, z, half }) => ({ x, z, r: half }));
    this.ponds = new Near(this.deep);
    for (let from = 0; from < this.points.length - 1; from += PER_BEND) {
      const to = Math.min(this.points.length - 1, from + PER_BEND);
      const part = this.points.slice(from, to + 1);
      const { x, z } = part[part.length >> 1]!;
      const r = Math.max(...part.map((p) => Math.hypot(p.x - x, p.z - z) + p.half));
      this.reaches.push({ x, z, r, from, to });
    }
  }

  /** The point in the middle of the river that is closest to a place. */
  nearest(p: Vec2): RiverPoint {
    let best = this.points[0]!;
    let shortest = Infinity;
    for (const point of this.points) {
      const d = (point.x - p.x) ** 2 + (point.z - p.z) ** 2;
      if (d >= shortest) continue;
      shortest = d;
      best = point;
    }
    return best;
  }

  /** Distance to the water's edge. Below 0 is in the river. Further than `within` is not measured. */
  edge(x: number, z: number, within = Infinity): number {
    let least = within;
    for (const reach of this.reaches) {
      const near = least + reach.r;
      if (near < 0 || (reach.x - x) ** 2 + (reach.z - z) ** 2 >= near * near) continue;
      for (let i = reach.from; i < reach.to; i++) {
        const a = this.points[i]!;
        const b = this.points[i + 1]!;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const k = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
        const d = Math.hypot(a.x + dx * k - x, a.z + dz * k - z) - (a.half + (b.half - a.half) * k);
        if (d < least) least = d;
      }
    }
    return least;
  }

  /** A place on one of the banks. `side` is 1 or -1, `off` the distance to the water. */
  bank(p: RiverPoint, side: number, off: number): Vec2 {
    const d = (p.half + off) * side;
    return { x: p.x + Math.cos(p.heading) * d, z: p.z - Math.sin(p.heading) * d };
  }

  /** Whether someone has to cross deep water to get from one place to another in a straight line. */
  between(a: Vec2, b: Vec2): boolean {
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const square = dx * dx + dz * dz || 1;
    const middle = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    return this.ponds.around(middle, Math.sqrt(square) / 2).some(({ x, z, r }) => {
      const k = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / square));
      return Math.hypot(a.x + dx * k - x, a.z + dz * k - z) < r * 0.7;
    });
  }
}
