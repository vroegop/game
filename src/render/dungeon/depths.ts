import { SIDES, type Area, type Passage, type Plan, type Rect, type Room } from '../../core/dungeon/plan';
import { clamp } from '../../core/math';
import type { Heights } from '../engine/heights';

/** Something that stands on the line between two places belongs to both. */
const EDGE = 0.05;
const outside = ({ x0, x1, z0, z1 }: Rect, x: number, z: number) =>
  Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
const outsideRoom = (room: Area, x: number, z: number) =>
  room.round
    ? Math.max(0, Math.hypot(x - room.round.x, z - room.round.z) - room.round.r)
    : outside(room, x, z);

/** How far the stones of a ford lie below the floor, so that water can cover them. */
export const FORD = 0.36;

/** The floors of a dungeon. Every room is level, and the stairs between two of them go down. */
export class Depths implements Heights {
  readonly version = 0;
  private readonly plan: Plan;

  constructor(plan: Plan) {
    this.plan = plan;
  }
  private floorOf(room: number): number {
    return this.plan.rooms[room]!.floor ?? 0;
  }
  height(x: number, z: number): number {
    const { rooms, passages } = this.plan;
    let best = 0;
    let least = Infinity;
    for (let n = 0; n < rooms.length; n++) {
      const d = outsideRoom(rooms[n]!, x, z);
      if (d <= EDGE) return this.floorOf(n) - this.ford(rooms[n]!, x, z);
      if (d < least) [least, best] = [d, this.floorOf(n)];
    }
    for (const passage of passages) {
      const d = outside(passage.hall, x, z);
      if (d <= EDGE) return this.along(passage, x, z);
      if (d < least) [least, best] = [d, this.along(passage, x, z)];
    }
    return best;
  }
  /** A step down where stones lie in the water. */
  private ford({ crossings, water }: Room, x: number, z: number): number {
    if (!crossings || !water) return 0;
    for (const { kind, x0, x1, z0, z1 } of crossings) {
      if (kind !== 'ford' || x < x0 || x > x1 || z < z0 || z > z1) continue;
      for (const area of water.areas) {
        if (outside(area, x, z)) continue;
        const k = clamp(Math.min(z - area.z0, area.z1 - z) / 0.5, 0, 1);
        return FORD * k * k * (3 - 2 * k);
      }
    }
    return 0;
  }
  /** Between two doors. */
  along({ side, out, in: into, from, to }: Passage, x: number, z: number): number {
    const way = SIDES[side];
    const long = Math.abs((into.x - out.x) * way.x + (into.z - out.z) * way.z);
    const k = clamp(((x - out.x) * way.x + (z - out.z) * way.z) / long, 0, 1);
    return this.floorOf(from) + (this.floorOf(to) - this.floorOf(from)) * k;
  }
  slope(x: number, z: number): readonly [number, number] {
    const passage = this.plan.passages.find(({ hall }) => outside(hall, x, z) === 0);
    if (!passage) return [0, 0];
    const { side, out, in: into, from, to } = passage;
    const way = SIDES[side];
    const long = Math.abs(into.x - out.x + into.z - out.z);
    const steep = (this.floorOf(to) - this.floorOf(from)) / long;
    return [steep * way.x, steep * way.z];
  }
  footing(): number {
    return 0;
  }
}
