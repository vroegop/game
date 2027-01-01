import {
  entries,
  FEED_IDS,
  fondOf,
  KEEPER,
  livesIn,
  livestockInfo,
  type FeedId,
  type Goods,
  type KeeperId,
  type LivestockId,
} from '../data';
import type { Vec2 } from '../math';
import { collect, fillTrough, isHungry, newCare, passBarn } from '../rules/livestock';
import type { LandId } from '../rules/stock';
import type { Helper } from './helpers';
import type { HomeSim } from './home';
import { DEEDS, troughOf, whoIn, type Barn, type Critter, type Livestock } from './livestock';
import { landAt } from './sea';

/** Why somebody cannot go on with the animals. */
export type KeeperWhy = 'noChest' | 'full' | 'noFeed';
/** What one of them did for one home while the game was closed. */
export interface KeeperReport {
  id: KeeperId;
  who: LivestockId;
  brought: Goods;
  used: Goods;
  why: KeeperWhy | null;
}
/** Crops that somebody carries to the trough at a time. */
const ARMFUL = 6;

/**
 * People who look after animals for the player: they fill the trough with crops from the chest, and bring what the
 * animals give back to it. Meanwhile they do nothing else. Petting stays with the player, and so do the hearts.
 */
export class Keepers {
  private readonly home: HomeSim;
  private readonly livestock: Livestock;
  /** Seconds that something waits at a home. Whoever is on the way there does it in time. */
  private readonly waits = new Map<Barn, number>();
  /** What the player heard about already. */
  private readonly told = new Map<Barn, KeeperWhy>();
  /** Asked for in every step, and a home hardly ever moves. */
  private readonly lands = new Map<Barn, { x: number; z: number; land: LandId | null }>();

  constructor(home: HomeSim, livestock: Livestock) {
    this.home = home;
    this.livestock = livestock;
  }

  // ---------- Who cares for whom ----------

  private landOf(barn: Barn): LandId | null {
    const { x, z } = barn;
    let known = this.lands.get(barn);
    if (known?.x !== x || known.z !== z) this.lands.set(barn, (known = { x, z, land: landAt(barn) }));
    return known.land;
  }
  /** Everyone who could look after a home: they live on the same isle. */
  peopleFor(barn: Barn): KeeperId[] {
    const land = this.landOf(barn);
    return land ? this.home.people(land) : [];
  }
  /** Who looks after a home. Somebody who moved away is not there, and comes back with their bed. */
  at(barn: Barn): KeeperId | null {
    const by = barn.barn.care?.by;
    return by && this.peopleFor(barn).includes(by) ? by : null;
  }
  /** The homes that somebody looks after. */
  of(id: KeeperId): Barn[] {
    return this.livestock.barns.filter((barn) => barn.barn.care?.by === id && this.at(barn) === id);
  }
  /** Whether they are there, and not away to build something. */
  isAtWork(id: KeeperId): boolean {
    const { crew } = this.home;
    return !crew.list.some(({ by }) => by === id);
  }
  /** Gives the animals of a home to somebody, or takes them back. */
  choose(barn: Barn, id: KeeperId): void {
    const { home } = this;
    if (!this.peopleFor(barn).includes(id)) return;
    const on = this.at(barn) !== id;
    if (on && home.isTaken(id)) return;
    const care = (barn.barn.care ??= newCare(id));
    care.by = on ? id : null;
    this.told.delete(barn);
    this.waits.delete(barn);
    if (on) {
      if (home.mine.has(id)) home.mine.send(id);
      home.player.reach('keeper');
    }
    home.events.emit('keeperChosen', { id, who: whoIn(barn), on });
  }
  /** They do something else from now on. */
  free(id: KeeperId): void {
    for (const barn of this.of(id)) barn.barn.care!.by = null;
  }

  // ---------- What they may use ----------

  mayUse(barn: Barn, crop: FeedId): boolean {
    return !barn.barn.care?.not.includes(crop);
  }
  allow(barn: Barn, crop: FeedId, may: boolean): void {
    const care = barn.barn.care;
    if (!care) return;
    care.not = FEED_IDS.filter((c) => (c === crop ? !may : care.not.includes(c)));
    this.told.delete(barn);
    this.home.events.emit('changed', undefined);
  }
  /** What is in the chest of a crop, without the pieces that they leave there. */
  spareOf(barn: Barn, crop: FeedId): number {
    const land = this.landOf(barn);
    const { stock } = this.home.player;
    if (!land || !stock.hasChestOn(land)) return 0;
    return Math.max(0, (stock.chestOf(land)[crop] ?? 0) - KEEPER.spares);
  }
  /** The crop that they take next: what the chest has most of. */
  cropFor(barn: Barn): FeedId | null {
    let best: FeedId | null = null;
    for (const crop of FEED_IDS) {
      const n = this.mayUse(barn, crop) ? this.spareOf(barn, crop) : 0;
      if (n > (best ? this.spareOf(barn, best) : 0)) best = crop;
    }
    return best;
  }

  // ---------- What there is to do ----------

