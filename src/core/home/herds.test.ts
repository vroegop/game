import { describe, expect, it } from 'vitest';
import { COW, HERDS, PERKS, type GoodId } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance, headingTo } from '../math';
import { Rng } from '../rng';
import { wearing } from '../rules/items';
import type { Cow } from './herds';

const DT = 1 / 60;
function start(change: (s: GameState) => void = () => undefined) {
  const state = newGame();
  Object.assign(state.player.items.worn, wearing({ axe: 2 }).worn);
  state.home.loose = [];
  change(state);
  const events = new Emitter<GameEvents>();
  const heard: (keyof GameEvents)[] = [];
  for (const type of ['cowMilked', 'cowFell', 'cowGone', 'refused'] as const)
    events.on(type, () => heard.push(type));
  const game = new Game(state, new Rng(5), events);
  const { home, player } = game;
  home.playing = true;
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += DT) game.step(DT);
  };
  /** Puts the hero beside a cow, as if they had just stopped there. */
  const visit = (cow: Cow) => {
    const { x, z } = cow.body.position;
    const { yaw } = cow.body;
    home.hero.place({ x: x + Math.cos(yaw) * 1.3, z: z - Math.sin(yaw) * 1.3 });
    home.input.amount = 0.2;
    game.step(DT);
    home.input.amount = 0;
    run(0.4);
  };
  const has = (good: GoodId) =>
    player.stock.count(good) + home.loose.filter((item) => item.what === good).length;
  return { game, home, player, heard, run, visit, has, herds: home.herds, cow: home.herds.list[0]!.cows[0]! };
}

