import { ISLET_IDS, isletInfo, RAFT, SEA_FISHING } from '../data';
import { angleDelta, clamp, damp, distance, type Vec2 } from '../math';
import { levelOf } from '../rules/skills';
import { Body } from '../sim/body';
import type { HomeSim, Offer } from './home';
import { WALKABLE } from './island';
import { inlandAt, isletAt, isOnDock, JETTY, MOORING } from './sea';

/** The raft floats at least this far from the coast. */
const DRAUGHT = -1.9;
/** From this close to the coast the player can step ashore. */
const LANDING = -3.6;
const HOP_SECONDS = 0.5;
/** Height of the logs, a little under that of the ground. */
export const RAFT_DECK = -0.14;

interface Hop {
  from: Vec2;
  to: Vec2;
  height: number;
  time: number;
  done: () => void;
}

/** The raft: the player steers it with the same thumb stick, and can stop anywhere. */
export class Raft {
  built: boolean;
  /** The player stands on it. */
  aboard = false;
  readonly body = new Body(MOORING, MOORING.heading);
  speed = 0;
  /** Where the player can step ashore now. */
  landing: { at: Vec2; atDock: boolean } | null = null;
  private hop: Hop | null = null;
  /** Seconds that the raft is pushed against a coast. */
  private pushing = 0;
  private warned = 0;
  private readonly home: HomeSim;

  constructor(home: HomeSim, built: boolean) {
    this.home = home;
    this.built = built;
  }

  /** The player is in the air between the raft and the shore. */
  get hopping(): boolean {
    return this.hop !== null;
  }
  /** Whether the player on land can step on it. */
  get inReach(): boolean {
    const { position } = this.home.hero;
    return (
      this.built && !this.aboard && distance(this.body.position, position) < (isOnDock(position) ? 3 : 5)
    );
  }

  build(): void {
    this.built = true;
    this.body.place(MOORING, MOORING.heading);
  }
  board(): void {
    if (!this.inReach || this.hop) return;
    const { hero, events } = this.home;
    hero.look(this.body.position);
    this.jump(this.body.position, () => {
      this.aboard = true;
      this.speed = 0;
      this.pushing = 0;
      hero.heading = this.body.heading;
      events.emit('boarded', undefined);
    });
  }
  goAshore(): void {
    const { landing } = this;
    if (!landing || this.hop) return;
    const { hero, events } = this.home;
    this.aboard = false;
    this.speed = 0;
    if (landing.atDock) this.body.place(MOORING, MOORING.heading);
    hero.look(landing.at);
    this.landing = null;
    this.jump(landing.at, () => {
      events.emit('landed', { at: hero.position });
      const islet = isletAt(hero.position);
      if (islet) this.home.reachIslet(islet);
    });
  }

  /** Moves the player through the air. Returns false when they are not jumping. */
  stepHop(dt: number): boolean {
    const { hop } = this;
    if (!hop) return false;
    const { hero } = this.home;
    hop.time += dt;
    const k = Math.min(1, hop.time / HOP_SECONDS);
    hero.position.x = hop.from.x + (hop.to.x - hop.from.x) * k;
    hero.position.z = hop.from.z + (hop.to.z - hop.from.z) * k;
    hero.lift = Math.sin(k * Math.PI) * 1.1 + hop.height + (this.floorAt(hop.to) - hop.height) * k;
    if (k < 1) return true;
    this.hop = null;
    hop.done();
    return true;
  }
  private floorAt(p: Vec2): number {
    return inlandAt(p.x, p.z) < 0 && !isOnDock(p) ? RAFT_DECK : this.home.floorAt(p);
  }
  private jump(to: Vec2, done: () => void): void {
    const { hero } = this.home;
    hero.stop();
    hero.move('idle');
    this.hop = { from: { ...hero.position }, to: { ...to }, height: hero.lift, time: 0, done };
  }

