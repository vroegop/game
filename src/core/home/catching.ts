import { CAUGHT, CELL, HEN, LASSO, SHEEP, WILD_HENS, WILD_SHEEP, YOUNG, type LivestockId } from '../data';
import { angleDelta, clamp, distance, headingTo, lerp, type Vec2 } from '../math';
import { Rng } from '../rng';
import { inRoom } from '../rules/grid';
import { findPath } from '../rules/path';
import { levelOf } from '../rules/skills';
import { Body, pushOut } from '../sim/body';
import { strideTo, type GrazePose } from './grazing';
import type { Cow } from './herds';
import type { HomeSim, Offer } from './home';
import { settledInland } from './island';
import { whoIn, type Barn } from './livestock';
import { Prey } from './prey';
import { outerAt } from './sea';

/** Hens that are not there until the next morning, and where every sheep is, or how many nights it stays away. */
export interface CatchingState {
  hens: number[];
  sheep: { x: number; z: number; gone: number }[];
}
export const newCatching = (): CatchingState => ({ hens: [], sheep: [] });

/** Only animals this close to the hero move. */
const LIVE = 90;
/** Radians a second. */
const TURN = { run: 9, led: 6 };
/** How often the hero leaves a mark that the cow follows, in paces. */
const CRUMB = 0.45;
/** Seconds that the hero stands in the pen before a hen gets down by itself. */
const SETS_DOWN = 0.3;
/** Seconds of quiet after somebody heard that a pen is full. */
const REFUSES = 6;
/** Seconds between two sounds that the hero can hear. */
const CALLS = { least: 7, most: 18, heard: 14 };
/** How far to the side a sheep looks for a way around something. */
const AROUND = [0, 0.5, -0.5, 1, -1, 1.5, -1.5];
/** No animal comes closer to the sea than this. */
const COAST = 1.9;

export type HenPose = GrazePose | 'stumble';
export class WildHen extends Prey {
  readonly quarry = 'hen';
  readonly number: number;
  /** Which group of hens it belongs to. */
  readonly flock: number;
  /** The place it runs around: where it lives, or where somebody put it down. */
  at: Vec2;
  readonly body: Body;
  pose: HenPose = 'graze';
  gone: boolean;
  stays = 0;
  /** Seconds on the run, or null while it is calm. Then which way around, and when it stumbles next. */
  ran: number | null = null;
  side: 1 | -1 = 1;
  stumblesIn = 0;
  stumbling = 0;
  /** Seconds of a fright after somebody missed it, and since when nobody is after it. */
  fright = 0;
  calm = 0;

  constructor(number: number, flock: number, at: Vec2, gone: boolean) {
    super();
    this.number = number;
    this.flock = flock;
    this.at = { ...at };
    this.gone = gone;
    this.body = new Body(at);
  }
  get stands(): boolean {
    return !this.gone && this.fallen === null;
  }
  override get flees(): boolean {
    return this.ran !== null;
  }
  leave(): void {
    this.gone = true;
  }
  get coat(): number {
    return this.number % (YOUNG.coats - 1);
  }
}
export class WildSheep extends Prey {
  readonly quarry = 'sheep';
  readonly number: number;
  readonly body: Body;
  pose: GrazePose = 'graze';
  /** Nights until others come to where it lived. */
  gone: number;
  stays = 0;

  constructor(number: number, at: Vec2, gone: number) {
    super();
    this.number = number;
    this.gone = gone;
    this.body = new Body(at);
  }
  get stands(): boolean {
    return !this.gone && this.fallen === null;
  }
  leave(): void {
    this.gone = SHEEP.returns;
  }
  get coat(): number {
    return Math.floor(this.number / 2) % (YOUNG.coats - 1);
  }
}
/** Two sheep that go together. */
export interface Pair {
  readonly number: number;
  readonly home: Vec2;
  readonly sheep: readonly [WildSheep, WildSheep];
  /** Whether they walk now, which way, and how long they still run because somebody came too close. */
  goes: 'no' | 'walks' | 'runs';
  heading: number;
  scared: number;
  /** The way of the second one into the pen where the first one is now, and for how long it tries. */
  joins: { way: Vec2[]; left: number } | null;
}
/** The ring on a hen: seconds until it is shut. */
interface Ring {
  hen: WildHen;
  left: number;
}

