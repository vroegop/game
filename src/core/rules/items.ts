import {
  ARMOUR_PER_HEART,
  ARMOUR_SLOTS,
  GEAR_BAG,
  GEAR_CHEST,
  isJewelSlot,
  isToolSlot,
  itemInfo,
  JEWEL_SLOTS,
  SET_POWER,
  SLOT_IDS,
  stonePower,
  STONES,
  SUIT_IDS,
  suitInfo,
  suitWith,
  METAL_SLOWS,
  POWER_OF,
  MAKES,
  type Make,
  type Grade,
  GRADES,
  MASTER_NAMES,
  nameKind,
  TIER,
  type CapeId,
  type ItemId,
  type JewelPerk,
  type JewelSlot,
  type SetStone,
  type SlotId,
  type Stats,
  type SuitId,
  type SuitInfo,
  type WeaponId,
  WEAPONS,
  type Tier,
  type WareId,
} from '../data';

/** One thing that the player has. Two of a kind differ only in the stone that is set in them. */
export interface Copy {
  readonly id: ItemId;
  /** In jewelry only. */
  readonly stone?: SetStone | undefined;
  /** How well it was forged. Nothing for what is ordinary. */
  readonly grade?: Grade | undefined;
  /** The name of a masterpiece, by its number. */
  readonly title?: number | undefined;
}
/** Where a ring or a necklace is: worn, or at this place in the gear bag. */
export type JewelAt = JewelSlot | number;
export type Worn = Partial<Record<SlotId, Copy>>;
export interface ItemsState {
  worn: Worn;
  /** The gear bag, which goes wherever the hero goes. */
  bag: Copy[];
  /** In the gear chests, which all open the same storage. */
  chest: Copy[];
  /** A helmet protects as well when it does not show. */
  hideHelmet: boolean;
  /** Won with mastery or the book. It only shows what the player did, so it is no item that can be sold. */
  cape: CapeId | null;
}
export const newItems = (): ItemsState => ({ worn: {}, bag: [], chest: [], hideHelmet: false, cape: null });

/** The tools of the player by tier. 0 is none. */
export type Gear = Readonly<Record<Exclude<WareId, 'rod'>, Tier>>;
export type GearPlace = 'bag' | 'chest';

/** Reads what is worn, so it never has to be kept up to date. */
class ToolTiers implements Gear {
  private readonly items: Items;

  constructor(items: Items) {
    this.items = items;
  }
  get axe(): Tier {
    return this.items.tierOf('axe');
  }
  get pick(): Tier {
    return this.items.tierOf('pick');
  }
  get hoe(): Tier {
    return this.items.tierOf('hoe');
  }
  get sword(): Tier {
    return this.items.tierOf('sword');
  }
  get bow(): Tier {
    return this.items.tierOf('bow');
  }
  get staff(): Tier {
    return this.items.tierOf('staff');
  }
}

/** What the player wears and works with, and every other item they have. */
export class Items {
  readonly worn: Worn;
  readonly bag: Copy[];
  readonly chest: Copy[];
  hideHelmet: boolean;
  cape: CapeId | null;
  readonly gear: Gear = new ToolTiers(this);
  /** Goes up with every change of what is worn, so the hero is dressed again. */
  version = 0;
  onChange: () => void = () => undefined;

  constructor(from: ItemsState) {
    this.worn = copyWorn(from.worn);
    this.bag = from.bag.map(copyOf);
    this.chest = from.chest.map(copyOf);
    this.hideHelmet = from.hideHelmet;
    this.cape = from.cape;
  }
  save(): ItemsState {
    const { worn, bag, chest, hideHelmet, cape } = this;
    return { worn: copyWorn(worn), bag: bag.map(copyOf), chest: chest.map(copyOf), hideHelmet, cape };
  }

  // ---------- What it does ----------

