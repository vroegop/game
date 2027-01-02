import {
  ANVIL,
  BAR_IDS,
  CHARRING,
  FLUX_IDS,
  FLUXES,
  HEAT,
  HEAT_LEVELS,
  entries,
  JOBS,
  MILLING,
  ORE_IDS,
  pieceInfo,
  SECOND_FURNACE,
  stationInfo,
  WEAVING,
  XP,
  type DeedId,
  type FluxId,
  type Heated,
  type GoodId,
  type Goods,
  type Job,
  type JobId,
  type OreId,
  type StationId,
  type UpgradedId,
} from '../data';
import type { Vec2 } from '../math';
import {
  addJob,
  comingFrom,
  copyQueue,
  gemsFor,
  newQueue,
  placesOf,
  queueTime,
  runQueue,
  takeBack,
  timeOf,
  type WorkQueue,
} from '../rules/workQueue';
import type { HomeSim, Offer, QuickMenu } from './home';
import { LANDMARK_SPOTS } from './layout';
import type { Piece } from './pieces';
import { landAt } from './sea';

/** Something with a queue: a furnace, a loom, or the mill. */
export interface Station extends Vec2 {
  id: StationId;
  /** The same as long as it stands, also after it moved. */
  key: string;
  work: WorkQueue;
  /** Null for the mill, which nobody built here. */
  piece: Piece | null;
}
export interface WorksState {
  /** Upgrades of the queues, and of the anvil. */
  levels: Record<UpgradedId, number>;
  /** Furnaces that the player may have for the price of the first one. */
  furnaces: number;
  mill: WorkQueue;
  /** What the player wants in the furnace with the ore. */
  fluxes: FluxId[];
}
export const newWorks = (): WorksState => ({
  levels: { furnace: 0, mill: 0, loom: 0, anvil: 0 },
  furnaces: 1,
  mill: newQueue(),
  fluxes: [],
});

/** How the player got to know a good. */
const DEED_OF: Partial<Record<GoodId, DeedId>> = {
  tin: 'tin',
  iron: 'iron',
  gold: 'gold',
  crystal: 'crystal',
  oak: 'oak',
  steelbar: 'forge:steel',
  froststeelbar: 'forge:froststeel',
  frostpine: 'frostpine',
  star: 'star',
  starwood: 'starwood',
};
const isOre = (job: JobId): job is OreId => (ORE_IDS as readonly JobId[]).includes(job);

/**
 * Everything that works on while the player does something else. The player fills a queue with taps, waits or
 * pays gems, and makes the queue longer. A new kind of station needs its jobs and upgrades in `data/works.ts`,
 * a place in `list`, and a menu.
 */
export class Works {
  readonly levels: Record<UpgradedId, number>;
  furnaces: number;
  private fluxes: FluxId[];
  private readonly home: HomeSim;
  private readonly mill: Station;

  constructor(home: HomeSim, { levels, furnaces, mill, fluxes }: WorksState) {
    this.fluxes = [...fluxes];
    this.home = home;
    this.levels = { ...levels };
    this.furnaces = Math.max(furnaces, home.pieces.furnaces.length);
    const { x, z } = LANDMARK_SPOTS.mill;
    this.mill = { id: 'mill', key: 'mill', x, z, work: copyQueue(mill), piece: null };
  }
  save(): WorksState {
    const { levels, furnaces, mill, fluxes } = this;
    return { levels: { ...levels }, furnaces, mill: copyQueue(mill.work), fluxes: [...fluxes] };
  }