/** Wild animals come home in three ways: a cow on a rope, a hen in the arms, and sheep that walk ahead. */
export class Catching {
  readonly hens: readonly WildHen[];
  /** The same hens, by where they live. */
  readonly flocks: readonly (readonly WildHen[])[];
  readonly pairs: readonly Pair[];
  /** The hen in the arms of the hero. */
  carried: WildHen | null = null;
  /** The hen that the hero is after, and the ring on it while it is close. */
  chased: WildHen | null = null;
  ring: Ring | null = null;
  /** The cow on the rope, and seconds until the loop lands on it. */
  led: Cow | null = null;
  flying = 0;
  /** The hero lies on the ground for so many seconds after a miss. */
  tripped = 0;
  private again = 0;
  private standing = 0;
  /** Seconds until the player hears again that a pen is full. */
  private refused = 0;
  /** Where the hero walked, for the cow behind them. */
  private trail: Vec2[] = [];
  private untilCall = CALLS.least;
  private readonly home: HomeSim;
  /** Their own, so that where they walk changes nothing else in the world. */
  private readonly rng = new Rng(57);

  constructor(home: HomeSim, { hens, sheep }: CatchingState) {
    this.home = home;
    let number = 0;
    this.hens = WILD_HENS.flatMap(({ at: [x, z], hens: n }, flock) =>
      Array.from({ length: n }, () => new WildHen(number, flock, { x, z }, hens.includes(number++))),
    );
    for (const hen of this.hens) this.settleHen(hen);
    this.flocks = WILD_HENS.map((_, i) => this.hens.filter(({ flock }) => flock === i));
    this.pairs = WILD_SHEEP.map(([x, z], i) => {
      const pair = [0, 1].map((k) => {
        const was = sheep[i * 2 + k];
        return new WildSheep(i * 2 + k, was ?? { x, z }, was?.gone ?? 0);
      }) as [WildSheep, WildSheep];
      return { number: i, home: { x, z }, sheep: pair, goes: 'no', heading: 0, scared: 0, joins: null };
    });
    for (const pair of this.pairs) if (!sheep[pair.number * 2]) this.settlePair(pair, pair.home);
  }
  save(): CatchingState {
    const round = (v: number) => Math.round(v * 100) / 100;
    return {
      // The one in the arms is back where it lives when the game opens again.
      hens: this.hens.filter((hen) => hen.gone && hen !== this.carried).map(({ number }) => number),
      sheep: this.pairs.flatMap(({ sheep }) =>
        sheep.map(({ body: { position }, gone }) => ({ x: round(position.x), z: round(position.z), gone })),
      ),
    };
  }

  /** A new morning: the hens are back, and after some nights other sheep come. */
  dawn(): void {
    this.letGo();
    for (const hen of this.hens) {
      hen.gone = false;
      hen.fallen = null;
      this.settleHen(hen);
    }
    for (const pair of this.pairs) {
      // Somebody built a house where they grazed.
      const isIn = ({ body: { position: at }, gone }: WildSheep) =>
        !gone && (this.home.isBlocked(at, 0.3) || this.home.pieces.rooms.some((room) => inRoom(room, at)));
      if (pair.sheep.some(isIn)) this.settlePair(pair, pair.sheep.find(isIn)!.body.position);
      const away = pair.sheep.filter(({ gone }) => gone > 0);
      for (const sheep of away) sheep.gone -= 1;
      const back = away.filter(({ gone }) => !gone);
      if (!back.length) continue;
      const other = pair.sheep.find((sheep) => !back.includes(sheep) && !sheep.gone);
      const at = other ? { ...other.body.position } : this.openBy(pair.home);
      for (const [i, sheep] of back.entries())
        sheep.body.place({ x: at.x + 1 - i * 2, z: at.z + 0.5 }, i * 2);
    }
  }
  private settleHen(hen: WildHen): void {
    const [x, z] = WILD_HENS[hen.flock]!.at;
    hen.at = this.openBy({ x, z });
    const angle = hen.number * 2.4;
    const far = 0.7 + (hen.number % 3) * 0.7;
    hen.body.place({ x: hen.at.x + Math.cos(angle) * far, z: hen.at.z + Math.sin(angle) * far }, angle * 1.7);
    this.calmDown(hen);
    hen.stays = 1 + (hen.number % 3);
  }
  private settlePair({ sheep }: Pair, by: Vec2): void {
    const at = this.openBy(by);
    sheep.forEach(({ body }, i) => body.place({ x: at.x + i * 1.5 - 0.7, z: at.z + i * 0.6 }, 0.6 + i * 2.2));
  }
  /** The closest open ground where nobody lives. */
  private openBy(at: Vec2): Vec2 {
    const { home } = this;
    for (let i = 0; i < 90; i++) {
      const [angle, far] = [i * 2.4, i * 0.6];
      const to = { x: at.x + Math.cos(angle) * far, z: at.z + Math.sin(angle) * far };
      if (
        home.drops.canGrowAt(to) &&
        !home.camps.used.some((camp) => distance(camp, to) < camp.radius) &&
        !home.pieces.rooms.some((room) => inRoom(room, to))
      )
        return to;
    }
    return at;
  }

