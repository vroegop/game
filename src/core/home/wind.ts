import { WIND } from '../data';
import { angleDelta, clamp, damp, lerp } from '../math';
import type { HomeSim } from './home';

const CLOSEST = Math.cos(WIND.closest);

/** The wind over the sea. It turns while the player sails, and decides how fast a boat goes. */
export class Wind {
  /** Where it blows to. */
  heading: number;
  private target: number;
  private left: number = WIND.every;
  private readonly home: HomeSim;

  /** Every day starts with a wind of its own, so nothing about it is saved. */
  constructor(home: HomeSim, day: number) {
    this.home = home;
    this.heading = this.target = angleDelta(0, day * 2.4);
  }

  /** Straight into the wind. */
  get eye(): number {
    return this.heading + Math.PI;
  }

  step(dt: number): void {
    this.left -= dt;
    if (this.left <= 0) {
      const { rng, events } = this.home;
      this.left += WIND.every;
      this.target += rng.range(...WIND.turns) * (rng.chance(0.5) ? 1 : -1);
      events.emit('windTurns', undefined);
    }
    this.heading = damp(this.heading, this.target, WIND.settles, dt);
  }

  /** How well it blows from behind: 1 straight along with it, 0 as close to it as a boat can sail. */
  private help(course: number): number {
    return clamp((Math.cos(angleDelta(this.heading, course)) + CLOSEST) / (1 + CLOSEST), 0, 1);
  }
  /** Whether a boat cannot sail this way. */
  isAgainst(course: number): boolean {
    return Math.abs(angleDelta(this.eye, course)) < WIND.closest - 0.02;
  }
  /** Part of its speed that a boat gets on this course. */
  pace(course: number): number {
    if (!this.isAgainst(course)) return lerp(...WIND.pace, this.help(course));
    // Only what is left of its speed brings it through the wind.
    return lerp(WIND.stalled, WIND.pace[0], Math.abs(angleDelta(this.eye, course)) / WIND.closest);
  }
  /** How quickly a boat gets to that speed. */
  gain(course: number): number {
    return lerp(...WIND.gain, this.help(course));
  }
  /**
   * The course closest to where the player steers. Too close to the wind it is the edge of what a boat can sail:
   * on the side where the player steers, or else on the side where it is now.
   */
  course(wanted: number, now: number): number {
    const off = angleDelta(this.eye, wanted);
    if (Math.abs(off) >= WIND.closest) return wanted;
    const side = Math.abs(off) > WIND.keeps ? off : angleDelta(this.eye, now);
    return this.eye + (side < 0 ? -1 : 1) * WIND.closest;
  }
}
