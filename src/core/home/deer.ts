import { DEER, DEER_GROUPS, QUARRIES, VILLAGE, WHITE_STAG, entries, type QuarryId } from '../data';
import { angleDelta, clamp, damp, distance, headingTo, type Vec2 } from '../math';
import { Rng } from '../rng';
import type { Eyes } from '../rules/stalk';
import { findPath } from '../rules/path';
import { levelOf } from '../rules/skills';
import { Body, pushOut } from '../sim/body';
import { strideTo, type GrazePose } from './grazing';
import type { HomeSim } from './home';
import { HOME_RIVER } from './island';
import { inlandAt, isletAt, landAt } from './sea';
import { SQUARE } from './villageLayout';

export interface DeerState {
  /** Those that are not there until the next morning, by number. */
  gone: number[];
  /** Whether the white stag walks on the isle today. */
  white: boolean;
}
export const newDeer = (): DeerState => ({ gone: [], white: false });

/** Only groups this close to the hero move. */
const LIVE = 100;
export const DEER_RADIUS = 0.5;
/** Points that they look at for a way around trees and rocks, and ways that a group tries when it runs. */
const SEARCH = 7000;
const WAYS = 4;
/** How far apart they stand. */
const APART = 2.6;
/** Radians a second. */
const TURN = { walk: 1.7, run: 4.5 };
/** From the arrow until only what it gives is left. */
export const DEER_FALL_SECONDS = 1.7;
/** Seconds that the white stag bows. */
const BOW_SECONDS = 2.6;

export class Deer {
  readonly number: number;
  readonly quarry: QuarryId;
  readonly isWhite: boolean;
  readonly group: DeerGroup;
  readonly body: Body;
  pose: GrazePose = 'graze';
  /** How sure it is that somebody is there, from 0 to 1. At 1 the whole group runs. */
  alarm = 0;
  /** Seconds that it still looks around. */
  looksFor = 0;
  /** How deep it is in the water, from 0 to 1. */
  depth = 0;
  /** Seconds since it fell. Null while it stands. */
  fallen: number | null = null;
  gone: boolean;
  goal: Vec2 | null = null;
  /** The corners on the way there, around what stands in between. */
  way: Vec2[] = [];
  stays = 0;
  /** An arrow is on its way, or it bows: it stands still. */
  held = 0;

  constructor(number: number, quarry: QuarryId, group: DeerGroup, gone: boolean, isWhite: boolean) {
    this.number = number;
    this.quarry = quarry;
    this.group = group;
    this.gone = gone;
    this.isWhite = isWhite;
    this.body = new Body(group.at);
  }
  get stands(): boolean {
    return !this.gone && this.fallen === null;
  }
  get coat(): number {
    return this.isWhite ? 2 : this.number % 2;
  }
  get flees(): boolean {
    return this.pose === 'run';
  }
  get eyes(): Eyes {
    const { pose } = this;
    return {
      position: this.body.position,
      yaw: this.body.yaw,
      head: pose === 'graze' ? 'down' : pose === 'look' ? 'looks' : 'up',
    };
  }
}
export interface DeerGroup {
  readonly list: number;
  /** The middle of where they graze. */
  at: Vec2;
  deer: Deer[];
  /** Seconds until they walk on, and until they forget a fright. */
  staysFor: number;
  wary: number;
}

/** Deer and stags: rare, shy, and always somewhere near the water. They cannot be kept. */
export class DeerHerds {
  readonly list: readonly DeerGroup[];
  readonly white: DeerGroup;
  private readonly home: HomeSim;
  /** Their own, so that where they walk changes nothing else in the world. */
  private rng = new Rng(0);

  constructor(home: HomeSim, { gone, white }: DeerState) {
    this.home = home;
    let number = 0;
    const group = (list: number, who: readonly QuarryId[], isWhite: boolean): DeerGroup => {
      const made: DeerGroup = { list, at: { x: 0, z: 0 }, deer: [], staysFor: 0, wary: 0 };
      for (const quarry of who) {
        made.deer.push(new Deer(number, quarry, made, isWhite ? !white : gone.includes(number), isWhite));
        number += 1;
      }
      return made;
    };
    const groups = DEER_GROUPS.map((who, i) => group(i, who, false));
    this.white = group(groups.length, ['stag'], true);
    this.list = [...groups, this.white];
    this.settle();
  }
  save(): DeerState {
    return {
      gone: this.all.filter((deer) => deer.gone && !deer.isWhite).map(({ number }) => number),
      white: !this.white.deer[0]!.gone,
    };
  }
  get all(): Deer[] {
    return this.list.flatMap(({ deer }) => deer);
  }
  /** Groups with somebody in them, the closest to a place first. */
  by(p: Vec2): DeerGroup[] {
    return this.list
      .filter(({ deer }) => deer.some(({ stands }) => stands))
      .sort((a, b) => distance(a.at, p) - distance(b.at, p));
  }

