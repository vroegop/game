import { CASK } from '../data';
import { angleDelta, clamp, distance, distanceToLine, headingTo, type Vec2 } from '../math';
import { keepOn, standsOn, type Area, type Fitting, type Plan } from './plan';

export interface Plate extends Vec2 {
  readonly room: number;
  cask: Cask | null;
}
export interface Cask extends Vec2 {
  readonly room: number;
  /** Where it was one step ago, to draw in between. */
  readonly previous: Vec2;
  /** Where the next one comes from. */
  readonly home: Vec2;
  /** The way that it rolled last, and its speed when it goes on by itself. */
  heading: number;
  speed: number;
  /** Paces that it ever rolled, for how it turns. */
  rolled: number;
  /** Seconds until there is another one, after it broke or got lost. */
  gone: number;
  plate: Plate | null;
  /** Foes that it ran over on its way. */
  readonly struck: unknown[];
}

/** What casks need to know of the dungeon, and what they do to it. */
export interface CaskWorld {
  readonly plan: Plan;
  /** Between the walls of every room. */
  readonly rooms: readonly Area[];
  /** What a cask may be meant for: a crack, or somebody who stands there. */
  marks(room: number): Vec2[];
  solid(): readonly Fitting[];
  /** Somebody stands in its way. Returns whether the cask breaks on them. */
  meets(cask: Cask): boolean;
  /** It hit a wall here. Returns whether it breaks. */
  bumps(cask: Cask, at: Vec2): boolean;
  pushed(cask: Cask): void;
  broke(cask: Cask): void;
  lost(cask: Cask): void;
  taken(plate: Plate): void;
}

/** How a cask rolls when it leaves a blow: a little faster than it has to. */
const LEAST = 1.2;

/** Casks that are pushed and rolled, and the plates that they hold down. */
export class Casks {
  readonly list: Cask[] = [];
  readonly plates: Plate[] = [];
  private readonly world: CaskWorld;
  /** Where a cask can lie, so that the hero always fits behind it, and where it can be pushed to. */
  private readonly inside: Area[];
  private readonly pushable: (readonly Area[])[];

  constructor(world: CaskWorld) {
    this.world = world;
    const smaller = ({ x0, z0, x1, z1, round }: Area, by: number): Area => ({
      x0: x0 + by,
      z0: z0 + by,
      x1: x1 - by,
      z1: z1 - by,
      ...(round && { round: { ...round, r: round.r - by } }),
    });
    this.inside = world.rooms.map((room) => smaller(room, CASK.margin));
    this.pushable = world.plan.rooms.map(
      ({ walk }, n) => walk?.map((area) => smaller(area, CASK.margin + 0.5)) ?? [this.inside[n]!],
    );
    world.plan.rooms.forEach(({ casks = [], plates = [] }, room) => {
      for (const at of plates) this.plates.push({ ...at, room, cask: null });
      for (const { x, z } of casks)
        this.list.push({
          ...{ x, z, room, home: { x, z }, previous: { x, z }, heading: Math.PI / 2, speed: 0 },
          ...{ rolled: 0, gone: 0, plate: null, struck: [] },
        });
    });
  }

  platesOf(room: number): Plate[] {
    return this.plates.filter((plate) => plate.room === room);
  }
  /** Casks of a room that can still be moved. */
  loose(room: number): Cask[] {
    return this.list.filter((cask) => cask.room === room && !cask.plate && !cask.gone);
  }
  /** What stands in the way of everybody. */
  get standing(): Cask[] {
    return this.list.filter(({ gone }) => !gone);
  }

  begin(): void {
    for (const { previous, x, z } of this.list) Object.assign(previous, { x, z });
  }

  /** Somebody walked into casks. They give way, and hold back who pushes. */
  pushedBy(p: Vec2, radius: number, amount: number, dt: number): void {
    const reach = radius + CASK.radius;
    for (const cask of this.list) {
      if (cask.gone) continue;
      const d = distance(cask, p);
      if (d >= reach || d < 1e-4) continue;
      const [nx, nz] = [(cask.x - p.x) / d, (cask.z - p.z) / d];
      if (!cask.plate && amount && !cask.speed) {
        const far = Math.min(reach - d, CASK.pushed * amount * dt);
        const turns = Math.floor(cask.rolled);
        this.shift(cask, nx * far, nz * far);
        if (Math.floor(cask.rolled) > turns) this.world.pushed(cask);
        keepOn(this.pushable[cask.room]!, cask, 0);
        this.apart(cask);
        this.settle(cask);
      }
      const left = Math.max(0.001, distance(cask, p));
      if (left < reach) {
        p.x = cask.x - ((cask.x - p.x) / left) * reach;
        p.z = cask.z - ((cask.z - p.z) / left) * reach;
      }
    }
  }
  /** The cask that a blow in this direction rolls away. */
  before(p: Vec2, heading: number, room: number): Cask | null {
    let best: Cask | null = null;
    let least: number = CASK.reach;
    for (const cask of this.list) {
      if (cask.gone || cask.plate || cask.room !== room) continue;
      const d = distance(cask, p);
      if (d >= least || Math.abs(angleDelta(heading, headingTo(p, cask))) > CASK.aside) continue;
      least = d;
      best = cask;
    }
    return best;
  }
  /** Which way it rolls after a blow from here, and what it turns to when something is close to that line. */
  aim(cask: Cask, from: Vec2): { heading: number; mark: Vec2 | null } {
    const wanted = headingTo(from, cask);
    let heading = wanted;
    let aimed: Vec2 | null = null;
    let most: number = CASK.aims;
    const plates = this.platesOf(cask.room).filter((plate) => !plate.cask);
    for (const mark of [...plates, ...this.world.marks(cask.room)]) {
      if (distance(mark, cask) < 0.5) continue;
      const to = headingTo(cask, mark);
      const off = Math.abs(angleDelta(wanted, to));
      if (off >= most) continue;
      most = off;
      heading = to;
      aimed = mark;
    }
    return { heading, mark: aimed };
  }
  /** Rolls a cask away from somebody. It turns a little to what it may be meant for. */
  roll(cask: Cask, from: Vec2, power = 1): void {
    cask.heading = this.aim(cask, from).heading;
    cask.speed = CASK.rolled * power;
    cask.struck.length = 0;
  }
  break(cask: Cask): void {
    if (cask.gone) return;
    this.world.broke(cask);
    this.remove(cask);
  }
  private remove(cask: Cask): void {
    cask.gone = CASK.again;
    cask.speed = 0;
  }

