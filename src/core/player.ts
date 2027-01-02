import {
  FIGHTING,
  isGreatCape,
  isLight,
  MASTERY,
  PERKS,
  SKILL_IDS,
  WEAPON_POWER,
  WEAPONS,
  XP,
  type CapeId,
  type CropId,
  type BarId,
  type Feat,
  type FishId,
  type Needs,
  type PerkId,
  type DeedId,
  type GoodId,
  type QuestId,
  type SkillId,
  type Tier,
  type WeaponId,
} from './data';
import type { Emitter } from './events';
import type { GameEvents } from './gameEvents';
import { Energy, newEnergy, type EnergyState } from './rules/energy';
import type { CropBook } from './home/fields';
import { Book, newBook, type BookState, type PrizeId } from './rules/book';
import { newFinds, type FindsState } from './rules/finds';
import type { FishBook } from './rules/fishing';
import { Hunts, newHunts, type HuntState } from './rules/hunts';
import { Items, newItems, type Gear, type ItemsState } from './rules/items';
import { Mastery, skillsFor } from './rules/mastery';
import { newQuests, Quests, type Quest, type QuestState } from './rules/quests';
import {
  carryWith,
  levelOf,
  levelsGained,
  maxHearts,
  meets,
  noXp,
  weaponSkill,
  workSpeed,
  workYield,
  type Xp,
} from './rules/skills';
import { Stock, type StockState } from './rules/stock';
import type { Timers } from './sim/timers';

export interface PlayerState {
  stock: StockState;
  /** Tools, armour and jewelry: what is worn, and all the rest. */
  items: ItemsState;
  /** What the player caught, for the collection book. */
  fish: FishBook;
  /** What the player grew. */
  crops: CropBook;
  xp: Xp;
  energy: EnergyState;
  quests: QuestState;
  hunts: HuntState;
  /** What they found in trees and stones. */
  finds: FindsState;
  /** The collection book, and prizes that were picked up. */
  book: BookState;
}
export const newPlayer = (): PlayerState => ({
  stock: {
    pack: {},
    chest: {},
    isles: {},
    hold: {},
    hasChest: false,
    upgrades: {},
    seeds: 0,
    gems: 0,
    coins: 0,
  },
  items: newItems(),
  fish: {},
  crops: {},
  xp: noXp(),
  energy: newEnergy(),
  quests: newQuests(),
  hunts: newHunts(),
  finds: newFinds(),
  book: newBook(),
});

/** What the player has and knows. The same at home and below. */
export class Player {
  readonly stock: Stock;
  readonly items: Items;
  readonly fish: FishBook;
  readonly crops: CropBook;
  readonly xp: Xp;
  readonly quests: Quests;
  readonly energy: Energy;
  readonly hunts: Hunts;
  readonly mastery: Mastery;
  readonly book: Book;
  readonly finds: FindsState;
  private readonly events: Emitter<GameEvents>;
  private readonly timers: Timers;
  private readonly closing = new Set<QuestId>();

  constructor(state: PlayerState, events: Emitter<GameEvents>, timers: Timers) {
    this.events = events;
    this.timers = timers;
    this.stock = new Stock(state.stock);
    this.items = new Items(state.items);
    this.fish = { ...state.fish };
    this.crops = { ...state.crops };
    this.xp = { ...state.xp };
    this.quests = new Quests(state.quests);
    this.energy = new Energy(state.energy);
    this.hunts = new Hunts(state.hunts);
    this.finds = { curios: [...state.finds.curios], minerals: { ...state.finds.minerals } };
    this.mastery = new Mastery(this.xp, this.quests);
    this.book = new Book(state.book, this.mastery);
    this.fitBackpack();
    this.stock.onChange = () => events.emit('changed', undefined);
    this.items.onChange = () => {
      this.fitBackpack();
      events.emit('changed', undefined);
    };
    this.stock.onCarried = (good, n) => this.carried(good, n);
    // A quest that was finished in the last moment before closing the game.
    this.checkQuests();
  }

  save(): PlayerState {
    return {
      stock: this.stock.save(),
      items: this.items.save(),
      fish: { ...this.fish },
      crops: { ...this.crops },
      xp: { ...this.xp },
      energy: this.energy.save(),
      quests: this.quests.save(),
      hunts: this.hunts.save(),
      finds: { curios: [...this.finds.curios], minerals: { ...this.finds.minerals } },
      book: this.book.save(),
    };
  }

