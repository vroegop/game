import { describe, expect, it } from 'vitest';
import { ANVIL, PIECES, SECOND_FURNACE, STATIONS, STORAGE, type Goods } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { Rng } from '../rng';
import { snap } from '../rules/grid';
import { wearing } from '../rules/items';
import { queueTime } from '../rules/workQueue';
import { homeLayout } from './layout';
import { hammer } from './testPilot';

const empty = () => ({ queue: [], left: 0, out: [] });
const RICH: Goods = {
  stone: 300,
  bar: 100,
  bronzebar: 100,
  ironbar: 100,
  steelbar: 100,
  crystal: 100,
  ember: 8,
};

const HOUSE = [
  ['wall', -3, -4, 0],
  ['wall', -1, -4, 0],
  ['wall', -3, 0, 0],
  ['door', -1, 0, 0],
  ['wall', -4, -3, 1],
  ['wall', -4, -1, 1],
  ['wall', 0, -3, 1],
  ['wall', 0, -1, 1],
] as const;

/** A player with a house, a chest and some furnaces. */
function start(chest: Goods = RICH, furnaces = 1, change: (s: GameState) => void = () => undefined) {
  const state = newGame();
  state.player.quests = { counts: {}, done: ['flint', 'tree', 'pick', 'stone', 'sleep'], pinned: 'smelt' };
  state.player.items = wearing({ axe: 1, pick: 1 });
  Object.assign(state.player.stock, { hasChest: true, chest });
  state.home.pieces = [
    ...HOUSE.map(([id, x, z, turn]) => ({ id, ...snap('edge', x, z, turn) })),
    { id: 'bed', ...snap('thing', -3, -3, 0), owner: 0 },
    { id: 'chest', ...snap('thing', -5, 3, 0) },
  ];
  for (let i = 0; i < furnaces; i++)
    state.home.pieces.push({ id: 'furnace', ...snap('thing', 1 + i * 4, 1, 0), furnace: empty() });
  change(state);
  const game = new Game(state, new Rng(1), new Emitter<GameEvents>());
  const { home, player } = game;
  home.playing = true;
  for (const plant of [...home.plants.list])
    if (Math.abs(plant.x) < 14 && Math.abs(plant.z) < 14) home.plants.remove(plant);
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 60) game.step(1 / 60);
  };
  const stand = () => {
    home.hero.place({ x: 1, z: 2.6 });
    run(0.5);
  };
  const build = (id: 'furnace' | 'greatfurnace', x: number, z = 1) => home.build(id, snap('thing', x, z, 0));
  return { game, home, player, run, stand, build };
}

describe('a furnace while the player rests', () => {
  /** How much sooner its bars are done than by waiting just as long. */
  const skipped = (rest: 'sleep' | 'restByFire') => {
    const { home, run, stand } = start({ ...RICH, ore: 100, wood: 100 });
    stand();
    while (home.works.enlarge());
    while (home.works.add('ore'));
    const { work } = home.works.list[0]!;
    const before = queueTime(work);
    let waited = 0;
    home.night[rest]();
    for (; home.night.now; waited += 1 / 60) run(1 / 60);
    return before - queueTime(work) - waited;
  };
  it('moves on ten minutes in a night, and one in a short rest', () => {
    expect(skipped('sleep')).toBeCloseTo(600, 0);
    expect(skipped('restByFire')).toBeCloseTo(60, 0);
  });
});

describe('a larger furnace', () => {
  it('takes more bars at a time after every upgrade, and tells when it is the last', () => {
    const { home, player, stand } = start({ ...RICH, ore: 100, wood: 100 });
    const grown: [number, boolean][] = [];
    home.events.on('stationGrown', ({ places, isLargest }) => grown.push([places, isLargest]));
    stand();
    for (let i = 0; i < 6; i++) expect(home.works.add('ore')).toBe(true);
    expect(home.works.add('ore')).toBe(false);
    const { bar } = RICH;
    expect(home.works.enlarge()).toBe(true);
    expect(player.stock.count('bar')).toBe(bar! - STATIONS.furnace.upgrades[0].cost.bar);
    expect(home.works.add('ore')).toBe(true);
    while (home.works.enlarge());
    expect(grown).toEqual(STATIONS.furnace.upgrades.map(({ places }, i) => [places, i === 3]));
    expect(player.quests.did('largerfurnace')).toBeTruthy();
  });
  it('asks for no more than a chest can hold', () => {
    const most = STORAGE.at(-1)!;
    const costs = [...STATIONS.furnace.upgrades, ...STATIONS.mill.upgrades, ...ANVIL.upgrades].map(
      ({ cost }) => cost,
    );
    for (const cost of [...costs, SECOND_FURNACE.cost])
      for (const n of Object.values(cost)) expect(n).toBeLessThanOrEqual(most);
    // The first upgrades fit in a chest that was never upgraded.
    for (const { cost } of [STATIONS.furnace.upgrades[0], ANVIL.upgrades[0]])
      for (const n of Object.values(cost)) expect(n).toBeLessThanOrEqual(STORAGE[0]);
  });
  it('is what the quest leads to', () => {
    const quest = (chest: Goods) =>
      start(chest, 1, (s) => {
        s.player.quests.done.push('smelt', 'forge');
        s.player.quests.pinned = 'largerfurnace';
      });
    expect(quest({ stone: 15 }).home.guide.next().step).toMatchObject({ do: 'get' });
    const { home, stand } = quest({ stone: 15, bar: 5 });
    expect(home.guide.next().step).toEqual({ do: 'bring', to: 'furnace' });
    stand();
    expect(home.guide.next().step).toEqual({ do: 'enlarge' });
  });
});

