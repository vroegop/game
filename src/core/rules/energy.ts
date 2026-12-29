import { ENERGY } from '../data';
import { lerp } from '../math';

export interface EnergyState {
  /** Seconds of play left today. */
  left: number;
  /** Nights slept. */
  nights: number;
  /** Eaten since the last night. */
  meals: number;
}
export const newEnergy = (): EnergyState => ({ left: ENERGY.day, nights: 0, meals: 0 });

/** Where the light turns from day to dusk, and where it is night. Parts of a day, 0 to 1. */
const DUSK = 0.5;
const NIGHT = 0.8;

/** How awake the player is. The sky follows it: a fresh player has morning light. */
export class Energy {
  left: number;
  nights: number;
  meals: number;
  /** How far a rest is, 0 to 1, with the hour it began and how much energy it gives. */
  private rest: { part: number; from: number; to: number } | null = null;
  /** Length of a day, which depends on the furniture. */
  full: number = ENERGY.day;

  constructor(from: EnergyState = newEnergy()) {
    this.left = from.left;
    this.nights = from.nights;
    this.meals = from.meals;
  }
  save(): EnergyState {
    return { left: this.left, nights: this.nights, meals: this.meals };
  }

  use(dt: number): void {
    this.left = Math.max(0, this.left - dt);
  }
  /** A meal can take the player past a full day. */
  eat(seconds: number): void {
    this.left += seconds;
    this.meals += 1;
  }
  /** 0 is wide awake. Goes up one by one while the player gets tired. */
  get stage(): number {
    return this.left >= ENERGY.tired
      ? 0
      : ENERGY.steps - Math.floor((this.left / ENERGY.tired) * ENERGY.steps);
  }
  /** How fast the player works: 1, or less when tired. */
  get pace(): number {
    return lerp(1, ENERGY.tiredPace, this.stage / ENERGY.steps);
  }
  /** Seconds until work slows down. */
  get untilTired(): number {
    return Math.max(0, this.left - ENERGY.tired);
  }
  get exhausted(): boolean {
    return this.left <= 0;
  }

  /** Energy at the end of a rest by the fire. */
  get fireGives(): number {
    return this.full * ENERGY.fire;
  }
  startRest(to: number): void {
    this.rest = { part: 0, from: this.hourAt(this.left), to };
  }
  /** `part` is how much of the rest has passed. */
  resting(part: number): void {
    if (this.rest) this.rest.part = part;
  }
  endRest(): void {
    if (this.rest) this.left = this.rest.to;
    this.rest = null;
  }

  /** The time of day, 0 to 1. While someone rests, it runs through the night to the next day. */
  get hour(): number {
    if (!this.rest) return this.hourAt(this.left);
    const { part, from, to } = this.rest;
    const k = part * part * (3 - 2 * part);
    return lerp(from, 1 + this.hourAt(to), k) % 1;
  }
  private hourAt(left: number): number {
    const { tired } = ENERGY;
    if (left < tired) return lerp(NIGHT, DUSK, left / tired);
    return DUSK * (1 - Math.min(1, (left - tired) / (this.full - tired)));
  }
}
