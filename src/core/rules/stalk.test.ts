import { describe, expect, it } from 'vitest';
import { ALARM, SHOT, SIGHT, STEALTH } from '../data';
import {
  alarmAfter,
  goldFor,
  hitsAt,
  quietAt,
  ringAt,
  seesUntil,
  shownBy,
  sightTo,
  stepOf,
  windOn,
} from './stalk';

describe('the steps of a hunter', () => {
  it('are quiet with a light thumb and loud with a heavy one', () => {
    expect(stepOf(0)).toEqual({ how: 'still', speed: 0, noise: 0 });
    expect(stepOf(0.3).how).toBe('sneak');
    expect(stepOf(STEALTH.sneaks).speed).toBeCloseTo(STEALTH.sneakSpeed[1]);
    expect(stepOf(0.7).how).toBe('run');
    expect(stepOf(0.7).noise).toBeGreaterThan(stepOf(0.5).noise * 2);
    expect(stepOf(1).noise).toBe(STEALTH.noise.run[1]);
  });
  it('get quieter with the skill, up to a point', () => {
    expect(quietAt(1)).toBe(1);
    expect(quietAt(11)).toBeCloseTo(0.88);
    expect(quietAt(90)).toBeCloseTo(1 - STEALTH.mostQuiet);
  });
  it('are heard further with the wind than against it', () => {
    expect(windOn(1, 1)).toBeCloseTo(STEALTH.windFor);
    expect(windOn(1, 1 + Math.PI)).toBeCloseTo(STEALTH.windAgainst);
    expect(windOn(1, 1 + Math.PI / 2)).toBeCloseTo(1);
  });
});

describe('the eyes of a deer', () => {
  const eyes = { position: { x: 0, z: 0 }, yaw: 0, head: 'up' } as const;
  it('see far in front, less beside and little behind', () => {
    expect(sightTo(0)).toBe(SIGHT.front);
    expect(sightTo(Math.PI / 2)).toBeCloseTo(SIGHT.side);
    expect(sightTo(-Math.PI)).toBeCloseTo(SIGHT.back);
    expect(seesUntil(eyes, { x: 0, z: 9 }, 1)).toBe(SIGHT.front);
    expect(seesUntil(eyes, { x: 0, z: -9 }, 1)).toBeCloseTo(SIGHT.back);
  });
  it('miss somebody who sneaks, hides or waits until they graze', () => {
    const open = { how: 'run', hidden: false, night: false } as const;
    expect(shownBy(open)).toBe(1);
    expect(shownBy({ ...open, how: 'sneak' })).toBeLessThan(1);
    expect(shownBy({ ...open, how: 'sneak', hidden: true })).toBeLessThan(0.4);
    // Nobody hides while running.
    expect(shownBy({ ...open, hidden: true })).toBe(1);
    expect(seesUntil({ ...eyes, head: 'down' }, { x: 0, z: 9 }, 1)).toBeLessThan(SIGHT.front);
  });
});

describe('the alarm of a deer', () => {
  it('grows faster the clearer the danger is, and goes again', () => {
    expect(alarmAfter(0, 1.05, 0, 1)).toBeLessThan(alarmAfter(0, 3, 0, 1));
    expect(alarmAfter(0.5, 0.9, 0.9, 1)).toBeCloseTo(0.5 - ALARM.calms);
    expect(alarmAfter(0.9, 4, 4, 1)).toBe(1);
    expect(alarmAfter(0.1, 0, 0, 1)).toBe(0);
  });
});

describe('a shot', () => {
  it('hits when the ring is on the gold, and never while the string is still pulled', () => {
    expect(ringAt(0)).toBeNull();
    expect(hitsAt(SHOT.draw / 2, 1)).toBe(false);
    expect(hitsAt(SHOT.draw, 0.3)).toBe(false);
    expect(hitsAt(SHOT.draw + SHOT.swing / 2, 0.3)).toBe(true);
    expect(hitsAt(SHOT.draw + SHOT.swing, 0.3)).toBe(false);
  });
  it('is easier close by, with a better bow and with more practice', () => {
    const aim = { level: 1, tier: 2, away: 12, walks: false };
    const gold = goldFor(aim);
    expect(goldFor({ ...aim, away: 3 })).toBeGreaterThan(gold);
    expect(goldFor({ ...aim, tier: 6 })).toBeGreaterThan(gold);
    expect(goldFor({ ...aim, level: 30 })).toBeGreaterThan(gold);
    expect(goldFor({ ...aim, walks: true })).toBeLessThan(gold);
    expect(goldFor({ level: 99, tier: 8, away: 0, walks: false })).toBe(SHOT.widest);
  });
});
