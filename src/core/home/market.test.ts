import { describe, expect, it } from 'vitest';
import {
  ARROWS,
  arrowCost,
  canSell,
  coinsForGood,
  entries,
  FEATHERED,
  GOOD_IDS,
  isLight,
  isMeal,
  JOB_IDS,
  JOBS,
  KEPT,
  MARKET,
  MEAL_IDS,
  mealInfo,
  NAIL_BAR_IDS,
  NAILS,
  priceOfGoods,
  RUNE_IDS,
  RUNES,
  worthOf,
  worthOfAll,
  type GoodId,
  type Goods,
} from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { Rng } from '../rng';
import { Market, type MarketState } from './market';

function start(change: (state: GameState) => void = () => undefined, market?: MarketState) {
  const state = newGame();
  state.player.stock.hasChest = true;
  change(state);
  const events = new Emitter<GameEvents>();
  const game = new Game(state, new Rng(3), events);
  return { game, events, home: game.home, player: game.player, market: new Market(game.home, market) };
}
const withGoods =
  (chest: Goods, pack: Goods = {}) =>
  (state: GameState) => {
    Object.assign(state.player.stock, { chest, pack });
  };

/** Everything that turns goods into other goods: what goes in, and what comes out. */
const RECIPES: readonly { cost: Goods; good: GoodId; n: number }[] = [
  ...JOB_IDS.map((id) => ({ cost: JOBS[id].needs, good: JOBS[id].gives, n: 1 })),
  ...MEAL_IDS.map((id) => ({ cost: mealInfo(id).cost, good: id, n: 1 })),
  ...NAIL_BAR_IDS.map((id) => ({ cost: { [id]: 1 }, good: 'nails' as const, n: NAILS[id].gives })),
  ...NAIL_BAR_IDS.map((id) => ({ cost: arrowCost(id), good: 'arrow' as const, n: ARROWS[id].gives })),
  ...RUNE_IDS.map((id) => ({ cost: RUNES[id].cost, good: 'rune' as const, n: RUNES[id].gives })),
  { cost: FEATHERED.cost, good: 'featherarrow', n: FEATHERED.gives },
];

describe('prices', () => {
  it('are there for everything but what the player has only once', () => {
    for (const good of GOOD_IDS) {
      expect(canSell(good), good).toBe(!(KEPT as readonly GoodId[]).includes(good));
      if (canSell(good)) expect(worthOf(good), good).toBeGreaterThan(0);
    }
  });
  it('never let anybody earn by buying and selling again, not even what is wanted', () => {
    for (const good of GOOD_IDS)
      if (canSell(good)) expect(coinsForGood(good, true), good).toBeLessThan(priceOfGoods({ [good]: 1 }));
    for (const { cost, good, n } of RECIPES)
      expect(coinsForGood(good, !isLight(good)) * n, good).toBeLessThan(priceOfGoods(cost));
  });
  it('are higher for what was cooked and smelted than for what went into it', () => {
    for (const { cost, good } of RECIPES)
      if (isMeal(good) || JOB_IDS.some((id) => JOBS[id].gives === good))
        expect(worthOf(good), good).toBeGreaterThanOrEqual(worthOfAll(cost));
  });
});

