import { describe, expect, it } from 'vitest';
import { FLINT_POWER, ROCKS, TIER, timberOf, TOOL_POWER, type RockKind, type Tier } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { Rng } from '../rng';
import { snap } from '../rules/grid';
import { xpAfter } from '../rules/skills';
import { yieldOf, type Target } from './plants';
import { wearing } from '../rules/items';
import { hammer } from './testPilot';

const DT = 1 / 60;
function start(change: (state: GameState) => void = () => undefined, seed = 1) {
  const state = newGame();
  state.player.stock.hasChest = true;
  change(state);
  const events = new Emitter<GameEvents>();
  const game = new Game(state, new Rng(seed), events);
  game.home.playing = true;
  const run = (seconds: number, done?: () => boolean) => {
    for (let t = 0; t < seconds && !done?.(); t += DT) game.step(DT);
  };
  return { game, home: game.home, player: game.player, events, run };
}

/** The XP of someone who just got to a level. */
const xpFor = (level: number) =>
  Array.from({ length: level - 1 }, (_, i) => xpAfter(i + 1)).reduce((a, b) => a + b, 0);

/** Works on one tree or rock with a tool. Returns the blows it took and what came out. */
function work(kind: RockKind | 'tree', tier: Tier, seed = 1) {
  const world = start((s) => {
    Object.assign(s.player.items.worn, wearing({ axe: tier, pick: tier }).worn);
    // They know every rock, but their arm is not faster for it.
    s.player.quests.counts = { tin: 1, iron: 1, gold: 1, crystal: 1 };
    if (!tier) s.player.stock.pack = { flint: 1 };
  }, seed);
  const { home, events, run } = world;
  const target = home.plants.list.find((p): p is Target =>
    kind === 'tree' ? p.type === 'tree' : p.type === 'rock' && p.kind === kind,
  )!;
  // Nothing else in reach.
  for (const p of home.plants.near.around(target, 12)) if (p !== target) home.plants.remove(p);
  let blows = 0;
  events.on('treeHit', () => (blows += 1));
  events.on('rockHit', () => (blows += 1));
  events.on('loadBreaks', () => (blows += 1));
  events.on('rockBreaks', () => (blows += 1));
  home.hero.place({ x: target.x + target.r + 0.6, z: target.z }, -Math.PI / 2);
  home.input.amount = 0.01;
  home.input.heading = -Math.PI / 2;
  run(0.05);
  home.input.amount = 0;
  const good = kind === 'tree' ? 'wood' : kind;
  const taken = () => home.loose.filter((l) => l.what === good && l.own).length;
  let most = 0;
  run(25, () => {
    most = Math.max(most, taken());
    return most > 0;
  });
  return { blows, got: most };
}

describe('gathering', () => {
  it('takes one blow more than it used to, and more for every better metal', () => {
    expect(work('tree', 0).blows).toBe(5);
    expect(work('tree', TIER.flint).blows).toBe(4);
    const first = (kind: RockKind) => work(kind, ROCKS[kind].tier).blows;
    expect((['stone', 'ore', 'tin', 'iron', 'gold', 'crystal'] as const).map(first)).toEqual([
      5, 5, 6, 7, 8, 9,
    ]);
  });

  it('gets faster with iron, and not before', () => {
    const blows = (kind: RockKind | 'tree') =>
      ([1, 2, 3, 4, 5, 6] as const).map((tier) => work(kind, tier).blows);
    expect(blows('tree')).toEqual([4, 4, 4, 3, 2, 2]);
    expect(blows('ore')).toEqual([5, 5, 5, 4, 3, 2]);
    expect(timberOf('pine').hits % FLINT_POWER).not.toBe(0);
    expect(TOOL_POWER[TIER.bronze]).toBe(TOOL_POWER[TIER.flint]);
  });

  it('gives half of what it did, and a little more with copper and bronze', () => {
    expect(work('tree', 0).got).toBe(2);
    expect(work('tree', TIER.flint).got).toBe(2);
    expect(work('stone', TIER.flint).got).toBe(2);
    const { home } = start();
    const of = (kind: RockKind) => home.plants.list.find((p) => p.type === 'rock' && p.kind === kind)!;
    const rock = of('stone') as Target;
    expect([1, 2, 3, 4].map((tier) => yieldOf(rock, tier as Tier))).toEqual([2, 2.4, 2.8, 2.8]);
    // The part behind the point is a chance.
    const seeds = Array.from({ length: 12 }, (_, i) => work('ore', TIER.flint, i + 1).got);
    expect(new Set(seeds)).toEqual(new Set([2, 3]));
  });

  it('gives less tin and iron than copper', () => {
    expect(ROCKS.tin.yields).toBeLessThan(ROCKS.ore.yields);
    expect(ROCKS.iron.yields).toBeLessThan(ROCKS.ore.yields);
  });
});

