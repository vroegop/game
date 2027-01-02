import {
  ENERGY,
  FURNITURE,
  isIslet,
  MORNING,
  pieceInfo,
  ROCKS,
  SURPRISE,
  TROPHIES,
  type PieceId,
} from '../data';
import { distance, type Vec2 } from '../math';
import { awakeWith, dayWith } from '../rules/energy';
import { inRoom, type Room } from '../rules/grid';
import type { Body } from '../sim/body';
import type { HomeSim } from './home';
import type { Piece } from './pieces';
import { outerAt } from './sea';

/** Height of a mattress, and how far from the middle of the bed someone's feet are. */
const BED_HEIGHT = 0.42;
const TO_FOOT_END = 0.5;

/** Someone goes to bed, with the head on the pillow. */
export function lieDown(body: Body, bed: Vec2 & { turn: number }): void {
  const heading = (bed.turn * Math.PI) / 2;
  body.place(bed, heading);
  body.advance(TO_FOOT_END);
  body.place(body.position);
  body.lift = BED_HEIGHT;
  body.perform('lieDown', { speed: 2.4, onDone: () => body.move('lie') });
}

/** The hero in bed, or sitting by the fire. Nothing else can be done until it is over. */
export class Night {
  /** What the hero is doing. */
  now: 'bed' | 'fire' | null = null;
  /** The hour in which it started. */
  began = 0;
  private time = 0;
  /** Comfort a moment ago, for each house of the player. */
  private readonly known = new WeakMap<Piece, number>();
  private readonly home: HomeSim;

  constructor(home: HomeSim) {
    this.home = home;
  }

  private get length(): number {
    if (this.now !== 'bed') return ENERGY.restSeconds;
    return ENERGY.nightSeconds + (this.home.surprises.isStormy ? SURPRISE.stormNight : 0);
  }
  /** How much of the night has passed, 0 to 1. */
  get part(): number {
    return this.now ? Math.min(1, this.time / this.length) : 0;
  }

  /** The room with the player's bed. */
  get room(): Room | null | undefined {
    const { pieces, ownBed: bed } = this.home;
    return bed && pieces.rooms.find((r) => inRoom(r, bed));
  }
  /** Kinds of furniture in the player's own house. */
  get furniture(): PieceId[] {
    const { pieces } = this.home;
    const { room } = this;
    if (!room) return [];
    return FURNITURE.filter((id) => pieces.list.some((p) => p.id === id && inRoom(room, p)));
  }
  /** Trophies on the walls of that house. */
  get trophies(): PieceId[] {
    const { list } = this.home.pieces;
    const { room } = this;
    return TROPHIES.filter((id) => room && list.some((p) => p.id === id && inRoom(room, p)));
  }
  /** What one piece adds. A trophy of a stronger captain gives more. */
  comfortOf(id: PieceId): number {
    const { comfort = 0, wonFrom } = pieceInfo(id);
    return wonFrom ? this.home.player.hunts.rankOf(wonFrom) : comfort;
  }
  /** Furniture and trophies do nothing else, and every level makes the day longer. */
  get comfort(): number {
    return [...this.furniture, ...this.trophies].reduce((sum, id) => sum + this.comfortOf(id), 0);
  }
  /** Remembers how comfortable the house is. Returns the comfort when it changed, with the way it went. */
  noteComfort(): { comfort: number; up: boolean } | null {
    const bed = this.home.ownBed;
    if (!bed) return null;
    const { comfort } = this;
    const before = this.known.get(bed) ?? 0;
    this.known.set(bed, comfort);
    return comfort === before ? null : { comfort, up: comfort > before };
  }
  /** What a piece of furniture would add, or why it adds nothing: the house has one, or it is not in the house. */
  comfortAt(id: PieceId, at: Vec2): number | 'double' | 'outside' {
    const room = this.room;
    if (!room || !inRoom(room, at)) return 'outside';
    return this.furniture.includes(id) ? 'double' : this.comfortOf(id);
  }
  /** Seconds that the player works at full speed after a night. */
  get awake(): number {
    return awakeWith(this.comfort, this.home.player.energy.nights) + this.longer;
  }
  get fullDay(): number {
    return this.dayAfter(this.home.player.energy.nights);
  }
  private dayAfter(nights: number): number {
    return dayWith(this.comfort, nights) + this.longer;
  }
  /** Seconds that lights on the isle add, and amber. */
  private get longer(): number {
    const { greatFires, repairs, player } = this.home;
    return greatFires.longerDay + repairs.longerDay + player.items.bonus('day');
  }

