import { FORGE_BLOWS, HOT } from '../data';
import { clamp } from '../math';
import type { Rng } from '../rng';

/** Metal that gets hot in the coals and cools on the anvil, over and over, until the player strikes. */
export class HotMetal {
  /** Blows that landed, and how many of them at the right moment. */
  blows = 0;
  good = 0;
  /** The hammer comes down. */
  struck = false;
  /** How the last blow went, until the metal glows again. */
  last: 'early' | 'late' | 'good' | null = null;
  /** How often it was gold for nothing since the last blow. */
  missed = 0;
  /** Seconds since it began to glow, and when it is gold. */
  private time = 0;
  private gold = 0;
  private readonly stays: number;
  private readonly rng: Rng;

  constructor(rng: Rng, level: number, learning: boolean) {
    this.rng = rng;
    this.stays = learning ? HOT.first : Math.min(HOT.most, HOT.stays + level * HOT.perLevel);
    this.glowAgain();
  }
  /** How hot it looks: 0 is dark, and 1 is gold. */
  get heat(): number {
    const { time, gold, stays } = this;
    if (time < gold) return clamp(time / gold, 0, 1) ** 1.6 * 0.82;
    return this.isGold ? 1 : clamp(1 - (time - gold - stays) / HOT.fades, 0, 1) * 0.7;
  }
  /** Between the coals, until the hero takes it to the anvil. */
  get inFire(): boolean {
    return !this.struck && this.time < this.gold - HOT.carry;
  }
  get isGold(): boolean {
    return this.time >= this.gold && this.time < this.gold + this.stays;
  }
  get isCooling(): boolean {
    return this.time >= this.gold + this.stays;
  }
  get isDone(): boolean {
    return this.blows >= FORGE_BLOWS;
  }
  get isFine(): boolean {
    return this.good >= FORGE_BLOWS;
  }
  /** Whether a tap is for this, and not the end of the one that chose what to forge. */
  get listens(): boolean {
    return !this.struck && (this.time >= HOT.deaf || this.missed > 0);
  }

  pass(dt: number): void {
    if (this.struck) return;
    this.time += dt;
    if (this.time > 0.8) this.last = null;
    if (this.time < this.gold + this.stays + HOT.fades + HOT.rests) return;
    // Nobody struck, so the smith puts it back in the coals.
    this.missed += 1;
    this.glowAgain();
  }
  /** The hammer comes down. What counts is how the metal glowed when the player tapped. */
  strike(): boolean {
    this.struck = true;
    this.last = this.isGold ? 'good' : this.isCooling ? 'late' : 'early';
    if (this.isGold) this.good += 1;
    this.missed = 0;
    return this.isGold;
  }
  glowAgain(): void {
    this.struck = false;
    this.time = 0;
    this.gold = this.rng.range(...HOT.rises);
  }
}