/** A second campfire with a house of its own, beside the furnace of the first. */
const AWAY = 40;
const secondCamp = (s: GameState): void => {
  s.home.felled = homeLayout().trees.map((_, i) => i);
  s.home.mined = homeLayout().rocks.map((_, i) => i);
  s.home.pieces.push(
    { id: 'campfire', ...snap('thing', AWAY + 1, 1, 0) },
    ...HOUSE.map(([id, x, z, turn]) => ({ id, ...snap('edge', x + AWAY, z, turn) })),
    { id: 'bed', ...snap('thing', AWAY - 3, -3, 0), owner: 0 },
  );
};
const place = (x: number, z = 1) => snap('thing', x, z, 0);

describe('another furnace', () => {
  it('stands at another campfire, and takes steel and crystal after every upgrade of the first', () => {
    const { home, player, stand, build } = start(RICH, 1, secondCamp);
    expect(home.lockOn('furnace')).not.toBe('');
    expect(build('furnace', AWAY + 5)).toBe(false);
    stand();
    while (home.works.enlarge());
    expect(home.lockOn('furnace')).toBe('');
    expect(home.saleOf('furnace')).toBe(SECOND_FURNACE);
    // Not beside the first.
    expect(home.problemWith('furnace', place(5))).toMatch(/One furnace/);
    expect(home.builder.offers('furnace')).toBe(false);
    expect(build('furnace', 5)).toBe(false);
    const { steelbar, crystal } = player.stock.chest;
    expect(build('furnace', AWAY + 5)).toBe(true);
    expect(player.stock.count('steelbar')).toBe(steelbar! - SECOND_FURNACE.cost.steelbar);
    expect(player.stock.count('crystal')).toBe(crystal! - SECOND_FURNACE.cost.crystal);
    expect(home.problemWith('furnace', place(AWAY + 5, 5))).toMatch(/One furnace/);
  });
  it('is where the quest leads to', () => {
    const quest = (change: (s: GameState) => void) =>
      start(RICH, 1, (s) => {
        change(s);
        s.player.quests.done.push('smelt', 'forge', 'crystal');
        s.player.quests.pinned = 'secondfurnace';
        s.home.works.levels.furnace = STATIONS.furnace.upgrades.length;
      }).home;
    const two = quest(secondCamp);
    expect(two.guide.wantedPiece()).toBe('furnace');
    expect(two.guide.next()).toMatchObject({ step: { do: 'goCamp' }, landmark: { at: { x: AWAY + 1 } } });
    two.hero.place({ x: AWAY + 1, z: 3 });
    expect(two.guide.next().step).toEqual({ do: 'build', piece: 'furnace' });
    // With one campfire it starts with another.
    expect(quest(() => undefined).guide.wantedPiece()).toBe('campfire');
  });
  it('is paid once: who takes it down builds it again for the price of the first', () => {
    const { home, build } = start({}, 2, secondCamp);
    expect(home.lockOn('furnace')).not.toBe('');
    expect(home.takePiece(home.pieces.furnaces[1]!)).toBe('');
    expect(home.saleOf('furnace').cost).toEqual(PIECES.furnace.cost);
    expect(build('furnace', AWAY + 5)).toBe(true);
    expect(home.works.furnaces).toBe(2);
  });
  it('cannot be a twin furnace either, which goes over the old one', () => {
    const { home, build } = start();
    expect(home.problemWith('greatfurnace', place(5))).toMatch(/over your old furnace/);
    expect(build('greatfurnace', 5)).toBe(false);
    expect(build('greatfurnace', 1)).toBe(true);
    expect(home.pieces.furnaces).toHaveLength(1);
  });
  it('may stay beside the first in an older home, and move around the fire', () => {
    const { home } = start(RICH, 2, secondCamp);
    const [, second] = home.pieces.furnaces;
    expect(home.problemWith('furnace', place(-1, 5), second)).toBe('');
    expect(home.problemWith('furnace', place(AWAY + 5), second)).toBe('');
  });
});