  // ---------- What the hero does ----------

  /** The hero has no hands free, so there is nothing else to do. */
  get busy(): boolean {
    return !!this.carried || !!this.led || this.flying > 0;
  }
  /** The player is after an animal. The day stands still meanwhile, and the hero does nothing else. */
  get isGoing(): boolean {
    return this.busy || this.chased !== null || this.ring !== null || this.isHerding;
  }
  /** Whether a pair walks ahead of the hero now. Standing still a moment is a part of that. */
  get isHerding(): boolean {
    const { hero, stalk } = this.home;
    const { position } = hero;
    if (stalk.active) return false;
    return this.pairs.some(
      ({ goes, sheep }) =>
        goes !== 'no' && sheep.some(({ body, gone }) => !gone && distance(body.position, position) < 12),
    );
  }
  /** Who the player brings home now. */
  get brings(): LivestockId | null {
    return this.carried ? 'hen' : this.led ? 'cow' : this.isHerding ? 'sheep' : null;
  }
  /** What the button does now. */
  get offer(): Offer | null {
    if (this.ring) return { id: 'grab', label: 'Grab it!', ready: true, run: () => this.grab() };
    if (this.carried)
      return { id: 'setdown', label: 'Put the hen down', ready: true, run: () => this.setDown() };
    if (this.led) return { id: 'setdown', label: 'Let go of the cow', ready: true, run: () => this.letGo() };
    return null;
  }
  /** Lets go of everything, such as before the hero sleeps or sails. */
  letGo(): void {
    if (this.carried) this.setDown();
    this.led = this.chased = this.ring = null;
    this.flying = 0;
    this.trail = [];
    this.home.events.emit('changed', undefined);
  }
  /** Homes for such an animal on this land. */
  private barnsFor(who: LivestockId, at: Vec2): Barn[] {
    const { livestock } = this.home;
    return livestock.barns.filter((barn) => whoIn(barn) === who && this.home.sameLand(barn, at));
  }
  /** The home whose pen somebody is in, when they may live there. */
  private welcomes(who: LivestockId, at: Vec2, radius: number): Barn | null {
    const { pens, livestock } = this.home;
    const barn = pens.at(at);
    return barn && whoIn(barn) === who && livestock.hasPlace(barn) && pens.of(barn)!.fits(at, radius)
      ? barn
      : null;
  }
  private moveIn(who: LivestockId, barn: Barn, coat: number, body: Body, xp: number): void {
    const { livestock, player, events, pens } = this.home;
    const at = { ...body.position };
    const { name } = livestock.welcome(barn, coat, at, body.yaw);
    const { n, room } = pens.roomOf(barn);
    const deed = CAUGHT[who];
    events.emit('animalCaught', { at, who, name, first: !player.quests.did(deed), isCrowded: n > room });
    player.gain('farming', xp);
    player.reach(deed);
  }

  /** Says why somebody cannot come in, and not again with every step. */
  private refuse(why: 'full' | 'others'): void {
    if (!this.refused) this.home.events.emit('catchRefused', { why });
    this.refused = REFUSES;
  }

  // ---------- A hen ----------

