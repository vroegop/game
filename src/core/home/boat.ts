import {
  BOAT_IDS,
  boatInfo,
  boatWith,
  STORM,
  WIND,
  isIslet,
  isleInfo,
  isletInfo,
  OUTER_IDS,
  WORLD,
  XP,
  type BoatId,
  type OuterId,
} from '../data';
import { angleDelta, clamp, damp, distance, type Vec2 } from '../math';
import { Body } from '../sim/body';
import type { HomeSim, Offer } from './home';
import { WALKABLE } from './island';
import { inlandAt, isOnDock, JETTY, mooringOf, outerAt, shoreAt } from './sea';

/** From this much further out than a boat can float, the player can step ashore. */
const LANDING = 1.7;
/** Paces between the furthest a boat can go and the edge of the map. */
const EDGE = 26;
const HOP_SECONDS = 0.5;
/** How quickly a boat loses speed that nothing keeps up, per second. */
const COASTS = 1.3;
/** This far from every coast the small map comes up, and it leaves when land is this close again. */
const OFFSHORE = { from: 9, to: 6 };
/** Paces between the middle of a boat and a breakwater. */
const OFF_STONES = 1.5;

export interface BoatState extends Vec2 {
  id: BoatId;
  heading: number;
  /** How many upgrades it has. */
  level: number;
  /** By a storm. */
  damaged: boolean;
}
interface Hop {
  from: Vec2;
  to: Vec2;
  height: number;
  time: number;
  /** Onto the boat, and not off it. */
  boarding: boolean;
  done: () => void;
}

/** The boat of the player: steered with the same thumb stick, and it can stop anywhere. */
export class Boat {
  /** The best one that was built, or null. */
  id: BoatId | null;
  level: number;
  damaged: boolean;
  /** The land where it lies. */
  shore: OuterId | 'home' = 'home';
  /** The player came back from a voyage, and what is on board can go in the chest. */
  arrived = false;
  /** The player stands on it. */
  aboard = false;
  /** On board, away from every coast. */
  offshore = false;
  readonly body: Body;
  speed = 0;
  /** Where the player can step ashore now. */
  landing: { at: Vec2; atDock: boolean } | null = null;
  private hop: Hop | null = null;
  /** Seconds that the boat is pushed against a coast. */
  private pushing = 0;
  private warned = 0;
  private knowsWind = false;
  private readonly home: HomeSim;

  constructor(home: HomeSim, state: BoatState | null) {
    this.home = home;
    this.id = state?.id ?? null;
    this.level = state?.level ?? 0;
    this.damaged = state?.damaged ?? false;
    const mooring = mooringOf(this.id ?? 'raft');
    // The coast may have changed since.
    const at = state && inlandAt(state.x, state.z) < -boatInfo(state.id).draught + 0.2 ? state : mooring;
    this.body = new Body(at, at.heading);
    this.settle();
  }
  save(): BoatState | null {
    const { id, body, level, damaged } = this;
    return id && { id, x: body.position.x, z: body.position.z, heading: body.heading, level, damaged };
  }
  /** Notes where it lies, and how much fits on board. */
  private settle(): void {
    this.shore = shoreAt(this.body.position);
    this.home.player.stock.holdSize = this.id ? this.now.hold : 0;
  }

  get built(): boolean {
    return this.id !== null;
  }
  get info() {
    return boatInfo(this.id ?? 'raft');
  }
  /** How fast it is and how much it holds, with its upgrades. */
  get now(): { speed: number; hold: number } {
    return boatWith(this.id ?? 'raft', this.level);
  }
  /** The next one to build, or null when the player has the best. */
  get next(): BoatId | null {
    return BOAT_IDS[this.id ? BOAT_IDS.indexOf(this.id) + 1 : 0] ?? null;
  }
  get atDock(): boolean {
    return this.built && distance(this.body.position, mooringOf(this.id!)) < 1;
  }
  /** Where the player is, or will be after a jump. */
  get heroAt(): Vec2 & { aboard: boolean } {
    const { x, z } = this.hop?.to ?? this.home.hero.position;
    return { x, z, aboard: this.hop ? this.hop.boarding : this.aboard };
  }
  /** The player is in the air between the boat and the shore. */
  get hopping(): boolean {
    return this.hop !== null;
  }
  /** Whether the player on land can step on it. */
  get inReach(): boolean {
    const { position } = this.home.hero;
    return (
      this.built &&
      !this.aboard &&
      distance(this.body.position, position) < (isOnDock(position) ? this.info.berth + 0.25 : 5)
    );
  }

