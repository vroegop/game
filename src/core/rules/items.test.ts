import { describe, expect, it } from 'vitest';
import {
  ARMOUR_SLOTS,
  forgedFor,
  GEAR_BAG,
  ITEM_IDS,
  itemInfo,
  itemOf,
  JEWEL_IDS,
  METALS,
  NAILS,
  SLOT_IDS,
  suitOf,
  TIER,
  TIERS,
  total,
  type ItemId,
  type NailBarId,
} from '../data';
import { heartsOf, Items, newItems, wearing } from './items';

const itemsWith = (...bag: ItemId[]) => new Items({ ...newItems(), bag: bag.map((id) => ({ id })) });
const barsIn = (id: ItemId) => Object.values(itemInfo(id).forge!.cost)[0]!;

describe('what can be forged', () => {
  it('is something for every part of the body from every metal, and jewelry from gold', () => {
    expect(METALS.map((tier) => TIERS[tier])).toEqual(TIERS.slice(2));
    for (const slot of ARMOUR_SLOTS) expect(forgedFor(slot).map(({ tier }) => tier)).toEqual(METALS);
    for (const id of JEWEL_IDS) expect(itemInfo(id).forge!.cost.goldbar).toBeGreaterThan(0);
    for (const id of ITEM_IDS) {
      const { slot, tier, perk } = itemInfo(id);
      expect(SLOT_IDS).toContain(slot);
      if (!perk) expect(itemOf(slot, tier)?.id).toBe(id);
    }
  });
  it('takes 25 bars for a suit of iron, three to eight for each piece, and less for copper and bronze', () => {
    const suit = (tier: (typeof METALS)[number]) => suitOf(tier).reduce((sum, id) => sum + barsIn(id), 0);
    expect(suit(TIER.iron)).toBe(25);
    for (const id of suitOf(TIER.iron)) {
      expect(barsIn(id)).toBeGreaterThanOrEqual(3);
      expect(barsIn(id)).toBeLessThanOrEqual(8);
    }
    const all = METALS.map(suit);
    expect(all).toEqual([...all].sort((a, b) => a - b));
    expect(suit(TIER.copper)).toBeLessThan(suit(TIER.bronze));
  });
  it('opens piece by piece, and the whole suit no later than armour did before', () => {
    const levels = (tier: (typeof METALS)[number]) =>
      suitOf(tier).map((id) => itemInfo(id).forge!.needs[0]!.level);
    expect(levels(TIER.copper)).toEqual([4, 6, 2, 5, 3]);
    expect(Math.max(...levels(TIER.iron))).toBe(25);
    expect(Math.max(...levels(TIER.starmetal))).toBe(65);
  });
  it('never teaches more than nails do, or nobody would make those', () => {
    for (const id of ITEM_IDS) {
      const { forge, slot } = itemInfo(id);
      const [bar, n] = Object.entries(forge?.cost ?? {})[0] ?? [];
      const nails = NAILS[bar as NailBarId];
      if (forge && nails && slot !== 'rod') expect(forge.xp / n!, id).toBeLessThan(nails.xp);
    }
  });
  it('sells for less than its material is worth, and never for nothing', () => {
    for (const id of ITEM_IDS) {
      const { worth, forge } = itemInfo(id);
      expect(worth).toBeGreaterThan(0);
      if (forge) expect(worth).toBeGreaterThan(total(forge.cost) * 0.8);
    }
    expect(itemInfo('pick4').worth).toBeGreaterThan(itemInfo('pick3').worth);
  });
  it('gives one heart more with every metal, and hits harder', () => {
    const suits = METALS.map((suit) => new Items(wearing({ suit })));
    expect(suits.map(({ hearts }) => hearts)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    suits.reduce((worse, better) => {
      expect(better.power).toBeGreaterThan(worse.power);
      expect(better.pace).toBeGreaterThan(worse.pace);
      return better;
    });
    expect(heartsOf(0)).toBe(0);
  });
});

describe('items', () => {
  it('are put on when they are better, and what was worn goes in the bag', () => {
    const items = new Items(wearing({ helmet: 2, pick: 1 }));
    expect(items.receive({ id: 'helmet4' })).toBe('worn');
    expect(items.receive({ id: 'helmet3' })).toBe('bag');
    expect(items.bag).toEqual([{ id: 'helmet2' }, { id: 'helmet3' }]);
    // Nobody keeps a flint.
    expect(items.receive({ id: 'pick2' })).toBe('worn');
    expect(items.bag).toHaveLength(2);
    expect(items.gear.pick).toBe(2);
  });
  it('can be had more than once', () => {
    const items = new Items(wearing({ sword: 4 }));
    for (let i = 0; i < 3; i++) expect(items.receive({ id: 'sword4' })).toBe('bag');
    expect(items.count('sword4')).toBe(4);
    expect(new Items(items.save()).save()).toEqual(items.save());
  });
  it('trade places with what is worn, and tools are never put down', () => {
    const items = new Items({ ...wearing({ axe: 5, boots: 4 }), bag: [{ id: 'axe2' }, { id: 'boots2' }] });
    expect(items.wear(0)).toBe(true);
    expect(items.gear.axe).toBe(2);
    expect(items.bag[0]).toEqual({ id: 'axe5' });
    expect(items.takeOff('axe')).toBe(false);
    expect(items.takeOff('boots')).toBe(true);
    expect(items.takeOff('boots')).toBe(false);
    expect(items.worn.boots).toBeUndefined();
  });
  it('have no room in a full bag, except for what is put on in an empty place', () => {
    const items = itemsWith(...Array<ItemId>(GEAR_BAG).fill('axe2'));
    expect(items.hasRoomFor('helmet2')).toBe(true);
    items.receive({ id: 'helmet2' });
    expect(items.hasRoomFor('helmet3')).toBe(false);
    expect(items.takeOff('helmet')).toBe(false);
    expect(items.stowAll()).toBe(GEAR_BAG);
    expect(items.bag).toEqual([]);
    expect(items.move('chest', 0)).toBe(true);
    expect([items.bag.length, items.chest.length]).toEqual([1, GEAR_BAG - 1]);
  });
  it('make a suit only of one metal', () => {
    const items = new Items(wearing({ suit: 4 }));
    const { power } = items;
    expect(items.suit).toBe(4);
    items.receive({ id: 'helmet5' });
    expect(items.suit).toBeNull();
    expect(items.power).toBeLessThan(power);
  });
  it('from jewelry help away from fights', () => {
    const items = itemsWith('minerring', 'forestring', 'carrierchain');
    expect(items.bonus('rocks')).toBe(0);
    items.wear(0);
    expect(items.bonus('rocks')).toBeCloseTo(0.1);
    items.wear(0);
    // One ring at a time.
    expect([items.bonus('rocks'), items.bonus('trees')]).toEqual([0, 0.1]);
    expect(items.bag).toEqual([{ id: 'minerring' }, { id: 'carrierchain' }]);
  });
  it('go on a stand as a whole suit, and come back from it', () => {
    const items = new Items(newItems());
    items.chest.push(
      ...suitOf(4)
        .slice(1)
        .map((id) => ({ id })),
    );
    expect(items.suits).toEqual([]);
    expect(items.takeSuit(4)).toBeNull();
    items.chest.push({ id: 'helmet4' }, { id: 'helmet4' });
    expect(items.suits).toEqual([4]);
    const suit = items.takeSuit(4)!;
    expect(suit.map(({ id }) => id)).toEqual(suitOf(4));
    expect(items.chest).toEqual([{ id: 'helmet4' }]);
    items.returnSuit(suit);
    expect(items.chest).toHaveLength(6);
  });
});
