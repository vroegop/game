/**
 * Runs the simulation at a fixed rate, whatever the display does. 60 Hz, 90 Hz and 120 Hz phones
 * then play the same game. Rendering interpolates between steps with the returned alpha.
 */
export class FixedStep {
  private accumulator = 0;
  readonly step: number;
  private readonly maxFrame: number;

  constructor(hz = 60, maxFrame = 0.1) {
    this.step = 1 / hz;
    this.maxFrame = maxFrame;
  }

  /** Returns how far the current time is into the next step, in [0, 1). */
  advance(dt: number, tick: (step: number) => void): number {
    // After a stall or a return from the background, drop time instead of fast-forwarding.
    this.accumulator += Math.min(Math.max(dt, 0), this.maxFrame);
    // The epsilon stops rounding errors from skipping a step now and then.
    while (this.accumulator >= this.step - 1e-9) {
      tick(this.step);
      this.accumulator = Math.max(0, this.accumulator - this.step);
    }
    return this.accumulator / this.step;
  }
}
