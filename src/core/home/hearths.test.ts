import { describe, expect, it } from 'vitest';
import { FIRE, PIECES, QUEST_IDS, type PieceId } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { Rng } from '../rng';
import { snap } from '../rules/grid';
import { defaultSave, migrations, parseSave, SAVE_VERSION } from '../save/schema';
import { CAMP } from './island';
import { FIRES, homeLayout } from './layout';
import { PLAYER } from './pieces';
import { wearing } from '../rules/items';

const DT = 1 / 60;
type Plan = readonly [PieceId, number, number, number];
const HOUSE: readonly Plan[] = [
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
/** Someone with a house and a bed by the first fire, and no trees around that distract the hero. */
function start(change: (state: GameState) => void = () => undefined) {
  const state = newGame();
  const { player, home: at } = state;
  Object.assign(player.items.worn, wearing({ axe: 2, pick: 2 }).worn);
  player.quests.done = QUEST_IDS.slice(0, QUEST_IDS.indexOf('sleep') + 1);
  player.quests.done.push('smelt', 'forge');
  player.quests.counts = { forge: 1, sleep: 1, bed: 1, bar: 3 };
  player.stock.hasChest = true;
  player.stock.chest = { wood: 20 };
  player.energy.nights = 3;
  const { trees, rocks } = homeLayout();
  at.felled = trees.map((_, i) => i);
  at.mined = rocks.map((_, i) => i);
  for (const [id, x, z, turn] of HOUSE)
    at.pieces.push({ id, ...snap(PIECES[id].kind, x, z, turn), ...(id === 'bed' ? { owner: PLAYER } : {}) });
  change(state);
  const events = new Emitter<GameEvents>();
  const game = new Game(state, new Rng(1), events);
  const { home } = game;
  home.playing = true;
  const low: number[] = [];
  events.on('campfireLow', ({ nights }) => low.push(nights));
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += DT) game.step(DT);
  };
  const goToBed = () => {
    game.player.energy.left = 30;
    home.hero.place(home.ownBed!);
    run(0.2);
  };
  const night = () => {
    goToBed();
    expect(home.offer).toMatchObject({ id: 'sleep', ready: true });
    home.accept();
    run(14);
    expect(home.night.now).toBeNull();
  };
  const goToFire = () => {
    home.hero.place({ x: CAMP.x + 1.7, z: CAMP.z });
    run(0.6);
  };
  return { game, home, player: game.player, low, run, night, goToBed, goToFire };
}
const withWood = (wood: number) => (state: GameState) =>
  void (state.home.hearths = [{ x: CAMP.x, z: CAMP.z, wood }]);

