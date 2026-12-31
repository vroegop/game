import { describe, expect, it } from 'vitest';
import { ENERGY, PIECES, pieceInfo, trophyOf, type Goods, type PieceId, type Rank } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { snap } from '../rules/grid';
import { Rng } from '../rng';
import { parseSave } from '../save/schema';
import { wearing } from '../rules/items';

const HOUSE: [PieceId, number, number, number][] = [
  ['wall', -3, -4, 0],
  ['wall', -1, -4, 0],
  ['wall', -3, 0, 0],
  ['door', -1, 0, 0],
  ['wall', -4, -3, 1],
  ['wall', -4, -1, 1],
  ['wall', 0, -3, 1],
  ['wall', 0, -1, 1],
  ['bed', -3, -3, 0],
];

/** A player with a house, everything to build with, and a trophy of Grumm. */
function start(rank: Rank = 1, goods: Goods = {}, change: (state: GameState) => void = () => undefined) {
  const state = newGame();
  state.player.items = wearing({ axe: 4, pick: 4, sword: 4 });
  state.player.stock.chest = { wood: 200, stone: 200, bar: 50, ...goods };
  state.player.stock.upgrades = { wood: 4, stone: 4, bar: 3 };
  state.player.stock.hasChest = true;
  state.player.hunts.beaten = { grumm: { n: 1, rank } };
  change(state);
  const events = new Emitter<GameEvents>();
  const game = new Game(state, new Rng(1), events);
  const { home, player } = game;
  home.playing = true;
  // Nothing in the way of what is built here.
  for (const plant of [...home.plants.list])
    if (Math.abs(plant.x) < 14 && Math.abs(plant.z) < 14) home.plants.remove(plant);
  const place = (id: PieceId, x: number, z: number, turn = 0) =>
    home.build(id, snap(pieceInfo(id).kind, x, z, turn));
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 60) game.step(1 / 60);
  };
  for (const piece of HOUSE) expect(place(...piece), piece.join()).toBe(true);
  run(2);
  return { game, home, player, events, place, run };
}

describe('trophies', () => {
  it('hang on a wall in the house, and give as much comfort as their rank', () => {
    const { home, player, place, run } = start(2);
    const before = player.energy.full;
    expect(home.night.comfort).toBe(0);
    expect(place('trophyGrumm', -3, -3.7)).toBe(true);
    run(0.2);
    expect(home.night.trophies).toEqual(['trophyGrumm']);
    expect(home.night.comfort).toBe(2);
    expect(player.energy.full).toBe(before + 2 * ENERGY.perComfort);
    // The next one is better, and changes the one on the wall.
    expect([player.hunts.win('grumm', 1), player.hunts.win('grumm', 3)]).toEqual([false, true]);
    expect(home.night.comfort).toBe(3);
  });
  it('need a wall, and a captain that was beaten', () => {
    const { home } = start();
    const why = (id: PieceId, x: number, z: number) => home.problemWith(id, snap('hung', x, z, 0));
    expect(why('trophyGrumm', -3, 3)).toBe('Hang it on a wall');
    expect(why('trophyGrumm', -1, 0.1)).toBe('Hang it on a wall');
    expect(why('trophySkitter', -3, -3.7)).toBe('Beat this captain first');
    expect(why('trophyGrumm', -3, -3.7)).toBe('');
    home.build('trophyGrumm', snap('hung', -3, -3.7, 0));
    expect(why('trophyGrumm', -1, -3.7)).toBe('It hangs on another wall already');
  });
  it('come off when their wall goes, and can be hung again', () => {
    const { home, place, events } = start();
    place('trophyGrumm', -3, -3.7);
    let fell = 0;
    events.on('trophyFell', () => void (fell += 1));
    expect(home.takePiece(home.pieces.at('e-3,-4')!)).toBe('');
    expect([fell, home.pieces.has('trophyGrumm'), home.night.comfort]).toEqual([1, false, 0]);
    expect(home.builder.offers('trophyGrumm')).toBe(true);
  });
  it('start on a free wall in the house in build mode, and follow the finger from wall to wall', () => {
    const { home } = start();
    const { builder } = home;
    builder.open(null);
    expect(builder.offers('trophyGrumm')).toBe(true);
    expect(builder.offers('trophyWhisper')).toBe(false);
    builder.choose('trophyGrumm');
    expect(builder.problem).toBe('');
    expect(home.night.comfortAt('trophyGrumm', builder.spot)).toBe(1);
    const first = builder.spot.key;
    builder.drag(-1 - builder.spot.x, -3.6 - builder.spot.z);
    expect(builder.spot.key).not.toBe(first);
    expect(builder.problem).toBe('');
    builder.confirm();
    expect(home.pieces.has('trophyGrumm')).toBe(true);
    // Nothing left to hang, so build mode closes.
    expect(builder.active).toBe(false);
    builder.open(null);
    expect(builder.offers('trophyGrumm')).toBe(false);
    const { x, z } = home.pieces.list.find((p) => p.id === 'trophyGrumm')!;
    builder.tap({ x: x - 0.6, z: z - 0.6 });
    expect(builder.moving?.id).toBe('trophyGrumm');
    expect(builder.takeBack()).toBe('');
    expect(home.pieces.has('trophyGrumm')).toBe(false);
  });
  it('are what the quest asks for, and close it', () => {
    const { home, player, place, run } = start(1, {}, (s) => {
      s.player.quests = { counts: { wave: 5 }, done: ['sleep', 'gate', 'wave2', 'wave5'], pinned: 'hang' };
    });
    expect(home.guide.wantedPiece()).toBe(trophyOf('grumm'));
    place('trophyGrumm', -3, -3.7);
    run(3);
    expect(player.quests.isDone('hang')).toBe(true);
  });
});

