import {
  BOND,
  FEED_IDS,
  livesIn,
  LIVESTOCK_IDS,
  livestockInfo,
  MEAT_XP,
  pieceInfo,
  QUARRIES,
  entries,
  type FeedId,
  type GoodId,
  type Goods,
  type LivestockId,
  type PieceId,
} from '../data';
import { distance, type Vec2 } from '../math';
import { Rng } from '../rng';
import { inRoom } from '../rules/grid';
import {
  canGrow,
  coinsFor,
  collect,
  dawnAt,
  feedLasts,
  fillTrough,
  hasRoomFor,
  heartsOf,
  isGrown,
  isHungry,
  isRare,
  mostIn,
  newAnimal,
  newBarn,
  passBarn,
  pet,
  type AnimalState,
  type BarnNight,
  type BarnState,
  isOld,
} from '../rules/livestock';
import { findPath } from '../rules/path';
import { middleOf, type Pen } from '../rules/pen';
import { Body, pushOut, type Obstacle } from '../sim/body';
import { isDryWay, strideTo, type GrazePose } from './grazing';
import type { Helper } from './helpers';
import type { HomeSim, Offer, QuickMenu } from './home';
import { Keepers, type KeeperReport } from './keepers';
import type { Piece } from './pieces';
import { inlandAt } from './sea';

/** A piece where animals live. */
export type Barn = Piece & { barn: BarnState };

/** Only animals this close to the hero move. It is as far as the view from above. */
const LIVE = 90;
/** How much slower an old one walks. */
const OLD = 0.7;
const TURN = { walk: 2.4, run: 6 };
/** Seconds between two looks at what everybody ate and made. */
const EVERY = 0.5;
/** From this close the hero starts to look after them by themselves. */
const STARTS = 1.5;
/** Who cannot be reached is left alone after so many seconds. */
const PATIENCE = 5;
/** From this close they make way for somebody who walks. */
const YIELDS = { hen: 1.9, sheep: 1.1, cow: 1.2 } as const satisfies Record<LivestockId, number>;
/** Seconds between two sounds that the hero can hear. */
const CALLS = { least: 8, most: 20, heard: 11 };
/** Somebody this far from their home was left behind when it moved. */
const LOST = 9;

/** Why an animal from the wild cannot come along. */
export type WhyStays = 'noHome' | 'far' | 'full';
/** An animal as it walks around its home. */
export class Critter {
  readonly who: LivestockId;
  readonly home: Barn;
  readonly state: AnimalState;
  readonly body: Body;
  pose: GrazePose = 'graze';
  goal: Vec2 | null = null;
  stays = 0;
  /** Goes up every time somebody pets or brushes it, for whoever draws it. */
  petted = 0;

  constructor(who: LivestockId, home: Barn, state: AnimalState, at: Vec2, yaw: number) {
    this.who = who;
    this.home = home;
    this.state = state;
    this.body = new Body(at, yaw);
  }
  get radius(): number {
    const { radius } = livestockInfo(this.who);
    return isGrown(this.who, this.state) ? radius : radius * 0.6;
  }
}

/** The player's own animals: they eat from a trough, give eggs, wool and milk, and like to be petted. */
export class Livestock {
  /** Goes up when somebody comes, leaves or grows up. */
  version = 0;
  private known: Critter[] = [];
  /** The versions when the animals were counted. */
  private counted = '';
  /** Whose animals the hero looks after now, and the one they walk to. */
  private round: Barn | null = null;
  private next: Critter | null = null;
  private walkingTo = 0;
  /** The way of the hero to the next one, around the fence, and where it leads. */
  private way: Vec2[] = [];
  private wayTo: Vec2 | null = null;
  private readonly unreachable = new Set<Critter>();
  /** Where somebody came in who was brought from the wild. */
  private readonly arrived = new WeakMap<AnimalState, Body>();
  private due = 0;
  private untilCall = CALLS.least;
  readonly keepers: Keepers;
  private readonly home: HomeSim;
  /** Their own, so that where they walk changes nothing else in the world. */
  private readonly rng = new Rng(50);

