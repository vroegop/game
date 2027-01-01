import { describe, expect, it } from 'vitest';
import { entries, ERRAND, HELPER, type Goods } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance } from '../math';
import { Rng } from '../rng';
import { snap } from '../rules/grid';
import { newHelper } from './helpers';

const total = (goods: Goods) => entries(goods).reduce((n, [, more]) => n + more, 0);

/** Fern has a bed in the open, and there is a chest. */
function start(change: (state: GameState) => void = () => undefined, saved?: GameState) {
  const state = newGame();
  state.player.stock = { ...state.player.stock, hasChest: true };
  state.player.quests.counts = { stone: 1, bar: 1, fish: 1 };
  state.home.helpers = [newHelper('fern')];
  state.home.pieces = [
    { id: 'chest', ...snap('thing', 1, 1, 0) },
    { id: 'bed', owner: 1, ...snap('thing', -3, -3, 0) },
  ];
  change(state);
  const events = new Emitter<GameEvents>();
  const game = new Game(saved ?? state, new Rng(1), events);
  const { home } = game;
  home.playing = true;
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) game.step(1 / 60);
  };
  const heard = <K extends keyof GameEvents>(type: K) => {
    const list: GameEvents[K][] = [];
    events.on(type, (event) => list.push(event));
    return list;
  };
  const fern = home.helpers[0]!;
  const visit = () => {
    const { x, z } = fern.body.position;
    home.hero.place(home.freeSpot({ x: x + 1, z: z + 1 }));
    run(0.5);
  };
  /** The player sleeps through a night. */
  const sleep = () => {
    for (const helper of home.helpers) helper.sleep();
    for (const helper of home.helpers) {
      helper.wake();
      helper.dawn();
    }
  };
  return { game, home, player: game.player, fern, run, heard, visit, sleep };
}

describe('a helper', () => {
  it('does nothing until the player comes and chooses', () => {
    const { home, player, fern, run, visit } = start();
    run(60);
    expect(fern.activity).toEqual({ what: 'free' });
    expect(player.stock.chest).toEqual({});
    expect(home.offer?.menu?.id).not.toBe('helper');
    visit();
    expect(home.offer).toMatchObject({ label: 'Fern', menu: { id: 'helper' } });
    expect(fern.choices).toHaveLength(3);
  });

  it('goes out, comes back, holds the haul, gives it and sleeps until the next day', () => {
    const { home, player, fern, run, heard, visit, sleep } = start();
    const [sent, back, gave] = [heard('helperSent'), heard('helperBack'), heard('helperGave')];
    run(5);
    visit();
    const { goods } = fern.choices[0]!;
    expect(fern.send('woods')).toBe(true);
    expect(fern.send('hills')).toBe(false);
    expect(sent).toMatchObject([{ way: 'woods' }]);
    run(40);
    expect([fern.body.hidden, fern.activity]).toEqual([true, { what: 'out', way: 'woods' }]);
    expect(back).toHaveLength(0);
    run(ERRAND.seconds - 30);
    expect(back).toHaveLength(1);
    // They wait as long as it takes, and the chest has nothing of it yet.
    run(60);
    expect(fern.haul).toEqual(goods);
    expect(player.stock.chest).toEqual({});
    visit();
    expect(home.offer?.menu).toMatchObject({ id: 'helper' });
    expect(fern.give()).toBe(true);
    expect(gave).toMatchObject([{ goods, over: {} }]);
    expect(player.stock.chest).toEqual(goods);
    home.hero.place(home.freeSpot({ x: 12, z: 12 }));
    run(30);
    expect([fern.asleep, fern.activity]).toEqual([true, { what: 'sleep', tired: true }]);
    expect(fern.isFree).toBe(false);
    sleep();
    run(4);
    expect([fern.isFree, fern.choices.length]).toEqual([true, 3]);
  });

  it('lays down what the chest has no room for', () => {
    const { home, player, fern, heard, run } = start((s) => {
      s.player.stock.chest = { wood: 15 };
      s.home.helpers = [
        { ...newHelper('fern'), tired: true, errand: { way: 'woods', goods: { wood: 10 }, left: 0 } },
      ];
    });
    const gave = heard('helperGave');
    const limit = player.stock.limit('wood', 'home');
    fern.give();
    const over = 25 - limit;
    expect(gave).toMatchObject([{ over: { wood: over } }]);
    expect(player.stock.count('wood')).toBe(limit);
    expect(home.loose.filter(({ what }) => what === 'wood')).toHaveLength(over);
    run(1);
  });

  it('comes back in the night, and can go again as soon as the player took it', () => {
    const { fern, run, sleep } = start();
    run(1);
    fern.send('hills');
    run(20);
    sleep();
    expect([fern.isOut, fern.tired, total(fern.haul!) > 0]).toEqual([false, false, true]);
    run(30);
    expect(distance(fern.body.position, fern.bed)).toBeLessThan(HELPER.porch[1] + 12);
    fern.give();
    run(4);
    expect([fern.isFree, fern.choices.length]).toEqual([true, 3]);
  });

  it('is saved on the way, and is back when the game was closed for long enough', () => {
    const { game, fern, run } = start();
    run(1);
    fern.send('woods');
    run(10);
    const later = start(undefined, game.save());
    expect(later.fern.body.hidden).toBe(true);
    expect(later.game.away(20).back).toEqual([]);
    expect(later.game.away(ERRAND.seconds).back).toEqual([{ id: 'fern', goods: fern.errand!.goods }]);
    expect(later.game.away(1e6).back).toEqual([]);
  });

  it('takes no other work while an errand keeps them, and none to fetch while they have other work', () => {
    const { home, fern, run } = start((s) => {
      s.home.helpers.push(newHelper('bram'));
    });
    run(1);
    home.repairs.isDone = () => true;
    fern.send('woods');
    home.mine.send('fern');
    expect(home.workOf('fern')).toBeNull();
    const bram = home.helpers[1]!;
    home.mine.send('bram');
    expect([home.workOf('bram'), bram.isFree, bram.send('woods')]).toEqual(['mine', false, false]);
    home.relieve('bram');
    run(2);
    expect(bram.isFree).toBe(true);
  });

  it('gets up to build, also when they were asleep after an errand', () => {
    const { home, fern, run } = start((s) => {
      s.home.repairs.mill = { step: 1, left: {}, blows: 0 };
      s.home.helpers = [{ ...newHelper('fern'), tired: true }];
    });
    run(30);
    expect(fern.asleep).toBe(true);
    home.crew.begin('mill');
    run(1);
    expect(fern.activity).toEqual({ what: 'build', at: 'mill' });
  });
});
