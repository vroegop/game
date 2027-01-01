import { entries, GOODS, itemInfo, stonesIn, TRADER, type Loot } from '../data';
import { distance, type Vec2 } from '../math';
import type { Copy } from '../rules/items';
import { coinWares, traderDeals, traderOrder, type Deal, type Order, type Ware } from '../rules/loot';
import type { Circle } from '../rules/path';
import { Body } from '../sim/body';
import type { Offer } from './home';
import type { Surprises } from './surprises';
import { VILLAGE_THINGS } from './villageLayout';

const place = VILLAGE_THINGS.find(({ id }) => id === 'stall')!;
/** On the square of the village. */
export const STALL = { x: place.x, z: place.z, turn: place.turn } as const;
const beside = (right: number, back: number): Vec2 => ({
  x: STALL.x + Math.cos(STALL.turn) * right - Math.sin(STALL.turn) * back,
  z: STALL.z - Math.sin(STALL.turn) * right - Math.cos(STALL.turn) * back,
});
/** In front of the awning, or nobody would see who sells here. */
const STAND = beside(-1.95, -0.6);
const NOTICES = 9;
const TALKS = 3.4;

export interface TraderState {
  deals: Deal[];
  /** For coins. Null in a save from before there were any. */
  wares: Ware[] | null;
  /** Null when it is done, or when there was none. */
  order: Order | null;
  /** On a new real day there is something for nothing. It waits until the player comes for it. */
  gift: Loot | null;
}

/** Someone with a stall in the village, who swaps what the player has too much of. There is something new most mornings. */
export class Trader {
  readonly body = new Body(STAND, STALL.turn);
  /** The player was there since there is something new. */
  met = false;
  /** What the player sold on this visit, the last one first. Until they walk away it can come back for the same price. */
  sold: Copy[] = [];
  private stay: TraderState | null;
  private readonly surprises: Surprises;

  constructor(surprises: Surprises, state: TraderState | null) {
    this.surprises = surprises;
    this.stay = state && structuredCopy(state);
  }
  save(): TraderState | null {
    return this.stay && structuredCopy(this.stay);
  }

  /** What lies on the stall, or null before the player found the village. */
  get today(): Readonly<TraderState> | null {
    return this.stay;
  }
  /** Where they stand. */
  get obstacle(): Circle {
    return { ...STAND, r: 0.5 };
  }

  /** What they say today. It changes with every visit. */
  get greeting(): string {
    const visits = Math.max(1, this.surprises.home.player.quests.times('trader'));
    const { hello } = TRADER;
    return hello[visits <= hello.length ? visits - 1 : 1 + (visits % (hello.length - 1))]!;
  }

  /** The player finds the village, and everything is new. */
  settleIn(): void {
    if (!this.stay) this.restock(true);
  }
  /** Something new lies on the stall. */
  restock(lucky: boolean): void {
    const { rng, taste, home } = this.surprises;
    const { village, player } = home;
    const deals = traderDeals(taste, rng, village.swaps);
    const forSale = deals.some(({ get }) => get.map);
    const old = this.stay?.gift ?? null;
    const gift: Loot | null = !lucky ? old : taste.hasMap || forSale ? { seeds: 3 } : { map: true };
    const wares = coinWares(taste, rng, deals);
    this.stay = { deals, wares, order: traderOrder(taste, rng, village.pays), gift };
    this.met = false;
    player.reach('trader');
  }

  step(dt: number): void {
    const { body, surprises } = this;
    const { position } = surprises.home.hero;
    body.begin();
    const isNear = distance(position, body.position) < NOTICES;
    if (isNear) {
      body.look(position);
      if (!this.met && surprises.home.playing) {
        this.met = true;
        body.perform('wave');
      }
    } else {
      body.heading = STALL.turn;
      if (this.sold.length) this.sold = [];
    }
    const { stay } = this;
    if (stay && !stay.wares) stay.wares = coinWares(surprises.taste, surprises.rng, stay.deals);
    body.step(dt);
  }

