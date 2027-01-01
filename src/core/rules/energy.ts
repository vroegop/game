import { ENERGY, MEAL_SPEED, mealInfo, MEALS, PERKS, type MealId, type PerkId } from '../data';
import { lerp } from '../math';

export interface EnergyState {
  /** Seconds of play left today, with the last ones in which the player is tired. */
  left: number;
  /** Nights slept. */
  nights: number;
  /** Eaten since the last night. */
  meals: MealId[];
  /** Short rests since the last night. */
  rests: number;
}
/** How long the player works at full speed with this much comfort, after this many nights. */
export const awakeWith = (comfort: number, nights = Infinity) =>
  ENERGY.awake + comfort * ENERGY.perComfort + (ENERGY.newcomer[nights] ?? 0);
/** The whole day, with the dusk in which work slows down. */
export const dayWith = (comfort: number, nights?: number) => awakeWith(comfort, nights) + ENERGY.tired;
export const newEnergy = (): EnergyState => ({ left: dayWith(0, 0), nights: 0, meals: [], rests: 0 });

/** How much faster work goes with meals that add up to this, and how much more wood and ore it gives. */
export const mealGives = (boost: number) => ({
  faster: Math.min(MEAL_SPEED, boost),
  more: Math.max(0, boost - MEAL_SPEED),
});

/** Where the light turns from day to dusk, and where it is night. Parts of a day, 0 to 1. */
const DUSK = 0.5;
const NIGHT = 0.8;
/** Without a bed there is no night to sleep through, so the sun stays low. */
const LONG_DUSK = 0.62;

/** How awake the player is. The sky follows it: a fresh player has morning light. */
export class Energy {
  left: number;
  nights: number;
  meals: MealId[];
  rests: number;
  /** Length of a day, which depends on the comfort of the house. */
  full: number;
  /** Whether being tired slows the player down. It starts with their first bed. */
  slows = false;
  /** Whether a spirit lantern shines on the work, so being tired slows it down less. */
  lit = false;
  /** How far a rest is, 0 to 1, with the hour it began and how much energy it gives. */
  private rest: { part: number; from: number; to: number; isNight: boolean } | null = null;

  constructor(from: EnergyState = newEnergy()) {
    this.left = from.left;
    this.nights = from.nights;
    this.meals = [...from.meals];
    this.rests = from.rests;
    this.full = Math.max(dayWith(0, from.nights), from.left);
  }
  save(): EnergyState {
    return { left: this.left, nights: this.nights, meals: [...this.meals], rests: this.rests };
  }

  use(dt: number): void {
    this.left = Math.max(0, this.left - dt);
  }
  /** The first bed is ready: the player gets the time to lie down in it before work slows down. */
  firstBed(): void {
    this.slows = true;
    this.left = Math.max(this.left, ENERGY.tired);
  }
  /** More comfort makes this day longer too. Less only counts from the next day, or moving a chair would give time. */
  stretch(full: number): void {
    if (full <= this.full) return;
    this.left += full - this.full;
    this.full = full;
  }
  eat(meal: MealId): void {
    this.meals.push(meal);
  }
  /** What the meals of today add up to: faster work first, and more wood and ore with the rest. */
  get boost(): number {
    return this.meals.reduce((sum, meal) => sum + MEALS[meal].boost, 0);
  }

  /** What to multiply wood and ore with because of the meals of today. */
  get extra(): number {
    return 1 + mealGives(this.boost).more;
  }

  /** Whether something the player ate today does this. */
  has(perk: PerkId): boolean {
    return this.meals.some((meal) => mealInfo(meal).perk === perk);
  }
  /** What to multiply something with because of a meal: 1 without it. */
  perk(perk: Exclude<PerkId, 'heart' | 'pack'>): number {
    return this.has(perk) ? PERKS[perk].power : 1;
  }

  /** 0 is wide awake. Goes up one by one while the player gets tired. */
  get stage(): number {
    return this.left >= ENERGY.tired
      ? 0
      : ENERGY.steps - Math.floor((this.left / ENERGY.tired) * ENERGY.steps);
  }
  /** How fast the player works: less when tired, and more after a meal. */
  get pace(): number {
    const slowest = this.lit ? ENERGY.litPace : ENERGY.tiredPace;
    const tired = this.slows ? lerp(1, slowest, this.stage / ENERGY.steps) : 1;
    return tired * (1 + mealGives(this.boost).faster);
  }
  /** Seconds until the player is tired. */
  get untilTired(): number {
    return Math.max(0, this.left - ENERGY.tired);
  }

  /** Seconds until a fresh player is tired. */
  private get awake(): number {
    return this.full - ENERGY.tired;
  }
  /** Seconds that the player has to stay up before they can sleep. The first night can start right away. */
  get untilSleepy(): number {
    return this.nights ? Math.max(0, this.untilTired - this.awake * ENERGY.sleepFrom) : 0;
  }
  get restsLeft(): number {
    return Math.max(0, ENERGY.shortRests - this.rests);
  }
  /** Seconds that one short rest gives back. */
  get restGives(): number {
    return this.awake * ENERGY.restGives;
  }
  /** Whether a short rest gives back all that it can, so nobody wastes one. */
  get needsRest(): boolean {
    return this.restsLeft > 0 && this.untilTired + this.restGives <= this.awake;
  }

  /** A night, after which this much energy is left. */
  startNight(to: number): void {
    this.rest = { part: 0, from: this.hourAt(this.left), to, isNight: true };
  }
  /** A short rest. Who is tired already gets the same time at full speed as everybody else. */
  startRest(): void {
    const to = Math.min(this.full, ENERGY.tired + this.untilTired + this.restGives);
    this.rest = { part: 0, from: this.hourAt(this.left), to, isNight: false };
  }
  /** `part` is how much of the rest has passed. */
  resting(part: number): void {
    if (this.rest) this.rest.part = part;
  }
  endRest(): void {
    if (this.rest) {
      this.left = this.rest.to;
      this.rests = this.rest.isNight ? 0 : this.rests + 1;
    }
    this.rest = null;
  }

  /** The time of day, 0 to 1. A night runs on to the next day, and after a short rest the sun is higher again. */
  get hour(): number {
    if (!this.rest) return this.hourAt(this.left);
    const { part, from, to, isNight } = this.rest;
    const k = part * part * (3 - 2 * part);
    return lerp(from, this.hourAt(to) + (isNight ? 1 : 0), k) % 1;
  }
  private hourAt(left: number): number {
    const { tired } = ENERGY;
    if (left < tired) return lerp(this.slows ? NIGHT : LONG_DUSK, DUSK, left / tired);
    return DUSK * (1 - Math.min(1, (left - tired) / (this.full - tired)));
  }
}
