import { describe, expect, it } from 'vitest';
import { ENERGY } from '../data';
import { Energy } from './energy';

describe('energy', () => {
  it('leaves the player quick for most of the day, and then slows down in steps', () => {
    const energy = new Energy();
    energy.use(ENERGY.day - ENERGY.tired);
    expect([energy.stage, energy.pace]).toEqual([0, 1]);
    const paces = new Set<number>();
    for (let i = 0; i < ENERGY.tired; i++) {
      energy.use(1);
      paces.add(energy.pace);
    }
    expect([...paces]).toEqual([0.875, 0.75, 0.625, 0.5]);
    energy.use(1000);
    expect([energy.left, energy.pace, energy.exhausted]).toEqual([0, 0.5, true]);
  });

  it('is the time of day, which only ever goes forward', () => {
    const energy = new Energy();
    expect(energy.hour).toBe(0);
    let last = 0;
    for (let i = 0; i < ENERGY.day; i++) {
      energy.use(1);
      expect(energy.hour).toBeGreaterThan(last);
      last = energy.hour;
    }
    expect(last).toBeCloseTo(0.8);
    energy.startRest(ENERGY.day);
    for (const part of [0.2, 0.5, 0.9]) {
      energy.resting(part);
      expect(energy.hour).toBeGreaterThan(last);
      last = energy.hour;
    }
    energy.endRest();
    expect([energy.hour, energy.left]).toEqual([0, ENERGY.day]);
  });

  it('starts the longer day of a furnished house in the same morning light', () => {
    const energy = new Energy();
    energy.full = energy.left = ENERGY.day + 120;
    expect(energy.hour).toBe(0);
    energy.use(120);
    expect(energy.hour).toBeGreaterThan(0);
  });
});