  /** Every station that the player has. */
  get list(): Station[] {
    const { pieces, repairs } = this.home;
    const all = [...pieces.furnaces, ...pieces.looms].map((piece) => this.stationOf(piece));
    return repairs.isDone('mill') ? [...all, this.mill] : all;
  }
  stationOf(piece: Piece): Station {
    const { x, z, key } = piece;
    const { loom } = piece;
    return { id: loom ? 'loom' : 'furnace', key, x, z, work: (loom ?? piece.furnace)!, piece };
  }
  /** What a station can make, as far as the player knows it. */
  jobsAt(id: StationId): JobId[] {
    const { stock, quests } = this.home.player;
    return stationInfo(id).jobs.filter((job) => {
      if (job === 'charcoal') return this.opens(JOBS[job].level) || stock.count('charcoal') > 0;
      if (job === 'ore' || job === 'flour' || job === 'cloth') return true;
      // Cloth of cotton says nothing about sheep.
      if (job === 'woolcloth') return stock.count('wool') > 0 || !!quests.did('wool');
      if (stock.count(JOBS[job].gives)) return true;
      // Whoever knows everything that goes in also sees what comes out, and what it takes.
      return entries(JOBS[job].needs).every(
        ([good]) =>
          good === 'ore' || good === 'wood' || stock.count(good) || quests.did(DEED_OF[good] ?? 'flint'),
      );
    });
  }
  /** Whether the player can make it: they are good enough at smelting, and have embers when it takes them. */
  knows(job: JobId): boolean {
    return !this.needsEmbers(job) && this.home.player.meets({ skill: 'smelting', level: JOBS[job].level });
  }
  /** Whether it waits for the Great Fire. */
  needsEmbers(job: JobId): boolean {
    return !!(JOBS[job] as Job).embers && !this.home.greatFire.isLit;
  }
  private opens(level: number): boolean {
    return this.home.player.meets({ skill: 'smelting', level });
  }

  // ---------- What goes in with the ore ----------

  /** What the player can add, good enough for it or not out of it. */
  get knownFluxes(): FluxId[] {
    return FLUX_IDS.filter((id) => this.opens(FLUXES[id].level));
  }
  isAdding(id: FluxId): boolean {
    return this.fluxes.includes(id);
  }
  /** Until somebody is good enough for both, one takes the place of the other. */
  toggleFlux(id: FluxId): void {
    const others = this.opens(HEAT_LEVELS.both) ? this.fluxes.filter((one) => one !== id) : [];
    this.fluxes = this.isAdding(id) ? this.fluxes.filter((one) => one !== id) : [...others, id];
    this.home.events.emit('changed', undefined);
  }
  /** What goes in with a bar now: only what the player wants and has. */
  private heatFor(job: JobId): Heated[] {
    if (!isOre(job)) return [];
    const ids: Heated[] = this.knownFluxes.filter(
      (id) => this.isAdding(id) && this.home.player.stock.count(FLUXES[id].good) > 0,
    );
    return ids.includes('charcoal') && this.opens(HEAT_LEVELS.hotter) ? [...ids, 'hotter'] : ids;
  }
  /** Seconds that one more bar would take. */
  timeFor(job: JobId): number {
    return timeOf(job, this.heatFor(job));
  }
  /** The part of its time that charcoal saves, or the chance of a bar more with sand. */
  fluxDoes(id: FluxId): number {
    if (id === 'sand') return this.sandChance;
    return 1 - (this.opens(HEAT_LEVELS.hotter) ? HEAT.hotter : HEAT.charcoal);
  }
  get sandChance(): number {
    return this.opens(HEAT_LEVELS.purer) ? HEAT.purer : HEAT.sand;
  }
  /** A bar more with sand, and charcoal that was not used up. */
  private readonly leftovers = (job: JobId, heated: readonly Heated[]): GoodId[] => {
    const { rng } = this.home;
    const more: GoodId[] = [];
    if (heated.includes('sand') && rng.chance(this.sandChance)) more.push(JOBS[job].gives);
    if (heated.includes('charcoal') && this.opens(HEAT_LEVELS.lasting) && rng.chance(HEAT.lasting))
      more.push('charcoal');
    return more;
  };

  places({ id, work }: Station): number {
    return placesOf(work, id, this.levels[id]);
  }

  /** How much of something the mill still makes, or keeps for the player. */
  coming(good: GoodId): number {
    return comingFrom(this.mill.work, good);
  }

  // ---------- Time ----------