  /** One step at sea. `amount` is how far the stick is pushed. */
  sail(dt: number, amount: number): void {
    const { body, home } = this;
    const { hero, input } = home;
    const { position } = body;
    this.warned -= dt;
    body.begin();
    if (amount) {
      const most = RAFT.turn * dt;
      body.heading += clamp(angleDelta(body.heading, input.heading), -most, most);
    }
    // A raft slows down while it turns.
    const ahead = amount ? Math.max(0.25, Math.cos(angleDelta(body.heading, input.heading))) : 0;
    this.speed = damp(this.speed, RAFT.speed * home.repairs.sail * amount * ahead, amount ? 1.8 : 1.3, dt);
    const length = this.speed * dt;
    let moved = false;
    for (const side of [0, 0.5, -0.5, 1, -1]) {
      const x = position.x + Math.sin(body.heading + side) * length * Math.cos(side);
      const z = position.z + Math.cos(body.heading + side) * length * Math.cos(side);
      if (!this.floats(x, z)) continue;
      position.x = x;
      position.z = z;
      moved = true;
      break;
    }
    if (!moved) this.speed = damp(this.speed, 0, 9, dt);
    body.yaw = body.heading;
    Object.assign(hero.position, position);
    hero.heading = body.heading;
    this.findLanding();
    // Steering straight at a beach is a way to land too.
    this.pushing = amount > 0.5 && !moved && this.landing ? this.pushing + dt : 0;
    if (this.pushing > 0.4) this.goAshore();
  }

  private floats(x: number, z: number): boolean {
    const { position } = this.body;
    const inland = inlandAt(x, z);
    if (inland < -RAFT.reach && inland < inlandAt(position.x, position.z)) {
      if (this.warned <= 0) this.home.events.emit('seaTooWide', undefined);
      this.warned = 7;
      return false;
    }
    if (inland > DRAUGHT && inland > inlandAt(position.x, position.z)) return false;
    return !isOnDock({ x, z }, 1.1) || isOnDock(position, 1.1);
  }

  private findLanding(): void {
    const before = this.landing;
    this.landing = this.landingAt(this.body.position);
    if (!before !== !this.landing) this.home.events.emit('changed', undefined);
  }
  private landingAt(from: Vec2): { at: Vec2; atDock: boolean } | null {
    if (isOnDock(from, 3) || distance(from, MOORING) < 4.5) return { at: JETTY, atDock: true };
    if (inlandAt(from.x, from.z) < LANDING) return null;
    let best: Vec2 | null = null;
    for (let d = 3; d <= 6.5; d += 0.5)
      for (let i = 0; i < 16; i++) {
        const angle = (i / 16) * Math.PI * 2;
        const at = { x: from.x + Math.sin(angle) * d, z: from.z + Math.cos(angle) * d };
        if (inlandAt(at.x, at.z) < WALKABLE + 0.3 || this.home.isBlocked(at, 0.4)) continue;
        if (!best || distance(at, from) < distance(best, from) - 0.01) best = at;
      }
    return best && { at: best, atDock: false };
  }

  /** What the button does on board. */
  get offer(): Offer | null {
    const { player, fishing } = this.home;
    if (this.landing) {
      const label = this.landing.atDock ? 'Moor at the dock' : 'Go ashore';
      return { id: 'land', label, ready: true, run: () => this.goAshore() };
    }
    return player.rod && this.speed < 2 ? fishing.seaOffer : null;
  }

  /** The closest islet that the player did not visit yet, or else the closest with rocks. */
  get destination(): Vec2 {
    const { islets } = this.home.plants;
    const { position } = this.home.hero;
    const far = (id: (typeof ISLET_IDS)[number]) => {
      const [x, z] = isletInfo(id).at;
      return distance({ x, z }, position) + (islets[id].known ? 1000 : 0);
    };
    const [x, z] = isletInfo([...ISLET_IDS].sort((a, b) => far(a) - far(b))[0]!).at;
    return { x, z };
  }
}
export const canFishAtSea = (fishingXp: number) => levelOf(fishingXp).level >= SEA_FISHING.level;
