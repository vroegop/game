import { BELL } from '../data';
import { angleDelta, distance, headingTo, type Vec2 } from '../math';
import { Parts } from './parts';
import type { Area, BellPlace, BellSign, Crossing, Ground, Plan } from './plan';

export interface Bell extends Vec2 {
  readonly r: number;
  readonly room: number;
  /** Its place in the list of its room, which songs name. */
  readonly n: number;
  readonly does: BellPlace['does'];
  readonly sign: BellSign | null;
  /** Seconds until it can ring again. */
  rest: number;
}
/** What a stroke did: the next one of a song, a wrong one, water that moved, or everybody stands still. */
export type Stroke = 'right' | 'wrong' | 'done' | 'tide' | 'alarm';
interface State {
  part: number;
  isHigh: boolean;
  /** How many bells of the song rang already. */
  sung: number;
}

/** Bells, the songs that open doors, and the water that some of them command. */
export class Bells {
  readonly list: Bell[] = [];
  private readonly plan: Plan;
  private readonly ground: Ground;
  private readonly parts: Parts;
  private readonly sung = new Map<number, number>();
  private readonly high = new Set<number>();

  constructor(plan: Plan, ground: Ground) {
    this.plan = plan;
    this.ground = ground;
    this.parts = new Parts(ground);
    plan.rooms.forEach(({ bells = [], water }, room) => {
      bells.forEach(({ x, z, does, sign = null }, n) =>
        this.list.push({ x, z, r: BELL.radius, room, n, does, sign, rest: 0 }),
      );
      if (water?.isHigh) this.high.add(room);
    });
  }

  of(room: number): Bell[] {
    return this.list.filter((bell) => bell.room === room);
  }
  /** The bells of a door in their order. */
  songOf(room: number): Bell[] {
    const bells = this.of(room);
    return (this.plan.rooms[room]?.song ?? []).map((n) => bells[n]!);
  }
  /** How many of them rang in the right order. */
  sungIn(room: number): number {
    return this.sung.get(room) ?? 0;
  }
  isSolved(room: number): boolean {
    const { song } = this.plan.rooms[room]!;
    return !!song && this.sungIn(room) >= song.length;
  }
  isHigh(room: number): boolean {
    return this.high.has(room);
  }
  private openBy(room: number, isHigh: boolean) {
    const { crossings = [] } = this.plan.rooms[room]!;
    return (n: number) => isHigh === (crossings[n]!.kind === 'raft');
  }
  /** Whether somebody can go over. */
  isOpen(room: number, { kind }: Crossing): boolean {
    return this.isHigh(room) === (kind === 'raft');
  }
  /** What the water of some rooms adds to their ground. */
  ways(rooms: Iterable<number>): Area[] {
    return [...rooms].flatMap((room) =>
      (this.plan.rooms[room]!.crossings ?? []).flatMap((one, n) =>
        this.isOpen(room, one) ? [this.ground.gate(room, n)] : [],
      ),
    );
  }

  step(dt: number): void {
    for (const bell of this.list) bell.rest = Math.max(0, bell.rest - dt);
  }
  /** The bell that somebody would strike now. One that has no voice yet is none. */
  before(at: Vec2, heading: number, room: number): Bell | null {
    let best: Bell | null = null;
    let least: number = BELL.reach;
    for (const bell of this.list) {
      const far = distance(bell, at);
      if (bell.room !== room || bell.rest || far >= least) continue;
      if (Math.abs(angleDelta(heading, headingTo(at, bell))) > BELL.ahead) continue;
      least = far;
      best = bell;
    }
    return best;
  }
  ring(bell: Bell): Stroke {
    const { room, does, n } = bell;
    bell.rest = does === 'alarm' ? BELL.sleeps : BELL.rests;
    if (does === 'alarm') return 'alarm';
    if (does === 'tide') {
      if (!this.high.delete(room)) this.high.add(room);
      return 'tide';
    }
    const song = this.plan.rooms[room]!.song!;
    const sung = this.sungIn(room);
    // When it is over, its bells are only there to play with.
    if (sung >= song.length) return 'right';
    if (song[sung] === n) {
      this.sung.set(room, sung + 1);
      return sung + 1 === song.length ? 'done' : 'right';
    }
    // The first bell of a song always begins it again.
    this.sung.set(room, song[0] === n ? 1 : 0);
    return 'wrong';
  }

  // ---------- The way ----------

  /**
   * The bell to strike next, for the song or to get to a place. It tries every order, the shortest first, so it is also
   * how a test knows that nobody can get stuck. Null when nothing leads there, or nothing is left to do.
   */
  next(room: number, hero: Vec2, to: Vec2 | null = null, start?: Partial<State>): Bell | null {
    if (!this.of(room).length) return null;
    const song = this.songOf(room);
    const first: State = {
      part: this.parts.at(room, hero),
      isHigh: this.isHigh(room),
      sung: this.sungIn(room),
      ...start,
    };
    const goal = to && this.parts.at(room, to);
    const queue: { state: State; bell: Bell | null }[] = [{ state: first, bell: null }];
    const seen = new Set<string>();
    for (const { state, bell } of queue) {
      const { isHigh, sung } = state;
      const parts = this.parts.reach(room, state.part, this.openBy(room, isHigh));
      if (goal === null ? sung >= song.length : parts.has(goal)) return bell;
      const name = `${Math.min(...parts)} ${isHigh} ${sung}`;
      if (seen.has(name)) continue;
      seen.add(name);
      for (const other of this.of(room)) {
        const part = this.parts.at(room, other);
        if (!parts.has(part) || other.does === 'alarm') continue;
        if (other.does === 'song' && song[sung] !== other) continue;
        const then =
          other.does === 'tide' ? { part, isHigh: !isHigh, sung } : { part, isHigh, sung: sung + 1 };
        queue.push({ state: then, bell: bell ?? other });
      }
    }
    return null;
  }
  /** The next place to walk to on the way to another one. */
  towards(room: number, from: Vec2, to: Vec2): Vec2 {
    return this.parts.towards(room, from, to, this.openBy(room, this.isHigh(room)));
  }
  /** Whether somebody can walk there with the water as it is. */
  reaches(room: number, from: Vec2, to: Vec2): boolean {
    const { parts } = this;
    return parts
      .reach(room, parts.at(room, from), this.openBy(room, this.isHigh(room)))
      .has(parts.at(room, to));
  }
}
