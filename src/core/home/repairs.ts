import {
  SWING,
  entries,
  GIFTS,
  LANDMARK_IDS,
  REPAIR_REACH,
  repairInfo,
  total,
  XP,
  type GoodId,
  type Goods,
  type LandmarkId,
  type RepairStep,
} from '../data';
import { distance, type Vec2 } from '../math';
import type { Round } from '../rules/near';
import type { HomeSim, Offer } from './home';
import { footprint, LANDMARK_SPOTS } from './layout';

/** How far the repair of one landmark is. */
export interface RepairState {
  /** Steps that are done. */
  step: number;
  /** What this step still needs. */
  left: Goods;
  /** Blows that this step still takes. */
  blows: number;
}
export type RepairsState = Partial<Record<LandmarkId, RepairState>>;

interface Repair extends RepairState {
  readonly id: LandmarkId;
  readonly edge: readonly Round[];
}

const goodsOf = (step?: RepairStep): Goods => (step && 'bring' in step ? { ...step.bring } : {});
const blowsOf = (step?: RepairStep): number => (step && 'blows' in step ? step.blows : 0);
/** Seconds between two pieces that fly to a landmark. */
const FEED_EVERY = 0.12;

/**
 * Landmarks are ruins that the player brings back to life, step by step, with helpers who build with the material.
 * Every one gives something back.
 */
export class Repairs {
  /** Goes up with every step that is done. */
  version = 0;
  /** What the hero works on with the button. */
  working: LandmarkId | null = null;
  private readonly all: Record<LandmarkId, Repair>;
  private cooldown = 0;
  private readonly home: HomeSim;

  constructor(home: HomeSim, state: RepairsState) {
    this.home = home;
    const load = (id: LandmarkId): Repair => {
      const [first] = repairInfo(id).steps;
      const { step, left, blows } = state[id] ?? { step: 0, left: goodsOf(first), blows: blowsOf(first) };
      const { x, z, turn } = LANDMARK_SPOTS[id];
      return { id, step, left: { ...left }, blows, edge: footprint({ id, x, z, turn, size: 1 }) };
    };
    this.all = Object.fromEntries(LANDMARK_IDS.map((id) => [id, load(id)])) as Record<LandmarkId, Repair>;
  }
  /** Only what the player began. */
  save(): RepairsState {
    return Object.fromEntries(
      LANDMARK_IDS.filter((id) => this.isBegun(id)).map((id) => {
        const { step, left, blows } = this.all[id];
        return [id, { step, left: { ...left }, blows }];
      }),
    );
  }
  private isBegun(id: LandmarkId): boolean {
    const { step, left, blows } = this.all[id];
    const [first] = repairInfo(id).steps;
    return step > 0 || blows < blowsOf(first) || total(left) < total(goodsOf(first));
  }

  stepOf(id: LandmarkId): number {
    return this.all[id].step;
  }
  isDone(id: LandmarkId): boolean {
    return this.all[id].step >= repairInfo(id).steps.length;
  }
  /** What the current step still needs. Empty when there is something to do instead. */
  needs(id: LandmarkId): Goods {
    return this.all[id].left;
  }
  get done(): number {
    return LANDMARK_IDS.filter((id) => this.isDone(id)).length;
  }
  /** Repairs begin once the landmark was found and the first day is over. */
  isOpen(id: LandmarkId): boolean {
    return !this.isDone(id) && this.home.explorer.found.includes(id) && !this.home.player.quests.firstDay;
  }
  /** The ruin that the hero stands next to. */
  get near(): LandmarkId | null {
    const { position } = this.home.hero;
    const isNear = (id: LandmarkId) =>
      this.all[id].edge.some((e) => distance(e, position) < e.r + REPAIR_REACH);
    return LANDMARK_IDS.find((id) => this.isOpen(id) && isNear(id)) ?? null;
  }

  /** Whether the hero stands next to a landmark, repaired or not. */
  isBeside(id: LandmarkId): boolean {
    const { position } = this.home.hero;
    return this.all[id].edge.some((e) => distance(e, position) < e.r + REPAIR_REACH);
  }

  // ---------- What landmarks give ----------