  constructor(home: HomeSim) {
    this.home = home;
    this.keepers = new Keepers(home, this);
  }

  // ---------- Who lives where ----------

  get barns(): readonly Barn[] {
    return this.home.pieces.barns;
  }
  get list(): readonly Critter[] {
    const counted = `${this.home.pieces.version},${this.version}`;
    if (counted === this.counted) return this.known;
    this.counted = counted;
    const before = this.known;
    this.known = this.barns.flatMap((home) =>
      home.barn.animals.map(
        (state, i) => before.find((critter) => critter.state === state) ?? this.appear(home, state, i),
      ),
    );
    return this.known;
  }
  of(barn: Barn): readonly Critter[] {
    return this.list.filter((critter) => critter.home === barn);
  }
  /** Always in the same way, so that a home looks the same when the game opens again. */
  private appear(home: Barn, state: AnimalState, i: number): Critter {
    const who = whoIn(home);
    const from = this.arrived.get(state);
    const critter = from
      ? new Critter(who, home, state, from.position, from.yaw)
      : new Critter(who, home, state, this.placeBy(home, who, i), i * 2.1 + home.x);
    critter.pose = i % 3 === 1 ? 'idle' : 'graze';
    critter.stays = 1 + i * 1.3;
    return critter;
  }
  private placeBy(home: Barn, who: LivestockId, i: number): Vec2 {
    const { radius, roams } = livestockInfo(who);
    const pen = this.home.pens.of(home);
    if (pen)
      for (let tries = 0; tries < pen.squares.length * 3; tries++) {
        const square = middleOf(pen.squares[1 + ((i * 3 + tries) % (pen.squares.length - 1))]!);
        const off = ((i * 7 + tries * 3) % 5) / 5 - 0.4;
        const at = { x: square.x + off * 0.5, z: square.z - off * 0.5 };
        if (pen.fits(at, radius) && !this.home.isBlocked(at, radius)) return at;
      }
    for (let tries = 0; tries < 40; tries++) {
      const angle = (i + tries) * 2.4 + home.turn * 1.6;
      const far = Math.min(roams, 1.5 + radius + tries * 0.12);
      const at = { x: home.x + Math.cos(angle) * far, z: home.z + Math.sin(angle) * far };
      if (this.isFree(at, radius) && isDryWay(home, at)) return at;
    }
    return this.home.freeSpot(home);
  }
  /** Whether one more is welcome: a pen holds more than it has room for, but then nobody has young ones. */
  hasPlace(barn: Barn): boolean {
    return barn.barn.animals.length < mostIn(whoIn(barn), barn.barn);
  }
  /** Whether nobody takes the eggs of a home now. In a full pen they would only be lost. */
  keepsEggs({ barn, id }: Barn): boolean {
    return !!barn.hatch && canGrow(livesIn(id)!, barn);
  }
  letHatch(barn: Barn, on: boolean): void {
    barn.barn.hatch = on;
    this.home.events.emit('changed', undefined);
  }
  /** The pen changed, so whoever stands outside comes back in. */
  settleIn(barn: Barn): void {
    const pen = this.home.pens.of(barn);
    for (const critter of this.of(barn)) {
      const { body, radius } = critter;
      if (!pen || pen.fits(body.position, radius)) continue;
      critter.goal = null;
      pen.keepIn(body.position, radius);
      body.place(body.position, body.yaw);
    }
  }
  /** The closest home with a place, on the land where somebody was found in the wild. */
  homeFor(who: LivestockId, at: Vec2): Barn | null {
    const homes = this.barns.filter(
      (barn) => whoIn(barn) === who && this.hasPlace(barn) && this.home.sameLand(barn, at),
    );
    return homes.sort((a, b) => distance(a, at) - distance(b, at))[0] ?? null;
  }

