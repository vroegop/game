import { LIGHT } from '../data';
import { distance, type Vec2 } from '../math';
import { middleOf, standsOn, type Area, type Gate, type Ground, type Plan } from './plan';

export interface Bloom extends Vec2 {
  readonly r: number;
  readonly room: number;
  /** Its place in the list of its room, which gates name. */
  readonly n: number;
  readonly isGoal: boolean;
  readonly isBud: boolean;
  /** It holds a light, or shines by itself. */
  lit: boolean;
  /** For a bud: seconds that it still shines, or sleeps. */
  left: number;
}
/** What lights need to know of the dungeon, and what they do to it. */
export interface LightWorld {
  readonly plan: Plan;
  readonly ground: Ground;
  /** The light jumped to the hero, or into a flower. */
  moved(bloom: Bloom, isTaken: boolean): void;
  /** The hero left the room with a light, so it went back to its flower. */
  returned(bloom: Bloom): void;
  /** A bud opened beside somebody, or closed again. */
  bud(bloom: Bloom): void;
}
/** Where everything is that a puzzle is about. */
interface State {
  /** The part of the room where the hero is. */
  part: number;
  carries: boolean;
  /** One letter for each flower: whether it holds a light. */
  lit: string;
}
interface Found {
  /** The first flower to walk up to, or null when the way there is free already. */
  bloom: Bloom | null;
}

/** How near its middle somebody has to be who walks through a gate. */
const overlaps = (a: Area, b: Area) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;

/** Lights that the hero carries from flower to flower, one at a time, and the roots that flee from them. */
export class Lights {
  readonly list: Bloom[] = [];
  carries = false;
  /** The flower that it comes from. A light goes back there when the hero leaves the room with it. */
  private source: Bloom | null = null;
  /** The flower where a light jumped last. It does nothing until the hero went away from it. */
  private last: Bloom | null = null;
  private readonly world: LightWorld;

  constructor(world: LightWorld) {
    this.world = world;
    world.plan.rooms.forEach(({ blooms = [] }, room) =>
      blooms.forEach(({ x, z, lit = false, goal = false, bud = false }, n) =>
        this.list.push({ x, z, r: LIGHT.radius, room, n, isGoal: goal, isBud: bud, lit, left: 0 }),
      ),
    );
  }

  of(room: number): Bloom[] {
    return this.list.filter((bloom) => bloom.room === room);
  }
  private at(room: number, n: number): Bloom {
    return this.list.find((bloom) => bloom.room === room && bloom.n === n)!;
  }
  isLit(room: number, n: number): boolean {
    return this.at(room, n).lit;
  }
  /** Every flower that is to hold a light does. */
  isSolved(room: number): boolean {
    const goals = this.of(room).filter(({ isGoal }) => isGoal);
    return goals.length > 0 && goals.every(({ lit }) => lit);
  }
  /** Whether somebody can go through. */
  isOpen(room: number, { kind, by }: Gate): boolean {
    return this.isLit(room, by) === (kind === 'thorns');
  }
  /** What open gates add to the ground of some rooms. */
  ways(rooms: Iterable<number>): Area[] {
    const { plan, ground } = this.world;
    return [...rooms].flatMap((room) =>
      (plan.rooms[room]!.gates ?? []).flatMap((gate, n) =>
        this.isOpen(room, gate) ? [ground.gate(room, n)] : [],
      ),
    );
  }
  /** The bud whose light falls on this place. */
  shiningOn(at: Vec2): Bloom | null {
    return this.list.find((one) => one.isBud && one.lit && distance(one, at) < LIGHT.shines) ?? null;
  }

  step(hero: Vec2, room: number, dt: number): void {
    if (this.source && this.source.room !== room) this.goBack(this.source);
    if (this.last && distance(this.last, hero) > LIGHT.leaves) this.last = null;
    for (const bloom of this.list) {
      if (bloom.left > 0 && (bloom.left -= dt) <= 0 && bloom.lit) this.close(bloom);
      if (bloom.room !== room || bloom === this.last || distance(bloom, hero) > LIGHT.touch) continue;
      if (bloom.isBud) {
        if (!bloom.lit && bloom.left <= 0) this.open(bloom);
      } else if (bloom.lit !== this.carries) this.jump(bloom);
    }
  }
  private jump(bloom: Bloom): void {
    this.last = bloom;
    this.carries = bloom.lit;
    bloom.lit = !bloom.lit;
    this.source = this.carries ? bloom : null;
    this.world.moved(bloom, this.carries);
  }
  private goBack(bloom: Bloom): void {
    this.source = null;
    this.carries = false;
    bloom.lit = true;
    this.world.returned(bloom);
  }
  private open(bud: Bloom): void {
    bud.lit = true;
    bud.left = LIGHT.lasts;
    this.world.bud(bud);
  }
  /** Its light goes out, and it needs some time. */
  close(bud: Bloom): void {
    bud.lit = false;
    bud.left = LIGHT.sleeps;
    this.world.bud(bud);
  }

