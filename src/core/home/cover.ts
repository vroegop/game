import { COVER, VILLAGE } from '../data';
import { distance, type Vec2 } from '../math';
import type { HomeSim } from './home';
import { HOME_RIVER } from './island';
import { inlandAt, isletAt } from './sea';
import { SQUARE } from './villageLayout';

export interface Spot extends Vec2 {
  /** For its turn and its size, from 0 to 1. */
  look: number;
}
interface Cell {
  bush: Spot | null;
  twig: Spot | null;
}

/** Three numbers from 0 to 1 that are always the same for a square of the world. */
function chances(i: number, j: number): [number, number, number, number] {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263);
  const next = () => {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
  return [next(), next(), next(), next()];
}

/**
 * Bushes to hide in and dry twigs that snap, everywhere in the wild. Where they are follows from the place, so
 * nothing about them is saved.
 */
export class Cover {
  private readonly home: HomeSim;
  private readonly cells = new Map<string, Cell>();
  private known = '';
  /** Twigs that broke on this hunt. */
  private readonly snapped = new Set<Spot>();

  constructor(home: HomeSim) {
    this.home = home;
  }

  bushes(p: Vec2, reach: number): Spot[] {
    return this.around(p, reach, 'bush');
  }
  twigs(p: Vec2, reach: number): Spot[] {
    return this.around(p, reach, 'twig').filter((twig) => !this.snapped.has(twig));
  }
  /** The bush around somebody. */
  hides(p: Vec2): Spot | null {
    return this.bushes(p, COVER.bush)[0] ?? null;
  }
  snap(twig: Spot): void {
    this.snapped.add(twig);
  }
  /** A new hunt, with new twigs. */
  renew(): void {
    this.snapped.clear();
  }

  private around(p: Vec2, reach: number, what: keyof Cell): Spot[] {
    this.check();
    const found: Spot[] = [];
    const at = (v: number) => Math.floor(v / COVER.cell);
    for (let i = at(p.x - reach); i <= at(p.x + reach); i++)
      for (let j = at(p.z - reach); j <= at(p.z + reach); j++) {
        const spot = this.cell(i, j)[what];
        if (spot && distance(spot, p) < reach) found.push(spot);
      }
    return found;
  }
  /** What was felled or built changes what has room. */
  private check(): void {
    const { plants, pieces } = this.home;
    const now = `${plants.version},${pieces.version}`;
    if (now === this.known) return;
    this.known = now;
    this.cells.clear();
  }
  private cell(i: number, j: number): Cell {
    const key = `${i},${j}`;
    let cell = this.cells.get(key);
    if (!cell) this.cells.set(key, (cell = this.grow(i, j)));
    return cell;
  }
  private grow(i: number, j: number): Cell {
    const [a, b, c, d] = chances(i, j);
    const { cell: size, bushes, twigs } = COVER;
    const place = (u: number, v: number): Spot => ({
      x: (i + 0.15 + u * 0.7) * size,
      z: (j + 0.15 + v * 0.7) * size,
      look: (a * 7.3) % 1,
    });
    const bush = a < bushes ? place(c, d) : null;
    const twig = b < twigs ? place(d, c) : null;
    return {
      bush: bush && this.hasRoom(bush, 0.9) ? bush : null,
      twig: twig && this.hasRoom(twig, 0.5) ? twig : null,
    };
  }
  private hasRoom(at: Vec2, radius: number): boolean {
    const { home } = this;
    return (
      inlandAt(at.x, at.z) > 3.5 &&
      HOME_RIVER.edge(at.x, at.z, 3) > 1.4 &&
      !isletAt(at) &&
      distance(at, SQUARE) > VILLAGE.keeps &&
      !home.camps.used.some((camp) => distance(camp, at) < COVER.fromHome + camp.radius / 2) &&
      !home.isBlocked(at, radius)
    );
  }
}