  /** A new home, which is empty until the player brings somebody from the wild. */
  moveIn(piece: Piece): void {
    const who = livesIn(piece.id);
    if (!who) return;
    piece.barn = newBarn();
    this.version += 1;
    if (who === 'hen') this.home.player.reach('henhouse');
  }
  /** Why somebody from the wild cannot live here: there is no home, none on this isle, or none with a place. */
  whyStays(who: LivestockId, at: Vec2): WhyStays | null {
    if (this.homeFor(who, at)) return null;
    const homes = this.barns.filter((barn) => whoIn(barn) === who);
    if (!homes.length) return 'noHome';
    return homes.some((barn) => this.home.sameLand(barn, at)) ? 'full' : 'far';
  }
  /** Somebody from the wild moves in, and stands where the player brought them. */
  welcome(barn: Barn, coat: number, at: Vec2, yaw: number): AnimalState {
    const animal = newAnimal(whoIn(barn), coat, barn.barn.animals, this.home.rng);
    barn.barn.animals.push(animal);
    this.arrived.set(animal, new Body(at, yaw));
    this.version += 1;
    return animal;
  }
  /** One moves to the village, which pays for it when it was born here. Returns the coins, or null when it stays. */
  giveAway(barn: Barn, animal: AnimalState): number | null {
    const { animals } = barn.barn;
    if (!animals.includes(animal) || !isGrown(whoIn(barn), animal)) return null;
    const who = whoIn(barn);
    const coins = coinsFor(who, animal);
    const at = { ...(this.list.find(({ state }) => state === animal)?.body.position ?? barn) };
    animals.splice(animals.indexOf(animal), 1);
    this.version += 1;
    if (coins) this.home.player.stock.addCoins(coins);
    this.home.events.emit('animalLeft', { at, who, name: animal.name, coins });
    return coins;
  }

  /** Meat and more of a grown one. It is gone at once, and nobody else in the wild or at home gives any without a hunt. */
  takeMeat(barn: Barn, animal: AnimalState): boolean {
    const { animals } = barn.barn;
    const who = whoIn(barn);
    if (!animals.includes(animal) || !isGrown(who, animal)) return false;
    const { player, events } = this.home;
    const at = { ...(this.list.find(({ state }) => state === animal)?.body.position ?? barn) };
    animals.splice(animals.indexOf(animal), 1);
    this.version += 1;
    for (const [good, n] of entries(QUARRIES[who].gives)) this.home.scatter(good, n, at);
    events.emit('animalTaken', { at, who, name: animal.name });
    player.gain('farming', MEAT_XP);
    return true;
  }

  // ---------- Time ----------

  pass(dt: number): void {
    this.due += dt;
    if (this.due < EVERY) return;
    for (const barn of this.barns) {
      if (passBarn(whoIn(barn), barn.barn, this.due)) this.home.events.emit('changed', undefined);
    }
    this.keepers.pass(this.due);
    this.due = 0;
  }
  /** One big step for the time the game was closed. Returns what waits since then, and what keepers did. */
  away(seconds: number, busy: ReadonlyMap<Helper, number>): { made: Goods; kept: KeeperReport[] } {
    const made: Goods = {};
    const kept: KeeperReport[] = [];
    for (const barn of this.barns) {
      const { gives } = livestockInfo(whoIn(barn));
      const before = this.chores(barn).goods;
      const report = this.keepers.away(barn, seconds, busy);
      if (report) kept.push(report);
      else passBarn(whoIn(barn), barn.barn, seconds);
      const more = this.chores(barn).goods - before;
      if (more > 0) made[gives] = (made[gives] ?? 0) + more;
    }
    return { made, kept };
  }
  /** A new morning. Returns who was born, who is not there any more, and how many eggs were lost. */
  dawn(): {
    born: { who: LivestockId; name: string; rare: boolean }[];
    passed: { who: LivestockId; name: string; heir: string }[];
  } {
    this.keepers.dawn();
    const nights = this.barns.map((barn): [LivestockId, BarnNight] => {
      const who = whoIn(barn);
      return [who, dawnAt(who, barn.barn, this.home.rng)];
    });
    this.version += 1;
    const born = nights.flatMap(([who, night]) =>
      night.born.map((young) => ({ who, name: young.name, rare: isRare(young) })),
    );
    const passed = nights.flatMap(([who, night]) =>
      night.passed.map(({ old, heir }) => ({ who, name: old.name, heir: heir.name })),
    );
    if (born.length) this.home.player.reach('young', born.length);
    return { born, passed };
  }

