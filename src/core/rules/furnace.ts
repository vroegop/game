import { FURNACE_QUEUE, GEM_SECONDS, SMELT, SMELT_ORDER, type BarId, type GoodId, type OreId } from '../data';
import type { Stock } from './stock';

export interface Furnace {
  queue: OreId[];
  /** Seconds left for the first in the queue. */
  left: number;
  /** Finished bars that found no room. */
  out: GoodId[];
}
export const newFurnace = (): Furnace => ({ queue: [], left: 0, out: [] });

/** Takes ore and wood from the stock for one more bar. Returns what it took, or null. */
export function feedFurnace(f: Furnace, stock: Stock): OreId | null {
  if (f.queue.length >= FURNACE_QUEUE) return null;
  const can = SMELT_ORDER.filter((o) => stock.has(SMELT[o].needs));
  // Without this, bronze that nobody needs would eat all the copper.
  const ore = can.find((o) => hasRoom(f, stock, SMELT[o].gives)) ?? can[0];
  if (!ore) return null;
  stock.pay(SMELT[ore].needs);
  if (!f.queue.length) f.left = SMELT[ore].time;
  f.queue.push(ore);
  return ore;
}

function hasRoom(f: Furnace, stock: Stock, bar: BarId): boolean {
  const coming = f.queue.filter((o) => SMELT[o].gives === bar).length;
  const waiting = f.out.filter((good) => good === bar).length;
  return stock.count(bar) + coming + waiting < stock.limit(bar);
}

/** Lets time pass, a step or a whole night. Returns the bars that were finished; they wait in `out`. */
export function runFurnace(f: Furnace, dt: number): BarId[] {
  const done: BarId[] = [];
  if (!f.queue.length) return done;
  f.left -= dt;
  while (f.queue.length && f.left <= 0) {
    const ore = f.queue.shift()!;
    done.push(SMELT[ore].gives);
    const next = f.queue[0];
    f.left = next ? f.left + SMELT[next].time : 0;
  }
  f.out.push(...done);
  return done;
}

export const furnaceTime = (f: Furnace) =>
  f.queue.length ? f.queue.slice(1).reduce((sum, ore) => sum + SMELT[ore].time, f.left) : 0;

/** Price in gems to finish something right away. */
export const gemsFor = (seconds: number) => Math.max(0, Math.ceil(seconds / GEM_SECONDS));
