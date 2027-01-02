import {
  isDungeon,
  BUILDER,
  entries,
  ERRAND,
  HELPER,
  HELPER_IDS,
  helperInfo,
  type GoodId,
  type Goods,
  type HelperId,
  type LivestockId,
  type SiteId,
  type WayId,
} from '../data';
import { distance, type Vec2 } from '../math';
import { levelOf } from '../rules/skills';
import { haulWorth, planErrands, type Errand } from '../rules/errands';
import { inRoom } from '../rules/grid';
import type { LandId } from '../rules/stock';
import { Body } from '../sim/body';
import type { HomeSim } from './home';
import { CAMP } from './island';
import { KeeperShift } from './keeperShift';
import type { KeeperWhy } from './keepers';
import { whoIn } from './livestock';
import { MineShift } from './mineShift';
import { lieDown } from './night';
import { landAt } from './sea';
import { Trip } from './trip';
import { Walker } from './walker';

/** An errand that the player picked. */
interface Going extends Errand {
  /** Seconds until they are back. At 0 they wait for the player with the haul. */
  left: number;
}
export interface HelperState {
  id: HelperId;
  errand: Going | null;
  /** They went out since the last night, and need one before they go again. */
  tired: boolean;
  /** What the player can choose from today. */
  choices: Errand[];
}
export const newHelper = (id: HelperId): HelperState => ({ id, errand: null, tired: false, choices: [] });
/** Whose bed it is: 0 is the player, and everyone else has a number of their own. */
export const ownerOf = (id: HelperId) => HELPER_IDS.indexOf(id) + 1;

/** What the player sees a helper do. */
export type Activity =
  /** Waits for the player to choose something. */
  | { what: 'free' }
  | { what: 'out'; way: WayId }
  /** Back, with something for the player. */
  | { what: 'haul' }
  | { what: 'build'; at: SiteId }
  /** `tired` when that is from an errand, and not because the player sleeps too. */
  | { what: 'sleep'; tired: boolean }
  /** In the Deep Mine, where a full cart makes them wait. */
  | { what: 'mine'; waits: boolean }
  /** With the animals, and what stops them there. */
  | { what: 'care'; whose: LivestockId[]; why: KeeperWhy | null };

type Task =
  | 'rest'
  | 'stroll'
  | 'leave'
  | 'gone'
  | 'toBed'
  | 'asleep'
  | 'toSite'
  | 'build'
  | 'toHome'
  | 'mine'
  | 'animals';

/** Directions in which they look for a place to wait. */
const AROUND = 12;
/** From this far they come back into view. */
const COMES_FROM = 15;
/** So far off they go before nobody sees them any more. */
const GOES_TO = 26;

/**
 * Someone who lives with the player. Once a day they fetch what the player chooses, and hold it until the player
 * takes it. In between they build, dig in the mine or look after animals when the player asks for that.
 */
export class Helper {
  readonly body: Body;
  readonly id: HelperId;
  readonly name: string;
  errand: Going | null;
  tired: boolean;
  choices: Errand[];
  private readonly home: HomeSim;
  private task: Task = 'rest';
  private wait: number;
  private goal: Vec2 = CAMP;
  private readonly walker: Walker;
  /** What they went to build. */
  private site: SiteId | null = null;
  private readonly trip: Trip;
  private readonly mine: MineShift;
  private readonly animals: KeeperShift;
  private livesAt: { bed: Vec2 | null; land: LandId } = { bed: null, land: 'home' };
  private porchAt: { key: string; at: Vec2 } | null = null;
  /** Seconds since they set out. */
  private walked = 0;

  /** Their number among the owners of beds. */
  readonly owner: number;
  private shown = '';

  constructor(home: HomeSim, from: HelperState) {
    this.home = home;
    this.id = from.id;
    this.owner = ownerOf(from.id);
    this.name = helperInfo(from.id).name;
    this.wait = this.owner;
    this.errand = from.errand && { ...from.errand, goods: { ...from.errand.goods } };
    this.tired = from.tired;
    this.choices = from.choices.map(copyOf);
    this.body = new Body(home.freeSpot(this.bed));
    this.walker = new Walker(home, this.body, HELPER.speed);
    this.trip = new Trip(home, this.body, this.walker);
    this.mine = new MineShift(home, this.body, this.walker, this.id);
    this.animals = new KeeperShift(home, this.body, this.walker, this.id);
    if (this.isOut) {
      this.task = 'gone';
      this.body.hidden = true;
    }
  }
  save(): HelperState {
    const { id, errand, tired, choices } = this;
    return {
      id,
      errand: errand && { ...copyOf(errand), left: errand.left },
      tired,
      choices: choices.map(copyOf),
    };
  }

