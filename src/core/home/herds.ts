import { COW, HERDS, YOUNG } from '../data';
import { distance, headingTo, type Vec2 } from '../math';
import { inRoom } from '../rules/grid';
import { Rng } from '../rng';
import { Body, pushOut, type Obstacle } from '../sim/body';
import { isDryWay, strideTo, type GrazePose } from './grazing';
import type { HomeSim } from './home';
import { Prey } from './prey';

/** Cows that are not there until the next morning, and cows that gave their milk. Both by number. */
export interface HerdsState {
  gone: number[];
  milked: number[];
}
export const newHerds = (): HerdsState => ({ gone: [], milked: [] });

/** Only herds this close to the hero move. It is as far as the view from above. */
const LIVE = 90;
/** A cow is longer than it is wide, so it is two round things behind each other. */
const HALF = 0.72;
const WIDTH = 0.52;
/** From this close the hero can milk or strike one. */
const REACH = 1.35;
/** Who runs this close runs into it. */
const BUMPS = 0.34;
/** How far apart cows of a herd stand. */
const APART = 2.7;
/** Radians a second. */
const TURN = { walk: 1.5, run: 4 };
/** Seconds between two sounds of a herd that the hero can hear. */
const MOO = { least: 9, most: 24, heard: 16 };

export class Cow extends Prey {
  readonly quarry = 'cow';
  readonly number: number;
  readonly herd: Herd;
  readonly body: Body;
  pose: GrazePose = 'graze';
  /** Whether it is away until the morning. */
  gone: boolean;
  milked: boolean;
  /** How long it stays where it is, and whether it runs for its life. */
  stays = 0;
  panics = false;

  constructor(number: number, herd: Herd, gone: boolean, milked: boolean) {
    super();
    this.number = number;
    this.herd = herd;
    this.gone = gone;
    this.milked = milked;
    this.body = new Body(herd.at);
  }
  /** Its colors, by number. Most cows of a herd look alike, and none has the rare one. */
  get coat(): number {
    const { list, cows } = this.herd;
    return (list + (cows.indexOf(this) % 3 === 2 ? 1 : 0)) % (YOUNG.coats - 1);
  }
  get stands(): boolean {
    return !this.gone && this.fallen === null;
  }
  leave(): void {
    this.gone = true;
  }
  /** Paces a second. */
  get pace(): number {
    return this.pose !== 'run' ? COW.walk : this.panics ? COW.panics : COW.run;
  }
  get obstacles(): Obstacle[] {
    const { x, z } = this.body.position;
    const [dx, dz] = [Math.sin(this.body.yaw) * HALF, Math.cos(this.body.yaw) * HALF];
    return [
      { x: x + dx, z: z + dz, r: WIDTH },
      { x: x - dx, z: z - dz, r: WIDTH },
    ];
  }
  /** From somebody to its side. */
  gap(p: Vec2): number {
    return Math.min(...this.obstacles.map((part) => distance(part, p) - part.r));
  }
}
export interface Herd {
  /** Which one it is, by number. */
  readonly list: number;
  /** Where it belongs, and where it is now, because somebody may live there. */
  readonly home: Vec2;
  at: Vec2;
  cows: Cow[];
}

/** Cows in the wild. The player milks one, leads it home on a rope, or comes back for a hunt. */
export class Herds {
  readonly list: readonly Herd[];
  /** What the hero milks now. */
  milking: Cow | null = null;
  /** The cow that the hero stopped at. One that comes by later does not disturb who works. */
  private met: Cow | null = null;
  private untilMoo = MOO.least;
  private readonly home: HomeSim;
  /** Their own, so that where they walk changes nothing else in the world. */
  private readonly rng = new Rng(46);

  constructor(home: HomeSim, { gone, milked }: HerdsState) {
    this.home = home;
    let number = 0;
    this.list = HERDS.map(({ at: [x, z], cows }, list) => {
      const herd: Herd = { list, home: { x, z }, at: { x, z }, cows: [] };
      for (let i = 0; i < cows; i++, number++)
        herd.cows.push(new Cow(number, herd, gone.includes(number), milked.includes(number)));
      return herd;
    });
    for (const herd of this.list) this.spread(herd);
  }
  save(): HerdsState {
    const cows = this.list.flatMap((herd) => herd.cows);
    return {
      gone: cows.filter((cow) => cow.gone).map((cow) => cow.number),
      milked: cows.filter((cow) => cow.milked).map((cow) => cow.number),
    };
  }

  /** A new morning: every herd is complete, and has milk. */
  dawn(): void {
    for (const herd of this.list) {
      for (const cow of herd.cows) {
        cow.gone = cow.milked = cow.panics = false;
        cow.fallen = null;
      }
      this.spread(herd);
    }
  }
  /** Puts the cows of a herd around its middle, always in the same way. */
  private spread(herd: Herd): void {
    herd.at = this.meadowBy(herd.home);
    const { at, cows } = herd;
    cows.forEach((cow, i) => {
      const angle = i * 2.4 + at.x;
      const far = i ? 2.6 + i * 0.9 : 0;
      const place = { x: at.x + Math.cos(angle) * far, z: at.z + Math.sin(angle) * far };
      cow.body.place(place, angle * 1.7);
      cow.goal = null;
      cow.pose = i % 3 === 1 ? 'idle' : 'graze';
      cow.stays = 2 + i * 1.7;
    });
  }

