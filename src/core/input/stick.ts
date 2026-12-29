/** How far the knob moves from its base, in CSS pixels. */
export const STICK_RADIUS = 54;
/** Smaller movements of the thumb count as standing still. */
const DEAD_ZONE = 0.14;
/** The base follows a thumb that slides this many times the radius away, so turning round stays quick. */
const LEASH = 1.6;

export type StickKey = 'left' | 'right' | 'up' | 'down';

/** A thumb stick that appears where the thumb lands. Keys do the same on a keyboard. */
export class Stick {
  /** Where the base is on the page. */
  readonly base = { x: 0, y: 0 };
  /** Where the knob is, seen from the base. */
  readonly knob = { x: 0, y: 0 };
  readonly keys = new Set<StickKey>();
  held = false;

  down(x: number, y: number): void {
    this.held = true;
    this.base.x = x;
    this.base.y = y;
    this.knob.x = this.knob.y = 0;
  }
  move(x: number, y: number): void {
    if (!this.held) return;
    const { base, knob } = this;
    const far = Math.hypot(x - base.x, y - base.y);
    const slack = STICK_RADIUS * LEASH;
    if (far > slack) {
      base.x += ((x - base.x) * (far - slack)) / far;
      base.y += ((y - base.y) * (far - slack)) / far;
    }
    const length = Math.hypot(x - base.x, y - base.y);
    const k = length > STICK_RADIUS ? STICK_RADIUS / length : 1;
    knob.x = (x - base.x) * k;
    knob.y = (y - base.y) * k;
  }
  up(): void {
    this.held = false;
    this.knob.x = this.knob.y = 0;
  }

  /** Writes the direction, at most 1 long, with y down as on the page. */
  read(out: { x: number; y: number; amount: number }): void {
    const { knob, keys } = this;
    let x = knob.x / STICK_RADIUS + (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
    let y = knob.y / STICK_RADIUS + (keys.has('down') ? 1 : 0) - (keys.has('up') ? 1 : 0);
    const length = Math.hypot(x, y);
    if (length > 1) {
      x /= length;
      y /= length;
    }
    const still = length < DEAD_ZONE;
    out.x = still ? 0 : x;
    out.y = still ? 0 : y;
    out.amount = still ? 0 : Math.min(1, length);
  }
}
