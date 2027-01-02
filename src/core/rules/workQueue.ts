import { GEM_SKIPS, JOBS, stationInfo, TWIN_PLACES, type GoodId, type JobId, type StationId } from '../data';
import type { Stock } from './stock';

/** Jobs that wait for each other, such as bars in a furnace or flour in the mill. */
export interface WorkQueue {
  queue: JobId[];
  /** Seconds left for the first in the queue. */
  left: number;
  /** A twin furnace works on the first two at the same time, and this is what is left for the second. */
  twin?: { left: number } | undefined;
  /** Finished things that found no room. */
  out: GoodId[];
  /** From before bars took minutes. Everything in it is done at once, so nobody waits longer than they were told. */
  overdue?: boolean | undefined;
}
export const newQueue = (): WorkQueue => ({ queue: [], left: 0, out: [] });

/** An old furnace gets a second fire. What was in it goes on. */
export function makeTwin(q: WorkQueue): void {
  q.twin = { left: timeOf(q.queue[1]) };
}
/** How many jobs are worked on at the same time. */
export const lanesOf = (q: WorkQueue) => (q.twin ? 2 : 1);
/** How many jobs fit in a station after so many upgrades. */
export function placesOf(q: WorkQueue, station: StationId, level: number): number {
  const { places, upgrades } = stationInfo(station);
  return (upgrades[level - 1]?.places ?? places) + (q.twin ? TWIN_PLACES : 0);
}
const timeOf = (job: JobId | undefined) => (job ? JOBS[job].time : 0);

/** Puts in what one more job takes. Returns false when there is no place, or not enough in the stock. */
export function addJob(q: WorkQueue, job: JobId, places: number, stock: Stock): boolean {
  if (q.queue.length >= places || !stock.pay(JOBS[job].needs)) return false;
  q.queue.push(job);
  if (q.queue.length === 1) q.left = timeOf(job);
  else if (q.queue.length === 2 && q.twin) q.twin.left = timeOf(job);
  return true;
}

/** Takes the last job out of the queue again, also when it is worked on already. Returns what it was. */
export function takeBack(q: WorkQueue): JobId | null {
  const job = q.queue.pop() ?? null;
  if (!q.queue.length) q.left = 0;
  if (q.twin && q.queue.length < 2) q.twin.left = 0;
  return job;
}

/** Lets time pass, a step or a whole night. Returns the jobs that were finished. What they give waits in `out`. */
export function runQueue(q: WorkQueue, dt: number): JobId[] {
  const done: JobId[] = [];
  while (q.queue.length) {
    const second = q.twin && q.queue.length > 1 ? q.twin : null;
    const isSecond = second !== null && second.left < q.left;
    const wait = isSecond ? second.left : q.left;
    if (dt < wait) {
      q.left -= dt;
      if (second) second.left -= dt;
      break;
    }
    dt -= wait;
    if (isSecond) q.left -= wait;
    else if (second) [q.left, second.left] = [second.left - wait, 0];
    // The next one in line takes the place that is free now.
    const [job] = q.queue.splice(isSecond ? 1 : 0, 1);
    done.push(job!);
    q.out.push(JOBS[job!].gives);
    if (second) second.left = timeOf(q.queue[1]);
    else q.left = timeOf(q.queue[0]);
  }
  return done;
}

/** Seconds until everything in it is done. */
export function queueTime(q: WorkQueue): number {
  if (!q.queue.length) return 0;
  const lanes = [q.left];
  if (q.twin) lanes.push(q.queue.length > 1 ? q.twin.left : 0);
  for (const job of q.queue.slice(lanes.length)) {
    const first = lanes.indexOf(Math.min(...lanes));
    lanes[first]! += timeOf(job);
  }
  return Math.max(...lanes);
}
/** How far one of the jobs that are worked on is, 0 to 1. */
export function partOf(q: WorkQueue, lane: number): number {
  const job = q.queue[lane];
  return job && lane < lanesOf(q) ? 1 - (lane ? q.twin!.left : q.left) / timeOf(job) : 0;
}

/** How much of something is on its way, or waits for room. */
export const comingFrom = ({ queue, out }: WorkQueue, good: GoodId): number =>
  queue.filter((job) => JOBS[job].gives === good).length + out.filter((o) => o === good).length;

/** The same jobs one after the other, together. For a queue that is longer than the screen is wide. */
export function runsOf(jobs: readonly JobId[]): { job: JobId; n: number }[] {
  const runs: { job: JobId; n: number }[] = [];
  for (const job of jobs) {
    const last = runs.at(-1);
    if (last?.job === job) last.n += 1;
    else runs.push({ job, n: 1 });
  }
  return runs;
}

/** Price in gems to finish something right away. */
export function gemsFor(
  seconds: number,
  skips: readonly { upTo: number; each: number }[] = GEM_SKIPS,
): number {
  let gems = 0;
  let from = 0;
  for (const { upTo, each } of skips) {
    gems += Math.max(0, Math.min(seconds, upTo) - from) / each;
    from = upTo;
  }
  // What a clock leaves behind the comma is no gem of its own.
  return Math.max(0, Math.ceil(gems - 1e-6));
}
export const copyQueue = (q: WorkQueue): WorkQueue => ({ ...q, queue: [...q.queue], out: [...q.out] });
