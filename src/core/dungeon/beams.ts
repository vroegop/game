import { BEAM } from '../data';
import { angleDelta, distance, headingTo, type Vec2 } from '../math';
import { Parts } from './parts';
import { SIDES, type Area, type Ground, type Plan, type Rect } from './plan';

export interface Lens extends Vec2 {
  readonly r: number;
  readonly room: number;
  /** Its place in the list of its room. */
  readonly n: number;
  /** The ways that it can send light, which a blow goes through one by one. None when it swings to whoever fights. */
  readonly turns: readonly number[];
  /** It sends light in two ways at once: to the front, and this far further round. */
  readonly splits: number;
  /** Daylight falls on it from above, so it shines by itself. */
  readonly isSun: boolean;
  /** Which of its ways is next, and how it stands right now. */
  at: number;
  heading: number;
  /** Where it turns to. */
  goal: number;
  /** Seconds until somebody can turn it again. */
  rest: number;
  /** Light falls on it. */
  isLit: boolean;
}
export interface Lock extends Vec2 {
  readonly room: number;
  readonly n: number;
  isLit: boolean;
}
/** Amber in the way: between two parts of a room, or in front of a door that nobody knows about. */
export interface Seam extends Rect, Vec2 {
  readonly room: number;
  readonly n: number;
  /** The passage that it hides. */
  readonly way: number | null;
  /** From 0 to 1, when nothing is left of it. */
  melted: number;
}
/** Light from one place to the next. */
export interface Ray {
  readonly from: Vec2;
  readonly to: Vec2;
}
interface Traced {
  rays: Ray[];
  lenses: Set<Lens>;
  locks: Set<Lock>;
  seams: Set<Seam>;
}
interface State {
  part: number;
  /** Which way every lens looks. */
  at: readonly number[];
  gone: ReadonlySet<Seam>;
}
export interface BeamWorld {
  readonly plan: Plan;
  readonly ground: Ground;
  /** Nothing is left of it. */
  melted(seam: Seam): void;
  /** Light fell on a lock, or left it. */
  lockTurned(lock: Lock): void;
  /** Light falls on all locks of a door. */
  solved(room: number): void;
}

/** From a place in the middle of a circle or outside it: how far a line goes until it meets the circle. */
function toCircle(from: Vec2, [dx, dz]: readonly [number, number], at: Vec2, r: number): number {
  const [x, z] = [at.x - from.x, at.z - from.z];
  const along = x * dx + z * dz;
  const off = x * x + z * z - along * along;
  if (along <= 0 || off > r * r) return Infinity;
  return Math.max(0, along - Math.sqrt(r * r - off));
}
/** How far a line goes until it enters a square. */
function toRect(from: Vec2, [dx, dz]: readonly [number, number], { x0, x1, z0, z1 }: Rect): number {
  let [near, far] = [0, Infinity];
  for (const [p, d, a, b] of [
    [from.x, dx, x0, x1],
    [from.z, dz, z0, z1],
  ] as const) {
    if (Math.abs(d) < 1e-9) {
      if (p < a || p > b) return Infinity;
      continue;
    }
    const [t0, t1] = [(a - p) / d, (b - p) / d];
    near = Math.max(near, Math.min(t0, t1));
    far = Math.min(far, Math.max(t0, t1));
  }
  return near <= far ? near : Infinity;
}
/** How far a line goes until it leaves a room. */
function toWall(from: Vec2, [dx, dz]: readonly [number, number], { round, ...room }: Area): number {
  if (round) {
    const [x, z] = [from.x - round.x, from.z - round.z];
    const b = x * dx + z * dz;
    return -b + Math.sqrt(Math.max(0, b * b - (x * x + z * z - round.r * round.r)));
  }
  const to = (p: number, d: number, a: number, b: number) =>
    Math.abs(d) < 1e-9 ? Infinity : ((d > 0 ? b : a) - p) / d;
  return Math.max(0, Math.min(to(from.x, dx, room.x0, room.x1), to(from.z, dz, room.z0, room.z1)));
}