  /** Where they live. Without a bed they camp by the fire. */
  get bed(): Vec2 {
    return this.home.pieces.bedOf(this.owner) ?? CAMP;
  }
  /** The island they live on. */
  get land(): LandId {
    const { bed } = this;
    if (this.livesAt.bed !== bed) this.livesAt = { bed, land: landAt(bed) ?? 'home' };
    return this.livesAt.land;
  }
  /** Where they wait for the player: beside the campfire, out of the way of everything that has a menu. */
  private get porch(): Vec2 {
    const { home, bed } = this;
    const key = `${bed.x},${bed.z},${home.pieces.version}`;
    if (this.porchAt?.key !== key) this.porchAt = { key, at: this.findPorch() };
    return this.porchAt.at;
  }
  private findPorch(): Vec2 {
    const { home, bed, owner } = this;
    const { pieces } = home;
    const camp = home.camps.nearest(bed);
    const middle = distance(camp, bed) < camp.radius ? camp : bed;
    const from = Math.atan2(bed.x - middle.x, bed.z - middle.z) + owner * 0.5;
    const isOpen = (at: Vec2) =>
      distance(at, middle) > HELPER.porch[0] - 0.8 &&
      !pieces.rooms.some((room) => inRoom(room, at)) &&
      !pieces.list.some((p) => home.hasOffer(p) && distance(p, at) < HELPER.clear);
    for (const paces of HELPER.porch)
      for (let i = 0; i < AROUND; i++) {
        // First on the side of their own bed, and then further and further around the fire.
        const angle = from + (Math.ceil(i / 2) * (i % 2 ? 1 : -1) * Math.PI * 2) / AROUND;
        const at = home.freeSpot({
          x: middle.x + Math.sin(angle) * paces,
          z: middle.z + Math.cos(angle) * paces,
        });
        if (isOpen(at)) return at;
      }
    return home.freeSpot(bed);
  }

  // ---------- Errands ----------

  get isOut(): boolean {
    return !!this.errand && this.errand.left > 0;
  }
  /** What they hold for the player. */
  get haul(): Goods | null {
    return this.errand && this.errand.left <= 0 ? this.errand.goods : null;
  }
  /** Seconds until they are back. */
  get timeLeft(): number {
    return (this.errand?.left ?? 0) / this.home.player.perk('helpers');
  }
  /** How long an errand takes now. */
  get takes(): number {
    return ERRAND.seconds / this.home.player.perk('helpers');
  }
  /** Whether the player can give them something to fetch. */
  get isFree(): boolean {
    const { home, id } = this;
    const job = home.crew.jobOf(this);
    // Rattle goes on with the rubble when they leave it.
    const isBound = job && !isDungeon(job.id);
    return !this.errand && !this.tired && !this.asleep && !isBound && !home.workOf(id);
  }
  /** Whether an errand, or the rest after it, keeps them from other work. */
  get isTaken(): boolean {
    return !!this.errand || this.tired;
  }
  /** Goes out for one of the choices. Returns whether they do. */
  send(way: WayId): boolean {
    const choice = this.choices.find((errand) => errand.way === way);
    if (!choice || !this.isFree) return false;
    const { home, body } = this;
    this.errand = { ...copyOf(choice), left: ERRAND.seconds };
    this.tired = true;
    this.choices = [];
    home.crew.share();
    body.stop();
    body.move('idle');
    body.perform('cheer', { speed: 1.5 });
    this.start('rest');
    home.player.reach('errand');
    home.events.emit('helperSent', { helper: this, way });
    return true;
  }
  /** The player takes what they hold. What the chest has no room for lies on the ground beside them. */
  give(): boolean {
    const { haul, home, body } = this;
    if (!haul) return false;
    const { stock } = home.player;
    const over: Goods = {};
    for (const [good, n] of entries(haul)) {
      let taken = 0;
      while (taken < n && stock.receive(good)) taken += 1;
      if (taken < n) over[good] = n - taken;
    }
    this.errand = null;
    for (const [good, n] of entries(over)) home.scatter(good, n, body.position);
    if (!this.isEmployed && !this.site) {
      body.stop();
      body.move('idle');
      body.look(home.hero.position);
      body.perform('use', { speed: 1.3 });
      this.start('rest');
      this.wait = 1.6;
    }
    home.events.emit('helperGave', { helper: this, goods: haul, over });
    return true;
  }
  /** Time passes, also while nobody sees them. Returns whether they came back in it. */
  pass(dt: number): boolean {
    const { errand } = this;
    if (!errand || errand.left <= 0) return false;
    errand.left = Math.max(0, errand.left - dt * this.home.player.perk('helpers'));
    return errand.left === 0;
  }
  /** A new day, with new choices. Whoever was out came back in the night. Returns whether they did. */
  dawn(): boolean {
    const { errand } = this;
    const wasOut = this.isOut;
    if (errand) errand.left = 0;
    this.tired = false;
    this.choices = [];
    return wasOut;
  }
  private plan(): void {
    const { player, rng } = this.home;
    const { stock, quests } = player;
    const worth = haulWorth(player.levels, levelOf(player.xp.building).level);
    this.choices = planErrands({ stock, quests, land: this.land, worth }, rng);
    this.home.events.emit('changed', undefined);
  }

