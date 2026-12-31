import { describe, expect, it } from 'vitest';
import { QUEST_IDS } from '../data';
import { Game, newGame, type GameState } from '../game';
import { Rng } from '../rng';
import { todoOf } from './todo';
import { wearing } from '../rules/items';

/** After the first night, with a chest and another quest that is followed. */
function start(change: (state: GameState) => void = () => undefined) {
  const state = newGame();
  state.player.items = wearing({ axe: 1, pick: 1 });
  state.player.quests = {
    counts: {},
    done: ['flint', 'tree', 'pick', 'stone', 'room', 'bed', 'chest', 'sleep'],
    pinned: 'smelt',
  };
  state.player.stock = { ...state.player.stock, hasChest: true, chest: {} };
  change(state);
  const { home } = new Game(state, new Rng(1));
  return home;
}

describe('the checklist of a quest', () => {
  it('shows every step of the red mill, and what the current one still needs', () => {
    expect(todoOf(start(), 'mendMill')).toEqual([
      { text: 'Cut up the old sails', done: false },
      { text: 'Bring', done: false, goods: { wood: 30 } },
      { text: 'A helper builds with it', done: false },
      { text: 'Bring', done: false, goods: { bar: 4 } },
      { text: 'A helper builds with it', done: false },
      { text: 'Release the brake', done: false },
    ]);
    const begun = start((s) => (s.home.repairs = { mill: { step: 1, left: { wood: 12 }, blows: 0 } }));
    expect(todoOf(begun, 'mendMill').slice(0, 4)).toEqual([
      { text: 'Cut up the old sails', done: true },
      { text: 'Bring', done: false, goods: { wood: 12 } },
      { text: 'A helper builds with it', done: false },
      { text: 'Bring', done: false, goods: { bar: 4 } },
    ]);
  });
  it('does not give away landmarks that nobody found yet', () => {
    const home = start((s) => (s.home.map.found = ['mill']));
    expect(todoOf(home, 'landmarks')).toEqual([
      { text: 'The Red Mill', done: true },
      { text: '4 still to find', done: false },
    ]);
  });
  it('counts the upgrades that a second furnace waits for', () => {
    const home = start((s) => (s.home.works.levels.furnace = 3));
    expect(todoOf(home, 'secondfurnace')).toEqual([
      { text: 'Make your furnace larger', done: false, count: 3, of: 4 },
      { text: 'Build one at another campfire', done: false },
    ]);
  });
  it('shows every skill that a metal waits for', () => {
    const home = start((s) => {
      s.player.xp.smelting = 1039;
      s.player.stock.chest = { steelbar: 1 };
      s.player.stock.hasChest = true;
    });
    expect(todoOf(home, 'steel')).toEqual([
      { text: 'Smelting level', done: false, count: 10, of: 30 },
      { text: 'Smelt a steel bar', done: true },
      { text: 'Smithing level', done: false, count: 1, of: 30 },
      { text: 'Strength level', done: false, count: 1, of: 15 },
      { text: 'Forge something from steel', done: false },
    ]);
  });
  it('knows what to say about every quest, also when it is far away', () => {
    const home = start();
    for (const id of QUEST_IDS) {
      expect(() => home.guide.next(id), id).not.toThrow();
      expect(
        todoOf(home, id).every(({ text }) => text),
        id,
      ).toBe(true);
    }
  });
});

describe('the next step of a quest that is not followed', () => {
  const next = (wood: number, step: number, left: number) =>
    start((s) => {
      s.player.stock.chest = { wood };
      s.home.repairs = { mill: { step, left: left ? { wood: left } : {}, blows: step ? 0 : 7 } };
    }).guide.next('mendMill');

  it('goes from the work at the ruin to what it needs, and back to bring it', () => {
    const landmark = { type: 'place', id: 'mill' };
    expect(next(0, 0, 0)).toMatchObject({
      step: { do: 'work', at: 'mill', label: 'Cut up the old sails' },
      landmark,
    });
    expect(next(5, 1, 12).step).toEqual({ do: 'get', goods: { wood: 7 } });
    expect(next(12, 1, 12)).toMatchObject({ step: { do: 'bring', to: 'mill' }, landmark });
  });
  it('leaves the followed quest as it is', () => {
    const home = start();
    const before = home.guide.next();
    home.guide.next('mendMill');
    expect(home.guide.next()).toEqual(before);
    expect(home.player.quests.pinned).toBe('smelt');
  });
});