  step(dt: number): void {
    for (const cask of this.list) {
      if (cask.gone) {
        cask.gone = Math.max(0, cask.gone - dt);
        if (!cask.gone) this.comeBack(cask);
      } else if (cask.speed) this.fly(cask, dt);
    }
  }
  private comeBack(cask: Cask): void {
    const { x, z } = cask.home;
    Object.assign(cask, { x, z, rolled: 0 });
    Object.assign(cask.previous, { x, z });
    this.apart(cask);
  }

  private fly(cask: Cask, dt: number): void {
    const far = cask.speed * dt;
    this.shift(cask, Math.sin(cask.heading) * far, Math.cos(cask.heading) * far);
    cask.speed = Math.max(0, cask.speed - CASK.slows * dt);
    if (this.settle(cask)) return;
    if (cask.speed > CASK.hurts && this.world.meets(cask)) return this.break(cask);
    this.turnAtWalls(cask);
    if (cask.gone) return;
    this.apart(cask);
    if (cask.speed > LEAST) return;
    cask.speed = 0;
    // Nothing can lie in a channel.
    if (!standsOn([...this.pushable[cask.room]!], cask, -0.6)) {
      this.world.lost(cask);
      this.remove(cask);
    }
  }
  private shift(cask: Cask, x: number, z: number): void {
    cask.x += x;
    cask.z += z;
    const far = Math.hypot(x, z);
    if (far < 1e-5) return;
    cask.rolled += far;
    if (!cask.speed) cask.heading = Math.atan2(x, z);
  }
  /** A plate takes what comes close. */
  private settle(cask: Cask): boolean {
    const plate = this.plates.find(
      (one) => one.room === cask.room && !one.cask && this.passes(cask, one) < CASK.plate,
    );
    if (!plate) return false;
    plate.cask = cask;
    cask.plate = plate;
    cask.speed = 0;
    cask.x = plate.x;
    cask.z = plate.z;
    this.world.taken(plate);
    return true;
  }
  /** How close it came in this step, because it can be fast. */
  private passes(cask: Cask, at: Vec2): number {
    return Math.min(distance(cask, at), distanceToLine(at, cask.previous, cask));
  }
  private turnAtWalls(cask: Cask): void {
    const { x, z } = cask;
    keepOn([this.inside[cask.room]!], cask, 0);
    const [dx, dz] = [cask.x - x, cask.z - z];
    const off = Math.hypot(dx, dz);
    if (off < 1e-4) return;
    const [nx, nz] = [dx / off, dz / off];
    const wall = { x: cask.x - nx * CASK.margin, z: cask.z - nz * CASK.margin };
    if (cask.speed > CASK.hurts && this.world.bumps(cask, wall)) return this.break(cask);
    const [vx, vz] = [Math.sin(cask.heading), Math.cos(cask.heading)];
    const into = Math.min(0, vx * nx + vz * nz);
    const [ox, oz] = [vx - into * (1 + CASK.bounce) * nx, vz - into * (1 + CASK.bounce) * nz];
    cask.heading = Math.atan2(ox, oz);
    cask.speed *= clamp(Math.hypot(ox, oz), 0, 1);
  }
  /** Out of pillars and other casks. */
  private apart(cask: Cask): void {
    const others = this.list.filter((one) => one !== cask && !one.gone && one.room === cask.room);
    const around = [...this.world.solid(), ...others.map(({ x, z }) => ({ x, z, r: CASK.radius }))];
    for (const { x, z, r } of around) {
      const d = distance(cask, { x, z });
      const reach = r + CASK.radius;
      if (d >= reach || d < 1e-4) continue;
      cask.x = x + ((cask.x - x) / d) * reach;
      cask.z = z + ((cask.z - z) / d) * reach;
      if (cask.speed) {
        cask.speed *= 0.45;
        cask.heading = headingTo({ x, z }, cask);
      }
    }
  }
}
