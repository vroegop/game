import { describe, expect, it } from 'vitest';
import { BOND, INVITE, LIVESTOCK, LIVESTOCK_IDS, YOUNG, type GoodId, type LivestockId } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance } from '../math';
import { Rng } from '../rng';
import { snap } from '../rules/grid';
import { wearing } from '../rules/items';
import {
  coinsFor,
  dawnAt,
  heartsOf,
  isHungry,
  newAnimal,
  passBarn,
  pet,
  type BarnState,
} from '../rules/livestock';
import { xpAfter } from '../rules/skills';
import { defaultSave, parseSave } from '../save/schema';

const DT = 1 / 60;
const xpFor = (level: number) =>
  Array.from({ length: level - 1 }, (_, i) => xpAfter(i + 1)).reduce((a, b) => a + b, 0) + 1;
const barnOf = (who: LivestockId, n: number, feed = 0): BarnState => {
  const barn: BarnState = { feed, animals: [] };
  const rng = new Rng(1);
  for (let i = 0; i < n; i++) barn.animals.push(newAnimal(who, 0, barn.animals, rng));
  return barn;
};

describe('a home for animals', () => {
  it('gives something for what was eaten, and stops when nobody comes for it', () => {
    const { every, holds, eats } = LIVESTOCK.hen;
    const barn = barnOf('hen', 2, 24);
    expect(passBarn('hen', barn, every - 1).ready).toBe(0);
    expect(passBarn('hen', barn, 1).ready).toBe(2);
    passBarn('hen', barn, every * 50);
    expect(barn.animals.map(({ ready }) => ready)).toEqual([holds, holds]);
    expect(barn.feed).toBe(24 - 2 * holds * eats);
  });
  it('only stops giving when the trough is empty, and goes on with the next crop', () => {
    const barn = barnOf('sheep', 2, 3);
    passBarn('sheep', barn, 9e5);
    expect(barn.animals.map(({ ready }) => ready)).toEqual([1, 0]);
    barn.feed = 3;
    passBarn('sheep', barn, LIVESTOCK.sheep.every);
    expect(barn.animals.map(({ ready }) => ready)).toEqual([1, 1]);
  });
  it('is only hungry when somebody would eat, and not right after the last bite', () => {
    const barn = barnOf('hen', 2);
    expect(isHungry('hen', barn)).toBe(true);
    barn.feed = 2;
    expect(passBarn('hen', barn, 1).ready).toBe(0);
    expect([barn.feed, isHungry('hen', barn)]).toEqual([0, false]);
    passBarn('hen', barn, LIVESTOCK.hen.every);
    expect(isHungry('hen', barn)).toBe(true);
  });
  it('comes to the same in one step or in many', () => {
    const [once, often] = [barnOf('hen', 3, 20), barnOf('hen', 3, 20)];
    once.animals[2]!.grows = often.animals[2]!.grows = 700;
    passBarn('hen', once, 2000);
    for (let i = 0; i < 4000; i++) passBarn('hen', often, 0.5);
    expect(often.feed).toBe(once.feed);
    expect(often.animals.map(({ ready }) => ready)).toEqual(once.animals.map(({ ready }) => ready));
  });
  it('has a young one some mornings, when there are two with food and a free place', () => {
    const rng = new Rng(3);
    const nights = (barn: BarnState, places: number) =>
      Array.from({ length: 200 }, () => {
        barn.animals.length = Math.min(barn.animals.length, 2);
        return dawnAt('hen', barn, places, rng);
      }).filter(Boolean);
    expect(nights(barnOf('hen', 2, 0), 3)).toHaveLength(0);
    expect(nights(barnOf('hen', 1, 5), 3)).toHaveLength(0);
    expect(nights(barnOf('hen', 2, 5), 2)).toHaveLength(0);
    const born = nights(barnOf('hen', 2, 5), 3);
    expect(born.length / 200).toBeCloseTo(YOUNG.chance, 1);
    expect(born[0]).toMatchObject({ born: true, grows: LIVESTOCK.hen.grows });
  });
  it('makes friends with petting, a heart at a time', () => {
    const [hen] = barnOf('hen', 1).animals;
    const hearts = Array.from({ length: 20 }, () => pet(hen!)).filter(Boolean);
    expect(hearts).toHaveLength(BOND.hearts);
    expect(heartsOf(hen!)).toBe(BOND.hearts);
  });
  it('sells only what was born there, and a rare one for more', () => {
    const [hen] = barnOf('hen', 1).animals;
    expect(coinsFor('hen', hen!)).toBe(0);
    expect(coinsFor('hen', { ...hen!, born: true })).toBe(12);
    expect(coinsFor('hen', { ...hen!, born: true, coat: YOUNG.coats - 1 })).toBe(48);
  });
});

