import { describe, expect, it } from 'vitest';
import { KEEPER, LIVESTOCK, type FeedId, type LivestockId } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance } from '../math';
import { Rng } from '../rng';
import { snap } from '../rules/grid';
import { newAnimal, type BarnState } from '../rules/livestock';
import { wearing } from '../rules/items';
import { defaultSave, parseSave } from '../save/schema';
import { newHelper } from './helpers';

const HOUR = 3600;
const barnOf = (who: LivestockId, n: number, feed = 0): BarnState => {
  const barn: BarnState = { feed, animals: [] };
  const rng = new Rng(1);
  for (let i = 0; i < n; i++) barn.animals.push(newAnimal(who, 0, barn.animals, rng));
  return barn;
};

/** A hen house and a sheepfold by a chest, and Fern and Poppy live with the player. */
function start(chest: Partial<Record<FeedId | 'egg' | 'wool', number>> = { carrot: 40 }, seed = 5) {
  const state: GameState = newGame();
  Object.assign(state.player.items.worn, wearing({ axe: 2 }).worn);
  state.player.stock = { ...state.player.stock, hasChest: true, chest };
  state.home.loose = [];
  state.home.pieces.push(
    { id: 'henhouse', ...snap('thing', -7, -5, 0), barn: barnOf('hen', 2) },
    { id: 'sheepfold', ...snap('thing', -1, -7, 0), barn: barnOf('sheep', 2) },
    { id: 'chest', ...snap('thing', -5, -1, 0) },
  );
  state.home.helpers = [newHelper('fern')];
  state.home.folk.living = [{ id: 'poppy', done: 0, favor: null, last: null }];
  const events = new Emitter<GameEvents>();
  const heard: string[] = [];
  for (const type of ['keeperTook', 'keeperBrought', 'keeperFed', 'keeperStuck'] as const)
    events.on(type, () => heard.push(type));
  const game = new Game(state, new Rng(seed), events);
  const { home, player } = game;
  home.playing = true;
  home.hero.place({ x: -4, z: -4 });
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 60) game.step(1 / 60);
  };
  const { keepers } = home.livestock;
  const [hens, sheep] = home.livestock.barns;
  const poppy = home.folk.neighbor('poppy')!;
  return {
    game,
    home,
    player,
    keepers,
    hens: hens!,
    sheep: sheep!,
    poppy,
    fern: home.helpers[0]!,
    heard,
    run,
  };
}