  // ---------- The way ----------

  partAt(room: number, at: Vec2): number {
    const parts = this.world.ground.partsOf(room);
    const on = parts.findIndex((part) => standsOn([part], at, 0.3));
    if (on >= 0) return on;
    const far = (part: Area) => {
      const x = Math.max(part.x0 - at.x, 0, at.x - part.x1);
      const z = Math.max(part.z0 - at.z, 0, at.z - part.z1);
      return Math.hypot(x, z);
    };
    return parts.reduce((best, part, n) => (far(part) < far(parts[best]!) ? n : best), 0);
  }
  /** From which parts of a room one can go to which others, and through what. */
  private nextTo(room: number, part: number, lit: string): { part: number; gate: Area | null }[] {
    const { ground, plan } = this.world;
    const parts = ground.partsOf(room);
    const here = parts[part]!;
    const list: { part: number; gate: Area | null }[] = [];
    parts.forEach((other, n) => {
      if (n !== part && overlaps(here, other)) list.push({ part: n, gate: null });
    });
    (plan.rooms[room]!.gates ?? []).forEach(({ kind, by }, i) => {
      const gate = ground.gate(room, i);
      if ((lit[by] === '1') !== (kind === 'thorns') || !overlaps(here, gate)) return;
      parts.forEach((other, n) => {
        if (n !== part && overlaps(gate, other)) list.push({ part: n, gate });
      });
    });
    return list;
  }
  /** All parts that can be reached from this one. */
  reach(room: number, part: number, lit: string): Set<number> {
    const seen = new Set([part]);
    for (const one of seen) for (const next of this.nextTo(room, one, lit)) seen.add(next.part);
    return seen;
  }
  now(room: number, hero: Vec2): State {
    const lit = this.of(room)
      .map((bloom) => (bloom.lit ? '1' : '0'))
      .join('');
    return { part: this.partAt(room, hero), carries: this.carries, lit };
  }
  /**
   * What to do next to get all flowers of a door to shine, or to get to a place. It tries every order of steps, the
   * shortest first, so it is also how a test knows that nobody can get stuck.
   */
  next(room: number, hero: Vec2, to: Vec2 | null = null, start = this.now(room, hero)): Found | null {
    const blooms = this.of(room).filter(({ isBud }) => !isBud);
    const isThere = ({ lit }: State, parts: Set<number>) =>
      to ? parts.has(this.partAt(room, to)) : blooms.every(({ isGoal, n }) => !isGoal || lit[n] === '1');
    const nameOf = (state: State, parts: Set<number>) =>
      `${Math.min(...parts)} ${state.carries} ${state.lit}`;
    const queue: { state: State; first: Bloom | null }[] = [{ state: start, first: null }];
    const seen = new Set<string>();
    for (const { state, first } of queue) {
      const parts = this.reach(room, state.part, state.lit);
      if (isThere(state, parts)) return { bloom: first };
      const name = nameOf(state, parts);
      if (seen.has(name)) continue;
      seen.add(name);
      for (const bloom of blooms) {
        const part = this.partAt(room, bloom);
        const has = state.lit[bloom.n] === '1';
        if (has === state.carries || !parts.has(part)) continue;
        const lit = [...state.lit].map((one, n) => (n === bloom.n ? (has ? '0' : '1') : one)).join('');
        queue.push({ state: { part, carries: has, lit }, first: first ?? bloom });
      }
    }
    return null;
  }
  /** The next place to walk to on the way to another one, around what lies between the parts of a room. */
  towards(room: number, from: Vec2, to: Vec2): Vec2 {
    const { gates = [], walk } = this.world.plan.rooms[room]!;
    if (!gates.length || !walk) return to;
    const { lit } = this.now(room, from);
    // Who stands in a gate goes on to its end first.
    const inGate = this.ways([room]).find((gate) => standsOn([gate], from, 0.3));
    const goal = this.partAt(room, to);
    // Parts overlap, and somebody who stands in two of them is in both.
    const parts = this.world.ground.partsOf(room);
    const starts = parts.flatMap((part, n) => (standsOn([part], from, 0.3) ? [n] : []));
    if (!starts.length) starts.push(this.partAt(room, from));
    if (starts.includes(goal)) return to;
    const queue: { part: number; first: { part: number; gate: Area | null; here: number } | null }[] =
      starts.map((part) => ({ part, first: null }));
    const seen = new Set(starts);
    for (const { part, first } of queue) {
      if (part === goal) return first ? this.through(room, first, inGate) : to;
      for (const next of this.nextTo(room, part, lit)) {
        if (seen.has(next.part)) continue;
        seen.add(next.part);
        queue.push({ part: next.part, first: first ?? { ...next, here: part } });
      }
    }
    return to;
  }
  private through(
    room: number,
    { part, gate, here: from }: { part: number; gate: Area | null; here: number },
    inGate: Area | undefined,
  ): Vec2 {
    const here = this.world.ground.partsOf(room)[from]!;
    const there = this.world.ground.partsOf(room)[part]!;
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