  // ---------- The trough ----------

  /** The home whose menu is open. */
  get open(): Barn | null {
    const piece = this.home.menu?.piece;
    return piece && isBarn(piece) ? piece : null;
  }
  /** The closest home, for the sheet about its animals. */
  get nearest(): Barn | null {
    const { position } = this.home.hero;
    return [...this.barns].sort((a, b) => distance(a, position) - distance(b, position))[0] ?? null;
  }
  menuOf(piece: Piece): Offer {
    const menu: QuickMenu = { id: 'barn', piece };
    return { id: 'menu', label: pieceInfo(piece.id).name, ready: true, menu, run: () => undefined };
  }
  /** What they can eat, as far as the player knows it. */
  get feeds(): FeedId[] {
    const { fields, player } = this.home;
    return FEED_IDS.filter((crop) => fields.knows(crop) || player.stock.count(crop) > 0);
  }
  /** One piece of a crop in the trough. Returns false when that is not possible. */
  add(crop: FeedId, delay = 0): boolean {
    const { open, home } = this;
    if (!open || !hasRoomFor(whoIn(open), open.barn) || !home.player.stock.use(crop)) return false;
    fillTrough(whoIn(open), open.barn, crop);
    home.toss(crop, troughOf(open), 0.5, 1, delay);
    home.events.emit('troughFilled', { at: troughOf(open), delay });
    return true;
  }
  /** As much as fits, the plainest crop first. */
  fill(): boolean {
    const { open } = this;
    if (!open) return false;
    let n = 0;
    for (const crop of this.feeds) while (n < 20 && this.add(crop, n * 0.07)) n += 1;
    return n > 0;
  }
  isHungry(barn: Barn): boolean {
    return isHungry(whoIn(barn), barn.barn);
  }
  lasts(barn: Barn): number {
    return feedLasts(whoIn(barn), barn.barn);
  }

  // ---------- What the hero does ----------

