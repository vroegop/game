import { FURNACE_QUEUE, GEM_SECONDS, SMELT, type BarId, type GoodId, type OreId } from '../data';
import type { Stock } from './stock';

export interface Furnace {
  queue: OreId[];
  /** Seconds left for the first in the queue. */
  left: number;
  /** A twin furnace melts the first two at the same time, and this is what is left for the second. */
  twin?: { left: number } | undefined;
  /** Finished bars that found no room. */
  out: GoodId[];
}
export const newFurnace = (): Furnace => ({ queue: [], left: 0, out: [] });

/** An old furnace gets a second fire. What was in it goes on. */
export function makeTwin(f: Furnace): void {
  f.twin = { left: timeOf(f.queue[1]) };
}
/** How many bars melt at the same time, and how many fit in it. */
export const lanesOf = (f: Furnace) => (f.twin ? 2 : 1);
export const queueOf = (f: Furnace) => FURNACE_QUEUE * lanesOf(f);
const timeOf = (ore: OreId | undefined) => (ore ? SMELT[ore].time : 0);

export const isFilled = (f: Furnace) => f.queue.length >= queueOf(f);

/** Puts in what one more bar takes. Returns false when there is no place, or not enough in the stock. */
export function feedFurnace(f: Furnace, ore: OreId, stock: Stock): boolean {
  if (isFilled(f) || !stock.pay(SMELT[ore].needs)) return false;
  f.queue.push(ore);
  if (f.queue.length === 1) f.left = timeOf(ore);
  else if (f.queue.length === 2 && f.twin) f.twin.left = timeOf(ore);
  return true;
}

/** Takes the last bar out of the queue again, also when it melts already. Returns what it was. */
export function takeBack(f: Furnace): OreId | null {
  const ore = f.queue.pop() ?? null;
  if (!f.queue.length) f.left = 0;
  if (f.twin && f.queue.length < 2) f.twin.left = 0;
  return ore;
}

/** Lets time pass, a step or a whole night. Returns the bars that were finished; they wait in `out`. */
export function runFurnace(f: Furnace, dt: number): BarId[] {
  const done: BarId[] = [];
  while (f.queue.length) {
    const second = f.twin && f.queue.length > 1 ? f.twin : null;
    const isSecond = second !== null && second.left < f.left;
    const wait = isSecond ? second.left : f.left;
    if (dt < wait) {
      f.left -= dt;
      if (second) second.left -= dt;
      break;
    }
    dt -= wait;
    if (isSecond) f.left -= wait;
    else if (second) [f.left, second.left] = [second.left - wait, 0];
    // The next one in line takes the place that is free now.
    const [ore] = f.queue.splice(isSecond ? 1 : 0, 1);
    done.push(SMELT[ore!].gives);
    if (second) second.left = timeOf(f.queue[1]);
    else f.left = timeOf(f.queue[0]);
  }
  f.out.push(...done);
  return done;
}

/** Seconds until everything in it is done. */
export function furnaceTime(f: Furnace): number {
  if (!f.queue.length) return 0;
  const lanes = [f.left];
  if (f.twin) lanes.push(f.queue.length > 1 ? f.twin.left : 0);
  for (const ore of f.queue.slice(lanes.length)) {
    const first = lanes.indexOf(Math.min(...lanes));
    lanes[first]! += timeOf(ore);
  }
  return Math.max(...lanes);
}

/** Price in gems to finish something right away. */
export const gemsFor = (seconds: number) => Math.max(0, Math.ceil(seconds / GEM_SECONDS));