  /** The ring: it is right at the end, and a moment later. */
  get isRight(): boolean {
    return !!this.ring && this.ring.left <= this.window;
  }
  /** It beats its wings: in a moment it hops. */
  get isNearlyRight(): boolean {
    return !!this.ring && this.ring.left <= this.window + HEN.flutters;
  }
  /** Farming makes it easier. */
  get window(): number {
    const { level } = levelOf(this.home.player.xp.farming);
    return HEN.window + HEN.calmer * Math.min(1, level / 60);
  }
  grab(): void {
    const { ring, home } = this;
    if (!ring) return;
    const { hen } = ring;
    const { hero, events } = home;
    this.ring = null;
    hero.look(hen.body.position);
    if (ring.left > this.window) {
      this.tripped = HEN.trips;
      this.again = HEN.again + HEN.trips;
      hen.fright = HEN.bolts;
      hen.stumbling = 0;
      hen.stumblesIn = HEN.stumbles.least;
      hero.perform('hurt', { speed: 1.1 });
      events.emit('henSlips', { at: { ...hen.body.position } });
      return;
    }
    const at = { ...hen.body.position };
    hen.gone = true;
    this.calmDown(hen);
    this.chased = null;
    const before = this.carried;
    this.carried = hen;
    if (before) this.slipAway(before, at);
    this.standing = 0;
    home.holding = null;
    events.emit('henCaught', {
      at: { ...hen.body.position },
      why: home.livestock.whyStays('hen', hero.position),
      first: !home.player.quests.did(CAUGHT.hen),
    });
    home.player.gain('farming', HEN.xp / 2);
  }
  /** There is room for one in the arms. The other one jumps down where the new one was, and runs. */
  private slipAway(hen: WildHen, at: Vec2): void {
    hen.gone = false;
    hen.at = { ...at };
    hen.body.place(at, this.home.hero.yaw);
    this.startle(hen);
    hen.fright = HEN.bolts * 2;
    this.chased = null;
    this.again = HEN.again + hen.fright;
    this.home.events.emit('henEscapes', { at });
  }
  /** Into the pen where the hero stands, or back on the ground. */
  setDown(): void {
    const { carried: hen, home } = this;
    if (!hen) return;
    const { hero, pens, events } = home;
    const { position, heading } = hero;
    const barn = this.welcomes('hen', position, 0.1);
    const at = { x: position.x + Math.sin(heading) * 0.7, z: position.z + Math.cos(heading) * 0.7 };
    if (barn) pens.of(barn)!.keepIn(at, 0.3);
    else if (pens.at(position)) {
      const isFull = whoIn(pens.at(position)!) === 'hen';
      this.refused = 0;
      return this.refuse(isFull ? 'full' : 'others');
    } else if (home.isBlocked(at, 0.3) || pens.at(at)) Object.assign(at, position);
    this.carried = null;
    hen.body.place(at, heading);
    if (barn) return this.moveIn('hen', barn, hen.coat, hen.body, HEN.xp / 2);
    hen.gone = false;
    hen.at = { ...at };
    hen.pose = 'look';
    hen.stays = 1.2;
    events.emit('henDown', { at });
  }
  private stepCarried(dt: number): void {
    if (!this.carried) return;
    const { hero } = this.home;
    this.carried.body.place(hero.position, hero.yaw);
    // In their own pen it gets down by itself.
    this.standing = this.welcomes('hen', hero.position, 0.5) ? this.standing + dt : 0;
    if (this.standing > SETS_DOWN) this.setDown();
  }

