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
}
