import {
  ARROW_IDS,
  type ArrowId,
  FEATHERED,
  ARROW,
  ARROWS_BACK,
  CHILLED,
  BOOST_POWER,
  BOW,
  DUNGEONS,
  FOES,
  HALLS,
  hoardOf,
  LOOT,
  PART_IDS,
  PARTS,
  PERFECT_POWER,
  RING,
  SHIELDED,
  SPELL_IDS,
  spellInfo,
  STAFF,
  STRIKE_REACH,
  WEAK_POWER,
  WEAK_TO,
  rankOf,
  WEAPON_IDS,
  weaponInfo,
  WEAPONS,
  XP,
  type BoostId,
  type CaptainId,
  type DungeonId,
  type Fighting,
  type PartId,
  type Rank,
  type SpellId,
  type WeaponId,
} from '../data';
import type { Emitter } from '../events';
import type { GameEvents } from '../gameEvents';
import { angleDelta, clamp, distance, distanceToLine, headingTo, type Vec2 } from '../math';
import type { Player } from '../player';
import type { Rng } from '../rng';
import { levelOf } from '../rules/skills';
import {
  arrivalGap,
  captainGems,
  companyOf,
  dangerOf,
  healthAt,
  isThrone,
  kept,
  mostAtOnce,
  offerBoosts,
  partsOf,
  stageOf,
  togetherAt,
  type Newcomer,
} from '../rules/rooms';
import { Body, MOVES, pushOut } from '../sim/body';
import { Captain, type Field } from './captain';
import { Foe, type Warning } from './foe';
import {
  Ground,
  isBreakable,
  keepOn,
  planOf,
  SIDES,
  standsOn,
  type Fitting,
  type Plan,
  type Rect,
} from './plan';
import { fight } from './ranks';

/** Something that a foe dropped, or that lay in a barrel. */
export interface Drop extends Vec2 {
  readonly what: 'gem' | 'coin' | 'heart' | PartId;
  y: number;
  readonly speed: { x: number; y: number; z: number };
  age: number;
  /** The fight is over, so it comes to the hero from any distance. */
  called: boolean;
}

/** An arrow of a foe on its way. It flies on until its line ends, or something stands there. */
export interface Arrow extends Vec2 {
  /** Where it was one step ago, to draw in between. */
  readonly previous: Vec2;
  readonly heading: number;
  /** Paces that it still flies. */
  left: number;
}
/** An arrow or a spell of the hero. A perfect arrow goes on through everyone in its way. */
export interface Shot extends Arrow {
  heading: number;
  readonly power: number;
  readonly perfect: boolean;
  /** Who it turns to, until it was there. */
  target: Foe | null;
  readonly struck: Foe[];
  /** Null for an arrow. */
  readonly spell: SpellId | null;
}

export type Parts = Partial<Record<PartId, number>>;
/** A captain that fell, and whether that is a better trophy than the player had. */
export interface Win {
  captain: CaptainId;
  rank: Rank;
  isNew: boolean;
}
/** What the chest of a captain held. */
export interface Hoard {
  gems: number;
  coins: number;
  isFirst: boolean;
}
export interface TripResult {
  id: DungeonId;
  /** The captain fell. */
  won: boolean;
  safe: boolean;
  /** Rooms cleared, and how many there are. */
  rooms: number;
  of: number;
  kills: number;
  gems: number;
  kept: number;
  coins: number;
  hoard: Hoard | null;
  /** Parts that came home, and how many were lost on the way. */
  parts: Parts;
  lost: number;
  /** When its trophy is better than the one that the player had. */
  trophy: Win | null;
}

const REACH = { sword: STRIKE_REACH, bow: BOW.reach, staff: STAFF.reach } as const;
const HERO_RADIUS = 0.38;
const WALK_SPEED = 5.9;
/** Seconds to stand at the stairs before going up. */
const LEAVE_SECONDS = 1.6;
const HURT_SAFE_SECONDS = 1;
/** Seconds in which the largest captain climbs up, and how deep it starts. */
const CLIMB = { seconds: 1, depth: 3.4 };
/** Seconds to enjoy the open chest. */
const TREASURE_SECONDS = 2.4;

/** One visit to a dungeon: room after room, with its captain in the last one. */
export class DungeonRun {
  readonly id: DungeonId;
  readonly plan: Plan;
  readonly hero: Body;
  readonly foes: Foe[] = [];
  readonly drops: Drop[] = [];
  readonly arrows: Arrow[] = [];
  readonly shots: Shot[] = [];
  /** What the hero has in hand. The others are on their back. */
  weapon: WeaponId = 'sword';
  /** What the staff casts. The player chooses it before a fight. */
  spell: SpellId = 'fire';
  readonly boosts: BoostId[] = [];
  readonly input = { heading: 0, amount: 0 };

  hearts: number;
  gemCount = 0;
  readonly parts: Parts = {};
  kills = 0;
  coins = 0;
  /** The room where the hero fights, or fought last. 0 is where the stairs are. */
  room = 0;
  /** The furthest room that is clear. The door behind it is open. */
  cleared = 0;
  /** How many there were in this room, and how many still stand or have to come. */
  company = 0;
  foesLeft = 0;
  /** The foe that a strike will hit. */
  target: Foe | null = null;
  /** Perfect strikes in a row. */
  combo = 0;
  /** 0 to 1, while the hero stands at the stairs. */
  leaving = 0;
  /** Seconds that blows cannot hurt the hero. */
  safe = 0;
  /** Seconds of slow motion left. It makes a heavy hit feel heavy. */
  slowMotion = 0;
  /** Set while the player picks a boost. Nothing else moves. */
  choice: BoostId[] | null = null;
  /** Set once the captain fell: what lies in its chest. */
  hoard: Hoard | null = null;
  chestIsOpen = false;
  /** Set when the trip is over. */
  result: TripResult | null = null;

  /** The shield takes the next blow. */
  guarded = false;

