import { describe, expect, it } from 'vitest';
import { BOOST_IDS, GOALS } from '../data';
import { Rng } from '../rng';
import { feedFurnace, furnaceTime, gemsFor, newFurnace, runFurnace } from './furnace';
import { Goals } from './goals';
import { helpersRest } from './helpers';
import { levelOf, maxHearts, strikePower } from './skills';
import { Stock } from './stock';
import { foeWindup, gemsKept, isBossWave, newWave, offerBoosts } from './waves';

describe('Stock', () => {
  it('holds 10 of everything, and one full kind never blocks another', () => {
    const stock = new Stock();
    for (let i = 0; i < 12; i++) stock.pick('wood');
    expect(stock.count('wood')).toBe(10);
    expect(stock.isFull('wood')).toBe(true);
    expect(stock.pick('stone')).toBe(true);
    stock.use('stone');
    expect(stock.missing({ wood: 12, stone: 1 })).toEqual({ wood: 2, stone: 1 });
  });

  it('counts backpack and chest together, and spends the backpack first', () => {
    const stock = new Stock({ hasChest: true, pack: { wood: 2 } });
    expect(stock.stow()).toBe('wood');
    expect(stock.pack.wood).toBe(1);
    stock.use('wood', 2);
    expect(stock.count('wood')).toBe(0);
    stock.pick('ore');
    for (let i = 0; i < 40; i++) stock.receive('ore');
    expect(stock.count('ore')).toBe(20);
    expect(stock.pick('ore')).toBe(false);
    expect(stock.tooMuch({ wood: 20, ore: 1 })).toBe('ore');
    expect(stock.tooMuch({ wood: 20 })).toBeNull();
  });

  it('makes more room for one kind in exchange for all of it and gems', () => {
    const stock = new Stock({ hasChest: true, chest: { wood: 19, stone: 20 }, gems: 6 });
    expect(stock.nextUpgrade('wood')).toEqual({ cost: { wood: 20 }, gems: 5, limit: 40 });
    expect(stock.upgrade('wood')).toBe(false);
    stock.pick('wood');
    expect(stock.upgrade('wood')).toBe(true);
    expect([stock.count('wood'), stock.gems, stock.limit('wood'), stock.limit('stone')]).toEqual([
      0, 1, 40, 20,
    ]);
    // Not enough gems any more.
    expect(stock.upgrade('stone')).toBe(false);
    expect(stock.count('stone')).toBe(20);
  });
  it('has no upgrades without a chest or after the last one', () => {
    expect(new Stock({ pack: { wood: 10 }, gems: 99 }).nextUpgrade('wood')).toBeNull();
    const last = new Stock({ hasChest: true, upgrades: { wood: 4 } });
    expect([last.limit('wood'), last.nextUpgrade('wood')]).toEqual([320, null]);
  });

  it('never takes part of a price', () => {
    const stock = new Stock({ pack: { wood: 5 } });
    expect(stock.pay({ wood: 2, stone: 1 })).toBe(false);
    expect(stock.count('wood')).toBe(5);
    expect(stock.payGems(1)).toBe(false);
  });
});

describe('skills', () => {
  it('needs 10% more XP for every level', () => {
    expect(levelOf(0)).toEqual({ level: 1, progress: 0 });
    expect(levelOf(50).level).toBe(2);
    expect(levelOf(104).level).toBe(2);
    expect(levelOf(105).level).toBe(3);
  });
  it('gives hearts for combat and for armour', () => {
    expect(maxHearts(0, 0)).toBe(5);
    expect(maxHearts(0, 3)).toBe(7);
    expect(maxHearts(1e6, 3)).toBe(11);
    expect(strikePower(0, 3)).toBeGreaterThan(strikePower(0, 2));
  });
});

describe('Goals', () => {
  it('counts what was done before its turn', () => {
    const goals = new Goals();
    goals.hit('chest');
    for (const id of ['flint', 'tree', 'pick', 'stone'] as const) {
      expect(goals.done).toBe(false);
      expect(goals.hit(id)).toBe(true);
      goals.next();
    }
    expect(goals.current.id).toBe('chest');
    expect(goals.done).toBe(true);
    expect([goals.reached('stone'), goals.reached('gate')]).toEqual([true, false]);
  });
  it('counts waves by the highest one, and never runs out of goals', () => {
    const goals = new Goals({ index: GOALS.length }, 12);
    expect(goals.current).toMatchObject({ id: 'wave', of: 13 });
    goals.hit('wave', 13);
    expect(goals.current.of).toBe(14);
  });
});

describe('furnace', () => {
  it('takes the best ore, works through its queue, and keeps bars without room', () => {
    const stock = new Stock({ hasChest: true, chest: { ore: 4, wood: 3, iron: 2 } });
    const furnace = newFurnace();
    expect(feedFurnace(furnace, stock)).toBe('iron');
    expect(feedFurnace(furnace, stock)).toBe('ore');
    expect(furnaceTime(furnace)).toBe(22);
    expect(gemsFor(furnaceTime(furnace))).toBe(3);
    expect(runFurnace(furnace, 15)).toEqual(['ironbar']);
    expect(furnaceTime(furnace)).toBeCloseTo(7);
    expect(runFurnace(furnace, Infinity)).toEqual(['bar']);
    expect(furnace).toEqual({ queue: [], left: 0, out: ['ironbar', 'bar'] });
  });
});

describe('waves', () => {
  it('always brings gems, and a captain every five waves', () => {
    const rng = new Rng(1);
    for (let n = 1; n < 30; n++) {
      const wave = newWave(n, rng);
      expect(wave.filter((f) => f.gem).length).toBeGreaterThanOrEqual(1);
      expect(wave[0]!.kind === 'boss').toBe(isBossWave(n));
      expect(foeWindup('minion', n)).toBeGreaterThan(0.4);
    }
  });
  it('offers three different boosts and no single-use boost twice', () => {
    const rng = new Rng(2);
    for (let i = 0; i < 50; i++) {
      const offer = offerBoosts(rng, ['wave', 'reach', 'calm']);
      expect(new Set(offer).size).toBe(3);
      expect(offer).not.toContain('wave');
      for (const id of offer) expect(BOOST_IDS).toContain(id);
    }
  });
  it('costs half the gems to be overwhelmed', () => {
    expect([gemsKept(7, true), gemsKept(7, false), gemsKept(0, false)]).toEqual([7, 4, 0]);
  });
});

it('helpers rest without a chest and when there is plenty of wood', () => {
  expect(helpersRest(new Stock())).toBe(true);
  expect(helpersRest(new Stock({ hasChest: true, chest: { stone: 20 } }))).toBe(false);
  expect(helpersRest(new Stock({ hasChest: true, chest: { wood: 16 } }))).toBe(true);
});