  tierOf(slot: SlotId): Tier {
    const copy = this.worn[slot];
    return copy ? itemInfo(copy.id).tier : 0;
  }
  /** All that is worn adds up. */
  sum(stat: keyof Stats): number {
    return SLOT_IDS.reduce((sum, slot) => sum + (this.worn[slot] ? statOf(this.worn[slot], stat) : 0), 0);
  }
  /** What the jewelry that is worn does, with the stones in it: 0 without it. */
  bonus(perk: JewelPerk): number {
    return JEWEL_SLOTS.reduce((sum, slot) => {
      const copy = this.worn[slot];
      if (!copy) return sum;
      const own = itemInfo(copy.id).perk;
      const { stone } = copy;
      const shines = stone && STONES[stone.id].perk === perk ? stonePower(stone) : 0;
      return sum + ((own?.id === perk ? own.power : 0) + shines) * (1 + powerOf(copy));
    }, 0);
  }
  /** What the work of a good smith multiplies a tool or a weapon with. */
  craft(slot: SlotId): number {
    return 1 + powerOf(this.worn[slot]);
  }
  gradeIn(slot: SlotId): number {
    return gradeOf(this.worn[slot]);
  }
  get hearts(): number {
    return heartsOf(this.sum('armour'));
  }
  /** What all five pieces of armour are, or null when they do not match. */
  get suit(): SuitInfo | null {
    const { helmet } = this.worn;
    const suit = helmet ? suitWith(helmet.id) : null;
    return suit?.items.every((id) => this.worn[itemInfo(id).slot]?.id === id) ? suit : null;
  }
  /** What to multiply every hit with a weapon with. */
  powerOf(weapon: WeaponId): number {
    const { by } = WEAPONS[weapon];
    const { suit } = this;
    const set = suit && MAKES[suit.make].by === by ? SET_POWER : 0;
    return (1 + this.sum(POWER_OF[by]) + set) * this.craft(weapon);
  }
  /** What to multiply the speed of shooting and casting with. Metal is stiff. */
  get draw(): number {
    return 1 - METAL_SLOWS * this.wornIds.filter((id) => itemInfo(id).make === 'metal').length;
  }
  get pace(): number {
    return 1 + this.sum('pace');
  }
  get wornIds(): ItemId[] {
    return SLOT_IDS.flatMap((slot) => this.worn[slot]?.id ?? []);
  }

  // ---------- Where it is ----------