  build(id: BoatId): void {
    this.id = id;
    this.level = 0;
    this.damaged = false;
    this.moor();
  }

  // ---------- Upgrades, storms and repairs ----------

  get nextUpgrade() {
    return this.built ? (this.info.upgrades[this.level] ?? null) : null;
  }
  /** At the dock, with everything it takes. */
  upgrade(): boolean {
    const { nextUpgrade, home } = this;
    if (!nextUpgrade || !this.atDock || !home.player.stock.pay(nextUpgrade.cost)) return false;
    this.level += 1;
    this.settle();
    home.events.emit('boatUpgraded', { boat: this.id!, level: this.level, name: nextUpgrade.name });
    home.player.gain('building', XP.ship);
    home.player.reach('outfit');
    return true;
  }
  /** How likely the next storm damages it, where it lies now. */
  get risk(): number {
    const { harbor, repairs } = this.home;
    return (this.atDock ? harbor.info.damage : STORM.damage) * repairs.hull;
  }
  /** A storm passes over it in the night. Returns whether it was damaged. */
  weather(): boolean {
    if (!this.built || this.damaged || !this.home.rng.chance(this.risk)) return false;
    this.damaged = true;
    return true;
  }
  /** Works on every shore. */
  mend(): boolean {
    const { home, body } = this;
    if (!this.damaged || !home.player.stock.pay(this.info.mend)) return false;
    this.damaged = false;
    if (!this.aboard) {
      home.hero.look(body.position);
      home.hero.perform('cheer', { speed: 1.3 });
    }
    home.events.emit('boatMended', { at: body.position });
    home.player.gain('building', XP.ship / 2);
    return true;
  }
  /** The boat lies at the dock again. */
  moor(): void {
    if (!this.id) return;
    const mooring = mooringOf(this.id);
    this.body.place(mooring, mooring.heading);
    this.settle();
  }
  /** The game goes on where the player left it: on board. */
  resume(): void {
    if (!this.built) return;
    const { hero } = this.home;
    this.aboard = true;
    this.noteCoast();
    hero.place(this.body.position, this.body.heading);
    hero.lift = this.info.deck;
    this.landing = this.landingAt(this.body.position);
  }
  board(): void {
    if (!this.inReach || this.hop) return;
    const { hero, events } = this.home;
    hero.look(this.body.position);
    this.jump(this.body.position, true, () => {
      this.aboard = true;
      this.arrived = false;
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
    this.offshore = false;
    this.speed = 0;
    if (landing.atDock) this.moor();
    else this.settle();
    this.arrived = true;
    hero.look(landing.at);
    this.landing = null;
    this.jump(landing.at, false, () => {
      events.emit('landed', { at: hero.position });
      const outer = outerAt(hero.position);
      if (outer) this.home.reachOuter(outer);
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
    return inlandAt(p.x, p.z) < 0 && !isOnDock(p) ? this.info.deck : this.home.floorAt(p);
  }
  private jump(to: Vec2, boarding: boolean, done: () => void): void {
    const { hero } = this.home;
    hero.stop();
    hero.move('idle');
    this.hop = { from: { ...hero.position }, to: { ...to }, height: hero.lift, time: 0, boarding, done };
  }

  /** One step at sea. `amount` is how far the stick is pushed. */
  sail(dt: number, amount: number): void {
    const { body, home, info } = this;
    const { hero, input, wind } = home;
    const { position } = body;
    this.warned -= dt;
    body.begin();
    // Close to the shore the crew rows, so the wind keeps nobody from landing.
    const course = this.landing ? input.heading : wind.course(input.heading, body.heading);
    if (amount && !this.knowsWind && !this.landing && wind.isAgainst(input.heading)) {
      this.knowsWind = true;
      home.events.emit('windAgainst', undefined);
    }
    if (amount) {
      const most = info.turn * dt;
      body.heading += clamp(angleDelta(body.heading, course), -most, most);
    }
    // A boat slows down while it turns.
    const ahead = amount ? Math.max(0.25, Math.cos(angleDelta(body.heading, course))) : 0;
    const drive = this.landing ? Math.max(WIND.rowing, wind.pace(body.heading)) : wind.pace(body.heading);
    const wanted = this.pace * drive * amount * ahead;
    this.speed = damp(this.speed, wanted, wanted > this.speed ? wind.gain(body.heading) : COASTS, dt);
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
    this.noteCoast();
    // Steering straight at a beach is a way to land too.
    this.pushing = amount > 0.5 && !moved && this.landing ? this.pushing + dt : 0;
    if (this.pushing > 0.4) this.goAshore();
  }

  /** Paces per second in a straight line. */
  get pace(): number {
    return this.now.speed * (this.damaged ? STORM.pace : 1);
  }

  private floats(x: number, z: number): boolean {
    const { position } = this.body;
    const { reach, draught } = this.info;
    const [inland, before] = [inlandAt(x, z), inlandAt(position.x, position.z)];
    const tooFar = inland < -reach && inland < before;
    if (tooFar || toEdge(x, z) < Math.min(EDGE, toEdge(position.x, position.z))) {
      if (this.warned <= 0 && this.id) this.home.events.emit('seaTooWide', { boat: this.id });
      this.warned = 7;
      return false;
    }
    if (inland > -draught && inland > before) return false;
    const { trader } = this.home.surprises;
    if (trader.blocks({ x, z }) && !trader.blocks(position)) return false;
    const { stones } = this.home.harbor;
    if (
      stones.some(
        (s) => distance(s, { x, z }) < s.r + OFF_STONES && distance(s, { x, z }) < distance(s, position),
      )
    )
      return false;
    return !isOnDock({ x, z }, 1.1) || isOnDock(position, 1.1);
  }

  private noteCoast(): void {
    const { x, z } = this.body.position;
    const offshore = inlandAt(x, z) < -(this.offshore ? OFFSHORE.to : OFFSHORE.from);
    if (offshore === this.offshore) return;
    this.offshore = offshore;
    this.home.events.emit('changed', undefined);
  }
  private findLanding(): void {
    const before = this.landing;
    this.landing = this.landingAt(this.body.position);
    if (!before !== !this.landing) this.home.events.emit('changed', undefined);
  }
  private landingAt(from: Vec2): { at: Vec2; atDock: boolean } | null {
    if (isOnDock(from, 3) || distance(from, mooringOf(this.id!)) < 4.5) return { at: JETTY, atDock: true };
    if (inlandAt(from.x, from.z) < -this.info.draught - LANDING) return null;
    let best: Vec2 | null = null;
    for (let d = 3; d <= 7; d += 0.5)
      for (let i = 0; i < 16; i++) {
        const angle = (i / 16) * Math.PI * 2;
        const at = { x: from.x + Math.sin(angle) * d, z: from.z + Math.cos(angle) * d };
        if (inlandAt(at.x, at.z) < WALKABLE + 0.3 || this.home.isBlocked(at, 0.4)) continue;
        if (!best || distance(at, from) < distance(best, from) - 0.01) best = at;
      }
    return best && { at: best, atDock: false };
  }

  /** Where the supplies lie on deck. */
  get astern(): Vec2 {
    const { position, heading } = this.body;
    return { x: position.x - Math.sin(heading) * 1.3, z: position.z - Math.cos(heading) * 1.3 };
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

  /** Whether this boat gets the player to land across the water. */
  reaches(id: OuterId): boolean {
    return this.built && (isIslet(id) || this.info.reach === Infinity);
  }
  /** The closest of these places that the player did not visit yet, or else the closest of all. */
  destination(wanted: (id: OuterId) => boolean): Vec2 {
    const { outer } = this.home.plants;
    const { position } = this.home.hero;
    const far = (id: OuterId) => distance(shoreOf(id), position) + (outer[id].known ? 1e4 : 0);
    return shoreOf(OUTER_IDS.filter(wanted).sort((a, b) => far(a) - far(b))[0]!);
  }
}
/** Where a boat from home goes to: the middle of an islet, or the fire of a far island. */
function shoreOf(id: OuterId): Vec2 {
  const [x, z] = isIslet(id) ? isletInfo(id).at : isleInfo(id).fire;
  return { x, z };
}
/** Paces to the edge of the map. */
const toEdge = (x: number, z: number) =>
  Math.min(x - WORLD.x, WORLD.x + WORLD.size - x, z - WORLD.z, WORLD.z + WORLD.size - z);