  /** Whether the hero can go to bed here and now. Nobody sleeps beside a fire that is out. */
  get canSleep(): boolean {
    return this.atBed && !this.home.hearths.isCold;
  }
  /** Whether the hero stands at their bed at a time to sleep. */
  get atBed(): boolean {
    return this.besideBed && !this.home.player.energy.untilSleepy;
  }
  /** Whether the hero stands at their bed, at any time. */
  get besideBed(): boolean {
    const { ownBed: bed, isHoused, hero } = this.home;
    return !!bed && isHoused && distance(bed, hero.position) < 2.4;
  }
  get canRest(): boolean {
    const { energy } = this.home.player;
    // Without a bed being tired costs nothing, so there is nothing to win here.
    return energy.slows && this.home.kitchen.atFire && energy.needsRest;
  }

  sleep(): void {
    const { home } = this;
    const bed = home.ownBed!;
    this.began = home.player.energy.hour;
    home.surprises.nightFalls();
    this.begin('bed');
    home.player.energy.startNight(this.dayAfter(home.player.energy.nights + 1));
    lieDown(home.hero, bed);
    for (const helper of home.helpers) helper.sleep();
    for (const neighbor of home.folk.living) neighbor.sleep();
    home.events.emit('fellAsleep', undefined);
  }
  restByFire(): void {
    const { home } = this;
    const { hero } = home;
    this.begin('fire');
    home.player.energy.startRest();
    hero.look(home.kitchen.fire);
    hero.perform('sitDown', { onDone: () => hero.move('sit') });
    home.events.emit('satDown', undefined);
  }

  /** Returns false when the hero is awake. */
  step(dt: number): boolean {
    if (!this.now) return false;
    const before = this.part;
    this.time += dt;
    this.home.player.energy.resting(this.part);
    // Furnaces work through the whole night, which the player sees go by in seconds.
    const skips = this.now === 'bed' ? ENERGY.nightWork : ENERGY.restWork;
    this.home.works.pass(skips * (this.part - before));
    if (this.time >= this.length) this.wake();
    return true;
  }

  private begin(what: 'bed' | 'fire'): void {
    this.now = what;
    this.time = 0;
    this.home.events.emit('changed', undefined);
  }
  private wake(): void {
    const { home } = this;
    const { hero, player, events } = home;
    const { energy } = player;
    const slept = this.now === 'bed';
    this.now = null;
    hero.stop();
    hero.move('idle');
    if (!slept) {
      energy.endRest();
      hero.perform('sitUp', { speed: 1.3 });
      events.emit('changed', undefined);
      return;
    }
    energy.nights += 1;
    energy.full = this.fullDay;
    energy.endRest();
    energy.meals = [];
    player.fitBackpack();
    home.fishing.refill();
    hero.lift = 0;
    hero.place(home.freeSpot(hero.position), hero.heading);
    hero.perform('cheer', { speed: 1.2 });
    for (const helper of home.helpers) helper.wake();
    for (const neighbor of home.folk.living) neighbor.wake();
    const isle = outerAt(hero.position);
    const washedUp = isle && !isIslet(isle) ? home.drops.washAshore(isle) : this.washUp();
    const back = home.helpers.filter((helper) => helper.dawn()).map(({ id }) => id);
    player.reach('sleep');
    const tide = home.highTide();
    const ore = home.repairs.morningOre();
    home.restoreVeins();
    home.elders.dawn();
    home.powder.used = 0;
    const star = home.starFalls();
    const day = energy.nights + 1;
    const surprise = home.surprises.dawn();
    const watered = surprise?.id === 'storm' && home.fields.rain();
    home.wild.dawn();
    home.herds.dawn();
    home.catching.dawn();
    home.deer.dawn();
    const { born, passed } = home.livestock.dawn();
    const gifts = home.folk.dawn();
    events.emit('morning', {
      day,
      back,
      washedUp,
      comfort: this.comfort,
      tide,
      ore,
      star,
      surprise,
      gifts,
      born,
      passed,
      watered,
    });
    home.hearths.burnDown();
  }

  /** The river leaves driftwood, and nuggets of metals that the player can mine. */
  private washUp(): number {
    const { home } = this;
    const { gear, quests } = home.player;
    if (!quests.reached('chest')) return 0;
    const nuggets = (['ore', 'tin', 'iron'] as const).filter((kind) => gear.pick >= ROCKS[kind].tier);
    let n = 0;
    for (let i = 0; i < MORNING.driftwood; i++) n += home.drops.washUp('wood', MORNING.most);
    for (let i = 0; i < MORNING.nuggets; i++) n += home.drops.washUp(home.rng.pick(nuggets), MORNING.most);
    return n;
  }
}
