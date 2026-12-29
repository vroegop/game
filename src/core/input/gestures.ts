export interface PointerSample {
  id: number;
  x: number;
  y: number;
  /** Seconds. */
  time: number;
}

export type Gesture =
  | { type: 'tap'; x: number; y: number }
  | { type: 'hold'; x: number; y: number }
  | { type: 'dragStart'; x: number; y: number }
  | { type: 'drag'; x: number; y: number; dx: number; dy: number }
  | { type: 'dragEnd'; x: number; y: number }
  | { type: 'swipe'; direction: 'left' | 'right' | 'up' | 'down' };

/** CSS pixels a finger may wander and still count as a tap. */
export const TAP_SLOP = 12;
export const HOLD_SECONDS = 0.45;
const SWIPE_SPEED = 500;
const SWIPE_DISTANCE = 48;

type Mode = 'pending' | 'drag' | 'held';

/**
 * Turns pointer events into game gestures. It follows the first finger and ignores others, so a
 * resting thumb never triggers anything. Pure logic: the DOM binding lives in platform/useGestures.
 */
export class GestureRecognizer {
  private start: PointerSample | null = null;
  private last: PointerSample | null = null;
  private mode: Mode = 'pending';
  private readonly emit: (gesture: Gesture) => void;

  constructor(emit: (gesture: Gesture) => void) {
    this.emit = emit;
  }

  down(p: PointerSample): void {
    if (this.start) return;
    this.start = p;
    this.last = p;
    this.mode = 'pending';
  }

  move(p: PointerSample): void {
    if (!this.start || !this.last || p.id !== this.start.id) return;
    if (this.mode === 'pending' && this.distance(p) > TAP_SLOP) {
      this.mode = 'drag';
      this.emit({ type: 'dragStart', x: this.start.x, y: this.start.y });
    }
    if (this.mode === 'drag') {
      this.emit({ type: 'drag', x: p.x, y: p.y, dx: p.x - this.last.x, dy: p.y - this.last.y });
    }
    this.last = p;
  }

  /** Call regularly while a finger is down: a hold has no event of its own. */
  tick(time: number): void {
    if (!this.start || this.mode !== 'pending' || time - this.start.time < HOLD_SECONDS) return;
    this.mode = 'held';
    this.emit({ type: 'hold', x: this.start.x, y: this.start.y });
  }

  up(p: PointerSample): void {
    const start = this.start;
    if (!start || p.id !== start.id) return;
    this.move(p);
    if (this.mode === 'pending') this.emit({ type: 'tap', x: p.x, y: p.y });
    if (this.mode === 'drag') {
      this.emit({ type: 'dragEnd', x: p.x, y: p.y });
      const dx = p.x - start.x;
      const dy = p.y - start.y;
      const distance = Math.hypot(dx, dy);
      if (distance >= SWIPE_DISTANCE && distance / Math.max(p.time - start.time, 0.001) >= SWIPE_SPEED) {
        const horizontal = Math.abs(dx) > Math.abs(dy);
        this.emit({
          type: 'swipe',
          direction: horizontal ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up',
        });
      }
    }
    this.reset();
  }

  cancel(id: number): void {
    if (this.start?.id !== id) return;
    if (this.mode === 'drag' && this.last) this.emit({ type: 'dragEnd', x: this.last.x, y: this.last.y });
    this.reset();
  }

  private distance(p: PointerSample): number {
    return this.start ? Math.hypot(p.x - this.start.x, p.y - this.start.y) : 0;
  }

  private reset(): void {
    this.start = null;
    this.last = null;
  }
}