/** Sunlight that lenses lead from one to the next, to the locks of a door and through amber. */
export class Beams {
  readonly lenses: Lens[] = [];
  readonly locks: Lock[] = [];
  readonly seams: Seam[] = [];
  private readonly world: BeamWorld;
  private readonly parts: Parts;
  private readonly rays = new Map<number, Ray[]>();
  private readonly solved = new Set<number>();

  constructor(world: BeamWorld) {
    this.world = world;
    this.parts = new Parts(world.ground);
    world.plan.rooms.forEach(({ lenses = [], locks = [], seams = [] }, room) => {
      lenses.forEach(({ x, z, to, at = 0, splits = 0, isSun = false }, n) => {
        const turns = (to ?? []).map((one) => headingTo({ x, z }, one));
        const heading = turns[at] ?? Math.PI;
        this.lenses.push({
          ...{ x, z, r: BEAM.radius, room, n, turns, splits, isSun },
          ...{ at, heading, goal: heading, rest: 0, isLit: false },
        });
      });
      locks.forEach(({ x, z }, n) => this.locks.push({ x, z, room, n, isLit: false }));
      const add = (rect: Rect, way: number | null) =>
        this.seams.push({
          ...rect,
          ...{ x: (rect.x0 + rect.x1) / 2, z: (rect.z0 + rect.z1) / 2 },
          ...{ room, n: this.seamsOf(room).length, way, melted: 0 },
        });
      for (const seam of seams) add(seam, null);
      world.plan.passages.forEach(({ from, isSealed, out, side }, way) => {
        if (!isSealed || from !== room) return;
        const { x, z } = SIDES[side];
        const at = { x: out.x - x * 0.9, z: out.z - z * 0.9 };
        add({ x0: at.x - 1.1, x1: at.x + 1.1, z0: at.z - 1.1, z1: at.z + 1.1 }, way);
      });
      if (lenses.length) this.shine(room);
    });
  }

  of(room: number): Lens[] {
    return this.lenses.filter((lens) => lens.room === room);
  }
  locksOf(room: number): Lock[] {
    return this.locks.filter((lock) => lock.room === room);
  }
  seamsOf(room: number): Seam[] {
    return this.seams.filter((seam) => seam.room === room);
  }
  /** All light in a room, from place to place. */
  raysOf(room: number): readonly Ray[] {
    return this.rays.get(room) ?? [];
  }
  isSolved(room: number): boolean {
    return this.solved.has(room);
  }
  /** Whether nothing is left of the amber in front of this door. */
  isFree(way: number): boolean {
    return this.seams.some((seam) => seam.way === way && seam.melted >= 1);
  }
  private openBy(room: number, gone: (seam: Seam) => boolean) {
    const seams = this.seamsOf(room);
    return (n: number) => !!seams[n] && gone(seams[n]);
  }
  private readonly isGone = ({ melted }: Seam) => melted >= 1;
  /** What molten seams of some rooms add to their ground. */
  ways(rooms: Iterable<number>): Area[] {
    return [...rooms].flatMap((room) =>
      this.seamsOf(room).flatMap((seam, n) =>
        seam.way === null && this.isGone(seam) ? [this.world.ground.gate(room, n)] : [],
      ),
    );
  }

  // ---------- Light ----------

