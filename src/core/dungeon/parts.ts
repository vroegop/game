import type { Vec2 } from '../math';
import { middleOf, standsOn, type Area, type Ground } from './plan';

/** Which gates of a room let somebody through, by their number. */
export type IsOpen = (gate: number) => boolean;
interface Step {
  part: number;
  gate: Area | null;
}
const overlaps = (a: Area, b: Area) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;

/** The ways between the parts of a room, for whoever wants to get from one to another. */
export class Parts {
  private readonly ground: Ground;

  constructor(ground: Ground) {
    this.ground = ground;
  }
  /** The part where somebody stands, or the closest one. */
  at(room: number, at: Vec2): number {
    const parts = this.ground.partsOf(room);
    const on = parts.findIndex((part) => standsOn([part], at, 0.3));
    if (on >= 0) return on;
    const far = (part: Area) => {
      const x = Math.max(part.x0 - at.x, 0, at.x - part.x1);
      const z = Math.max(part.z0 - at.z, 0, at.z - part.z1);
      return Math.hypot(x, z);
    };
    return parts.reduce((best, part, n) => (far(part) < far(parts[best]!) ? n : best), 0);
  }
  /** From one part to the next ones, and through what. */
  private nextTo(room: number, part: number, isOpen: IsOpen): Step[] {
    const parts = this.ground.partsOf(room);
    const here = parts[part]!;
    const list: Step[] = [];
    parts.forEach((other, n) => {
      if (n !== part && overlaps(here, other)) list.push({ part: n, gate: null });
    });
    this.ground.gatesOf(room).forEach((gate, i) => {
      if (!isOpen(i) || !overlaps(here, gate)) return;
      parts.forEach((other, n) => {
        if (n !== part && overlaps(gate, other)) list.push({ part: n, gate });
      });
    });
    return list;
  }
  /** All parts that can be reached from this one. */
  reach(room: number, part: number, isOpen: IsOpen): Set<number> {
    const seen = new Set([part]);
    for (const one of seen) for (const next of this.nextTo(room, one, isOpen)) seen.add(next.part);
    return seen;
  }
  /** The next place to walk to on the way to another one, around what lies between the parts of a room. */
  towards(room: number, from: Vec2, to: Vec2, isOpen: IsOpen): Vec2 {
    const gates = this.ground.gatesOf(room);
    const parts = this.ground.partsOf(room);
    if (!gates.length || parts.length < 2) return to;
    // Who stands in a gate goes on to its end first.
    const inGate = gates.find((gate, n) => isOpen(n) && standsOn([gate], from, 0.3));
    const goal = this.at(room, to);
    // Parts overlap, and somebody who stands in two of them is in both.
    const starts = parts.flatMap((part, n) => (standsOn([part], from, 0.3) ? [n] : []));
    if (!starts.length) starts.push(this.at(room, from));
    if (starts.includes(goal)) return to;
    const queue: { part: number; first: (Step & { here: number }) | null }[] = starts.map((part) => ({
      part,
      first: null,
    }));
    const seen = new Set(starts);
    for (const { part, first } of queue) {
      if (part === goal) return first ? this.through(room, first, inGate) : to;
      for (const next of this.nextTo(room, part, isOpen)) {
        if (seen.has(next.part)) continue;
        seen.add(next.part);
        queue.push({ part: next.part, first: first ?? { ...next, here: part } });
      }
    }
    return to;
  }
  private through(
    room: number,
    { part, gate, here: from }: Step & { here: number },
    inGate: Area | undefined,
  ): Vec2 {
    const here = this.ground.partsOf(room)[from]!;
    const there = this.ground.partsOf(room)[part]!;
    const both = (a: Area, b: Area) =>
      middleOf({
        x0: Math.max(a.x0, b.x0),
        z0: Math.max(a.z0, b.z0),
        x1: Math.min(a.x1, b.x1),
        z1: Math.min(a.z1, b.z1),
      });
    if (!gate) return both(here, there);
    return inGate === gate ? both(gate, there) : both(here, gate);
  }
}
