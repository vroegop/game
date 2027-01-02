import { CAPTAIN_MOVES, captainInfo, COAT, type CaptainId, type Rank } from '../data';
import { clamp, distance, lerp, type Vec2 } from '../math';
import { windupAt } from '../rules/rooms';
import { MOVES } from '../sim/body';
import type { Foe, Warning } from './foe';

/** What a captain sees of the fight, and what it can ask for. */
export interface Field {
  readonly hero: Vec2;
  readonly danger: number;
  /** The foe comes a step closer, or walks away with a negative pace. */
  walk(foe: Foe, dt: number, pace: number): void;
  /** Skeletons that this captain called and that still stand. */
  followers(): number;
  /** How many more can stand on the field. */
  room(): number;
  /** More skeletons climb up around it. */
  call(foe: Foe, n: number): void;
  /** An open place about this far from the hero. */
  openSpot(distance: number): Vec2;
  /** Whether a light shines here, which then goes out. Seconds that somebody who lands in it sees nothing, or 0. */
  dazzled(foe: Foe): number;
  /** A drum sounds. */
  readonly driven: boolean;
  drummed(foe: Foe): void;
  /** Whether there are bells, and so copies. How many of Whisper's still stand. */
  readonly mirrors: boolean;
  copies(): number;
  /** It makes some, and hides among them. */
  split(foe: Foe): void;
  /** The coat of amber is back. */
  hardened(foe: Foe): void;
  warned(foe: Foe): void;
  leapt(foe: Foe): void;
  blinked(foe: Foe, from: Vec2): void;
}

/** Seconds into the clip of a leap when the feet leave the ground. */
const TAKE_OFF = 0.28;

/** Seconds that Whisper walks away from someone close by. */
const RETREAT = 1.3;

/** How a captain fights. The numbers stand in `data/captains.ts`. */
export class Captain {
  readonly id: CaptainId;
  readonly rank: Rank;
  /** Seconds that it still sees stars, and does nothing. */
  dizzy = 0;
  /** Its weapon is stuck, so it cannot guard itself and every blow counts for more. */
  isOpen = false;
  /** It wears amber, and seconds until that is back after light took it off. */
  hasCoat = false;
  private bare = 0;
  /** Blows of the same series that still have to come, and seconds until the next one. */
  private more = 0;
  private next = 0;
  private leap: { from: Vec2; to: Vec2 } | null = null;
  private slashed = false;
  private untilCall = 0;
  /** Seconds without copies until it makes new ones. */
  private untilCopies = 0;
  /** Seconds that it still walks away before it strikes. */
  private retreat = 0;
  /** Thirds of its health that it still had when it vanished last. */
  private thirds = 3;

  constructor(id: CaptainId, rank: Rank) {
    this.id = id;
    this.rank = rank;
  }
  get info() {
    return captainInfo(this.id);
  }
  get leaping(): boolean {
    return this.leap !== null;
  }

  /** Every step from the moment it stands until it falls. */
  step(foe: Foe, field: Field, dt: number): void {
    this.dizzy = Math.max(0, this.dizzy - dt);
    if (!this.dizzy) this.isOpen = false;
    this.untilCall -= dt;
    if (this.bare > 0 && (this.bare -= dt) <= 0) {
      this.hasCoat = true;
      field.hardened(foe);
    }
    if (this.leap) this.fly(foe);
    if (this.more && (this.next -= dt) <= 0) this.goOn(foe, field);
    if (foe.striking || this.more || foe.body.busy || this.dizzy) {
      if (this.dizzy) foe.body.move(foe.moves.idle);
      return;
    }
    foe.body.look(field.hero);
    if (foe.wait > 0) return foe.body.move(foe.moves.idle);
    if (this.id === 'grumm') this.hammer(foe, field, dt);
    else if (this.id === 'skitter') this.hunt(foe, field, dt);
    else this.haunt(foe, field, dt);
  }

  /** It sees stars, and forgets what it was about to do. */
  stun(foe: Foe, seconds: number, isOpen = false): void {
    if (this.leap) return;
    foe.warnings.length = 0;
    this.more = 0;
    this.dizzy = Math.max(this.dizzy, seconds);
    this.isOpen ||= isOpen;
  }

  /** Light took its coat off. It is open to every blow for a moment, and softer for a while. */
  melt(foe: Foe): void {
    this.hasCoat = false;
    this.bare = COAT.off;
    this.stun(foe, COAT.stuns, true);
  }

