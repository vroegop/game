import { comingUp } from '../core/home/ready';
import { canNotify, clearNotices, mayNotify, noticeAt } from '../platform/notify';
import { storage } from '../platform/storage';
import { planReminder } from './reminderPlan';
import { useGame } from './store';

/** When the last message came, and when the next one will. It is about this phone, so no save has it. */
interface Times {
  last: number | null;
  next: number | null;
}
const KEY = 'reminder';
/** One after the other, because a phone may close and open the game within a moment. */
let queue: Promise<void> = Promise.resolve();
const inTurn = (work: () => Promise<void>) => {
  if (!canNotify) return;
  queue = queue.then(work).catch((e: unknown) => console.error('No message on the phone', e));
};
async function read(): Promise<Times> {
  const raw = await storage.get(KEY);
  const { last, next } = raw ? (JSON.parse(raw) as Times) : { last: null, next: null };
  // One whose time has passed was shown.
  return next !== null && next <= Date.now() ? { last: next, next: null } : { last, next };
}

/** The game closes: one message for what will be ready. */
export function remindLater(): void {
  inTurn(async () => {
    const { settings, game } = useGame.getState();
    if (!settings.reminders) return;
    const { last } = await read();
    const plan = planReminder(comingUp(game.home), Date.now(), last);
    if (!plan) return;
    await noticeAt(plan.at, 'Something is ready at home', plan.text);
    await storage.set(KEY, JSON.stringify({ last, next: plan.at } satisfies Times));
  });
}
/** The player is back, or wants no messages. */
export function forgetReminder(): void {
  inTurn(async () => {
    const { last } = await read();
    await clearNotices();
    await storage.set(KEY, JSON.stringify({ last, next: null } satisfies Times));
    // The switch never says more than the phone allows, also after a backup came to another phone.
    const { settings, changeSettings } = useGame.getState();
    if (settings.reminders && !(await mayNotify())) changeSettings({ reminders: false });
  });
}