describe('bronze', () => {
  const smithy = (stock: GameState['player']['stock']['chest'], pick: Tier = TIER.copper) =>
    start((s) => {
      s.player.items = wearing({ axe: TIER.copper, pick });
      Object.assign(s.player.xp, {
        mining: xpFor(10),
        woodcutting: xpFor(10),
        smelting: xpFor(20),
        smithing: xpFor(10),
        carrying: xpFor(5),
      });
      s.player.stock.chest = stock;
      s.home.pieces = [
        { id: 'furnace', ...snap('thing', 1, 1, 0), furnace: { queue: [], left: 0, out: [] } },
        { id: 'anvil', ...snap('thing', -3, 1, 0) },
      ];
    });

  it('is made of four copper ore and two tin, and forged between copper and iron', () => {
    const { home, player, run } = smithy({ ore: 24, tin: 12, wood: 6, oak: 2 });
    home.hero.place({ x: 1, z: 2.8 });
    run(2);
    expect(player.stock.count('ore')).toBe(24);
    expect(home.menu).toMatchObject({ id: 'furnace' });
    for (let i = 0; i < 6; i++) expect(home.works.add('tin')).toBe(true);
    run(721, () => player.stock.count('bronzebar') === 6);
    expect(player.stock.count('bronzebar')).toBe(6);
    expect([player.stock.count('ore'), player.stock.count('tin')]).toEqual([0, 0]);
    expect(home.smithy.nextFor('pick')).toMatchObject({
      id: 'pick3',
      cost: { bronzebar: 6, oak: 2 },
      isOpen: true,
    });
    home.hero.place({ x: -3, z: 2.6 });
    expect(home.smithy.forge('pick3')).toBe(true);
    hammer(home, run);
    expect(player.gear.pick).toBe(TIER.bronze);
    expect(player.quests.did('forge:bronze')).toBe(true);
    expect(home.smithy.nextFor('pick')).toMatchObject({
      id: 'pick4',
      cost: { ironbar: 8, willow: 3 },
      isOpen: false,
    });
  });

  it('goes on with steel from iron and oak, and froststeel from steel and ice crystal', () => {
    const { home, player, run } = smithy({ iron: 8, oak: 6, crystal: 4, wood: 1 });
    home.hero.place({ x: 1, z: 2.8 });
    run(0.5);
    expect(home.works.add('steel')).toBe(false);
    player.xp.smelting = xpFor(40);
    expect(home.works.jobsAt('furnace')).toEqual(expect.arrayContaining(['steel']));
    for (let i = 0; i < 2; i++) expect(home.works.add('steel')).toBe(true);
    run(721, () => player.stock.count('steelbar') === 2);
    expect([player.stock.count('iron'), player.stock.count('oak')]).toEqual([0, 0]);
    expect(home.works.add('froststeel')).toBe(true);
    run(481, () => player.stock.count('froststeelbar') === 1);
    expect(player.stock.count('froststeelbar')).toBe(1);
    expect([player.stock.count('steelbar'), player.stock.count('crystal')]).toEqual([1, 0]);
  });

  it('mixes metals in one queue, a bar for every tap, and takes the last one back', () => {
    const { home, player, run, game } = smithy({ ore: 14, tin: 4, iron: 8, wood: 6 });
    // Too far away nothing goes in.
    home.hero.place({ x: 1, z: 6 });
    run(0.5);
    expect(home.menu).toBeNull();
    expect(home.works.add('ore')).toBe(false);
    home.hero.place({ x: 1, z: 2.8 });
    run(0.5);
    for (const ore of ['ore', 'ore', 'tin', 'tin', 'iron', 'iron'] as const)
      expect(home.works.add(ore)).toBe(true);
    expect(home.works.add('ore')).toBe(false);
    expect(['ore', 'tin', 'iron', 'wood'].map((g) => player.stock.count(g as 'ore'))).toEqual([0, 0, 0, 0]);
    home.works.takeBack();
    expect([player.stock.count('iron'), player.stock.count('wood')]).toEqual([4, 1]);
    const queue = ['ore', 'ore', 'tin', 'tin', 'iron'];
    expect(game.save().home.pieces[0]!.furnace).toMatchObject({ queue });
    run(2 * 60 + 2 * 120 + 240 + 1);
    expect(['bar', 'bronzebar', 'ironbar'].map((g) => player.stock.count(g as 'bar'))).toEqual([2, 2, 1]);
  });

  it('shows how to go on when bars that are done have no room', () => {
    const { home, player, run } = smithy({ ore: 3, bar: 20, wood: 1 }, TIER.bronze);
    player.xp.smithing = 0;
    player.quests.finish('smelt');
    player.quests.finish('forge');
    player.quests.pin('bronze');
    Object.assign(player.items.worn, wearing({ axe: TIER.copper, pick: TIER.copper }).worn);
    home.pieces.furnaces[0]!.furnace.out = ['bar'];
    run(0.1);
    expect(home.guide.next()).toMatchObject({
      landmark: { piece: { id: 'anvil' } },
      step: { do: 'train', skill: 'smithing' },
    });
    player.xp.smithing = xpFor(10);
    player.xp.smelting = 0;
    expect(home.guide.next()).toMatchObject({ landmark: { piece: { id: 'anvil' } }, step: { do: 'nails' } });
    player.stock.gems = 99;
    home.pieces.add({ id: 'chest', ...snap('thing', -6, 1, 0) });
    expect(home.guide.next().step).toMatchObject({ do: 'grow', good: 'bar' });
  });

  it('shows the way: the pickaxe for tin first, then tin', () => {
    const quests = { counts: {}, done: [], pinned: 'bronze' as const };
    const guided = (pick: Tier, chest: GameState['player']['stock']['chest']) => {
      const { home, player } = smithy(chest, pick);
      for (const id of ['flint', 'tree', 'pick', 'stone', 'room', 'bed', 'chest', 'sleep'] as const)
        player.quests.finish(id);
      player.quests.finish('smelt');
      player.quests.finish('forge');
      player.quests.pin(quests.pinned);
      return home.guide.landmark();
    };
    expect(guided(TIER.flint, { ore: 15, wood: 10 })).toMatchObject({ piece: { id: 'furnace' } });
    expect(guided(TIER.flint, { bar: 5 })).toMatchObject({ piece: { id: 'anvil' } });
    expect(guided(TIER.copper, { ore: 20, wood: 10, oak: 2 })).toMatchObject({ plant: { kind: 'tin' } });
    expect(guided(TIER.copper, { bronzebar: 6, oak: 2 })).toMatchObject({ piece: { id: 'anvil' } });
  });
});

