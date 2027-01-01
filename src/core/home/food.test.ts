import { describe, expect, it } from 'vitest';
import { ENERGY, MEALS, QUEST_IDS } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { Rng } from '../rng';
import { CAMP } from './island';
import { wearing } from '../rules/items';

const DT = 1 / 60;
function start(change: (state: GameState) => void = () => undefined) {
  const state = newGame();
  Object.assign(state.player.items.worn, wearing({ axe: 1, pick: 1 }).worn);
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
  return { game, home, player: game.player, run };
}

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
    expect(home.offer).toMatchObject({ id: 'eat', label: 'Eat' });
    home.accept();
    expect(home.menu).toEqual({ id: 'dishes' });
    expect(player.energy.meals).toEqual([]);
    home.kitchen.eat('grilled');
    run(0.1);
    expect(home.menu).toBeNull();
    expect(player.energy.pace).toBeCloseTo(pace * 1.2);
    expect(player.energy.left).toBeLessThan(ENERGY.tired);
  });

  describe('the dishes', () => {
    const dine = () => {
      const all = cook((s) => {
        s.player.xp.cooking = 1100;
        s.player.stock.pack = { grilled: 2, carrotsoup: 1 };
      });
      all.home.hero.place({ x: -3, z: -1 });
      all.run(0.1);
      return all;
    };
    it('stay open until the player picks one, closes them or walks on', () => {
      const { home, run } = dine();
      const isOpen = () => home.menu?.id === 'dishes';
      home.accept();
      run(3);
      expect(isOpen()).toBe(true);
      home.closeMenu();
      run(0.1);
      // Nothing is put away: the same button opens them again right here.
      expect(home.shutMenu).toBeNull();
      expect(home.offer).toMatchObject({ id: 'eat' });
      home.accept();
      home.input.amount = 1;
      run(0.1);
      expect(isOpen()).toBe(false);
    });
    it('open while walking, and the day goes on until the hero stands still', () => {
      const { home, player, run } = dine();
      home.input.amount = 1;
      run(0.2);
      home.accept();
      const { left } = player.energy;
      run(0.5);
      expect(home.menu).toEqual({ id: 'dishes' });
      expect(player.energy.left).toBeLessThan(left);
      home.input.amount = 0;
      run(0.1);
      const still = player.energy.left;
      run(1);
      expect(player.energy.left).toBe(still);
      expect(home.menu).toEqual({ id: 'dishes' });
    });
    it('show what is left for the second meal of the day, and then nothing', () => {
      const { home, run } = dine();
      expect(home.kitchen.dishes).toEqual(['grilled', 'carrotsoup']);
      home.accept();
      home.kitchen.eat('carrotsoup');
      run(2);
      expect(home.menu).toBeNull();
      expect(home.offer).toMatchObject({ id: 'eat' });
      expect(home.kitchen.dishes).toEqual(['grilled']);
      home.kitchen.eat('grilled');
      run(2);
      expect(home.offer?.id).not.toBe('eat');
    });
    it('do not come back after the player did something else', () => {
      const { home, run } = dine();
      home.accept();
      home.sheetOpen = true;
      run(0.1);
      home.sheetOpen = false;
      run(0.1);
      expect(home.menu).toBeNull();
    });
  });

  it('opens the stew at level 10', () => {
    const { home, player, run } = cook((s) => (s.player.xp.cooking = 1100));
    expect(home.kitchen.mealsLeft).toBe(2);
    home.kitchen.cook('stew');
    run(6);
    expect(player.stock.count('stew')).toBe(2);
    expect(player.stock.count('fish')).toBe(0);
  });
});