  private readonly player: Player;
  private readonly events: Emitter<GameEvents>;
  private readonly rng: Rng;
  private queue: Newcomer[] = [];
  /** Seconds until the next foe. */
  private arrival = 0;
  /** Seconds until the end of a fight is celebrated. */
  private celebration = 0;
  /** Seconds until the hero goes up with the treasure. */
  private treasure = 0;
  /** Where the hero can walk right now. It changes with every door. */
  private open: Rect[] = [];
  private readonly everywhere: Rect[];
  private readonly ground: Ground;
  /** What stands in the way in all rooms. */
  private readonly solid: Fitting[] = [];
  private ringTime = 0;
  private otherSide = false;
  /** Whether the staff was used in this fight, so its spell stays as it is until the next one. */
  private hasCast = false;
  /** Spells on this trip, and whether the weapon in hand has not hit yet. */
  private casts = 0;
  private isFresh = false;
  /** Arrows shot in this fight. */
  private readonly spent: Record<ArrowId, number> = { featherarrow: 0, arrow: 0 };
  private win: Win | null = null;
  private readonly field: Field;

  constructor(world: { player: Player; events: Emitter<GameEvents>; rng: Rng }, id: DungeonId) {
    this.id = id;
    this.player = world.player;
    this.events = world.events;
    this.rng = world.rng;
    this.plan = planOf(id, world.rng);
    this.ground = new Ground(this.plan);
    this.everywhere = this.ground.within(0, false, this.plan.rooms.length - 1);
    for (const { fittings } of this.plan.rooms) this.solid.push(...fittings.filter(({ r }) => r > 0));
    const { x, z } = this.stairs;
    this.hero = new Body({ x, z: z - 3.4 }, Math.PI);
    this.hearts = this.player.hearts;
    this.boosts.push(...world.player.hunts.unpack(world.player.stock));
    this.field = this.fieldFor();
    this.openDoors();
  }
  /** What captains see of the fight. */
  private fieldFor(): Field {
    const { events, hero } = this;
    const danger = () => this.danger;
    return {
      hero: hero.position,
      get danger() {
        return danger();
      },
      walk: (foe, dt, pace) => this.approach(foe, dt, pace),
      room: () => mostAtOnce(this.danger) - this.standing,
      followers: () => this.foes.filter((f) => f.called && !f.dead).length,
      call: (foe, n) => this.callUp(foe, n),
      openSpot: (d) => this.openSpot(d, d + 2),
      warned: (foe) => events.emit('foeWarns', { foe }),
      leapt: (foe) => events.emit('foeLeaps', { foe }),
      blinked: (foe, from) => events.emit('foeBlinks', { foe, from }),
    };
  }

  // ---------- What the player sees ----------

  private get standing(): number {
    return this.foes.filter((f) => !f.dead).length;
  }
  private standingOf(kind: Foe['kind']): number {
    return this.foes.filter((f) => !f.dead && f.kind === kind).length;
  }
  get mostHearts(): number {
    return this.player.hearts;
  }
  /** How dangerous this room is. */
  get danger(): number {
    return dangerOf(this.id, this.room);
  }
  get rooms(): number {
    return this.plan.rooms.length - 1;
  }
  get fighting(): boolean {
    return this.foesLeft > 0;
  }
  private get stairs(): Fitting {
    return this.plan.rooms[0]!.fittings.find(({ id }) => id === 'stairs')!;
  }
  get chest(): Fitting {
    return this.plan.rooms.at(-1)!.fittings.find(({ id }) => id === 'chest')!;
  }
  isBroken(fitting: Fitting): boolean {
    return !this.solid.includes(fitting);
  }
  /** Where to go next: the door of the next room, or the chest of the captain. */
  get wayOn(): Vec2 | null {
    if (this.fighting || this.result || this.celebration > 0) return null;
    if (this.hoard) return this.chestIsOpen ? null : this.chest;
    const { position } = this.hero;
    // Somebody who went back is led through every door again.
    const { rooms, passages } = this.plan;
    const room = rooms.findIndex((rect) => standsOn([rect], position));
    const hall = passages.findIndex((passage) => standsOn([passage.hall], position));
    const n = Math.min(room < 0 ? Math.max(0, hall) : room, this.cleared);
    const { side, out, in: door } = passages[n]!;
    const { x, z } = SIDES[side];
    const inside = { x: door.x + x * (HALLS.begins + 1.5), z: door.z + z * (HALLS.begins + 1.5) };
    for (const at of [out, door])
      if ((at.x - position.x) * x + (at.z - position.z) * z > 0)
        return { x: at.x + x * 0.8, z: at.z + z * 0.8 };
    return inside;
  }
  get boss(): Foe | null {
    return this.foes.find((f) => f.isBoss && !f.dead) ?? null;
  }
  /** What is the player's if they go up now. */
  get haul(): { gems: number; coins: number; parts: Parts } {
    const parts = { ...this.parts };
    let { gemCount: gems, coins } = this;
    for (const { what } of this.drops)
      if (what === 'gem') gems += 1;
      else if (what === 'coin') coins += this.coinWorth;
      else if (what !== 'heart') parts[what] = (parts[what] ?? 0) + 1;
    return { gems, coins, parts };
  }
  private get coinWorth(): number {
    return 2 + DUNGEONS[this.id].difficulty;
  }
  /** Part of the company, or of the captain's health, that is left. */
  get companyLeft(): number {
    if (this.boss) return this.boss.health / this.boss.fullHealth;
    return this.company ? this.foesLeft / this.company : 0;
  }
  /** How far the ring around the target has closed, 0 to 1. */
  get ring(): number {
    return (this.ringTime / (RING.time * (1 + this.count('calm') * 0.35))) % 1;
  }
  /** A strike right now would be perfect. */
  get perfect(): boolean {
    const { ring } = this;
    return !!this.target && ring > RING.from - this.count('calm') * 0.08 && ring < RING.to;
  }
  private count(boost: BoostId): number {
    return this.boosts.filter((b) => b === boost).length;
  }
  private get reach(): number {
    const further =
      this.weapon === 'bow' && this.player.stock.nock === 'featherarrow' ? FEATHERED.further : 1;
    return REACH[this.weapon] * further + this.count('reach') * 0.8;
  }
  private get power(): number {
    return this.player.powerOf(this.weapon) * (1 + this.count('blade') * 0.35);
  }
  /** What the hero brought along. */
  get weapons(): WeaponId[] {
    return WEAPON_IDS.filter((id) => id === 'sword' || this.player.gear[id] > 0);
  }
  /** Arrows for the bow, or runes for the staff. A sword never runs out. */
  shotsLeft(weapon: WeaponId = this.weapon): number {
    const { uses } = weaponInfo(weapon);
    const { stock } = this.player;
    return !uses ? Infinity : uses === 'arrow' ? stock.arrows : stock.count(uses);
  }
  /** Spells that the player knows. */
  get spells(): SpellId[] {
    if (!this.player.gear.staff) return [];
    return SPELL_IDS.filter((id) => this.player.meets({ skill: 'magic', level: spellInfo(id).level }));
  }
  /** Between fights, and until the first spell of one. */
  get canChoose(): boolean {
    if (this.result || this.choice) return false;
    return (!this.foesLeft || !this.hasCast) && this.spells.length > 1;
  }
  chooseSpell(spell: SpellId): boolean {
    if (!this.canChoose || !this.spells.includes(spell)) return false;
    this.spell = spell;
    this.events.emit('spellChosen', { spell });
    return true;
  }
  /** Takes another weapon in hand. Nobody can do that in the middle of a blow. */
  swap(to: WeaponId): boolean {
    if (this.result || to === this.weapon || !this.weapons.includes(to)) return false;
    if (!this.shotsLeft(to)) {
      this.events.emit('quiverEmpty', { weapon: to });
      return false;
    }
    if (this.hero.busy && this.hero.action?.move !== 'hurt') this.hero.stop();
    this.weapon = to;
    this.isFresh = true;
    this.target = null;
    this.ringTime = 0;
    this.events.emit('weaponDrawn', { weapon: to });
    return true;
  }

