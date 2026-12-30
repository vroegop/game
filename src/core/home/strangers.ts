import { HELPER_IDS, helperInfo, type HelperId } from '../data';
import { distance, type Vec2 } from '../math';
import type { Circle } from '../rules/path';
import { Body } from '../sim/body';
import type { HomeSim } from './home';

/** From the fire to where they sit, and to the log behind them. */
const SEAT: Vec2 = { x: -1.65, z: 0.55 };
const LOG: Vec2 = { x: -2.55, z: 0.85 };
/** They stand up for the player from this close, and sit down again beyond the second distance. */
const NOTICES = 7;
const LOSES = 10;
/** Close enough to talk: beside them, or across the fire. */
const TALKS = 2.7;
const ACROSS = 3;
/** Nobody builds this close to their fire. */
const CAMP_RADIUS = 4;

/** Someone who camps in the world, and wants to be a helper. */
export class Stranger {
  readonly id: HelperId;
  readonly name: string;
  readonly fire: Vec2;
  readonly log: Vec2;
  readonly body: Body;
  /** The player promised them a home. */
  promised: boolean;
  private standing = false;

  constructor(id: HelperId, fire: Vec2, promised: boolean) {
    this.id = id;
    this.name = helperInfo(id).name;
    this.fire = { ...fire };
    this.log = { x: fire.x + LOG.x, z: fire.z + LOG.z };
    this.promised = promised;
    this.body = new Body({ x: fire.x + SEAT.x, z: fire.z + SEAT.z });
    this.body.look(this.fire);
    this.body.yaw = this.body.heading;
    this.body.move('sit');
  }

  step(dt: number, hero: Vec2): void {
    const { body } = this;
    body.begin();
    const away = distance(hero, body.position);
    if (!this.standing && away < NOTICES) {
      this.standing = true;
      body.move('idle');
      body.perform('sitUp', { speed: 1.4, onDone: () => body.perform('wave') });
    } else if (this.standing && away > LOSES) {
      this.standing = false;
      body.look(this.fire);
      body.perform('sitDown', { onDone: () => body.move('sit') });
    }
    if (this.standing) body.look(hero);
    body.step(dt);
  }
}

/** Everyone the player can still meet. They leave the list when they move in. */
export class Strangers {
  readonly list: Stranger[] = [];
  /** Goes up when someone leaves their camp. */
  version = 0;
  private readonly home: HomeSim;

  constructor(home: HomeSim, settled: readonly HelperId[], promised: readonly HelperId[]) {
    this.home = home;
    for (const id of HELPER_IDS) {
      const { camp } = helperInfo(id);
      if (camp && !settled.includes(id)) this.list.push(new Stranger(id, camp, promised.includes(id)));
    }
  }
  /** Those who wait for a home that the player promised. */
  get promised(): Stranger[] {
    return this.list.filter((stranger) => stranger.promised);
  }
  /** The one the player can talk to now. */
  get near(): Stranger | null {
    const { position } = this.home.hero;
    const isNear = ({ body, fire }: Stranger) =>
      distance(body.position, position) < TALKS || distance(fire, position) < ACROSS;
    return this.list.find(isNear) ?? null;
  }
  get obstacles(): Circle[] {
    return this.list.flatMap(({ fire, log, body }) => [
      { ...fire, r: 0.95 },
      { ...log, r: 0.6 },
      { ...body.position, r: 0.45 },
    ]);
  }
  isCamp(at: Vec2): boolean {
    return this.list.some(({ fire }) => distance(fire, at) < CAMP_RADIUS);
  }

  step(dt: number): void {
    for (const stranger of this.list) stranger.step(dt, this.home.hero.position);
  }
  talk(stranger: Stranger): void {
    this.home.hero.look(stranger.body.position);
    this.home.events.emit('strangerTalks', { stranger });
  }
  /** The player says yes. With a home to spare they move in at once. */
  promise(stranger: Stranger): void {
    if (stranger.promised || !this.list.includes(stranger)) return;
    const { home } = this;
    stranger.promised = true;
    stranger.body.perform('cheer');
    // Whoever promised something goes on with that.
    const { player } = home;
    player.quests.hit('meet');
    player.pin('helper');
    player.reach('meet');
    home.moveIn();
  }
  leave(stranger: Stranger): void {
    this.list.splice(this.list.indexOf(stranger), 1);
    this.version += 1;
  }
}
