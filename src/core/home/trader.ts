import { entries, GOODS, TRADER, type Loot } from '../data';
import { distance, type Vec2 } from '../math';
import { traderDeals, traderOrder, type Deal, type Order } from '../rules/loot';
import type { Circle } from '../rules/path';
import { Body } from '../sim/body';
import { onDock } from './sea';
import type { Offer } from './home';
import type { Surprises } from './surprises';

/** On the sand beside the start of the dock, where nobody can build. */
export const STALL = { ...onDock(-0.5, -4.6), turn: 0.62 } as const;
const beside = (right: number, back: number): Vec2 => ({
  x: STALL.x + Math.cos(STALL.turn) * right - Math.sin(STALL.turn) * back,
  z: STALL.z - Math.sin(STALL.turn) * right - Math.cos(STALL.turn) * back,
});
/** In front of the awning, or nobody would see who sells here. */
const STAND = beside(-1.95, -0.6);
/** On the other side of the dock than the boat of the player. */
export const TRADER_BERTH = onDock(8.2, -4);
/** How close the boat of the player can come to it. */
const KEEP_OFF = 3.4;
const NOTICES = 9;
const TALKS = 3.4;

export interface TraderState {
  deals: Deal[];
  /** Null when it is done, or when there was none. */
  order: Order | null;
  /** On the first visit of a real day there is something for nothing. */
  gift: Loot | null;
}

/** Someone who comes by boat, stays for one day, and swaps what the player has too much of. */
export class Trader {
  readonly body = new Body(STAND, STALL.turn);
  /** The player was there today. */
  met = false;
  private stay: TraderState | null;
  private readonly surprises: Surprises;

  constructor(surprises: Surprises, state: TraderState | null) {
    this.surprises = surprises;
    this.stay = state && structuredCopy(state);
  }
  save(): TraderState | null {
    return this.stay && structuredCopy(this.stay);
  }

  /** What they have today, or null when they are at sea. */
  get today(): Readonly<TraderState> | null {
    return this.stay;
  }
  get obstacles(): Circle[] {
    if (!this.stay) return [];
    return [
      { ...beside(-0.6, 0), r: 0.75 },
      { ...beside(0.6, 0), r: 0.75 },
      { ...STAND, r: 0.5 },
    ];
  }
  /** Whether their boat lies in the way of another one. */
  blocks(at: Vec2): boolean {
    return this.stay !== null && distance(TRADER_BERTH, at) < KEEP_OFF;
  }

  /** What they say today. It changes with every visit. */
  get greeting(): string {
    const visits = Math.max(1, this.surprises.home.player.quests.times('trader'));
    const { hello } = TRADER;
    return hello[visits <= hello.length ? visits - 1 : 1 + (visits % (hello.length - 1))]!;
  }

  arrive(lucky: boolean): void {
    const { rng, taste } = this.surprises;
    const deals = traderDeals(taste, rng);
    const forSale = deals.some(({ get }) => get.map);
    const gift: Loot | null = !lucky ? null : taste.hasMap || forSale ? { seeds: 3 } : { map: true };
    this.stay = { deals, order: traderOrder(taste, rng), gift };
    this.met = false;
  }
  leave(): void {
    if (!this.stay) return;
    this.stay = null;
    this.surprises.home.events.emit('traderLeft', undefined);
  }

  step(dt: number): void {
    if (!this.stay) return;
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
    } else body.heading = STALL.turn;
    body.step(dt);
  }

  get offer(): Offer | null {
    const { events, hero } = this.surprises.home;
    if (!this.stay || distance(hero.position, STALL) > TALKS) return null;
    const run = () => {
      hero.look(this.body.position);
      events.emit('traderTalks', undefined);
    };
    return { id: 'trade', label: `Trade with ${TRADER.name}`, ready: true, run };
  }

  /** Why a swap cannot be made now, or an empty string. Goods that are short show in the price. */
  problemWith({ get, left }: Deal): string {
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
    home.player.reach('trade');
  }
}

const structuredCopy = ({ deals, order, gift }: TraderState): TraderState => ({
  deals: deals.map(({ give, get, left }) => ({ give: { ...give }, get: copyLoot(get), left })),
  order: order && { ...order, give: { ...order.give } },
  gift: gift && copyLoot(gift),
});
const copyLoot = (loot: Loot): Loot =>
  loot.goods ? { ...loot, goods: Object.fromEntries(entries(loot.goods)) } : { ...loot };