  get activity(): Activity {
    const { home, errand } = this;
    const job = home.crew.jobOf(this);
    if (this.asleep) return { what: 'sleep', tired: this.tired && !home.night.now };
    if (job) return { what: 'build', at: job.id };
    if (errand) return errand.left > 0 ? { what: 'out', way: errand.way } : { what: 'haul' };
    const work = home.workOf(this.id);
    if (work === 'mine') return { what: 'mine', waits: home.mine.isFull };
    if (work === 'animals') {
      const { keepers } = home.livestock;
      const barns = keepers.of(this.id);
      const why = barns.map((barn) => keepers.whyNot(barn)).find((reason) => reason) ?? null;
      return { what: 'care', whose: [...new Set(barns.map(whoIn))], why };
    }
    return this.tired ? { what: 'sleep', tired: true } : { what: 'free' };
  }
  /** Whether they stand at what they build. */
  get isBuilding(): boolean {
    return this.task === 'build' || (this.task === 'toSite' && this.atSite);
  }
  private get atSite(): boolean {
    return !!this.site && distance(this.body.position, this.home.crew.placeOf(this.site)) < BUILDER.arrives;
  }
  /** For the renderer: what is in the hand. */
  get tool(): 'hammer' | 'pickaxe' | null {
    if (this.task !== 'toSite' && this.task !== 'build') return null;
    return this.site && isDungeon(this.site) ? 'pickaxe' : 'hammer';
  }
  /** What is in their basket, for the renderer. */
  get basket(): GoodId | null {
    if (this.task === 'animals') return this.animals.carrying;
    const { haul } = this;
    return haul && !this.asleep && !this.tool ? (entries(haul)[0]?.[0] ?? null) : null;
  }
  private get isEmployed(): boolean {
    return this.task === 'mine' || this.task === 'animals';
  }

  // ---------- Day and night ----------

  /** Helpers sleep when the player does. The night is short, so they do not walk to bed. */
  sleep(): void {
    if (this.asleep || this.isOut) return;
    this.body.stop();
    this.mine.leave();
    this.animals.leave();
    this.goToSleep();
  }
  private goToSleep(): void {
    const { body } = this;
    const bed = this.home.pieces.bedOf(this.owner);
    this.start('asleep');
    if (bed) lieDown(body, bed);
    else body.perform('sitDown', { onDone: () => body.move('sit') });
  }
  wake(): void {
    if (!this.asleep) return;
    this.getUp();
    this.wait = this.home.rng.range(0.5, 2.5);
  }
  private getUp(): void {
    const { body, home } = this;
    body.stop();
    if (body.lift) body.place(home.freeSpot(this.bed));
    body.lift = 0;
    body.move('idle');
    // Whoever was building goes back there.
    this.site = null;
    this.start('rest');
  }
  get asleep(): boolean {
    return this.task === 'asleep';
  }

