import { clamp } from '../math';

/** CSS pixels that the second finger moves before two fingers are a pinch. A resting thumb never zooms. */
const SLOP = 10;
/** So many times closer together, as a power of two, is all the way out. */
const REACH = 0.9;
/** This far on the way, the camera goes on by itself when the fingers leave. */
const COMMIT = 0.2;

interface Finger {
  x: number;
  y: number;
}

/** Two fingers that zoom: 0 is close by and 1 is all the way out. The view settles in one of the two. */
export class Pinch {
  /** How far out the fingers hold the camera. Null when they are not pinching. */
  zoom: number | null = null;
  private readonly fingers = new Map<number, Finger>();
  private second: { id: number; x: number; y: number } | null = null;
  private from = 0;
  private apart = 0;

  /** `isOut` is where the camera is now. */
  down(id: number, x: number, y: number, isOut: boolean): void {
    if (this.fingers.size >= 2) return;
    this.fingers.set(id, { x, y });
    if (this.fingers.size < 2) return;
    this.second = { id, x, y };
    this.from = isOut ? 1 : 0;
  }
  move(id: number, x: number, y: number): void {
    const finger = this.fingers.get(id);
    if (!finger) return;
    finger.x = x;
    finger.y = y;
    const { second } = this;
    if (!second) return;
    if (this.zoom === null) {
      if (id !== second.id || Math.hypot(x - second.x, y - second.y) < SLOP) return;
      this.apart = this.distance();
    }
    this.zoom = clamp(this.from + Math.log2(this.apart / this.distance()) / REACH, 0, 1);
  }
  up(id: number): void {
    if (!this.fingers.delete(id)) return;
    this.second = null;
    this.zoom = null;
  }
  clear(): void {
    this.fingers.clear();
    this.second = null;
    this.zoom = null;
  }

  /** Where the camera goes when the fingers leave now. */
  get isOut(): boolean {
    const moved = (this.zoom ?? this.from) - this.from;
    return Math.abs(moved) > COMMIT ? moved > 0 : this.from === 1;
  }

  private distance(): number {
    const [a, b] = [...this.fingers.values()];
    return Math.max(1, Math.hypot(a!.x - b!.x, a!.y - b!.y));
  }
}
