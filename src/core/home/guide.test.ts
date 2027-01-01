import { describe, expect, it } from 'vitest';
import { GREAT_FIRES, PIECES, type FolkId, type Goods, type PieceId, type QuestId } from '../data';
import { Game, newGame, type GameState } from '../game';
import type { Vec2 } from '../math';
import { Rng } from '../rng';
import { inRoom, snap } from '../rules/grid';
import { PLAYER } from './pieces';
import { wearing } from '../rules/items';

const WALLS: readonly [PieceId, number, number, number][] = [
  ['wall', -3, -4, 0],
  ['wall', -1, -4, 0],
  ['wall', -3, 0, 0],
  ['door', -1, 0, 0],
  ['wall', -4, -3, 1],
  ['wall', -4, -1, 1],
  ['wall', 0, -3, 1],
  ['wall', 0, -1, 1],
];
const FIRST_DAY = ['flint', 'tree', 'pick', 'stone', 'room', 'bed', 'chest', 'sleep'] as const;
const FAR: Vec2 = { x: 40, z: 0 };

/** The morning after the first night, with a house, a bed and a chest. */
function start(chest: Goods, more: PieceId[] = [], change: (state: GameState) => void = () => undefined) {
  const state = newGame();
  state.player.items = wearing({ axe: 1, pick: 1 });
  state.player.quests = { counts: {}, done: [...FIRST_DAY], pinned: 'smelt' };
  state.player.stock = { ...state.player.stock, hasChest: true, chest };
  state.home.pieces = [
    ...WALLS.map(([id, x, z, turn]) => ({ id, ...snap(PIECES[id].kind, x, z, turn) })),
    { id: 'bed', owner: PLAYER, ...snap('thing', -3, -3, 0) },
    ...more.map((id, i) => ({
      id,
      ...snap('thing', 3 + 2 * i, 1, 0),
      ...(id === 'furnace' ? { furnace: { queue: [], left: 0, out: [] } } : {}),
    })),
  ];
  change(state);
  const game = new Game(state, new Rng(1));
  game.home.playing = true;
  const { home, player } = game;
  const at = (place: Vec2) => {
    home.hero.place(home.freeSpot(place));
    return home.guide.next();
  };
  return { game, home, player, at };
}

describe('the way to copper', () => {
  it('points at logs that were left behind, but not across the water', () => {
    const { home, at } = start({ ore: 15 }, ['furnace']);
    const near = { x: FAR.x + 2, z: FAR.z };
    const islet = home.plants.list.find((p) => p.outer)!;
    home.lay('wood', islet);
    expect(at(FAR)).toMatchObject({ landmark: { type: 'plant', plant: { type: 'tree' } } });
    home.lay('wood', near);
    expect(at(FAR)).toMatchObject({ landmark: { type: 'loose', loose: near } });
  });
  it('goes from a furnace to five bars, and names the wood from the start', () => {
    expect(start({}).home.guide.next().step).toEqual({ do: 'get', goods: { stone: 4 } });
    const { home, at } = start({ stone: 4 });
    expect(at(FAR)).toMatchObject({ step: { do: 'goHome' }, landmark: { type: 'camp' } });
    expect(at(home.camps.used[0]!)).toEqual({ step: { do: 'build', piece: 'furnace' }, landmark: null });
    expect(start({}, ['furnace']).home.guide.next().step).toEqual({ do: 'get', goods: { ore: 15, wood: 5 } });
    expect(start({ ore: 15 }, ['furnace']).home.guide.next()).toMatchObject({
      step: { do: 'get', goods: { wood: 5 } },
      landmark: { type: 'plant', plant: { type: 'tree' } },
    });
  });

  it('gathers for all bars first, but uses what is there beside the furnace', () => {
    const { at, game } = start({ ore: 3, wood: 1 }, ['furnace']);
    expect(at(FAR).step).toEqual({ do: 'get', goods: { ore: 12, wood: 4 } });
    expect(at({ x: 3, z: 3 }).step).toEqual({ do: 'bring', to: 'furnace' });
    for (let i = 0; i < 30; i++) game.step(1 / 60);
    // Its menu is open now.
    expect(game.home.guide.next().step).toEqual({ do: 'smelt', bar: 'bar' });
    const { home, at: later } = start({ ore: 15, wood: 5 }, ['furnace']);
    expect(later(FAR)).toMatchObject({ step: { do: 'bring', to: 'furnace' }, landmark: { type: 'piece' } });
    home.pieces.furnaces[0]!.furnace.queue.push('ore', 'ore', 'ore', 'ore', 'ore');
    // The first bars take minutes: first the anvil, and then a walk.
    expect(later(FAR).step).toEqual({ do: 'get', goods: { stone: 4 } });
    expect(home.lockOn('anvil')).toBe('');
    const forged = start({}, ['furnace', 'anvil']);
    forged.home.pieces.furnaces[0]!.furnace.queue.push('ore', 'ore', 'ore', 'ore', 'ore');
    expect(forged.at(FAR)).toMatchObject({ step: { do: 'explore' }, landmark: { type: 'place' } });
  });

  it('counts the bars that are done, and goes on to the anvil', () => {
    const { player, home } = start({ ore: 3, bar: 4 }, ['furnace'], (s) => (s.player.quests.counts.bar = 4));
    expect(home.guide.next().step).toEqual({ do: 'get', goods: { wood: 1 } });
    player.quests.finish('smelt');
    expect(player.quests.pinned).toBe('forge');
    expect(player.quests.learning).toBe(true);
    expect(home.guide.next().step).toEqual({ do: 'get', goods: { stone: 4, wood: 2 } });
    const ready = start({ bar: 5 }, ['furnace', 'anvil']);
    ready.player.quests.finish('smelt');
    expect(ready.home.guide.next()).toMatchObject({
      step: { do: 'forge' },
      landmark: { piece: { id: 'anvil' } },
    });
  });
});

