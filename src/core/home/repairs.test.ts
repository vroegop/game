import { describe, expect, it } from 'vitest';
import { GIFTS, LANDMARK_IDS, QUEST_IDS, questInfo, repairInfo, TREE, type LandmarkId } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance } from '../math';
import { Rng } from '../rng';
import { newHelper } from './helpers';
import { footprint, LANDMARK_SPOTS } from './layout';
import { wearing } from '../rules/items';

/** After the first day, with tools and a well filled chest. */
function start(state?: GameState) {
  const fresh = newGame();
  fresh.player.items = wearing({ axe: 1, pick: 1 });
  fresh.player.quests = {
    counts: {},
    done: ['flint', 'tree', 'pick', 'stone', 'chest', 'room', 'bed', 'sleep'],
    pinned: 'landmarks',
  };
  const stock = { wood: 80, oak: 40, willow: 40, stone: 80, bar: 40, ironbar: 40, fish: 40 };
  fresh.player.stock = { ...fresh.player.stock, hasChest: true, chest: { ...stock } };
  fresh.home.helpers = [newHelper('fern')];
  const events = new Emitter<GameEvents>();
  const game = new Game(state ?? fresh, new Rng(1), events);
  const { home } = game;
  home.playing = true;
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) game.step(1 / 60);
  };
  /** Stands beside a landmark, on a side with open ground. */
  const visit = (id: LandmarkId) => {
    const { x, z, turn, fire } = LANDMARK_SPOTS[id];
    const edge = footprint({ id, x, z, turn, size: 1 }).sort((a, b) => distance(a, fire) - distance(b, fire));
    const { x: u, z: v, r } = edge[0]!;
    const d = distance(fire, { x: u, z: v });
    const off = (r + 0.8) / d;
    home.hero.place({ x: u + (fire.x - u) * off, z: v + (fire.z - v) * off });
    run(0.5);
  };
  /** Does whatever the landmark asks for until nothing is left. */
  const repair = (id: LandmarkId) => {
    Object.assign(game.player.stock.chest, stock);
    visit(id);
    for (let i = 0; i < 60 && !home.repairs.isDone(id); i++) {
      if (home.offer?.id === 'repair') home.accept();
      run(1);
      // The helper is quick here. How long they take is tested in crew.test.ts.
      const build = home.crew.of(id);
      if (build) build.left = 0.1;
    }
    run(3);
  };
  return { game, home, player: game.player, events, run, visit, repair };
}

describe('Repairs', () => {
  it('has a quest for every landmark, with as many parts as there are steps', () => {
    for (const id of LANDMARK_IDS) {
      const quest = QUEST_IDS.find((q) => questInfo(q).deed === `mend:${id}`)!;
      expect(questInfo(quest)).toMatchObject({ of: repairInfo(id).steps.length });
    }
  });

  it('opens a quest for the ruin that was found, and follows it', () => {
    const { home, player, visit } = start();
    expect(player.quests.isOpen('mendOak')).toBe(false);
    visit('mill');
    expect(player.quests.pinned).toBe('mendMill');
    expect(home.offer).toMatchObject({ id: 'repair', label: 'Cut up the old sails' });
    expect(home.guide.landmark()).toMatchObject({ type: 'place', id: 'mill' });
  });

  it.each(LANDMARK_IDS)('brings the %s back to life, step by step', (id) => {
    const { home, player, events, repair } = start();
    const steps: number[] = [];
    let count = 0;
    events.on('repairStep', ({ step }) => steps.push(step));
    events.on('repaired', (e) => (count = e.count));
    const before = player.stock.gems;
    repair(id);
    expect(steps).toEqual([1, 2, 3, 4]);
    expect(count).toBe(1);
    expect(home.offer?.id).not.toBe('repair');
    expect(player.stock.gems).toBe(before + 10);
    expect(player.quests.quest('restored').count).toBe(1);
  });

  it('takes material bit by bit, and keeps what was given in the save', () => {
    const { game, home, player, run, visit } = start();
    visit('mill');
    home.accept();
    while (home.repairs.stepOf('mill') < 1) run(0.5);
    run(1.5);
    player.stock.use('wood', player.stock.count('wood'));
    const { step, left } = game.save().home.repairs.mill!;
    expect(step).toBe(1);
    expect(left.wood).toBeLessThan(30);

    const later = start(game.save());
    expect(later.home.repairs.needs('mill')).toEqual(left);
    expect(later.home.repairs.stepOf('mill')).toBe(1);
    // The arrow shows where to get the rest.
    expect(later.home.guide.landmark()?.type).not.toBe('place');
  });

  it('stops when the player walks away, and goes on later', () => {
    const { home, run, visit } = start();
    visit('oak');
    home.accept();
    run(1);
    home.input.amount = 1;
    run(0.1);
    home.input.amount = 0;
    expect(home.repairs.working).toBeNull();
    const { blows } = home.save().repairs.oak!;
    run(3);
    expect(home.save().repairs.oak!.blows).toBe(blows);
    visit('oak');
    home.accept();
    run(12);
    expect(home.repairs.stepOf('oak')).toBeGreaterThan(0);
  });

  it('gives something back for every landmark', () => {
    const { home, player, events, run, repair } = start();
    const seen = () => home.explorer.seen.reduce((sum, s) => sum + s, 0);
    repair('oak');
    const sapling = home.plants.plant({ x: 3, z: 3 }, home.rng);
    run(1);
    expect(sapling.left).toBeCloseTo(TREE.growSeconds - GIFTS.growth, 1);

    const meals = home.kitchen.mealsLeft;
    repair('mill');
    expect(home.kitchen.mealsLeft).toBe(meals + 1);

    const before = seen();
    const { awake, fullDay: day } = home.night;
    repair('lighthouse');
    expect(seen()).toBeGreaterThan(before + 100);
    expect(home.night.awake).toBe(awake + GIFTS.longerDay);
    expect(home.night.fullDay).toBe(day + GIFTS.longerDay);

    expect(home.repairs.hull).toBe(1);
    repair('wreck');
    expect(home.repairs.hull).toBe(GIFTS.hull);

    const count = () => player.stock.count('ore') + home.loose.filter((l) => l.what === 'ore').length;
    const had = count();
    repair('mine');
    expect(count()).toBe(had + 4);
    home.loose.length = 0;
    let ore = 0;
    events.on('morning', (e) => (ore = e.ore));
    player.stock.use('ore', player.stock.count('ore'));
    home.pieces.add({ id: 'bed', key: 'x', x: 0, z: 0, turn: 0, owner: 0 });
    home.night.sleep();
    run(10);
    expect(ore).toBe(7);
    expect(player.stock.count('ore')).toBe(4);
  });
});