function start(who: LivestockId, change: (s: GameState) => void = () => undefined) {
  const state = newGame();
  Object.assign(state.player.items.worn, wearing({ axe: 2 }).worn);
  state.player.xp.farming = xpFor(14);
  state.home.loose = [];
  const { home: id, first } = LIVESTOCK[who];
  const barn = barnOf(who, first || 2);
  state.home.pieces.push({ id, ...snap('thing', -7, -5, 0), barn });
  change(state);
  const events = new Emitter<GameEvents>();
  const heard: (keyof GameEvents)[] = [];
  for (const type of ['animalGave', 'animalPetted', 'refused', 'animalLeft', 'cowInvited'] as const)
    events.on(type, () => heard.push(type));
  const game = new Game(state, new Rng(5), events);
  const { home, player } = game;
  home.playing = true;
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += DT) game.step(DT);
  };
  const piece = home.pieces.list.find((p) => p.id === id)!;
  const visit = (at = { x: piece.x, z: piece.z + 1.6 }) => {
    home.hero.place(at);
    home.input.amount = 0.2;
    game.step(DT);
    home.input.amount = 0;
    run(0.3);
  };
  const has = (good: GoodId) =>
    player.stock.count(good) + home.loose.filter((item) => item.what === good).length;
  const { livestock } = home;
  return { game, home, player, heard, run, visit, has, livestock, barn: livestock.barns[0]! };
}