  /** A new morning: everybody is there again, and now and then somebody special. */
  dawn(): void {
    for (const deer of this.all) {
      deer.gone = deer.isWhite;
      deer.fallen = null;
    }
    this.settle();
    const level = levelOf(this.home.player.xp.hunting).level;
    if (level < WHITE_STAG.level || !this.rng.chance(WHITE_STAG.chance)) return;
    this.white.deer[0]!.gone = false;
    this.home.events.emit('whiteStagSeen', undefined);
  }
  /** Every group gets a place for the day. */
  private settle(): void {
    this.rng = new Rng(77 + this.home.player.energy.nights * 131);
    const taken: Vec2[] = [];
    for (const group of this.list) {
      const at = this.byRiver(taken);
      taken.push(at);
      this.bring(group, at);
    }
  }
  private byRiver(taken: readonly Vec2[]): Vec2 {
    const { rng } = this;
    let best: Vec2 = { x: 0, z: 0 };
    for (let tries = 0; tries < 60; tries++) {
      const point = rng.pick(HOME_RIVER.points);
      const at = HOME_RIVER.bank(point, rng.chance(0.5) ? 1 : -1, rng.range(3, DEER.byWater));
      if (!this.isQuiet(at, DEER.shy)) continue;
      best = at;
      if (taken.every((other) => distance(other, at) > 70)) break;
    }
    return best;
  }
  /** Puts a group somewhere else, where nobody sees it. */
  bring(group: DeerGroup, at: Vec2): void {
    const { rng } = this;
    group.at = at;
    group.wary = 0;
    group.staysFor = rng.range(...DEER.staysFor);
    group.deer.forEach((deer, i) => {
      const angle = i * 2.4 + rng.range(0, 1);
      const far = i ? 2.4 + i * 0.8 : 0;
      const spot = { x: at.x + Math.cos(angle) * far, z: at.z + Math.sin(angle) * far };
      deer.body.place(this.isOpen(spot) ? spot : at, rng.range(0, Math.PI * 2));
      deer.alarm = deer.looksFor = deer.held = deer.depth = 0;
      deer.goal = null;
      deer.pose = 'graze';
      deer.stays = rng.range(2, 7);
    });
  }
  /** A place for them between two distances from somebody, as close to the water as there is. */
  groundNear(group: DeerGroup, p: Vec2, [least, most]: readonly [number, number]): Vec2 | null {
    const { rng } = this;
    let best: Vec2 | null = null;
    let lowest = Infinity;
    for (let tries = 0; tries < 70; tries++) {
      const angle = rng.range(0, Math.PI * 2);
      const far = rng.range(least, most);
      const at = { x: p.x + Math.sin(angle) * far, z: p.z + Math.cos(angle) * far };
      if (!this.isQuiet(at, DEER.shy) || landAt(at) !== landAt(p)) continue;
      const water = HOME_RIVER.edge(at.x, at.z, 40);
      const crowded = this.isFree(at, group) ? 0 : 60;
      const score = Math.max(0, water - DEER.byWater) + rng.range(0, 12) + crowded;
      if (score >= lowest) continue;
      lowest = score;
      best = at;
    }
    return best;
  }

  // ---------- Where they go ----------

  /** Dry, with nothing in the way. */
  private isOpen(at: Vec2): boolean {
    return this.home.drops.canGrowAt(at) && !isletAt(at);
  }
  /** Far from the other groups that somebody is left of. */
  private isFree(at: Vec2, group: DeerGroup): boolean {
    return this.list.every(
      (other) =>
        other === group || !other.deer.some(({ stands }) => stands) || distance(other.at, at) > DEER.apart,
    );
  }
  /** Open, and far from everybody. */
  private isQuiet(at: Vec2, from: number): boolean {
    return (
      this.isOpen(at) &&
      distance(at, SQUARE) > VILLAGE.keeps + 12 &&
      this.home.camps.used.every((camp) => distance(camp, at) > from + Math.max(0, camp.radius - 14))
    );
  }
  /** They swim through the river, but never into the sea. */
  private isWay(from: Vec2, to: Vec2): boolean {
    const steps = Math.ceil(distance(from, to) / 2);
    for (let i = 1; i < steps; i++) {
      const k = i / steps;
      if (inlandAt(from.x + (to.x - from.x) * k, from.z + (to.z - from.z) * k) < 2) return false;
    }
    return true;
  }

