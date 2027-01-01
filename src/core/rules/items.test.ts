import { describe, expect, it } from 'vitest';
import {
  ARMOUR_SLOTS,
  forgedFor,
  GEAR_BAG,
  ITEM_IDS,
  isJewelSlot,
  itemInfo,
  itemOf,
  JEWEL_IDS,
  METALS,
  NAILS,
  SLOT_IDS,
  suitInfo,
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
  it('is something for every part of the body from every metal, and jewelry with a use from gold', () => {
    expect(METALS.map((tier) => TIERS[tier])).toEqual(TIERS.slice(2));
    for (const slot of ARMOUR_SLOTS) expect(forgedFor(slot).map(({ tier }) => tier)).toEqual(METALS);
    for (const id of JEWEL_IDS) expect('goldbar' in itemInfo(id).forge!.cost).toBe(!!itemInfo(id).perk);
    for (const id of ITEM_IDS) {
      const { slot, tier, perk, make } = itemInfo(id);
      expect(SLOT_IDS).toContain(slot);
      if (!perk && !isJewelSlot(slot) && (!make || make === 'metal')) expect(itemOf(slot, tier)?.id).toBe(id);
    }
  });
  it('takes 25 bars for a suit of iron, three to eight for each piece, and less for copper and bronze', () => {
    const suit = (tier: (typeof METALS)[number]) =>
      suitInfo(`metal${tier}`).items.reduce((sum, id) => sum + barsIn(id), 0);
    expect(suit(TIER.iron)).toBe(25);
    for (const id of suitInfo('metal4').items) {
      expect(barsIn(id)).toBeGreaterThanOrEqual(3);
      expect(barsIn(id)).toBeLessThanOrEqual(8);
    }
    const all = METALS.map(suit);
    expect(all).toEqual([...all].sort((a, b) => a - b));
    expect(suit(TIER.copper)).toBeLessThan(suit(TIER.bronze));
  });
  it('opens piece by piece, and the whole suit no later than armour did before', () => {
    const levels = (tier: (typeof METALS)[number]) =>
      suitInfo(`metal${tier}`).items.map((id) => itemInfo(id).forge!.needs[0]!.level);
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
  it('sells for less than its material is worth, and never for nothing when it cost something', () => {
    for (const id of ITEM_IDS) {
      const { worth, forge } = itemInfo(id);
      if (forge && !total(forge.cost)) continue;
      expect(worth).toBeGreaterThan(0);
      if (forge) expect(worth).toBeGreaterThan(total(forge.cost) * 0.8);
    }
    expect(itemInfo('pick4').worth).toBeGreaterThan(itemInfo('pick3').worth);
  });
  it('gives one heart more with every metal, and hits harder', () => {
    const suits = METALS.map((suit) => new Items(wearing({ suit })));
    expect(suits.map(({ hearts }) => hearts)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    suits.reduce((worse, better) => {
      expect(better.powerOf('sword')).toBeGreaterThan(worse.powerOf('sword'));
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
    const power = items.powerOf('sword');
    expect(items.suit?.id).toBe('metal4');
    items.receive({ id: 'helmet5' });
    expect(items.suit).toBeNull();
    expect(items.powerOf('sword')).toBeLessThan(power);
  });
  it('of leather are for the bow, and never take the place of metal by themselves', () => {
    const items = new Items(wearing({ suit: 2, bow: 2 }));
    expect(items.powerOf('bow')).toBe(1);
    expect(items.draw).toBeCloseTo(0.8);
    expect(items.receive({ id: 'leatherplate8' })).toBe('bag');
    expect(items.hasLike('plate3')).toBe(false);
    const archer = itemsWith(...suitInfo('leather4').items);
    for (let i = 0; i < 5; i++) archer.wear(0);
    expect(archer.suit?.id).toBe('leather4');
    expect(archer.draw).toBe(1);
    expect(archer.powerOf('sword')).toBe(1);
    expect(archer.powerOf('bow')).toBeCloseTo(1.22);
    const knight = new Items(wearing({ suit: 4 }));
    expect(archer.pace).toBeGreaterThan(knight.pace);
    expect(archer.hearts).toBeLessThan(knight.hearts);
    expect(archer.receive({ id: 'leatherplate5' })).toBe('worn');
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
      ...suitInfo('metal4')
        .items.slice(1)
        .map((id) => ({ id })),
    );
    expect(items.suits).toEqual([]);
    expect(items.takeSuit('metal4')).toBeNull();
    items.chest.push({ id: 'helmet4' }, { id: 'helmet4' });
    expect(items.suits).toEqual(['metal4']);
    const suit = items.takeSuit('metal4')!;
    expect(suit.map(({ id }) => id)).toEqual(suitInfo('metal4').items);
    expect(items.chest).toEqual([{ id: 'helmet4' }]);
    items.returnSuit(suit);
    expect(items.chest).toHaveLength(6);
  });
});

describe('choosing what to wear', () => {
  it('shows what something would change, and changes nothing', () => {
    const items = new Items({ ...wearing({ suit: TIER.iron }), bag: [{ id: 'plate5' }] });
    const other = items.tryOn({ id: 'plate5' });
    expect(other.sum('armour')).toBeGreaterThan(items.sum('armour'));
    // One piece of steel breaks up the suit of iron.
    expect([items.suit?.id, other.suit]).toEqual(['metal4', null]);
    expect(items.worn.plate).toEqual({ id: 'plate4' });
  });
  it('lists what the bag has for a slot, the best first', () => {
    const items = itemsWith('plate2', 'boots3', 'plate5', 'leatherplate4');
    expect(items.bagFor('plate').map((i) => items.bag[i]!.id)).toEqual(['plate5', 'leatherplate4', 'plate2']);
    expect(items.bagFor('ring')).toEqual([]);
  });
  it('dresses for another way to fight in one go, and never in something worse', () => {
    const bag: ItemId[] = ['leatherhelmet2', 'leatherhelmet4', 'leatherboots4', 'boots3', 'leatherplate2'];
    const items = new Items({ ...wearing({ suit: TIER.iron }), bag: bag.map((id) => ({ id })) });
    expect(items.dress('metal')).toEqual([]);
    expect(items.dress('leather')).toEqual(['leatherhelmet4', 'leatherplate2', 'leatherboots4']);
    expect(items.worn.legs).toEqual({ id: 'legs4' });
    expect(items.bag).toHaveLength(bag.length);
    expect(items.dress('metal')).toEqual(['helmet4', 'plate4', 'boots4']);
  });
  it('knows which suit is closest', () => {
    expect(new Items(newItems()).nearestSuit).toBeNull();
    const items = new Items(wearing({ suit: TIER.iron, gloves: TIER.copper }));
    expect(items.nearestSuit).toMatchObject({ n: 4, suit: { id: 'metal4' } });
  });
  it('brings a suit from the chest, one of each, as far as the bag has room', () => {
    const chest = [...suitInfo('metal3').items, 'helmet3' as const].map((id) => ({ id }));
    const items = new Items({ ...newItems(), chest });
    expect(items.fetchSuit('metal3')).toBe(5);
    expect(items.chest).toEqual([{ id: 'helmet3' }]);
    const full = new Items({
      ...newItems(),
      chest,
      bag: Array.from({ length: GEAR_BAG - 2 }, () => ({ id: 'boots2' as const })),
    });
    expect(full.fetchSuit('metal3')).toBe(2);
  });
});