describe('animals at home', () => {
  it.each(LIVESTOCK_IDS)('%s stay close to where they live, out of houses and water', (who) => {
    const { home, livestock, barn, run } = start(who);
    for (let i = 0; i < 20; i++) {
      run(3);
      for (const { body } of livestock.list) {
        expect(distance(body.position, barn)).toBeLessThan(LIVESTOCK[who].roams + 1.5);
        expect(home.isBlocked(body.position, 0.05)).toBe(false);
      }
    }
  });
  it('have a page in the build menu, with one of each home for a campfire', () => {
    const { home } = start('hen', (s) => {
      Object.assign(s.player.items.worn, wearing({ hoe: 2 }).worn);
      s.player.xp.farming = xpFor(14);
      s.player.quests.done.push('sleep');
    });
    const { open, later } = home.builder.menu.page('animals');
    expect(open).toEqual(['sheepfold', 'cowshed']);
    expect(later).toEqual([]);
  });
  it('eat what the player puts in the trough, and no onions', () => {
    const { home, player, visit, livestock, barn } = start('hen', (s) => {
      s.player.stock.pack = { carrot: 2, onion: 3, wheat: 1 };
    });
    home.setAutoWork(false);
    visit();
    expect(home.menu).toMatchObject({ id: 'barn', piece: barn });
    expect(livestock.feeds).toContain('wheat');
    expect(livestock.feeds).not.toContain('onion');
    livestock.add('wheat');
    expect(barn.barn.feed).toBe(10);
    livestock.fill();
    expect(barn.barn.feed).toBe(14);
    expect(player.stock.count('carrot')).toBe(0);
  });
  it('wait for the hero, who takes what they have and pets every one', () => {
    const { home, player, visit, livestock, barn, run, has, heard } = start('hen');
    home.setAutoWork(false);
    for (const hen of barn.barn.animals) hen.ready = 2;
    visit();
    expect(livestock.lookAfter(barn)).toBe(true);
    run(12);
    expect(livestock.busy).toBe(false);
    expect(has('egg')).toBe(4);
    expect(livestock.chores(barn)).toEqual({ pets: 0, goods: 0 });
    expect(heard.filter((type) => type === 'animalPetted')).toHaveLength(2);
    expect(player.quests.did('egg')).toBeTruthy();
    expect(livestock.lookAfter(barn)).toBe(false);
  });
  it('are looked after without a menu where the hero stops, unless that is switched off', () => {
    /** Away from their home, or its menu opens. */
    const meet = ({ livestock, visit, run }: ReturnType<typeof start>) => {
      const { body } = livestock.list[0]!;
      body.place({ x: -7, z: -1 });
      visit({ x: -6, z: -1 });
      run(1.5);
    };
    const on = start('sheep');
    meet(on);
    expect(on.heard).toContain('animalPetted');
    const off = start('sheep');
    off.home.setAutoWork(false);
    meet(off);
    expect(off.heard).toEqual([]);
  });
  it('never hold up who walks', () => {
    const { home, livestock, run } = start('cow');
    const cow = livestock.list[0]!;
    const { x, z } = cow.body.position;
    home.hero.place({ x: x - 2, z });
    Object.assign(home.input, { heading: Math.PI / 2, amount: 1 });
    run(0.7);
    expect(home.hero.position.x).toBeGreaterThan(x + 0.5);
  });
  it('let their home move, but not be taken down', () => {
    const { home, barn, run, livestock } = start('hen');
    expect(home.takePiece(barn)).toBe('Animals live here');
    home.movePiece(barn, snap('thing', 7, 9, 0));
    run(0.1);
    for (const { body } of livestock.list) expect(distance(body.position, barn)).toBeLessThan(5);
  });
  it('come with their home, and a cow comes from the wild for carrots', () => {
    const { home, livestock, heard, barn, player } = start('cow', (s) => {
      s.player.stock.pack = { ...INVITE };
      s.home.pieces[0]!.barn!.animals.length = 1;
    });
    const [cow] = home.herds.list[0]!.cows;
    expect(home.herds.invite(cow)).toBe(true);
    expect([cow!.stands, barn.barn.animals.length, player.stock.count('carrot')]).toEqual([false, 2, 0]);
    expect(barn.barn.animals[1]!.coat).toBe(cow!.coat);
    expect(heard).toContain('cowInvited');
    expect(livestock.list).toHaveLength(2);
  });
  it('stay in the wild without a place, and say why', () => {
    const { home, livestock, barn, player } = start('cow');
    const cow = home.herds.list[0]!.cows[0]!;
    Object.assign(player.stock.pack, { carrot: 6 });
    const first = barn.barn.animals[0]!;
    while (livestock.whyStays(cow.body.position) === null) barn.barn.animals.push({ ...first });
    expect(livestock.whyStays(cow.body.position)).toBe('full');
    home.pieces.list.splice(home.pieces.list.indexOf(barn), 1);
    home.pieces.version += 1;
    expect(livestock.whyStays(cow.body.position)).toBe('noShed');
    let why = '';
    home.events.on('cowStays', (event) => (why = event.why));
    expect(home.herds.invite(cow)).toBe(false);
    expect([cow.stands, player.stock.count('carrot')]).toEqual([true, 6]);
    expect(why).toBe('noShed');
  });
  it('move to the village for coins when they were born here', () => {
    const { livestock, barn, player } = start('hen');
    const [one, two] = barn.barn.animals;
    one!.born = true;
    expect(livestock.giveAway(barn, one!)).toBe(12);
    expect(player.stock.coins).toBe(12);
    two!.grows = 5;
    expect(livestock.giveAway(barn, two!)).toBeNull();
    expect(livestock.list).toHaveLength(1);
  });
  it('go on while the game is closed, and are saved', () => {
    const { game, home, barn } = start('sheep');
    barn.barn.feed = 36;
    expect(home.away(3600 * 5).animals).toEqual({ wool: 4 });
    const save = defaultSave();
    Object.assign(save, game.save());
    const { home: again } = parseSave(JSON.parse(JSON.stringify(save)));
    expect(again.pieces[0]!.barn).toEqual(barn.barn);
  });
});

describe('a home for animals that stands where nothing may stand any more', () => {
  it('moves over with everybody in it', () => {
    const state = newGame();
    const barn = barnOf('hen', 3, 12);
    // In the river.
    state.home.pieces = [{ id: 'henhouse', ...snap('thing', 17, -15, 0), barn }];
    const { home } = new Game(structuredClone(state), new Rng(1));
    const [moved] = home.pieces.list.filter(({ id }) => id === 'henhouse');
    expect(moved!.key).not.toBe(state.home.pieces[0]!.key);
    expect(moved!.barn).toMatchObject({ feed: 12, animals: barn.animals.map(({ ready }) => ({ ready })) });
  });
});