  private stepHens(dt: number, awake: boolean): void {
    const { hero, walking } = this.home;
    for (const hen of this.hens) {
      hen.body.begin();
      if (hen.gone || hen.isBusy(dt, this.home)) continue;
      const gap = distance(hen.body.position, hero.position);
      if (gap > LIVE) continue;
      const notices = walking > 0.5 ? HEN.notices : HEN.calmly;
      if (!hen.flees && awake && walking > 0.05 && gap < notices) this.startle(hen);
      if (hen.flees) this.flee(hen, gap, dt, awake);
      else this.roam(hen, dt);
    }
  }
  private startle(hen: WildHen): void {
    const { hero, events, player, stalk } = this.home;
    const { position } = hen.body;
    const away = headingTo(hero.position, position);
    const around = Math.atan2(position.x - hen.at.x, position.z - hen.at.z);
    // Around its place, on the side where the player is not.
    hen.side = angleDelta(around, away) < 0 ? -1 : 1;
    hen.ran = hen.calm = 0;
    hen.goal = null;
    hen.stumblesIn = this.rng.range(HEN.stumbles.least, HEN.stumbles.most);
    // A hunter has a bow in hand, and catches nobody.
    if (this.chased || stalk.active) return;
    this.chased = hen;
    this.again = 0.5;
    events.emit('henFlees', { at: { ...position }, first: !player.quests.did(CAUGHT.hen) });
  }
  private calmDown(hen: WildHen): void {
    hen.ran = null;
    hen.stumbling = hen.fright = hen.alarm = hen.looksFor = hen.held = 0;
    hen.goal = null;
    hen.pose = 'look';
    hen.stays = 1.5;
    if (this.chased === hen) this.chased = this.ring = null;
  }
  /** It runs around its place. Every stumble lets the player catch up. */
  private flee(hen: WildHen, gap: number, dt: number, awake: boolean): void {
    const { body, at, side } = hen;
    const { position } = body;
    hen.ran! += dt;
    hen.calm = gap > HEN.lost || !awake ? hen.calm + dt : 0;
    const isHome = distance(position, at) < HEN.circle + 1.5;
    if (hen.calm > HEN.calms && isHome) return this.calmDown(hen);
    hen.fright = Math.max(0, hen.fright - dt);
    hen.stumblesIn -= dt;
    if (hen.stumblesIn <= 0 && !hen.fright) {
      hen.stumbling = HEN.stumbles.lasts;
      hen.stumblesIn = this.rng.range(HEN.stumbles.least, HEN.stumbles.most) + HEN.stumbles.lasts;
      this.home.events.emit('henStumbles', { at: { ...position } });
    }
    hen.stumbling = Math.max(0, hen.stumbling - dt);
    hen.pose = hen.stumbling ? 'stumble' : 'run';
    const out = distance(position, at);
    const around = out > 0.3 ? Math.atan2(position.x - at.x, position.z - at.z) : body.yaw;
    // Along the circle, and back to it from the inside and from the outside.
    const lean = clamp((out - HEN.circle) / 3, -1, 1) * 1.1;
    const heading = around + side * (Math.PI / 2 + lean);
    const speed =
      this.pace * HEN.run * (hen.fright ? HEN.fright : 1) * (hen.stumbling ? HEN.stumbles.speed : 1);
    if (!this.advance(body, heading, speed, TURN.run, 0.26, dt)) hen.side = side > 0 ? -1 : 1;
  }
  private roam(hen: WildHen, dt: number): void {
    const { body, at } = hen;
    const { rng, home } = this;
    hen.stays -= dt;
    if (hen.goal) {
      if (distance(hen.goal, body.position) < 0.2 || hen.stays <= 0) {
        hen.goal = null;
        hen.pose = rng.chance(0.7) ? 'graze' : 'look';
        hen.stays = rng.range(2, 6);
      } else {
        const next = strideTo(body, hen.goal, HEN.walk, 5, dt);
        home.keepOut(next, 0.26);
        Object.assign(body.position, next);
      }
      return;
    }
    if (hen.stays > 0) return;
    const angle = rng.range(0, Math.PI * 2);
    const far = HEN.roams * Math.sqrt(rng.next());
    const to = { x: at.x + Math.cos(angle) * far, z: at.z + Math.sin(angle) * far };
    hen.stays = 1;
    if (home.isBlocked(to, 0.4) || settledInland(to.x, to.z) < COAST) return;
    hen.goal = to;
    hen.pose = 'walk';
    hen.stays = (1.7 * distance(to, body.position)) / HEN.walk + 1;
  }
  /** The ring closes while the hero is right behind the hen. */
  private stepRing(dt: number): void {
    const { hero } = this.home;
    this.again = Math.max(0, this.again - dt);
    const { ring } = this;
    const gapTo = (hen: WildHen) => distance(hen.body.position, hero.position);
    if (ring) {
      const wasRight = this.isRight;
      ring.left -= dt;
      if (this.isRight && !wasRight) this.home.events.emit('henHops', { at: { ...ring.hen.body.position } });
      if (gapTo(ring.hen) < HEN.slips && ring.left > -HEN.late) return;
      this.ring = null;
      this.again = HEN.again;
      return this.home.events.emit('changed', undefined);
    }
    if (this.again || this.home.stalk.active) return;
    const near = this.hens
      .filter((hen) => hen.flees && !hen.gone && gapTo(hen) < HEN.reach)
      .sort((a, b) => gapTo(a) - gapTo(b))[0];
    if (!near) return;
    this.chased = near;
    this.ring = { hen: near, left: HEN.ring };
    this.home.events.emit('henClose', { at: { ...near.body.position } });
  }

  // ---------- From a hunter ----------

  /** All hens of a place run to somewhere else, and around it until they are calm again. */
  scatterHens(hens: readonly WildHen[], from: Vec2): void {
    const first = hens.find((hen) => hen.stands && !hen.held);
    if (!first) return;
    const at = { ...first.body.position };
    const away = headingTo(from, at);
    const to = [0, 0.5, -0.5, 1, -1, 1.5, -1.5]
      .map((turn) => ({
        x: at.x + Math.sin(away + turn) * HEN.flees,
        z: at.z + Math.cos(away + turn) * HEN.flees,
      }))
      .find((p) => this.home.drops.canGrowAt(p) && settledInland(p.x, p.z) > HEN.circle);
    for (const hen of hens) {
      if (!hen.stands || hen.held) continue;
      if (to) hen.at = { ...to };
      this.startle(hen);
      hen.fright = HEN.bolts * 2;
      hen.stumblesIn += hen.fright;
    }
    this.home.events.emit('preyFlees', { at, who: 'hen' });
  }
  /** Both sheep run, straight away from a hunter. */
  chaseOff(pair: Pair, from: Vec2): void {
    const one = pair.sheep.find((sheep) => sheep.stands && !sheep.held);
    if (!one) return;
    pair.scared = SHEEP.flees;
    pair.heading = headingTo(from, one.body.position);
    this.home.events.emit('preyFlees', { at: { ...one.body.position }, who: 'sheep' });
  }

  // ---------- A cow on a rope ----------