describe('an anvil', () => {
  const anvil = (chest: Goods = RICH, change: (s: GameState) => void = () => undefined) => {
    const game = start(chest, 1, (s) => {
      s.home.pieces.push({ id: 'anvil', ...place(5) });
      change(s);
    });
    const { home } = game;
    home.hero.place({ x: 5, z: 2.6 });
    game.run(0.5);
    const saved: number[] = [];
    home.events.on('barsSaved', ({ n }) => saved.push(n));
    return { ...game, saved };
  };
  it('stands once at every campfire', () => {
    const { home } = anvil(RICH, secondCamp);
    expect(home.problemWith('anvil', place(-1, 3))).toMatch(/One anvil/);
    expect(home.problemWith('anvil', place(-1, 3), home.pieces.nearest('anvil', home.hero.position))).toBe(
      '',
    );
    expect(home.problemWith('anvil', place(AWAY + 5))).toBe('');
  });
  it('saves more bars after every upgrade', () => {
    const { home, player, saved } = anvil({ ...RICH, oak: 100, willow: 100, amberwood: 100 });
    const { works } = home;
    works.saveBars({ bar: 1000 }, home.hero.position);
    expect(saved).toEqual([]);
    const shares: number[] = [];
    while (works.improveAnvil()) {
      works.saveBars({ stone: 50, bar: 1000 }, home.hero.position);
      shares.push(saved.at(-1)! / 1000);
    }
    expect(shares).toHaveLength(ANVIL.upgrades.length);
    ANVIL.upgrades.forEach(({ saves }, i) => expect(Math.abs(shares[i]! - saves)).toBeLessThan(0.04));
    expect(player.quests.did('betteranvil')).toBeTruthy();
  });
  it('gives saved bars back when something is forged, and with nails', () => {
    const { home, player, saved, run } = anvil({ bar: 100, wood: 100 }, (s) => {
      s.home.works.levels.anvil = ANVIL.upgrades.length;
      s.player.stock.upgrades.bar = STORAGE.length;
    });
    // Sure to save, to see where it happens.
    home.rng.chance = () => true;
    expect(home.smithy.forge('axe2')).toBe(true);
    hammer(home, run);
    expect(player.gear.axe).toBe(2);
    expect(player.stock.count('bar')).toBe(100);
    expect(saved).toHaveLength(1);
    home.rng.chance = () => saved.length < 3;
    home.smithy.forgeNails('bar');
    run(8);
    expect(saved.slice(1)).toEqual([1, 1]);
  });
  it('is what the quest leads to', () => {
    const { home } = anvil({ stone: 15, bar: 8 }, (s) => {
      s.player.quests.done.push('smelt', 'forge');
      s.player.quests.pinned = 'betteranvil';
    });
    expect(home.guide.next()).toMatchObject({ step: { do: 'improve' }, landmark: { type: 'piece' } });
  });
});

describe('what goes into the furnace with the ore', () => {
  const smelter = (xp: number, chest: Goods) => {
    const at = start({ ore: 90, wood: 90, ...chest }, 1, ({ player }) => {
      player.xp.smelting = xp;
    });
    return { ...at, furnace: () => at.home.works.list[0]!.work };
  };
  it('opens with smelting', () => {
    expect(smelter(0, {}).home.works.knownFluxes).toEqual([]);
    expect(smelter(1e7, {}).home.works.knownFluxes).toEqual(['charcoal', 'sand']);
  });
  it('is one thing at a time, until the best smelters use both', () => {
    const { home, game } = smelter(1e7, {});
    home.works.toggleFlux('charcoal');
    home.works.toggleFlux('sand');
    expect(home.works.save().fluxes).toEqual(['charcoal', 'sand']);
    game.player.xp.smelting = 20000;
    const other = smelter(20000, {}).home.works;
    other.toggleFlux('charcoal');
    other.toggleFlux('sand');
    expect(other.save().fluxes).toEqual(['sand']);
  });
  it('makes a bar faster with charcoal, uses it up, and gives it back with the bar', () => {
    const { home, player, furnace, stand } = smelter(3000, { charcoal: 2 });
    stand();
    const slow = home.works.timeFor('ore');
    home.works.toggleFlux('charcoal');
    expect(home.works.timeFor('ore')).toBeLessThan(slow);
    home.works.add('ore');
    expect(player.stock.count('charcoal')).toBe(1);
    expect(queueTime(furnace())).toBeCloseTo(home.works.timeFor('ore'), 0);
    home.works.takeBack();
    expect(player.stock.count('charcoal')).toBe(2);
  });
  it('goes on without it when there is none left', () => {
    const { home, furnace, stand } = smelter(3000, { charcoal: 0 });
    stand();
    home.works.toggleFlux('charcoal');
    home.works.add('ore');
    expect(furnace().queue).toHaveLength(1);
  });
});
