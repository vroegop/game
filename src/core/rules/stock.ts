import {
  ARROW_IDS,
  type ArrowId,
  CARRY,
  entries,
  GOOD_IDS,
  GREAT_CHEST,
  isCropSeed,
  isLight,
  isMeal,
  loadOf,
  SEED_ROOM,
  SEEDS,
  staysInPack,
  STORAGE,
  UPGRADE_GEMS,
  type GoodId,
  type Goods,
  type IsleId,
} from '../data';

/** Where goods from a boat go: in the backpack, or in the chests of the island. */
export type Ashore = 'pack' | 'chest';
/** An island with chests of its own. */
export type LandId = 'home' | IsleId;

export interface StockState {
  pack: Goods;
  /** On Homestead Isle. */
  chest: Goods;
  /** On the far islands. */
  isles: Partial<Record<IsleId, Goods>>;
  /** On board. */
  hold: Goods;
  /** Whether Homestead Isle has a chest. */
  hasChest: boolean;
  /** How often the storage of each kind of goods was upgraded. */
  upgrades: Goods;
  seeds: number;
  gems: number;
  /** Gold coins, for things that were sold. They have nothing to do with gold bars. */
  coins: number;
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
 * What the player owns. The backpack has room for so many pieces, whatever they are. The chests of one island
 * open the same storage, with a limit for every kind of goods, and a boat carries things between islands.
 * The player can use what is in the backpack, in the chests of the island they are on, and on a boat close by.
 * Seeds, gems and coins have no limit, and small things such as the parts of captains weigh nothing.
 */
export class Stock {
  readonly pack: Goods;
  readonly hold: Goods;
  readonly upgrades: Goods;
  seeds: number;
  gems: number;
  coins: number;
  /** The island that the player is on, or null at sea and on islets. */
  land: LandId | null = 'home';
  /** Whether the player is on board, or on the shore where the boat lies. */
  byBoat = false;
  /** Pieces that fit on board. */
  holdSize = 0;
  /** Pieces that fit in the backpack. */
  carry: number = CARRY.first;
  /** Whether a clockwork chest stands somewhere, which holds more of everything. It follows from the pieces. */
  great = false;
  /** Called after every change, for the HUD and for saving. */
  onChange: () => void = () => undefined;
  /** Called when something from the backpack was used for work: carrying it there made the player stronger. */
  onCarried: (good: GoodId, n: number) => void = () => undefined;
  /** Islands with a chest. */
  private readonly chestsOn = new Set<LandId>();
  private readonly chests: Partial<Record<LandId, Goods>>;

  constructor(from: Partial<StockState> = {}) {
    this.pack = { ...from.pack };
    this.hold = { ...from.hold };
    this.chests = { home: { ...from.chest } };
    for (const [id, goods] of Object.entries(from.isles ?? {})) this.chests[id as IsleId] = { ...goods };
    this.upgrades = { ...from.upgrades };
    if (from.hasChest) this.chestsOn.add('home');
    this.seeds = from.seeds ?? 0;
    this.gems = from.gems ?? 0;
    this.coins = from.coins ?? 0;
  }

  save(): StockState {
    const { pack, hold, upgrades, seeds, gems, coins } = this;
    const { home, ...isles } = this.chests;
    return {
      pack: { ...pack },
      chest: { ...home },
      isles: Object.fromEntries(Object.entries(isles).map(([id, goods]) => [id, { ...goods }])),
      hold: { ...hold },
      upgrades: { ...upgrades },
      hasChest: this.chestsOn.has('home'),
      seeds,
      gems,
      coins,
    };
  }

  // ---------- Chests ----------

  /** What is in the chests of Homestead Isle. */
  get chest(): Goods {
    return this.chestOf('home');
  }
  chestOf(land: LandId): Goods {
    return (this.chests[land] ??= {});
  }
  /** Whether the player can use a chest where they are. */
  get hasChest(): boolean {
    return this.land !== null && this.chestsOn.has(this.land);
  }
  hasChestOn(land: LandId): boolean {
    return this.chestsOn.has(land);
  }
  /** A chest was built on an island, or the last one there was taken apart. */
  setChest(land: LandId, stands: boolean): void {
    if (stands) this.chestsOn.add(land);
    else this.chestsOn.delete(land);
  }

  // ---------- How much ----------

