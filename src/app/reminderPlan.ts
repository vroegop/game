import type { Ready, ReadyId } from '../core/home/ready';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** Whoever just closed the game does not want to hear from it yet. */
const SOONEST = 30 * MINUTE;
/** It waits for what is done within this time, so one message can tell all of it. */
const PATIENCE = 8 * HOUR;
/** One message a day at most. */
const APART = 24 * HOUR;
/** Hours on the clock of the player. Nothing comes at night. */
const DAY = { from: 9, until: 21 };

const WORDS: Record<ReadyId, string> = {
  bars: 'your bars are done',
  flour: 'the mill is done',
  cloth: 'your cloth is woven',
  cart: 'the mine cart is full',
  crops: 'your crops are ripe',
  repair: 'the repair is finished',
  way: 'the way into a dungeon is clear',
  haul: 'your helper is back',
};

export interface Reminder {
  /** In milliseconds since 1970. */
  at: number;
  text: string;
}
/** The one message for the time that the game is closed, or null when there is nothing to tell. */
export function planReminder(ready: readonly Ready[], now: number, last: number | null): Reminder | null {
  const [first] = ready;
  if (!first) return null;
  const doneAt = ({ seconds }: Ready) => now + seconds * 1000;
  const soon = ready.filter((r) => doneAt(r) <= now + PATIENCE);
  const wanted = Math.max(
    now + SOONEST,
    last === null ? 0 : last + APART,
    ...(soon.length ? soon : [first]).map(doneAt),
  );
  const at = byDay(wanted);
  return { at, text: sentence(ready.filter((r) => doneAt(r) <= at).map(({ what }) => WORDS[what])) };
}
/** The same time, or the next morning when that is at night. */
function byDay(time: number): number {
  const date = new Date(time);
  const hour = date.getHours();
  if (hour >= DAY.from && hour < DAY.until) return time;
  if (hour >= DAY.until) date.setDate(date.getDate() + 1);
  return date.setHours(DAY.from, 0, 0, 0);
}
function sentence(parts: readonly string[]): string {
  const all = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : (parts[0] ?? '');
  return `${all.charAt(0).toUpperCase()}${all.slice(1)}.`;
}