  /** Where a lens would send light after the next blow. */
  preview(lens: Lens): readonly Ray[] {
    if (!lens.turns.length) return [];
    const next = lens.turns[(lens.at + 1) % lens.turns.length]!;
    const { rays } = this.trace(lens.room, (one) => (one === lens ? next : one.heading), this.isGone, lens);
    return rays.filter(({ from }) => from.x === lens.x && from.z === lens.z);
  }
  /** Follows light from all suns of a room, or only from one lens. */
  private trace(
    room: number,
    headingOf: (lens: Lens) => number,
    gone: (seam: Seam) => boolean,
    start: Lens | null = null,
  ): Traced {
    const { plan, ground } = this.world;
    const { suns = [], fittings } = plan.rooms[room]!;
    const lenses = this.of(room);
    const locks = this.locksOf(room);
    const seams = this.seamsOf(room).filter((seam) => !gone(seam));
    const pillars = fittings.filter(({ id }) => id === 'pillar');
    const found: Traced = { rays: [], lenses: new Set(), locks: new Set(), seams: new Set() };
    const go = (from: Vec2, heading: number, self: Lens | null): void => {
      const way = [Math.sin(heading), Math.cos(heading)] as const;
      let long = toWall(from, way, ground.rooms[room]!);
      let end: Lens | Lock | Seam | null = null;
      const meet = (far: number, what: Lens | Lock | Seam | null) => {
        if (far < long) [long, end] = [far, what];
      };
      for (const one of pillars) meet(toCircle(from, way, one, one.r), null);
      for (const one of seams) meet(toRect(from, way, one), one);
      for (const one of locks) meet(toCircle(from, way, one, BEAM.lock), one);
      for (const one of lenses) if (one !== self) meet(toCircle(from, way, one, one.r), one);
      const met = end as Lens | Lock | Seam | null;
      const isLens = met !== null && 'turns' in met;
      const to = isLens ? { x: met.x, z: met.z } : { x: from.x + way[0] * long, z: from.z + way[1] * long };
      found.rays.push({ from: { x: from.x, z: from.z }, to });
      if (!met) return;
      if (isLens) on(met);
      else if ('melted' in met) found.seams.add(met);
      else found.locks.add(met);
    };
    const on = (lens: Lens): void => {
      if (found.lenses.has(lens)) return;
      found.lenses.add(lens);
      go(lens, headingOf(lens), lens);
      if (lens.splits) go(lens, headingOf(lens) + lens.splits, lens);
    };
    if (start) {
      on(start);
      return found;
    }
    for (const sun of suns) go(sun, headingTo(sun, sun.to), null);
    for (const lens of lenses) if (lens.isSun) on(lens);
    return found;
  }
  /** Draws the light of a room again, and returns what it falls on. */
  private shine(room: number, isStill = true): Traced {
    const found = this.trace(room, ({ heading }) => heading, this.isGone);
    this.rays.set(room, found.rays);
    for (const lens of this.of(room)) lens.isLit = found.lenses.has(lens);
    for (const lock of this.locksOf(room)) {
      // Light that only swings past opens nothing.
      const isLit = found.locks.has(lock) && (isStill || lock.isLit);
      if (isLit === lock.isLit) continue;
      lock.isLit = isLit;
      this.world.lockTurned(lock);
    }
    return found;
  }

  step(room: number, dt: number): void {
    const lenses = this.of(room);
    if (!lenses.length) return;
    let isStill = true;
    for (const lens of lenses) {
      lens.rest = Math.max(0, lens.rest - dt);
      const left = lens.goal - lens.heading;
      if (!left) continue;
      const by = (lens.turns.length ? BEAM.turns : BEAM.swings) * dt;
      lens.heading = Math.abs(left) <= by ? lens.goal : lens.heading + Math.sign(left) * by;
      if (lens.heading !== lens.goal) isStill = false;
    }
    const { seams } = this.shine(room, isStill);
    if (!isStill) return;
    for (const seam of seams) {
      seam.melted = Math.min(1, seam.melted + dt / BEAM.melts);
      if (seam.melted < 1) continue;
      this.shine(room);
      this.world.melted(seam);
    }
    const locks = this.locksOf(room);
    if (this.solved.has(room) || !locks.length || !locks.every(({ isLit }) => isLit)) return;
    this.solved.add(room);
    this.world.solved(room);
  }
  /** Whether light falls on somebody this wide. */
  isOn(room: number, at: Vec2, r: number): boolean {
    return this.raysOf(room).some(({ from, to }) => {
      const long = distance(from, to);
      if (!long) return false;
      const [dx, dz] = [(to.x - from.x) / long, (to.z - from.z) / long];
      const along = Math.min(long, Math.max(0, (at.x - from.x) * dx + (at.z - from.z) * dz));
      return Math.hypot(from.x + dx * along - at.x, from.z + dz * along - at.z) < r + BEAM.half;
    });
  }

  // ---------- Turning them ----------

