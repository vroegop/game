import {
  ARROW_IDS,
  type ArrowId,
  FEATHERED,
  ARROW,
  ARROWS_BACK,
  CHILLED,
  BOOST_POWER,
  BEAM,
  BELL,
  BOW,
  BULWARK,
  CAPTAIN_MOVES,
  CASK,
  COAT,
  DRUM,
  DUNGEONS,
  FOUND,
  FOES,
  HALLS,
  hoardOf,
  LIGHT,
  LOOT,
  PART_IDS,
  PARTS,
  PERFECT_POWER,
  RING,
  SHIELDED,
  SPELL_IDS,
  spellInfo,
  STAFF,
  TUN,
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
import { Lights, type Bloom } from './lights';
import { Beams, type Lens, type Lock } from './beams';
import { Bells, type Bell } from './bells';
import { Casks, type Cask } from './casks';
import { Foe, type Warning } from './foe';
import {
  Ground,
  isBreakable,
  isGreat,
  keepOn,
  planOf,
  SIDES,
  standsOn,
  type Fitting,
  type Area,
  type Passage,
  type Plan,
  middleOf,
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
  /** Rooms with nothing left to do. The doors out of them are open. */
  readonly done = new Set<number>([0]);
  /** Doors that stay shut, because the player took the other one. */
  private readonly shut = new Set<number>();
  /** Rooms where the hero was. */
  private readonly seen = new Set<number>([0]);
  /** Cracked walls that a cask broke. */
  private readonly broken = new Set<number>();
  /** Casks that the hero pushes and rolls, and their plates. */
  readonly casks: Casks;
  /** Lights that the hero carries from flower to flower, and the roots that flee from them. */
  readonly lights: Lights;
  /** Bells, their songs, and the water that some of them command. */
  readonly bells: Bells;
  /** Sunlight, the lenses that lead it, and what it opens. */
  readonly beams: Beams;
  private atHand: 'bell' | 'lens' | null = null;
  /** Somebody turned a lens in this room. */
  private hasTurned = false;
  /** Boosts that the player still picks, for the rooms before the campfire where this trip began. */
  private owed = 0;
  /** What to do in this room, when nobody found it for a while. */
  hint: { from: Vec2; to: Vec2 } | null = null;
  /** Rattle, who waves beside the cask then. */
  readonly guide = new Body({ x: 0, z: 0 });
  /** Seconds in a room with a puzzle since something last happened. */
  private stuck = 0;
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
  private open: Area[] = [];
  private everywhere: Area[] = [];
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

  constructor(
    world: { player: Player; events: Emitter<GameEvents>; rng: Rng },
    id: DungeonId,
    { atCamp = false }: { atCamp?: boolean } = {},
  ) {
    this.id = id;
    this.player = world.player;
    this.events = world.events;
    this.rng = world.rng;
    this.plan = planOf(id, world.rng);
    this.ground = new Ground(this.plan);
    for (const { fittings } of this.plan.rooms) this.solid.push(...fittings.filter(({ r }) => r > 0));
    const { x, z } = this.stairs;
    this.hero = new Body({ x, z: z - 3.4 }, Math.PI);
    this.hearts = this.player.hearts;
    this.casks = new Casks({
      plan: this.plan,
      rooms: this.ground.rooms,
      marks: (room) => this.marksOf(room),
      solid: () => this.solid,
      meets: (cask) => this.runOver(cask),
      bumps: (cask, at) => this.bump(cask, at),
      pushed: ({ x, z }) => this.events.emit('caskPushed', { at: { x, z } }),
      broke: ({ x, z }) => this.events.emit('caskBroken', { at: { x, z } }),
      lost: ({ x, z }) => this.events.emit('caskLost', { at: { x, z } }),
      taken: ({ x, z, room }) => {
        this.stuck = 0;
        this.hint = null;
        this.events.emit('plateTaken', { at: { x, z } });
        if (this.casks.platesOf(room).every((plate) => plate.cask)) this.solved(room);
      },
    });
    this.lights = new Lights({
      plan: this.plan,
      ground: this.ground,
      moved: ({ x, z, room }, isTaken) => {
        this.stuck = Math.max(0, this.stuck - CASK.hint / 5);
        this.events.emit('lightMoved', { at: { x, z }, to: isTaken ? 'hero' : 'flower' });
        this.openDoors();
        if (!this.isLit.has(room) && this.lights.isSolved(room)) this.solved(room);
        else if (this.hint) this.showLight();
      },
      returned: ({ x, z }) => {
        this.events.emit('lightMoved', { at: { x, z }, to: 'back' });
        this.openDoors();
      },
      bud: (bloom) => this.budTurned(bloom),
    });
    this.bells = new Bells(this.plan, this.ground);
    this.beams = new Beams({
      plan: this.plan,
      ground: this.ground,
      melted: ({ x, z, way }) => {
        this.openDoors();
        this.events.emit('amberMelted', { at: { x, z }, isDoor: way !== null });
      },
      lockTurned: (lock) => this.lockTurned(lock),
      solved: (room) => this.solved(room),
    });
    // Whoever beat this dungeon knows how its doors work.
    if (this.player.hunts.conquered.includes(id))
      this.plan.rooms.forEach(({ kind }, n) => void (kind === 'puzzle' && this.done.add(n)));
    this.boosts.push(...world.player.hunts.unpack(world.player.stock));
    this.field = this.fieldFor();
    this.guide.hidden = true;
    if (atCamp) this.startAtCamp();
    this.openDoors();
  }
  /** Everything before the fire is behind the player, and what those fights would have given is theirs. */
  private startAtCamp(): void {
    const { rooms } = this.plan;
    const camp = rooms.findIndex(({ kind }) => kind === 'camp');
    if (camp < 0) return;
    const { step, level, fittings } = rooms[camp]!;
    rooms.forEach((one, n) => {
      if (one.step > step || one.kind === 'hidden') return;
      this.done.add(n);
      this.seen.add(n);
    });
    this.room = camp;
    const fire = fittings.find(({ id }) => id === 'fire')!;
    this.hero.place({ x: fire.x, z: fire.z + 2.4 }, Math.PI);
    this.owed = level - 1;
    this.choice = this.boostsNow();
  }
  private boostsNow(): BoostId[] {
    return offerBoosts(this.rng, this.boosts, levelOf(this.player.xp.combat).level, this.weapons);
  }
  /** What captains see of the fight. */
  private fieldFor(): Field {
    const { events, hero } = this;
    const danger = () => this.danger;
    const driven = () => this.driven;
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
      dazzled: (foe) => {
        const bud = this.lights.shiningOn(foe.body.position);
        if (!bud) return 0;
        this.lights.close(bud);
        events.emit('foeDazzled', { foe });
        return LIGHT.blinds;
      },
      get driven() {
        return driven();
      },
      drummed: (foe) => events.emit('drumBeat', { foe }),
      mirrors: this.bells.list.some(({ does }) => does === 'alarm'),
      copies: () => this.foes.filter((f) => f.copyOf && !f.dead).length,
      split: (foe) => this.split(foe),
      hardened: (foe) => events.emit('coatHardens', { foe }),
      warned: (foe) => {
        if (foe.captain?.id === 'whisper')
          for (const copy of this.foes) if (copy.copyOf === foe) copy.body.perform('conjure', { speed: 1.3 });
        events.emit('foeWarns', { foe });
      },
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
  /** A drum drives everybody on, as long as nobody stopped it. */
  get driven(): boolean {
    return this.foes.some((f) => f.kind === 'drummer' && f.ready && !f.dead && f.wait < 1);
  }
  get mostHearts(): number {
    return this.player.hearts;
  }
  /** How dangerous this room is. */
  get danger(): number {
    return dangerOf(this.id, this.plan.rooms[this.room]!.level);
  }
  /** Rooms on the way to the captain, and how many of them are behind the player. */
  get rooms(): number {
    return DUNGEONS[this.id].rooms;
  }
  get cleared(): number {
    let most = 0;
    for (const n of this.done) {
      const { kind, step } = this.plan.rooms[n]!;
      if (kind !== 'puzzle' || this.seen.has(n)) most = Math.max(most, step);
    }
    return most;
  }
  /** Which room it is now, counted along the way to the captain. */
  get onTheWay(): number {
    return this.plan.rooms[this.room]!.step;
  }
  private get isThrone(): boolean {
    return this.plan.rooms[this.room]!.kind === 'throne';
  }
  get fighting(): boolean {
    return this.foesLeft > 0;
  }
  private get stairs(): Fitting {
    return this.plan.rooms[0]!.fittings.find(({ id }) => id === 'stairs')!;
  }
  get chest(): Fitting {
    return this.plan.rooms.find(({ kind }) => kind === 'throne')!.fittings.find(({ id }) => id === 'chest')!;
  }
  isBroken(fitting: Fitting): boolean {
    return !this.solid.includes(fitting);
  }
  /** Where to go next: the door of the next room, or the chest of the captain. */
  get wayOn(): Vec2 | null {
    if (this.fighting || this.result || this.celebration > 0) return null;
    if (this.hoard) return this.chestIsOpen ? null : this.chest;
    const { position } = this.hero;
    const { rooms, passages } = this.plan;
    const hall = passages.find((passage) => standsOn([passage.hall], position));
    const here = rooms.findIndex((room) => standsOn([room], position));
    // Somebody who went back is led through every door again.
    const next =
      hall ??
      (here >= 0 && !this.seen.has(here)
        ? passages.find(({ to }) => to === here)
        : this.nextFrom(here < 0 ? this.room : here));
    if (!next) {
      const goal = this.toTask(here);
      return goal && here >= 0 ? this.towards(here, position, goal) : goal;
    }
    const { side, out, in: door } = next;
    const { x, z } = SIDES[side];
    // Around what lies between the parts of a room.
    const first = here >= 0 && !hall ? this.towards(here, position, out) : out;
    if (first !== out) return first;
    for (const at of [out, door])
      if ((at.x - position.x) * x + (at.z - position.z) * z > 0)
        return { x: at.x + x * 0.8, z: at.z + z * 0.8 };
    return { x: door.x + x * (HALLS.begins + 1.5), z: door.z + z * (HALLS.begins + 1.5) };
  }
  /** Around water, thorns and whatever else lies between the parts of a room. */
  towards(room: number, from: Vec2, to: Vec2): Vec2 {
    const { crossings, seams } = this.plan.rooms[room]!;
    if (seams) return this.beams.towards(room, from, this.beams.next(room, from, to) ?? to);
    if (!crossings) return this.lights.towards(room, from, to);
    // With the water as it is now there may be no way, and then a bell comes first.
    return this.bells.towards(room, from, this.bells.next(room, from, to) ?? to);
  }
  /** Whether somebody can go through. */
  isOpen(n: number): boolean {
    const { from, isCracked } = this.plan.passages[n]!;
    if (this.fighting && (from === this.room || this.plan.passages[n]!.to === this.room)) return false;
    if (!this.isFree(n)) return false;
    return (isCracked || this.done.has(from)) && !this.shut.has(n);
  }
  /** Nothing of the dungeon itself is in the way: no cracked wall, and no thorns. */
  private isFree(n: number): boolean {
    const { from, isCracked, litBy, isDrowned, isSealed } = this.plan.passages[n]!;
    if (!isCracked) return true;
    if (isSealed) return this.beams.isFree(n);
    if (isDrowned) return !this.bells.isHigh(from);
    return litBy === undefined ? this.broken.has(n) : this.lights.isLit(from, litBy);
  }
  /** The door to go on through, when it is open. Of two, the one closest to where the hero looks. */
  private nextFrom(room: number): Passage | null {
    const { passages, rooms } = this.plan;
    const ways = passages.filter((one, n) => one.from === room && !one.isCracked && this.isOpen(n));
    const { position } = this.hero;
    if (!ways.length) {
      // Out of a hidden room there is only the way back.
      const back = passages.find(({ to }) => to === room && rooms[to]!.kind === 'hidden');
      if (!back) return null;
      const side = ({ up: 'down', down: 'up', left: 'right', right: 'left' } as const)[back.side];
      return { ...back, side, out: back.in, in: back.out };
    }
    return ways.sort((a, b) => distance(a.out, position) - distance(b.out, position))[0]!;
  }
  /** What the light leads to in a room with casks, or null when it leads to a door. */
  get task(): 'cask' | 'plate' | 'light' | 'flower' | 'bell' | 'lens' | null {
    if (this.fighting || this.result) return null;
    const { position } = this.hero;
    const { rooms, passages } = this.plan;
    if (passages.some(({ hall }) => standsOn([hall], position))) return null;
    const room = rooms.findIndex((one) => standsOn([one], position));
    if (room < 0 || !this.seen.has(room) || this.done.has(room)) return null;
    const at = this.toTask(room);
    if (at && this.plan.rooms[room]!.bells) return 'bell';
    if (at && this.plan.rooms[room]!.lenses) return 'lens';
    if (at && this.plan.rooms[room]!.blooms) return this.lights.carries ? 'flower' : 'light';
    return at && (this.casks.platesOf(room).some((plate) => plate === at) ? 'plate' : 'cask');
  }
  /** In the first room with casks: the cask, and then the plate. Later the player finds that alone. */
  private toTask(room: number): Vec2 | null {
    const { theme, blooms, song, locks } = this.plan.rooms[room] ?? {};
    // So is the first lens, and after that the light says it.
    if (locks)
      return (theme === 'prism' && !this.hasTurned) || this.hint
        ? this.beams.next(room, this.hero.position)
        : null;
    // The first bell is pointed out, and the windows say which ones follow.
    if (song)
      return (theme === 'chime' && !this.bells.sungIn(room)) || this.hint
        ? this.bells.next(room, this.hero.position)
        : null;
    if (blooms) return theme === 'glade' || this.hint ? this.nextLight(room) : null;
    if (this.hint) return this.hint.from;
    if (theme !== 'racks') return null;
    const [cask] = this.casks.loose(room);
    const plate = this.casks.platesOf(room).find((one) => !one.cask);
    if (!cask || !plate) return null;
    return distance(cask, this.hero.position) > 2.2 ? cask : plate;
  }
  get boss(): Foe | null {
    return this.foes.find((f) => f.isBoss && !f.dead && !f.copyOf) ?? null;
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
    this.casks.begin();
    if (this.choice) return hero.step(dt);
    this.safe = Math.max(0, this.safe - dt);

    if (this.celebration > 0 && !this.result) {
      this.celebration -= dt;
      if (this.celebration <= 0) this.celebrate();
      if (this.choice) return;
    }
    if (!this.result) this.runRoom(dt);
    this.walk(dt);
    this.casks.step(dt);
    this.stepLights(dt);
    this.bells.step(dt);
    this.stepBeams(dt);
    const what = this.bellInReach ? 'bell' : this.lensInReach ? 'lens' : null;
    if (what !== this.atHand) this.events.emit('atHand', { what: (this.atHand = what) });
    this.wave(dt);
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
    this.casks.pushedBy(position, HERO_RADIUS, amount, dt);
    pushOut(position, HERO_RADIUS, this.solid);
    pushOut(position, HERO_RADIUS, this.lights.list);
    pushOut(position, HERO_RADIUS, this.bells.list);
    this.keepOffBeams(position, HERO_RADIUS);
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
    const { plan, ground } = this;
    if (this.fighting)
      this.open = [
        ...ground.inRoom(this.room),
        ...this.lights.ways([this.room]),
        ...this.bells.ways([this.room]),
        ...this.beams.ways([this.room]),
      ];
    else {
      const ways = plan.passages.map((_, n) => n).filter((n) => this.isOpen(n));
      const reached = new Set([0]);
      for (const n of ways) reached.add(plan.passages[n]!.from).add(plan.passages[n]!.to);
      this.open = [
        ...ground.within(reached, ways),
        ...this.lights.ways(reached),
        ...this.bells.ways(reached),
        ...this.beams.ways(reached),
      ];
    }
    const all = plan.passages.map((_, n) => n).filter((n) => this.isFree(n));
    // Shots fly over a channel too.
    this.everywhere = [...ground.rooms, ...ground.within([], all)];
  }
  private runRoom(dt: number): void {
    if (!this.fighting) {
      this.enterRoom();
      return this.puzzle(dt);
    }
    if (!this.queue.length || this.standing >= mostAtOnce(this.danger)) return;
    this.arrival -= dt;
    if (this.arrival > 0) return;
    // Whoever may not come yet lets the next one go first.
    const next = this.queue.findIndex(
      ({ kind }) => this.standingOf(kind) < togetherAt(kind, this.danger, this.isThrone),
    );
    if (next < 0) return;
    const [newcomer] = this.queue.splice(next, 1);
    this.spawn(newcomer!);
    this.arrival = arrivalGap(this.danger);
  }
  /** A few steps beyond the next door it falls shut, and the fight begins. */
  private enterRoom(): void {
    if (this.celebration > 0) return;
    const { passages, rooms } = this.plan;
    const { position } = this.hero;
    const n = passages.findIndex((passage, i) => {
      if (this.seen.has(passage.to) || !this.isOpen(i)) return false;
      const { side, in: door } = passage;
      const deep = (position.x - door.x) * SIDES[side].x + (position.z - door.z) * SIDES[side].z;
      return deep >= HALLS.begins && standsOn([rooms[passage.to]!], position);
    });
    if (n < 0) return;
    const { to, from, isChoice } = passages[n]!;
    const room = rooms[to]!;
    this.seen.add(to);
    this.room = to;
    this.hasTurned = false;
    if (isChoice) passages.forEach((one, i) => void (one.from === from && i !== n && this.shut.add(i)));
    if (room.kind === 'puzzle' || room.kind === 'hidden') {
      this.stuck = 0;
      this.hint = null;
      if (room.kind === 'hidden') this.findHidden(to);
      this.openDoors();
      return this.events.emit('roomFound', { room: to });
    }
    if (room.kind === 'camp') return this.sitDown(to);
    this.queue = companyOf(this.id, room, this.rng);
    this.company = this.foesLeft = this.queue.length;
    this.arrival = isGreat(room) ? 1.9 : 0.35;
    this.hasCast = false;
    this.guarded = this.count('guard') > 0;
    this.openDoors();
    this.events.emit('roomEntered', { room: to, isThrone: this.isThrone });
  }

  /** Nobody comes here. All hearts are back, and the next trip can begin at this fire. */
  private sitDown(room: number): void {
    const { camps } = this.player.hunts;
    const { x, z } = this.plan.rooms[room]!.fittings.find(({ id }) => id === 'fire')!;
    const isNew = !camps.has(this.id);
    camps.add(this.id);
    this.done.add(room);
    this.hearts = this.mostHearts;
    this.openDoors();
    this.events.emit('campFound', { at: { x, z }, isNew });
  }

  // ---------- Casks ----------

  /** Somebody who does not find it is shown what to do. */
  private puzzle(dt: number): void {
    const { kind, walk, blooms, song, locks } = this.plan.rooms[this.room]!;
    if (kind !== 'puzzle' || this.hint || this.result) return;
    if (song ?? locks) {
      if (this.isLit.has(this.room) || (this.stuck += dt) < CASK.hint || !this.showNext()) return;
      return this.events.emit('puzzleHint', this.hint!);
    }
    if (blooms) {
      if (this.isLit.has(this.room) || (this.stuck += dt) < CASK.hint || !this.showLight()) return;
      return this.events.emit('puzzleHint', this.hint!);
    }
    const plates = this.casks.platesOf(this.room).filter((plate) => !plate.cask);
    if (!plates.length || (this.stuck += dt) < CASK.hint) return;
    const plate = plates.find((one) => !walk || standsOn(walk, one)) ?? plates[0]!;
    const far = (at: Vec2) => distance(at, plate);
    const [cask] = this.casks.loose(this.room).sort((a, b) => far(a) - far(b));
    if (!cask) return;
    const angle = headingTo(plate, cask);
    this.hint = {
      from: { x: cask.x + Math.sin(angle) * 1.5, z: cask.z + Math.cos(angle) * 1.5 },
      to: { x: plate.x, z: plate.z },
    };
    this.callGuide({ x: cask.x + Math.sin(angle + 0.9) * 2, z: cask.z + Math.cos(angle + 0.9) * 2 });
    this.events.emit('puzzleHint', this.hint);
  }
  private callGuide(at: Vec2): void {
    const { guide } = this;
    guide.place(at);
    guide.hidden = false;
    guide.look(this.hero.position);
    guide.perform('rise', { speed: 2 });
  }

  // ---------- Lights ----------

  /** Rooms whose flowers all had their light on this visit. */
  private readonly isLit = new Set<number>();
  private stepLights(dt: number): void {
    if (!this.lights.list.length || this.result) return;
    const { position } = this.hero;
    this.lights.step(
      position,
      this.plan.rooms.findIndex((room) => standsOn([room], position)),
      dt,
    );
  }
  /** The flower to walk up to next. */
  private nextLight(room: number): Vec2 | null {
    return this.lights.next(room, this.hero.position)?.bloom ?? null;
  }
  /** Rattle waves beside the flower that is next, until everything is done. */
  private showLight(): boolean {
    const bloom = this.nextLight(this.room);
    if (!bloom) return false;
    const { x, z } = this.hero.position;
    const { x: toX, z: toZ } = bloom;
    this.hint = { from: { x, z }, to: { x: toX, z: toZ } };
    const middle = middleOf(this.plan.rooms[this.room]!);
    const away = headingTo(middle, bloom);
    this.callGuide({ x: toX + Math.sin(away) * 1.3, z: toZ + Math.cos(away) * 1.3 });
    return true;
  }
  /** Rattle stands beside the bell or the lens that comes next. */
  private showNext(): boolean {
    const { room } = this;
    const { song } = this.plan.rooms[room]!;
    const at = (song ? this.bells : this.beams).next(room, this.hero.position);
    if (!at) return false;
    const { x, z } = at;
    this.hint = { from: { ...this.hero.position }, to: { x, z } };
    const away = headingTo(middleOf(this.plan.rooms[room]!), at);
    this.callGuide({ x: x + Math.sin(away) * 1.3, z: z + Math.cos(away) * 1.3 });
    return true;
  }
  /** Skeletons close to a bud that opens are blinded for a moment. */
  private budTurned({ x, z, lit }: Bloom): void {
    this.events.emit(lit ? 'budOpened' : 'budClosed', { at: { x, z } });
    if (!lit) return;
    for (const foe of this.foes) {
      if (!foe.inReach || foe.isBoss || distance(foe.body.position, { x, z }) > LIGHT.shines) continue;
      foe.interrupt();
      foe.wait = Math.max(foe.wait, LIGHT.dazzles);
    }
  }

  // ---------- Light that lenses lead ----------

  private stepBeams(dt: number): void {
    const { beams, hero } = this;
    if (!beams.lenses.length || this.result) return;
    const room = this.plan.rooms.findIndex((one) => standsOn([one], hero.position));
    if (room < 0) return;
    beams.step(room, dt);
    for (const foe of [...this.foes]) this.shineOn(foe, room, dt);
  }
  /** Light burns bones, and melts amber and large shields. */
  private shineOn(foe: Foe, room: number, dt: number): void {
    foe.burn = Math.max(0, foe.burn - dt);
    if (foe.burn || !foe.inReach || !this.beams.isOn(room, foe.body.position, 0.4 * foe.size)) return;
    foe.burn = BEAM.every;
    if (foe.captain?.hasCoat) {
      foe.captain.melt(foe);
      foe.body.stop();
      this.slowMotion = 0.1;
      return this.events.emit('coatMelted', { foe });
    }
    if (foe.shield) {
      foe.shield = false;
      foe.interrupt();
      foe.wait = Math.max(foe.wait, LIGHT.dazzles);
      return this.events.emit('shieldMelted', { foe });
    }
    foe.health -= this.power * BEAM.burns * (foe.isBoss ? 0.5 : 1);
    this.events.emit('foeBurns', { foe });
    if (foe.health <= 0) return this.kill(foe, this.weapon);
    if (!foe.isBoss && !foe.striking) foe.body.perform(foe.moves.hurt, { speed: 1.4 });
  }
  private lockTurned({ x, z, isLit }: Lock): void {
    this.events.emit('lockLit', { at: { x, z }, isLit });
    if (isLit) this.stuck = Math.max(0, this.stuck - CASK.hint / 5);
  }
  /** Lenses, locks, and amber in front of a door. */
  private keepOffBeams(at: Vec2, r: number): void {
    const { lenses, locks, seams } = this.beams;
    if (!lenses.length) return;
    pushOut(at, r, lenses);
    for (const { x, z } of locks) pushOut(at, r, [{ x, z, r: BEAM.lock }]);
    for (const { x, z, way, melted } of seams)
      if (way !== null && melted < 1) pushOut(at, r, [{ x, z, r: 1.3 }]);
  }
  /** The lens that a blow would turn now. */
  get lensInReach(): Lens | null {
    const { position, heading } = this.hero;
    return this.result ? null : this.beams.before(position, heading, this.room);
  }
  private strikeLens(): boolean {
    const lens = this.lensInReach;
    if (!lens) return false;
    const { hero } = this;
    hero.look(lens);
    this.events.emit('swung', { perfect: false });
    hero.perform('slash', { speed: 2.1, onImpact: () => this.turnLens(lens) });
    return true;
  }
  /** In a fight its light swings through the captain, or whoever is closest. */
  private turnLens(lens: Lens): void {
    if (lens.rest) return;
    const { position } = this.hero;
    const isFight = !lens.turns.length;
    const far = ({ body }: Foe) => distance(body.position, position);
    const [who] = this.foes
      .filter((foe) => foe.inReach)
      .sort((a, b) => Number(b.isBoss) - Number(a.isBoss) || far(a) - far(b));
    this.beams.turn(lens, who?.body.position ?? null);
    this.hasTurned = true;
    this.events.emit('lensTurned', { at: { x: lens.x, z: lens.z }, isFight });
    if (isFight) return;
    this.stuck = Math.max(0, this.stuck - 4);
    if (this.hint) this.showNext();
  }
  /** Rattle stays until the cask is where it belongs. */
  private wave(dt: number): void {
    const { guide, hero } = this;
    if (guide.hidden) return;
    if (!this.hint) {
      guide.stop();
      guide.hidden = true;
      return;
    }
    guide.begin();
    guide.look(hero.position);
    guide.move('idle');
    if (!guide.busy) guide.perform('wave', { speed: 1.3 });
    guide.step(dt);
  }
  /** All plates are down. The door opens, or for who knew that already there is a little more. */
  private solved(room: number): void {
    const isNew = !this.done.has(room);
    this.done.add(room);
    this.isLit.add(room);
    this.hint = null;
    const at =
      this.casks.platesOf(room)[0] ??
      this.lights.of(room).find(({ isGoal }) => isGoal) ??
      this.bells.songOf(room).at(-1) ??
      this.beams.locksOf(room)[0]!;
    const { coins, gems } = FOUND.puzzle;
    for (let i = 0; i < coins; i++) this.drop('coin', at, 2.5);
    for (let i = 0; i < (isNew ? gems : 1); i++) this.drop('gem', at, 2);
    this.openDoors();
    this.events.emit('puzzleSolved', { room, isNew });
  }
  private findHidden(room: number): void {
    const { x0, x1, z0, z1 } = this.plan.rooms[room]!;
    const at = { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
    const { coins, gems } = FOUND.hidden;
    for (let i = 0; i < coins; i++) this.drop('coin', at, 3);
    for (let i = 0; i < gems; i++) this.drop('gem', at, 2);
  }
  /** What a cask in this room may be meant for, besides plates. */
  private marksOf(room: number): Vec2[] {
    const cracks = this.plan.passages
      .filter(
        ({ from, isCracked, litBy, isDrowned, isSealed }, n) =>
          isCracked && !isDrowned && !isSealed && litBy === undefined && from === room && !this.broken.has(n),
      )
      .map(({ out }) => out);
    return [...cracks, ...this.foes.filter((foe) => foe.inReach).map((foe) => foe.body.position)];
  }
  /** A rolling cask throws everybody over. It only breaks on a captain. */
  private runOver(cask: Cask): boolean {
    for (const foe of [...this.foes]) {
      if (!foe.inReach || cask.struck.includes(foe)) continue;
      const { position } = foe.body;
      if (distance(position, cask) > CASK.radius + 0.45 * foe.size) continue;
      cask.struck.push(foe);
      if (foe.captain) {
        foe.captain.stun(foe, CASK.dizzy);
        this.events.emit('foeDizzy', { foe });
      }
      this.hit(foe, this.power * CASK.power, true, 'sword', cask);
      this.player.reach('bowled');
      if (foe.isBoss) return true;
    }
    return false;
  }
  private bump({ room }: Cask, at: Vec2): boolean {
    const n = this.plan.passages.findIndex(
      ({ isCracked, from, out }, i) =>
        isCracked && from === room && !this.broken.has(i) && distance(out, at) < 2.1,
    );
    if (n < 0) {
      this.events.emit('caskBumps', { at });
      return false;
    }
    this.broken.add(n);
    this.openDoors();
    const { x, z } = this.plan.passages[n]!.out;
    this.events.emit('wallBroken', { at: { x, z } });
    return true;
  }
  /** Rolls the cask in front of the hero. */
  private rollCask(): boolean {
    const { hero, casks } = this;
    const cask = casks.before(hero.position, hero.heading, this.room);
    if (!cask) return false;
    casks.roll(cask, hero.position);
    this.stuck = Math.max(0, this.stuck - 4);
    this.events.emit('caskRolls', { at: { x: cask.x, z: cask.z } });
    return true;
  }

  // ---------- Who waits there ----------

  /** A place in this room where someone can climb up, this far from the hero or from someone else. */
  private openSpot(least: number, most: number, from: Vec2 = this.hero.position): Vec2 {
    const { rng } = this;
    const at = { x: 0, z: 0 };
    for (let tries = 0; tries < 80; tries++) {
      const angle = rng.range(0, Math.PI * 2);
      const d = rng.range(least, most);
      at.x = from.x + Math.cos(angle) * d;
      at.z = from.z + Math.sin(angle) * d;
      if (
        standsOn(this.open, at, 1.2) &&
        this.solid.every((o) => distance(o, at) >= o.r + 0.8) &&
        this.bells.list.every((o) => distance(o, at) >= o.r + 0.8) &&
        this.beams.lenses.every((o) => distance(o, at) >= o.r + 0.8) &&
        !this.caskAt(at)
      )
        return at;
    }
    keepOn(this.open, at, 1.2);
    return at;
  }
  private spawn({ kind, gem, captain: id }: Newcomer, caller: Foe | null = null): void {
    const { rng, hero, danger } = this;
    const captain = id ? new Captain(id, rankOf(this.id)) : null;
    // In the vaults it put on what lay around.
    if (captain && this.plan.rooms[this.room]!.theme === 'scarab') captain.hasCoat = true;
    const info = kind === 'boss' ? captain!.info : FOES[kind];
    // In the lane they come from the other end, so there is time to roll something at them.
    const isLane = this.plan.rooms[this.room]!.theme === 'lane';
    const at = caller
      ? this.openSpot(1.8, 3.2, caller.body.position)
      : this.openSpot(captain ? 6 : isLane ? 10 : 7, captain ? 8 : isLane ? 16 : 12);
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
    this.done.add(room);
    this.celebration = 0.7;
    const { prize } = this.plan.rooms[room]!;
    const { position } = this.hero;
    if (prize === 'coins') for (let i = 0; i < FOUND.prize.coins; i++) this.drop('coin', position, 3);
    if (prize === 'hearts') this.drop('heart', position, 2);
    if (!this.isThrone && this.hearts < this.mostHearts) this.hearts += 1;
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
    if (this.isThrone) return;
    this.choice = this.boostsNow();
    this.events.emit('boostsOffered', { room });
  }
  takeBoost(id: BoostId): void {
    if (!this.choice?.includes(id)) return;
    this.choice = null;
    this.boosts.push(id);
    if (id === 'heal') this.hearts = Math.min(this.mostHearts, this.hearts + 3);
    this.events.emit('boostTaken', undefined);
    if (this.owed <= 0) return;
    this.owed -= 1;
    this.choice = this.boostsNow();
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
    if (this.strikeBell() || this.strikeLens()) return;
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
  /** The bell that a blow would ring now. It goes before everybody else, so looking at one is enough. */
  get bellInReach(): Bell | null {
    const { position, heading } = this.hero;
    return this.result ? null : this.bells.before(position, heading, this.room);
  }
  private strikeBell(): boolean {
    const bell = this.bellInReach;
    if (!bell) return false;
    const { hero } = this;
    hero.look(bell);
    this.events.emit('swung', { perfect: false });
    hero.perform('slash', { speed: 2.1, onImpact: () => this.sound(bell) });
    return true;
  }
  private sound(bell: Bell): void {
    const { bells, events } = this;
    const { room, x, z, sign } = bell;
    const stroke = bells.ring(bell);
    events.emit('bellRung', { at: { x, z }, room, stroke, sign, sung: bells.sungIn(room) });
    if (stroke === 'alarm') return this.stopAll();
    this.openDoors();
    if (stroke !== 'wrong') this.stuck = Math.max(0, this.stuck - CASK.hint / 5);
    if (stroke === 'done') this.solved(room);
    else if (this.hint) this.showNext();
  }
  /** Nobody can do anything for a moment but the hero, and nothing is left of copies. */
  private stopAll(): void {
    for (const foe of [...this.foes]) {
      if (!foe.ready || foe.dead) continue;
      if (foe.copyOf) this.fade(foe);
      else if (foe.captain) {
        foe.captain.stun(foe, BELL.stuns, true);
        foe.body.stop();
        this.events.emit('copiesGone', { foe });
      } else {
        foe.interrupt();
        foe.wait = Math.max(foe.wait, BELL.stops);
      }
    }
  }
  /** Whisper and its copies, all somewhere else than before. */
  private split(foe: Foe): void {
    const from = { ...foe.body.position };
    const { blink, copies } = CAPTAIN_MOVES.whisper;
    for (let i = 0; i < copies; i++) {
      const at = this.openSpot(blink - 2, blink + 1);
      const copy = new Foe({
        ...{ kind: 'boss', captain: new Captain(foe.captain!.id, foe.captain!.rank), gem: false, at },
        ...{ size: foe.size, speed: foe.speed, health: foe.fullHealth, copyOf: foe },
      });
      copy.health = foe.health;
      copy.ready = true;
      copy.body.place(at, headingTo(at, this.hero.position));
      this.foes.push(copy);
    }
    foe.body.place(this.openSpot(blink - 2, blink + 1));
    foe.body.look(this.hero.position);
    this.events.emit('foeBlinks', { foe, from });
    this.events.emit('copiesMade', { foe });
  }
  private fade(copy: Foe): void {
    const { x, z } = copy.body.position;
    this.foes.splice(this.foes.indexOf(copy), 1);
    this.events.emit('copyFades', { at: { x, z } });
  }
  /** A copy walks as the real one does, and its spells are only for show. */
  private mimic(foe: Foe, dt: number): void {
    const { body } = foe;
    if (body.busy) return;
    body.look(this.hero.position);
    const d = distance(body.position, this.hero.position);
    const { keeps } = CAPTAIN_MOVES.whisper;
    if (d > foe.captain!.info.from - 2) this.approach(foe, dt, 1);
    else if (d < keeps - 1.5) this.approach(foe, dt, -0.7);
    else body.move(foe.moves.idle);
  }
  /** With nobody in reach the blow is for what stands in front of the hero, whatever is in hand. */
  private strikeAtBarrel(): boolean {
    const { hero } = this;
    const far = (at: Vec2) => distance(at, hero.position);
    const cask = this.caskInReach;
    if (cask) {
      this.swingAt(cask);
      return true;
    }
    const [near] = this.solid
      .filter((fitting) => isBreakable(fitting) && far(fitting) < LOOT.reach)
      .sort((a, b) => far(a) - far(b));
    if (!near) return false;
    this.swingAt(near);
    return true;
  }
  /** The closest cask that a blow would roll. */
  private get caskInReach(): Cask | null {
    const { position } = this.hero;
    let best: Cask | null = null;
    let least: number = CASK.reach;
    for (const cask of this.casks.list) {
      const far = distance(cask, position);
      if (cask.gone || cask.plate || far >= least) continue;
      least = far;
      best = cask;
    }
    return best;
  }
  /** Between fights: where the cask beside the hero goes when they strike now, and what it would reach. */
  get aim(): { cask: Cask; heading: number; mark: Vec2 | null } | null {
    if (this.fighting || this.result) return null;
    const cask = this.caskInReach;
    return cask && !cask.speed ? { cask, ...this.casks.aim(cask, this.hero.position) } : null;
  }
  /** The hero stands in a puzzle that is not solved on this visit. */
  get puzzling(): boolean {
    return this.plan.rooms[this.room]!.kind === 'puzzle' && !this.result && !this.isLit.has(this.room);
  }
  private swingAt(at: Vec2): void {
    const { hero } = this;
    hero.look(at);
    this.events.emit('swung', { perfect: false });
    hero.perform('slash', {
      speed: 2.1,
      onImpact: () => {
        this.rollCask();
        this.smash(hero.position, LOOT.reach);
      },
    });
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
    return (
      !standsOn(this.everywhere, at) ||
      this.solid.some((o) => distance(o, at) < o.r) ||
      this.caskAt(at) !== null
    );
  }
  private caskAt(at: Vec2): Cask | null {
    return this.casks.list.find((cask) => !cask.gone && distance(cask, at) < CASK.radius) ?? null;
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
    this.rollCask();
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
  private hit(foe: Foe, power: number, perfect: boolean, weapon: WeaponId, from?: Vec2): void {
    if (foe.copyOf) return this.fade(foe);
    const { by } = WEAPONS[weapon];
    const weak = this.fears(foe, by);
    // Spells go right through a shield.
    const isCovered = foe.covers(from ?? this.hero.position);
    const blocked = (foe.guarded || isCovered) && !perfect && by !== 'magic';
    const damage =
      power *
      (weak ? WEAK_POWER : 1) *
      (blocked ? (isCovered ? BULWARK.lets : SHIELDED) : 1) *
      (foe.captain?.hasCoat ? COAT.lets : 1) *
      (foe.captain?.isOpen ? TUN.open : 1) *
      (!foe.isBoss && this.lights.shiningOn(foe.body.position) ? LIGHT.weakens : 1);
    foe.health -= damage;
    if (this.count('frost')) foe.cold = true;
    const push = foe.isBoss ? 1.5 : perfect ? 9 : blocked ? 2.5 : 5;
    this.pushBack(foe, by === 'melee' ? push : push * 0.6, from);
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
    if ((foe.kind === 'warrior' || foe.kind === 'bulwark') && foe.striking && !perfect) return;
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
    for (const other of [...this.foes]) {
      if (other.dead) continue;
      if (other.copyOf) {
        this.fade(other);
        continue;
      }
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
  private pushBack(foe: Foe, speed: number, from: Vec2 = this.hero.position): void {
    const angle = headingTo(from, foe.body.position);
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
    if (foe.copyOf) return this.mimic(foe, dt);
    if (foe.captain) return foe.captain.step(foe, this.field, dt);
    if (foe.kind !== 'boss') fight(foe, foe.kind, this.field, dt);
  }
  /** A step towards the hero, or backwards with a negative pace. From far away they hurry. */
  private approach(foe: Foe, dt: number, pace: number): void {
    const { body } = foe;
    const cold = Math.min(foe.cold ? BOOST_POWER.frost : 1, foe.chill ? CHILLED : 1);
    const speed = foe.speed * cold * pace;
    body.advance(
      speed *
        (this.driven ? DRUM.pace : 1) *
        dt *
        (distance(body.position, this.hero.position) > 7 ? 1.35 : 1),
    );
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
    if (foe.isBoss && !warning.inner) {
      this.smash(warning, warning.radius);
      for (const cask of this.casks.standing)
        if (distance(cask, warning) < warning.radius + 0.3) this.casks.break(cask);
      this.hitTun(foe, warning);
      // Its hammer swings a lens around as well, right at itself.
      for (const lens of this.beams.of(this.room))
        if (!lens.rest && distance(lens, warning) < warning.radius + lens.r) this.turnLens(lens);
    }
    this.events.emit('foeStrikes', { foe, blow: warning });
    if (warning.half) return this.shoot(warning);
    const hero = this.hero.position;
    const off = Math.abs(angleDelta(warning.heading, headingTo(warning, hero)));
    const d = distance(warning, hero);
    if (d < warning.radius + 0.15 && d >= warning.inner && off <= warning.spread) this.hurt();
  }

  /** The hammer goes through the wood of a great cask, and it takes a while to get it out again. */
  private hitTun(foe: Foe, blow: Warning): void {
    const tun = this.solid.find(
      ({ id, r, ...at }) => id === 'tun' && distance(at, blow) < blow.radius + r * 0.6,
    );
    if (!tun || foe.captain?.id !== 'grumm') return;
    this.solid.splice(this.solid.indexOf(tun), 1);
    foe.captain.stun(foe, TUN.dizzy, true);
    this.slowMotion = 0.12;
    this.player.reach('tun');
    this.events.emit('tunBroken', { at: { x: tun.x, z: tun.z } });
    this.events.emit('foeDizzy', { foe });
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
    pushOut(position, 0.4 * foe.size, this.lights.list);
    pushOut(position, 0.4 * foe.size, this.bells.list);
    this.keepOffBeams(position, 0.4 * foe.size);
    for (const { x, z } of this.casks.standing) pushOut(position, 0.4 * foe.size, [{ x, z, r: CASK.radius }]);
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