  get offer(): Offer | null {
    const { events, hero } = this.surprises.home;
    if (!this.stay || Math.min(distance(hero.position, STALL), distance(hero.position, STAND)) > TALKS)
      return null;
    const run = () => {
      hero.look(this.body.position);
      events.emit('traderTalks', undefined);
    };
    return { id: 'trade', label: `Trade with ${TRADER.name}`, ready: true, run };
  }

  /** Why a swap cannot be made now, or an empty string. Goods that are short show in the price. */
  problemWith({ get, left }: Pick<Deal, 'get' | 'left'>): string {
    if (!left) return 'Sold';
    if (get.map && this.surprises.treasure.at) return 'Dig up your treasure first';
    const full = this.surprises.home.player.stock.tooMuch(get.goods ?? {});
    return full ? `No room for more ${GOODS[full].name.toLowerCase()}` : '';
  }
  swap(index: number): boolean {
    const deal = this.stay?.deals[index];
    const { home } = this.surprises;
    if (!deal || this.problemWith(deal) || !home.player.stock.pay(deal.give)) return false;
    deal.left -= 1;
    this.done(deal.get);
    return true;
  }
  buy(index: number): boolean {
    const ware = this.stay?.wares?.[index];
    const { home } = this.surprises;
    if (!ware || this.problemWith(ware) || !home.player.stock.payCoins(ware.coins)) return false;
    ware.left -= 1;
    home.events.emit('coinsSpent', { n: ware.coins });
    this.done(ware.get);
    return true;
  }
  /** Sells something from the gear bag. */
  sell(index: number): boolean {
    const { player, events } = this.surprises.home;
    const copy = player.items.give(index);
    if (!copy) return false;
    const { worth: coins } = itemInfo(copy.id);
    // Nobody sells a precious stone along with a ring by mistake.
    if (copy.stone) player.stock.keep(copy.stone.id, stonesIn(copy.stone.size));
    this.sold.unshift({ id: copy.id });
    player.stock.addCoins(coins);
    events.emit('itemSold', { item: copy.id, coins });
    player.reach('sell');
    return true;
  }
  /** Something that was sold by mistake comes back. */
  buyBack(index: number): boolean {
    const copy = this.sold[index];
    const { player, events } = this.surprises.home;
    if (!copy || !player.items.roomIn('bag')) return false;
    const { worth: coins } = itemInfo(copy.id);
    if (!player.stock.payCoins(coins)) return false;
    this.sold.splice(index, 1);
    player.items.keep(copy);
    events.emit('coinsSpent', { n: coins });
    return true;
  }
  fillOrder(): boolean {
    const order = this.stay?.order;
    const { home } = this.surprises;
    if (!this.stay || !order || !home.player.stock.pay(order.give)) return false;
    this.stay.order = null;
    this.done({ gems: order.gems });
    return true;
  }
  takeGift(): boolean {
    const gift = this.stay?.gift;
    if (!this.stay || !gift) return false;
    this.stay.gift = null;
    this.surprises.receive(gift, this.surprises.home.hero.position);
    this.surprises.home.events.emit('giftTaken', { loot: gift });
    return true;
  }
  private done(loot: Loot): void {
    const { home } = this.surprises;
    this.surprises.receive(loot, home.hero.position);
    this.body.perform('cheer', { speed: 1.2 });
    home.events.emit('traded', { loot });
    const { level } = home.village;
    home.player.reach('trade');
    home.village.grow(level);
  }
}

const structuredCopy = ({ deals, wares, order, gift }: TraderState): TraderState => ({
  deals: deals.map(({ give, get, left }) => ({ give: { ...give }, get: copyLoot(get), left })),
  wares: wares && wares.map((ware) => ({ ...ware, get: copyLoot(ware.get) })),
  order: order && { ...order, give: { ...order.give } },
  gift: gift && copyLoot(gift),
});
const copyLoot = (loot: Loot): Loot =>
  loot.goods ? { ...loot, goods: Object.fromEntries(entries(loot.goods)) } : { ...loot };
