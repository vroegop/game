import { describe, expect, it } from 'vitest';
import { effortOf, entries, ERRAND, findsOf, WAY_IDS, worthOf, type FindKind, type GoodId } from '../data';
import { Rng } from '../rng';
import { haulWorth, planErrands, type Errand } from './errands';
import { Quests } from './quests';
import { Stock } from './stock';

const KINDS: FindKind[] = ['wood', 'rock', 'wild'];
const everything = Object.fromEntries(
  KINDS.flatMap((kind) => findsOf(kind).flatMap(({ after }) => (after ? [[after, 1]] : []))),
);
const plan = (counts: object, worth: number, seed = 1, stock = new Stock({ hasChest: true })) =>
  planErrands(
    { stock, quests: new Quests({ counts, done: [], pinned: 'flint' }), land: 'home', worth },
    new Rng(seed),
  );
const firstOf = ({ goods }: Errand) => entries(goods)[0]![0];
const seeds = Array.from({ length: 60 }, (_, i) => i + 1);

describe('what a helper can fetch', () => {
  it('is one errand for each way, with up to three kinds and a different first one', () => {
    for (const seed of seeds) {
      const errands = plan(everything, 120, seed);
      expect(errands.map(({ way }) => way)).toEqual(WAY_IDS);
      const firsts = errands.map(firstOf);
      expect(new Set(firsts).size).toBe(3);
      for (const { goods } of errands) {
        expect(entries(goods).length).toBeLessThanOrEqual(ERRAND.kinds);
        for (const [, n] of entries(goods)) expect(n).toBeGreaterThan(0);
      }
    }
  });
  it('is only what the player has had before', () => {
    for (const seed of seeds) {
      const seen = new Set<GoodId>(
        plan({ stone: 1, bar: 1 }, 60, seed).flatMap(({ goods }) => entries(goods).map(([g]) => g)),
      );
      for (const good of seen) expect(['wood', 'stone', 'ore']).toContain(good);
    }
    expect(plan({}, 40).map(({ goods }) => Object.keys(goods))).toEqual([['wood'], ['wood'], ['wood']]);
  });
  it('is worth about the same on every card, and more with every level', () => {
    const stock = new Stock({ hasChest: true, upgrades: { wood: 2, stone: 2, ore: 2 } });
    for (const worth of [50, 120])
      for (const seed of seeds)
        for (const { goods } of plan(everything, worth, seed, stock)) {
          const worthOfThose = (least: number) =>
            entries(goods).reduce((sum, [good, n]) => sum + (n < least ? 0 : n * effortOf(good)), 0);
          expect(worthOfThose(1)).toBeGreaterThan(worth * 0.6);
          // One of something rare may come on top.
          expect(worthOfThose(2)).toBeLessThan(worth * 1.3);
        }
    const levels = [0, 20, 60, 150, 300].map((n) => haulWorth(n, 1));
    expect(levels).toEqual([...new Set(levels)].sort((a, b) => a - b));
    expect(haulWorth(100, 20)).toBeGreaterThan(haulWorth(100, 1));
    expect(haulWorth(9999, 1)).toBe(ERRAND.worth.most);
  });
  it('holds little of what is hard to get, and more of it later', () => {
    const big = new Stock({ hasChest: true, upgrades: { wood: 4, stone: 4, ore: 4, fish: 4, milk: 4 } });
    const mostOf = (good: GoodId, worth: number) =>
      Math.max(
        ...Array.from({ length: 300 }, (_, i) => plan(everything, worth, i + 1, big)).flatMap((errands) =>
          errands.map(({ goods }) => goods[good] ?? 0),
        ),
      );
    expect([24, 120, 340].map((worth) => mostOf('fish', worth))).toEqual([1, 3, 8]);
    expect([24, 120, 340].map((worth) => mostOf('milk', worth))).toEqual([1, 2, 4]);
    for (const { good } of findsOf('wild'))
      expect(effortOf(good), good).toBeGreaterThanOrEqual(2 * worthOf(good));
  });
  it('fits in the chest, and is rather something that is not full', () => {
    const stock = new Stock({ hasChest: true });
    for (const seed of seeds)
      for (const { goods } of plan(everything, 340, seed, stock))
        for (const [good, n] of entries(goods))
          expect(n).toBeLessThanOrEqual(stock.limit(good, 'home') * ERRAND.ofStorage);
    const mains = (chest: object) =>
      seeds.filter(
        (seed) => firstOf(plan({ oak: 1 }, 20, seed, new Stock({ hasChest: true, chest }))[0]!) === 'wood',
      ).length;
    expect(mains({ wood: 20 })).toBeLessThan(mains({ oak: 20 }) - 10);
  });
});