describe('cows', () => {
  it('stand on dry open land, and a herd is where it belongs in a new game', () => {
    const { herds } = start();
    herds.list.forEach((herd, i) => {
      const [x, z] = HERDS[i]!.at;
      expect(distance(herd.at, { x, z }), `herd ${i}`).toBeLessThan(4);
      expect(herd.cows).toHaveLength(HERDS[i]!.cows);
    });
  });
  it('open their menu where the hero stops, and nothing happens before the player picks', () => {
    const { home, visit, cow, run, heard } = start();
    visit(cow);
    expect(home.menu?.cow).toBe(cow);
    run(3);
    expect(cow.stands).toBe(true);
    expect(heard).toEqual([]);
  });
  it('give milk once a day', () => {
    const { herds, player, visit, cow, run, has, heard } = start();
    visit(cow);
    expect(herds.milk()).toBe(true);
    run(4);
    expect(has('milk')).toBe(1);
    expect(heard).toEqual(['cowMilked']);
    expect(player.xp.farming).toBe(COW.milkXp);
    expect(player.quests.did('milk')).toBeTruthy();
    expect(herds.milk()).toBe(false);
    herds.dawn();
    expect(cow.milked).toBe(false);
  });
  it('do not give milk to somebody who walks away', () => {
    const { herds, home, visit, cow, run, has } = start();
    visit(cow);
    herds.milk();
    home.input.amount = 1;
    run(2);
    expect(has('milk')).toBe(0);
    expect(cow.milked).toBe(false);
  });
  it('fall at once for meat, and leave one beef, one hide and a little strength', () => {
    const { herds, player, visit, cow, run, has, heard } = start();
    const before = player.xp.carrying;
    visit(cow);
    expect(herds.take()).toBe(true);
    run(1);
    expect(cow.stands).toBe(false);
    run(3);
    expect(cow.gone).toBe(true);
    expect([has('beef'), has('hide')]).toEqual([1, 1]);
    expect(player.xp.carrying - before).toBeGreaterThanOrEqual(COW.meatXp);
    expect(heard).toEqual(['cowFell', 'cowGone']);
  });
  it('trot a few paces when the hero runs into one, and never for who walks by', () => {
    const into = (amount: number) => {
      const { home, cow, run } = start();
      const { x, z } = cow.body.position;
      const { yaw } = cow.body;
      // From the side, where nobody else of the herd stands.
      home.hero.place({ x: x + Math.cos(yaw) * 3, z: z - Math.sin(yaw) * 3 });
      Object.assign(home.input, { amount, heading: headingTo(home.hero.position, { x, z }) });
      run(3 / (6 * amount));
      home.input.amount = 0;
      run(2);
      return distance(cow.body.position, { x, z });
    };
    expect(into(1)).toBeGreaterThan(2);
    expect(into(1)).toBeLessThan(COW.bumped + 1);
    expect(into(0.5)).toBeLessThan(0.5);
  });
  it('come back in the morning, and are remembered until then', () => {
    const { herds, game, visit, cow, run } = start();
    visit(cow);
    herds.take();
    run(4);
    const again = new Game(game.save(), new Rng(1), new Emitter<GameEvents>());
    expect(again.home.herds.list[0]!.cows[0]!.gone).toBe(true);
    again.home.herds.dawn();
    expect(again.home.herds.list[0]!.cows[0]!.stands).toBe(true);
  });
  it('are still there when the game closes before they are down', () => {
    const { herds, game, visit, cow, run } = start();
    visit(cow);
    herds.take();
    for (let i = 0; i < 20 * 60 && cow.stands; i++) run(DT);
    expect([cow.stands, cow.gone]).toEqual([false, false]);
    const again = new Game(game.save(), new Rng(1), new Emitter<GameEvents>());
    expect(again.home.herds.list[0]!.cows[0]!.stands).toBe(true);
  });
  it('stay in their meadow, and out of each other', () => {
    const { herds, home, run } = start();
    const [herd] = herds.list;
    home.hero.place({ x: herd!.at.x + 25, z: herd!.at.z });
    let moved = 0;
    const from = herd!.cows.map((cow) => ({ ...cow.body.position }));
    for (let i = 0; i < 60; i++) {
      run(2);
      herd!.cows.forEach((cow, a) => {
        const { position } = cow.body;
        moved = Math.max(moved, distance(position, from[a]!));
        expect(distance(position, herd!.at)).toBeLessThan(COW.roams + 3);
        for (const other of herd!.cows.slice(a + 1))
          expect(distance(position, other.body.position)).toBeGreaterThan(0.9);
      });
    }
    expect(moved).toBeGreaterThan(2);
  });
  it('are on the map where the player has been, and the first herd always', () => {
    const { herds, home, run } = start();
    const [first, second] = herds.list;
    expect(herds.onMap).toEqual([first]);
    home.hero.place({ x: second!.at.x - 8, z: second!.at.z });
    run(1);
    expect(herds.onMap).toEqual([first, second]);
    for (const cow of first!.cows) cow.gone = true;
    expect(herds.onMap).toEqual([second]);
    herds.dawn();
    expect(herds.onMap).toHaveLength(2);
  });
  it('are walked around', () => {
    const { home, cow, run } = start();
    const { x, z } = cow.body.position;
    home.hero.place({ x: x + 0.1, z });
    run(0.2);
    expect(cow.gap(home.hero.position)).toBeGreaterThan(0.2);
  });
  it('leave when somebody comes to live in their meadow', () => {
    const [x, z] = HERDS[0]!.at;
    const { herds } = start((s) => {
      s.home.pieces = [
        { id: 'campfire', x, z, turn: 0 },
        { id: 'bed', x: x + 3, z, turn: 0 },
      ] as typeof s.home.pieces;
    });
    for (const { body } of herds.list[0]!.cows) expect(distance(body.position, { x, z })).toBeGreaterThan(6);
  });
});

describe('a meal of beef', () => {
  it('lets the player carry more until the next morning', () => {
    const { player } = start();
    const { carry } = player.stock;
    player.energy.eat('steak');
    player.fitBackpack();
    expect(player.stock.carry).toBe(carry + PERKS.pack.power);
  });
});
