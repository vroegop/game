import { GREAT_FIRE, total, XP, type FireStep, type GoodId, type Goods } from '../data';
import { distance, type Vec2 } from '../math';
import type { Round } from '../rules/near';
import type { HomeSim, Offer } from './home';
import { OLD_HOMESTEAD } from './island';

export interface GreatFireState extends Vec2 {
  /** Steps that are done. */
  step: number;
  /** What this step still needs. */
  left: Goods;
  /** Blows that this step still takes. */
  blows: number;
}

/** From the middle of the fire to the notice board. The camera sees its front. */
export const BOARD: Vec2 = { x: -3.1, z: 2.9 };
/** Benches around the fire, as headings from its middle, and where people sit in front of them. */
export const BENCHES = [-1.7, -2.75, 2.45] as const;
export const TO_BENCH = 3.75;
const TO_SEAT = 3;
/** Steps after which the benches stand. */
export const BENCHES_FROM = 3;
/** Trees may stand this much closer than what the player builds. */
const CLOSE = 0.8;
const FEED_EVERY = 0.1;
/** After a step the player gets a moment to look at it. */
const ADMIRE = 1.8;
/** How much of the sea around the isle clears up too. */
const OFFSHORE = 26;

const goodsOf = (step?: FireStep): Goods => (step && 'bring' in step ? { ...step.bring } : {});
const blowsOf = (step?: FireStep): number => (step && 'blows' in step ? step.blows : 0);

/** The heart of the old village: a cold ruin that the player rebuilds and lights again, together with the neighbours. */
export class GreatFire implements Vec2 {
  readonly x: number;
  readonly z: number;
  /** Steps that are done. */
  step: number;
  left: Goods;
  blows: number;
  /** The hero works on it with the button. */
  working = false;
  /** Goes up with every step. */
  version = 0;
  private cooldown = 0;
  /** The player heard that more people are needed for this step. */
  private told = -1;
  private readonly home: HomeSim;

  constructor(home: HomeSim, state: GreatFireState | null) {
    this.home = home;
    const { x, z } = state ?? this.chooseSpot();
    this.x = x;
    this.z = z;
    const [first] = GREAT_FIRE.steps;
    this.step = state?.step ?? 0;
    this.left = state ? { ...state.left } : goodsOf(first);
    this.blows = state?.blows ?? blowsOf(first);
  }
  save(): GreatFireState {
    const { x, z, step, left, blows } = this;
    return { x, z, step, left: { ...left }, blows };
  }
  /** Homes from before the fire keep everything that stands there. */
  private chooseSpot(): Vec2 {
    const { pieces, plants, plan } = this.home;
    const { spots, clear } = GREAT_FIRE;
    const isFree = (at: Vec2) =>
      pieces.list.every((p) => distance(p, at) > clear + 1) &&
      plants.near.around(at, clear - CLOSE).length === 0 &&
      (!plan.at || distance(plan.at, at) > clear + 3);
    return spots.find(isFree) ?? spots[0]!;
  }

  // ---------- What it is ----------

  get now(): FireStep | undefined {
    return GREAT_FIRE.steps[this.step];
  }
  get isLit(): boolean {
    return this.step >= GREAT_FIRE.steps.length;
  }
  /** Everything is there, and somebody only has to light it. */
  get isReady(): boolean {
    return this.step === GREAT_FIRE.steps.length - 1;
  }
  /** Whether the player knows what it is. Before that it is only a ruin. */
  get isOpen(): boolean {
    return this.home.player.quests.did(GREAT_FIRE.opens);
  }
  get hasBoard(): boolean {
    return this.step >= GREAT_FIRE.board;
  }
  get board(): Vec2 {
    return { x: this.x + BOARD.x, z: this.z + BOARD.z };
  }
  get benches(): readonly (Vec2 & { heading: number })[] {
    if (this.step < BENCHES_FROM) return [];
    return BENCHES.map((heading) => ({ ...this.around(heading, TO_BENCH), heading }));
  }
  /** A place to sit in the evening. */
  seat(i: number): Vec2 {
    return this.around(BENCHES[i % BENCHES.length]!, TO_SEAT);
  }
  private around(heading: number, away: number): Vec2 {
    return { x: this.x + Math.sin(heading) * away, z: this.z + Math.cos(heading) * away };
  }
  /** What stands in the way. */
  get obstacles(): Round[] {
    return [
      { x: this.x, z: this.z, r: GREAT_FIRE.radius },
      ...(this.hasBoard ? [{ ...this.board, r: 0.55 }] : []),
      ...this.benches.map(({ x, z }) => ({ x, z, r: 0.5 })),
    ];
  }
  /** Nobody builds here. */
  covers(at: Vec2): boolean {
    return distance(this, at) < GREAT_FIRE.clear;
  }
  /** Neighbours who still have to come before this step can be finished. */
  get folkNeeded(): number {
    return Math.max(0, (this.now?.folk ?? 0) - this.home.folk.living.length);
  }
  /** How much of what this step takes is there, 0 to 1. */
  get part(): number {
    const all = total(goodsOf(this.now));
    return all ? 1 - total(this.left) / all : 0;
  }
  /** Whether it takes material. In the first chapters it waits for the neighbours, so it never asks in between. */
  get asks(): boolean {
    return this.isOpen && (!this.folkNeeded || this.home.player.quests.chapter === null);
  }
  get longerDay(): number {
    return this.isLit ? GREAT_FIRE.longerDay : 0;
  }
  /** Whether the hero stands beside it, close enough to work on it. */
  get isNear(): boolean {
    return distance(this, this.home.hero.position) < GREAT_FIRE.radius + GREAT_FIRE.reach;
  }