  /** The lens that somebody would turn now. One that has to rest is none. */
  before(at: Vec2, heading: number, room: number): Lens | null {
    let best: Lens | null = null;
    let least: number = BEAM.reach;
    for (const lens of this.lenses) {
      const far = distance(lens, at);
      if (lens.room !== room || lens.rest || far >= least) continue;
      if (Math.abs(angleDelta(heading, headingTo(at, lens))) > BEAM.ahead) continue;
      least = far;
      best = lens;
    }
    return best;
  }
  /** To its next way. In a fight its light swings through whoever it is meant for, and a bit further. */
  turn(lens: Lens, towards: Vec2 | null): void {
    const { turns } = lens;
    if (turns.length) {
      lens.rest = BEAM.rests;
      lens.at = (lens.at + 1) % turns.length;
      lens.goal = lens.heading + angleDelta(lens.heading, turns[lens.at]!);
      return;
    }
    lens.rest = BEAM.sleeps;
    const by = towards ? angleDelta(lens.heading, headingTo(lens, towards)) : Math.PI / 2;
    lens.goal = lens.heading + by + (Math.sign(by) || 1) * BEAM.past;
  }

  // ---------- The way ----------

  /**
   * The lens to turn next, for the locks or to get to a place. It tries every order, the shortest first, so it is also
   * how a test knows that nobody can get stuck. Null when nothing leads there, or nothing is left to do.
   */
  next(room: number, hero: Vec2, to: Vec2 | null = null): Lens | null {
    const lenses = this.of(room);
    if (!lenses.length) return null;
    // Somebody asks with every step, and the answer only changes when something moved.
    const goal = to && this.parts.at(room, to);
    const gone = this.seamsOf(room).map(this.isGone).join();
    const key = `${room} ${goal} ${this.parts.at(room, hero)} ${lenses.map(({ at }) => at).join()} ${gone}`;
    const known = this.known.get(key);
    if (known !== undefined) return known;
    const found = this.search(room, hero, goal);
    this.known.set(key, found);
    return found;
  }
  private readonly known = new Map<string, Lens | null>();
  private search(room: number, hero: Vec2, goal: number | null): Lens | null {
    const lenses = this.of(room).filter(({ turns }) => turns.length);
    if (!lenses.length) return null;
    const seams = this.seamsOf(room);
    const locks = this.locksOf(room);
    /** What light does when somebody gives it the time. */
    const settle = (at: readonly number[], before: ReadonlySet<Seam>) => {
      const gone = new Set(before);
      for (;;) {
        const light = this.trace(
          room,
          (lens) => lens.turns[at[lens.n]!]!,
          (seam) => gone.has(seam),
        );
        if (!light.seams.size) return { gone, light };
        for (const seam of light.seams) gone.add(seam);
      }
    };
    const first: State = {
      part: this.parts.at(room, hero),
      at: this.of(room).map((lens) => lens.at),
      gone: new Set(seams.filter(this.isGone)),
    };
    const queue: { state: State; lens: Lens | null }[] = [{ state: first, lens: null }];
    const seen = new Set<string>();
    for (const { state, lens } of queue) {
      const { gone, light } = settle(state.at, state.gone);
      const parts = this.parts.reach(
        room,
        state.part,
        this.openBy(room, (seam) => gone.has(seam)),
      );
      if (goal === null ? light.locks.size === locks.length : parts.has(goal)) return lens;
      const name = `${Math.min(...parts)} ${state.at.join('')} ${seams.map((seam) => (gone.has(seam) ? 1 : 0)).join('')}`;
      if (seen.has(name)) continue;
      seen.add(name);
      for (const other of lenses) {
        const part = this.parts.at(room, other);
        if (!parts.has(part)) continue;
        const at = state.at.map((one, n) => (n === other.n ? (one + 1) % other.turns.length : one));
        queue.push({ state: { part, at, gone }, lens: lens ?? other });
      }
    }
    return null;
  }
  /** The next place to walk to on the way to another one. */
  towards(room: number, from: Vec2, to: Vec2): Vec2 {
    return this.parts.towards(room, from, to, this.openBy(room, this.isGone));
  }
  /** Whether somebody can walk there now. */
  reaches(room: number, from: Vec2, to: Vec2): boolean {
    const { parts } = this;
    return parts.reach(room, parts.at(room, from), this.openBy(room, this.isGone)).has(parts.at(room, to));
  }
}