  /** The loop flies to a cow. */
  throwAt(cow: Cow): boolean {
    const { home } = this;
    if (this.busy || !cow.stands) return false;
    const why = home.livestock.whyStays('cow', cow.body.position);
    if (why) {
      home.events.emit('cowStays', { why });
      return false;
    }
    this.led = cow;
    this.flying = LASSO.flies;
    this.trail = [];
    home.holding = null;
    home.hero.look(cow.body.position);
    home.hero.perform('cast', { speed: 2.4 });
    home.events.emit('ropeThrown', { at: { ...cow.body.position } });
    return true;
  }
  private stepRope(dt: number): void {
    const { led: cow, home, trail } = this;
    if (!cow) return;
    const { hero, walking, events } = home;
    const { body } = cow;
    if (this.flying > 0) {
      this.flying = Math.max(0, this.flying - dt);
      if (!this.flying)
        events.emit('cowRoped', { at: { ...body.position }, first: !home.player.quests.did(CAUGHT.cow) });
      return;
    }
    // Who stands still in the pen has done enough: it walks on through the gate by itself.
    const pen = !walking && home.pens.inside;
    const gate = pen && whoIn(pen) === 'cow' ? home.pens.of(pen)?.gate : null;
    const inside = gate && { x: gate.x - (gate.out.x * CELL) / 2, z: gate.z - (gate.out.z * CELL) / 2 };
    const last = trail[trail.length - 1];
    if (last ? distance(last, hero.position) > CRUMB : !inside) trail.push({ ...hero.position });
    const gap = distance(hero.position, body.position);
    if (gap > LASSO.slips || !cow.stands) {
      this.letGo();
      return events.emit('ropeSlips', { at: { ...body.position } });
    }
    const speed = clamp((gap - LASSO.rope) * 3.2, inside ? LASSO.enters : 0, LASSO.run);
    if (speed < 0.25) cow.pose = cow.pose === 'graze' ? 'graze' : 'idle';
    else {
      cow.pose = speed > 2.6 ? 'run' : 'walk';
      // It walks exactly where the hero did, so it comes around every corner and through every gate.
      const { position } = body;
      let length = speed * dt;
      while (length > 0) {
        const to = trail[0] ?? inside ?? hero.position;
        const off = distance(to, position);
        const step = Math.min(off, length);
        if (off > 0.01) {
          body.look(to);
          position.x += ((to.x - position.x) / off) * step;
          position.z += ((to.z - position.z) / off) * step;
        }
        length -= step;
        if (step < off || !trail.length) break;
        trail.shift();
      }
      body.yaw += clamp(angleDelta(body.yaw, body.heading), -TURN.led * dt, TURN.led * dt);
    }
    const barn = this.welcomes('cow', body.position, 0.6);
    if (!barn) return;
    cow.gone = true;
    this.led = null;
    this.trail = [];
    this.moveIn('cow', barn, cow.coat, body, LASSO.xp);
  }

  // ---------- Sheep that walk ahead ----------

