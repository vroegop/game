import type { LooseId } from '../data';
import type { Vec2 } from '../math';

/** Something that lies on the ground or flies to the hero. */
export interface Loose extends Vec2 {
  readonly what: LooseId;
  readonly turn: number;
  y: number;
  fall: number;
  age: number;
  /** From the hero's own work, so it comes from further away. */
  readonly own: boolean;
  /** There was no room for it, and the player knows. Forgotten when the hero walks away. */
  refused: boolean;
  /** Seconds since the hero took it, or null while it lies there. */
  taken: number | null;
}
/** Seconds between taking something and having it. */
export const PICKUP_TIME = 0.26;
const REST = 0.12;

/** Falls, bounces, or flies to the hero. Returns true when it has arrived. */
export function stepLoose(l: Loose, hero: Vec2, dt: number): boolean {
  l.age += dt;
  if (l.taken !== null) {
    l.taken += dt;
    const k = Math.min(1, l.taken * 5);
    l.x += (hero.x - l.x) * k;
    l.y += (1.3 - l.y) * k;
    l.z += (hero.z - l.z) * k;
    return l.taken > PICKUP_TIME;
  }
  if (l.fall !== 0 || l.y > REST + 0.03) {
    l.fall -= 16 * dt;
    l.y = Math.max(REST, l.y + l.fall * dt);
    if (l.y <= REST) l.fall = Math.abs(l.fall) > 1.5 ? -l.fall * 0.35 : 0;
  }
  return false;
}