describe('a campfire', () => {
  it('burns by itself until the player has a home beside it', () => {
    const { home } = start((s) => (s.home.pieces = []));
    expect(home.hearths.list).toEqual([]);
    expect(FIRES.every((fire) => home.hearths.isLit(fire))).toBe(true);
    const settled = start().home.hearths;
    expect(settled.list).toEqual([{ x: CAMP.x, z: CAMP.z, wood: FIRE.first }]);
    // Fires in the wild ask for nothing.
    expect(settled.at(FIRES[1]!)).toBeNull();
  });

  it('burns two wood a day, warns, and goes out', () => {
    const { home, night, low } = start();
    const { own } = home.hearths;
    const left: number[] = [];
    while (own!.wood) {
      night();
      left.push(own!.wood);
    }
    expect(left).toEqual([4, 2, 0]);
    expect(low).toEqual([1, 0]);
  });

  it('has to burn before the player can sleep, cook or rest, and nothing built is lost', () => {
    const { home, player, goToBed, goToFire, run } = start((s) => {
      withWood(0)(s);
      s.player.stock.chest.fish = 3;
    });
    const { hearths, night, camps } = home;
    goToBed();
    expect(home.offer).toMatchObject({ id: 'sleep', ready: false });
    home.accept();
    expect(night.now).toBeNull();
    expect(home.guide.next()).toMatchObject({ step: { do: 'light' }, landmark: { type: 'camp' } });
    // Another quest in the list still tells its own next step.
    const other = QUEST_IDS.findLast((id) => id !== player.quests.pinned)!;
    expect(home.guide.next(other).step).not.toEqual({ do: 'light' });
    expect(camps.at(CAMP)!.open).toBe(true);
    goToFire();
    expect(home.kitchen.atFire).toBe(false);
    expect(night.canRest).toBe(false);
    expect(home.offer).toMatchObject({ id: 'light', cost: { wood: 2 }, ready: true });
    home.accept();
    run(4);
    expect(hearths.own!.wood).toBe(2);
    expect(player.stock.count('wood')).toBe(18);
    expect(home.kitchen.atFire).toBe(true);
    goToBed();
    expect(home.offer).toMatchObject({ id: 'sleep', ready: true });
  });

  it('is not lit when the hero walks away, and costs nothing then', () => {
    const { home, player, goToFire, run } = start(withWood(0));
    goToFire();
    home.accept();
    run(0.2);
    home.input.amount = 1;
    run(0.5);
    home.input.amount = 0;
    run(3);
    expect(home.hearths.own!.wood).toBe(0);
    expect(player.stock.count('wood')).toBe(20);
  });

  it('shows the way to wood when there is none to light it', () => {
    const { home, goToBed } = start((s) => {
      withWood(0)(s);
      s.player.stock.chest = {};
      s.home.felled = [];
    });
    goToBed();
    expect(home.guide.next()).toMatchObject({ step: { do: 'get', goods: { wood: 2 } } });
    expect(home.guide.landmark()).not.toBeNull();
  });

  it('takes wood one by one or all at once, up to ten', () => {
    const { home, player, goToFire } = start(withWood(4));
    const { hearths } = home;
    expect(hearths.add('wood')).toBe(false);
    goToFire();
    expect(home.menu).toMatchObject({ id: 'campfire' });
    expect(hearths.add('wood')).toBe(true);
    expect(hearths.own!.wood).toBe(5);
    expect(hearths.add('stone')).toBe(false);
    expect(hearths.fill()).toBe(true);
    expect(hearths.own!.wood).toBe(FIRE.holds);
    expect(player.stock.count('wood')).toBe(14);
    expect([hearths.fill(), hearths.add('wood')]).toEqual([false, false]);
    expect(player.stock.count('wood')).toBe(14);
    // It lasts for five nights.
    expect(hearths.nights(hearths.own!)).toBe(5);
  });

  it('keeps the button to cook beside its menu, and without the menu', () => {
    const { home, goToFire, run } = start((s) => {
      withWood(4)(s);
      s.player.stock.chest.fish = 3;
    });
    let kitchens = 0;
    home.events.on('kitchenOpened', () => (kitchens += 1));
    goToFire();
    expect(home.menu).toMatchObject({ id: 'campfire' });
    expect(home.beside).toMatchObject({ id: 'cook', ready: true });
    home.accept(home.beside);
    home.closeMenu();
    run(0.3);
    expect([home.menu, home.beside]).toEqual([null, null]);
    expect(home.offer).toMatchObject({ id: 'cook' });
    home.accept();
    expect(kitchens).toBe(2);
    // Only a fire that needs wood has a menu.
    home.hero.place({ x: FIRES[1]!.x + 1.7, z: FIRES[1]!.z });
    run(0.6);
    expect(home.menu).toBeNull();
    expect(home.offer).toMatchObject({ id: 'cook' });
  });

  it('burns better wood for longer, but only when the player picks it', () => {
    const { home, player, goToFire } = start(withWood(4));
    const { hearths } = home;
    goToFire();
    player.stock.chest.oak = 5;
    player.stock.chest.wood = 0;
    expect(hearths.fill()).toBe(false);
    expect(hearths.fuels).toEqual(['wood', 'oak']);
    expect(hearths.add('oak')).toBe(true);
    expect(hearths.own!.wood).toBe(6);
  });
  it('is saved with its wood, and older saves start with some', () => {
    const { game, home, night } = start();
    night();
    const saved = parseSave(JSON.parse(JSON.stringify({ ...defaultSave(), ...game.save() })));
    expect(new Game(saved, new Rng(1)).home.hearths.save()).toEqual(home.hearths.save());
    expect(saved.home.hearths[0]!.wood).toBe(4);
    Reflect.deleteProperty(saved.home, 'hearths');
    let data: unknown = { ...saved, player: { ...saved.player, gear: {} } };
    for (let version = 33; version < SAVE_VERSION; version++) data = migrations[version]!(data);
    expect(new Game(parseSave(data), new Rng(1)).home.hearths.own!.wood).toBe(FIRE.first);
  });
});
