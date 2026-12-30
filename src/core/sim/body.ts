import { headingTo, lerpAngle, type Vec2 } from '../math';

/**
 * Short moves cut from longer animation clips, in seconds. `impact` is the moment that counts: when
 * the axe bites or the sword lands. The simulation keeps the time and the renderer plays the clip.
 */
export const MOVES = {
  chop: { clip: 'chopping', from: 0, to: 1.33, impact: 0.38 },
  mine: { clip: 'pickaxing', from: 1.45, to: 2.6, impact: 2.1 },
  hammer: { clip: 'hammering', from: 1.1, to: 2.1, impact: 1.6 },
  slash: { clip: 'sliceDiagonal', from: 0, to: 1, impact: 0.4 },
  slashBack: { clip: 'sliceHorizontal', from: 0.1, to: 1.2, impact: 0.27 },
  hack: { clip: 'chopAttack', from: 0, to: 1.07, impact: 0.58 },
  slam: { clip: 'slam', from: 0, to: 1.63, impact: 0.8 },
  pickUp: { clip: 'pickUp', from: 0, to: 1.3, impact: 0.5 },
  hurt: { clip: 'hit', from: 0, to: 0.67, impact: 0.1 },
  cheer: { clip: 'cheer', from: 0, to: 1.67, impact: 0.5 },
  lieDown: { clip: 'lieDown', from: 0, to: 3, impact: 2 },
  /** For people. `fall` takes the body apart, which only skeletons survive. */
  collapse: { clip: 'lieDown', from: 0, to: 3, impact: 2 },
  getUp: { clip: 'getUp', from: 0, to: 2.33, impact: 1 },
  cast: { clip: 'fishCast', from: 0, to: 1.93, impact: 1.35 },
  reel: { clip: 'fishCatch', from: 0, to: 2.6, impact: 1 },
  dig: { clip: 'digging', from: 0, to: 1.33, impact: 0.42 },
  stir: { clip: 'working', from: 0, to: 2.53, impact: 1.2 },
  sitDown: { clip: 'sitDown', from: 0, to: 1, impact: 0.8 },
  sitUp: { clip: 'sitUp', from: 0, to: 1.13, impact: 0.8 },
  wave: { clip: 'wave', from: 0, to: 2.13, impact: 0.5 },
  use: { clip: 'interact', from: 0, to: 1.3, impact: 0.5 },
  rise: { clip: 'skeletonRise', from: 0, to: 3.57, impact: 3 },
  fall: { clip: 'skeletonFall', from: 0, to: 2, impact: 1.9 },
} as const;
export type MoveId = keyof typeof MOVES;
export type Gait =
  'fishIdle' | 'fishStruggle' | 'lie' | 'sit' | 'idle' | 'walk' | 'run' | 'skeletonIdle' | 'skeletonWalk';

/** One move in progress. The renderer starts its clip when it sees a new object here. */
export interface Action {
  readonly move: MoveId;
  readonly speed: number;
  /** Seconds since the start, at normal game speed. */
  time: number;
}
interface ActionOptions {
  speed?: number;
  onImpact?: () => void;
  onDone?: () => void;
  /** Stay in the last pose, such as after a fall. */
  hold?: boolean;
}
interface RunningAction extends Action, Omit<ActionOptions, 'speed'> {
  struck: boolean;
  held: boolean;
}

const TURN_SPEED = 14;

/** Someone with a place, a direction and something to do. Shared by the hero, helpers and foes. */
export class Body {
  readonly position: Vec2;
  /** Where they were one step ago, so the renderer can draw in between. */
  readonly previous: Vec2 & { yaw: number };
  /** Where they want to look. `yaw` turns towards it. */
  heading: number;
  yaw: number;
  gait: Gait = 'idle';
  /** Height above the ground, such as on a bed. */
  lift = 0;
  /** Playback speed of the gait. */
  pace = 1;
  private current: RunningAction | null = null;

  constructor(at: Vec2, heading = 0) {
    this.position = { x: at.x, z: at.z };
    this.heading = heading;
    this.yaw = heading;
    this.previous = { x: at.x, z: at.z, yaw: heading };
  }

  get action(): Action | null {
    return this.current;
  }
  get busy(): boolean {
    return this.current !== null;
  }

  /** Puts them somewhere else at once, without a glide. */
  place(at: Vec2, heading = this.heading): void {
    this.position.x = at.x;
    this.position.z = at.z;
    this.heading = this.yaw = heading;
    Object.assign(this.previous, this.position, { yaw: heading });
  }
  look(at: Vec2): void {
    this.heading = headingTo(this.position, at);
  }
  advance(distance: number, heading = this.heading): void {
    this.position.x += Math.sin(heading) * distance;
    this.position.z += Math.cos(heading) * distance;
  }
  move(gait: Gait, pace = 1): void {
    this.gait = gait;
    this.pace = pace;
  }

  perform(move: MoveId, options: ActionOptions = {}): void {
    this.current = { ...options, move, speed: options.speed ?? 1, time: 0, struck: false, held: false };
  }
  stop(): void {
    this.current = null;
  }

  /** Call before anything moves in a step. */
  begin(): void {
    Object.assign(this.previous, this.position, { yaw: this.yaw });
  }
  step(dt: number): void {
    this.yaw = lerpAngle(this.yaw, this.heading, 1 - Math.exp(-TURN_SPEED * dt));
    const action = this.current;
    if (!action) return;
    action.time += dt * action.speed;
    const { from, to, impact } = MOVES[action.move];
    if (!action.struck && action.time >= impact - from) {
      action.struck = true;
      action.onImpact?.();
    }
    if (this.current !== action || action.held || action.time < to - from) return;
    if (action.hold) action.held = true;
    else this.current = null;
    action.onDone?.();
  }
}

export interface Obstacle extends Vec2 {
  r: number;
}

/** Pushes a round body out of other round bodies. */
export function pushOut(p: Vec2, radius: number, obstacles: Iterable<Obstacle>): void {
  for (const o of obstacles) {
    const dx = p.x - o.x;
    const dz = p.z - o.z;
    const reach = radius + o.r;
    const square = dx * dx + dz * dz;
    if (square >= reach * reach || square < 1e-6) continue;
    const d = Math.sqrt(square);
    p.x = o.x + (dx / d) * reach;
    p.z = o.z + (dz / d) * reach;
  }
}