  /** The tiers of the tools in use. */
  get gear(): Gear {
    return this.items.gear;
  }
  /** The fishing rod: 0 is none, 1 the first one, and the anvil makes better ones. */
  get rod(): Tier {
    return this.items.tierOf('rod');
  }
  /** Flint tools the hero still has to make, with one flint each. */
  get toolsToMake(): number {
    return (this.gear.axe ? 0 : 1) + (this.gear.pick ? 0 : 1);
  }
  get hearts(): number {
    return maxHearts(this.xp.combat, this.items.hearts) + (this.energy.has('heart') ? PERKS.heart.power : 0);
  }
  /** How hard a weapon hits. */
  powerOf(weapon: WeaponId): number {
    return (
      WEAPON_POWER[weapon][this.gear[weapon]] *
      weaponSkill(this.xp[WEAPONS[weapon].skill]) *
      this.items.powerOf(weapon)
    );
  }
  /** What to multiply walking with, wherever the hero walks. */
  get pace(): number {
    return this.items.pace * this.perk('feet');
  }
  /** What meals and jewelry multiply something with: 1 without them. */
  perk(perk: Exclude<PerkId, 'heart' | 'pack'>): number {
    const jewels = perk === 'rocks' || perk === 'trees' || perk === 'helpers' ? this.items.bonus(perk) : 0;
    return this.energy.perk(perk) * (1 + jewels);
  }
  get levels(): number {
    return levelsGained(this.xp);
  }
  /** Whether a skill level that opens something was reached. */
  meets(needs?: Needs): boolean {
    return meets(this.xp, needs) || (!!needs?.unless && this.quests.did(needs.unless));
  }
  speed(skill: SkillId): number {
    return workSpeed(this.xp[skill]) * this.energy.pace;
  }

  /** What to multiply the wood from a tree or the ore from a rock with. */
  yield(skill: 'woodcutting' | 'mining'): number {
    const perk = this.perk(skill === 'woodcutting' ? 'trees' : 'rocks');
    const tool = this.items.craft(skill === 'woodcutting' ? 'axe' : 'pick');
    return workYield(this.xp[skill]) * this.energy.extra * perk * tool;
  }

  /** Felling and breaking make strong too, so whoever comes far enough for a metal can hold what is made of it. */
  labour(skill: 'woodcutting' | 'mining', xp: number): void {
    this.gain(skill, xp);
    this.gain('carrying', xp * XP.labour);
  }
  /** Goods reached the place where they belong: a chest, a furnace, a house. Whoever carries a lot gets stronger. */
  carried(good: GoodId, n = 1): void {
    if (isLight(good)) return;
    this.gain('carrying', n * (XP.stow[good] ?? 1));
    this.reach('hauled', n);
  }
  /** After anything that changes how much the player can carry. */
  fitBackpack(): void {
    const meal = this.energy.has('pack') ? PERKS.pack.power : 0;
    this.stock.carry = carryWith(this.xp.carrying) + Math.round(this.items.bonus('pack')) + meal;
  }
  gain(skill: SkillId, amount: number): void {
    const before = levelOf(this.xp[skill]).level;
    // Jewelry helps outside fights only.
    this.xp[skill] += FIGHTING.includes(skill) ? amount : amount * (1 + this.items.bonus('learn'));
    if (skill === 'carrying') this.fitBackpack();
    const level = levelOf(this.xp[skill]).level;
    if (level > before) {
      this.events.emit('levelUp', { skill, level, before });
      this.noteStars(skill, before);
    }
    this.events.emit('changed', undefined);
  }

  /** Writes a catch in the collection book. Returns whether it is a new kind or the biggest so far. */
  noteFish(id: FishId, size: number): 'new' | 'record' | null {
    const before = this.fish[id];
    this.fish[id] = { n: (before?.n ?? 0) + 1, best: Math.max(before?.best ?? 0, size) };
    if (!before) return 'new';
    return size > before.best ? 'record' : null;
  }

  noteCrop(id: CropId, n: number, perfect: boolean): void {
    const { n: before = 0, perfect: shone = 0 } = this.crops[id] ?? {};
    this.crops[id] = { n: before + n, perfect: shone + (perfect ? 1 : 0) };
  }