  /** Says hello to the player. */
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
    if (!this.choices.length && this.isFree) this.plan();
    if (!body.busy) this.live(dt);
    body.step(dt);
    this.report();
  }
  /** Lets the interface know when they start something else. */
  private report(): void {
    const now = `${Object.values(this.activity).join()},${this.isFree}`;
    if (now === this.shown) return;
    this.shown = now;
    this.home.events.emit('changed', undefined);
  }

  private live(dt: number): void {
    const { body } = this;
    if (this.asleep) {
      // Something to build is worth getting up for.
      if (!this.home.night.now && this.home.crew.jobOf(this)) this.getUp();
      return;
    }
    if (this.isOut) return this.leave(dt);
    if (this.task === 'gone' || this.task === 'leave') this.comeBack();
    this.followOrders();
    switch (this.task) {
      case 'toSite':
        if (this.trip.go(this.goal, 0.5, dt)) this.build(BUILDER.blows);
        return;
      case 'mine':
      case 'animals':
        return this[this.task].step(dt);
      case 'toHome':
        // Nobody has to run after them.
        if (this.noticesHero) {
          body.move('idle');
          return body.look(this.home.hero.position);
        }
        if (this.trip.go(this.porch, 0.4, dt)) this.start('rest');
        return;
      case 'toBed':
        if (this.trip.go(this.bed, 1.5, dt)) this.goToSleep();
        return;
      case 'stroll':
        if (this.noticesHero || this.walker.walk(this.goal, 0.4, dt)) this.rest();
        return;
      default:
        body.move('idle');
        if (this.site) {
          this.goal = this.home.crew.standAt(this.site);
          return this.start('toSite');
        }
        if (this.noticesHero) body.look(this.home.hero.position);
        else if (this.wait <= 0) this.choose();
    }
  }
  /** Whoever has something to ask or to give stands still when the player comes. */
  private get noticesHero(): boolean {
    return (
      !(this.tired && !this.errand) && distance(this.home.hero.position, this.body.position) < HELPER.notices
    );
  }
  private rest(): void {
    this.start('rest');
    this.wait = this.home.rng.range(3, 8);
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
      this[work].begin();
      return this.start(work);
    }
    if (had && !next) this.goTo('toHome');
    if (next === this.site) return;
    this.site = next;
    if (next) this.goal = crew.standAt(next);
    this.goTo(next ? 'toSite' : 'toHome');
  }
  private goTo(task: 'toSite' | 'toHome' | 'toBed'): void {
    this.start(task);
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
    body.perform(isDungeon(site) ? 'mine' : 'hammer', {
      onImpact: () => home.events.emit('helperBlow', { helper: this, site, at }),
      onDone: () => {
        if (home.crew.jobOf(this)?.id !== site) return;
        if (blows > 1) return this.build(blows - 1);
        this.goal = home.crew.standAt(site);
        this.start('toSite');
      },
    });
  }

  /** Nothing else to do: to bed after an errand, and otherwise a few steps around the place where they wait. */
  private choose(): void {
    const { home, porch, body } = this;
    if (this.tired && !this.errand) return this.goTo('toBed');
    if (distance(body.position, porch) > HELPER.strolls + 2) return this.goTo('toHome');
    // With something in the basket they stay where the player finds them.
    if (this.errand) return this.rest();
    const angle = home.rng.range(0, Math.PI * 2);
    const away = home.rng.range(0.5, HELPER.strolls);
    const goal = home.freeSpot({ x: porch.x + Math.sin(angle) * away, z: porch.z + Math.cos(angle) * away });
    // Nobody waits at a furnace, where the player has something else to do.
    if (home.pieces.list.some((p) => home.hasOffer(p) && distance(p, goal) < HELPER.clear))
      return this.rest();
    this.goal = goal;
    this.start('stroll');
  }

  // ---------- Out and back ----------

  /** Walks off until the player does not see them any more. */
  private leave(dt: number): void {
    const { body, home } = this;
    if (this.task === 'gone') return;
    if (this.task !== 'leave') {
      this.start('leave');
      this.walked = 0;
      this.goal = this.farFrom(home.hero.position, body.position, GOES_TO);
    }
    this.walked += dt;
    const isSeen = distance(body.position, home.hero.position) < BUILDER.seen;
    const there = this.walker.walk(this.goal, 0.6, dt);
    if (isSeen && !there && this.walked < HELPER.leaves) return;
    if (isSeen) home.events.emit('helperFreed', { from: { ...body.position }, to: { ...body.position } });
    body.hidden = true;
    body.move('idle');
    this.start('gone');
  }
  private comeBack(): void {
    const { body, home, porch } = this;
    if (body.hidden) body.place(this.farFrom(home.hero.position, porch, COMES_FROM));
    body.hidden = false;
    this.goTo('toHome');
  }
  /** Open ground around a place, as far from the player as it gets. */
  private farFrom(hero: Vec2, middle: Vec2, paces: number): Vec2 {
    const { ground } = this.home;
    let best: Vec2 | null = null;
    for (let i = 0; i < AROUND; i++) {
      const angle = (i / AROUND) * Math.PI * 2;
      const at = ground.freeSpot(
        { x: middle.x + Math.sin(angle) * paces, z: middle.z + Math.cos(angle) * paces },
        3,
      );
      if (at && this.home.sameLand(at, middle) && (!best || distance(at, hero) > distance(best, hero)))
        best = at;
    }
    return best ?? this.home.freeSpot(middle);
  }

  private start(task: Task): void {
    this.task = task;
    this.walker.forget();
  }
}
const copyOf = ({ way, goods }: Errand): Errand => ({ way, goods: { ...goods } });