  // ---------- What the hero does ----------

  /** The cow that the hero stands at. */
  get near(): Cow | null {
    const { met } = this;
    return met?.stands && met.gap(this.home.hero.position) < REACH ? met : null;
  }
  get busy(): boolean {
    return !!this.milking;
  }
  /** The hero walks on. */
  stop(): void {
    this.milking = null;
    const { position } = this.home.hero;
    this.met = null;
    let least = REACH;
    for (const { cows } of this.around)
      for (const cow of cows) {
        if (!cow.stands || distance(cow.body.position, position) > 4) continue;
        const gap = cow.gap(position);
        if (gap >= least) continue;
        least = gap;
        this.met = cow;
      }
  }
  private get around(): readonly Herd[] {
    const { position } = this.home.hero;
    return this.list.filter(({ at }) => distance(at, position) < LIVE);
  }

  milk(cow = this.near): boolean {
    const { hero, player, events } = this.home;
    if (!cow?.stands || cow.milked || this.busy) return false;
    if (player.stock.isFull(COW.milk)) {
      this.home.refuse(COW.milk);
      return false;
    }
    this.milking = cow;
    this.home.holding = null;
    hero.look(cow.body.position);
    hero.perform('pickUp', {
      speed: 0.55,
      onImpact: () => events.emit('cowMilking', { at: cow.body.position }),
      onDone: () => {
        if (this.milking !== cow) return;
        this.milking = null;
        if (!player.stock.pick(COW.milk)) return this.home.refuse(COW.milk);
        cow.milked = true;
        events.emit('cowMilked', { at: cow.body.position, first: !player.quests.did('milk') });
        events.emit('gained', { what: COW.milk, n: 1 });
        player.gain('farming', COW.milkXp);
        player.reach('milk');
      },
    });
    return true;
  }
  /** The whole herd runs from a hunter, and grazes somewhere else for the rest of the day. */
  flee(herd: Herd, from: Vec2): void {
    const { rng } = this;
    const first = herd.cows.find((cow) => cow.stands && !cow.held);
    if (!first) return;
    const { x, z } = first.body.position;
    const away = headingTo(from, first.body.position);
    for (let tries = 0; tries < 24; tries++) {
      const turn = away + (tries % 2 ? 1 : -1) * tries * 0.11;
      const far = rng.range(...COW.flees) * (tries > 12 ? 0.6 : 1);
      const to = { x: x + Math.sin(turn) * far, z: z + Math.cos(turn) * far };
      if (!this.isMeadow(to) || !isDryWay({ x, z }, to)) continue;
      herd.at = to;
      break;
    }
    herd.cows.forEach((cow, i) => {
      if (!cow.stands || cow.held) return;
      const angle = i * 2.4;
      const off = i ? 2 + i * 0.8 : 0;
      const spot = { x: herd.at.x + Math.cos(angle) * off, z: herd.at.z + Math.sin(angle) * off };
      cow.looksFor = 0;
      this.send(cow, this.isMeadow(spot) ? spot : herd.at, 'run');
      cow.panics = true;
    });
    this.home.events.emit('preyFlees', { at: { x, z }, who: 'cow' });
  }
  /** It trots a few paces away from whoever ran into it. */
  private bump(cow: Cow, from: Vec2): void {
    const { x, z } = cow.body.position;
    const away = Math.atan2(x - from.x, z - from.z);
    for (const turn of [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1]) {
      const to = { x: x + Math.sin(away + turn) * COW.bumped, z: z + Math.cos(away + turn) * COW.bumped };
      if (!this.isMeadow(to) || !isDryWay({ x, z }, to)) continue;
      this.home.events.emit('cowBumped', { at: { x, z } });
      return this.send(cow, to, 'run');
    }
  }

  // ---------- What cows do ----------