  roomIn(place: GearPlace): number {
    return Math.max(0, (place === 'bag' ? GEAR_BAG : GEAR_CHEST) - this[place].length);
  }
  /** How many of a kind there are, worn or not. */
  count(id: ItemId): number {
    const { slot } = itemInfo(id);
    return [this.worn[slot], ...this.bag, ...this.chest].filter((copy) => copy?.id === id).length;
  }
  /** Whether there is one like this or a better one, worn or not. Leather, cloth and metal are not alike. */
  hasLike(id: ItemId): boolean {
    const { slot, make, tier } = itemInfo(id);
    return [this.worn[slot], ...this.bag, ...this.chest].some((copy) => {
      const item = copy && itemInfo(copy.id);
      return item?.slot === slot && item.make === make && item.tier >= tier;
    });
  }
  /** Whether a new one would be put on at once: the slot is empty, or it is a better one of the same kind. */
  isBetter(copy: Copy): boolean {
    const { slot, tier, make } = itemInfo(copy.id);
    const now = this.worn[slot];
    if (!now) return true;
    const isFiner = now.id === copy.id && gradeOf(copy) > gradeOf(now) && !now.stone;
    return isFiner || (itemInfo(now.id).make === make && tier > this.tierOf(slot));
  }
  /** Whether there is a place for one more of this. */
  hasRoomFor(id: ItemId): boolean {
    const old = this.worn[itemInfo(id).slot];
    return !old || isFlint(old) || this.roomIn('bag') > 0;
  }
  /** Something new. It is worn when it is better than what the player has on, and one of the two goes in the bag. */
  receive(copy: Copy): 'worn' | 'bag' {
    const { slot } = itemInfo(copy.id);
    const old = this.worn[slot];
    if (!this.isBetter(copy)) {
      this.bag.push(copy);
      this.onChange();
      return 'bag';
    }
    this.worn[slot] = copy;
    // Nobody needs to look after a sharp stone with a handle.
    if (old && !isFlint(old)) this.bag.push(old);
    this.changed();
    return 'worn';
  }
  /** Puts on something from the bag. What was there takes its place in the bag. */
  wear(index: number): boolean {
    const copy = this.bag[index];
    if (!copy) return false;
    const { slot } = itemInfo(copy.id);
    const old = this.worn[slot];
    if (old) this.bag[index] = old;
    else this.bag.splice(index, 1);
    this.worn[slot] = copy;
    this.changed();
    return true;
  }
  /** The same hero with something else on, to see what it would change. Nothing really changes. */
  tryOn(copy: Copy): Items {
    const same = new Items(this.save());
    same.worn[itemInfo(copy.id).slot] = copy;
    return same;
  }
  /** Places in the bag of everything that fits in a slot, the best first. */
  bagFor(slot: SlotId): number[] {
    // A fine one goes before an ordinary one of the same metal.
    const tier = (i: number) => itemInfo(this.bag[i]!.id).tier + gradeOf(this.bag[i]) / 10;
    return this.bag
      .flatMap(({ id }, i) => (itemInfo(id).slot === slot ? [i] : []))
      .sort((a, b) => tier(b) - tier(a));
  }
  /** The best armour of a make in the bag, for every part of the body where it beats what is worn of that make. */
  dressing(make: Make): Copy[] {
    const isOf = (copy: Copy) => itemInfo(copy.id).make === make;
    return ARMOUR_SLOTS.flatMap((slot) => {
      const best = this.bagFor(slot)
        .map((i) => this.bag[i]!)
        .find(isOf);
      const now = this.worn[slot];
      return best && (!now || !isOf(now) || this.isBetter(best)) ? [best] : [];
    });
  }
  /** Puts all of that on, and says what it was. What was worn goes in the bag. */
  dress(make: Make): ItemId[] {
    const copies = this.dressing(make);
    for (const copy of copies) this.wear(this.bag.indexOf(copy));
    return copies.map(({ id }) => id);
  }
  /** The suit that most of the armour belongs to, and how many pieces of it are worn. */
  get nearestSuit(): { suit: SuitInfo; n: number } | null {
    const all = ARMOUR_SLOTS.flatMap((slot) => {
      const copy = this.worn[slot];
      const suit = copy && suitWith(copy.id);
      return suit ? [suit] : [];
    });
    const counted = all.map((suit) => ({ suit, n: all.filter((one) => one === suit).length }));
    return counted.sort((a, b) => b.n - a.n || b.suit.tier - a.suit.tier)[0] ?? null;
  }
  canTakeOff(slot: SlotId): boolean {
    return !!this.worn[slot] && !isToolSlot(slot) && this.roomIn('bag') > 0;
  }
  takeOff(slot: SlotId): boolean {
    if (!this.canTakeOff(slot)) return false;
    this.bag.push(this.worn[slot]!);
    delete this.worn[slot];
    this.changed();
    return true;
  }
  showHelmet(shows: boolean): void {
    this.hideHelmet = !shows;
    this.changed();
  }
  /** `Player.wearCape` knows which ones were won. */
  wearCape(id: CapeId | null): void {
    this.cape = id;
    this.changed();
  }
  /** Brings one item to the other side. */
  move(from: GearPlace, index: number): boolean {
    const to = from === 'bag' ? 'chest' : 'bag';
    if (!this[from][index] || !this.roomIn(to)) return false;
    this[to].push(...this[from].splice(index, 1));
    this.onChange();
    return true;
  }
  /** One of each piece of a suit, from the chest to the bag, as far as there is room. Returns how many. */
  fetchSuit(id: SuitId): number {
    let n = 0;
    for (const item of suitInfo(id).items) {
      const index = this.chest.indexOf(this.made(item).at(-1)!);
      if (index >= 0 && this.move('chest', index)) n += 1;
    }
    return n;
  }
  /** Everything from the bag that fits. Returns how much that was. */
  stowAll(): number {
    const put = this.bag.splice(0, this.roomIn('chest'));
    this.chest.push(...put);
    if (put.length) this.onChange();
    return put.length;
  }
  /** Straight into the bag, without putting it on. */
  keep(copy: Copy): void {
    this.bag.push(copy);
    this.onChange();
  }
  /** Takes something out of the bag for good, such as what is sold. */
  give(index: number): Copy | null {
    const [copy] = this.bag.splice(index, 1);
    if (copy) this.onChange();
    return copy ?? null;
  }

  // ---------- Precious stones ----------

