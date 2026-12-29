import { clamp } from './math';

export interface QualityLimits {
  min: number;
  max: number;
}

/**
 * Picks the render resolution from measured frame times. It drops quickly when frames are late
 * and climbs back slowly, and it stops climbing to a level that has already failed.
 */
export class AdaptiveResolution {
  readonly min: number;
  readonly max: number;
  value: number;
  private ceiling: number;
  private frames = 0;
  private time = 0;
  private goodWindows = 0;

  constructor(limits: QualityLimits) {
    this.min = limits.min;
    this.max = limits.max;
    this.ceiling = limits.max;
    this.value = limits.max;
  }

  /** Feed every frame. Returns the new pixel ratio when it changes. */
  sample(dt: number): number | undefined {
    // Loading hitches and background pauses say nothing about the GPU.
    if (dt > 0.25) return undefined;
    this.frames += 1;
    this.time += dt;
    if (this.time < 1) return undefined;
    const fps = this.frames / this.time;
    this.frames = 0;
    this.time = 0;

    if (fps < 50) {
      this.goodWindows = 0;
      this.ceiling = Math.max(this.min, this.value - 0.25);
      return this.set(this.value - 0.25);
    }
    this.goodWindows = fps > 57 ? this.goodWindows + 1 : 0;
    if (this.goodWindows >= 5) {
      this.goodWindows = 0;
      return this.set(Math.min(this.value + 0.25, this.ceiling));
    }
    return undefined;
  }

  private set(next: number): number | undefined {
    const value = clamp(next, this.min, this.max);
    if (value === this.value) return undefined;
    this.value = value;
    return value;
  }
}
