import {
  CLIENT_IDS,
  clientInfo,
  FINISH_IDS,
  finishInfo,
  ORDER_BAR_IDS,
  ORDER_METALS,
  ORDER_THINGS,
  ORDER_WOODS,
  ORDER_BOOK,
  WOOD_IDS,
  worthOfAll,
  type ClientId,
  type FinishId,
  type Goods,
  type ItemId,
  type OrderBarId,
  type OrderThing,
  type TraitId,
  type WoodId,
} from '../data';
import type { Rng } from '../rng';
import type { HomeSim } from './home';

/** What the player makes an order of. */
export interface Recipe {
  bar: OrderBarId;
  wood: WoodId;
  finish: FinishId;
}
/** One line in Torben's book. */
export interface Order {
  client: ClientId;
  /** How much it takes of both things that they wish for, in the same order. */
  needs: [number, number];
  coins: number;
  xp: number;
}
export interface OrdersState {
  open: Order[];
  /** Everybody who got exactly what they wished for. */
  pleased: ClientId[];
}
export const newOrders = (): OrdersState => ({ open: [], pleased: [] });

/** What came of an order, for the message about it. */
export interface Delivery {
  client: ClientId;
  /** How many of their wishes came true. */
  met: 0 | 1 | 2;
  coins: number;
  /** They got exactly what they wished for, for the first time. */
  isFirst: boolean;
}

export const costOfOrder = (thing: OrderThing, { bar, wood, finish }: Recipe): Goods => {
  const { bars, woods } = ORDER_THINGS[thing];
  return { [bar]: bars, [wood]: woods, ...finishInfo(finish).cost };
};
export const traitOf = ({ bar, wood, finish }: Recipe, trait: TraitId): number =>
  (ORDER_METALS[bar].traits[trait] ?? 0) +
  (ORDER_WOODS[wood].traits[trait] ?? 0) +
  (finishInfo(finish).traits[trait] ?? 0);
/** A tool of that metal shows what it is going to be. */
export const shapeOf = (thing: OrderThing, bar: OrderBarId): ItemId =>
  `${thing}${ORDER_METALS[bar].tier}` as ItemId;

/**
 * Torben's order book. Three people wait for something, and nobody is ever late. The player chooses the metal, the
 * wood and the finish, and then strikes as for everything else. An order never fails: it only pays less.
 */
export class Orders {
  open: Order[];
  pleased: ClientId[];
  private readonly home: HomeSim;
  private readonly rng: Rng;
  /** Who got something last does not write again right away. */
  private last: ClientId | null = null;

  constructor(home: HomeSim, { open, pleased }: OrdersState) {
    this.home = home;
    this.rng = home.rng;
    this.open = open.map((order) => ({ ...order, needs: [...order.needs] }));
    this.pleased = [...pleased];
  }
  save(): OrdersState {
    return { open: this.open.map((o) => ({ ...o, needs: [...o.needs] })), pleased: [...this.pleased] };
  }

  /** Torben keeps the book, so it opens when he lives here. */
  get isOpen(): boolean {
    return !!this.home.folk.neighbor('torben');
  }
  get bars(): OrderBarId[] {
    const { player } = this.home;
    return ORDER_BAR_IDS.filter((id) => {
      const { level, deed } = ORDER_METALS[id];
      if (!player.meets({ skill: 'smithing', level })) return false;
      return !deed || player.quests.did(deed) || player.stock.everywhere(id) > 0;
    });
  }
  get woods(): WoodId[] {
    const { player } = this.home;
    return WOOD_IDS.filter((id) => {
      const { deed } = ORDER_WOODS[id];
      return !deed || player.quests.did(deed) || player.stock.everywhere(id) > 0;
    });
  }
  knowsFinish(id: FinishId): boolean {
    return this.home.player.meets({ skill: 'smithing', level: finishInfo(id).level });
  }

  /** New names for the empty lines. Whoever never got what they wished for comes first. */
  fill(): void {
    if (!this.isOpen) return;
    while (this.open.length < ORDER_BOOK.open) {
      const waiting = this.open.map(({ client }) => client);
      const free = CLIENT_IDS.filter((id) => !waiting.includes(id) && id !== this.last);
      const fresh = free.filter((id) => !this.pleased.includes(id));
      this.open.push(this.think(this.rng.pick(fresh.length ? fresh : free)));
    }
  }
  /** Torben thinks of some ways to make it, and asks for what the best of them gives. So it can always be done. */
  private think(client: ClientId): Order {
    const { thing, wishes } = clientInfo(client);
    const finishes = FINISH_IDS.filter((id) => this.knowsFinish(id));
    // The best metals of the player, because nobody at the top wants to go on with copper.
    const bars = this.bars.slice(-3);
    const score = (r: Recipe) => traitOf(r, wishes[0]) * 1.2 + traitOf(r, wishes[1]);
    let best: Recipe | null = null;
    for (let i = 0; i < ORDER_BOOK.tries; i++) {
      const one: Recipe = {
        bar: this.rng.pick(bars),
        wood: this.rng.pick(this.woods),
        finish: this.rng.pick(finishes),
      };
      if (!best || score(one) > score(best)) best = one;
    }
    const counted = ORDER_BOOK.counted * ORDER_BOOK.perBlow;
    const worth = worthOfAll(costOfOrder(thing, best!));
    return {
      client,
      needs: [traitOf(best!, wishes[0]) + counted, traitOf(best!, wishes[1]) + counted],
      coins: Math.max(20, Math.round((worth * ORDER_BOOK.coins) / 5) * 5),
      xp: ORDER_METALS[best!.bar].xp,
    };
  }

  /** Why it cannot be made like this, apart from the price, or an empty string. */
  problem({ bar, wood, finish }: Recipe): string {
    if (!this.bars.includes(bar) || !this.woods.includes(wood)) return 'You do not know this material yet';
    return this.knowsFinish(finish) ? '' : `Takes smithing level ${finishInfo(finish).level}`;
  }
  /** How many wishes come true with so many good blows. */
  met({ client, needs }: Order, recipe: Recipe, good: number): 0 | 1 | 2 {
    const { wishes } = clientInfo(client);
    return wishes.filter((trait, i) => traitOf(recipe, trait) + good * ORDER_BOOK.perBlow >= needs[i]!)
      .length as 0 | 1 | 2;
  }
  /** It is done and paid for, and the line in the book is free until the morning. */
  deliver(order: Order, recipe: Recipe, good: number): Delivery | null {
    const at = this.open.indexOf(order);
    if (at < 0) return null;
    this.open.splice(at, 1);
    const { client } = order;
    this.last = client;
    const met = this.met(order, recipe, good);
    const coins = Math.round(order.coins * ORDER_BOOK.pays[met]);
    const isFirst = met === 2 && !this.pleased.includes(client);
    if (isFirst) this.pleased.push(client);
    const { player } = this.home;
    player.stock.addCoins(coins);
    player.gain('smithing', Math.round(order.xp * ORDER_BOOK.pays[met]));
    player.reach('order');
    if (met === 2) player.reach('pleased');
    return { client, met, coins, isFirst };
  }
}
