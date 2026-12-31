import { describe, expect, it } from 'vitest';
import { BOOST_IDS, CARRY, entries, FOES, JOBS, STATIONS, TWIN_PLACES, WORTH, type Tier } from '../data';
import { Rng } from '../rng';
import {
  addJob,
  queueTime,
  gemsFor,
  makeTwin,
  newQueue,
  runQueue,
  takeBack,
  placesOf,
  runsOf,
} from './workQueue';
import { dutiesWith, helpersWant } from './helpers';
import { levelOf, maxHearts, strikePower, workSpeed, workYield, xpAfter } from './skills';
import { Stock } from './stock';
import { windupAt, kept, isBossWave, newWave, offerBoosts } from './waves';

describe('Stock', () => {
  it('has one limit for everything in the backpack, and small things weigh nothing', () => {
    const stock = new Stock();
    for (let i = 0; i < 15; i++) stock.pick('wood');
    for (let i = 0; i < 15; i++) stock.pick('stone');
    expect([stock.count('wood'), stock.count('stone')]).toEqual([15, CARRY.first - 15]);
    expect([stock.packFull, stock.isFull('ore'), stock.pick('ore')]).toEqual([true, true, false]);
    expect([stock.pick('string'), stock.pick('ember')]).toEqual([true, true]);
    expect(stock.missing({ wood: 18, stone: 1 })).toEqual({ wood: 3 });
  });

  it('keeps the chests of every island apart, and a boat carries goods between them', () => {
    const stock = new Stock({ hasChest: true, chest: { wood: 20, stone: 5 } });
    stock.holdSize = 12;
    stock.byBoat = true;
    expect([stock.load('wood', 50, 'chest'), stock.inHold, stock.holdFree]).toEqual([12, 12, 0]);
    expect(stock.count('wood')).toBe(20);

    stock.land = 'golden';
    expect([stock.count('wood'), stock.count('stone'), stock.hasChest]).toEqual([12, 0, false]);
    stock.setChest('golden', true);
    expect(stock.unload('wood', Infinity, 'chest')).toBe(12);
    expect(stock.stored('wood', 'golden')).toBe(12);
    stock.land = 'home';
    expect([stock.count('wood'), stock.everywhere('wood')]).toEqual([8, 20]);
    expect(new Stock(stock.save()).everywhere('wood')).toBe(20);
  });
  it('leaves bait with the player, on every shore', () => {
    const stock = new Stock({ hasChest: true, pack: { worm: 3 } });
    stock.holdSize = 9;
    expect([stock.stow(), stock.stowAboard(), stock.inPack]).toEqual([null, null, 0]);
    stock.land = 'golden';
    expect(stock.count('worm')).toBe(3);
  });
  it('pays with what is on board last, and moves the backpack there piece by piece', () => {
    const stock = new Stock({ hasChest: true, pack: { wood: 3, string: 1 }, chest: { wood: 4 } });
    stock.holdSize = 2;
    stock.byBoat = true;
    expect([stock.stowAboard(), stock.stowAboard(), stock.stowAboard()]).toEqual(['wood', 'wood', null]);
    expect(stock.pay({ wood: 6 })).toBe(true);
    expect([stock.pack.wood, stock.chest.wood, stock.hold.wood]).toEqual([0, 0, 1]);
    stock.byBoat = false;
    expect(stock.count('wood')).toBe(0);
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
  /** The XP of someone who just got to a level. */
  const xpOf = (level: number) => {
    let xp = 0;
    for (let l = 1; l < level; l++) xp += xpAfter(l);
    return xp;
  };
  it('needs 20% more XP for each of the first levels, and 10% more after that', () => {
    expect(levelOf(0)).toEqual({ level: 1, progress: 0 });
    expect(levelOf(50).level).toBe(2);
    expect(levelOf(109).level).toBe(2);
    expect(levelOf(110).level).toBe(3);
    expect(xpAfter(9) / xpAfter(8)).toBeCloseTo(1.2, 1);
    expect(xpAfter(30) / xpAfter(29)).toBeCloseTo(1.1, 2);
  });
  it('makes work faster up to level 11, and gives more wood and ore after that', () => {
    const at = (level: number) => [workSpeed(xpOf(level)), workYield(xpOf(level))];
    expect(at(1)).toEqual([1, 1]);
    expect(at(6)).toEqual([1.125, 1]);
    expect(at(11)).toEqual([1.25, 1]);
    expect(at(26)).toEqual([1.25, 1.3]);
  });
  it('gives hearts for combat and for armour', () => {
    expect(maxHearts(0, 0)).toBe(5);
    expect(maxHearts(0, 2)).toBe(7);
    expect(maxHearts(1e6, 2)).toBe(11);
    for (const tier of [2, 3, 4, 5, 6] as const)
      expect(strikePower(0, tier)).toBeGreaterThan(strikePower(0, (tier - 1) as Tier));
  });
});

describe('a clockwork chest', () => {
  it('holds half as much again, for the same price of an upgrade, and parts never fill it', () => {
    const stock = new Stock({ hasChest: true, chest: { wood: 20, ember: 99 } });
    stock.great = true;
    expect(stock.limit('wood')).toBe(30);
    expect(stock.nextUpgrade('wood')).toEqual({ cost: { wood: 20 }, gems: 5, limit: 60 });
    expect([stock.isFull('ember'), stock.pick('ember'), stock.nextUpgrade('ember')]).toEqual([
      false,
      true,
      null,
    ]);
  });
});

describe('a queue', () => {
  const PLACES = STATIONS.furnace.places;
  it('takes one bar after the other, in the order that the player chose', () => {
    const stock = new Stock({ hasChest: true, chest: { ore: 10, tin: 2, wood: 9, iron: 20 } });
    const furnace = newQueue();
    expect(addJob(furnace, 'ore', PLACES, stock)).toBe(true);
    expect(addJob(furnace, 'tin', PLACES, stock)).toBe(true);
    // There is no tin left, and nothing else is taken.
    expect(addJob(furnace, 'tin', PLACES, stock)).toBe(false);
    expect([stock.count('ore'), stock.count('wood')]).toEqual([3, 7]);
    for (let i = 0; i < 4; i++) expect(addJob(furnace, 'iron', PLACES, stock)).toBe(true);
    expect(stock.has({ iron: 4, wood: 1 })).toBe(true);
    expect(addJob(furnace, 'iron', PLACES, stock)).toBe(false);
    expect(furnace.queue).toEqual(['ore', 'tin', 'iron', 'iron', 'iron', 'iron']);
    expect(stock.count('iron')).toBe(4);
  });
  it('gives back the last bar, also one that melts already', () => {
    const stock = new Stock({ hasChest: true, chest: { ore: 9, wood: 4, iron: 4 } });
    const furnace = newQueue();
    expect(takeBack(furnace)).toBeNull();
    addJob(furnace, 'ore', PLACES, stock);
    addJob(furnace, 'iron', PLACES, stock);
    runQueue(furnace, 3);
    expect(takeBack(furnace)).toBe('iron');
    expect(furnace).toEqual({ queue: ['ore'], left: 57, out: [] });
    expect(takeBack(furnace)).toBe('ore');
    expect(furnace).toEqual(newQueue());

    makeTwin(furnace);
    addJob(furnace, 'ore', PLACES, stock);
    addJob(furnace, 'ore', PLACES, stock);
    expect(takeBack(furnace)).toBe('ore');
    expect(queueTime(furnace)).toBe(60);
    expect(runQueue(furnace, 60)).toEqual(['ore']);
  });
  it('works through its queue, and keeps bars without room', () => {
    const stock = new Stock({ hasChest: true, chest: { ore: 4, wood: 3, iron: 4 } });
    const furnace = newQueue();
    addJob(furnace, 'iron', PLACES, stock);
    addJob(furnace, 'ore', PLACES, stock);
    expect(queueTime(furnace)).toBe(300);
    expect(gemsFor(queueTime(furnace))).toBe(10);
    expect(runQueue(furnace, 250)).toEqual(['iron']);
    expect(queueTime(furnace)).toBeCloseTo(50);
    expect(runQueue(furnace, Infinity)).toEqual(['ore']);
    expect(furnace).toEqual({ queue: [], left: 0, out: ['ironbar', 'bar'] });
  });
  it('skips more with every gem the longer it takes', () => {
    expect([0, 1, 60, 61, 240, 600, 720, 3600].map(gemsFor)).toEqual([0, 1, 6, 7, 9, 15, 16, 40]);
  });
  it('makes nothing that is worth less than what goes into it', () => {
    for (const { gives, needs } of Object.values(JOBS)) {
      const material = entries(needs).reduce((sum, [good, n]) => sum + WORTH[good]! * n, 0);
      expect(WORTH[gives], gives).toBeGreaterThanOrEqual(material);
    }
  });
  it('melts two at a time in a twin furnace, and goes on with what was in the old one', () => {
    const stock = new Stock({ hasChest: true, chest: { ore: 40, wood: 20 } });
    const furnace = newQueue();
    for (let i = 0; i < 3; i++) addJob(furnace, 'ore', PLACES, stock);
    runQueue(furnace, 5);
    makeTwin(furnace);
    // Lanes: 55 + 60 for the third, and 60 for the second.
    expect(queueTime(furnace)).toBe(115);
    expect(runQueue(furnace, 55)).toEqual(['ore']);
    expect(runQueue(furnace, 5)).toEqual(['ore']);
    expect(runQueue(furnace, 54.9)).toEqual([]);
    expect(runQueue(furnace, 0.2)).toEqual(['ore']);
    for (let i = 0; i < 7; i++)
      expect(addJob(furnace, 'ore', placesOf(furnace, 'furnace', 0), stock)).toBe(true);
    expect(queueTime(furnace)).toBe(240);
    let steps = 0;
    while (furnace.queue.length) {
      runQueue(furnace, 0.1);
      steps += 1;
    }
    expect(steps / 10).toBeCloseTo(240, 0);
    // In one go it is the same as step by step.
    furnace.queue = ['iron', 'ore', 'ore', 'iron'];
    furnace.left = 240;
    furnace.twin!.left = 60;
    expect(queueTime(furnace)).toBe(360);
    expect(runQueue(furnace, Infinity)).toEqual(['ore', 'ore', 'iron', 'iron']);
  });
  it('gets longer with every upgrade, and a twin furnace holds more on top', () => {
    const furnace = newQueue();
    const { places, upgrades } = STATIONS.furnace;
    const sizes = [0, 1, 2, 3, 4].map((level) => placesOf(furnace, 'furnace', level));
    expect(sizes).toEqual([places, ...upgrades.map((upgrade) => upgrade.places)]);
    expect([...sizes].sort((a, b) => a - b)).toEqual(sizes);
    makeTwin(furnace);
    expect(placesOf(furnace, 'furnace', 0)).toBe(places + TWIN_PLACES);
  });
  it('shows equal jobs that follow each other together', () => {
    expect(runsOf(['ore', 'ore', 'iron', 'ore'])).toEqual([
      { job: 'ore', n: 2 },
      { job: 'iron', n: 1 },
      { job: 'ore', n: 1 },
    ]);
    expect(runsOf([])).toEqual([]);
  });
});

describe('waves', () => {
  it('always brings gems, and a captain every five waves', () => {
    const rng = new Rng(1);
    for (let n = 1; n < 30; n++) {
      const wave = newWave(n, rng, 'grumm');
      expect(wave.filter((f) => f.gem).length).toBeGreaterThanOrEqual(1);
      expect(wave[0]!.kind === 'boss').toBe(isBossWave(n));
      expect(windupAt(FOES.minion.windup, n)).toBeGreaterThan(0.4);
    }
  });
  it('offers three different boosts and no single-use boost twice', () => {
    const rng = new Rng(2);
    for (let i = 0; i < 50; i++) {
      const offer = offerBoosts(rng, ['wave', 'reach', 'calm'], 1);
      expect(new Set(offer).size).toBe(3);
      expect(offer).not.toContain('wave');
      for (const id of offer) expect(BOOST_IDS).toContain(id);
    }
  });
  it('costs half of everything to be overwhelmed', () => {
    expect([kept(7, true), kept(7, false), kept(0, false)]).toEqual([7, 4, 0]);
  });
});

it('helpers rest without a chest and when there is plenty of wood', () => {
  expect(helpersWant(new Stock(), 'wood')).toBe(0);
  const stock = new Stock({ hasChest: true, chest: { stone: 20, wood: 10 } });
  expect([helpersWant(stock, 'wood'), helpersWant(stock, 'stone'), helpersWant(stock, 'ore')]).toEqual([
    6, 0, 16,
  ]);
  expect(dutiesWith('ore', ['stone', 'wood'])).toEqual(['ore', 'stone', 'wood', 'tin', 'iron']);
});
