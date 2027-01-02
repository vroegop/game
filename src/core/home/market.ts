import {
  canSell,
  coinsForGood,
  GOOD_IDS,
  grouped,
  isCropSeed,
  isLight,
  MARKET,
  STAPLES,
  stonesIn,
  type GoodId,
  type Goods,
} from '../data';
import type { Copy } from '../rules/items';
import { worthOfCopy } from '../rules/items';
import type { HomeSim } from './home';

export interface MarketState {
  /** What the trader bought since there was something new on the stall. */
  bought: Goods;
  /** What they pay more for until then. */
  wanted: GoodId[];
}
export const newMarket = (): MarketState => ({ bought: {}, wanted: [] });

/** Something that was sold, which can come back for the same coins. */
export type Sale = { copy: Copy; coins: number } | { good: GoodId; n: number; coins: number };

/**
 * Buys whatever the player brings: gear, materials, food and nearly everything else. Every trader has a market of
 * their own, so what one has plenty of can still go to the next.
 */
export class Market {
  /** What was sold on this visit, the last one first. */
  sold: Sale[] = [];
  private readonly home: HomeSim;
  private bought: Goods;
  private wishes: GoodId[];

  constructor(home: HomeSim, { bought, wanted }: MarketState = newMarket()) {
    this.home = home;
    this.bought = { ...bought };
    this.wishes = [...wanted];
  }
  save(): MarketState {
    return { bought: { ...this.bought }, wanted: [...this.wishes] };
  }

  /** What somebody waits for, and pays more for. */
  get wanted(): readonly GoodId[] {
    return this.wishes;
  }
  /** Everything here that the player can sell, as the chest sorts it. */
  get goods(): GoodId[] {
    const { stock } = this.home.player;
    return GOOD_IDS.filter((good) => canSell(good) && stock.count(good) > 0);
  }

  /** Full prices again, and somebody waits for other things: what the player has, each of another part of the chest. */
  refresh(): void {
    const { player, rng } = this.home;
    const { stock, quests } = player;
    // Small things and seeds are worth too little to come back for.
    const suits = (good: GoodId) => canSell(good) && !isLight(good) && !isCropSeed(good);
    const has = GOOD_IDS.filter((good) => suits(good) && stock.everywhere(good) > 0);
    const wanted = rng
      .shuffle(grouped(has))
      .slice(0, MARKET.wanted.kinds)
      .map(({ goods }) => rng.pick(goods));
    const others = STAPLES.filter(
      ({ good, after }) => !wanted.includes(good) && (!after || quests.did(after)),
    );
    for (const { good } of others.slice(0, MARKET.wanted.kinds - wanted.length)) wanted.push(good);
    this.wishes = wanted;
    this.bought = {};
  }

  /** Pieces of it that still bring the full price. */
  fullPriceFor(good: GoodId): number {
    return Math.max(0, MARKET.plenty - (this.bought[good] ?? 0));
  }
  /** Coins for one piece at the full price, and when the trader has plenty. Nobody buys it for nothing. */
  pricesOf(good: GoodId): { full: number; after: number } {
    const full = coinsForGood(good, this.wishes.includes(good));
    return { full, after: Math.floor(full * MARKET.after) };
  }
  /** Coins for the next piece. Nothing when the trader has enough of it. */
  priceOf(good: GoodId): number {
    const { full, after } = this.pricesOf(good);
    return this.fullPriceFor(good) ? full : after;
  }
  /** How many the player can sell now. */
  mostOf(good: GoodId): number {
    if (!canSell(good)) return 0;
    const n = this.home.player.stock.count(good);
    return this.pricesOf(good).after ? n : Math.min(n, this.fullPriceFor(good));
  }
  coinsFor(good: GoodId, n: number): number {
    const { full, after } = this.pricesOf(good);
    const dear = Math.min(n, this.fullPriceFor(good));
    return dear * full + (n - dear) * after;
  }

  /** Sells some of a kind, out of the backpack first. Returns the coins. */
  sell(good: GoodId, most: number): number {
    const n = Math.min(Math.floor(most), this.mostOf(good));
    if (n <= 0) return 0;
    const coins = this.coinsFor(good, n);
    // Not as work, or selling and taking back would make the player strong.
    this.home.player.stock.discard(good, n);
    this.bought[good] = (this.bought[good] ?? 0) + n;
    const last = this.sold[0];
    if (last && 'good' in last && last.good === good)
      this.sold[0] = { good, n: last.n + n, coins: last.coins + coins };
    else this.sold.unshift({ good, n, coins });
    this.paid(coins);
    this.home.events.emit('goodsSold', { good, n, coins });
    return coins;
  }
  /** Sells something from the gear bag. */
  sellItem(index: number): boolean {
    const { player, events } = this.home;
    const copy = player.items.give(index);
    if (!copy) return false;
    const coins = worthOfCopy(copy);
    // Nobody sells a precious stone along with a ring by mistake.
    if (copy.stone) player.stock.keep(copy.stone.id, stonesIn(copy.stone.size));
    this.sold.unshift({ copy: { ...copy, stone: undefined }, coins });
    this.paid(coins);
    events.emit('itemSold', { item: copy.id, coins });
    return true;
  }
  private paid(coins: number): void {
    const { player } = this.home;
    player.stock.addCoins(coins);
    player.reach('sell');
  }

  /** Why something cannot come back, or an empty string. */
  problemWith(sale: Sale): string {
    const { stock, items } = this.home.player;
    if (stock.coins < sale.coins) return 'Not enough coins';
    if ('copy' in sale) return items.roomIn('bag') ? '' : 'Your gear bag is full';
    return stock.roomToReturn(sale.good) < sale.n ? 'No room for it' : '';
  }
  /** Something that was sold by mistake comes back for what it brought. */
  takeBack(index: number): boolean {
    const sale = this.sold[index];
    const { player, events } = this.home;
    if (!sale || this.problemWith(sale) || !player.stock.payCoins(sale.coins)) return false;
    this.sold.splice(index, 1);
    if ('copy' in sale) player.items.keep(sale.copy);
    else {
      const { good, n } = sale;
      player.stock.putBack(good, n);
      this.bought[good] = Math.max(0, (this.bought[good] ?? 0) - n);
    }
    events.emit('coinsSpent', { n: sale.coins });
    return true;
  }
  /** The player walks on, and what was sold stays sold. */
  leave(): void {
    if (this.sold.length) this.sold = [];
  }
}