  get busy(): boolean {
    return this.round !== null;
  }
  /** The one that the hero takes care of. It waits for them. */
  get tended(): Critter | null {
    return this.next;
  }
  stop(): void {
    this.round = this.next = null;
    this.walkingTo = 0;
    this.wayTo = null;
    this.unreachable.clear();
  }
  /** Whether there is something to do for the hero with this one. */
  private needs({ who, state, home }: Critter): boolean {
    const isLeft = this.keepsEggs(home);
    return (
      !state.petted ||
      (state.ready > 0 && !isLeft && !this.home.player.stock.isFull(livestockInfo(who).gives))
    );
  }
  /** What is left to do at a home: animals to pet, and goods that wait. */
  chores(barn: Barn): { pets: number; goods: number } {
    const { animals } = barn.barn;
    const { n } = livestockInfo(whoIn(barn));
    return {
      pets: animals.filter(({ petted }) => !petted).length,
      goods: this.keepsEggs(barn) ? 0 : animals.reduce((sum, { ready }) => sum + ready * n, 0),
    };
  }
  /** The hero goes to every animal of a home, takes what it has, and pets it. */
  lookAfter(barn: Barn): boolean {
    if (!this.of(barn).some((critter) => this.needs(critter))) {
      if (this.chores(barn).goods) this.home.refuse(livestockInfo(whoIn(barn)).gives);
      return false;
    }
    this.stop();
    this.round = barn;
    return true;
  }
  /** Starts when the hero just stopped beside one that waits for them. */
  start(): boolean {
    const { position } = this.home.hero;
    const close = this.list.find(
      (critter) => distance(critter.body.position, position) < STARTS && this.needs(critter),
    );
    return !!close && this.lookAfter(close.home);
  }
  /** Goes on with the round. True while there is something to do. */
  work(dt: number): boolean {
    const { round, home } = this;
    if (!round) return false;
    const { hero } = home;
    const away = ({ body }: Critter) => distance(body.position, hero.position);
    if (!this.next || !this.needs(this.next) || !this.list.includes(this.next)) {
      const open = this.of(round).filter((critter) => !this.unreachable.has(critter) && this.needs(critter));
      this.next = open.sort((a, b) => away(a) - away(b))[0] ?? null;
      this.walkingTo = 0;
    }
    const { next } = this;
    if (!next) {
      this.stop();
      const { gives } = livestockInfo(whoIn(round));
      if (this.chores(round).goods && home.player.stock.isFull(gives)) home.refuse(gives);
      return false;
    }
    const { position } = next.body;
    if (away(next) > livestockInfo(next.who).reach) {
      this.walkingTo += dt;
      if (this.walkingTo > PATIENCE) {
        this.unreachable.add(next);
        this.next = null;
      } else home.approach(this.stepTo(position), dt);
      return true;
    }
    this.walkingTo = 0;
    this.wayTo = null;
    home.holding = null;
    hero.look(position);
    hero.perform('pickUp', { speed: 1.7, onImpact: () => this.tend(next) });
    return true;
  }
  /** Where the hero goes now to get somewhere: straight, or around the fence and through the gate. */
  private stepTo(to: Vec2): Vec2 {
    const { ground, hero } = this.home;
    const { position } = hero;
    if (!this.home.pens.at(to) || this.home.pens.at(to) === this.home.pens.at(position)) return to;
    if (!this.wayTo || distance(this.wayTo, to) > 1.5) {
      this.wayTo = { ...to };
      this.way = findPath(ground, position, this.home.freeSpot(to)) ?? [];
    }
    while (this.way[0] && distance(this.way[0], position) < 0.35) this.way.shift();
    return this.way[0] ?? to;
  }
  /** Takes what it has, and pets it. */
  private tend({ who, state, body, home: barn }: Critter): void {
    const { player, events } = this.home;
    const { stock, quests } = player;
    if (!barn.barn.animals.includes(state)) return;
    const at = { ...body.position };
    const { gives, xp } = livestockInfo(who);
    if (state.ready && !this.keepsEggs(barn) && !stock.isFull(gives)) {
      const times = state.ready;
      const { good, n } = collect(who, state, this.home.rng);
      // What has no room lies beside it.
      for (let i = 0; i < n; i++) if (!stock.pick(good)) this.home.lay(good, at, 0.8);
      events.emit('animalGave', {
        at,
        who,
        good,
        n,
        name: state.name,
        first: !quests.did(DEEDS[who]),
      });
      events.emit('gained', { what: good, n });
      player.gain('farming', xp * times);
      player.reach(DEEDS[who], n);
    }
    if (state.petted) return;
    const isMore = pet(state);
    const hearts = heartsOf(state);
    const critter = this.list.find((one) => one.state === state);
    if (critter) critter.petted += 1;
    events.emit('animalPetted', { at, who, name: state.name, hearts: isMore ? hearts : 0 });
    player.gain('farming', BOND.xp);
    if (isMore && hearts === BOND.hearts) player.reach('bond');
  }

  // ---------- What the animals do ----------