  // ---------- Every step ----------

  step(dt: number): void {
    const { hero } = this;
    hero.begin();
    for (const foe of this.foes) foe.body.begin();
    for (const arrow of this.arrows) Object.assign(arrow.previous, { x: arrow.x, z: arrow.z });
    for (const shot of this.shots) Object.assign(shot.previous, { x: shot.x, z: shot.z });
    if (this.choice) return hero.step(dt);
    this.safe = Math.max(0, this.safe - dt);

    if (this.celebration > 0 && !this.result) {
      this.celebration -= dt;
      if (this.celebration <= 0) this.celebrate();
      if (this.choice) return;
    }
    if (!this.result) this.runRoom(dt);
    this.walk(dt);
    if (!this.result) {
      this.leaveByStairs(dt);
      this.openChest(dt);
    }
    this.stepDrops(dt);
    for (const foe of [...this.foes]) this.stepFoe(foe, dt);
    for (const arrow of [...this.arrows]) this.fly(arrow, dt);
    for (const shot of [...this.shots]) this.flyShot(shot, dt);

    const before = this.target;
    this.target = this.result ? null : this.findTarget();
    this.ringTime = this.target && before ? this.ringTime + dt : 0;
  }

  private walk(dt: number): void {
    const { hero, input } = this;
    const { position } = hero;
    const striking = hero.busy && hero.action?.move !== 'hurt';
    const amount = this.result ? 0 : input.amount * (striking ? (this.weapon === 'sword' ? 0.45 : 0.6) : 1);
    if (amount) {
      if (!hero.busy) hero.heading = input.heading;
      hero.advance(
        WALK_SPEED * this.player.items.pace * (1 + this.count('feet') * 0.15) * amount * dt,
        input.heading,
      );
    }
    pushOut(position, HERO_RADIUS, this.solid);
    keepOn(this.open, position, HERO_RADIUS);
    if (amount > 0.1) hero.move('run', 0.7 + input.amount * 0.5);
    else hero.move('idle');
    hero.step(dt);
  }

  /** Between fights the player can go up with everything. */
  get canLeave(): boolean {
    return !this.fighting && !this.result && !this.choice && this.celebration <= 0;
  }
  leave(): void {
    if (this.canLeave) this.end(true);
  }
  /** Standing still at the stairs for a moment goes up too. */
  private leaveByStairs(dt: number): void {
    const { hero, input } = this;
    const isThere =
      this.canLeave && !input.amount && !hero.busy && distance(hero.position, this.stairs) < 2.75;
    this.leaving = isThere ? this.leaving + dt / LEAVE_SECONDS : 0;
    if (this.leaving >= 1) this.end(true);
  }
  /** Whoever walks up to the chest of a beaten captain opens it. */
  private openChest(dt: number): void {
    const { hero, hoard, chest } = this;
    if (!hoard) return;
    if (this.chestIsOpen) {
      this.treasure -= dt;
      if (this.treasure <= 0) this.end(true);
    } else if (!this.fighting && distance(hero.position, chest) < chest.r + 1.1) {
      this.chestIsOpen = true;
      this.treasure = TREASURE_SECONDS;
      hero.look(chest);
      hero.perform('cheer');
      this.events.emit('hoardOpened', { at: { x: chest.x, z: chest.z }, ...hoard });
    }
  }

  // ---------- Rooms ----------