  /** Lets time pass. In `silence` nothing is reported, for the time that the game was closed. */
  pass(dt: number, silence = false): void {
    for (const station of this.list) {
      const { work } = station;
      const waiting = work.out.length;
      const done = runQueue(work, work.overdue ? Infinity : dt, this.leftovers);
      delete work.overdue;
      if (done.length && !silence) {
        this.home.events.emit('jobsDone', { station });
        this.tellMore(station, done, waiting);
      }
      this.finished(done);
      this.empty(station);
    }
  }
  /** Says it when there are more bars than went in. */
  private tellMore(station: Station, done: readonly JobId[], waiting: number): void {
    const bars = station.work.out.slice(waiting).filter((good) => BARS.includes(good));
    const n = bars.length - done.filter(isOre).length;
    if (n > 0) this.home.events.emit('barMore', { station, good: bars[0]!, n });
  }
  private finished(jobs: readonly JobId[]): void {
    const { player } = this.home;
    player.barsMade(jobs.filter(isOre).map((ore) => JOBS[ore].gives));
    const coals = jobs.filter((job) => job === 'charcoal').length;
    if (coals) player.gain('smelting', CHARRING.xp * coals);
    const flour = jobs.filter((job) => job === 'flour').length;
    if (flour) player.gain('cooking', MILLING.xp * flour);
    const cloth = jobs.filter((job) => JOBS[job].gives === 'cloth').length;
    if (!cloth) return;
    player.gain('crafting', WEAVING.xp * cloth);
    player.reach('cloth', cloth);
  }
  /** Brings what is done to a chest on the island. The rest waits until there is room. */
  private empty(station: Station): void {
    const { out } = station.work;
    if (!out.length) return;
    const { player, events } = this.home;
    const land = landAt(station);
    while (out.length && player.stock.receive(out[0]!, land))
      events.emit('jobStored', { station, good: out.shift()! });
  }

  // ---------- The open menu ----------

  /** The station whose menu is open. */
  get open(): Station | null {
    return this.home.menu?.station ?? null;
  }
  menuOf(station: Station): Offer {
    const { id, work, piece } = station;
    const menu: QuickMenu = { id, piece, station };
    // The price is here because it changes while the player looks.
    const gems = gemsFor(queueTime(work));
    return { id: 'menu', label: this.nameOf(station), gems, ready: true, menu, run: () => undefined };
  }
  nameOf({ piece }: Station): string {
    return piece ? pieceInfo(piece.id).name : 'Red mill';
  }
  /** Beside the mill, for whoever has wheat or something in it. */
  get millOffer(): Offer | null {
    const { repairs, player } = this.home;
    if (!repairs.isDone('mill') || !repairs.isBeside('mill')) return null;
    const { queue, out } = this.mill.work;
    const isUseful =
      queue.length || out.length || player.stock.count('wheat') || player.quests.did('grew:wheat');
    return isUseful ? this.menuOf(this.mill) : null;
  }

  /** One more job in the queue. Returns false when that is not possible. */
  add(job: JobId): boolean {
    const station = this.open;
    if (!station || !this.knows(job) || !stationInfo(station.id).jobs.includes(job)) return false;
    const { stock } = this.home.player;
    // First the ore, so what is left of the charcoal is what really goes in.
    if (!stock.has(JOBS[job].needs)) return false;
    const heated = this.heatFor(job);
    if (!addJob(station.work, job, this.places(station), stock, heated)) return false;
    const extra = fluxGoods(heated);
    stock.pay(extra);
    this.home.events.emit('jobAdded', { station, job });
    this.tossAll({ ...JOBS[job].needs, ...extra }, station);
    return true;
  }
  /** Takes the last job out of the queue. What has no room in the stock lies beside the station. */
  takeBack(times = 1): void {
    for (let i = 0; i < times; i++) this.takeLast();
  }
  private takeLast(): void {
    const station = this.open;
    const heated = station?.work.with?.at(-1) ?? [];
    const job = station && takeBack(station.work);
    if (!job) return;
    const { home } = this;
    const at = station.piece ?? home.hero.position;
    for (const [good, n] of entries({ ...JOBS[job].needs, ...fluxGoods(heated) }))
      for (let i = 0; i < n; i++) if (!home.player.stock.receive(good)) home.lay(good, at, 0.8);
    home.events.emit('jobTaken', { station, job });
  }
  /** Gems that finish everything in the open station, or 0 when there is nothing to finish. */
  get rushPrice(): number {
    return this.open ? gemsFor(queueTime(this.open.work)) : 0;
  }
  rush(): void {
    const station = this.open;
    const gems = this.rushPrice;
    if (!station || !gems || !this.home.player.stock.payGems(gems)) return;
    this.home.events.emit('gemsSpent', { at: this.edgeOf(station), n: gems });
    const waiting = station.work.out.length;
    const done = runQueue(station.work, Infinity, this.leftovers);
    this.tellMore(station, done, waiting);
    this.finished(done);
    this.empty(station);
  }

