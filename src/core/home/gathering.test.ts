import { describe, expect, it } from 'vitest';
import { FLINT_POWER, ROCKS, TIER, timberOf, TOOL_POWER, type RockKind, type Tier } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { Rng } from '../rng';
import { snap } from '../rules/grid';
import { yieldOf, type Target } from './plants';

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

/** Works on one tree or rock with a tool. Returns the blows it took and what came out. */
function work(kind: RockKind | 'tree', tier: Tier, seed = 1) {
  const world = start((s) => {
    Object.assign(s.player.gear, { axe: tier, pick: tier });
    if (!tier) s.player.stock.pack = { flint: 1 };
  }, seed);
  const { home, events, run } = world;
  const target = home.plants.list.find((p): p is Target =>
    kind === 'tree' ? p.type === 'tree' : p.type === 'rock' && p.kind === kind && p.size === 1,
  )!;
  // Nothing else in reach.
  for (const p of home.plants.near.around(target, 12)) if (p !== target) home.plants.remove(p);
  let blows = 0;
  events.on('treeHit', () => (blows += 1));
  events.on('rockHit', () => (blows += 1));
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
      s.player.gear = { axe: TIER.copper, pick, sword: 0, armor: 0 };
      s.player.xp.smithing = 70;
      s.player.stock.chest = stock;
      s.home.pieces = [
        { id: 'furnace', ...snap('thing', 1, 1, 0), furnace: { queue: [], left: 0, out: [] } },
        { id: 'anvil', ...snap('thing', -3, 1, 0) },
      ];
    });

  it('is made of two copper ore and one tin, and forged between copper and iron', () => {
    const { home, player, run } = smithy({ ore: 6, tin: 3, wood: 3 });
    home.hero.place({ x: 1, z: 2.8 });
    run(60, () => player.stock.count('bronzebar') === 3);
    expect(player.stock.count('bronzebar')).toBe(3);
    expect([player.stock.count('ore'), player.stock.count('tin')]).toEqual([0, 0]);
    expect(home.nextTier('pick')).toMatchObject({ tier: TIER.bronze, cost: { bronzebar: 3 }, isOpen: true });
    home.hero.place({ x: -3, z: 2.6 });
    expect(home.forge('pick')).toBe(true);
    run(6);
    expect(player.gear.pick).toBe(TIER.bronze);
    expect(player.quests.did('forge:bronze')).toBe(true);
    expect(home.nextTier('pick')).toMatchObject({ tier: TIER.iron, cost: { ironbar: 3 } });
  });

  it('leaves the copper alone when there is no room for more bronze', () => {
    const { home, player, run } = smithy({ ore: 4, tin: 4, wood: 4, bronzebar: 20 });
    home.hero.place({ x: 1, z: 2.8 });
    run(30);
    expect(player.stock.count('bar')).toBe(2);
    expect(player.stock.count('tin')).toBe(4);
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
    expect(guided(TIER.flint, { ore: 10, wood: 10 })).toMatchObject({ piece: { id: 'furnace' } });
    expect(guided(TIER.flint, { bar: 3 })).toMatchObject({ piece: { id: 'anvil' } });
    expect(guided(TIER.copper, { ore: 10, wood: 10 })).toMatchObject({ plant: { kind: 'tin' } });
    expect(guided(TIER.copper, { bronzebar: 3 })).toMatchObject({ piece: { id: 'anvil' } });
  });
});
