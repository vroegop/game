import type { Vec2 } from '../math';

const SIZE = 8;
const keyOf = (i: number, j: number) => (i + 512) * 1024 + j + 512;
const cell = (v: number) => Math.floor(v / SIZE);

export interface Round extends Vec2 {
  /** From the middle to the edge. */
  readonly r: number;
}

/** Round things, sorted by place. Looking around costs the same on a small and on a large island. */
export class Near<T extends Round> {
  private readonly cells = new Map<number, T[]>();
  private widest = 0;

  constructor(items: Iterable<T> = []) {
    for (const item of items) this.add(item);
  }

  add(item: T): void {
    const key = keyOf(cell(item.x), cell(item.z));
    const there = this.cells.get(key);
    if (there) there.push(item);
    else this.cells.set(key, [item]);
    this.widest = Math.max(this.widest, item.r);
  }
  remove(item: T): void {
    const there = this.cells.get(keyOf(cell(item.x), cell(item.z)));
    const i = there?.indexOf(item) ?? -1;
    if (i >= 0) there!.splice(i, 1);
  }

  *[Symbol.iterator](): Iterator<T> {
    for (const there of this.cells.values()) yield* there;
  }
  /** Everything whose edge is closer than `reach`. */
  around(p: Vec2, reach: number): T[] {
    const found: T[] = [];
    const most = reach + this.widest;
    for (let i = cell(p.x - most); i <= cell(p.x + most); i++)
      for (let j = cell(p.z - most); j <= cell(p.z + most); j++) {
        const there = this.cells.get(keyOf(i, j));
        if (!there) continue;
        for (const item of there)
          if (Math.hypot(item.x - p.x, item.z - p.z) - item.r < reach) found.push(item);
      }
    return found;
  }

  /** The closest one that is wanted, or null when there is none within about `reach`. It looks further and further away. */
  closest(p: Vec2, wanted: (item: T) => boolean, reach: number): T | null {
    const [a, b] = [cell(p.x), cell(p.z)];
    let best: T | null = null;
    let shortest = Infinity;
    // Everything in the next ring is further away than the rings inside it are wide.
    for (let ring = 0; ring * SIZE <= reach && shortest > (ring - 1) * SIZE; ring++)
      for (let i = a - ring; i <= a + ring; i++) {
        const isSide = i === a - ring || i === a + ring;
        for (let j = b - ring; j <= b + ring; j += isSide || !ring ? 1 : 2 * ring)
          for (const item of this.cells.get(keyOf(i, j)) ?? NONE) {
            const d = Math.hypot(item.x - p.x, item.z - p.z);
            if (d >= shortest || !wanted(item)) continue;
            shortest = d;
            best = item;
          }
      }
    // Something just outside could be closer than one in a far corner.
    return shortest <= reach ? best : null;
  }
}
const NONE: readonly never[] = [];
