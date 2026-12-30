import { describe, expect, it } from 'vitest';
import { ENERGY, FISHING, MEALS, QUEST_IDS } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { Rng } from '../rng';
import { CAMP, HOME_RIVER } from './island';

const DT = 1 / 60;
function start(change: (state: GameState) => void = () => undefined) {
  const state = newGame();
  Object.assign(state.player.gear, { axe: 1, pick: 1 });
  state.player.quests.done = QUEST_IDS.slice(0, QUEST_IDS.indexOf('sleep') + 1);
  state.player.quests.pinned = 'fish';
  state.home.loose = [];
  change(state);
  const events = new Emitter<GameEvents>();
  const game = new Game(state, new Rng(1), events);
  const { home } = game;
  home.playing = true;
  const run = (seconds: number, each?: () => void) => {
    for (let t = 0; t < seconds; t += DT) {
      each?.();
      game.step(DT);
    }
  };
  /** On the bank beside a fishing spot. */
  const toWater = () => {
    const [spot] = home.fishing.spots;
    home.hero.place(HOME_RIVER.bank(HOME_RIVER.nearest(spot!), 1, 0.8));
    run(0.1);
    return spot!;
  };
  const pull = () => home.offer?.id === 'pull' && home.offer.ready && home.accept();
  return { game, home, player: game.player, run, toWater, pull };
}

describe('fishing', () => {
  it('starts with a rod, and catches a fish for every good pull until the spot is empty', () => {
    const { home, player, run, toWater, pull } = start((s) => {
      s.player.stock.pack = { wood: 3 };
      s.player.stock.hasChest = true;
    });
    const spot = toWater();
    expect(home.offer).toMatchObject({ id: 'rod', ready: true });
    home.accept();
    expect(player.rod).toBe(true);
    expect(player.stock.count('wood')).toBe(0);
    run(60, pull);
    expect(player.stock.count('fish')).toBe(FISHING.perSpot);
    expect(spot.fish).toBe(0);
    expect(player.xp.fishing).toBe(200);
    expect(player.quests.isDone('fish')).toBe(true);
    expect(home.fishing.phase).toBeNull();
    expect(home.fishing.next).not.toBe(spot);
  });

  it('gives nothing to someone who does not pull, and stops when they walk away', () => {
    const { home, player, run, toWater } = start((s) => (s.player.rod = true));
    const spot = toWater();
    let bites = 0;
    let before = home.fishing.phase;
    run(20, () => {
      const { phase } = home.fishing;
      if (phase === 'bite' && before !== 'bite') bites += 1;
      before = phase;
    });
    expect(bites).toBeGreaterThan(1);
    expect([player.stock.count('fish'), spot.fish]).toEqual([0, FISHING.perSpot]);
    home.input.amount = 1;
    run(0.1);
    expect(home.fishing.phase).toBeNull();
  });

  it('leaves the fish when there is no room for more', () => {
    const { home, player, run, toWater, pull } = start((s) => {
      s.player.rod = true;
      s.player.stock.pack = { fish: 9 };
    });
    toWater();
    run(25, pull);
    expect(player.stock.count('fish')).toBe(10);
    expect(home.fishing.phase).toBeNull();
  });
});

describe('the kitchen', () => {
  const cook = (change?: (s: GameState) => void) => {
    const all = start((s) => {
      s.player.stock.pack = { fish: 6 };
      s.player.quests.done.push('fish');
      s.player.quests.pinned = 'meal';
      change?.(s);
    });
    all.home.hero.place({ x: CAMP.x + 1.8, z: CAMP.z });
    all.run(0.1);
    return all;
  };

  it('cooks one after the other, and a meal speeds up work, once a day at first', () => {
    const { home, player, run } = cook();
    expect(home.offer).toMatchObject({ id: 'cook' });
    home.kitchen.cook('stew');
    expect(home.kitchen.cooking).toBeNull();
    home.kitchen.cook('grilled');
    run(5);
    expect(player.stock.count('grilled')).toBe(2);
    home.input.amount = 1;
    run(0.2);
    home.input.amount = 0;
    run(3);
    expect(player.stock.count('grilled')).toBe(2);
    expect(player.stock.count('fish')).toBe(4);

    home.kitchen.eat('grilled');
    expect(player.speed('mining')).toBeCloseTo(1 + MEALS.grilled.boost);
    home.kitchen.eat('grilled');
    expect(player.stock.count('grilled')).toBe(1);
    run(0.5);
    expect(player.quests.isDone('meal')).toBe(false);
    run(2);
    expect(player.quests.isDone('meal')).toBe(true);
  });

  it('lets a tired player cook or rest, and offers a meal anywhere', () => {
    const { home, player, run } = cook((s) => {
      s.player.energy.left = 25;
      s.player.quests.counts.bed = 1;
    });
    const { pace } = player.energy;
    expect(pace).toBeLessThan(1);
    expect(home.offer?.label).toBe('Cook or rest');
    player.stock.pick('grilled');
    home.hero.place({ x: -3, z: -1 });
    run(0.1);
    expect(home.offer).toMatchObject({ id: 'eat' });
    home.accept();
    expect(player.energy.pace).toBeCloseTo(pace * 1.2);
    expect(player.energy.left).toBeLessThan(ENERGY.tired);
  });

  it('opens the stew at level 10', () => {
    const { home, player, run } = cook((s) => (s.player.xp.cooking = 700));
    expect(home.kitchen.mealsLeft).toBe(2);
    home.kitchen.cook('stew');
    run(6);
    expect(player.stock.count('stew')).toBe(2);
    expect(player.stock.count('fish')).toBe(0);
  });
});
