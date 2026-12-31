import { describe, expect, it } from 'vitest';
import { MOST_FURNACES, PIECES, SECOND_FURNACE, STATIONS, STORAGE, type Goods } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { Rng } from '../rng';
import { snap } from '../rules/grid';
import { wearing } from '../rules/items';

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
    const costs = [...STATIONS.furnace.upgrades, ...STATIONS.mill.upgrades].map(({ cost }) => cost);
    for (const cost of [...costs, SECOND_FURNACE.cost])
      for (const n of Object.values(cost)) expect(n).toBeLessThanOrEqual(most);
    // The first upgrades fit in a chest that was never upgraded.
    for (const n of Object.values(STATIONS.furnace.upgrades[0].cost))
      expect(n).toBeLessThanOrEqual(STORAGE[0]);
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

describe('a second furnace', () => {
  it('comes after every upgrade of the first, and takes gold and crystal', () => {
    const { home, player, stand, build } = start();
    expect(home.lockOn('furnace')).not.toBe('');
    expect(build('furnace', 5)).toBe(false);
    stand();
    while (home.works.enlarge());
    expect(home.lockOn('furnace')).toBe('');
    expect(home.saleOf('furnace')).toBe(SECOND_FURNACE);
    const { steelbar, crystal } = player.stock.chest;
    expect(build('furnace', 5)).toBe(true);
    expect(player.stock.count('steelbar')).toBe(steelbar! - SECOND_FURNACE.cost.steelbar);
    expect(player.stock.count('crystal')).toBe(crystal! - SECOND_FURNACE.cost.crystal);
    // That is as many as there can be.
    expect(home.pieces.furnaces).toHaveLength(MOST_FURNACES);
    expect(home.builder.offers('furnace')).toBe(false);
    expect(build('furnace', 9)).toBe(false);
  });
  it('is paid once: who takes it down builds it again for the price of the first', () => {
    const { home, build } = start({}, 2);
    expect(home.lockOn('furnace')).not.toBe('');
    expect(home.takePiece(home.pieces.furnaces[1]!)).toBe('');
    expect(home.saleOf('furnace').cost).toEqual(PIECES.furnace.cost);
    expect(build('furnace', 5)).toBe(true);
    expect(home.works.furnaces).toBe(2);
  });
  it('cannot be a twin furnace either, which goes over the old one', () => {
    const { home, build } = start();
    expect(build('greatfurnace', 5)).toBe(false);
    expect(build('greatfurnace', 1)).toBe(true);
    expect(home.pieces.furnaces).toHaveLength(1);
  });
  it('is still free to move', () => {
    const { home } = start(RICH, 2);
    const [, second] = home.pieces.furnaces;
    expect(home.problemWith('furnace', snap('thing', -1, 5, 0), second)).toBe('');
  });
});