describe('the switch for automatic work', () => {
  /** Beside a lone tree, just after the thumb let go. */
  function byTree(on: boolean, gear: Tier = 1) {
    const world = start((s) => {
      s.home.autoWork = on;
      Object.assign(s.player.items.worn, wearing({ axe: gear, pick: gear }).worn);
    });
    const { home } = world;
    const tree = home.plants.list.find((p): p is Target => p.type === 'tree' && !p.outer)!;
    for (const p of home.plants.near.around(tree, 12)) if (p !== tree) home.plants.remove(p);
    const rock = home.plants.list.find((p): p is Target => p.type === 'rock' && !p.outer)!;
    const stop = (at: Target, away: number) => {
      home.hero.place({ x: at.x + at.r + away, z: at.z }, -Math.PI / 2);
      Object.assign(home.input, { amount: 0.01, heading: -Math.PI / 2 });
      world.run(0.05);
      home.input.amount = 0;
    };
    stop(tree, 1.2);
    return { ...world, tree, rock, stop };
  }

  it('is on for a new player, and is kept', () => {
    const { game, home } = start();
    expect(home.autoWork).toBe(true);
    home.setAutoWork(false);
    expect(game.save().home.autoWork).toBe(false);
  });

  it('leaves a tree alone until the player presses the button, and then stops again', () => {
    const { home, tree, run } = byTree(false);
    run(4);
    expect(home.plants.has(tree)).toBe(true);
    expect(tree.hits).toBe(byTree(false).tree.hits);
    expect(home.offer).toMatchObject({ id: 'work', label: 'Chop' });
    home.accept();
    run(10);
    expect(home.plants.has(tree)).toBe(false);
    expect(home.target).toBe(null);
  });

  it('works on what the player taps, also on its leaves', () => {
    const { home, tree, run } = byTree(false);
    home.tapAt({ x: tree.x + 9, z: tree.z }, { x: tree.x + 9, z: tree.z + 3 });
    run(1);
    expect(home.hero.busy).toBe(false);
    home.tapAt({ x: tree.x - 2, z: tree.z }, { x: tree.x + 0.5, z: tree.z });
    run(10);
    expect(home.plants.has(tree)).toBe(false);
  });

  it('says which tool is missing after a tap, not while standing', () => {
    const { home, rock, events, run, stop } = byTree(false, 0);
    const hints: string[] = [];
    events.on('hint', ({ id }) => hints.push(id));
    stop(rock, 0.6);
    run(2);
    expect(hints).toEqual([]);
    home.tapAt(rock, rock);
    expect(hints).toEqual(['needs-pickaxe']);
  });

  it('stops at once when it is switched off, and goes on when it is switched on', () => {
    const { home, tree, run } = byTree(true);
    run(5, () => home.hero.busy);
    expect(home.hero.busy).toBe(true);
    home.setAutoWork(false);
    expect(home.hero.busy).toBe(false);
    run(3);
    expect(home.plants.has(tree)).toBe(true);
    home.setAutoWork(true);
    run(10);
    expect(home.plants.has(tree)).toBe(false);
  });
});