  step(dt: number): void {
    const herds = this.around;
    for (const { cows } of this.list) for (const cow of cows) cow.body.begin();
    for (const { cows } of herds) for (const cow of cows) this.stepCow(cow, dt);
    this.untilMoo -= dt;
    if (this.untilMoo > 0) return;
    const { rng } = this;
    const { hero, events } = this.home;
    this.untilMoo = rng.range(MOO.least, MOO.most);
    const heard = herds
      .flatMap(({ cows }) => cows)
      .filter((cow) => cow.stands && distance(cow.body.position, hero.position) < MOO.heard);
    if (heard.length) events.emit('cowMoos', { at: { ...rng.pick(heard).body.position } });
  }
  private stepCow(cow: Cow, dt: number): void {
    const { body } = cow;
    if (cow.gone || cow.isBusy(dt, this.home)) return;
    const { hero, walking, catching, stalk } = this.home;
    if (cow === this.milking || cow === catching.led) return;
    if (walking > 0.7 && cow.pose !== 'run' && cow.gap(hero.position) < BUMPS) this.bump(cow, hero.position);
    // On a hunt its own ears and eyes say what it does.
    if (!stalk.active && cow.pose !== 'run' && distance(hero.position, body.position) < COW.notices) {
      if (cow.pose === 'walk') {
        cow.goal = null;
        cow.pose = 'look';
        cow.stays = 3;
      }
      cow.stays = Math.max(cow.stays, 1);
      return;
    }
    if (cow.goal) return this.walk(cow, cow.goal, dt);
    cow.stays -= dt;
    if (cow.stays <= 0) this.choose(cow);
  }
  private choose(cow: Cow): void {
    const { rng } = this;
    if (cow.pose !== 'walk' && cow.pose !== 'run' && rng.chance(0.55)) {
      const { at } = cow.herd;
      for (let tries = 0; tries < 8; tries++) {
        const angle = rng.range(0, Math.PI * 2);
        const far = COW.roams * Math.sqrt(rng.next());
        const to = { x: at.x + Math.cos(angle) * far, z: at.z + Math.sin(angle) * far };
        const isTaken = cow.herd.cows.some(
          (other) => other !== cow && other.stands && distance(other.goal ?? other.body.position, to) < APART,
        );
        if (!isTaken && this.isMeadow(to) && isDryWay(cow.body.position, to))
          return this.send(cow, to, 'walk');
      }
    }
    this.rest(cow);
  }
  private rest(cow: Cow): void {
    const { rng } = this;
    cow.goal = null;
    cow.panics = false;
    cow.alarm = 0;
    cow.pose = rng.chance(0.65) ? 'graze' : rng.chance(0.5) ? 'idle' : 'look';
    cow.stays = cow.pose === 'graze' ? rng.range(6, 14) : rng.range(3, 6);
  }
  private send(cow: Cow, to: Vec2, pose: 'walk' | 'run'): void {
    cow.goal = to;
    cow.pose = pose;
    cow.panics = false;
    // Whatever is in the way, it does not try forever.
    cow.stays = (2 * distance(cow.body.position, to)) / COW[pose] + 2;
  }
  private walk(cow: Cow, goal: Vec2, dt: number): void {
    const { body } = cow;
    const { position } = body;
    const turn = cow.pose === 'run' ? TURN.run : TURN.walk;
    cow.stays -= dt;
    if (distance(position, goal) < 0.5 || cow.stays <= 0) return this.rest(cow);
    const next = strideTo(body, goal, cow.pace, turn, dt);
    const others = cow.herd.cows.filter((other) => other !== cow && other.stands);
    pushOut(
      next,
      0.7,
      others.flatMap((other) => other.obstacles),
    );
    this.home.keepOut(next, 0.7);
    Object.assign(position, next);
  }
  /** The closest open ground, for a herd whose own is full of houses. */
  private meadowBy(home: Vec2): Vec2 {
    for (let i = 0; i < 90; i++) {
      const angle = i * 2.4;
      const far = i * 0.7;
      const at = { x: home.x + Math.cos(angle) * far, z: home.z + Math.sin(angle) * far };
      if (this.isMeadow(at)) return at;
    }
    return home;
  }
  /** Dry land where nothing stands and nobody lives. */
  private isMeadow(at: Vec2): boolean {
    const { home } = this;
    return (
      home.drops.canGrowAt(at) &&
      !home.camps.used.some((camp) => distance(camp, at) < camp.radius) &&
      !home.pieces.rooms.some((room) => inRoom(room, at))
    );
  }

  /** Herds for the map: where the player has been, and always the first one, or nobody would know that there are cows. */
  get onMap(): readonly Herd[] {
    const { explorer } = this.home;
    return this.list.filter(
      ({ at, cows }, i) => (!i || explorer.knows(at)) && cows.some((cow) => cow.stands),
    );
  }

  /** Nobody walks through a cow. */
  keepOut(p: Vec2, radius: number): void {
    for (const { cows } of this.around)
      for (const cow of cows)
        if (cow.stands && cow !== this.home.catching.led && distance(cow.body.position, p) < 3)
          pushOut(p, radius, cow.obstacles);
  }
  /** The closest one that the player can walk to, for the guide. */
  closest(milk: boolean): Cow | null {
    const { hero } = this.home;
    let best: Cow | null = null;
    for (const cow of this.list.flatMap(({ cows }) => cows)) {
      if (!cow.stands || (milk && cow.milked) || !this.home.sameLand(cow.body.position, hero.position))
        continue;
      const away = (c: Cow) => distance(c.body.position, hero.position);
      if (!best || away(cow) < away(best)) best = cow;
    }
    return best;
  }
}