  private openDoors(): void {
    this.open = this.ground.within(this.room, this.fighting, this.cleared);
  }
  private runRoom(dt: number): void {
    if (!this.fighting) return this.enterRoom();
    if (!this.queue.length || this.standing >= mostAtOnce(this.danger)) return;
    this.arrival -= dt;
    if (this.arrival > 0) return;
    // Whoever may not come yet lets the next one go first.
    const throne = isThrone(this.id, this.room);
    const next = this.queue.findIndex(
      ({ kind }) => this.standingOf(kind) < togetherAt(kind, this.danger, throne),
    );
    if (next < 0) return;
    const [newcomer] = this.queue.splice(next, 1);
    this.spawn(newcomer!);
    this.arrival = arrivalGap(this.danger);
  }
  /** A few steps beyond the next door it falls shut, and the fight begins. */
  private enterRoom(): void {
    const passage = this.plan.passages[this.cleared];
    if (!passage || this.celebration > 0) return;
    const { side, in: door } = passage;
    const { x, z } = this.hero.position;
    const deep = (x - door.x) * SIDES[side].x + (z - door.z) * SIDES[side].z;
    if (deep < HALLS.begins || !standsOn([this.plan.rooms[this.cleared + 1]!], this.hero.position)) return;
    this.room = this.cleared + 1;
    this.queue = companyOf(this.id, this.room, this.rng);
    this.company = this.foesLeft = this.queue.length;
    this.arrival = 0.35;
    this.hasCast = false;
    this.guarded = this.count('guard') > 0;
    this.openDoors();
    this.events.emit('roomEntered', { room: this.room, isThrone: isThrone(this.id, this.room) });
  }
  /** A place in this room where someone can climb up, this far from the hero or from someone else. */
  private openSpot(least: number, most: number, from: Vec2 = this.hero.position): Vec2 {
    const { rng } = this;
    const at = { x: 0, z: 0 };
    for (let tries = 0; tries < 80; tries++) {
      const angle = rng.range(0, Math.PI * 2);
      const d = rng.range(least, most);
      at.x = from.x + Math.cos(angle) * d;
      at.z = from.z + Math.sin(angle) * d;
      if (standsOn(this.open, at, 1.2) && this.solid.every((o) => distance(o, at) >= o.r + 0.8)) return at;
    }
    keepOn(this.open, at, 1.2);
    return at;
  }
  private spawn({ kind, gem, captain: id }: Newcomer, caller: Foe | null = null): void {
    const { rng, hero, danger } = this;
    const captain = id ? new Captain(id, rankOf(this.id)) : null;
    const info = kind === 'boss' ? captain!.info : FOES[kind];
    const at = caller
      ? this.openSpot(1.8, 3.2, caller.body.position)
      : this.openSpot(captain ? 6 : 7, captain ? 8 : 12);
    const stage = stageOf(danger);
    const foe = new Foe({
      kind,
      captain,
      gem,
      called: caller !== null,
      at,
      size: info.size * (1 + stage * 0.05),
      speed: info.speed * (1 + stage * 0.08) * (captain ? 1 : rng.range(0.92, 1.08)),
      health: healthAt(info.hp, danger),
    });
    const { body, moves } = foe;
    body.place(at, headingTo(at, hero.position));
    body.move(moves.idle);
    const stands = () => (foe.ready = true);
    // The captain shows itself before the fight begins.
    const showsUp = () => (captain ? body.perform('taunt', { speed: 1.1, onDone: stands }) : stands());
    body.perform(moves.rise, {
      speed: moves.rise === 'rise' ? 2 : 1,
      onDone: this.climbs(foe) ? stands : showsUp,
    });
    if (this.climbs(foe)) body.lift = body.previous.lift = -CLIMB.depth;
    this.foes.push(foe);
    this.events.emit('foeRises', { foe });
  }
  /** Grumm has no animation for it, so it comes up as it is. */
  private climbs(foe: Foe): boolean {
    return foe.captain?.id === 'grumm';
  }
  /** Skeletons that a captain calls belong to the room, but nobody has to wait for them. */
  private callUp(caller: Foe, n: number): void {
    if (caller.dead || this.result) return;
    for (let i = 0; i < n; i++) this.spawn({ kind: 'minion', gem: false }, caller);
    this.foesLeft += n;
    this.company += n;
  }
  private roomBeaten(): void {
    const { room } = this;
    this.cleared = room;
    this.celebration = 0.7;
    if (!isThrone(this.id, room) && this.hearts < this.mostHearts) this.hearts += 1;
    for (const drop of this.drops) drop.called = true;
    this.findArrows();
    this.openDoors();
  }
  /** Some arrows are still good. */
  private findArrows(): void {
    let n = 0;
    for (const id of ARROW_IDS) {
      const back = Math.floor(this.spent[id] * ARROWS_BACK);
      this.spent[id] = 0;
      for (let i = 0; i < back; i++) this.player.stock.pick(id);
      n += back;
    }
    if (!n) return;
    this.events.emit('arrowsFound', { n });
  }
  private celebrate(): void {
    const { room } = this;
    this.events.emit('roomCleared', { room });
    if (isThrone(this.id, room)) return;
    this.choice = offerBoosts(this.rng, this.boosts, levelOf(this.player.xp.combat).level, this.weapons);
    this.events.emit('boostsOffered', { room });
  }
  takeBoost(id: BoostId): void {
    if (!this.choice?.includes(id)) return;
    this.choice = null;
    this.boosts.push(id);
    if (id === 'heal') this.hearts = Math.min(this.mostHearts, this.hearts + 3);
    this.events.emit('boostTaken', undefined);
  }

  // ---------- Striking ----------

  private findTarget(): Foe | null {
    const { hero } = this;
    let best: Foe | null = null;
    let lowest = Infinity;
    for (const foe of this.foes) {
      if (!foe.inReach) continue;
      const d = distance(foe.body.position, hero.position);
      if (d > this.reach + (foe.isBoss ? 0.8 : 0)) continue;
      const ahead = Math.cos(headingTo(hero.position, foe.body.position) - hero.heading);
      // From afar the thumb points at somebody, and a shot is for who fears it most.
      const { by } = WEAPONS[this.weapon];
      const score =
        by !== 'melee'
          ? d * 0.6 -
            ahead * 2.5 -
            (this.fears(foe, by) ? 2 : 0) -
            (foe === this.target ? 1 : 0) +
            (this.isHidden(foe) ? 8 : 0)
          : d - ahead * 0.8 - (foe === this.target ? 0.5 : 0);
      if (score >= lowest) continue;
      lowest = score;
      best = foe;
    }
    return best;
  }

