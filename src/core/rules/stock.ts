import {
  entries,
  GOOD_IDS,
  GREAT_CHEST,
  isMeal,
  isPart,
  STORAGE,
  total,
  UPGRADE_GEMS,
  type GoodId,
  type Goods,
} from '../data';

export interface StockState {
  pack: Goods;
  chest: Goods;
  hasChest: boolean;
  /** How often the storage of each kind of goods was upgraded. */
  upgrades: Goods;
  seeds: number;
  gems: number;
}

/** What it takes to make room for more of one kind of goods. */
export interface Upgrade {
  /** A full stock of it. */
  cost: Goods;
  gems: number;
  /** The new limit. */
  limit: number;
}

/**
 * What the player owns. Every kind of goods has its own limit for backpack and chest together, and the
 * backpack is always spent first. Seeds, gems and the parts of captains have no limit.
 */
export class Stock {
  readonly pack: Goods;
  readonly chest: Goods;
  readonly upgrades: Goods;
  hasChest: boolean;
  seeds: number;
  gems: number;
  /** Whether a clockwork chest stands somewhere, which holds more of everything. It follows from the pieces. */
  great = false;
  /** Called after every change, for the HUD and for saving. */
  onChange: () => void = () => undefined;

  constructor(from: Partial<StockState> = {}) {
    this.pack = { ...from.pack };
    this.chest = { ...from.chest };
    this.upgrades = { ...from.upgrades };
    this.hasChest = from.hasChest ?? false;
    this.seeds = from.seeds ?? 0;
    this.gems = from.gems ?? 0;
  }

  save(): StockState {
    const { pack, chest, upgrades, hasChest, seeds, gems } = this;
    return { pack: { ...pack }, chest: { ...chest }, upgrades: { ...upgrades }, hasChest, seeds, gems };
  }

  get inPack(): number {
    return total(this.pack);
  }
  count(good: GoodId): number {
    return (this.pack[good] ?? 0) + (this.chest[good] ?? 0);
  }
  limit(good: GoodId): number {
    if (isPart(good)) return Infinity;
    return this.sizeOf(STORAGE[this.level(good)] ?? STORAGE[STORAGE.length - 1]!);
  }
  room(good: GoodId): number {
    return Math.max(0, this.limit(good) - this.count(good));
  }
  isFull(good: GoodId): boolean {
    return this.count(good) >= this.limit(good);
  }
  has(cost: Goods): boolean {
    return entries(cost).every(([good, n]) => this.count(good) >= n);
  }
  /** What is still needed for a cost, for example { wood: 3 }. */
  missing(cost: Goods): Goods {
    const short = entries(cost).map(([good, n]) => [good, n - this.count(good)] as const);
    return Object.fromEntries(short.filter(([, n]) => n > 0));
  }
  /** What a refund has no room for, or null when everything fits. */
  tooMuch(goods: Goods): GoodId | null {
    return entries(goods).find(([good, n]) => n > this.room(good))?.[0] ?? null;
  }

  /** From the ground into the backpack. */
  pick(good: GoodId): boolean {
    return this.put(this.pack, good);
  }
  /** Straight into the chest, for furnaces and helpers. Without a chest it goes in the backpack. */
  receive(good: GoodId): boolean {
    return this.put(this.hasChest ? this.chest : this.pack, good);
  }
  /** Moves one thing from the backpack to the chest, and says what it was. */
  stow(): GoodId | null {
    if (!this.hasChest) return null;
    const good = GOOD_IDS.find((g) => (this.pack[g] ?? 0) > 0);
    if (!good) return null;
    this.take(this.pack, good, 1);
    this.add(this.chest, good);
    this.onChange();
    return good;
  }
  use(good: GoodId, n = 1): boolean {
    if (this.count(good) < n) return false;
    const fromPack = Math.min(n, this.pack[good] ?? 0);
    this.take(this.pack, good, fromPack);
    this.take(this.chest, good, n - fromPack);
    this.onChange();
    return true;
  }
  pay(cost: Goods): boolean {
    if (!this.has(cost)) return false;
    for (const [good, n] of entries(cost)) this.use(good, n);
    return true;
  }
  payGems(n: number): boolean {
    if (this.gems < n) return false;
    this.gems -= n;
    this.onChange();
    return true;
  }
  addGems(n: number): void {
    this.gems += n;
    this.onChange();
  }
  refund(cost: Goods): void {
    for (const [good, n] of entries(cost)) for (let i = 0; i < n; i++) this.receive(good);
  }
  addSeed(): void {
    this.seeds += 1;
    this.onChange();
  }
  useSeed(): boolean {
    if (!this.seeds) return false;
    this.seeds -= 1;
    this.onChange();
    return true;
  }

  /** The price for more room, or null without a chest and at the last step. Meals always have enough. */
  nextUpgrade(good: GoodId): Upgrade | null {
    const gems = UPGRADE_GEMS[this.upgrades[good] ?? 0];
    const limit = STORAGE[this.level(good) + 1];
    if (!this.hasChest || !gems || !limit || isMeal(good) || isPart(good)) return null;
    // A clockwork chest makes nothing more expensive.
    return { cost: { [good]: STORAGE[this.level(good)]! }, gems, limit: this.sizeOf(limit) };
  }
  canUpgrade(good: GoodId): boolean {
    const next = this.nextUpgrade(good);
    return next !== null && this.gems >= next.gems && this.has(next.cost);
  }
  upgrade(good: GoodId): boolean {
    const next = this.nextUpgrade(good);
    if (!next || !this.canUpgrade(good)) return false;
    this.gems -= next.gems;
    this.upgrades[good] = (this.upgrades[good] ?? 0) + 1;
    this.pay(next.cost);
    return true;
  }

  private sizeOf(limit: number): number {
    return this.great ? limit * GREAT_CHEST : limit;
  }
  private level(good: GoodId): number {
    return this.hasChest ? 1 + (this.upgrades[good] ?? 0) : 0;
  }
  private put(place: Goods, good: GoodId): boolean {
    if (this.isFull(good)) return false;
    this.add(place, good);
    this.onChange();
    return true;
  }
  private add(place: Goods, good: GoodId): void {
    place[good] = (place[good] ?? 0) + 1;
  }
  private take(place: Goods, good: GoodId, n: number): void {
    if (n > 0) place[good] = (place[good] ?? 0) - n;
  }
}
