import {
  CROP_SEED_IDS,
  entries,
  FAVORS,
  FOLK_IDS,
  folkInfo,
  folkOf,
  isLight,
  MEAL_IDS,
  MIN_HOUSE,
  NEIGHBOR,
  SEEDS,
  SMITH_BARS,
  WORTH,
  type FireId,
  type FolkId,
  type GoodId,
  type Goods,
  type Loot,
  type QuestId,
  type Wish,
} from '../data';
import { clamp, distance, type Vec2 } from '../math';
import { inRoom, type Room } from '../rules/grid';
import { stateOf, styleOf } from '../rules/houses';
import type { Circle } from '../rules/path';
import { Body, type MoveId } from '../sim/body';
import type { GreatFire } from './greatFire';
import type { HomeSim } from './home';
import { strongest } from './kitchen';
import { HOME_RIVER, settledInland } from './island';
import { KeeperShift } from './keeperShift';
import { MineShift } from './mineShift';
import { lieDown } from './night';
import type { Piece } from './pieces';
import { landAt } from './sea';
import { Stranger } from './strangers';
import { Trip } from './trip';
import { Walker } from './walker';

/** A request on the board: which one of the neighbour, and how much of it. */
export interface Favor {
  index: number;
  n: number;
}
export interface NeighborState {
  id: FolkId;
  /** Requests that the player did for them. */
  done: number;
  favor: Favor | null;
  /** The one before, so that nobody asks the same twice in a row. */
  last: number | null;
}
export interface FolkState {
  /** Those who wait for a home. */
  promised: FolkId[];
  living: NeighborState[];
}
export const newFolk = (): FolkState => ({ promised: [], living: [] });

/** Helpers have the numbers before these. */
const FIRST_OWNER = 11;
export const HOME_QUESTS = {
  poppy: 'homePoppy',
  torben: 'homeTorben',
  wren: 'homeWren',
  kiri: 'golden:home1',
  idris: 'golden:home2',
  hana: 'blossom:home1',
  moss: 'blossom:home2',
  nils: 'frost:home1',
  runa: 'frost:home2',
} as const satisfies Record<FolkId, QuestId>;
/** What people see them do during the day. */
const WORK: Record<FolkId, MoveId> = {
  poppy: 'stir',
  torben: 'hammer',
  wren: 'dig',
  kiri: 'hammer',
  idris: 'hammer',
  hana: 'sow',
  moss: 'dig',
  nils: 'chop',
  runa: 'mine',
};
const GREETS = 2.3;
/** Seconds after a step of the fire until the player sees new smoke. */
const FOLLOWS = 3.5;
/** The player sees someone leave their camp from this close. */
const SEES_LEAVE = 12;

export const heartsFor = (done: number) => FAVORS.hearts.filter((n) => done >= n).length;

type Task = 'rest' | 'walk' | 'work' | 'toSeat' | 'sit' | 'asleep' | 'mine' | 'animals' | 'toHome';

/** Someone of the village. They walk around, work a little, and sit by the fire in the evening. They change nothing. */
export class Neighbor {
  readonly id: FolkId;
  readonly name: string;
  readonly body: Body;
  readonly owner: number;
  done: number;
  favor: Favor | null;
  last: number | null;
  private readonly home: HomeSim;
  private readonly walker: Walker;
  private readonly mine: MineShift;
  private readonly animals: KeeperShift;
  private readonly trip: Trip;
  private task: Task = 'rest';
  private wait: number;
  private goal: Vec2;