  strike(): void {
    const { hero, target, perfect } = this;
    if (this.result || this.choice || this.chestIsOpen || (hero.busy && hero.action?.move !== 'hurt')) return;
    if (target) hero.look(target.body.position);
    else if (this.strikeAtBarrel()) return;
    if (this.weapon === 'bow') return this.draw(target, perfect);
    if (this.weapon === 'staff') return this.cast(target, perfect);
    this.otherSide = !this.otherSide;
    this.events.emit('swung', { perfect });
    hero.perform(perfect ? 'hack' : this.otherSide ? 'slash' : 'slashBack', {
      speed: perfect ? 2 : 2.1,
      onImpact: () => this.land(target, perfect),
    });
  }
  /** With nobody in reach the blow is for what stands in front of the hero, whatever is in hand. */
  private strikeAtBarrel(): boolean {
    const { hero } = this;
    const far = (fitting: Fitting) => distance(fitting, hero.position);
    const [near] = this.solid
      .filter((fitting) => isBreakable(fitting) && far(fitting) < LOOT.reach)
      .sort((a, b) => far(a) - far(b));
    if (!near) return false;
    hero.look(near);
    this.events.emit('swung', { perfect: false });
    hero.perform('slash', { speed: 2.1, onImpact: () => this.smash(hero.position, LOOT.reach) });
    return true;
  }
  /** Breaks every barrel and crate around. */
  private smash(at: Vec2, reach: number): void {
    const { rng } = this;
    for (const fitting of [...this.solid]) {
      if (!isBreakable(fitting) || distance(fitting, at) >= reach) continue;
      this.solid.splice(this.solid.indexOf(fitting), 1);
      const { x, z, id } = fitting;
      this.events.emit('crateBroken', { at: { x, z }, id });
      const roll = rng.next();
      if (roll < LOOT.heart && this.hearts < this.mostHearts) this.drop('heart', { x, z }, 1);
      else if (roll < LOOT.heart + LOOT.coin) this.drop('coin', { x, z }, 1);
    }
  }
  /** Counts perfect strikes, and says how hard this one is. */
  private powerNow(perfect: boolean): number {
    this.combo = perfect ? this.combo + 1 : 0;
    if (perfect) {
      this.slowMotion = 0.06;
      this.events.emit('perfectStrike', { combo: this.combo });
    }
    const fury = this.count('fury') * Math.min(this.combo, BOOST_POWER.furyMost) * BOOST_POWER.fury;
    const fresh = this.isFresh && this.count('hands') ? BOOST_POWER.hands : 1;
    this.isFresh = false;
    return this.power * fresh * (perfect ? PERFECT_POWER * (1 + fury) : 1);
  }
  /** Without anybody in sight no arrow is wasted. */
  private draw(target: Foe | null, perfect: boolean): void {
    if (!target) return;
    const { hero } = this;
    const speed = BOW.draw * this.player.items.draw;
    this.events.emit('bowDrawn', { perfect });
    hero.perform('draw', {
      speed: speed * 2,
      onDone: () => {
        hero.perform('loose', { speed });
        this.loose(target, perfect, null);
      },
    });
  }
  private cast(target: Foe | null, perfect: boolean): void {
    if (!target) return;
    const { spell } = this;
    this.hasCast = true;
    this.events.emit('casting', { perfect, spell });
    this.hero.perform('spell', {
      speed: STAFF.cast * this.player.items.draw,
      onImpact: () => this.loose(target, perfect, spell),
    });
  }
  /** An arrow, or a spell. */
  private loose(target: Foe, perfect: boolean, spell: SpellId | null): void {
    this.ringTime = 0;
    const { position } = this.hero;
    const surges = !!spell && this.count('surge') > 0 && ++this.casts % BOOST_POWER.surge === 0;
    if (spell) {
      if (!surges && !this.player.stock.use('rune')) return;
    } else {
      const arrow = this.player.stock.loose();
      if (!arrow) return;
      this.spent[arrow] += 1;
    }
    const power =
      this.powerNow(perfect) * (spell ? spellInfo(spell).power : 1) * (surges ? BOOST_POWER.surgePower : 1);
    const send = (at: Foe) => {
      const heading = at.dead ? this.hero.heading : headingTo(position, at.body.position);
      const [x, z] = [position.x + Math.sin(heading) * 0.5, position.z + Math.cos(heading) * 0.5];
      const left = this.reach + 3;
      this.shots.push({
        x,
        z,
        previous: { x, z },
        heading,
        left,
        power,
        perfect,
        target: at,
        struck: [],
        spell,
      });
    };
    send(target);
    if (!spell && this.count('twin')) {
      const far = (foe: Foe) => distance(foe.body.position, position);
      const [other] = this.foes
        .filter((foe) => foe !== target && foe.inReach && far(foe) < this.reach)
        .sort((a, b) => far(a) - far(b));
      if (other) send(other);
    }
    this.events.emit('shot', { perfect, spell });
    if (perfect && this.count('wave')) this.shockwave();
    if (this.shotsLeft()) return;
    this.events.emit('quiverEmpty', { weapon: this.weapon });
    this.weapon = 'sword';
    this.events.emit('weaponDrawn', { weapon: 'sword' });
  }
  private flyShot(shot: Shot, dt: number): void {
    const { target, spell } = shot;
    const { speed, half } = spell ? STAFF : BOW;
    if (target?.inReach) shot.heading = headingTo(shot, target.body.position);
    const step = Math.min(shot.left, speed * dt);
    shot.left -= step;
    shot.x += Math.sin(shot.heading) * step;
    shot.z += Math.cos(shot.heading) * step;
    let stops = shot.left <= 0;
    for (const foe of [...this.foes]) {
      if (!foe.inReach || shot.struck.includes(foe)) continue;
      if (distance(foe.body.position, shot) > half * foe.size) continue;
      shot.struck.push(foe);
      // From here on it flies straight, or it would turn around.
      if (foe === target) shot.target = null;
      if (spell) this.burst(foe, shot, spell);
      else {
        this.hit(foe, shot.power, shot.perfect, 'bow');
        if (shot.perfect) continue;
      }
      stops = true;
      break;
    }
    if (!stops && this.isBlocked(shot)) {
      stops = true;
      this.smash(shot, 1);
      this.events.emit('arrowStops', { at: { x: shot.x, z: shot.z } });
    }
    if (stops) this.shots.splice(this.shots.indexOf(shot), 1);
  }
  /** Whether a pillar stands between the hero and somebody, and would stop a shot. */
  private isHidden(foe: Foe): boolean {
    const { position } = this.hero;
    return this.solid.some(
      (o) => o.id === 'pillar' && distanceToLine(o, position, foe.body.position) < o.r + 0.1,
    );
  }
  /** A wall, or something that stands there. */
  private isBlocked(at: Vec2): boolean {
    return !standsOn(this.everywhere, at) || this.solid.some((o) => distance(o, at) < o.r);
  }
  /** What a spell does where it hits: it spreads, or jumps on. */
  private burst(first: Foe, { power, perfect }: Shot, spell: SpellId): void {
    const { splash, chill = 0, jumps } = spellInfo(spell);
    const at = { ...first.body.position };
    this.events.emit('spellBurst', { at, spell, radius: splash?.radius ?? 0 });
    const others = this.foes.filter((foe) => foe !== first && foe.inReach);
    const strike = (foe: Foe, part: number) => {
      foe.chill = Math.max(foe.chill, chill);
      this.hit(foe, power * part, perfect, 'staff');
    };
    strike(first, 1);
    if (splash)
      for (const foe of others)
        if (!foe.dead && distance(foe.body.position, at) < splash.radius) strike(foe, splash.part);
    if (!jumps) return;
    let from: Vec2 = at;
    for (let i = 0, part = jumps.part; i < jumps.times; i++, part *= jumps.part) {
      const far = (foe: Foe) => distance(foe.body.position, from);
      const next = others
        .filter((foe) => !foe.dead && far(foe) < jumps.reach)
        .sort((a, b) => far(a) - far(b))[0];
      if (!next) return;
      others.splice(others.indexOf(next), 1);
      const to = { ...next.body.position };
      this.events.emit('spellJumped', { from, to });
      strike(next, part);
      from = to;
    }
  }
  private land(target: Foe | null, perfect: boolean): void {
    this.ringTime = 0;
    const { position } = this.hero;
    this.smash(position, LOOT.reach);
    if (!target?.inReach) return;
    const power = this.powerNow(perfect);
    // A perfect strike goes through everyone within reach.
    for (const foe of [...this.foes]) {
      if (!foe.inReach) continue;
      const isClose = distance(foe.body.position, position) < this.reach + 0.3;
      if (foe === target || (perfect && isClose)) this.hit(foe, power, perfect, 'sword');
      else if (isClose && this.count('sweep')) this.hit(foe, power * BOOST_POWER.sweep, false, 'sword');
    }
    if (perfect && this.count('wave')) this.shockwave();
  }
  private fears(foe: Foe, by: Fighting): boolean {
    return !!foe.style && WEAK_TO[foe.style] === by;
  }
  private hit(foe: Foe, power: number, perfect: boolean, weapon: WeaponId): void {
    const { by } = WEAPONS[weapon];
    const weak = this.fears(foe, by);
    // Spells go right through a shield.
    const blocked = foe.guarded && !perfect && by !== 'magic';
    const damage = power * (weak ? WEAK_POWER : 1) * (blocked ? SHIELDED : 1);
    foe.health -= damage;
    if (this.count('frost')) foe.cold = true;
    const push = foe.isBoss ? 1.5 : perfect ? 9 : blocked ? 2.5 : 5;
    this.pushBack(foe, by === 'melee' ? push : push * 0.6);
    this.events.emit('struck', { foe, damage, perfect, weak, blocked });
    if (perfect && weapon === 'sword') this.player.reach('perfectblow');
    if (foe.health <= 0) {
      if (weak) {
        this.player.reach('feared');
        this.player.reach(`fears:${weapon}`);
      }
      return this.kill(foe, weapon);
    }
    if (foe.captain?.vanishes(foe, this.field)) return;
    // Only a perfect strike stops a warrior in the middle of a blow, and nothing stops the captain.
    if (foe.isBoss && (!perfect || foe.striking)) return;
    if (foe.kind === 'warrior' && foe.striking && !perfect) return;
    // Behind its shield it stands firm.
    if (blocked) return foe.body.perform('block', { speed: 1.6 });
    foe.interrupt();
    foe.wait = foe.isBoss ? Math.max(foe.wait, 0.3) : 0.55;
    foe.body.perform(foe.moves.hurt, { speed: 1.4 });
  }
  private kill(foe: Foe, weapon: WeaponId): void {
    const { rng } = this;
    foe.dead = true;
    foe.interrupt();
    foe.body.perform(foe.moves.fall, { speed: 1.4, hold: true });
    this.kills += 1;
    this.foesLeft -= 1;
    this.events.emit('foeFalls', { foe });
    if (foe.kind !== 'boss') this.player.reach(`slay:${foe.kind}`);
    if (!foe.called) this.player.reach(`by:${weapon}`);
    if (foe.isBoss) this.player.reach(`boss:${weapon}`);

    const heartsBefore = this.mostHearts;
    if (!foe.called) {
      const xp = foe.isBoss ? XP.boss : XP.kill;
      this.player.gain('combat', xp);
      this.player.gain(WEAPONS[weapon].skill, xp);
    }
    if (this.mostHearts > heartsBefore) {
      this.hearts += 1;
      this.events.emit('heartGained', undefined);
    }
    if (this.count('thief') && this.kills % BOOST_POWER.thief === 0 && this.hearts < this.mostHearts) {
      this.hearts += 1;
      this.events.emit('heartGained', undefined);
    }
    let gems = foe.gem ? (foe.isBoss ? captainGems(rankOf(this.id)) : 1) : 0;
    if (!foe.called && rng.chance(0.25 * this.count('luck'))) gems += 1;
    for (let i = 0; i < gems; i++) this.drop('gem', foe.body.position, gems > 1 ? 3 : 1);
    if (foe.captain) this.captainFalls(foe, foe.captain);
    if (!this.foesLeft && !this.result && this.celebration <= 0) this.roomBeaten();
  }
  /** A trophy, parts and its chest, and the end of everyone who followed it. */
  private captainFalls(foe: Foe, { id, rank, info }: Captain): void {
    const { player, events } = this;
    const { hunts, stock } = player;
    this.slowMotion = 0.16;
    const isNew = hunts.win(id, rank);
    this.win = { captain: id, rank, isNew };
    for (let i = 0; i < partsOf(rank); i++) this.drop(info.drops, foe.body.position, 3.4);
    if (isNew) events.emit('trophyWon', { captain: id, rank });
    // Nobody fights on without it.
    for (const other of this.foes) {
      if (other.dead) continue;
      other.dead = true;
      other.interrupt();
      other.body.perform(other.moves.fall, { speed: 1.4, hold: true });
      events.emit('foeFalls', { foe: other });
    }
    this.queue.length = 0;
    this.foesLeft = 0;
    // It is theirs from now on, whatever happens on the way to the chest.
    const isFirst = hunts.conquer(this.id);
    this.hoard = { ...hoardOf(this.id, isFirst), isFirst };
    stock.gems += this.hoard.gems;
    stock.addCoins(this.hoard.coins);
    events.emit('dungeonBeaten', { id: this.id, isFirst });
    player.reach('captains', hunts.known.length);
    player.reach('golden', hunts.golden);
    player.reach('dungeon', DUNGEONS[this.id].difficulty);
    player.reach('dungeons', hunts.conquered.length);
    player.reach('delves');
  }
  private drop(what: Drop['what'], at: Vec2, spread: number): void {
    const { rng } = this;
    const speed = {
      x: rng.range(-spread, spread),
      y: what in PARTS ? 6.5 : 5,
      z: rng.range(-spread, spread),
    };
    this.drops.push({ what, x: at.x, z: at.z, y: 1.2, speed, age: 0, called: false });
  }
  private shockwave(): void {
    this.events.emit('shockwave', undefined);
    for (const foe of this.foes) {
      // Who still climbs up has to finish that, or it would never stand.
      if (!foe.inReach || distance(foe.body.position, this.hero.position) >= 5.5) continue;
      this.pushBack(foe, foe.isBoss ? 4 : 15);
      if (foe.isBoss) continue;
      foe.wait = 0.9;
      foe.interrupt();
    }
  }
  private pushBack(foe: Foe, speed: number): void {
    const angle = headingTo(this.hero.position, foe.body.position);
    foe.push.x = Math.sin(angle) * speed;
    foe.push.z = Math.cos(angle) * speed;
  }

