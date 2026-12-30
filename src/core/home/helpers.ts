import {
  DUTIES,
  DUTY_IDS,
  HELPER,
  HELPER_IDS,
  helperInfo,
  type DutyId,
  type Goods,
  type HelperId,
} from '../data';
import { distance, type Vec2 } from '../math';
import { dutiesWith, helperRate } from '../rules/helpers';
import { findPath, type Ground } from '../rules/path';
import { Body } from '../sim/body';
import { placesFor } from './forage';
import type { HomeSim } from './home';
import { lieDown } from './night';
import { CAMP } from './island';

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
  { what: 'gather' | 'bring'; duty: DutyId } | { what: 'sleep' } | { what: 'idle'; why: WhyNot };

type Task = 'rest' | 'toPlace' | 'gather' | 'toChest' | 'toBed' | 'asleep';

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
  private path: Vec2[] | null = null;
  /** The ground the path was made for. Building or felling something makes a new one. */
  private ground: Ground | null = null;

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
    this.ready = { wood: 0, stone: 0, ore: 0, iron: 0, ...from.ready };
    this.body = new Body(home.freeSpot(this.bed));
  }
  save(): HelperState {
    return { id: this.id, duties: [...this.duties], ready: { ...this.ready } };
  }

  /** Where they live. Without a bed they camp by the fire. */
  get bed(): Vec2 {
    return this.home.pieces.bedOf(this.owner) ?? CAMP;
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
    if (!player.stock.hasChest || !this.chest) return 'noChest';
    if (this.home.wanted(duty) <= 0) return 'full';
    return this.placesOf(duty).length ? null : 'nowhere';
  }
  /** The first thing on the list that they can do. */
  get duty(): DutyId | null {
    return this.duties.find((duty) => !this.whyNot(duty)) ?? null;
  }
  get activity(): Activity {
    if (this.task === 'asleep' || this.task === 'toBed') return { what: 'sleep' };
    if (this.carrying) return { what: 'bring', duty: this.carrying };
    const { duty } = this;
    if (duty) return { what: 'gather', duty };
    // Full storage is something the player can change, so that reason goes first.
    const reasons = this.duties.map((d) => this.whyNot(d));
    const why = (['noChest', 'full', 'nowhere'] as const).find((reason) => reasons.includes(reason));
    return { what: 'idle', why: why ?? 'nowhere' };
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

  /** Time passes. This also counts while nobody sees them walk. */
  pass(dt: number): void {
    const { duty } = this;
    if (duty) this.ready[duty] += dt * helperRate(duty, this.home.player.levels);
  }
  /** One big step for the time the game was closed. Goes down the list as things fill up. */
  away(seconds: number): Goods {
    const brought: Goods = {};
    for (let left = seconds * HELPER.awayPace; left > 0;) {
      const { duty } = this;
      if (!duty) break;
      const rate = helperRate(duty, this.home.player.levels);
      const goal = Math.floor(this.ready[duty]) + this.home.wanted(duty);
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
      const n = this.home.bringIn(duty, Math.floor(this.ready[duty]));
      if (!n) continue;
      this.ready[duty] -= n;
      brought[duty] = n;
    }
    return brought;
  }
  /** Something that is ready to be brought in, and that has room. */
  private get load(): DutyId | null {
    return this.duties.find((duty) => this.ready[duty] >= 1 && this.home.hasRoom(duty)) ?? null;
  }

  // ---------- Day and night ----------

  /** Goes to bed, at once or on foot. */
  sleep(atOnce: boolean): void {
    const { body } = this;
    if (this.task === 'asleep') return;
    this.carrying = null;
    body.stop();
    if (!atOnce) return this.start('toBed');
    const bed = this.home.pieces.bedOf(this.owner);
    this.task = 'asleep';
    if (bed) {
      lieDown(body, bed);
    } else body.perform('sitDown', { onDone: () => body.move('sit') });
  }
  wake(): void {
    const { body, home } = this;
    if (this.task !== 'asleep' && this.task !== 'toBed') return;
    this.told = null;
    body.stop();
    if (body.lift) body.place(home.freeSpot(this.bed));
    body.lift = 0;
    body.move('idle');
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
    const tired = this.home.helpersSleep;
    if (tired && !body.busy && this.task !== 'toBed') this.sleep(false);
    if (!tired && (this.task === 'asleep' || this.task === 'toBed')) this.wake();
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
    switch (this.task) {
      case 'rest':
        body.move('idle');
        this.choose();
        return;
      case 'toPlace':
        if (this.duty !== this.seeking) this.start('rest');
        else if (this.walk(this.goal, 0.5, dt)) this.gather();
        return;
      case 'toChest':
        if (this.walk(this.store, 1.7, dt)) this.deliver();
        return;
      case 'toBed':
        if (this.walk(this.bed, 1.4, dt)) this.sleep(true);
        return;
      case 'gather':
        // Something stopped them halfway.
        this.start('rest');
        return;
      case 'asleep':
        return;
    }
  }

  private choose(): void {
    const { home, load, duty } = this;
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
  /** Nothing to do. The player hears why, once a day for the same reason. */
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
    this.path = null;
  }

  /** Follows a path and says when it has arrived. */
  private walk(to: Vec2, near: number, dt: number): boolean {
    const { home, body } = this;
    const at = body.position;
    if (distance(to, at) < near) return true;
    const ground = home.ground;
    if (!this.path || this.ground !== ground) {
      this.ground = ground;
      const spot = home.freeSpot(to);
      this.path = findPath(ground, at, spot);
      if (!this.path) {
        // Walled in completely. Better a small wonder than a helper who is lost for good.
        const from = { ...at };
        body.place(spot);
        home.events.emit('helperFreed', { from, to: spot });
        return true;
      }
    }
    for (let left = HELPER.speed * dt; left > 0 && this.path.length;) {
      const next = this.path[0]!;
      const d = distance(next, at);
      if (d > left) {
        body.look(next);
        at.x += ((next.x - at.x) / d) * left;
        at.z += ((next.z - at.z) / d) * left;
        break;
      }
      at.x = next.x;
      at.z = next.z;
      left -= d;
      this.path.shift();
    }
    body.move('walk', HELPER.speed / 2);
    return !this.path.length;
  }
}
