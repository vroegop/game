import { entries, QUARRIES, type LivestockId, type QuarryId } from '../data';
import { clamp, type Vec2 } from '../math';
import type { Eyes } from '../rules/stalk';
import type { Body } from '../sim/body';
import type { HomeSim } from './home';

/** From the arrow until only what it gives is left. */
export const FALL_SECONDS = 1.6;

/** A wild animal that can be hunted: what it notices, and what an arrow does to it. */
export abstract class Prey {
  abstract readonly quarry: QuarryId;
  abstract readonly body: Body;
  abstract pose: string;
  /** How sure it is that somebody is there, from 0 to 1. At 1 everybody around it runs. */
  alarm = 0;
  /** Seconds that it still looks around. */
  looksFor = 0;
  /** An arrow is on its way, or it bows: it stands still for so many seconds. */
  held = 0;
  /** Seconds since it fell. Null while it stands. */
  fallen: number | null = null;
  goal: Vec2 | null = null;
  /** Nobody shoots at a white one. */
  readonly isWhite: boolean = false;

  /** Whether it is there, on its feet. */
  abstract get stands(): boolean;
  /** It is away until others come. */
  abstract leave(): void;
  get flees(): boolean {
    return this.pose === 'run';
  }
  /** How much sooner it notices something than usual. */
  get wary(): number {
    return 1;
  }
  get eyes(): Eyes {
    const { pose, body } = this;
    const head = pose === 'graze' ? 'down' : pose === 'look' ? 'looks' : 'up';
    return { position: body.position, yaw: body.yaw, head };
  }

  /** Adds to how sure it is, and lets it look up. */
  worry(more: number, looksFor: number): void {
    this.alarm = clamp(this.alarm + more, 0, 1);
    if (looksFor) this.looksFor = Math.max(this.looksFor, looksFor);
  }
  /** An arrow flies, and this one does not get away. */
  hold(seconds: number): void {
    this.held = Math.max(this.held, seconds);
    this.goal = null;
  }
  fell(): void {
    this.held = this.alarm = 0;
    this.goal = null;
    this.fallen = 0;
  }
  /** What a hunter does to it comes first. Returns false when it may do as it likes. */
  isKept(dt: number, home: HomeSim): boolean {
    if (this.fallen !== null) {
      this.fallen += dt;
      if (this.fallen >= FALL_SECONDS) this.vanish(home);
      return true;
    }
    if (this.held > 0) {
      this.held -= dt;
      return true;
    }
    return false;
  }
  /** The same for who stands on dry land, and looks up at once. */
  isBusy(dt: number, home: HomeSim): boolean {
    if (this.isKept(dt, home)) return true;
    if (this.looksFor <= 0 || this.flees) return false;
    this.looksFor -= dt;
    this.goal = null;
    this.pose = 'look';
    return true;
  }
  /** Only what it gives is left. */
  private vanish(home: HomeSim): void {
    const at = { ...this.body.position };
    this.fallen = null;
    this.leave();
    home.events.emit('preyGone', { at, quarry: this.quarry });
    for (const [good, n] of entries(QUARRIES[this.quarry].gives)) home.scatter(good, n, at);
  }
}

/** Animals that graze together. When one of them is sure, they all run. */
export interface Company {
  readonly who: 'deer' | LivestockId;
  readonly members: readonly Prey[];
  flee(from: Vec2): void;
}
/** Everybody in the wild who can be hunted. They stay in the same company for good. */
export function companiesOf({ deer, herds, catching }: HomeSim): readonly Company[] {
  return [
    ...deer.list.map((group): Company => ({
      who: 'deer',
      members: group.deer,
      flee: (from) => deer.flee(group, from),
    })),
    ...herds.list.map((herd): Company => ({
      who: 'cow',
      members: herd.cows,
      flee: (from) => herds.flee(herd, from),
    })),
    ...catching.flocks.map((hens): Company => ({
      who: 'hen',
      members: hens,
      flee: (from) => catching.scatterHens(hens, from),
    })),
    ...catching.pairs.map((pair): Company => ({
      who: 'sheep',
      members: pair.sheep,
      flee: (from) => catching.chaseOff(pair, from),
    })),
  ];
}
