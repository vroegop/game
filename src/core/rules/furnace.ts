import { FURNACE_QUEUE, GEM_SECONDS, SMELT, SMELT_ORDER, type BarId, type GoodId, type OreId } from '../data';
import type { Stock } from './stock';

export interface Furnace {
  queue: OreId[];
  /** Seconds left for the first in the queue. */
  left: number;
  /** A twin furnace melts the first two at the same time, and this is what is left for the second. */
  twin?: { left: number } | undefined;
  /** Finished bars that found no room. */
  out: GoodId[];
  /** What the player chose to make. Without a choice it takes what there is, if that is one metal. */
  makes?: OreId | undefined;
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

/** Takes ore and wood from the stock for one more bar. Returns what it took, or null. */
export function feedFurnace(f: Furnace, stock: Stock): OreId | null {
  if (f.queue.length >= queueOf(f)) return null;
  const ore = nextOre(f, stock);
  if (!ore || ore === 'choose') return null;
  stock.pay(SMELT[ore].needs);
  f.queue.push(ore);
  if (f.queue.length === 1) f.left = timeOf(ore);
  else if (f.queue.length === 2 && f.twin) f.twin.left = timeOf(ore);
  return ore;
}

/** What goes in next. With several metals possible the player has to choose first. */
function nextOre(f: Furnace, stock: Stock): OreId | 'choose' | null {
  if (f.makes) return stock.has(SMELT[f.makes].needs) ? f.makes : null;
  const can = SMELT_ORDER.filter((o) => stock.has(SMELT[o].needs));
  const useful = can.filter((o) => hasRoom(f, stock, SMELT[o].gives));
  return useful.length > 1 ? 'choose' : (useful[0] ?? can[0] ?? null);
}
export const mustChoose = (f: Furnace, stock: Stock) => nextOre(f, stock) === 'choose';

/** From now on it makes this. Returns what comes back: the ore that was not melting yet. */
export function chooseOre(f: Furnace, ore: OreId): OreId[] {
  f.makes = ore;
  const melting = lanesOf(f);
  // The same bars may as well stay in line.
  const back = f.queue.slice(melting).filter((o) => o !== ore);
  f.queue = f.queue.filter((o, i) => i < melting || o === ore);
  return back;
}

function hasRoom(f: Furnace, stock: Stock, bar: BarId): boolean {
  const coming = f.queue.filter((o) => SMELT[o].gives === bar).length;
  const waiting = f.out.filter((good) => good === bar).length;
  return stock.count(bar) + coming + waiting < stock.limit(bar);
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
