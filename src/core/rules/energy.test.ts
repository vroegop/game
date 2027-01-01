import { describe, expect, it } from 'vitest';
import { ENERGY } from '../data';
import { awakeWith, dayWith, Energy } from './energy';

/** After the longer days of a new player. */
const LATER = 9;
const withBed = () => {
  const energy = new Energy({ left: dayWith(0), nights: LATER, meals: [], rests: 0 });
  energy.slows = true;
  return energy;
};

describe('energy', () => {
  it('starts at three minutes, and every level of comfort adds twenty seconds', () => {
    expect([0, 1, 5].map((comfort) => awakeWith(comfort))).toEqual([180, 200, 280]);
    expect(withBed().untilTired).toBe(180);
  });

  it('gives a new player five minutes a day, which slowly become three', () => {
    expect(new Energy().untilTired).toBe(300);
    expect([0, 1, 2, 3, 4, 5, 50].map((nights) => awakeWith(0, nights))).toEqual([
      300, 300, 300, 260, 220, 180, 180,
    ]);
  });

  it('leaves the player quick for most of the day, and then slows down in steps', () => {
    const energy = withBed();
    energy.use(ENERGY.awake);
    expect([energy.stage, energy.pace]).toEqual([0, 1]);
    const paces = new Set<number>();
    for (let i = 0; i < ENERGY.tired; i++) {
      energy.use(1);
      paces.add(energy.pace);
    }
    expect([...paces]).toEqual([0.875, 0.75, 0.625, 0.5]);
    energy.use(1000);
    expect([energy.left, energy.pace]).toEqual([0, 0.5]);
  });

  it('never slows a player down who has no bed yet, and gives them time to lie down in the first', () => {
    const energy = new Energy();
    energy.use(5000);
    expect([energy.stage, energy.pace]).toEqual([ENERGY.steps, 1]);
    // The sun stays low, but it never gets dark.
    expect(energy.hour).toBeCloseTo(0.62);
    energy.firstBed();
    expect([energy.stage, energy.pace, energy.left]).toEqual([0, 1, ENERGY.tired]);
    energy.use(30);
    expect(energy.pace).toBeLessThan(1);
  });

  it('is the time of day, which goes forward until the next morning', () => {
    const energy = withBed();
    expect(energy.hour).toBe(0);
    let last = 0;
    for (let i = 0; i < dayWith(0); i++) {
      energy.use(1);
      expect(energy.hour).toBeGreaterThan(last);
      last = energy.hour;
    }
    expect(last).toBeCloseTo(0.8);
    energy.startNight(dayWith(0));
    for (const part of [0.2, 0.5, 0.9]) {
      energy.resting(part);
      expect(energy.hour).toBeGreaterThan(last);
      last = energy.hour;
    }
    energy.endRest();
    expect([energy.hour, energy.left]).toEqual([0, dayWith(0)]);
  });

  it('gives back a quarter of the time with a short rest, twice between two nights', () => {
    const energy = withBed();
    const rest = () => {
      energy.startRest();
      energy.endRest();
    };
    energy.use(44);
    // It would not give back everything yet.
    expect([energy.needsRest, energy.restsLeft]).toEqual([false, 2]);
    energy.use(46);
    expect(energy.needsRest).toBe(true);
    const evening = energy.hour;
    energy.startRest();
    energy.resting(0.5);
    // The sun climbs back, and no night goes by.
    expect(energy.hour).toBeLessThan(evening);
    energy.endRest();
    expect([energy.untilTired, energy.restsLeft]).toEqual([135, 1]);
    energy.use(1000);
    rest();
    expect([energy.untilTired, energy.restsLeft, energy.needsRest]).toEqual([45, 0, false]);
    energy.startNight(dayWith(0));
    energy.endRest();
    expect(energy.restsLeft).toBe(2);
  });

  it('lets the player sleep once half of the time until they are tired has passed', () => {
    const energy = withBed();
    expect(energy.untilSleepy).toBe(90);
    energy.use(89);
    expect(energy.untilSleepy).toBe(1);
    energy.use(1);
    expect(energy.untilSleepy).toBe(0);
    // Nobody has to wait for the first night.
    expect(new Energy().untilSleepy).toBe(0);
  });

  it('gets longer at once with more comfort, but only once a day for the same comfort', () => {
    const energy = withBed();
    energy.use(100);
    energy.stretch(dayWith(2));
    expect(energy.left).toBe(dayWith(2) - 100);
    energy.stretch(dayWith(1));
    energy.stretch(dayWith(2));
    expect(energy.left).toBe(dayWith(2) - 100);
  });

  it('makes meals speed up work, also for the tired, and leaves the day as long as it was', () => {
    const energy = withBed();
    energy.eat('grilled');
    expect([energy.pace, energy.left]).toEqual([1.2, dayWith(0)]);
    expect(energy.extra).toBe(1);
    // Work gets no faster than this, so the rest is more wood and ore.
    energy.eat('feast');
    expect(energy.pace).toBeCloseTo(1.2);
    expect(energy.extra).toBeCloseTo(1.3);
    energy.use(1000);
    expect(energy.pace).toBeCloseTo(0.6);
  });
});