describe('pieces made of rare parts', () => {
  it('show in the build menu after the first captain', () => {
    const nobody = start(1, {}, (s) => (s.player.hunts.beaten = {}));
    expect(nobody.home.builder.offers('greatfurnace')).toBe(false);
    expect(start().home.builder.offers('greatfurnace')).toBe(true);
  });
  it('turn an old furnace into a twin furnace, with what is in it, and give back its price', () => {
    const { home, player, place, game } = start(1, { ember: 4 });
    place('furnace', -7, 1);
    const furnace = home.pieces.list.find((p) => p.furnace)!;
    furnace.furnace!.queue = ['ore', 'ore', 'ore'];
    furnace.furnace!.left = 4;
    const stone = player.stock.count('stone');
    expect(place('greatfurnace', -7, 1)).toBe(true);
    expect(furnace.id).toBe('greatfurnace');
    expect(furnace.furnace).toMatchObject({ queue: ['ore', 'ore', 'ore'], left: 4, twin: { left: 60 } });
    expect(player.stock.count('stone')).toBe(
      stone + PIECES.furnace.cost.stone - PIECES.greatfurnace.cost.stone,
    );
    expect(player.stock.count('ember')).toBe(0);
    expect(home.pieces.nearest('furnace', { x: 0, z: 0 })).toBe(furnace);
    // And it is still one after closing the game.
    const saved = parseSave(JSON.parse(JSON.stringify({ settings: settings(), ...game.save() })));
    expect(saved.home.pieces.find((p) => p.id === 'greatfurnace')?.furnace?.twin).toEqual({ left: 60 });
    // An old furnace cannot take its place.
    expect(place('furnace', -7, 1)).toBe(false);
  });
  it('start over the old piece in build mode', () => {
    const { home, place } = start(1, { ember: 4 });
    expect(place('furnace', 3, 1, 1)).toBe(true);
    home.hero.place({ x: 1, z: 3 });
    home.builder.open('greatfurnace');
    expect(home.builder.id).toBe('greatfurnace');
    expect(home.builder.spot).toMatchObject({ x: 3, z: 1, turn: 1 });
    home.builder.confirm();
    expect(home.pieces.list.some((p) => p.id === 'furnace')).toBe(false);
    expect(home.pieces.has('greatfurnace')).toBe(true);
  });
  it('hold more in a clockwork chest, which is the chest of its camp', () => {
    const { home, player, place } = start(1, { cog: 8, oak: 40, nails: 40 });
    place('chest', -7, 1);
    const before = player.stock.limit('wood');
    expect(place('greatchest', -7, 1)).toBe(true);
    expect(player.stock.limit('wood')).toBe(before * 1.5);
    expect(home.camps.nearest({ x: 0, z: 0 }).chest?.id).toBe('greatchest');
    expect(home.problemWith('greatchest', snap('thing', -7, -3, 0))).toBe('You have one already');
    expect(home.problemWith('chest', snap('thing', -7, -3, 0))).toBe('One chest for each campfire');
    expect(home.takePiece(home.pieces.nearest('chest', { x: 0, z: 0 })!)).toBe(
      'Your storage has to stay somewhere',
    );
  });
  it('let the player work on in the light of a spirit lantern', () => {
    const { player, place, run } = start(1, { glass: 3 });
    player.energy.left = 0;
    run(0.1);
    expect(player.energy.pace).toBeCloseTo(ENERGY.tiredPace);
    expect(place('spiritlamp', -7, 1)).toBe(true);
    run(0.1);
    expect(player.energy.pace).toBeCloseTo(ENERGY.litPace);
  });
});

const settings = () => ({ music: true, sound: true, haptics: true, quality: 'auto', seaMap: true });

it('opens the hunt board only for who beat a captain', () => {
  const opened = (change?: (state: GameState) => void) => {
    const { home, events, run } = start(1, {}, (s) => {
      s.home.gate = {};
      change?.(s);
    });
    const seen: string[] = [];
    events.on('huntOpened', () => void seen.push('hunt'));
    events.on('gateEntered', () => void seen.push('gate'));
    home.hero.place({ x: home.gate.x + 1.6, z: home.gate.z + 1.6 });
    run(0.5);
    expect(home.offer?.id).toBe('enter');
    home.accept();
    return seen;
  };
  expect(opened()).toEqual(['hunt']);
  expect(opened((s) => (s.player.hunts.beaten = {}))).toEqual(['gate']);
});