  /** The ring or necklace at a place, or null when there is something else or nothing. */
  jewelAt(at: JewelAt): Copy | null {
    const copy = typeof at === 'number' ? this.bag[at] : this.worn[at];
    return copy && isJewelSlot(itemInfo(copy.id).slot) ? copy : null;
  }
  /** Every ring and necklace that the player has with them, worn ones first. */
  get jewels(): JewelAt[] {
    const bag = this.bag.map((_, i) => i).filter((i) => this.jewelAt(i));
    return [...JEWEL_SLOTS.filter((slot) => this.worn[slot]), ...bag];
  }
  /** Puts a stone in it, or takes it out. What was in it is for the caller to give back. */
  set(at: JewelAt, stone: SetStone | null): void {
    const copy = this.jewelAt(at);
    if (!copy) return;
    const now = copyOf({ ...copy, stone: stone ?? undefined });
    if (typeof at === 'number') this.bag[at] = now;
    else this.worn[at] = now;
    this.changed();
  }

  // ---------- Armour stands ----------

  /** Suits of which all five pieces lie in the chest, the best first. */
  get suits(): SuitId[] {
    return SUIT_IDS.filter((suit) =>
      suitInfo(suit).items.every((id) => this.chest.some((copy) => copy.id === id)),
    ).sort((a, b) => suitInfo(b).tier - suitInfo(a).tier);
  }
  /** Every copy of something in the chest, the best made last. */
  private made(id: ItemId): Copy[] {
    return this.chest.filter((copy) => copy.id === id).sort((a, b) => (a.grade ?? 0) - (b.grade ?? 0));
  }
  /** Takes a whole suit out of the chest, for a stand. The best made pieces stay for the player. */
  takeSuit(id: SuitId): Copy[] | null {
    if (!this.suits.includes(id)) return null;
    const suit = suitInfo(id).items.map(
      (id) => this.chest.splice(this.chest.indexOf(this.made(id)[0]!), 1)[0]!,
    );
    this.onChange();
    return suit;
  }
  /** Back from a stand that was taken apart. It always fits, or the player could lose it. */
  returnSuit(suit: readonly Copy[]): void {
    this.chest.push(...suit);
    this.onChange();
  }

  private changed(): void {
    this.version += 1;
    this.onChange();
  }
}

export const heartsOf = (armour: number) => Math.round(armour / ARMOUR_PER_HEART);
/** Which suit is on a stand. */
export const suitOf = (suit: readonly Copy[]): SuitId | null =>
  suit[0] ? (suitWith(suit[0].id)?.id ?? null) : null;
const isFlint = ({ id }: Copy) => itemInfo(id).tier === TIER.flint;
const copyOf = ({ id, stone, grade, title }: Copy): Copy => ({
  id,
  ...(stone && { stone: { ...stone } }),
  ...(grade && { grade }),
  ...(title !== undefined && { title }),
});
export const gradeOf = (copy: Copy | undefined): number => copy?.grade ?? 0;
const powerOf = (copy: Copy | undefined): number => (copy?.grade ? GRADES[copy.grade].power : 0);
/** What one copy adds to a number of the hero, with what a good smith put into it. */
export function statOf({ id, grade }: Copy, stat: keyof Stats): number {
  const plain = itemInfo(id).stats[stat] ?? 0;
  if (!plain || !grade) return plain;
  return plain + GRADES[grade][stat === 'armour' ? 'armour' : 'part'];
}
/** What the player calls it. A masterpiece has a name of its own. */
export function nameOfCopy({ id, grade, title }: Copy): string {
  const { name, slot } = itemInfo(id);
  if (!grade) return name;
  if (title === undefined) return `${GRADES[grade].name} ${name.toLowerCase()}`;
  const names = MASTER_NAMES[nameKind(slot)];
  return names[title % names.length]!;
}
/** Coins that a trader pays for it. */
export const worthOfCopy = ({ id, grade }: Copy): number =>
  Math.round(itemInfo(id).worth * (grade ? GRADES[grade].worth : 1));
const copyWorn = (worn: Worn): Worn =>
  Object.fromEntries(Object.entries(worn).flatMap(([slot, copy]) => (copy ? [[slot, copyOf(copy)]] : [])));

/** Everything worn of these tiers. A `suit` is all five pieces of metal. For tests, pictures and the store. */
export function wearing({ suit, ...tiers }: Partial<Record<SlotId | 'suit', Tier>>): ItemsState {
  const worn: Worn = {};
  if (suit) for (const slot of ARMOUR_SLOTS) worn[slot] = { id: `${slot}${suit}` as ItemId };
  for (const [slot, tier] of Object.entries(tiers))
    if (tier) worn[slot as SlotId] = { id: `${slot}${tier}` as ItemId };
  return { ...newItems(), worn };
}
