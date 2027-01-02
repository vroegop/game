import { describe, expect, it } from 'vitest';
import {
  CLIENT_IDS,
  clientInfo,
  FINISH_IDS,
  FINISHES,
  FORGE_BLOWS,
  ITEM_IDS,
  ORDER_BAR_IDS,
  ORDER_BOOK,
  ORDER_METALS,
  ORDER_WOODS,
  TRAIT_IDS,
  WOOD_IDS,
  worthOfAll,
} from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { Rng } from '../rng';
import { snap } from '../rules/grid';
import { wearing } from '../rules/items';
import { homeLayout } from './layout';
import { costOfOrder, shapeOf, type Recipe } from './orders';
import { hammer } from './testPilot';

const DT = 1 / 60;
const METAL_DEEDS = [
  'forge:bronze',
  'armor',
  'forge:steel',
  'forge:froststeel',
  'forge:embersteel',
  'forge:starmetal',
];
/** A smith beside an anvil and a chest, with Torben as a neighbour. */
function start(xp = 1e7, change: (state: GameState) => void = () => undefined, seed = 1) {
  const state = newGame();
  const { player, home } = state;
  player.items = wearing({ axe: 4, pick: 4 });
  player.xp.smithing = xp;
  player.quests.done = ['flint', 'tree', 'pick', 'stone', 'room', 'bed', 'chest', 'sleep', 'smelt', 'forge'];
  player.quests.counts = Object.fromEntries(
    ['forge', 'fine', ...METAL_DEEDS, ...WOOD_IDS].map((deed) => [deed, 1]),
  );
  home.folk.living = [{ id: 'torben', done: 0, favor: null, last: null }];
  const { trees, rocks } = homeLayout();
  home.felled = trees.map((_, i) => i);
  home.mined = rocks.map((_, i) => i);
  home.pieces.push({ id: 'anvil', ...snap('thing', 1, 3, 0) });
  change(state);
  const events = new Emitter<GameEvents>();
  const game = new Game(state, new Rng(seed), events);
  const { home: sim } = game;
  sim.playing = true;
  sim.orders.fill();
  sim.hero.place({ x: 1, z: 1.5 });
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += DT) game.step(DT);
  };
  return { game, home: sim, orders: sim.orders, player: game.player, events, run };
}
/** Every way to make something that the player knows. */
const recipes = ({ orders }: Pick<ReturnType<typeof start>, 'orders'>): Recipe[] =>
  orders.bars.flatMap((bar) =>
    orders.woods.flatMap((wood) =>
      FINISH_IDS.filter((id) => orders.knowsFinish(id)).map((finish) => ({ bar, wood, finish })),
    ),
  );