  get inPack(): number {
    return loadOf(this.pack);
  }
  /** Pieces that the backpack still has room for. */
  get free(): number {
    return Math.max(0, this.carry - this.inPack);
  }
  get packFull(): boolean {
    return this.free === 0;
  }
  get inHold(): number {
    return loadOf(this.hold);
  }
  get holdFree(): number {
    return Math.max(0, this.holdSize - this.inHold);
  }
  /** Everything that the player can use here and now. */
  count(good: GoodId): number {
    return this.stored(good) + (this.byBoat ? (this.hold[good] ?? 0) : 0);
  }
  /** Arrows of every kind. */
  get arrows(): number {
    return ARROW_IDS.reduce((sum, id) => sum + this.count(id), 0);
  }
  /** The arrow that flies next: the best kind that is left. */
  get nock(): ArrowId | null {
    return ARROW_IDS.find((id) => this.count(id) > 0) ?? null;
  }
  /** Shoots it. */
  loose(): ArrowId | null {
    const { nock } = this;
    if (nock) this.use(nock);
    return nock;
  }
  /** What is in the chests of an island, and in the backpack when the player is there. */
  stored(good: GoodId, land: LandId | null = this.land): number {
    const inChest = land && this.chestsOn.has(land) ? (this.chestOf(land)[good] ?? 0) : 0;
    return inChest + (land === this.land ? (this.pack[good] ?? 0) : 0);
  }
  /** Everything of it, wherever it is. */
  everywhere(good: GoodId): number {
    const chests = Object.values(this.chests).reduce((sum, goods) => sum + (goods[good] ?? 0), 0);
    return chests + (this.pack[good] ?? 0) + (this.hold[good] ?? 0);
  }
  /** How much of it an island can store. Without a chest there is only the backpack. */
  limit(good: GoodId, land: LandId | null = this.land): number {
    if (isLight(good)) return Infinity;
    if (!land || !this.chestsOn.has(land)) return this.carry;
    if (isCropSeed(good)) return this.limit(SEEDS[good], land) * SEED_ROOM;
    return this.sizeOf(STORAGE[this.level(good)] ?? STORAGE[STORAGE.length - 1]!);
  }
  /** How much more of it can be kept on an island. */
  room(good: GoodId, land: LandId | null = this.land): number {
    if (isLight(good)) return Infinity;
    if (land && this.chestsOn.has(land)) return Math.max(0, this.limit(good, land) - this.stored(good, land));
    return land === this.land ? this.free : 0;
  }
  /** Whether the player leaves it on the ground: the backpack is full, or there is enough of it here. */
  isFull(good: GoodId): boolean {
    return !isLight(good) && (this.packFull || this.room(good) === 0);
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
    let { free } = this;
    for (const [good, n] of entries(goods)) {
      if (n > this.room(good)) return good;
      if (this.hasChest || isLight(good)) continue;
      free -= n;
      if (free < 0) return good;
    }
    return null;
  }

  // ---------- In and out ----------