  // ---------- More at a time ----------

  /** The next upgrade of a kind of station, with the places it gives here. Null after the last one. */
  nextUpgrade(station: Station): { places: number; cost: Goods } | null {
    const level = this.levels[station.id];
    const next = stationInfo(station.id).upgrades[level];
    return next ? { cost: next.cost, places: placesOf(station.work, station.id, level + 1) } : null;
  }
  isLargest(id: StationId): boolean {
    return this.levels[id] >= stationInfo(id).upgrades.length;
  }
  enlarge(): boolean {
    const station = this.open;
    const next = station && this.nextUpgrade(station);
    const { player, events } = this.home;
    if (!next || !player.stock.pay(next.cost)) return false;
    this.levels[station.id] += 1;
    this.tossAll(next.cost, station);
    events.emit('stationGrown', {
      station,
      places: next.places,
      isLargest: this.isLargest(station.id),
    });
    player.gain('building', XP.station);
    if (station.id === 'furnace') player.reach('largerfurnace');
    return true;
  }

  // ---------- A better anvil ----------

  /** The chance that a bar is not used up at an anvil. */
  get saves(): number {
    return ANVIL.upgrades[this.levels.anvil - 1]?.saves ?? 0;
  }
  /** The next upgrade of the anvils. Null after the last one. */
  get nextAnvil(): { saves: number; cost: Goods } | null {
    return ANVIL.upgrades[this.levels.anvil] ?? null;
  }
  improveAnvil(): boolean {
    const { pieces, hero, player, events } = this.home;
    const anvil = pieces.nearest('anvil', hero.position);
    const next = this.nextAnvil;
    if (!anvil || !next || !player.stock.pay(next.cost)) return false;
    this.levels.anvil += 1;
    this.tossTo(anvil, next.cost);
    events.emit('anvilGrown', { piece: anvil, saves: next.saves, isBest: !this.nextAnvil });
    player.gain('building', XP.station);
    player.reach('betteranvil');
    return true;
  }
  /** Something was made from these goods. The anvil may give some of the bars back. */
  saveBars(used: Goods, anvil: Vec2): void {
    const { home, saves } = this;
    if (!saves) return;
    for (const [good, n] of entries(used)) {
      if (!BARS.includes(good)) continue;
      let saved = 0;
      for (let i = 0; i < n; i++) if (home.rng.chance(saves)) saved += 1;
      if (!saved) continue;
      for (let i = 0; i < saved; i++) if (!home.player.stock.receive(good)) home.lay(good, anvil, 0.8);
      home.events.emit('barsSaved', { at: { x: anvil.x, z: anvil.z }, good, n: saved });
    }
  }

  // ---------- Another furnace ----------

  /** Whether the next furnace is the expensive one. */
  get isNextSecond(): boolean {
    return this.home.pieces.furnaces.length >= this.furnaces;
  }
  /** Why the player cannot have another furnace, or an empty string. */
  get lock(): string {
    if (!this.isNextSecond) return '';
    return this.isLargest('furnace') ? '' : 'Make your first furnace as large as it can be';
  }
  get furnaceCost(): Goods | null {
    return this.isNextSecond ? SECOND_FURNACE.cost : null;
  }
  /** A furnace was built. */
  furnaceBuilt(): void {
    const { pieces, player } = this.home;
    if (pieces.furnaces.length <= this.furnaces) return;
    this.furnaces = pieces.furnaces.length;
    player.reach('secondfurnace');
  }

  /** Where things fly to: a furnace itself, or the side of the mill where the player stands. */
  private edgeOf({ piece }: Station): Vec2 {
    return piece ?? this.home.repairs.edgeOf('mill');
  }
  private tossAll(goods: Goods, station: Station): void {
    this.tossTo(this.edgeOf(station), goods);
  }
  private tossTo(at: Vec2, goods: Goods): void {
    entries(goods)
      .flatMap(([good, n]) => Array.from({ length: Math.min(n, 5) }, () => good))
      .forEach((good, i) => this.home.toss(good, at, 0.9, 1, i * 0.09));
  }
}

const fluxGoods = (heated: readonly Heated[]): Goods =>
  Object.fromEntries(FLUX_IDS.filter((id) => heated.includes(id)).map((id) => [FLUXES[id].good, 1]));
const BARS: readonly GoodId[] = BAR_IDS;