  constructor(home: HomeSim, from: NeighborState) {
    this.home = home;
    this.id = from.id;
    this.name = folkInfo(from.id).name;
    this.done = from.done;
    this.favor = from.favor;
    this.last = from.last;
    this.owner = FIRST_OWNER + FOLK_IDS.indexOf(from.id);
    this.wait = 1 + FOLK_IDS.indexOf(from.id) * 1.7;
    this.goal = this.door;
    this.body = new Body(home.freeSpot(this.door));
    this.walker = new Walker(home, this.body, NEIGHBOR.speed);
    this.trip = new Trip(home, this.body, this.walker);
    this.mine = new MineShift(home, this.body, this.walker, this.id);
    this.animals = new KeeperShift(home, this.body, this.walker, this.id);
  }
  save(): NeighborState {
    const { id, done, favor, last } = this;
    return { id, done, favor: favor && { ...favor }, last };
  }

  get bed(): Piece | undefined {
    return this.home.pieces.bedOf(this.owner);
  }
  /** Without a bed they stay by the Great Fire. */
  private get door(): Vec2 {
    return this.bed ?? this.fire.seat(this.place);
  }
  /** The Great Fire of their isle, and the how manieth they are there. */
  get fire(): GreatFire {
    return this.home.greatFires.of(folkInfo(this.id).isle);
  }
  private get place(): number {
    return folkOf(folkInfo(this.id).isle).indexOf(this.id);
  }
  get hearts(): number {
    return heartsFor(this.done);
  }
  get asleep(): boolean {
    return this.task === 'asleep';
  }

  sleep(): void {
    const { body, bed } = this;
    if (this.asleep) return;
    body.stop();
    this.mine.leave();
    this.animals.leave();
    this.start('asleep');
    if (bed) lieDown(body, bed);
    else body.perform('sitDown', { onDone: () => body.move('sit') });
  }
  wake(): void {
    const { body, home } = this;
    if (!this.asleep) return;
    body.stop();
    if (body.lift) body.place(home.freeSpot(this.door));
    body.lift = 0;
    body.move('idle');
    this.start('rest');
    this.wait = home.rng.range(0.5, 3);
  }
  /** Turns to the player and says hello. */
  greet(hero: Vec2): void {
    const { body } = this;
    if (this.asleep) return;
    const sat = this.task === 'sit';
    if (!sat) {
      body.stop();
      body.move('idle');
      if (!this.isEmployed) this.start('rest');
      body.look(hero);
      body.perform('wave');
    }
    this.wait = Math.max(this.wait, 5);
  }
  cheer(): void {
    if (this.asleep || this.body.hidden) return;
    this.body.stop();
    this.body.move('idle');
    this.start('rest');
    this.body.perform('cheer');
    this.wait = 3;
  }