  /** Whether an animal has something that the chest has room for. */
  canTake({ who, state, home: barn }: Critter): boolean {
    const { gives, n } = livestockInfo(who);
    const land = this.landOf(barn);
    const { stock } = this.home.player;
    if (!state.ready || this.livestock.keepsEggs(barn) || !land || !stock.hasChestOn(land)) return false;
    return stock.room(gives, land) >= state.ready * n;
  }
  isLow({ id, barn }: Barn): boolean {
    const { trough } = livestockInfo(livesIn(id)!);
    return barn.animals.length > 0 && barn.feed < trough * KEEPER.refill;
  }
  /** Why something stays undone, or null when all is well. */
  whyNot(barn: Barn): KeeperWhy | null {
    const { stock } = this.home.player;
    const land: LandId | null = this.landOf(barn);
    if (!land || !stock.hasChestOn(land)) return 'noChest';
    const critters = this.livestock.of(barn);
    if (
      critters.some((c) => c.state.ready) &&
      !this.livestock.keepsEggs(barn) &&
      !critters.some((c) => this.canTake(c))
    )
      return 'full';
    return isHungry(whoIn(barn), barn.barn) && !this.cropFor(barn) ? 'noFeed' : null;
  }
  hasWork(barn: Barn): boolean {
    return (
      (this.isLow(barn) && this.cropFor(barn) !== null) ||
      this.livestock.of(barn).some((critter) => this.canTake(critter))
    );
  }

  // ---------- Doing it ----------

  /** Takes what one animal has, straight into the chest. They teach the player nothing. */
  take(critter: Critter, quiet = false): number {
    const { home, state, who, body } = critter;
    const { player, events, rng } = this.home;
    const by = this.at(home);
    const land = this.landOf(home);
    if (!by || !land || !this.canTake(critter)) return 0;
    const { good, n } = collect(who, state, rng, fondOf(by) === who ? KEEPER.fond : 0);
    let got = 0;
    while (got < n && player.stock.receive(good, land)) got += 1;
    count(home.barn.care!.brought, good, got);
    player.reach(DEEDS[who], got);
    this.waits.delete(home);
    if (!quiet) events.emit('keeperTook', { at: { ...body.position }, who, good, n: got });
    return got;
  }
  /** As much as an arm holds, or as the trough does. Returns how many pieces that were. */
  feed(barn: Barn, crop: FeedId, from: Vec2 = barn, quiet = false): number {
    const { player, events } = this.home;
    const land = this.landOf(barn);
    const who = whoIn(barn);
    const { trough } = livestockInfo(who);
    let n = 0;
    while (land && n < ARMFUL && barn.barn.feed < trough && this.spareOf(barn, crop) > 0) {
      if (!player.stock.takeOut(crop, land)) break;
      fillTrough(who, barn.barn, crop);
      if (!quiet) {
        const [at, delay] = [troughOf(barn), n * 0.1];
        this.home.toss(crop, at, 0.5, 0.6, delay, from);
        events.emit('keeperFed', { at, delay });
      }
      n += 1;
    }
    if (barn.barn.care) count(barn.barn.care.used, crop, n);
    this.waits.delete(barn);
    return n;
  }
  /** Everything there is to do at a home, at once. */
  private serve(barn: Barn): void {
    for (const critter of this.livestock.of(barn)) this.take(critter, true);
    if (!this.isLow(barn)) return;
    for (let crop = this.cropFor(barn); crop; crop = this.cropFor(barn))
      if (!this.feed(barn, crop, barn, true)) break;
  }

  // ---------- Time ----------

  /** What nobody came to in a while is done without them, such as while the player is in the Wildlands. */
  pass(dt: number): void {
    for (const barn of this.livestock.barns) {
      const by = this.at(barn);
      if (!by || !this.isAtWork(by)) {
        this.waits.delete(barn);
        continue;
      }
      this.report(barn, by);
      if (!this.hasWork(barn)) {
        this.waits.delete(barn);
        continue;
      }
      const waited = (this.waits.get(barn) ?? 0) + dt;
      this.waits.set(barn, waited);
      if (waited > KEEPER.late) this.serve(barn);
    }
  }
  /** The player hears once why something does not go on, until it does. */
  private report(barn: Barn, id: KeeperId): void {
    const why = this.whyNot(barn);
    if (!why) this.told.delete(barn);
    if (!why || this.told.get(barn) === why) return;
    this.told.set(barn, why);
    this.home.events.emit('keeperStuck', { id, who: whoIn(barn), why });
  }
  /** One big step for the time the game was closed, or null where nobody looks after the animals. */
  away(barn: Barn, seconds: number, busy: ReadonlyMap<Helper, number>): KeeperReport | null {
    const id = this.at(barn);
    if (!id) return null;
    const who = whoIn(barn);
    const care = barn.barn.care!;
    const before = { brought: { ...care.brought }, used: { ...care.used } };
    const builder = this.home.helpers.find((helper) => helper.id === id);
    // Until what they build stands, nobody comes.
    const late = Math.min(seconds, (builder && busy.get(builder)) ?? 0);
    passBarn(who, barn.barn, late);
    for (let left = seconds - late; left > 0; left -= KEEPER.round) {
      this.serve(barn);
      passBarn(who, barn.barn, Math.min(left, KEEPER.round));
    }
    this.serve(barn);
    const why = this.whyNot(barn);
    if (why) this.told.set(barn, why);
    return { id, who, brought: less(care.brought, before.brought), used: less(care.used, before.used), why };
  }
  /** A new day, with a new list of what they did. */
  dawn(): void {
    for (const { barn } of this.livestock.barns)
      if (barn.care) Object.assign(barn.care, { brought: {}, used: {} });
  }
}

function count(goods: Goods, good: keyof Goods, n: number): void {
  if (n) goods[good] = (goods[good] ?? 0) + n;
}
const less = (now: Goods, before: Goods): Goods =>
  Object.fromEntries(
    entries(now)
      .map(([good, n]) => [good, n - (before[good] ?? 0)] as const)
      .filter(([, n]) => n > 0),
  );