  // ---------- Foes ----------

  private stepFoe(foe: Foe, dt: number): void {
    const { body } = foe;
    body.position.x += foe.push.x * dt;
    body.position.z += foe.push.z * dt;
    const slowdown = Math.exp(-9 * dt);
    foe.push.x *= slowdown;
    foe.push.z *= slowdown;
    if (foe.dead) {
      foe.remains -= dt;
      if (foe.remains <= 0) this.foes.splice(this.foes.indexOf(foe), 1);
      if (body.lift) body.lift = Math.max(0, body.lift - 9 * dt);
    } else if (foe.ready) {
      this.act(foe, dt);
      if (!foe.captain?.leaping) this.keepApart(foe);
    } else if (this.climbs(foe)) {
      const left = 1 - clamp((body.action?.time ?? 0) / CLIMB.seconds, 0, 1);
      body.lift = -CLIMB.depth * left * left;
    }
    if (!foe.captain?.leaping) keepOn(this.open, body.position, Math.min(0.8, 0.45 * foe.size));
    body.step(dt);
  }

  private act(foe: Foe, dt: number): void {
    const { body } = foe;
    foe.wait -= dt;
    foe.chill = Math.max(0, foe.chill - dt);
    for (const warning of [...foe.warnings]) this.windUp(foe, warning, dt);
    if (this.result) {
      if (!body.busy) body.move(foe.moves.idle);
      return;
    }
    if (foe.captain) return foe.captain.step(foe, this.field, dt);
    if (foe.kind !== 'boss') fight(foe, foe.kind, this.field, dt);
  }
  /** A step towards the hero, or backwards with a negative pace. From far away they hurry. */
  private approach(foe: Foe, dt: number, pace: number): void {
    const { body } = foe;
    const cold = Math.min(foe.cold ? BOOST_POWER.frost : 1, foe.chill ? CHILLED : 1);
    const speed = foe.speed * cold * pace;
    body.advance(speed * dt * (distance(body.position, this.hero.position) > 7 ? 1.35 : 1));
    body.move(foe.moves.walk, foe.moves.walk === 'golemWalk' ? 1 : 1.6 / Math.sqrt(foe.size));
  }