  /** The whole group runs, away from somebody. */
  flee(group: DeerGroup, from: Vec2): void {
    if (group.deer.some((deer) => deer.stands && deer.flees && deer.goal)) return;
    const leader = group.deer.find((deer) => deer.stands && !deer.held);
    const { to, way } = (leader && this.wayOut(group, leader.body.position, from)) ?? {
      to: group.at,
      way: [],
    };
    group.at = to;
    group.wary = DEER.wary;
    group.staysFor = this.rng.range(...DEER.staysFor);
    group.deer.forEach((deer, i) => {
      if (!deer.stands || deer.held) return;
      const angle = i * 2.2;
      const spot = { x: to.x + Math.cos(angle) * i * 2.4, z: to.z + Math.sin(angle) * i * 2.4 };
      deer.alarm = 1;
      // They all follow the first one.
      this.send(deer, this.isOpen(spot) ? spot : to, 'run', way.slice(0, -1));
    });
    this.home.events.emit('deerFlees', { at: { ...group.deer[0]!.body.position } });
  }

  /** Somewhere quiet, as far away from somebody as it takes, and how to get there. */
  private wayOut(group: DeerGroup, at: Vec2, from: Vec2): { to: Vec2; way: Vec2[] } | null {
    const { rng } = this;
    const away = headingTo(from, at);
    let ways = 0;
    let any: { to: Vec2; way: Vec2[] } | null = null;
    for (let tries = 0; tries < 60 && ways < WAYS; tries++) {
      const turn = (tries % 2 ? 1 : -1) * Math.min(tries * 0.05, 2.2) + rng.range(-0.2, 0.2);
      const far = rng.range(...DEER.flees) * (tries > 30 ? 0.7 : 1);
      const to = { x: at.x + Math.sin(away + turn) * far, z: at.z + Math.cos(away + turn) * far };
      if (!this.isQuiet(to, tries > 30 ? 30 : DEER.shy - 8) || !this.isWay(at, to)) continue;
      // Without a better way they run to others after all.
      if (tries <= 30 && !this.isFree(to, group)) continue;
      ways += 1;
      const way = this.find(at, to);
      // Not past the one that it runs from.
      if (!way) continue;
      any = { to, way };
      if (Math.cos(angleDelta(headingTo(at, way[1] ?? to), away)) > -0.3) return any;
    }
    return any;
  }

  // ---------- Every step ----------

