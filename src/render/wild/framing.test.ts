import { describe, expect, it } from 'vitest';
import { clearestYaw, type Seen } from './framing';

const foe = (heading: number, away = 2, weight = 1): Seen => ({ heading, away, weight });
/** How far beside the hero a foe stands on the page. */
const aside = (yaw: number, { heading, away }: Seen) => Math.abs(Math.sin(heading - yaw)) * away;

describe('clearestYaw', () => {
  it('stays where it is without foes, and when all of them can be seen', () => {
    expect(clearestYaw(0.4, [])).toBe(0.4);
    expect(clearestYaw(0, [foe(0.9), foe(-0.9)])).toBe(0);
    expect(clearestYaw(0, [foe(0, 6)])).toBe(0);
  });
  it('steps aside when the hero stands in front of a foe', () => {
    const hidden = foe(0);
    expect(aside(clearestYaw(0, [hidden]), hidden)).toBeGreaterThan(1);
  });
  it('turns to a foe behind the hero, whichever way around the circle is shorter', () => {
    expect(clearestYaw(3, [foe(-2.2, 4)])).toBeGreaterThan(3);
    expect(clearestYaw(-3, [foe(2.2, 4)])).toBeLessThan(-3);
  });
  it('looks for the foe that matters most first', () => {
    const [target, other] = [foe(0.3, 2, 3), foe(-0.5, 2, 1)];
    expect(aside(clearestYaw(0, [target, other]), target)).toBeGreaterThan(1);
  });
});
