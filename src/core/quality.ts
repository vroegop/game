import { clamp } from './math';

export interface QualityLimits {
  min: number;
  max: number;
}

/** A frame longer than this, in seconds, is a hitch: loading, or the game was in the background. */
const HITCH = 0.25;
/** So many of them in a row are no hitch. The device cannot keep up at all. */
const HITCHES_IN_A_ROW = 5;
const STEP = 0.25;
const SLOW = 50;
const GOOD = 57;
/** Good seconds before the picture gets sharper. */
const CLIMB = 5;
/** Seconds without trouble before something that failed is tried again. Every time it fails again takes twice as long. */
const FORGET = 120;

/**
 * Picks how much a device has to draw from measured frame times. When frames are late it first gives up a little
 * sharpness, then `light` leaves things out of the picture, and then it takes the rest of the sharpness. It climbs
 * back slowly, and goes back to what has failed only after a long time without trouble.
 */
export class AdaptiveQuality {
  readonly min: number;
  readonly max: number;
  /** The pixel ratio. */
  value: number;
  /** Whether to leave out what is nice to have. */
  light = false;
  private ceiling: number;
  private frames = 0;
  private time = 0;
  private goodSeconds = 0;
  private calmSeconds = 0;
  private patience = FORGET;
  private hitches = 0;

  constructor(limits: QualityLimits) {
    this.min = limits.min;
    this.max = limits.max;
    this.ceiling = limits.max;
    this.value = limits.max;
  }

  /** Feed every frame. Returns whether something changed. */
  sample(dt: number): boolean {
    // One hitch says nothing about the device.
    this.hitches = dt > HITCH ? this.hitches + 1 : 0;
    if (this.hitches >= HITCHES_IN_A_ROW) return this.giveUp();
    if (this.hitches > 0) return false;
    this.frames += 1;
    this.time += dt;
    if (this.time < 1) return false;
    const fps = this.frames / this.time;
    this.frames = this.time = 0;
    if (fps < SLOW) return this.drop();
    this.goodSeconds = fps > GOOD ? this.goodSeconds + 1 : 0;
    this.calmSeconds += 1;
    if (this.goodSeconds < CLIMB) return false;
    if (this.value < this.ceiling) {
      this.goodSeconds = 0;
      return this.set(Math.min(this.value + STEP, this.ceiling), this.light);
    }
    if (this.calmSeconds < this.patience || (this.ceiling === this.max && !this.light)) return false;
    // Long enough without trouble. What was given up last comes back first.
    this.patience *= 2;
    this.goodSeconds = this.calmSeconds = 0;
    if (this.ceiling === this.max) return this.set(this.value, false);
    this.ceiling = Math.min(this.max, this.ceiling + STEP);
    return this.set(this.ceiling, this.light);
  }

  private drop(): boolean {
    this.goodSeconds = this.calmSeconds = 0;
    // The first step of sharpness is hard to see. After that it helps more to draw less.
    if (this.value < this.max && !this.light) return this.set(this.value, true);
    this.ceiling = Math.max(this.min, this.value - STEP);
    return this.set(this.ceiling, this.light || this.max === this.min);
  }
  private giveUp(): boolean {
    this.hitches = this.frames = this.time = this.goodSeconds = this.calmSeconds = 0;
    this.ceiling = Math.max(this.min, this.value - STEP);
    return this.set(this.min, true);
  }
  private set(next: number, light: boolean): boolean {
    const value = clamp(next, this.min, this.max);
    if (value === this.value && light === this.light) return false;
    this.value = value;
    this.light = light;
    return true;
  }
}
