import { clamp } from '../math';

/** The part of a map that shows: its middle, and how far it is from there to each side. */
export interface Frame {
  x: number;
  y: number;
  half: number;
}
/** A place on the page of the map: from -1 to 1, from the left and from the top. */
interface Finger {
  x: number;
  y: number;
}

/** A finger that moves less than this part of the map has tapped. */
const SLOP = 0.045;
/** Seconds after which a glide has lost two thirds of its speed, and the speed where it stops. */
const GLIDE = 0.28;
const STILL = 0.04;
/** Faster than this no map can be thrown, in halves of the map per second. */
const FASTEST = 7;
/** A finger that rested this long before it left throws nothing. */
const RESTED = 0.08;

/** Fingers on a map: one drags it, two zoom around the place between them, and a quick one lets it glide on. */
export class MapHand {
  /** The whole map. Nothing beyond it ever shows. */
  whole: Frame;
  /** The closest look. */
  readonly least: number;
  view: Frame;
  /** The fingers did more than tap, so no sign below them was meant. */
  moved = false;
  private readonly fingers = new Map<number, Finger>();
  /** What was between the fingers when their number changed. */
  private hold = { x: 0, y: 0, apart: 0, half: 1 };
  private from: Finger = { x: 0, y: 0 };
  private speed = { x: 0, y: 0 };
  private last = 0;

  constructor(whole: Frame, least: number) {
    this.whole = whole;
    this.least = Math.min(least, whole.half);
    this.view = whole;
  }
  get isWhole(): boolean {
    return this.view.half > this.whole.half * 0.97;
  }
  get isHeld(): boolean {
    return this.fingers.size > 0;
  }

  /** The map got larger. Whoever saw all of it still does. */
  grow(whole: Frame): void {
    const { isWhole } = this;
    this.whole = whole;
    this.look(isWhole ? whole : this.view);
  }
  /** Goes there at once. */
  look(at: Frame): void {
    this.view = this.fit(at);
  }

  /** The closest view to this one that lies on the map. */
  fit({ x, y, half }: Frame): Frame {
    const { whole } = this;
    const size = clamp(half, this.least, whole.half);
    const room = whole.half - size;
    return {
      x: clamp(x, whole.x - room, whole.x + room),
      y: clamp(y, whole.y - room, whole.y + room),
      half: size,
    };
  }

  down(id: number, x: number, y: number, time: number): void {
    if (this.fingers.size >= 2) return;
    if (!this.fingers.size) {
      this.moved = false;
      this.from = { x, y };
    } else this.moved = true;
    this.fingers.set(id, { x, y });
    this.speed = { x: 0, y: 0 };
    this.last = time;
    this.grab();
  }
  move(id: number, x: number, y: number, time: number): void {
    const finger = this.fingers.get(id);
    if (!finger) return;
    const before = this.middle();
    finger.x = x;
    finger.y = y;
    if (!this.moved) {
      if (Math.hypot(x - this.from.x, y - this.from.y) < SLOP) return;
      this.moved = true;
      // From here on, so the map does not jump.
      this.grab();
      return;
    }
    const now = this.middle();
    const { hold } = this;
    const half = hold.apart ? (hold.half * hold.apart) / this.apart() : hold.half;
    const size = clamp(half, this.least, this.whole.half);
    this.view = this.fit({ x: hold.x - now.x * size, y: hold.y - now.y * size, half: size });
    const passed = Math.max(0.004, time - this.last);
    this.last = time;
    const share = Math.min(1, passed / 0.05);
    this.speed.x += ((before.x - now.x) / passed - this.speed.x) * share;
    this.speed.y += ((before.y - now.y) / passed - this.speed.y) * share;
  }
  up(id: number, time: number): void {
    if (!this.fingers.delete(id)) return;
    // Two fingers never leave at the same time, and what is left of a pinch should not throw the map.
    if (this.fingers.size || this.hold.apart || !this.moved || time - this.last > RESTED)
      this.speed = { x: 0, y: 0 };
    const fast = Math.hypot(this.speed.x, this.speed.y);
    if (fast > FASTEST)
      this.speed = { x: (this.speed.x / fast) * FASTEST, y: (this.speed.y / fast) * FASTEST };
    if (this.fingers.size) this.grab();
  }
  /** Goes on after the finger left. False once the map lies still. */
  glide(seconds: number): boolean {
    const { speed, view } = this;
    if (this.isHeld || Math.hypot(speed.x, speed.y) < STILL) return false;
    this.view = this.fit({
      x: view.x + speed.x * seconds * view.half,
      y: view.y + speed.y * seconds * view.half,
      half: view.half,
    });
    const slower = Math.exp(-seconds / GLIDE);
    speed.x *= slower;
    speed.y *= slower;
    return this.view.x !== view.x || this.view.y !== view.y;
  }
  stop(): void {
    this.speed = { x: 0, y: 0 };
  }

  /** The view so many times closer, with the same place under the finger. */
  zoomed(at: Finger, times: number): Frame {
    const { view } = this;
    const half = clamp(view.half / times, this.least, this.whole.half);
    return this.fit({
      x: view.x + at.x * (view.half - half),
      y: view.y + at.y * (view.half - half),
      half,
    });
  }

  private grab(): void {
    const { x, y } = this.middle();
    const { view } = this;
    this.hold = {
      x: view.x + x * view.half,
      y: view.y + y * view.half,
      apart: this.fingers.size === 2 ? this.apart() : 0,
      half: view.half,
    };
  }
  private middle(): Finger {
    let [x, y] = [0, 0];
    for (const finger of this.fingers.values()) {
      x += finger.x;
      y += finger.y;
    }
    return { x: x / this.fingers.size, y: y / this.fingers.size };
  }
  private apart(): number {
    const [a, b] = [...this.fingers.values()];
    return Math.max(0.05, Math.hypot(a!.x - b!.x, a!.y - b!.y));
  }
}

/** A view on the way from one to another. It zooms evenly, and the place it goes to never swings out of view. */
export function between(from: Frame, to: Frame, k: number): Frame {
  const half = from.half * (to.half / from.half) ** k;
  const zooms = Math.abs(to.half - from.half) > 0.01 * from.half;
  const share = zooms ? (half - from.half) / (to.half - from.half) : k;
  return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share, half };
}
