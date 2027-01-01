export interface QualityLimits {
  min: number;
  max: number;
}

/** A frame longer than this, in seconds, is a hitch: loading, or the game was in the background. */
const HITCH = 0.25;
/** So many of them in a row are no hitch. The device cannot keep up at all. */
const HITCHES_IN_A_ROW = 5;
const STEP = 0.25;
/** Fewer frames a second than this are too few. */
const SLOW = 50;
/** Seconds without trouble before a better picture is tried. Every time that fails takes twice as long, up to the most. */
const WAIT = { least: 4, most: 64 };
/** Seconds that a better picture has to hold. Trouble after that is something new, such as a crowd that came into view. */
const PROVEN = 8;

interface Look {
  /** The pixel ratio. */
  value: number;
  /** Whether to leave out what is nice to have. */
  light: boolean;
}

/**
 * Picks how much a device has to draw from measured frame times. When frames are late it first gives up a little
 * sharpness, then `light` leaves things out of the picture, and then it takes the rest of the sharpness. It goes back
 * the same way: a slow moment is over in seconds, and only what keeps failing is tried less and less often.
 */
export class AdaptiveQuality {
  readonly min: number;
  readonly max: number;
  /** From the best picture to the fastest one. */
  private readonly looks: readonly Look[];
  private at = 0;
  private frames = 0;
  private time = 0;
  /** Seconds since the last trouble or change. */
  private calm = 0;
  private wait = WAIT.least;
  /** A better picture that has not proven itself yet. */
  private onTrial = false;
  /** The second in which a picture changes is always slow. */
  private settling = false;
  private hitches = 0;

  constructor({ min, max }: QualityLimits) {
    this.min = min;
    this.max = max;
    const looks: Look[] = [{ value: max, light: false }];
    const second = Math.max(min, max - STEP);
    if (second < max) looks.push({ value: second, light: false });
    for (let value = second; ; value = Math.max(min, value - STEP)) {
      looks.push({ value, light: true });
      if (value <= min) break;
    }
    this.looks = looks;
  }
  /** The pixel ratio. */
  get value(): number {
    return this.looks[this.at]!.value;
  }
  /** Whether to leave out what is nice to have. */
  get light(): boolean {
    return this.looks[this.at]!.light;
  }

  /** Feed every frame. Returns whether something changed. */
  sample(dt: number): boolean {
    // One hitch says nothing about the device.
    this.hitches = dt > HITCH ? this.hitches + 1 : 0;
    if (this.hitches >= HITCHES_IN_A_ROW) {
      this.hitches = 0;
      return this.fail(this.looks.length - 1);
    }
    if (this.hitches > 0) return false;
    this.frames += 1;
    this.time += dt;
    if (this.time < 1) return false;
    const fps = this.frames / this.time;
    this.frames = this.time = 0;
    if (this.settling) {
      this.settling = false;
      return false;
    }
    if (fps < SLOW) return this.fail(this.at + 1);
    this.calm += 1;
    if (this.onTrial && this.calm >= PROVEN) {
      this.onTrial = false;
      this.wait = Math.max(WAIT.least, this.wait / 2);
    }
    if (this.onTrial || !this.at || this.calm < this.wait) return false;
    this.onTrial = true;
    return this.go(this.at - 1);
  }

  private fail(to: number): boolean {
    if (this.onTrial) this.wait = Math.min(WAIT.most, this.wait * 2);
    this.onTrial = false;
    this.calm = 0;
    return this.go(Math.min(to, this.looks.length - 1));
  }
  private go(to: number): boolean {
    if (to === this.at) return false;
    this.at = to;
    this.calm = this.frames = this.time = 0;
    this.settling = true;
    return true;
  }
}
