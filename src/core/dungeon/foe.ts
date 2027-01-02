import { BULWARK, FOES, type Fighting, type FoeKind } from '../data';
import { angleDelta, headingTo, type Vec2 } from '../math';
import { Body, type Gait, type MoveId } from '../sim/body';
import type { Captain } from './captain';

/** A blow on its way. The red patch fills up from 0 to 1, and hits whoever still stands in it. */
export interface Warning extends Vec2 {
  /** Direction of the blow. */
  heading: number;
  radius: number;
  /** Within this it is safe. 0 for everything but a ring. */
  inner: number;
  /** Half the angle it covers, in radians. */
  spread: number;
  /** For an arrow: half the width of the line that it flies along, which is `radius` long. 0 for everything else. */
  half: number;
  /** Seconds it takes to fill. */
  time: number;
  filled: number;
  /** The swing that ends when it is full, until that has started. */
  swing: { move: MoveId; speed: number } | null;
}

/** The animations of a kind of foe. */
export interface FoeMoves {
  rise: MoveId;
  hurt: MoveId;
  fall: MoveId;
  idle: Gait;
  walk: Gait;
}
const SKELETON: FoeMoves = {
  rise: 'rise',
  hurt: 'hurt',
  fall: 'fall',
  idle: 'skeletonIdle',
  walk: 'skeletonWalk',
};
/** Grumm is twice as large, and has a skeleton of its own. */
const GOLEM: FoeMoves = {
  rise: 'golemRoar',
  hurt: 'golemHurt',
  fall: 'golemFall',
  idle: 'golemIdle',
  walk: 'golemWalk',
};

export class Foe {
  readonly body: Body;
  readonly kind: FoeKind;
  /** Which captain it is, and what it does. */
  readonly captain: Captain | null;
  readonly gem: boolean;
  /** Called by a captain. It gives nothing, and falls together with who called it. */
  readonly called: boolean;
  /** For a copy of Whisper: the real one. It falls apart with one blow. */
  readonly copyOf: Foe | null;
  /** Body size: 1 is as tall as the hero. */
  readonly size: number;
  readonly speed: number;
  readonly fullHealth: number;
  readonly moves: FoeMoves;
  health: number;
  /** False while it climbs out of the ground. */
  ready = false;
  dead = false;
  /** Seconds until the fallen body has sunk away. */
  remains = 1.7;
  readonly warnings: Warning[] = [];
  /** Hit by a cold blade, so it walks slower. */
  cold = false;
  /** Seconds that a spell of ice still slows it. */
  chill = 0;
  /** For who bears a large shield: light did not melt it yet. */
  shield: boolean;
  /** Seconds until light burns it again. */
  burn = 0;
  /** Seconds before it does something again. */
  wait = 0.2;
  /** Seconds that it still walks away before it strikes, for who fights from afar. */
  retreat = 0;
  /** Speed from being hit. */
  readonly push: Vec2 = { x: 0, z: 0 };

  constructor(options: {
    kind: FoeKind;
    captain?: Captain | null;
    gem: boolean;
    called?: boolean;
    copyOf?: Foe | null;
    at: Vec2;
    size: number;
    speed: number;
    health: number;
  }) {
    this.kind = options.kind;
    this.captain = options.captain ?? null;
    this.gem = options.gem;
    this.called = options.called ?? false;
    this.copyOf = options.copyOf ?? null;
    this.size = options.size;
    this.speed = options.speed;
    this.health = this.fullHealth = options.health;
    this.moves = this.captain?.id === 'grumm' ? GOLEM : SKELETON;
    this.shield = options.kind === 'bulwark';
    this.body = new Body(options.at);
  }

  get isBoss(): boolean {
    return this.captain !== null;
  }
  /** How it fights. Captains are not weak to anything yet. */
  get style(): Fighting | null {
    return this.kind === 'boss' ? (this.captain?.info.style ?? null) : FOES[this.kind].style;
  }
  /** Whether it holds a shield up now. In the middle of a blow, or when it staggers, it cannot. */
  get guarded(): boolean {
    const { action } = this.body;
    return this.kind === 'warrior' && this.ready && !this.striking && (!action || action.move === 'block');
  }
  /** Whether a blow from there only hits its large shield, which it also holds up while it strikes. */
  covers(from: Vec2): boolean {
    const { position, heading } = this.body;
    return (
      this.shield && this.ready && Math.abs(angleDelta(heading, headingTo(position, from))) < BULWARK.covers
    );
  }
  /** Whether a blow of it is on its way. */
  get striking(): boolean {
    return this.warnings.length > 0;
  }
  /** Whether the hero can hit it: not while it climbs up, and not in the middle of a leap. */
  get inReach(): boolean {
    return this.ready && !this.dead && this.body.lift < 0.9;
  }
  warn(warning: Omit<Warning, 'filled' | 'inner' | 'half' | 'swing'> & Partial<Warning>): void {
    this.warnings.push({ filled: 0, inner: 0, half: 0, swing: null, ...warning });
  }
  /** Breaks off what it was doing. */
  interrupt(): void {
    this.warnings.length = 0;
    if (!this.dead) this.body.stop();
  }
}
