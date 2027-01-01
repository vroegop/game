import { VILLAGE, VILLAGE_STEPS, VILLAGER_IDS, VILLAGERS, VILLAGERS_SAY, type VillagerId } from '../data';
import { distance, type Vec2 } from '../math';
import { Rng } from '../rng';
import type { Circle } from '../rules/path';
import { Body } from '../sim/body';
import type { HomeSim } from './home';
import {
  JUNO_BERTH,
  PLAYGROUND,
  SQUARE,
  villageObstacles,
  VILLAGER_DAYS,
  VILLAGE_JETTY,
  type Stop,
} from './villageLayout';
import { Walker } from './walker';

export interface VillageState {
  /** The player has been there. */
  known: boolean;
}
export const newVillage = (): VillageState => ({ known: false });

/** How far boats of the player stay away from Juno's boat and from the jetty. */
const KEEP_OFF = 3.4;
const NEAR = 0.3;
/** Villagers have chance of their own, so where they run changes nothing for the player. */
const SEED = 11;
/** Seat of a bench above the ground. */
const BENCH = 0.1;

/** Someone who lives in the village. The player cannot talk to them, but they look up and wave. */
export class Villager {
  readonly id: VillagerId;
  readonly body: Body;
  private readonly home: HomeSim;
  private readonly rng: Rng;
  private readonly walker: Walker;
  private readonly isChild: boolean;
  private stop: Stop;
  private next = 0;
  private task: 'walk' | 'there' = 'walk';
  private wait = 0;
  private greeted = false;
  /** They said something on this visit. */
  hasSpoken = false;

  constructor(home: HomeSim, id: VillagerId, rng: Rng) {
    this.home = home;
    this.rng = rng;
    this.id = id;
    const { work, evening } = VILLAGER_DAYS[id];
    this.isChild = !work.length;
    const first = this.isChild ? PLAYGROUND[VILLAGER_IDS.indexOf(id) % PLAYGROUND.length]! : work[0]!.at;
    this.stop = work[0] ?? evening;
    this.body = new Body(first);
    this.walker = this.isChild
      ? new Walker(home, this.body, VILLAGERS.run, 'run')
      : new Walker(home, this.body, VILLAGERS.walk);
    if (this.isChild) this.play();
    else this.arrive();
  }

  get sits(): Stop['sits'] | undefined {
    return this.task === 'there' ? this.stop.sits : undefined;
  }

  step(dt: number, isEvening: boolean): void {
    const { body } = this;
    body.begin();
    const { evening, work } = VILLAGER_DAYS[this.id];
    if (isEvening !== (this.stop === evening) && work[0] !== evening) this.go(isEvening ? evening : null);
    if (this.task === 'walk') this.walk(dt);
    else this.stay(dt);
    body.step(dt);
  }

  private walk(dt: number): void {
    const { body, home, stop } = this;
    const { hero } = home;
    // Nobody walks through the player. They wait for a moment.
    const ahead = {
      x: body.position.x + Math.sin(body.yaw) * 0.7,
      z: body.position.z + Math.cos(body.yaw) * 0.7,
    };
    if (distance(ahead, hero.position) < 0.6 && this.wait < 1.2) {
      this.wait += dt;
      body.look(hero.position);
      return body.move('idle');
    }
    if (!this.walker.walk(stop.at, NEAR, dt)) return;
    if (this.isChild && !stop.sits) return this.catchBreath();
    this.arrive();
  }
  private arrive(): void {
    const { body, stop } = this;
    this.task = 'there';
    this.wait = stop.seconds;
    if (stop.sits) body.place(stop.at);
    body.look(stop.to);
    body.lift = stop.sits === 'bench' ? BENCH : 0;
    body.move(stop.sits === 'bench' ? 'sitChair' : stop.sits ? 'sit' : 'idle');
  }
  private stay(dt: number): void {
    const { body, stop, home } = this;
    const { position } = home.hero;
    const isNear = home.playing && distance(position, body.position) < VILLAGERS.notices;
    if (!isNear) this.greeted = false;
    else if (!this.greeted && !body.busy && !home.night.now) {
      this.greeted = true;
      if (!stop.sits) {
        body.look(position);
        body.perform('wave', { onDone: () => body.look(stop.to) });
      }
    }
    this.wait -= dt;
    if (body.busy) return;
    if (this.wait <= 0 && this.stop !== VILLAGER_DAYS[this.id].evening) return this.go(null);
    if (stop.act) body.perform(stop.act);
  }
  /** Children stop for a moment, laugh, and run on. */
  private catchBreath(): void {
    const { body, rng } = this;
    this.task = 'there';
    this.wait = rng.range(0.2, 1.8);
    body.move('idle');
    if (rng.chance(0.35)) body.perform('cheer', { speed: 1.2 });
  }