  /** It stands still for whoever comes to it. */
  calm(critter: Critter): void {
    critter.goal = null;
    critter.pose = 'look';
    critter.stays = 0.8;
  }

  step(dt: number): void {
    const { hero, events } = this.home;
    const close: Critter[] = [];
    for (const critter of this.list) {
      critter.body.begin();
      if (distance(critter.body.position, hero.position) < LIVE) close.push(critter);
    }
    for (const critter of close) this.stepOne(critter, close, dt);
    this.untilCall -= dt;
    if (this.untilCall > 0) return;
    this.untilCall = this.rng.range(CALLS.least, CALLS.most);
    const heard = close.filter(({ body }) => distance(body.position, hero.position) < CALLS.heard);
    if (!heard.length) return;
    const { who, body } = this.rng.pick(heard);
    events.emit('animalCalls', { at: { ...body.position }, who });
  }
  private stepOne(critter: Critter, all: readonly Critter[], dt: number): void {
    const { body, who, home: barn } = critter;
    const { hero, walking, playing } = this.home;
    const { roams } = livestockInfo(who);
    if (critter === this.next) return this.calm(critter);
    if (distance(body.position, barn) > roams + LOST) {
      body.place(this.placeBy(barn, who, barn.barn.animals.indexOf(critter.state)), body.yaw);
      critter.goal = null;
    }
    const pen = this.home.pens.of(barn);
    const gap = distance(hero.position, body.position);
    if (playing && walking > 0.3 && !this.round && gap < YIELDS[who] && critter.pose !== 'run')
      this.makeWay(critter, hero.position);
    if (critter.goal) this.walk(critter, critter.goal, all, dt);
    else {
      critter.stays -= dt;
      if (critter.stays <= 0) this.choose(critter, all);
    }
    // Nobody stands in the way of the player: the animals move aside.
    pushOut(body.position, critter.radius, [{ x: hero.position.x, z: hero.position.z, r: 0.3 }]);
    pen?.keepIn(body.position, critter.radius);
  }
  private makeWay(critter: Critter, from: Vec2): void {
    const { x, z } = critter.body.position;
    const away = Math.atan2(x - from.x, z - from.z);
    for (const turn of [0.5, -0.5, 1.2, -1.2, 2, -2]) {
      const to = { x: x + Math.sin(away + turn) * 2.4, z: z + Math.cos(away + turn) * 2.4 };
      if (this.canGo(critter, to)) return this.send(critter, to, 'run');
    }
  }
  private choose(critter: Critter, all: readonly Critter[]): void {
    const { rng } = this;
    const { home: barn, who, state } = critter;
    const { roams } = livestockInfo(who);
    const pen = this.home.pens.of(barn);
    const wasWalking = critter.pose === 'walk' || critter.pose === 'run';
    if (this.visits(critter)) return;
    if (!wasWalking && rng.chance(0.55)) {
      // Young ones stay with somebody who is grown up.
      const parent = isGrown(who, state) ? null : this.of(barn).find((one) => isGrown(who, one.state));
      const middle = parent?.body.position ?? barn;
      for (let tries = 0; tries < 8; tries++) {
        const angle = rng.range(0, Math.PI * 2);
        const far = parent ? rng.range(0.9, 1.8) : roams * Math.sqrt(rng.range(0.08, 1));
        const to =
          pen && !parent
            ? this.somewhereIn(pen)
            : { x: middle.x + Math.cos(angle) * far, z: middle.z + Math.sin(angle) * far };
        const isTaken = all.some(
          (other) =>
            other !== critter &&
            distance(other.goal ?? other.body.position, to) < (critter.radius + other.radius) * 1.3,
        );
        if (!isTaken && this.canGo(critter, to)) return this.send(critter, to, 'walk');
      }
    }
    this.rest(critter);
  }
  /** A best friend walks along with the hero in the pen. */
  private visits(critter: Critter): boolean {
    const { hero, pens } = this.home;
    const { body, radius, state } = critter;
    const gap = distance(hero.position, body.position);
    const close = radius + 0.9;
    if (pens.inside !== critter.home || heartsOf(state) < BOND.hearts || gap < close + 0.5) return false;
    const k = 1 - close / gap;
    const { x, z } = body.position;
    const to = { x: x + (hero.position.x - x) * k, z: z + (hero.position.z - z) * k };
    if (!this.canGo(critter, to)) return false;
    this.send(critter, to, 'walk');
    return true;
  }
  private rest(critter: Critter): void {
    const { rng } = this;
    critter.goal = null;
    critter.pose = rng.chance(0.62) ? 'graze' : rng.chance(0.5) ? 'idle' : 'look';
    critter.stays = critter.pose === 'graze' ? rng.range(4, 10) : rng.range(2, 5);
  }
  private send(critter: Critter, to: Vec2, pose: 'walk' | 'run'): void {
    critter.goal = to;
    critter.pose = pose;
    // Whatever is in the way, it does not try forever.
    critter.stays = (1.6 * distance(critter.body.position, to)) / livestockInfo(critter.who)[pose] + 1.5;
  }
  private walk(critter: Critter, goal: Vec2, all: readonly Critter[], dt: number): void {
    const { body, radius } = critter;
    const pose = critter.pose === 'run' ? 'run' : 'walk';
    critter.stays -= dt;
    if (distance(body.position, goal) < 0.25 || critter.stays <= 0) return this.rest(critter);
    const next = strideTo(
      body,
      goal,
      livestockInfo(critter.who)[pose] * (isOld(critter.who, critter.state) ? OLD : 1),
      TURN[pose],
      dt,
    );
    const others: Obstacle[] = [];
    for (const other of all) if (other !== critter) others.push({ ...other.body.position, r: other.radius });
    pushOut(next, radius, others);
    this.home.keepOut(next, radius);
    this.home.pens.of(critter.home)?.keepIn(next, radius);
    Object.assign(body.position, next);
  }
  private somewhereIn(pen: Pen): Vec2 {
    const { x, z } = middleOf(this.rng.pick(pen.squares));
    return { x: x + this.rng.range(-0.9, 0.9), z: z + this.rng.range(-0.9, 0.9) };
  }
  /** Whether it can walk straight to a place. */
  private canGo({ home, body, radius }: Critter, to: Vec2): boolean {
    const pen = this.home.pens.of(home);
    if (pen) return pen.clear(body.position, to, radius) && !this.home.isBlocked(to, radius + 0.1);
    return this.isFree(to, radius) && isDryWay(body.position, to);
  }
  /** Dry ground outdoors where nothing stands. They leave the fields alone. */
  private isFree(at: Vec2, radius: number): boolean {
    const { home } = this;
    return (
      inlandAt(at.x, at.z) > 2.5 &&
      !home.isBlocked(at, radius + 0.15) &&
      !home.fields.at(at) &&
      !home.pieces.rooms.some((room) => inRoom(room, at))
    );
  }
}

/** What quests count when an animal gives something. */
export const DEEDS = { hen: 'egg', sheep: 'wool', cow: 'milk' } as const satisfies Record<
  LivestockId,
  GoodId
>;
/** Nobody asks before they know that it is one. */
export const whoIn = (piece: Piece): LivestockId => livesIn(piece.id)!;
export const isBarn = (piece: Piece): piece is Barn => piece.barn !== undefined;
/** Every kind of home for animals. */
export const BARN_IDS: readonly PieceId[] = LIVESTOCK_IDS.map((id) => livestockInfo(id).home);
/** The trough stands at the front, which looks where the piece is turned. */
export const troughOf = ({ x, z, turn }: Piece): Vec2 => ({
  x: x + Math.sin((turn * Math.PI) / 2) * 0.75,
  z: z + Math.cos((turn * Math.PI) / 2) * 0.75,
});
