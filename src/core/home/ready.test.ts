import { describe, expect, it } from 'vitest';
import { cropInfo, JOBS } from '../data';
import { Game, newGame, type GameState } from '../game';
import { snap } from '../rules/grid';
import { Rng } from '../rng';
import { comingUp } from './ready';

const game = (change: (state: GameState) => void = () => undefined) => {
  const state = newGame();
  change(state);
  return new Game(state, new Rng(1));
};

describe('what will be ready later', () => {
  it('is nothing in a new game', () => {
    expect(comingUp(game().home)).toEqual([]);
  });
  it('is the last bar and the last crop, and no crop that is ripe already', () => {
    const { time } = JOBS.ore;
    const { seconds } = cropInfo('carrot');
    const soil = { tilled: true, crop: 'carrot' as const, wet: false, seeds: false, perfect: false };
    const { home } = game(({ home }) => {
      home.pieces = [
        { id: 'furnace', ...snap('thing', 1, 1, 0), furnace: { queue: ['ore', 'ore'], left: 10, out: [] } },
        { id: 'field', ...snap('thing', -9, 1, 0), soil: { ...soil, left: 0 } },
        { id: 'field', ...snap('thing', -7, 1, 0), soil: { ...soil, left: seconds } },
      ];
    });
    const ready = comingUp(home);
    expect(ready).toContainEqual({ what: 'bars', seconds: 10 + time });
    expect(ready).toContainEqual({ what: 'crops', seconds });
    expect(ready).toHaveLength(2);
    // It is right: after that time nothing is on its way.
    home.away(Math.max(seconds, 10 + time));
    expect(comingUp(home)).toEqual([]);
  });
});