  step(dt: number): void {
    const { body, home } = this;
    body.begin();
    this.wait -= dt;
    if (!this.asleep && !body.busy) this.live(dt);
    if (this.task === 'rest' && distance(home.hero.position, body.position) < GREETS + 0.6)
      body.look(home.hero.position);
    body.step(dt);
  }
  /** Whether the player gave them work: in the Deep Mine, or with the animals. */
  get isEmployed(): boolean {
    return this.task === 'mine' || this.task === 'animals';
  }
  /** What is in their basket, for the renderer. */
  get carrying(): GoodId | null {
    return this.task === 'animals' ? this.animals.carrying : null;
  }
  /** Leaves everything for the work that the player gave them, and goes home when that is over. */
  private followOrders(): void {
    const work = this.home.workOf(this.id);
    if (work === (this.isEmployed ? this.task : null)) return;
    if (this.task === 'mine' || this.task === 'animals') this[this.task].leave();
    if (work) this[work].begin();
    else this.trip.begin();
    this.start(work ?? 'toHome');
  }
  private live(dt: number): void {
    const { body } = this;
    this.followOrders();
    switch (this.task) {
      case 'rest':
        body.move('idle');
        if (this.wait <= 0 && this.isSeen) this.choose();
        return;
      case 'walk':
        if (this.walker.walk(this.goal, 0.4, dt)) this.work();
        return;
      case 'toSeat':
        if (!this.walker.walk(this.goal, 0.3, dt)) return;
        this.start('sit');
        body.look(this.fire);
        body.perform('sitDown', { onDone: () => body.move('sit') });
        return;
      case 'sit':
        // The next morning wakes them. After a short rest it can be day again.
        if (!this.isEvening) this.getUp();
        return;
      case 'work':
        this.start('rest');
        this.wait = this.home.rng.range(2, 6);
        return;
      case 'mine':
      case 'animals':
        return this[this.task].step(dt);
      case 'toHome':
        if (this.trip.go(this.door, 2, dt)) this.start('rest');
        return;
      case 'asleep':
        return;
    }
  }
  private getUp(): void {
    this.start('rest');
    this.wait = 1;
    this.body.move('idle');
    this.body.perform('sitUp');
  }
  /** Time to sit by the fire: in the evening, and when it only has to be lit. Nobody wants to miss that. */
  private get isEvening(): boolean {
    return this.home.player.energy.hour > NEIGHBOR.evening || this.fire.isReady;
  }
  /** Nobody looks for a path where nobody can see it. */
  private get isSeen(): boolean {
    return distance(this.body.position, this.home.hero.position) < NEIGHBOR.seen;
  }
  private get reachesFire(): boolean {
    const { door } = this;
    const { isle } = folkInfo(this.id);
    return distance(door, this.fire) < NEIGHBOR.toFire && landAt(door) === isle;
  }
  private choose(): void {
    const { home, fire } = this;
    const { rng } = home;
    if (this.isEvening && this.reachesFire && fire.hasBoard) {
      this.goal = fire.seat(this.place);
      return this.start('toSeat');
    }
    const middle = this.reachesFire && rng.chance(0.55) ? fire : this.door;
    const angle = rng.range(0, Math.PI * 2);
    const away = middle === fire ? rng.range(2.8, 5) : rng.range(2, NEIGHBOR.around);
    this.goal = home.freeSpot({
      x: middle.x + Math.sin(angle) * away,
      z: middle.z + Math.cos(angle) * away,
    });
    this.start('walk');
  }
  private work(): void {
    const { body, fire } = this;
    this.start('work');
    body.move('idle');
    if (distance(body.position, fire) < 6) body.look(fire);
    const again = () => body.perform(WORK[this.id], { speed: 1.1 });
    body.perform(WORK[this.id], { speed: 1.1, onDone: again });
  }
  private start(task: Task): void {
    this.task = task;
    this.walker.forget();
  }
}

/** The people of the old village: who camps on the isle, who lives here, and what they ask for. */
export class Folk {
  readonly living: Neighbor[] = [];
  /** They came back, and wait for a home. */
  readonly campers: Stranger<FolkId>[] = [];
  /** Goes up when someone comes or leaves their camp. */
  version = 0;
  private readonly home: HomeSim;

  constructor(home: HomeSim, state: FolkState) {
    this.home = home;
    const settled = state.living.map(({ id }) => id);
    for (const id of this.expected) if (!settled.includes(id)) this.pitch(id, state.promised.includes(id));
  }
  /** Those who lived here when the game was closed. They need the ground, so they come after everything else. */
  load({ living }: FolkState): void {
    for (const from of living) this.living.push(new Neighbor(this.home, from));
  }
  save(): FolkState {
    return {
      promised: this.campers.filter((c) => c.promised).map(({ id }) => id),
      living: this.living.map((neighbor) => neighbor.save()),
    };
  }
  /** Who should be on the isle by now, and is not there yet. */
  private get expected(): FolkId[] {
    return FOLK_IDS.filter(
      (id) =>
        folkInfo(id).after <= this.home.greatFires.of(folkInfo(id).isle).step &&
        !this.living.some((n) => n.id === id) &&
        !this.campers.some((c) => c.id === id),
    );
  }
  private pitch(id: FolkId, promised = false): void {
    const { name, camp } = folkInfo(id);
    this.campers.push(new Stranger(id, name, camp, promised));
    this.version += 1;
  }
  /** Those who live on one isle. */
  livingOn(isle: FireId): Neighbor[] {
    return this.living.filter(({ id }) => folkInfo(id).isle === isle);
  }
  /** Every step of a Great Fire can bring someone back. */
  fireChanged(isle: FireId): void {
    for (const id of this.expected) {
      this.pitch(id);
      this.home.after(FOLLOWS, () => this.home.events.emit('folkCame', { id }));
    }
    for (const neighbor of this.livingOn(isle)) neighbor.cheer();
  }

