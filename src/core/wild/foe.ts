import type { FoeKind } from '../data';
import type { Vec2 } from '../math';
import { Body } from '../sim/body';

/** A blow on its way. The red patch fills up from 0 to 1, and hits whoever still stands in it. */
export interface Warning extends Vec2 {
  /** Direction of the blow. */
  heading: number;
  radius: number;
  /** Half the angle it covers, in radians. */
  spread: number;
  filled: number;
}

export class Foe {
  readonly body: Body;
  readonly kind: FoeKind;
  readonly gem: boolean;
  /** Body size: 1 is as tall as the hero. */
  readonly size: number;
  readonly speed: number;
  readonly fullHealth: number;
  health: number;
  /** False while it climbs out of the ground. */
  ready = false;
  dead = false;
  /** Seconds until the fallen body has sunk away. */
  remains = 1.7;
  warning: Warning | null = null;
  /** Whether the swing of the current warning has started. */
  swinging = false;
  /** Hit by a cold blade, so it walks slower. */
  cold = false;
  /** Seconds before it does something again. */
  wait = 0.2;
  /** Speed from being hit. */
  readonly push: Vec2 = { x: 0, z: 0 };

  constructor(options: {
    kind: FoeKind;
    gem: boolean;
    at: Vec2;
    size: number;
    speed: number;
    health: number;
  }) {
    this.kind = options.kind;
    this.gem = options.gem;
    this.size = options.size;
    this.speed = options.speed;
    this.health = this.fullHealth = options.health;
    this.body = new Body(options.at);
  }

  get isBoss(): boolean {
    return this.kind === 'boss';
  }
  /** Breaks off what it was doing. */
  interrupt(): void {
    this.warning = null;
    if (!this.dead) this.body.stop();
  }
}