  /** One of its blows fell. */
  landed(foe: Foe, blow: Warning, field: Field): void {
    if (this.id === 'grumm' && !blow.inner && this.rank >= CAPTAIN_MOVES.grumm.quakeFrom) {
      foe.warn({ x: blow.x, z: blow.z, heading: 0, spread: Math.PI, ...CAPTAIN_MOVES.grumm.quake });
      field.warned(foe);
    }
    if (this.id !== 'skitter' || !this.leap) return;
    this.leap = null;
    foe.body.lift = 0;
    if (this.more) this.next = 0.12;
    else this.dizzy = CAPTAIN_MOVES.skitter.dizzy;
    const blind = field.dazzled(foe);
    if (blind) this.stun(foe, blind, true);
  }
  /** It was hit. Whisper vanishes with every third of its health. Returns whether it did. */
  vanishes(foe: Foe, field: Field): boolean {
    if (this.id !== 'whisper' || foe.health <= 0) return false;
    const thirds = Math.ceil((foe.health / foe.fullHealth) * 3);
    if (thirds >= this.thirds) return false;
    this.thirds = thirds;
    foe.interrupt();
    this.more = 0;
    const from = { ...foe.body.position };
    foe.body.place(field.openSpot(CAPTAIN_MOVES.whisper.blink));
    foe.body.look(field.hero);
    foe.push.x = foe.push.z = 0;
    foe.wait = 0.5;
    this.untilCall = 0;
    field.blinked(foe, from);
    if (field.mirrors) this.untilCopies = 0;
    return true;
  }

  // ---------- Grumm ----------

  private hammer(foe: Foe, field: Field, dt: number): void {
    const { body } = foe;
    if (distance(body.position, field.hero) > this.info.from) return field.walk(foe, dt, 1);
    const { ahead } = CAPTAIN_MOVES.grumm;
    foe.warn({
      x: body.position.x + Math.sin(body.heading) * ahead,
      z: body.position.z + Math.cos(body.heading) * ahead,
      heading: body.heading,
      radius: this.info.radius,
      spread: Math.PI,
      time: windupAt(this.info.windup, field.danger),
      swing: { move: 'golemSlam', speed: 1 },
    });
    field.warned(foe);
  }

  // ---------- Skitter ----------

  private hunt(foe: Foe, field: Field, dt: number): void {
    const { slash, twiceFrom } = CAPTAIN_MOVES.skitter;
    const { position, heading } = foe.body;
    const d = distance(position, field.hero);
    if (d > this.info.from) return field.walk(foe, dt, 1);
    if (d < slash.from && !this.slashed) {
      this.slashed = true;
      const { radius } = slash;
      const time = windupAt(slash.time, field.danger);
      foe.warn({ ...position, heading, radius, spread: 1.1, time, swing: { move: 'slash', speed: 1.5 } });
      return field.warned(foe);
    }
    this.slashed = false;
    this.more = this.rank >= twiceFrom ? 1 : 0;
    this.next = Infinity;
    this.jump(foe, field, windupAt(this.info.windup, field.danger));
  }
  private jump(foe: Foe, field: Field, time: number): void {
    const { body } = foe;
    body.look(field.hero);
    const { x, z } = field.hero;
    const { impact } = MOVES.leap;
    foe.warn({ x, z, heading: body.heading, radius: this.info.radius, spread: Math.PI, time });
    this.leap = { from: { ...body.position }, to: { x, z } };
    // The clip lasts as long as the patch takes to fill.
    body.perform('leap', { speed: impact / time });
    field.warned(foe);
    field.leapt(foe);
  }
  private fly(foe: Foe): void {
    const { body } = foe;
    const { from, to } = this.leap!;
    const part = clamp(((body.action?.time ?? 0) - TAKE_OFF) / (MOVES.leap.impact - TAKE_OFF), 0, 1);
    body.position.x = lerp(from.x, to.x, part);
    body.position.z = lerp(from.z, to.z, part);
    body.lift = Math.sin(part * Math.PI) * CAPTAIN_MOVES.skitter.height;
  }

  // ---------- Whisper ----------

  private haunt(foe: Foe, field: Field, dt: number): void {
    const { keeps, callEvery, calls, most, thriceFrom } = CAPTAIN_MOVES.whisper;
    if (field.mirrors && !field.copies() && (this.untilCopies -= dt) <= 0) {
      this.untilCopies = CAPTAIN_MOVES.whisper.copyEvery;
      foe.wait = 0.7;
      return field.split(foe);
    }
    const free = Math.min(most - field.followers(), field.room());
    if (this.untilCall <= 0 && free > 0) {
      this.untilCall = callEvery;
      const n = Math.min(free, calls + this.rank - 1);
      return foe.body.perform('call', { speed: 1.4, onImpact: () => field.call(foe, n) });
    }
    const d = distance(foe.body.position, field.hero);
    if (d > this.info.from) return field.walk(foe, dt, 1);
    // It would rather have some room, but it strikes when it has to.
    if (d < keeps && this.retreat > 0) {
      this.retreat -= dt;
      return field.walk(foe, dt, -1);
    }
    this.more = this.rank >= thriceFrom ? 2 : 0;
    this.retreat = RETREAT;
    foe.body.perform('conjure', { speed: 1.3 });
    this.spirit(foe, field);
  }
  private spirit(foe: Foe, field: Field): void {
    const { x, z } = field.hero;
    const time = windupAt(this.info.windup, field.danger);
    this.next = CAPTAIN_MOVES.whisper.between;
    foe.warn({ x, z, heading: 0, radius: this.info.radius, spread: Math.PI, time });
    field.warned(foe);
  }

  /** The next blow of a series. */
  private goOn(foe: Foe, field: Field): void {
    this.more -= 1;
    if (this.id === 'whisper') this.spirit(foe, field);
    else this.jump(foe, field, windupAt(CAPTAIN_MOVES.skitter.between, field.danger));
  }
}
