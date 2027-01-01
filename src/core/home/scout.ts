import { DUNGEON_IDS, SCOUT, type DungeonId } from '../data';
import { clamp, distance, headingTo, type Vec2 } from '../math';
import { findPath } from '../rules/path';
import { Body } from '../sim/body';
import { doorstepOf, rubbleAt, type Dungeons } from './dungeons';
import type { HomeSim } from './home';
import { HOME_RIVER } from './island';

type Doing = 'away' | 'rises' | 'calls' | 'runs' | 'waits' | 'sinks';
/** Paces that it runs before it looks for the way again. */
const LEG = 11;
/** Where a river is crossed, this far on both sides of the stones. */
const BANK = 4.5;
/** A tree hides what stands this far behind it, in both directions. */
const HIDES = 1.6;
const SINK = { seconds: 0.9, depth: 1.5 };
/** Seconds between two waves of its hand. */
const WAVES = 3.2;

/**
 * A small skeleton that got out through a crack. It waves from a distance, runs when somebody comes closer, and waits
 * for who stays behind. That is how the player finds a way down without a word about it.
 */
export class Scout {
  readonly body = new Body({ x: 0, z: 0 });
  doing: Doing = 'away';
  /** Where it leads. */
  target: DungeonId | null = null;
  private readonly home: HomeSim;
  private readonly dungeons: Dungeons;
  /** Seconds until it comes, or that it does what it does. */
  private time: number = SCOUT.first;
  private since = 0;
  private alone = 0;
  private way: Vec2[] = [];
  /** Dungeons that it showed since the game was opened, so others get a turn. */
  private readonly shown = new Set<DungeonId>();

  constructor(home: HomeSim, dungeons: Dungeons) {
    this.home = home;
    this.dungeons = dungeons;
    this.body.hidden = true;
  }

  get isHere(): boolean {
    return this.doing !== 'away';
  }

  /** What it would show now: the closest that the player may clear and never saw. */
  private get secret(): DungeonId | null {
    const { home, dungeons } = this;
    const { hero, player } = home;
    if (player.quests.learning) return null;
    const open = DUNGEON_IDS.filter(
      (id) =>
        !dungeons.found.has(id) &&
        dungeons.canClear(id) &&
        dungeons.isHere(id) &&
        distance(rubbleAt(id), hero.position) < SCOUT.furthest,
    );
    return open.find((id) => !this.shown.has(id)) ?? open[0] ?? null;
  }
  /** At home it waits until the player is at one of their fires. Nobody has a fire on every isle. */
  private get isGoodTime(): boolean {
    const { home } = this;
    const { hero, camps } = home;
    if (!home.playing || home.isPlanning || home.sheetOpen || home.night.now) return false;
    if (home.boat.aboard || home.boat.hopping || home.stalk.active || home.catching.busy) return false;
    const fires = camps.list.filter((camp) => camp.open && home.sameLand(camp, hero.position));
    return !fires.length || fires.some((fire) => distance(fire, hero.position) < SCOUT.fromCamp);
  }

  step(dt: number): void {
    const { body, home } = this;
    if (this.doing === 'away') {
      if (!this.isGoodTime) return;
      this.time -= dt;
      if (this.time <= 0) this.appear();
      return;
    }
    body.begin();
    this.since += dt;
    const away = distance(body.position, home.hero.position);
    if (this.doing !== 'sinks' && this.doing !== 'rises') {
      const { boat, stalk, night } = home;
      const isLost = away > SCOUT.lost;
      this.alone = isLost ? this.alone + dt : 0;
      if (this.alone > SCOUT.gives || boat.aboard || stalk.active || night.now) this.sink();
      // Somebody who came by another way needs nobody.
      else if (this.target && this.dungeons.found.has(this.target) && this.doing !== 'runs') this.sink();
    }
    if (this.doing === 'calls') this.call(away);
    else if (this.doing === 'waits') this.wait(away);
    else if (this.doing === 'runs') this.run(away, dt);
    else if (this.doing === 'sinks') {
      const part = Math.min(1, this.since / SINK.seconds);
      body.lift = -SINK.depth * part * part;
      if (part >= 1) this.leave();
    }
    body.step(dt);
  }