  /** The blow falls when the red is full. Whoever left it in time is safe. */
  private windUp(foe: Foe, warning: Warning, dt: number): void {
    const { swing, time } = warning;
    warning.filled += dt / time;
    if (swing && (1 - warning.filled) * time < MOVES[swing.move].impact / swing.speed) {
      warning.swing = null;
      foe.body.perform(swing.move, { speed: swing.speed });
    }
    if (warning.filled < 1) return;
    foe.warnings.splice(foe.warnings.indexOf(warning), 1);
    const rest = foe.kind === 'boss' ? foe.captain!.info.rest : FOES[foe.kind].rest;
    foe.wait = rest * this.rng.range(0.8, 1.2);
    foe.captain?.landed(foe, warning, this.field);
    if (foe.isBoss && !warning.inner) this.smash(warning, warning.radius);
    this.events.emit('foeStrikes', { foe, blow: warning });
    if (warning.half) return this.shoot(warning);
    const hero = this.hero.position;
    const off = Math.abs(angleDelta(warning.heading, headingTo(warning, hero)));
    const d = distance(warning, hero);
    if (d < warning.radius + 0.15 && d >= warning.inner && off <= warning.spread) this.hurt();
  }

  private shoot({ x, z, heading, radius }: Warning): void {
    this.arrows.push({ x, z, previous: { x, z }, heading, left: radius });
  }
  /** It hits whoever is in its way now, so the hero can still step aside while it flies. */
  private fly(arrow: Arrow, dt: number): void {
    const step = Math.min(arrow.left, ARROW.speed * dt);
    arrow.left -= step;
    arrow.x += Math.sin(arrow.heading) * step;
    arrow.z += Math.cos(arrow.heading) * step;
    const hits = !this.result && distance(arrow, this.hero.position) < ARROW.hits;
    const stops = this.isBlocked(arrow);
    if (!hits && !stops && arrow.left > 0) return;
    this.arrows.splice(this.arrows.indexOf(arrow), 1);
    if (hits) this.hurt();
    else if (stops) this.events.emit('arrowStops', { at: { x: arrow.x, z: arrow.z } });
  }