describe('a market', () => {
  it('buys materials, food and other things out of the backpack and the chest', () => {
    const { market, player, events } = start(withGoods({ wood: 10, grilled: 2, ember: 1 }, { wood: 3 }));
    const sold: unknown[] = [];
    events.on('goodsSold', (e) => sold.push(e));
    expect(market.goods).toEqual(['wood', 'grilled']);
    const xp = player.xp.carrying;
    expect(market.sell('wood', 5)).toBe(5 * coinsForGood('wood'));
    expect([player.stock.pack.wood, player.stock.chest.wood]).toEqual([0, 8]);
    expect(player.stock.coins).toBe(5 * coinsForGood('wood'));
    expect(player.xp.carrying).toBe(xp);
    expect(player.quests.did('sell')).toBe(true);
    expect(sold).toHaveLength(1);
    expect(market.sell('ember', 1)).toBe(0);
    expect(market.sell('stone', 1)).toBe(0);
    // Never more than there is.
    expect(market.sell('grilled', 99)).toBe(2 * coinsForGood('grilled'));
  });
  it('pays half once it has plenty, and nothing for what is worth too little then', () => {
    const { market } = start(withGoods({ iron: 20, flint: 30 }, { iron: 10 }));
    const full = coinsForGood('iron');
    const coins = MARKET.plenty * full + 10 * Math.floor(full / 2);
    expect(market.coinsFor('iron', 30)).toBe(coins);
    // In two parts it brings the same.
    expect(market.sell('iron', 12) + market.sell('iron', 18)).toBe(coins);
    expect(market.priceOf('iron')).toBe(Math.floor(full / 2));
    expect(market.mostOf('flint')).toBe(MARKET.plenty);
    market.sell('flint', 30);
    expect([market.mostOf('flint'), market.priceOf('flint')]).toEqual([0, 0]);
    market.refresh();
    expect(market.priceOf('flint')).toBe(1);
  });
  it('gives back what was sold for the same coins, and forgets that it bought it', () => {
    const { market, player } = start(withGoods({ iron: 20, rune: 4 }, { iron: 5 }));
    const before = player.stock.coins;
    market.sell('iron', 15);
    market.sell('iron', 10);
    market.sell('rune', 4);
    expect(market.sold).toHaveLength(2);
    // The chest holds twenty, so the rest goes in the backpack, as long as that has room.
    player.stock.pack.wood = player.stock.carry;
    expect(market.problemWith(market.sold[1]!)).not.toBe('');
    expect(market.takeBack(1)).toBe(false);
    player.stock.pack.wood = 0;
    expect(market.takeBack(1)).toBe(true);
    expect([player.stock.chest.iron, player.stock.pack.iron]).toEqual([20, 5]);
    expect(market.takeBack(0)).toBe(true);
    expect(player.stock.coins).toBe(before);
    expect([player.stock.count('iron'), player.stock.count('rune')]).toEqual([25, 4]);
    expect(market.fullPriceFor('iron')).toBe(MARKET.plenty);
    market.sell('iron', 1);
    market.leave();
    expect(market.takeBack(0)).toBe(false);
  });
  it('pays more for what somebody waits for, mostly things that the player has', () => {
    const { market } = start(withGoods({ iron: 2, carrot: 2, stew: 2, rune: 5, carrotseed: 3 }));
    market.refresh();
    expect([...market.wanted].sort()).toEqual(['carrot', 'iron', 'stew']);
    expect(market.priceOf('iron')).toBe(coinsForGood('iron', true));
    const nobody = start().market;
    nobody.refresh();
    expect(nobody.wanted).toEqual(['wood', 'stone', 'ore']);
  });
  it('is one for each trader, and is saved', () => {
    const { market, game, home } = start(withGoods({ wood: 20 }));
    market.sell('wood', 20);
    const other = new Market(home);
    expect(other.fullPriceFor('wood')).toBe(MARKET.plenty);
    expect(new Market(home, market.save()).fullPriceFor('wood')).toBe(0);
    home.surprises.trader.settleIn();
    const { wanted } = home.surprises.trader.market;
    const again = new Game(structuredClone(game.save()), new Rng(1));
    expect(again.home.surprises.trader.market.wanted).toEqual(wanted);
  });
});

it('sells materials for coins, more kinds as the village grows', () => {
  const kinds = (trades: number) => {
    const { home } = start((state) => {
      state.player.quests.counts.trade = trades;
      for (const deed of ['oak', 'willow', 'iron', 'forge:bronze'] as const)
        state.player.quests.counts[deed] = 1;
    });
    home.surprises.trader.settleIn();
    const wares = home.surprises.trader.today!.wares!;
    return wares.filter(({ get }) =>
      entries(get.goods ?? {}).some(([good]) => !good.match(/worm|glow|seed/)),
    );
  };
  expect([kinds(0).length, kinds(5).length]).toEqual([2, 3]);
  for (const { get, coins } of kinds(0)) expect(coins).toBe(priceOfGoods(get.goods!));
});