  private stepPairs(dt: number, awake: boolean): void {
    const { hero } = this.home;
    for (const pair of this.pairs) {
      const here = pair.sheep.filter(({ gone }) => !gone);
      for (const { body } of here) body.begin();
      const close = Math.min(...here.map(({ body }) => distance(body.position, hero.position)));
      if (!here.length || close > LIVE) continue;
      this.drive(pair, here, close, dt, awake);
    }
  }
  private drive(pair: Pair, here: readonly WildSheep[], close: number, dt: number, awake: boolean): void {
    const { hero, events, player, stalk } = this.home;
    const middle = {
      x: here.reduce((sum, { body }) => sum + body.position.x, 0) / here.length,
      z: here.reduce((sum, { body }) => sum + body.position.z, 0) / here.length,
    };
    const was = pair.goes;
    const isOn = close < (was === 'no' ? SHEEP.starts : SHEEP.stops);
    pair.scared = Math.max(0, pair.scared - dt);
    if (awake && isOn && close < SHEEP.scared && !pair.scared) {
      pair.scared = SHEEP.bolts;
      pair.heading = headingTo(hero.position, middle);
      events.emit('sheepScared', { at: middle, first: !player.quests.did(CAUGHT.sheep) });
    }
    pair.goes = pair.scared ? 'runs' : awake && isOn ? 'walks' : 'no';
    if (pair.goes === 'walks') pair.heading = headingTo(hero.position, middle);
    if (was === 'no' && pair.goes !== 'no' && awake)
      events.emit('sheepWalk', {
        at: middle,
        why: this.home.livestock.whyStays('sheep', middle),
        first: !player.quests.did(CAUGHT.sheep),
      });
    if (was !== 'no' && pair.goes === 'no') events.emit('changed', undefined);
    for (const sheep of here) {
      if (sheep.isBusy(dt, this.home)) continue;
      if (pair.joins) this.join(sheep, pair, dt);
      else if (pair.goes === 'no') this.graze(sheep, dt);
      else this.walkAhead(sheep, here.find((one) => one !== sheep && one.stands) ?? null, pair, close, dt);
      if (stalk.active) continue;
      const barn = this.welcomes('sheep', sheep.body.position, 0.42);
      if (!barn) continue;
      sheep.gone = SHEEP.returns;
      const other = pair.joins ? null : here.find((one) => !one.gone);
      const gate = this.home.pens.of(barn)?.gate;
      pair.joins = null;
      if (other && gate && distance(other.body.position, gate) < SHEEP.joins) {
        const inside = { x: gate.x - gate.out.x * 1.2, z: gate.z - gate.out.z * 1.2 };
        const way = findPath(this.home.ground, this.home.freeSpot(other.body.position), inside);
        if (way) pair.joins = { way, left: 8 };
      }
      this.moveIn('sheep', barn, sheep.coat, sheep.body, SHEEP.xp);
    }
  }
  /** Nobody wants to be alone: the second one goes in by itself. */
  private join(sheep: WildSheep, pair: Pair, dt: number): void {
    const joins = pair.joins!;
    const { way } = joins;
    const { body } = sheep;
    sheep.pose = 'walk';
    joins.left -= dt;
    while (way.length > 1 && distance(way[0]!, body.position) < 0.5) way.shift();
    this.advance(body, headingTo(body.position, way[0]!), SHEEP.walk, TURN.run, 0.42, dt, 'sheep');
    if (joins.left <= 0) pair.joins = null;
  }
  private graze(sheep: WildSheep, dt: number): void {
    const { rng } = this;
    sheep.stays -= dt;
    if (sheep.pose !== 'walk' && sheep.pose !== 'run' && sheep.stays > 0) return;
    if (sheep.pose === 'run') sheep.alarm = 0;
    sheep.pose = rng.chance(0.75) ? 'graze' : rng.chance(0.5) ? 'idle' : 'look';
    sheep.stays = rng.range(4, 9);
  }
  private walkAhead(sheep: WildSheep, other: WildSheep | null, pair: Pair, gap: number, dt: number): void {
    const { body } = sheep;
    const { position } = body;
    const runs = pair.goes === 'runs';
    sheep.pose = runs ? 'run' : 'walk';
    let [x, z] = [Math.sin(pair.heading), Math.cos(pair.heading)];
    if (other) {
      const gap = distance(other.body.position, position) || 0.01;
      // They stay side by side: not too close, and never far apart.
      const pull = clamp((gap - SHEEP.apart) * 0.5, -0.5, 0.9);
      x += ((other.body.position.x - position.x) / gap) * pull;
      z += ((other.body.position.z - position.z) / gap) * pull;
    }
    let heading = Math.atan2(x, z);
    const gate = this.home.stalk.active ? null : this.gateAhead(position, pair.heading);
    if (gate) heading = headingTo(position, gate);
    // The closer the player, the faster they go, so that there is a way to steer them slowly.
    const hurry = clamp((SHEEP.stops - gap) / (SHEEP.stops - SHEEP.scared - 0.6), 0, 1);
    const speed = runs ? SHEEP.run : lerp(SHEEP.stroll, SHEEP.walk, hurry);
    this.advance(body, heading, this.pace * speed, TURN.run, 0.42, dt, 'sheep');
    if (other) pushOut(position, 0.42, [{ ...other.body.position, r: 0.42 }]);
  }
  /** The gate of a pen for sheep that lies ahead, so that nobody has to push them through a hole by the inch. */
  private gateAhead(from: Vec2, heading: number): Vec2 | null {
    const { pens, livestock } = this.home;
    for (const barn of this.barnsFor('sheep', from)) {
      const pen = pens.of(barn);
      const gate = pen?.gate;
      if (!gate || distance(gate, from) > SHEEP.seesGate) continue;
      if (!livestock.hasPlace(barn)) {
        if (distance(gate, from) < 2) this.refuse('full');
        continue;
      }
      if (pen.covers(from)) return { x: gate.x - gate.out.x * CELL, z: gate.z - gate.out.z * CELL };
      // First in front of it, and then straight through.
      const side = Math.abs((from.x - gate.x) * gate.out.z + (from.z - gate.z) * gate.out.x);
      const off = (from.x - gate.x) * gate.out.x + (from.z - gate.z) * gate.out.z;
      if (off < -0.2 || Math.abs(angleDelta(heading, headingTo(from, gate))) > 1.3) continue;
      const k = side > 0.35 && off < 1.6 ? 1.2 : side > 0.35 ? 0.9 : -CELL * 0.6;
      return { x: gate.x + gate.out.x * k, z: gate.z + gate.out.z * k };
    }
    return null;
  }

  // ---------- Walking ----------

  /** Nobody is faster than they should be for a hero who is tired. */
  private get pace(): number {
    return Math.min(1, this.home.player.pace);
  }