  step(dt: number): void {
    const { hero } = this.home;
    for (const group of this.list) {
      for (const { body } of group.deer) body.begin();
      if (distance(group.at, hero.position) > LIVE && !group.deer.some(({ flees }) => flees)) continue;
      this.stepGroup(group, dt);
    }
  }
  private stepGroup(group: DeerGroup, dt: number): void {
    group.wary = Math.max(0, group.wary - dt);
    group.staysFor -= dt;
    if (group.staysFor <= 0) this.wander(group);
    for (const deer of group.deer) this.stepDeer(deer, dt);
  }
  /** Time for other grass, a little further along the water. */
  private wander(group: DeerGroup): void {
    const { rng } = this;
    group.staysFor = rng.range(...DEER.staysFor);
    const at = this.groundNear(group, group.at, [8, 20]);
    if (at && this.isWay(group.at, at)) group.at = at;
  }
  private stepDeer(deer: Deer, dt: number): void {
    const { body } = deer;
    if (deer.fallen !== null) {
      deer.fallen += dt;
      if (deer.fallen >= DEER_FALL_SECONDS) this.leave(deer);
      return;
    }
    if (deer.gone) return;
    const isWet = HOME_RIVER.edge(body.position.x, body.position.z, 2) < 0;
    deer.depth = damp(deer.depth, isWet ? 1 : 0, 6, dt);
    if (deer.held > 0) {
      deer.held -= dt;
      return;
    }
    if (deer.flees && deer.goal) return this.walk(deer, deer.goal, dt);
    if (deer.looksFor > 0) {
      deer.looksFor -= dt;
      // In the water it goes on to the other side first.
      if (!isWet || !deer.goal) {
        deer.pose = 'look';
        return;
      }
    }
    if (deer.goal) {
      deer.pose = 'walk';
      return this.walk(deer, deer.goal, dt);
    }
    deer.stays -= dt;
    if (deer.stays <= 0) this.choose(deer);
    else if (deer.pose === 'look') this.rest(deer);
  }
  private choose(deer: Deer): void {
    const { rng } = this;
    const { group, body } = deer;
    const strays = distance(body.position, group.at) > DEER.roams + 2;
    if (strays || rng.chance(0.5))
      for (let tries = 0; tries < 8; tries++) {
        const angle = rng.range(0, Math.PI * 2);
        const far = DEER.roams * Math.sqrt(rng.next());
        const to = { x: group.at.x + Math.cos(angle) * far, z: group.at.z + Math.sin(angle) * far };
        const isTaken = group.deer.some(
          (other) =>
            other !== deer && other.stands && distance(other.goal ?? other.body.position, to) < APART,
        );
        if (!isTaken && this.isOpen(to) && this.isWay(body.position, to)) return this.send(deer, to, 'walk');
      }
    // Head down and head up take turns, so a hunter can count on it.
    deer.pose = deer.pose === 'graze' ? 'idle' : 'graze';
    deer.stays = deer.pose === 'graze' ? rng.range(5, 9) : rng.range(2, 3.4);
  }
  private rest(deer: Deer): void {
    deer.goal = null;
    deer.pose = 'graze';
    deer.stays = this.rng.range(4, 8);
  }
  private send(deer: Deer, to: Vec2, pose: 'walk' | 'run', way?: Vec2[]): void {
    deer.goal = to;
    deer.way = this.join(deer.body.position, to, way);
    deer.pose = pose;
    deer.looksFor = 0;
    // Whatever is in the way, it does not try forever. The river takes time.
    deer.stays = (2 * distance(deer.body.position, to)) / DEER[pose] + 8;
  }
  /** The corners to somewhere, or the last part of the way of another that can be reached in a straight line. */
  private join(from: Vec2, to: Vec2, way?: readonly Vec2[]): Vec2[] {
    const { wilds } = this.home;
    for (let i = (way?.length ?? 0) - 1; i >= 0; i--)
      if (wilds.clearLine(from, way![i]!)) return way!.slice(i);
    return this.find(from, to)?.slice(0, -1) ?? [];
  }
  /** From the closest place with room, because whoever touches a rock could start inside it. */
  private find(from: Vec2, to: Vec2): Vec2[] | null {
    const { wilds } = this.home;
    const start = wilds.freeSpot(from, 5) ?? from;
    const way = findPath(wilds, start, to, SEARCH);
    return way && [start, ...way];
  }
  private walk(deer: Deer, goal: Vec2, dt: number): void {
    const { body, pose } = deer;
    const { player } = this.home;
    const run = Math.max(DEER.run, 6 * player.pace * DEER.faster);
    const dry = pose === 'run' ? run : DEER.walk;
    const speed = Math.min(dry, deer.depth > 0.5 ? DEER.swim : dry);
    deer.stays -= dt;
    if (distance(body.position, goal) < 0.7 || deer.stays <= 0) {
      if (pose === 'run') deer.alarm = 0;
      return this.rest(deer);
    }
    const [corner] = deer.way;
    if (corner && distance(body.position, corner) < (pose === 'run' ? 1.6 : 0.6)) deer.way.shift();
    const next = strideTo(body, deer.way[0] ?? goal, speed, pose === 'run' ? TURN.run : TURN.walk, dt);
    // In a flight they do not hold each other up.
    if (pose !== 'run')
      pushOut(
        next,
        DEER_RADIUS,
        deer.group.deer
          .filter((other) => other !== deer && other.stands)
          .map(({ body: { position } }) => ({ ...position, r: 0.5 })),
      );
    this.home.keepOutDry(next, DEER_RADIUS);
    if (inlandAt(next.x, next.z) < 1.5) return this.rest(deer);
    Object.assign(body.position, next);
  }

  // ---------- What a hunter does to them ----------

  /** An arrow flies, and this one does not get away. */
  hold(deer: Deer, seconds: number): void {
    deer.held = Math.max(deer.held, seconds);
    deer.goal = null;
  }
  fell(deer: Deer): void {
    deer.held = 0;
    deer.goal = null;
    deer.fallen = 0;
  }
  /** Only what it gives is left. */
  private leave(deer: Deer): void {
    const at = { ...deer.body.position };
    deer.fallen = null;
    deer.gone = true;
    this.home.events.emit('deerGone', { at });
    for (const [good, n] of entries(QUARRIES[deer.quarry].gives)) this.home.scatter(good, n, at);
  }
  /** The white stag lowers its head, and then it is gone. */
  bow(deer: Deer, to: Vec2): void {
    deer.body.look(to);
    deer.body.yaw = deer.body.heading;
    deer.pose = 'graze';
    this.hold(deer, BOW_SECONDS);
    this.home.after(BOW_SECONDS, () => {
      deer.gone = true;
      this.home.events.emit('whiteStagLeaves', { at: { ...deer.body.position } });
    });
  }

  /** Out of a hunt they run from whoever comes close. */
  startle(): void {
    const { position } = this.home.hero;
    for (const group of this.list)
      if (distance(group.at, position) < 40)
        for (const deer of group.deer)
          if (deer.stands && !deer.flees && distance(deer.body.position, position) < DEER.startle) {
            this.flee(group, position);
            break;
          }
  }
  /** Adds to how sure it is, and lets it look up. */
  worry(deer: Deer, more: number, looksFor: number): void {
    deer.alarm = clamp(deer.alarm + more, 0, 1);
    if (looksFor) deer.looksFor = Math.max(deer.looksFor, looksFor);
  }
}