  /** From the ground into the backpack. */
  pick(good: GoodId): boolean {
    if (this.isFull(good)) return false;
    this.add(this.pack, good);
    this.onChange();
    return true;
  }
  /** Straight into a chest, for furnaces and helpers. Without one it goes in the backpack of a player who is there. */
  receive(good: GoodId, land: LandId | null = this.land): boolean {
    if (!land || !this.chestsOn.has(land)) return land === this.land && this.pick(good);
    if (this.room(good, land) <= 0) return false;
    this.add(this.chestOf(land), good);
    this.onChange();
    return true;
  }
  /** Moves one thing from the backpack to the chest, and says what it was. */
  stow(): GoodId | null {
    if (!this.hasChest) return null;
    const chest = this.chestOf(this.land!);
    // What was carried over from another island may not fit.
    return this.unpack(chest, (good) => !staysInPack(good) && (chest[good] ?? 0) < this.limit(good));
  }
  /** Moves one thing from the backpack to the hold of the boat, and says what it was. */
  stowAboard(): GoodId | null {
    if (!this.holdFree) return null;
    return this.unpack(this.hold, (good) => !isLight(good));
  }
  private unpack(to: Goods, fits: (good: GoodId) => boolean): GoodId | null {
    const good = GOOD_IDS.find((g) => (this.pack[g] ?? 0) > 0 && fits(g));
    if (!good) return null;
    this.take(this.pack, good, 1);
    this.add(to, good);
    this.onChange();
    return good;
  }
  /** What lies in one place on this shore, seen from the boat. */
  goodsIn(place: Ashore): Goods {
    if (place === 'pack') return this.pack;
    return this.hasChest ? this.chestOf(this.land!) : {};
  }
  /** How many of a kind can go on board from there. */
  canLoad(good: GoodId, from: Ashore): number {
    return isLight(good) ? 0 : Math.min(this.holdFree, this.goodsIn(from)[good] ?? 0);
  }
  /** How many of a kind can go from the boat to there. */
  canUnload(good: GoodId, to: Ashore): number {
    const room = to === 'pack' ? this.free : this.hasChest ? this.room(good) : 0;
    return Math.min(room, this.hold[good] ?? 0);
  }
  /** Brings some of a kind on board. Returns how many. */
  load(good: GoodId, most: number, from: Ashore): number {
    return this.shift(good, Math.min(most, this.canLoad(good, from)), this.goodsIn(from), this.hold);
  }
  /** Brings some of a kind ashore. Returns how many. */
  unload(good: GoodId, most: number, to: Ashore): number {
    return this.shift(good, Math.min(most, this.canUnload(good, to)), this.hold, this.goodsIn(to));
  }
  private shift(good: GoodId, n: number, from: Goods, to: Goods): number {
    this.take(from, good, n);
    this.add(to, good, n);
    if (n) this.onChange();
    return n;
  }
  use(good: GoodId, n = 1): boolean {
    if (this.count(good) < n) return false;
    let left = n;
    // What was loaded for a voyage goes last.
    for (const place of [this.pack, this.hasChest ? this.chestOf(this.land!) : {}, this.hold]) {
      const part = Math.min(left, place[good] ?? 0);
      this.take(place, good, part);
      if (part && place === this.pack) this.onCarried(good, part);
      left -= part;
    }
    this.onChange();
    return true;
  }
  /** One piece out of the chests of an island, for who works there. */
  takeOut(good: GoodId, land: LandId): boolean {
    const chest = this.chestOf(land);
    if (!this.chestsOn.has(land) || !chest[good]) return false;
    this.take(chest, good, 1);
    this.onChange();
    return true;
  }
  /** Throws goods away. Nobody gets strong from that. */
  discard(good: GoodId, n = 1): void {
    let left = n;
    for (const place of [this.pack, this.hasChest ? this.chestOf(this.land!) : {}, this.hold]) {
      const part = Math.min(left, place[good] ?? 0);
      this.take(place, good, part);
      left -= part;
    }
    if (left < n) this.onChange();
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
  payCoins(n: number): boolean {
    if (this.coins < n) return false;
    this.coins -= n;
    this.onChange();
    return true;
  }
  addCoins(n: number): void {
    this.coins += n;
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

  /** How much of a kind can come back to where it was: in the chest first, and the rest in the backpack. */
  roomToReturn(good: GoodId): number {
    return isLight(good) ? Infinity : this.roomInChest(good) + this.free;
  }
  /** Puts something back that was taken a moment ago, as far as there is room. */
  putBack(good: GoodId, n: number): void {
    const stays = Math.min(n, this.roomToReturn(good));
    const inChest = Math.min(stays, this.roomInChest(good));
    if (inChest) this.add(this.chestOf(this.land!), good, inChest);
    this.add(this.pack, good, stays - inChest);
    this.onChange();
  }
  private roomInChest(good: GoodId): number {
    if (!this.hasChest || isLight(good)) return 0;
    return Math.max(0, this.limit(good) - (this.chestOf(this.land!)[good] ?? 0));
  }

  /** Straight into the backpack. Only for what weighs nothing. */
  keep(good: GoodId, n: number): void {
    this.add(this.pack, good, n);
    this.onChange();
  }

  // ---------- More room ----------

  /** The price for more room, or null without a chest and at the last step. Meals always have enough, and seeds
   * get their room with their crop. */
  nextUpgrade(good: GoodId): Upgrade | null {
    const gems = UPGRADE_GEMS[this.level(good)];
    const limit = STORAGE[this.level(good) + 1];
    if (!this.hasChest || !gems || !limit || isMeal(good) || isLight(good) || isCropSeed(good)) return null;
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
    this.upgrades[good] = this.level(good) + 1;
    this.pay(next.cost);
    return true;
  }

  private sizeOf(limit: number): number {
    return this.great ? limit * GREAT_CHEST : limit;
  }
  private level(good: GoodId): number {
    return this.upgrades[good] ?? 0;
  }
  private add(place: Goods, good: GoodId, n = 1): void {
    if (n > 0) place[good] = (place[good] ?? 0) + n;
  }
  private take(place: Goods, good: GoodId, n: number): void {
    if (n > 0) place[good] = (place[good] ?? 0) - n;
  }
}
