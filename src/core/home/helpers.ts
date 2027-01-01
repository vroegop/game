import {
  DUTIES,
  BUILDER,
  DUTY_IDS,
  HELPER,
  HELPER_IDS,
  helperInfo,
  type DutyId,
  type Goods,
  type GoodId,
  type HelperId,
  type LivestockId,
  type SiteId,
} from '../data';
import { distance, type Vec2 } from '../math';
import { dutiesWith, helperRate } from '../rules/helpers';
import { Body } from '../sim/body';
import { placesFor } from './forage';
import type { HomeSim } from './home';
import { KeeperShift } from './keeperShift';
import { whoIn } from './livestock';
import { MineShift } from './mineShift';
import type { KeeperWhy } from './keepers';
import { lieDown } from './night';
import { CAMP } from './island';
import { landAt } from './sea';
import { Trip } from './trip';
import { Walker } from './walker';
import type { LandId } from '../rules/stock';

/** From the middle of a tree to where they pick up branches. */
const BESIDE_TREE = 1.4;

export interface HelperState {
  id: HelperId;
  /** What they gather, in the order the player wants it. */
  duties: DutyId[];
  /** Gathered, but not brought in yet. */
  ready: Partial<Record<DutyId, number>>;
}
export const newHelper = (id: HelperId): HelperState => ({ id, duties: [...DUTY_IDS], ready: {} });
/** Whose bed it is: 0 is the player, and everyone else has a number of their own. */
export const ownerOf = (id: HelperId) => HELPER_IDS.indexOf(id) + 1;

/** Why a helper does not gather something now. */
export type WhyNot = 'locked' | 'noChest' | 'full' | 'nowhere';
/** What the player sees a helper do. */
export type Activity =
  | { what: 'gather' | 'bring'; duty: DutyId }
  | { what: 'build'; at: SiteId }
  | { what: 'sleep' }
  /** In the Deep Mine, where a full cart makes them wait. */
  | { what: 'mine'; waits: boolean }
  /** With the animals, and what stops them there. */
  | { what: 'care'; whose: LivestockId[]; why: KeeperWhy | null }
  | { what: 'idle'; why: WhyNot };

type Task =
  'rest' | 'toPlace' | 'gather' | 'toChest' | 'asleep' | 'toSite' | 'build' | 'toHome' | 'mine' | 'animals';

/** Someone who lives with the player and brings in what lies around. */
export class Helper {
  readonly body: Body;
  readonly id: HelperId;
  readonly name: string;
  /** For the renderer: what they have in the hand on the way back. */
  carrying: DutyId | null = null;
  duties: DutyId[];
  /** Pieces gathered but not brought in yet, with the part of the next one. */
  readonly ready: Record<DutyId, number>;
  private readonly home: HomeSim;
  private task: Task = 'rest';
  private wait: number;
  private goal: Vec2 = CAMP;
  /** Where they pick something up, and what. */
  private place: Vec2 | null = null;
  private seeking: DutyId | null = null;
  private readonly walker: Walker;
  /** What they went to build. */
  private site: SiteId | null = null;
  private readonly trip: Trip;
  private readonly mine: MineShift;
  private readonly animals: KeeperShift;
  private livesAt: { bed: Vec2 | null; land: LandId } = { bed: null, land: 'home' };

  /** Their number among the owners of beds. */
  readonly owner: number;
  private readonly places = new Map<DutyId, { key: string; list: Vec2[] }>();
  /** The player heard about this reason to stand still. */
  private told: WhyNot | null = null;
  private shown = '';

  constructor(home: HomeSim, from: HelperState) {
    this.home = home;
    this.id = from.id;
    this.owner = ownerOf(from.id);
    this.name = helperInfo(from.id).name;
    this.wait = this.owner;
    this.duties = dutiesWith(null, from.duties);
    this.ready = { wood: 0, stone: 0, ore: 0, tin: 0, iron: 0, ...from.ready };
    this.body = new Body(home.freeSpot(this.bed));
    this.walker = new Walker(home, this.body, HELPER.speed);
    this.trip = new Trip(home, this.body, this.walker);
    this.mine = new MineShift(home, this.body, this.walker, this.id);
    this.animals = new KeeperShift(home, this.body, this.walker, this.id);
  }
  save(): HelperState {
    return { id: this.id, duties: [...this.duties], ready: { ...this.ready } };
  }

