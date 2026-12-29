import { CAPACITY, entries, GOOD_IDS, PACK_SIZE, total, type GoodId, type Goods } from '../data';

export interface StockState {
  pack: Goods;
  chest: Goods;
  /** 0 means there is no chest yet. */
  chestLevel: number;
  seeds: number;
  gems: number;
}

/**
 * What the player owns. The backpack and the chest share one limit, and the backpack is always spent
 * first. Seeds and gems take no space.
 */
export class Stock {
  readonly pack: Goods;
  readonly chest: Goods;
  chestLevel: number;
  seeds: number;
  gems: number;
  /** Called after every change, for the HUD and for saving. */
  onChange: () => void = () => undefined;

  constructor(from: Partial<StockState> = {}) {
    this.pack = { ...from.pack };
    this.chest = { ...from.chest };
    this.chestLevel = from.chestLevel ?? 0;
    this.seeds = from.seeds ?? 0;
    this.gems = from.gems ?? 0;
  }

  save(): StockState {
    const { pack, chest, chestLevel, seeds, gems } = this;
    return { pack: { ...pack }, chest: { ...chest }, chestLevel, seeds, gems };
  }

  get capacity(): number {
    return CAPACITY[this.chestLevel] ?? CAPACITY[CAPACITY.length - 1]!;
  }
  get inPack(): number {
    return total(this.pack);
  }
  get inChest(): number {
    return total(this.chest);
  }
  get total(): number {
    return this.inPack + this.inChest;
  }
  get full(): boolean {
    return this.total >= this.capacity;
  }
  get packFull(): boolean {
    return this.inPack >= PACK_SIZE;
  }
  get canPick(): boolean {
    return !this.full && !this.packFull;
  }

  count(good: GoodId): number {
    return (this.pack[good] ?? 0) + (this.chest[good] ?? 0);
  }
  has(cost: Goods): boolean {
    return entries(cost).every(([good, n]) => this.count(good) >= n);
  }
  /** What is still needed for a cost, for example { wood: 3 }. */
  missing(cost: Goods): Goods {
    const short = entries(cost).map(([good, n]) => [good, n - this.count(good)] as const);
    return Object.fromEntries(short.filter(([, n]) => n > 0));
  }
  /** Whether a refund fits. */
  fits(goods: Goods): boolean {
    return this.total + total(goods) <= this.capacity;
  }

  /** From the ground into the backpack. */
  pick(good: GoodId): boolean {
    if (!this.canPick) return false;
    this.add(this.pack, good);
    this.onChange();
    return true;
  }
  /** Straight into the chest, for furnaces and helpers. Without a chest it goes in the backpack. */
  receive(good: GoodId): boolean {
    if (this.full) return false;
    if (!this.chestLevel) return this.pick(good);
    this.add(this.chest, good);
    this.onChange();
    return true;
  }
  /** Moves one thing from the backpack to the chest, and says what it was. */
  stow(): GoodId | null {
    if (!this.chestLevel) return null;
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

  private add(place: Goods, good: GoodId): void {
    place[good] = (place[good] ?? 0) + 1;
  }
  private take(place: Goods, good: GoodId, n: number): void {
    if (n > 0) place[good] = (place[good] ?? 0) - n;
  }
}
