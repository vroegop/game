import { distance, type Vec2 } from '../math';
import { findPath, type Ground } from '../rules/path';
import type { Body, Gait } from '../sim/body';
import type { HomeSim } from './home';

/** Finds the way for someone who lives with the player, around everything that stands there. */
export class Walker {
  private path: Vec2[] | null = null;
  /** The ground the path was made for. Building or felling something makes a new one. */
  private ground: Ground | null = null;
  private readonly home: HomeSim;
  private readonly body: Body;
  private readonly speed: number;
  private readonly gait: Gait;

  constructor(home: HomeSim, body: Body, speed: number, gait: 'walk' | 'run' = 'walk') {
    this.home = home;
    this.body = body;
    this.speed = speed;
    this.gait = gait;
  }

  forget(): void {
    this.path = null;
  }
  /** Follows a path and says when it has arrived. */
  walk(to: Vec2, near: number, dt: number): boolean {
    const { home, body } = this;
    const at = body.position;
    if (distance(to, at) < near) return true;
    const { ground } = home;
    if (!this.path || this.ground !== ground) {
      this.ground = ground;
      const spot = home.freeSpot(to);
      this.path = findPath(ground, at, spot);
      if (!this.path) {
        // Walled in completely. Better a small wonder than someone who is lost for good.
        const from = { ...at };
        body.place(spot);
        home.events.emit('helperFreed', { from, to: spot });
        return true;
      }
    }
    for (let left = this.speed * dt; left > 0 && this.path.length;) {
      const next = this.path[0]!;
      const d = distance(next, at);
      if (d > left) {
        body.look(next);
        at.x += ((next.x - at.x) / d) * left;
        at.z += ((next.z - at.z) / d) * left;
        break;
      }
      at.x = next.x;
      at.z = next.z;
      left -= d;
      this.path.shift();
    }
    body.move(this.gait, this.speed / (this.gait === 'run' ? 3.4 : 2));
    return !this.path.length;
  }
}
