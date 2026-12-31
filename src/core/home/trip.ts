import { BUILDER } from '../data';
import { distance, type Vec2 } from '../math';
import type { Body } from '../sim/body';
import type { HomeSim } from './home';
import type { Walker } from './walker';

/**
 * The way of a helper to something far away, and back. Nobody waits for them to cross the isle: they walk until the
 * player does not see them, and come walking into view on the other side.
 */
export class Trip {
  private time = 0;
  private stop: Vec2 | null = null;
  private readonly home: HomeSim;
  private readonly body: Body;
  private readonly walker: Walker;

  constructor(home: HomeSim, body: Body, walker: Walker) {
    this.home = home;
    this.body = body;
    this.walker = walker;
  }

  begin(): void {
    this.time = 0;
    this.stop = null;
    this.walker.forget();
  }
  /** Goes on, and says when they have arrived. */
  go(to: Vec2, near: number, dt: number): boolean {
    const { home, body, walker } = this;
    const { position } = body;
    const isHere = home.sameLand(position, to);
    if (isHere && distance(position, to) < BUILDER.walks) return walker.walk(to, near, dt);
    this.time += dt;
    const isSeen = distance(position, home.hero.position) < BUILDER.seen;
    if (isSeen && isHere && this.time < BUILDER.most) {
      this.stop ??= this.towards(position, to, BUILDER.walks / 2);
      if (walker.walk(this.stop, 0.5, dt)) this.stop = null;
      return false;
    }
    const from = { ...position };
    const spot = isHere ? this.towards(to, from, BUILDER.arrives) : home.freeSpot(to);
    body.place(spot);
    this.begin();
    if (isSeen) home.events.emit('helperFreed', { from, to: spot });
    return false;
  }
  /** Open ground on the straight line between two places. */
  private towards(from: Vec2, to: Vec2, paces: number): Vec2 {
    const k = paces / distance(from, to);
    const at = { x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k };
    const { ground } = this.home;
    return ground.freeSpot(at, 4) ?? ground.freeSpot(from, 4) ?? from;
  }
}