  /** To a place, or to the next thing of the day. */
  private go(to: Stop | null): void {
    const { body } = this;
    const { work } = VILLAGER_DAYS[this.id];
    body.stop();
    body.lift = 0;
    this.walker.forget();
    this.task = 'walk';
    this.wait = 0;
    if (to) this.stop = to;
    else if (this.isChild) this.play();
    else {
      this.next = (this.next + 1) % work.length;
      this.stop = work[this.next]!;
      // Whoever sits all day has nowhere to go.
      if (work.length === 1) this.arrive();
    }
  }
  private play(): void {
    const { rng } = this;
    const at = rng.pick(PLAYGROUND.filter((spot) => distance(spot, this.body.position) > 3));
    this.stop = { at, to: SQUARE, seconds: 1 };
  }
}

/** The trading village: who lives there, how far it has grown, and the land that belongs to it. */
export class Village {
  known: boolean;
  /** Goes up when something new stands in the way. */
  version = 0;
  readonly people: readonly Villager[];
  /** Who says something to the player now. */
  speaks: { who: Villager; line: string } | null = null;
  /** Seconds until they are done, and then until somebody else may begin. */
  private talk = 0;
  private readonly home: HomeSim;

  constructor(home: HomeSim, { known }: VillageState) {
    this.home = home;
    this.known = known;
    const rng = new Rng(SEED);
    this.people = VILLAGER_IDS.map((id) => new Villager(home, id, rng));
  }
  save(): VillageState {
    return { known: this.known };
  }

  /** Trades with Juno, of any kind. */
  get trades(): number {
    return this.home.player.quests.times('trade');
  }
  /** Steps that the village has grown. It follows from the trades, so it is not saved. */
  get level(): number {
    return VILLAGE_STEPS.filter(({ trades }) => this.trades >= trades).length;
  }
  get swaps(): number {
    return VILLAGE.swaps + this.sum('swaps');
  }
  /** Orders pay this many times as much. */
  get pays(): number {
    return 1 + this.sum('pays');
  }
  private sum(key: 'swaps' | 'pays'): number {
    return VILLAGE_STEPS.slice(0, this.level).reduce((n, step) => n + (step[key] ?? 0), 0);
  }
  /** After a trade. `before` is the level that it had. */
  grow(before: number): void {
    const { level } = this;
    if (level === before) return;
    this.version += 1;
    this.home.events.emit('villageGrew', { step: level });
  }

  /** What stands in the way since the village grew. The rest never changes. */
  get obstacles(): Circle[] {
    return VILLAGE_STEPS.slice(0, this.level).flatMap((_, i) => villageObstacles(i + 1));
  }
  /** Whether this land belongs to the village. */
  covers(at: Vec2, margin = 0): boolean {
    return distance(VILLAGE.ground, at) < VILLAGE.keeps + margin;
  }
  /** Whether a boat would touch the jetty or Juno's boat. */
  blocksBoat(at: Vec2): boolean {
    if (distance(JUNO_BERTH, at) < KEEP_OFF) return true;
    const { x, z, heading, length } = VILLAGE_JETTY;
    for (let along = 2; along <= length; along += 2)
      if (distance({ x: x + Math.sin(heading) * along, z: z + Math.cos(heading) * along }, at) < 2.2)
        return true;
    return false;
  }

  step(dt: number): void {
    const { home, people } = this;
    const away = distance(SQUARE, home.hero.position);
    if (home.playing && !this.known && away < VILLAGE.found && !home.boat.aboard) this.find();
    if (away > VILLAGERS.awake) {
      this.speaks = null;
      return;
    }
    const isEvening = home.player.energy.hour >= VILLAGERS.evening;
    for (const villager of people) villager.step(dt, isEvening);
    this.chat(dt, away);
  }
  /** One after the other says one thing on every visit, when the player comes close. */
  private chat(dt: number, away: number): void {
    const { home, people } = this;
    const { position } = home.hero;
    if (away > VILLAGE.found) for (const villager of people) villager.hasSpoken = false;
    this.talk -= dt;
    const canHear = home.playing && !home.night.now && !home.boat.aboard;
    if (this.speaks && (this.talk <= 0 || !canHear)) {
      this.speaks = null;
      this.talk = VILLAGERS.quiet;
      home.events.emit('changed', undefined);
    }
    if (this.speaks || this.talk > 0 || !canHear) return;
    const who = people.find(
      ({ hasSpoken, body }) => !hasSpoken && distance(body.position, position) < VILLAGERS.notices,
    );
    if (!who) return;
    who.hasSpoken = true;
    const { toStall, hello } = VILLAGERS_SAY[who.id];
    this.speaks = { who, line: this.trades ? hello : toStall };
    this.talk = VILLAGERS.talks;
    home.events.emit('villagerSpeaks', { id: who.id });
  }
  private find(): void {
    const { home } = this;
    this.known = true;
    home.explorer.reveal(SQUARE, VILLAGE.shows);
    home.player.stock.addGems(VILLAGE.gems);
    home.surprises.trader.settleIn();
    home.events.emit('villageFound', undefined);
    home.player.reach('village');
  }
}