  /** The player did something that a quest may be about. */
  reach(deed: DeedId, n = 1): void {
    const before = this.quests.current.count;
    const skills = skillsFor(deed);
    const stars = skills.map((skill) => this.mastery.stars(skill));
    this.quests.hit(deed, n);
    skills.forEach((skill, i) => this.starsGrew(skill, stars[i]!));
    if (this.quests.current.count > before) this.events.emit('questCounted', undefined);
    this.checkQuests();
    this.events.emit('changed', undefined);
  }
  /** A level may be a star. `before` is the level that it was. */
  private noteStars(skill: SkillId, before: number): void {
    const level = levelOf(this.xp[skill]).level;
    const more = (MASTERY[skill] as readonly Feat[]).filter(
      (feat) => 'level' in feat && feat.level > before && feat.level <= level,
    ).length;
    if (more) this.starsGrew(skill, this.mastery.stars(skill) - more);
  }
  private starsGrew(skill: SkillId, before: number): void {
    const stars = this.mastery.stars(skill);
    if (stars <= before) return;
    // The cape that they wear may have become the one of a master.
    if (this.items.cape === skill) this.items.wearCape(skill);
    this.events.emit('starWon', { skill, stars, before });
    this.countGlory();
  }
  /** Quests about the book and mastery. They also count what was done before there were any. */
  countGlory(): void {
    const { book, mastery, quests } = this;
    const counts = {
      collected: book.total,
      pages: book.fullPages.length,
      meals: book.countOn('meals'),
      capes: mastery.capes.length,
      masters: mastery.masters.length,
    } as const;
    for (const [deed, n] of Object.entries(counts) as [keyof typeof counts, number][])
      if (n > quests.times(deed)) this.reach(deed, n);
  }

  /** Whether the player may wear a cape. */
  hasCape(id: CapeId): boolean {
    if (id === 'collector') return this.book.isComplete;
    if (id === 'keeper') return this.mastery.masters.length === SKILL_IDS.length;
    return this.mastery.hasCape(id);
  }
  /** The cape on their back. One of a master has gold on it. */
  get cape(): { id: CapeId; isMaster: boolean } | null {
    const { cape: id } = this.items;
    if (!id || !this.hasCape(id)) return null;
    return { id, isMaster: isGreatCape(id) || this.mastery.isMaster(id) };
  }
  wearCape(id: CapeId | null): boolean {
    if (id && !this.hasCape(id)) return false;
    this.items.wearCape(id);
    this.events.emit('capeWorn', { cape: id });
    return true;
  }
  /** Picks up the gems for a star, a page or a part of the book. */
  takePrize(id: PrizeId): boolean {
    const gems = this.book.take(id);
    if (!gems) return false;
    this.stock.gems += gems;
    this.events.emit('prizeTaken', { id, gems });
    this.events.emit('changed', undefined);
    return true;
  }

  pin(id: QuestId): void {
    if (this.closing.has(this.quests.pinned)) return;
    this.quests.pin(id);
    this.events.emit('questNext', undefined);
    this.events.emit('changed', undefined);
  }

  /** For who knows the game: every open quest shows from now on. */
  chooseFreely(): void {
    this.quests.free = true;
    this.events.emit('changed', undefined);
  }

  barsMade(bars: readonly BarId[]): void {
    if (!bars.length) return;
    this.gain(
      'smelting',
      bars.reduce((sum, bar) => sum + XP.smelt[bar], 0),
    );
    for (const bar of bars) {
      this.reach('bars');
      if (bar === 'bar') this.reach('bar');
      if (bar === 'goldbar') this.reach('goldbars');
      if (bar === 'starbar') this.reach('starbars');
    }
  }

  private checkQuests(): void {
    for (const id of this.quests.ready) {
      if (this.closing.has(id)) continue;
      this.closing.add(id);
      const quest = this.quests.quest(id);
      const pinned = id === this.quests.pinned;
      this.timers.after(0.15, () => this.events.emit('questDone', { quest, pinned }));
      // The player sees the full ring for a moment before the next quest comes up.
      this.timers.after(pinned ? 1.5 : 0.2, () => this.finish(quest));
    }
  }
  private finish({ id, gems }: Quest): void {
    this.closing.delete(id);
    const { chapter } = this.quests;
    this.quests.finish(id);
    this.stock.gems += gems;
    this.events.emit('questNext', undefined);
    if (this.quests.chapter !== chapter) this.events.emit('chapterBegan', { chapter: this.quests.chapter });
    this.events.emit('changed', undefined);
    // The next one may have been done already.
    this.checkQuests();
  }
}