describe('the book of orders', () => {
  it('opens when Torben lives here, with three people in it', () => {
    expect(start().orders.open).toHaveLength(ORDER_BOOK.open);
    const alone = start(1e7, ({ home }) => (home.folk.living = []));
    expect(alone.orders.isOpen).toBe(false);
    expect(alone.orders.open).toEqual([]);
  });

  it('only asks for what can be made, at every level', () => {
    for (const xp of [0, 400, 3000, 20000, 1e7])
      for (let seed = 1; seed < 9; seed++) {
        const at = start(xp, undefined, seed);
        for (const order of at.orders.open) {
          const best = Math.max(...recipes(at).map((r) => at.orders.met(order, r, FORGE_BLOWS)));
          expect(best, `${order.client} at ${xp}`).toBe(2);
        }
      }
  });

  it('makes the parts a choice: hardly any way is right for an order', () => {
    const at = start();
    const all = recipes(at);
    for (const order of at.orders.open) {
      const right = all.filter((r) => at.orders.met(order, r, FORGE_BLOWS) === 2);
      expect(right.length).toBeLessThan(all.length / 4);
    }
  });

  it('pays once the metal was struck, and keeps the gear bag as it was', () => {
    const at = start();
    const { orders, home, player, events, run } = at;
    const order = orders.open[0]!;
    const recipe = recipes(at).find((r) => orders.met(order, r, FORGE_BLOWS) === 2)!;
    const cost = costOfOrder(clientInfo(order.client).thing, recipe);
    expect(home.smithy.forgeOrder(order, recipe)).toBe(false);
    player.stock.refund(cost);
    const done: GameEvents['orderDone'][] = [];
    events.on('orderDone', (e) => done.push(e));
    const { coins } = player.stock;
    const bag = player.items.bag.length;
    expect(home.smithy.forgeOrder(order, recipe)).toBe(true);
    hammer(home, run);
    run(1);
    expect(done).toMatchObject([{ client: order.client, met: 2, coins: order.coins, isFirst: true }]);
    expect(player.stock.coins).toBe(coins + order.coins);
    expect(player.items.bag).toHaveLength(bag);
    expect(orders.open).toHaveLength(ORDER_BOOK.open - 1);
    expect(orders.pleased).toEqual([order.client]);
    expect(player.quests.did('pleased')).toBe(true);
    // Nothing of it is left to be sold again.
    expect(player.stock.has({ [recipe.bar]: 6 })).toBe(false);
  });

  it('costs nothing when the player walks away', () => {
    const at = start();
    const { orders, home, player, run } = at;
    const order = orders.open[0]!;
    const recipe = recipes(at)[0]!;
    const cost = costOfOrder(clientInfo(order.client).thing, recipe);
    player.stock.refund(cost);
    home.smithy.forgeOrder(order, recipe);
    run(1);
    home.smithy.leave();
    run(1);
    expect(player.stock.has(cost)).toBe(true);
    expect(orders.open).toContain(order);
  });

  it('pays less when it is not what they wished for, and never nothing', () => {
    const { orders } = start();
    const order = { ...orders.open[0]!, needs: [99, 99] as [number, number] };
    orders.open[0] = order;
    const gone = orders.deliver(order, { bar: 'bar', wood: 'wood', finish: 'plain' }, 3)!;
    expect(gone.met).toBe(0);
    expect(gone.coins).toBe(Math.round(order.coins * ORDER_BOOK.pays[0]));
    expect(orders.pleased).toEqual([]);
    expect(orders.deliver(order, { bar: 'bar', wood: 'wood', finish: 'plain' }, 3)).toBeNull();
  });

  it('is full again in the morning, first with people who never got what they wished for', () => {
    const { orders, home } = start(1e7, ({ home }) => {
      home.orders.pleased = CLIENT_IDS.slice(0, 9);
    });
    expect(orders.open.map(({ client }) => client).sort()).toEqual([...CLIENT_IDS.slice(9)].sort());
    orders.open.splice(0, 2);
    home.folk.dawn();
    expect(orders.open).toHaveLength(ORDER_BOOK.open);
    expect(new Set(orders.open.map(({ client }) => client)).size).toBe(ORDER_BOOK.open);
  });

  it('is saved, and the same people wait after loading', () => {
    const { orders, home } = start();
    expect(home.save().orders).toEqual({ open: orders.open, pleased: [] });
  });

  it('fills a page of the collection book', () => {
    const { orders, home, player } = start();
    orders.pleased.push('nia');
    home.collector.look();
    expect(player.book.has('smithy:nia')).toBe(true);
    expect(player.book.has('smithy:fine')).toBe(true);
    expect(player.book.has('smithy:masterpiece')).toBe(false);
  });
});

describe('what an order is made of', () => {
  it('has a shape for everything in every metal', () => {
    for (const id of CLIENT_IDS)
      for (const bar of ORDER_BAR_IDS) expect(ITEM_IDS).toContain(shapeOf(clientInfo(id).thing, bar));
  });
  it('has no finish that is the best at everything of what is open', () => {
    for (const trait of TRAIT_IDS) {
      const best = [...FINISH_IDS].sort(
        (a, b) => ((FINISHES[b].traits as never)[trait] ?? 0) - ((FINISHES[a].traits as never)[trait] ?? 0),
      )[0];
      expect(['rivets', 'hollow', 'inlay']).toContain(best);
    }
  });
  it('has a metal and a wood for every wish', () => {
    for (const trait of TRAIT_IDS) {
      expect(ORDER_BAR_IDS.some((id) => (ORDER_METALS[id].traits[trait] ?? 0) >= 7)).toBe(true);
      expect(WOOD_IDS.some((id) => (ORDER_WOODS[id].traits[trait] ?? 0) >= 3)).toBe(true);
    }
  });
  it('never pays less than what the parts are worth', () => {
    const at = start();
    for (const order of at.orders.open)
      for (const recipe of recipes(at)) {
        const met = at.orders.met(order, recipe, FORGE_BLOWS);
        if (met !== 2) continue;
        const worth = worthOfAll(costOfOrder(clientInfo(order.client).thing, recipe));
        expect(order.coins * 1.5).toBeGreaterThan(worth);
      }
  });
});
