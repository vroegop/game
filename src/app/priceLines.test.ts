import { describe, expect, it } from 'vitest';
import { newGame, Game } from '../core/game';
import { GOOD_IDS } from '../core/data';
import { Rng } from '../core/rng';
import { linesOf } from './priceLines';

describe('the card that explains a price', () => {
  const { stock } = new Game(newGame(), new Rng(1)).player;

  it('names what is missing first, and how much of it', () => {
    for (let i = 0; i < 8; i++) stock.pick('wood');
    const [first, second, ...rest] = linesOf({ goods: { wood: 8, tin: 2 } }, stock);
    expect(rest).toEqual([]);
    expect(first).toMatchObject({ name: 'Tin ore', has: 0, needs: 2, missing: 2 });
    expect(second).toMatchObject({ name: 'Wood', has: 8, missing: 0 });
  });

  it('counts gems and coins like goods', () => {
    const lines = linesOf({ gems: stock.gems + 3, coins: stock.coins + 5 }, stock);
    expect(lines.map(({ name, missing }) => [name, missing])).toEqual([
      ['Gems', 3],
      ['Coins', 5],
    ]);
  });

  it('says for every good where it comes from', () => {
    for (const good of GOOD_IDS) expect(linesOf({ goods: { [good]: 1 } }, stock)[0]!.from).not.toBe('');
  });
});