  /** A step that way, or around what is there. Returns false when there is no way at all. */
  private advance(
    body: Body,
    heading: number,
    speed: number,
    turn: number,
    radius: number,
    dt: number,
    who: LivestockId | null = null,
  ): boolean {
    const { position } = body;
    const ahead = Math.max(0.5, speed * 0.12);
    const side = AROUND.find((off) => {
      const to = {
        x: position.x + Math.sin(heading + off) * ahead,
        z: position.z + Math.cos(heading + off) * ahead,
      };
      return this.isOpen(position, to, radius, who);
    });
    const way = side === undefined ? body.yaw : heading + side;
    body.look({ x: position.x + Math.sin(way), z: position.z + Math.cos(way) });
    body.yaw += clamp(angleDelta(body.yaw, way), -turn * dt, turn * dt);
    if (side === undefined) return false;
    const length = speed * dt;
    const next = { x: position.x + Math.sin(way) * length, z: position.z + Math.cos(way) * length };
    this.home.keepOut(next, radius, Math.min(radius, 0.3));
    if (settledInland(next.x, next.z) < COAST - 0.3) return false;
    Object.assign(position, next);
    return true;
  }
  /** Whether a wild animal goes there. Nobody walks into a house, the sea, or the pen of others. */
  private isOpen(from: Vec2, to: Vec2, radius: number, who: LivestockId | null): boolean {
    const { home } = this;
    if (settledInland(to.x, to.z) < COAST || outerAt(to) !== outerAt(from)) return false;
    if (home.isBlocked(to, radius * 0.8)) return false;
    const pen = home.pens.at(to);
    if (pen && pen !== home.pens.at(from) && (whoIn(pen) !== who || !home.livestock.hasPlace(pen)))
      return false;
    if (home.pieces.rooms.some((room) => inRoom(room, to))) return false;
    const after = { ...to };
    home.keepOut(after, radius, Math.min(radius, 0.3));
    return distance(after, to) < 0.3;
  }

  // ---------- Every step ----------

  step(dt: number): void {
    const { playing, isPlanning, night, boat, stalk } = this.home;
    const awake = playing && !isPlanning && !night.now && !boat.aboard && !stalk.active;
    this.tripped = Math.max(0, this.tripped - dt);
    this.refused = Math.max(0, this.refused - dt);
    if ((boat.aboard || night.now) && this.busy) this.letGo();
    this.stepHens(dt, awake);
    this.stepRing(dt);
    this.stepPairs(dt, awake);
    this.stepRope(dt);
    this.stepCarried(dt);
    this.call(dt);
  }
  private call(dt: number): void {
    this.untilCall -= dt;
    if (this.untilCall > 0) return;
    const { rng } = this;
    const { hero, events } = this.home;
    this.untilCall = rng.range(CALLS.least, CALLS.most);
    const near = (body: Body) => distance(body.position, hero.position) < CALLS.heard;
    const heard = [
      ...this.hens.filter(({ gone, body }) => !gone && near(body)).map(({ body }) => ({ who: 'hen', body })),
      ...this.pairs
        .flatMap(({ sheep }) => sheep)
        .filter(({ gone, body }) => !gone && near(body))
        .map(({ body }) => ({ who: 'sheep', body })),
    ] as { who: LivestockId; body: Body }[];
    if (!heard.length) return;
    const { who, body } = rng.pick(heard);
    events.emit('animalCalls', { at: { ...body.position }, who });
  }

  // ---------- For the map and the guide ----------

  /** Where wild animals of a kind are, for the map: the closest place always, and others once the player was there. */
  placesOf(who: 'hen' | 'sheep'): Vec2[] {
    const { explorer } = this.home;
    const places =
      who === 'hen'
        ? this.flocks.filter((hens) => hens.some(({ gone }) => !gone)).map((hens) => hens[0]!.at)
        : this.pairs.flatMap(({ sheep }) => {
            const one = sheep.find(({ gone }) => !gone);
            return one ? [one.body.position] : [];
          });
    return places.filter((at, i) => !i || explorer.knows(at));
  }
  closest(who: 'hen' | 'sheep'): Vec2 | null {
    const { hero } = this.home;
    const away = (p: Vec2) => distance(p, hero.position);
    const all: Vec2[] =
      who === 'hen'
        ? this.hens.filter(({ gone }) => !gone).map(({ body }) => body.position)
        : this.pairs.flatMap(({ sheep }) =>
            sheep.filter(({ gone }) => !gone).map(({ body }) => body.position),
          );
    return (
      all.filter((p) => this.home.sameLand(p, hero.position)).sort((a, b) => away(a) - away(b))[0] ?? null
    );
  }
}