  // ---------- Rebuilding it ----------

  /** Material flies over while the hero stands beside it, and a step is finished when they can see it. */
  update(dt: number): void {
    this.cooldown -= dt;
    if (this.cooldown > 0 || !this.asks || !this.now || !('bring' in this.now)) return;
    const { home } = this;
    if (this.isNear && total(this.left)) {
      const good = home.give(this.left, this.edge, 0.9);
      if (!good) return;
      this.cooldown = FEED_EVERY;
      return this.fed(good);
    }
    if (total(this.left)) return;
    if (distance(this, home.hero.position) > GREAT_FIRE.sees) return;
    if (!this.folkNeeded) return this.finishStep(0.3);
    if (this.told === this.step || !this.isNear) return;
    this.told = this.step;
    home.events.emit('fireWaits', { folk: this.folkNeeded });
  }
  private fed(good: GoodId): void {
    this.home.after(0.32, () => this.home.events.emit('fireFed', { good }));
    if (!total(this.left)) this.cooldown = 0.5;
  }
  /** The side that the hero stands on. */
  private get edge(): Vec2 {
    const { x, z } = this.home.hero.position;
    const d = distance(this, this.home.hero.position) || 1;
    const k = (GREAT_FIRE.radius - 0.3) / d;
    return { x: this.x + (x - this.x) * k, z: this.z + (z - this.z) * k };
  }

  get offer(): Offer | null {
    const { now } = this;
    if (!now || !('blows' in now) || !this.isOpen || !this.isNear || this.working) return null;
    return { id: 'repair', label: now.label, ready: true, run: () => this.work() };
  }
  /** Blow after blow, until the step is done or the player walks away. */
  private work(): void {
    const { home, now } = this;
    if (!now || !('blows' in now)) return;
    this.working = true;
    home.holdFor(now.move);
    home.hero.look(this);
    const { edge: at } = this;
    home.hero.perform(now.move, {
      speed: home.player.speed('mining') * (now.move === 'use' ? 0.8 : 1.7),
      onImpact: () => {
        this.blows -= 1;
        home.events.emit('fireBlow', { at, move: now.move });
        if (this.blows <= 0) this.finishStep(0.1);
      },
      onDone: () => {
        if (this.blows > 0 && this.working) return this.work();
        this.stop();
      },
    });
  }
  stop(): void {
    this.working = false;
  }

  private finishStep(delay: number): void {
    const { home } = this;
    const { steps } = GREAT_FIRE;
    this.step += 1;
    this.left = goodsOf(this.now);
    this.blows = blowsOf(this.now);
    this.version += 1;
    this.cooldown = ADMIRE;
    const { step, isLit } = this;
    if (isLit) {
      home.explorer.revealWhere((x, z) => OLD_HOMESTEAD.inland(x, z) > -OFFSHORE);
      home.player.energy.stretch(home.night.fullDay);
    }
    home.after(delay, () => {
      home.events.emit('fireStep', { step, of: steps.length });
      home.player.gain('building', isLit ? XP.repair : XP.repairStep);
      home.player.reach('fire', step);
      if (isLit) home.events.emit('fireLit', undefined);
      home.folk.fireChanged();
    });
  }
}
