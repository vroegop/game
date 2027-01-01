import { describe, expect, it } from 'vitest';
import { isleInfo, isletInfo, QUICK_MOVE, quickMovePrice, waystoneAt } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance } from '../math';
import { Rng } from '../rng';
import { snap } from '../rules/grid';
import { START } from './island';
import { LANDMARK_SPOTS } from './layout';
import { PLAYER } from './pieces';
import { mooringOf } from './sea';

const HOUR = QUICK_MOVE.cools;
function start(change: (state: GameState) => void = () => undefined) {
  const state = newGame();
  state.player.stock.gems = 100;
  state.home.map.found = ['mill'];
  state.home.map.stones = ['fjord', 'palm', 'dune'];
  change(state);
  const events = new Emitter<GameEvents>();
  const game = new Game(state, new Rng(1), events);
  game.home.playing = true;
  const keys = () => game.home.quickMoves.list.map(({ key }) => key);
  return { game, home: game.home, moves: game.home.quickMoves, stock: game.player.stock, events, keys };
}

describe('quick moves', () => {
  it('bring the hero to a landmark and back, with a full backpack', () => {
    const { home, moves, stock } = start((s) => (s.player.stock.pack = { stone: 20 }));
    expect(stock.packFull).toBe(true);
    expect(moves.go('mill')).toBe(true);
    expect(distance(home.hero.position, LANDMARK_SPOTS.mill.fire)).toBeLessThan(7);
    expect(home.isBlocked(home.hero.position, 0.3)).toBe(false);
    expect(moves.go('home')).toBe(true);
    expect(distance(home.hero.position, START)).toBeLessThan(12);
    expect(stock.count('stone')).toBe(20);
  });

  it('cost 5 gems, twice as much every time, and half as much after every hour', () => {
    const { game, moves, stock } = start();
    const paid = ['mill', 'home', 'fjord', 'home'].map((key) => {
      const before = stock.gems;
      expect(moves.go(key)).toBe(true);
      return before - stock.gems;
    });
    expect(paid).toEqual([5, 10, 20, 40]);
    expect(moves.price).toBe(80);
    moves.pass(HOUR - 1);
    expect([moves.price, moves.cheaperIn]).toEqual([80, 1]);
    moves.pass(1);
    expect([moves.price, moves.cheaperIn]).toEqual([40, HOUR]);
    // The game may be closed meanwhile.
    game.away(2 * HOUR);
    expect(moves.price).toBe(10);
    moves.pass(100 * HOUR);
    expect([moves.price, moves.cheaperIn]).toEqual([quickMovePrice(0), null]);
  });

  it('tell several homes apart', () => {
    const { home, moves } = start();
    const bed = (x: number, z: number) =>
      home.pieces.add({ id: 'bed', ...snap('thing', x, z, 0), owner: PLAYER });
    const names = () => moves.list.filter(({ type }) => type === 'home').map(({ name }) => name);
    bed(6, 2);
    expect(names()).toEqual(['Home']);
    bed(8, 2);
    expect(names()).toEqual(['Home, Harbor Vale 1', 'Home, Harbor Vale 2']);
  });

  it('do nothing without enough gems, or for who is there already', () => {
    const { home, moves, stock } = start((s) => (s.player.stock.gems = 4));
    const before = { ...home.hero.position };
    expect(moves.go('mill')).toBe(false);
    expect(home.hero.position).toMatchObject(before);
    stock.addGems(6);
    expect(moves.go('home')).toBe(false);
    expect([stock.gems, moves.price]).toEqual([10, 5]);
  });

  it('never cross the sea', () => {
    const { home, moves, keys } = start((s) => {
      s.home.dock = {};
      s.home.boat = { id: 'sailboat', ...mooringOf('sailboat'), level: 0, damaged: false };
    });
    expect(keys()).toEqual(['home', 'mill', 'fjord', 'boat']);
    const [x, z] = isleInfo('golden').fire;
    home.hero.place({ x, z: z + 3 });
    home.plants.outer.golden.known = true;
    expect(keys()).toEqual(['shore', 'palm', 'dune']);
    expect([moves.go('home'), moves.go('mill'), moves.go('boat')]).toEqual([false, false, false]);
    expect(moves.go('dune')).toBe(true);
    expect(distance(home.hero.position, waystoneAt('dune'))).toBeLessThan(7);
  });

  it('do not work on islets and on board', () => {
    const { home, moves, keys } = start((s) => {
      s.home.dock = {};
      s.home.boat = { id: 'raft', ...mooringOf('raft'), level: 0, damaged: false };
    });
    const [x, z] = isletInfo('copper').at;
    home.hero.place({ x, z });
    expect(keys()).toEqual([]);
    expect(moves.problem).not.toBe('');
  });

  it('lead to the shore beside the boat', () => {
    const { home, moves } = start((s) => {
      s.home.dock = {};
      s.home.boat = { id: 'raft', ...mooringOf('raft'), level: 0, damaged: false };
    });
    expect(moves.go('boat')).toBe(true);
    expect(distance(home.hero.position, home.boat.body.position)).toBeLessThan(9);
  });

  it('are remembered with their price', () => {
    const { game, moves } = start();
    moves.go('mill');
    moves.pass(60);
    const again = start((s) => (s.home = game.save().home));
    expect([again.moves.price, again.moves.cheaperIn]).toEqual([10, HOUR - 60]);
  });
});