  /** Where they live. Without a bed they camp by the fire. */
  get bed(): Vec2 {
    return this.home.pieces.bedOf(this.owner) ?? CAMP;
  }
  /** The island they live on, with the chests that they fill. */
  get land(): LandId {
    const { bed } = this;
    if (this.livesAt.bed !== bed) this.livesAt = { bed, land: landAt(bed) ?? 'home' };
    return this.livesAt.land;
  }
  /** Where they put things down. Without a chest that is at home. */
  private get store(): Vec2 {
    return this.chest ?? this.bed;
  }
  /** The chest that they bring things to. */
  private get chest(): Vec2 | null {
    const chest = this.home.pieces.nearest('chest', this.bed);
    return chest && distance(chest, this.bed) < HELPER.toChest ? chest : null;
  }

  // ---------- What to do ----------

  /** Why they cannot do something now, or null when they can. */
  whyNot(duty: DutyId): WhyNot | null {
    const { player } = this.home;
    const { opens } = DUTIES[duty];
    if (opens && !player.quests.did(opens)) return 'locked';
    if (!player.stock.hasChestOn(this.land) || !this.chest) return 'noChest';
    if (this.home.wanted(duty, this.land) <= 0) return 'full';
    return this.placesOf(duty).length ? null : 'nowhere';
  }
  /** The first thing on the list that they can do. */
  get duty(): DutyId | null {
    return this.duties.find((duty) => !this.whyNot(duty)) ?? null;
  }
  get activity(): Activity {
    if (this.task === 'asleep') return { what: 'sleep' };
    const job = this.home.crew.jobOf(this);
    if (job) return { what: 'build', at: job.id };
    const work = this.home.workOf(this.id);
    if (work === 'mine') return { what: 'mine', waits: this.home.mine.isFull };
    if (work === 'animals') {
      const { keepers } = this.home.livestock;
      const barns = keepers.of(this.id);
      const why = barns.map((barn) => keepers.whyNot(barn)).find((reason) => reason) ?? null;
      return { what: 'care', whose: [...new Set(barns.map(whoIn))], why };
    }
    if (this.carrying) return { what: 'bring', duty: this.carrying };
    const { duty } = this;
    if (duty) return { what: 'gather', duty };
    // Full storage is something the player can change, so that reason goes first.
    const reasons = this.duties.map((d) => this.whyNot(d));
    const why = (['noChest', 'full', 'nowhere'] as const).find((reason) => reasons.includes(reason));
    return { what: 'idle', why: why ?? 'nowhere' };
  }
  /** Whether they stand at what they build. */
  get isBuilding(): boolean {
    return this.task === 'build' || (this.task === 'toSite' && this.atSite);
  }
  private get atSite(): boolean {
    return !!this.site && distance(this.body.position, this.home.crew.placeOf(this.site)) < BUILDER.arrives;
  }
  /** For the renderer: a hammer in the hand. */
  get hasHammer(): boolean {
    return this.task === 'toSite' || this.task === 'build';
  }
  /** The player wants this first. They drop what they are doing, unless their hands are full. */
  putFirst(duty: DutyId): void {
    if (this.whyNot(duty) === 'locked') return;
    this.duties = dutiesWith(duty, this.duties);
    this.told = null;
    if (this.task === 'toPlace' || this.task === 'gather') {
      this.body.stop();
      this.start('rest');
    }
    if (this.task === 'rest') this.wait = Math.min(this.wait, 0.3);
    this.home.events.emit('helperSteered', { helper: this, duty });
  }

  private placesOf(duty: DutyId): Vec2[] {
    const { x, z } = this.bed;
    const { version } = this.home.plants;
    const key = DUTIES[duty].from === 'trees' ? `${x},${z},${version}` : `${x},${z}`;
    let known = this.places.get(duty);
    if (known?.key !== key) {
      known = { key, list: placesFor(this.home, duty, { x, z }) };
      this.places.set(duty, known);
    }
    return known.list;
  }

