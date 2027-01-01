import { angleDelta, clamp, distance, type Vec2 } from '../math';
import type { Body } from '../sim/body';
import { HOME_RIVER } from './island';
import { inlandAt } from './sea';

/** What an animal does when nobody needs it. The names are those of its clips. */
export type GrazePose = 'idle' | 'look' | 'graze' | 'walk' | 'run';

const isDry = (x: number, z: number) => inlandAt(x, z) > 1.5 && HOME_RIVER.edge(x, z) > 0.8;
/** No water between two places. Looking once before a walk costs far less than at every step. */
export function isDryWay(from: Vec2, to: Vec2): boolean {
  const steps = Math.ceil(distance(from, to));
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    if (!isDry(from.x + (to.x - from.x) * k, from.z + (to.z - from.z) * k)) return false;
  }
  return true;
}
/** Turns an animal towards its goal and returns where it gets. It walks where it looks, and slower through a bend. */
export function strideTo(body: Body, goal: Vec2, speed: number, turn: number, dt: number): Vec2 {
  const { position } = body;
  body.look(goal);
  const off = angleDelta(body.yaw, body.heading);
  body.yaw += clamp(off, -turn * dt, turn * dt);
  const length = speed * dt * clamp(Math.cos(off), 0.25, 1);
  return { x: position.x + Math.sin(body.yaw) * length, z: position.z + Math.cos(body.yaw) * length };
}