  get obstacles(): Circle[] {
    return this.campers.flatMap(({ obstacles }) => obstacles);
  }
  isCamp(at: Vec2): boolean {
    return this.campers.some((camper) => camper.isCamp(at));
  }
  camper(id: FolkId): Stranger<FolkId> | undefined {
    return this.campers.find((c) => c.id === id);
  }
  neighbor(id: FolkId): Neighbor | undefined {
    return this.living.find((n) => n.id === id);
  }
  /** Someone who waits in their camp, right here. */
  get nearCamper(): Stranger<FolkId> | null {
    return this.campers.find((c) => c.isNear(this.home.hero.position)) ?? null;
  }
  get near(): Neighbor | null {
    const { position } = this.home.hero;
    return (
      this.living.find((n) => !n.asleep && !n.body.hidden && distance(n.body.position, position) < GREETS) ??
      null
    );
  }
  step(dt: number): void {
    const { position } = this.home.hero;
    for (const camper of this.campers) camper.step(dt, position);
    for (const neighbor of this.living) neighbor.step(dt);
  }

  talk(id: FolkId): void {
    const { hero, events } = this.home;
    const at = (this.camper(id) ?? this.neighbor(id))?.body.position;
    if (at) hero.look(at);
    this.neighbor(id)?.greet(hero.position);
    events.emit('folkTalks', { id });
  }
  promise(id: FolkId): void {
    const camper = this.camper(id);
    if (!camper || camper.promised) return;
    const { player } = this.home;
    camper.promised = true;
    camper.body.perform('cheer');
    player.reach(`met:${id}`);
    // Whoever promised something goes on with that, once the quest before it is closed.
    this.home.after(1.8, () => {
      if (player.quests.isOpen(HOME_QUESTS[id])) player.pin(HOME_QUESTS[id]);
    });
    this.home.moveIn();
  }

  // ---------- Homes ----------