  private keepApart(foe: Foe): void {
    const { position } = foe.body;
    pushOut(position, 0.4 * foe.size, this.solid);
    for (const other of this.foes) {
      if (other === foe || other.dead) continue;
      const { x, z } = other.body.position;
      pushOut(position, 0.42 * foe.size, [{ x, z, r: 0.42 * other.size }]);
    }
    const { x, z } = this.hero.position;
    pushOut(position, 0.45 * foe.size, [{ x, z, r: 0.4 }]);
  }

  private hurt(): void {
    if (this.result || this.safe > 0) return;
    if (this.guarded) {
      this.guarded = false;
      this.safe = HURT_SAFE_SECONDS;
      this.events.emit('blowGuarded', undefined);
      return;
    }
    this.hearts -= 1;
    this.combo = 0;
    this.leaving = 0;
    this.safe = HURT_SAFE_SECONDS;
    this.events.emit('heroHurt', undefined);
    if (this.hearts <= 0) return this.end(false);
    if (!this.hero.busy) this.hero.perform('hurt', { speed: 1.6 });
  }

  // ---------- What lies on the ground, and the end ----------

  private stepDrops(dt: number): void {
    const { drops, hero } = this;
    for (let i = drops.length - 1; i >= 0; i--) {
      const drop = drops[i]!;
      drop.age += dt;
      const d = distance(drop, hero.position);
      if (drop.age > 0.55 && !this.result && (d < 3.4 || drop.called)) {
        const k = 1 - Math.exp(-(6 + drop.age) * dt);
        drop.x += (hero.position.x - drop.x) * k;
        drop.y += (1.2 - drop.y) * k;
        drop.z += (hero.position.z - drop.z) * k;
        if (d >= 0.7) continue;
        drops.splice(i, 1);
        this.pick(drop.what);
        continue;
      }
      drop.speed.y -= 14 * dt;
      drop.x += drop.speed.x * dt;
      drop.y += drop.speed.y * dt;
      drop.z += drop.speed.z * dt;
      if (drop.y >= 0.75) continue;
      drop.y = 0.75;
      drop.speed.x *= 0.3;
      drop.speed.y = 0;
      drop.speed.z *= 0.3;
    }
  }

  private pick(what: Drop['what']): void {
    if (what === 'heart') {
      this.hearts = Math.min(this.mostHearts, this.hearts + 1);
      return this.events.emit('heartGained', undefined);
    }
    if (what === 'coin') {
      this.coins += this.coinWorth;
      return this.events.emit('coinPicked', undefined);
    }
    if (what === 'gem') {
      this.gemCount += 1;
      return this.events.emit('gemPicked', undefined);
    }
    this.parts[what] = (this.parts[what] ?? 0) + 1;
    this.events.emit('partPicked', { part: what });
  }

  private end(safe: boolean): void {
    const { stock } = this.player;
    if (safe) for (const { what } of this.drops.splice(0)) this.pick(what);
    if (safe) this.findArrows();
    const gemsKept = kept(this.gemCount, safe);
    const parts: Parts = {};
    let lost = 0;
    for (const part of PART_IDS) {
      const n = this.parts[part] ?? 0;
      if (!n) continue;
      parts[part] = kept(n, safe);
      lost += n - parts[part];
      for (let i = 0; i < parts[part]; i++) stock.receive(part);
    }
    const coins = kept(this.coins, safe);
    this.result = {
      id: this.id,
      won: this.hoard !== null,
      safe,
      rooms: this.cleared,
      of: this.rooms,
      kills: this.kills,
      gems: this.gemCount,
      kept: gemsKept,
      coins,
      hoard: this.hoard,
      parts,
      lost,
      trophy: this.win?.isNew ? this.win : null,
    };
    this.leaving = 0;
    this.target = null;
    for (const foe of this.foes) if (!foe.dead) foe.interrupt();
    if (!safe) {
      this.slowMotion = 0.12;
      this.hero.perform('collapse', { speed: 1.6, hold: true });
    }
    stock.gems += gemsKept;
    stock.addCoins(coins);
    stock.onChange();
    this.events.emit('tripEnded', { safe });
  }
}