describe('the first house', () => {
  it('sends someone who walked too far back to the fire, instead of offering a new one', () => {
    const { home, at } = start({ wood: 4 }, [], (s) => {
      s.player.quests = { counts: {}, done: FIRST_DAY.slice(0, 4), pinned: 'room' };
      s.home.pieces = [];
    });
    const isLost = ({ x, z }: Vec2) =>
      home.camps.list.every((camp) => Math.hypot(camp.x - x, camp.z - z) > 30);
    const lost = home.plants.trees.find((tree) => !tree.outer && isLost(tree))!;
    expect(at(lost)).toMatchObject({ step: { do: 'goHome' }, landmark: { type: 'camp' } });
    expect(at(home.camps.used[0]!)).toEqual({ step: { do: 'build', piece: 'house' }, landmark: null });
    home.openBuilder();
    expect(home.builder).toMatchObject({ id: 'house', canPlace: true });
  });
});

describe('build mode', () => {
  const firstDay = (done: number, pinned: 'bed' | 'chest') => (s: GameState) => {
    s.player.quests = { counts: {}, done: FIRST_DAY.slice(0, done), pinned };
    if (pinned === 'bed') s.home.pieces = s.home.pieces.filter(({ id }) => id !== 'bed');
  };
  it('starts the bed inside the house, from wherever the player stands', () => {
    for (const place of [
      { x: 4, z: 4 },
      { x: -8, z: 2 },
      { x: -1, z: 2 },
    ]) {
      const { home } = start({ wood: 6 }, [], firstDay(5, 'bed'));
      home.hero.place(home.freeSpot(place));
      home.openBuilder();
      expect(home.builder).toMatchObject({ id: 'bed', canPlace: true });
      expect(inRoom(home.pieces.rooms[0]!, home.builder.spot)).toBe(true);
    }
  });
  it('starts a chest where it fits, also from the edge of the camp', () => {
    const { home } = start({ wood: 8 }, [], firstDay(6, 'chest'));
    const { x, z, radius } = home.camps.used[0]!;
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
    ] as const) {
      home.hero.place(home.freeSpot({ x: x + dx * (radius - 1), z: z + dz * (radius - 1) }));
      home.hero.heading = Math.atan2(dx, dz);
      home.openBuilder();
      expect(home.builder).toMatchObject({ id: 'chest', canPlace: true });
      home.builder.close();
    }
  });
});

describe('the way to a village', () => {
  const village = (step: number, chest: Goods, pinned: QuestId, living: FolkId[] = []) =>
    start(chest, [], ({ player, home }) => {
      const { x, z } = GREAT_FIRES.home.spots[0]!;
      const now = GREAT_FIRES.home.steps[step]!;
      home.greatFires.home = { x, z, step, left: 'bring' in now ? { ...now.bring } : {}, blows: 0 };
      home.folk.living = living.map((id) => ({ id, done: 0, favor: null, last: null }));
      if (!living.length) home.folk.promised = ['poppy'];
      const done = [...FIRST_DAY, 'smelt', 'forge', 'embers', 'hearth'] as QuestId[];
      if (step > 2) done.push('homePoppy', 'favor', 'bowl', 'meetTorben', 'homeTorben');
      player.quests = {
        counts: { forge: 1, fire: step, 'met:poppy': 1 },
        done: [...done, 'meetPoppy'],
        pinned,
      };
    });

  it('says what the Great Fire needs as far as there is room, and then to bring it there', () => {
    expect(village(3, { bronzebar: 6 }, 'pillars', ['poppy', 'torben']).home.guide.next().step).toEqual({
      do: 'get',
      goods: { stone: 20 },
    });
    const { at } = village(3, { stone: 60, bronzebar: 6 }, 'pillars', ['poppy', 'torben']);
    expect(at(FAR)).toMatchObject({
      step: { do: 'bring', to: 'fire:home' },
      landmark: { type: 'greatfire' },
    });
  });
  it('names each thing that a neighbour wishes for', () => {
    const { home, at } = village(2, { wood: 40 }, 'homePoppy');
    expect(at(home.camps.used[0]!).step).toMatchObject({ do: 'build', piece: 'house' });
  });
});