describe('somebody who looks after the animals', () => {
  it('can be everyone who lives on the same isle, one for each home', () => {
    const { keepers, hens, sheep, player } = start();
    expect(keepers.peopleFor(hens)).toEqual(['fern', 'poppy']);
    keepers.choose(hens, 'poppy');
    keepers.choose(sheep, 'poppy');
    expect(keepers.of('poppy')).toEqual([hens, sheep]);
    keepers.choose(hens, 'fern');
    expect([keepers.at(hens), keepers.at(sheep)]).toEqual(['fern', 'poppy']);
    keepers.choose(hens, 'fern');
    expect(keepers.at(hens)).toBeNull();
    expect(player.quests.did('keeper')).toBe(true);
  });
  it('gathers nothing and digs nothing meanwhile', () => {
    const { home, keepers, hens, fern, run } = start();
    keepers.choose(hens, 'fern');
    const before = { ...fern.ready };
    run(5);
    expect(fern.ready).toEqual(before);
    expect(fern.away(HOUR)).toEqual({});
    expect(fern.activity).toMatchObject({ what: 'care', whose: ['hen'], why: null });
    home.repairs.isDone = () => true;
    home.mine.send('fern');
    expect([keepers.at(hens), home.workOf('fern')]).toEqual([null, 'mine']);
    keepers.choose(hens, 'fern');
    expect([home.mine.has('fern'), home.workOf('fern')]).toEqual([false, 'animals']);
  });
  it('walks to the chest, fills the trough, and brings what the animals have', () => {
    const { home, keepers, hens, poppy, heard, run, player } = start();
    for (const animal of hens.barn.animals) Object.assign(animal, { left: 0, ready: 1 });
    const xp = player.xp.farming;
    keepers.choose(hens, 'poppy');
    run(45);
    expect(distance(poppy.body.position, hens)).toBeLessThan(9);
    expect(heard).toContain('keeperTook');
    expect(heard).toContain('keeperBrought');
    expect(heard).toContain('keeperFed');
    expect(player.stock.chest.egg).toBeGreaterThanOrEqual(2);
    expect(hens.barn.feed).toBeGreaterThan(0);
    // The player learns only from what they do, and the hearts stay theirs.
    expect(player.xp.farming).toBe(xp);
    expect(home.livestock.chores(hens).pets).toBe(2);
    expect(hens.barn.care!.brought.egg).toBe(player.stock.chest.egg);
  });
  it('goes on while the player is somewhere else', () => {
    const { home, keepers, hens, player } = start();
    keepers.choose(hens, 'poppy');
    for (let i = 0; i < 2 * KEEPER.late; i++) home.pass(1);
    expect(hens.barn.feed).toBeGreaterThan(0);
    for (let i = 0; i < LIVESTOCK.hen.every + 2 * KEEPER.late; i++) home.pass(1);
    expect(player.stock.chest.egg).toBeGreaterThanOrEqual(2);
  });
  it('takes the crop that there is most of, leaves some, and never what it may not', () => {
    const { keepers, hens, player } = start({ carrot: 9, wheat: 30, pumpkin: 20 });
    keepers.choose(hens, 'poppy');
    expect(keepers.cropFor(hens)).toBe('wheat');
    keepers.allow(hens, 'wheat', false);
    keepers.allow(hens, 'pumpkin', false);
    expect(keepers.cropFor(hens)).toBe('carrot');
    while (keepers.feed(hens, 'carrot'));
    expect(player.stock.chest).toMatchObject({ carrot: KEEPER.spares, wheat: 30, pumpkin: 20 });
    expect(keepers.cropFor(hens)).toBeNull();
    keepers.allow(hens, 'wheat', true);
    expect(keepers.cropFor(hens)).toBe('wheat');
  });
  it('says once what is missing, and goes on when it is there', () => {
    const { home, keepers, hens, heard, player } = start({ carrot: 3 });
    keepers.choose(hens, 'poppy');
    for (let i = 0; i < 100; i++) home.pass(1);
    expect(keepers.whyNot(hens)).toBe('noFeed');
    expect(heard).toEqual(['keeperStuck']);
    for (let i = 0; i < 20; i++) player.stock.receive('carrot', 'home');
    for (let i = 0; i < 100; i++) home.pass(1);
    expect(keepers.whyNot(hens)).toBeNull();
    expect(hens.barn.feed).toBeGreaterThan(0);
  });
  it('leaves what the chest has no room for with the animals', () => {
    const { home, keepers, hens, player } = start({ carrot: 40, egg: 20 });
    hens.barn.animals[0]!.ready = 1;
    keepers.choose(hens, 'poppy');
    expect(player.stock.room('egg', 'home')).toBe(0);
    for (let i = 0; i < 100; i++) home.pass(1);
    expect(keepers.whyNot(hens)).toBe('full');
    expect(hens.barn.animals[0]!.ready).toBe(1);
  });
  it('works through a night with the game closed, and tells about it', () => {
    const { game, keepers, hens, player } = start({ carrot: 40 });
    keepers.choose(hens, 'poppy');
    const { kept, animals } = game.away(1.2 * HOUR);
    // Two hens, an egg every ten minutes. Nobody is there in the minute that it is laid.
    expect(kept).toHaveLength(1);
    const { brought, used, id, why } = kept[0]!;
    expect([id, why]).toEqual(['poppy', null]);
    expect(brought.egg).toBeGreaterThanOrEqual(12);
    expect(player.stock.chest.egg).toBe(brought.egg);
    expect(player.stock.chest.carrot).toBe(40 - used.carrot!);
    expect(animals.egg).toBeUndefined();
  });
  it('stops when the chest is full, however long nobody comes', () => {
    const { game, keepers, hens, sheep, player } = start({ carrot: 40, wheat: 40 });
    keepers.choose(hens, 'poppy');
    const { kept, animals } = game.away(400 * HOUR);
    expect(kept[0]!.why).toBe('full');
    expect(player.stock.room('egg', 'home')).toBeLessThan(12);
    // Nobody looks after the sheep, and nobody fed them.
    expect(sheep.barn.animals.every(({ ready }) => !ready)).toBe(true);
    expect(animals.egg).toBeGreaterThan(0);
  });
  it('gets more from the animals that it loves', () => {
    const eggs = (id: 'poppy' | 'fern') => {
      let n = 0;
      for (let seed = 1; seed < 9; seed++) {
        const { home, keepers, hens } = start({}, seed);
        keepers.choose(hens, id);
        for (let i = 0; i < 40; i++) {
          const [critter] = home.livestock.of(hens);
          critter!.state.ready = 1;
          home.player.stock.chest.egg = 0;
          n += keepers.take(critter!);
        }
      }
      return n / 320;
    };
    expect(eggs('fern')).toBe(1);
    expect(eggs('poppy')).toBeCloseTo(1 + KEEPER.fond, 1);
  });
  it('is saved with the home', () => {
    const { game, keepers, hens } = start();
    keepers.choose(hens, 'poppy');
    keepers.allow(hens, 'pumpkin', false);
    keepers.feed(hens, 'carrot');
    const data = { ...defaultSave(), ...game.save() };
    const load = () => parseSave(data).home.pieces.find((p) => p.barn)!.barn!;
    expect(load().care).toEqual({
      by: 'poppy',
      not: ['pumpkin'],
      brought: {},
      used: { carrot: 6 },
    });
  });
  it('waits at a shed without animals, and says why a cow cannot come along', () => {
    const { home } = start();
    const at = { x: 30, z: 8 };
    expect(home.livestock.whyStays(at)).toBe('noShed');
  });
});