  /** Whether a room is what they wish for. */
  private grants(wish: Wish, room: Room): boolean {
    const { list } = this.home.pieces;
    if ('has' in wish) return list.some((p) => p.id === wish.has && inRoom(room, p));
    if ('style' in wish) return styleOf(room, list) === wish.style;
    return room.squares.some(([x, z]) => {
      const { water } = NEIGHBOR;
      return HOME_RIVER.edge(x, z, water) < water || settledInland(x, z) < water;
    });
  }
  private bedIn(room: Room): Piece | undefined {
    return this.home.pieces.list.find((p) => p.id === 'bed' && inRoom(room, p));
  }
  /** The house that comes closest to what someone wants, of those where nobody lives. */
  homeFor(id: FolkId): Room | null {
    const { rooms } = this.home.pieces;
    let best: Room | null = null;
    let most = -1;
    for (const room of rooms) {
      const [x, z] = room.squares[0]!;
      if (room.squares.length < MIN_HOUSE || landAt({ x, z }) !== folkInfo(id).isle) continue;
      const bed = this.bedIn(room);
      if (bed && bed.owner !== undefined) continue;
      // Nobody can move a house to the water, so that counts most.
      const score = folkInfo(id).wishes.reduce(
        (sum, wish) => sum + (this.grants(wish, room) ? ('near' in wish ? 20 : 2) : 0),
        bed ? 1 : 0,
      );
      if (score <= most) continue;
      best = room;
      most = score;
    }
    // Only by the water will do for whoever asks for that.
    const byWater = folkInfo(id).wishes.some((wish) => 'near' in wish);
    return byWater && most < 20 ? null : best;
  }
  /** What someone wants, and what is there already. A bed always comes first. */
  wishesOf(id: FolkId): { text: string; wish: Wish | null; granted: boolean }[] {
    const room = this.homeFor(id);
    const bed = !!room && !!this.bedIn(room) && stateOf(room, this.home.pieces.list) === 'house';
    return [
      { text: 'A house with a bed', wish: null, granted: bed },
      ...folkInfo(id).wishes.map((wish) => ({
        text: wish.text,
        wish,
        granted: !!room && this.grants(wish, room),
      })),
    ];
  }
  /** Something was built: whoever has the home they wished for moves in. */
  moveIn(): void {
    const { pieces, hero, events, player } = this.home;
    // Whoever lost their bed takes any other.
    for (const neighbor of this.living) {
      if (neighbor.bed) continue;
      const { isle } = folkInfo(neighbor.id);
      const bed = pieces.homes.find((b) => b.owner === undefined && landAt(b) === isle);
      if (bed) bed.owner = neighbor.owner;
    }
    for (const camper of this.campers.filter((c) => c.promised)) {
      const { id } = camper;
      if (this.wishesOf(id).some(({ granted }) => !granted)) continue;
      const bed = this.bedIn(this.homeFor(id)!)!;
      const { position } = camper.body;
      const isHere = distance(position, hero.position) < SEES_LEAVE;
      this.campers.splice(this.campers.indexOf(camper), 1);
      this.version += 1;
      const neighbor = new Neighbor(this.home, { id, done: 0, favor: null, last: null });
      bed.owner = neighbor.owner;
      neighbor.body.place(isHere ? position : this.home.freeSpot(bed));
      this.living.push(neighbor);
      neighbor.greet(hero.position);
      this.fillBoard();
      player.reach(`home:${id}`);
      this.home.after(0.5, () => events.emit('folkMovedIn', { neighbor }));
    }
  }
  owns(owner: number | undefined): boolean {
    return owner !== undefined && owner >= FIRST_OWNER;
  }

  // ---------- The board ----------

  /** Neighbours with a request, in the order in which they came. */
  get asking(): Neighbor[] {
    return this.living.filter((n) => n.favor);
  }
  /** Those who have theirs on the board of one isle. */
  askingOn(isle: FireId): Neighbor[] {
    return this.livingOn(isle).filter((n) => n.favor);
  }
  costOf({ id, favor }: Neighbor): Goods {
    const info = favor && folkInfo(id).favors[favor.index];
    return info ? { [info.good]: favor.n } : {};
  }
  gemsFor({ id, favor }: Neighbor): number {
    const info = favor && folkInfo(id).favors[favor.index];
    if (!info) return 0;
    const { pays, least, most } = FAVORS;
    return clamp(Math.round(favor.n * (info.worth ?? WORTH[info.good] ?? 1) * pays), least, most);
  }
  canGrant(neighbor: Neighbor): boolean {
    return !!neighbor.favor && this.home.player.stock.has(this.costOf(neighbor));
  }
  get canGrantAny(): boolean {
    return this.living.some((n) => this.canGrant(n));
  }
  grant(neighbor: Neighbor): boolean {
    const { player, events } = this.home;
    const { favor } = neighbor;
    if (!favor || !this.canGrant(neighbor)) return false;
    const before = neighbor.hearts;
    const pay = this.gemsFor(neighbor);
    player.stock.pay(this.costOf(neighbor));
    neighbor.last = favor.index;
    neighbor.favor = null;
    neighbor.done += 1;
    neighbor.cheer();
    const { id, hearts } = neighbor;
    const up = hearts > before;
    const gems = pay + (up ? (FAVORS.gems[hearts] ?? 0) : 0);
    player.stock.addGems(gems);
    events.emit('favorDone', { id, gems, hearts, up });
    player.reach('favor');
    player.reach('hearts', hearts);
    player.reach('bestfriends', this.living.filter((n) => n.hearts >= FAVORS.hearts.length).length);
    return true;
  }
  /** Everyone without a request thinks of a new one. The others wait as long as it takes. */
  private fillBoard(): void {
    this.home.orders.fill();
    const { player, rng } = this.home;
    for (const neighbor of this.living) {
      if (neighbor.favor) continue;
      const { favors, isle } = folkInfo(neighbor.id);
      const asked = this.livingOn(isle).flatMap((n) =>
        n.favor ? [folkInfo(n.id).favors[n.favor.index]!.good] : [],
      );
      const known = favors
        .map((favor, index) => ({ ...favor, index }))
        .filter(({ after, good }) => (!after || player.quests.did(after)) && !asked.includes(good));
      const fresh = known.filter(({ index }) => index !== neighbor.last);
      const options = fresh.length ? fresh : known;
      if (!options.length) continue;
      const { index, good, n } = rng.pick(options);
      const most = Math.floor(player.stock.limit(good, isle) * FAVORS.asks);
      neighbor.favor = { index, n: clamp(n, 1, most) };
    }
  }