  /** What is in their basket, for the renderer. */
  get basket(): GoodId | null {
    return this.task === 'animals' ? this.animals.carrying : null;
  }

  /** Time passes. This also counts while nobody sees them walk. Whoever has other work gathers nothing. */
  pass(dt: number): void {
    if (this.home.crew.jobOf(this) || this.home.workOf(this.id)) return;
    const { duty } = this;
    if (duty) this.ready[duty] += dt * this.rate(duty);
  }
  private rate(duty: DutyId): number {
    const { player } = this.home;
    return helperRate(duty, player.levels) * player.perk('helpers');
  }
  /** One big step for the time the game was closed. Goes down the list as things fill up. */
  away(seconds: number): Goods {
    const brought: Goods = {};
    if (this.home.workOf(this.id)) return brought;
    for (let left = seconds * HELPER.awayPace; left > 0;) {
      const { duty } = this;
      if (!duty) break;
      const rate = this.rate(duty);
      const goal = Math.floor(this.ready[duty]) + this.home.wanted(duty, this.land);
      const time = (goal - this.ready[duty]) / rate;
      if (time > left) this.ready[duty] += left * rate;
      else this.ready[duty] = goal;
      left -= time;
      for (const [good, n] of Object.entries(this.unload()))
        brought[good as DutyId] = (brought[good as DutyId] ?? 0) + n;
    }
    return brought;
  }
  /** Puts down everything there is room for. */
  private unload(): Goods {
    const brought: Goods = {};
    for (const duty of DUTY_IDS) {
      const n = this.home.bringIn(duty, Math.floor(this.ready[duty]), this.land);
      if (!n) continue;
      this.ready[duty] -= n;
      brought[duty] = n;
    }
    return brought;
  }
  /** Something that is ready to be brought in, and that has room. */
  private get load(): DutyId | null {
    return this.duties.find((duty) => this.ready[duty] >= 1 && this.home.hasRoom(duty, this.land)) ?? null;
  }

  // ---------- Day and night ----------

  /** Helpers sleep when the player does. The night is short, so they do not walk to bed. */
  sleep(): void {
    const { body } = this;
    if (this.task === 'asleep') return;
    this.carrying = null;
    body.stop();
    this.mine.leave();
    this.animals.leave();
    const bed = this.home.pieces.bedOf(this.owner);
    this.task = 'asleep';
    if (bed) {
      lieDown(body, bed);
    } else body.perform('sitDown', { onDone: () => body.move('sit') });
  }
  wake(): void {
    const { body, home } = this;
    if (this.task !== 'asleep') return;
    body.stop();
    if (body.lift) body.place(home.freeSpot(this.bed));
    body.lift = 0;
    body.move('idle');
    // Whoever was building goes back there.
    this.site = null;
    this.start('rest');
    this.wait = home.rng.range(0.5, 2.5);
  }
  get asleep(): boolean {
    return this.task === 'asleep';
  }

  /** Says hello to the player before starting to work. */
  greet(hero: Vec2): void {
    this.body.look(hero);
    this.body.yaw = this.body.heading;
    this.body.perform('wave');
    this.wait = 2.5;
  }

  step(dt: number): void {
    const { body } = this;
    body.begin();
    this.wait -= dt;
    if (this.task !== 'asleep' && !body.busy) {
      if (this.wait <= 0) this.work(dt);
      else body.move('idle');
    }
    body.step(dt);
    this.report();
  }
  /** Lets the interface know when they start something else. */
  private report(): void {
    const { activity } = this;
    const now = Object.values(activity).join();
    if (now === this.shown) return;
    this.shown = now;
    this.home.events.emit('changed', undefined);
  }