  /** It climbs out of the ground, on the side where the way leads. */
  private appear(): void {
    const { home, body } = this;
    this.time = 5;
    const id = this.secret;
    if (!id) return;
    const { position } = home.hero;
    const to = this.across(position, rubbleAt(id));
    // Up in the picture is -x and -z, and right is x and -z.
    const d = distance(to, position) || 1;
    const side = ((to.x - position.x - (to.z - position.z)) / d) * Math.SQRT1_2 * SCOUT.aside;
    for (let tries = 0; tries < 24; tries++) {
      const loose = (tries / 24) * SCOUT.aside;
      const across = clamp(side + home.rng.range(-loose, loose), -SCOUT.aside, SCOUT.aside) * Math.SQRT1_2;
      // Where the river or trees are in the way, it comes up below the player.
      const turn = tries < 14 ? 1 : -1;
      const up = home.rng.range(SCOUT.ahead[0], SCOUT.ahead[1]) * Math.SQRT1_2 * turn;
      const at = { x: position.x - up + across, z: position.z - up - across };
      const spot = home.ground.freeSpot(at, 1);
      if (!spot || HOME_RIVER.between(position, spot) || this.isBehindTree(spot)) continue;
      this.target = id;
      this.shown.add(id);
      body.hidden = false;
      body.lift = 0;
      body.place(spot, headingTo(spot, position));
      body.move('idle');
      body.perform('rise', { speed: 2, onDone: () => this.start('calls') });
      this.start('rises');
      this.alone = 0;
      home.events.emit('scoutCame', { id, at: { ...spot } });
      return;
    }
  }
  /** A tree a little lower in the picture would hide it. */
  private isBehindTree({ x, z }: Vec2): boolean {
    const before = { x: x + HIDES, z: z + HIDES };
    return this.home.plants.near.around(before, HIDES * 1.3).some(({ type }) => type === 'tree');
  }
  private start(doing: Doing): void {
    this.doing = doing;
    this.since = 0;
  }
  private call(away: number): void {
    const { body, home } = this;
    body.look(home.hero.position);
    body.move('idle');
    if (!body.busy && this.since % WAVES < 0.1) {
      body.perform('wave', { speed: 1.3 });
      home.events.emit('scoutCalls', { at: { ...body.position } });
    }
    if (away < SCOUT.shy + 1.5) return this.start('runs');
    if (this.since > SCOUT.stays) this.sink();
  }
  private wait(away: number): void {
    this.call(Infinity);
    if (this.doing === 'waits' && away < SCOUT.waits - 4) this.start('runs');
  }
  private run(away: number, dt: number): void {
    const { body, home, target } = this;
    if (!target) return this.sink();
    if (away > SCOUT.waits) return this.start('waits');
    const end = doorstepOf(target);
    if (distance(end, body.position) < 1.2) {
      body.look(rubbleAt(target));
      home.events.emit('scoutHome', { id: target });
      this.dungeons.mark(target);
      return this.sink();
    }
    if (!this.way.length && !this.plan(end)) {
      // It knows a way that nobody else can take.
      this.dungeons.mark(target);
      return this.sink();
    }
    if (body.busy) body.stop();
    for (let left = SCOUT.speed * dt; left > 0 && this.way.length;) {
      const next = this.way[0]!;
      const at = body.position;
      const d = distance(next, at);
      if (d > left) {
        body.look(next);
        at.x += ((next.x - at.x) / d) * left;
        at.z += ((next.z - at.z) / d) * left;
        break;
      }
      Object.assign(at, next);
      left -= d;
      this.way.shift();
    }
    body.move('run', 1.15);
  }
  /** Where a river lies between, the stones are the way. */
  private across(from: Vec2, to: Vec2): Vec2 {
    if (!HOME_RIVER.between(from, to)) return to;
    const detour = (ford: Vec2) => distance(from, ford) + distance(ford, to);
    const ford = [...HOME_RIVER.fords].sort((a, b) => detour(a) - detour(b))[0]!;
    // Somebody on the stones looks further, or it would stay there.
    if (distance(from, ford) > BANK) return ford;
    const d = distance(ford, to) || 1;
    return { x: ford.x + ((to.x - ford.x) / d) * BANK * 2, z: ford.z + ((to.z - ford.z) / d) * BANK * 2 };
  }
  private plan(end: Vec2): boolean {
    const { ground } = this.home;
    const from = this.body.position;
    const to = this.across(from, end);
    const d = distance(from, to);
    const k = Math.min(1, LEG / d);
    const leg = { x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k };
    const spot = ground.freeSpot(leg, 5);
    this.way = (spot && findPath(ground, from, spot, 5000)) ?? [];
    return this.way.length > 0 && distance(from, this.way.at(-1)!) > 0.5;
  }

  /** Back into the ground. */
  private sink(): void {
    this.way.length = 0;
    this.body.stop();
    this.body.move('idle');
    if (this.target && this.alone > 0) this.dungeons.mark(this.target);
    this.start('sinks');
    this.home.events.emit('scoutSinks', { at: { ...this.body.position } });
  }
  private leave(): void {
    this.body.hidden = true;
    this.body.lift = 0;
    this.target = null;
    this.doing = 'away';
    this.time = SCOUT.every;
  }
}
