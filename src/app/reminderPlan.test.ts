import { describe, expect, it } from 'vitest';
import type { Ready } from '../core/home/ready';
import { planReminder } from './reminderPlan';

const at = (day: number, hour: number, minute = 0) => new Date(2027, 0, day, hour, minute).getTime();
const HOUR = 3600;
const bars: Ready = { what: 'bars', seconds: HOUR };
const cart: Ready = { what: 'cart', seconds: 4 * HOUR };
const crops: Ready = { what: 'crops', seconds: 20 * HOUR };

describe('the message on the phone', () => {
  it('says nothing when nothing is on its way', () => {
    expect(planReminder([], at(1, 12), null)).toBeNull();
  });
  it('waits until everything of the next hours is done, and tells it at once', () => {
    expect(planReminder([bars, cart, crops], at(1, 12), null)).toEqual({
      at: at(1, 16),
      text: 'Your bars are done and the mine cart is full.',
    });
  });
  it('waits longer when nothing is done sooner', () => {
    expect(planReminder([crops], at(1, 14), null)?.at).toBe(at(2, 10));
  });
  it('never comes right after the player left', () => {
    expect(planReminder([{ what: 'bars', seconds: 60 }], at(1, 12), null)?.at).toBe(at(1, 12, 30));
  });
  it('waits for the morning at night, and then tells what was done meanwhile', () => {
    expect(planReminder([bars, { ...crops, seconds: 11 * HOUR }], at(1, 22), null)).toEqual({
      at: at(2, 9),
      text: 'Your bars are done and your crops are ripe.',
    });
    expect(planReminder([bars], at(2, 1), null)?.at).toBe(at(2, 9));
  });
  it('comes once a day at most', () => {
    expect(planReminder([bars], at(2, 10), at(1, 18))?.at).toBe(at(2, 18));
  });
});