  private work(dt: number): void {
    const { body } = this;
    this.followOrders();
    switch (this.task) {
      case 'toSite':
        if (this.trip.go(this.goal, 0.5, dt)) this.build(BUILDER.blows);
        return;
      case 'mine':
      case 'animals':
        return this[this.task].step(dt);
      case 'toHome':
        if (this.trip.go(this.bed, 2, dt)) this.start('rest');
        return;
      case 'build':
      case 'rest':
        body.move('idle');
        this.choose();
        return;
      case 'toPlace':
        if (this.duty !== this.seeking) this.start('rest');
        else if (this.walker.walk(this.goal, 0.5, dt)) this.gather();
        return;
      case 'toChest':
        if (this.walker.walk(this.store, 1.7, dt)) this.deliver();
        return;
      case 'gather':
        // Something stopped them halfway.
        this.start('rest');
        return;
      case 'asleep':
        return;
    }
  }

  /** Leaves everything for something to build or other work, and goes home when that is over. */
  private followOrders(): void {
    const { crew } = this.home;
    const next = crew.jobOf(this)?.id ?? null;
    const work = next ? null : this.home.workOf(this.id);
    if (work && work === this.task) return;
    const had = this.task === 'mine' || this.task === 'animals' ? this.task : null;
    if (had) this[had].leave();
    if (work) {
      this.site = null;
      this.carrying = null;
      this[work].begin();
      return this.start(work);
    }
    if (had && !next) this.goHome();
    if (next === this.site) return;
    this.site = next;
    this.carrying = null;
    this.told = null;
    if (next) this.goal = crew.standAt(next);
    this.start(next ? 'toSite' : 'toHome');
    this.trip.begin();
  }
  private goHome(): void {
    this.start('toHome');
    this.trip.begin();
  }
  /** Some blows with the hammer, and then on to another place around it. */
  private build(blows: number): void {
    const { body, site, home } = this;
    if (!site) return;
    this.task = 'build';
    const at = home.crew.edgeOf(site, body.position);
    body.look(at);
    body.move('idle');
    body.perform('hammer', {
      onImpact: () => home.events.emit('helperBlow', { helper: this, site, at }),
      onDone: () => {
        if (home.crew.jobOf(this)?.id !== site) return;
        if (blows > 1) return this.build(blows - 1);
        this.goal = home.crew.standAt(site);
        this.start('toSite');
      },
    });
  }

  private choose(): void {
    const { home, load, duty } = this;
    if (this.site) {
      this.goal = home.crew.standAt(this.site);
      return this.start('toSite');
    }
    if (load) {
      this.carrying = load;
      return this.start('toChest');
    }
    if (!duty) return this.standStill();
    this.told = null;
    this.seeking = duty;
    const place = home.rng.pick(this.placesOf(duty));
    this.place = place;
    const angle = home.rng.range(0, Math.PI * 2);
    const beside = DUTIES[duty].from === 'trees' ? BESIDE_TREE : 0;
    this.goal = home.freeSpot({
      x: place.x + Math.cos(angle) * beside,
      z: place.z + Math.sin(angle) * beside,
    });
    this.start('toPlace');
  }
  /** Nothing to do. The player hears why, once for the same reason until they work again. */
  private standStill(): void {
    this.wait = 1;
    const { activity } = this;
    if (activity.what !== 'idle' || activity.why === this.told) return;
    this.told = activity.why;
    this.home.events.emit('helperIdle', { helper: this, why: activity.why });
  }

  /** Looks around in one place. Without anything to bring in yet, they go on to the next. */
  private gather(): void {
    const { body } = this;
    this.task = 'gather';
    if (this.place && distance(this.place, body.position) > 0.1) body.look(this.place);
    body.move('idle');
    const again = () => body.perform('pickUp', { onDone: () => this.choose() });
    body.perform('pickUp', { onDone: again });
  }

  private deliver(): void {
    const { home, body } = this;
    this.carrying = null;
    this.start('rest');
    this.wait = home.rng.range(2, 5);
    body.move('idle');
    body.perform('use', { speed: 1.3 });
    const goods = this.unload();
    if (Object.keys(goods).length) home.events.emit('helperBrought', { helper: this, goods });
  }

  private start(task: Task): void {
    this.task = task;
    this.walker.forget();
  }
}