  // ---------- Mornings ----------

  /**
   * New requests, and something from everyone's work, as far as there is room. Those of a far island put it in the
   * chest there, and only whoever wakes up there hears of it.
   */
  dawn(): { id: FolkId; loot: Loot }[] {
    this.fillBoard();
    return this.living
      .map(({ id, hearts }) => ({ id, loot: this.craft(id, hearts >= FAVORS.more ? 1 : 0) }))
      .filter(({ id, loot }) => {
        const { isle } = folkInfo(id);
        const isHeard = isle === 'home' || id === 'kiri' || isle === this.home.player.stock.land;
        return isHeard && (loot.seeds || entries(loot.goods ?? {}).length);
      });
  }
  private craft(id: FolkId, level: 0 | 1): Loot {
    const { player, kitchen, rng } = this.home;
    const { stock, quests } = player;
    const goods: Goods = {};
    const { isle } = folkInfo(id);
    /** Into the chest of their isle. What weighs nothing comes to the player. */
    const put = (good: GoodId, n: number) => {
      for (let i = 0; i < n; i++)
        if (isLight(good) ? stock.pick(good) : stock.receive(good, isle))
          goods[good] = (goods[good] ?? 0) + 1;
    };
    switch (id) {
      case 'poppy': {
        const meal = strongest(MEAL_IDS.filter((m) => kitchen.knows(m)))!;
        put(meal, NEIGHBOR.meals[level]);
        break;
      }
      case 'torben': {
        const bars = SMITH_BARS.filter(({ after }) => !after || quests.did(after)).map(({ bar }) => bar);
        for (let i = 0; i < NEIGHBOR.bars[level]; i++) put(rng.pick(bars), 1);
        break;
      }
      case 'wren': {
        const seeds = NEIGHBOR.seeds[level];
        for (let i = 0; i < seeds; i++) stock.addSeed();
        return { seeds };
      }
      case 'kiri':
        put('nails', NEIGHBOR.nails[level]);
        break;
      case 'idris':
        put('goldbar', NEIGHBOR.gold[level]);
        break;
      case 'hana':
        put('cloth', NEIGHBOR.cloth[level]);
        break;
      case 'moss': {
        // Only of what the player grows already.
        const known = CROP_SEED_IDS.filter((seed) => quests.did(`grew:${SEEDS[seed]}`));
        put(rng.pick(known.length ? known : (['carrotseed'] as const)), NEIGHBOR.cropSeeds[level]);
        break;
      }
      case 'nils':
        put('fish', NEIGHBOR.fish[level]);
        break;
      case 'runa':
        put('crystal', NEIGHBOR.crystal[level]);
        break;
    }
    return { goods };
  }
}