  get longerDay(): number {
    return this.isDone('lighthouse') ? GIFTS.longerDay : 0;
  }
  get moreMeals(): number {
    return this.isDone('mill') ? GIFTS.meals : 0;
  }
  get growth(): number {
    return this.isDone('oak') ? GIFTS.growth : 1;
  }
  get hull(): number {
    return this.isDone('wreck') ? GIFTS.hull : 1;
  }
  /** What the mine sent in the night, as far as there is room. */
  morningOre(): number {
    if (!this.isDone('mine')) return 0;
    let sent = 0;
    for (const [good, n] of entries(GIFTS.ore))
      for (let i = 0; i < n; i++) if (this.home.player.stock.receive(good, 'home')) sent += 1;
    return sent;
  }

  /** The first ore rolls out right away, so the player sees what the mine is good for. */
  private firstOre(): void {
    for (const [good, n] of entries(GIFTS.ore)) this.home.scatter(good, n, this.home.hero.position);
  }

  // ---------- Repairing ----------

  /** Material flies to the ruin that the hero stands next to, a piece at a time. */
  step(dt: number): void {
    this.cooldown -= dt;
    if (this.cooldown > 0) return;
    const id = this.near;
    if (!id) return;
    const repair = this.all[id];
    const good = this.home.give(repair.left, this.edgeOf(id), 1);
    if (!good) return;
    this.cooldown = FEED_EVERY;
    this.fed(repair, good);
  }
  private fed(repair: Repair, good: GoodId): void {
    const { id } = repair;
    this.home.after(0.32, () => this.home.events.emit('repairFed', { id, good }));
    if (total(repair.left)) return;
    // A helper takes it from here.
    this.home.crew.begin(id);
  }
  /** The side of a landmark that the hero stands on. */
  edgeOf(id: LandmarkId, from: Vec2 = this.home.hero.position): Vec2 {
    const { edge } = this.all[id];
    const gap = (e: Round) => distance(e, from) - e.r;
    const { x, z, r } = edge.reduce((a, b) => (gap(b) < gap(a) ? b : a));
    const d = Math.hypot(from.x - x, from.z - z) || 1;
    return { x: x + ((from.x - x) / d) * r, z: z + ((from.z - z) / d) * r };
  }

  get offer(): Offer | null {
    const id = this.near;
    if (!id || this.working) return null;
    const step = repairInfo(id).steps[this.all[id].step];
    if (!step || !('blows' in step)) return null;
    return { id: 'repair', label: step.label, ready: true, run: () => this.work(id) };
  }
  /** Blow after blow, until the step is done or the player walks away. */
  private work(id: LandmarkId): void {
    const { hero, events, player } = this.home;
    const repair = this.all[id];
    const step = repairInfo(id).steps[repair.step];
    if (!step || !('blows' in step)) return;
    this.working = id;
    const at = this.edgeOf(id);
    this.home.holdFor(step.move);
    hero.look(at);
    const skill = step.move === 'mine' ? 'mining' : step.move === 'chop' ? 'woodcutting' : 'building';
    hero.perform(step.move, {
      speed: player.speed(skill) * (step.move === 'use' ? 1 : SWING[step.move]),
      onImpact: () => {
        repair.blows -= 1;
        events.emit('repairBlow', { id, at, move: step.move });
        if (repair.blows <= 0) this.finishStep(repair, 0.1);
      },
      onDone: () => {
        if (repair.blows > 0 && this.working === id) return this.work(id);
        this.stop();
      },
    });
  }
  stop(): void {
    this.working = null;
  }

  /** A helper is done with the material that the player brought. */
  built(id: LandmarkId): void {
    this.finishStep(this.all[id], 0);
  }
  /** Without a delay it is reported right away, also when nobody listens yet. */
  private finishStep(repair: Repair, delay: number): void {
    const { id } = repair;
    const { home } = this;
    const { steps } = repairInfo(id);
    repair.step += 1;
    const next = steps[repair.step];
    repair.left = goodsOf(next);
    repair.blows = blowsOf(next);
    this.version += 1;
    const { step } = repair;
    const isDone = !next;
    if (isDone && id === 'lighthouse') home.explorer.reveal(LANDMARK_SPOTS.lighthouse, GIFTS.light);
    const report = () => {
      home.events.emit('repairStep', { id, step, of: steps.length });
      home.player.gain('building', isDone ? XP.repair : XP.repairStep);
      home.player.reach(`mend:${id}`, step);
      if (!isDone) return;
      if (id === 'mine') this.firstOre();
      home.events.emit('repaired', { id, count: this.done });
      home.player.reach('repaired', this.done);
    };
    if (delay) home.after(delay, report);
    else report();
  }
}
