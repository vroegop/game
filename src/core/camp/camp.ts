import { Emitter } from '../events';
import { angleDelta, clamp, type Vec2 } from '../math';

/**
 * The demo simulation: a mage at a campfire who walks where you tap and casts when you tap them.
 * It is a stand-in for a real game and shows the pattern: plain state, commands in, events out.
 */
export type Emote = 'cast' | 'cheer' | 'wave' | 'jump';

export interface CampEvents {
  walk: Vec2;
  arrive: Vec2;
  emote: { emote: Emote };
  /** The moment in an action that deserves an effect, such as the staff reaching its peak. */
  impact: { emote: Emote; at: Vec2 };
  sparks: { gained: number; total: number; combo: number };
  comboEnd: { combo: number };
}

export interface CampState {
  position: Vec2;
  heading: number;
  speed: number;
  target: Vec2 | null;
  emote: Emote | null;
  sparks: number;
  combo: number;
}

/** Seconds. `impact` must match the moment in the clip; `total` ends slightly before the clip does. */
export const EMOTES: Record<Emote, { impact: number; total: number }> = {
  cast: { impact: 0.55, total: 1.3 },
  cheer: { impact: 0.3, total: 1.6 },
  wave: { impact: 0.3, total: 2 },
  jump: { impact: 0.75, total: 1.1 },
};

export const WALK_SPEED = 3.4;
export const COMBO_WINDOW = 1.4;
const ARENA_RADIUS = 2.7;
const TURN_SPEED = 12;
const ARRIVE_DISTANCE = 0.05;

export interface Obstacle extends Vec2 {
  radius: number;
}

export class CampSim {
  readonly events = new Emitter<CampEvents>();
  readonly state: CampState;
  private readonly obstacles: readonly Obstacle[];
  private emoteTime = 0;
  private comboLeft = 0;

  constructor(options: { sparks?: number; start?: Vec2; obstacles?: readonly Obstacle[] } = {}) {
    this.obstacles = options.obstacles ?? [];
    this.state = {
      position: { ...(options.start ?? { x: 0, z: 0 }) },
      heading: 0,
      speed: 0,
      target: null,
      emote: null,
      sparks: options.sparks ?? 0,
      combo: 0,
    };
  }

  walkTo(point: Vec2): Vec2 {
    const target = this.reachable(point);
    this.state.target = target;
    this.state.emote = null;
    this.events.emit('walk', target);
    return target;
  }

  play(emote: Emote): void {
    this.state.target = null;
    this.state.speed = 0;
    this.state.emote = emote;
    this.emoteTime = 0;
    this.events.emit('emote', { emote });
  }

  /** Every tap counts right away, even in the middle of a cast. Waiting for a clip feels broken. */
  tapHero(): void {
    const s = this.state;
    s.combo += 1;
    this.comboLeft = COMBO_WINDOW;
    const gained = Math.min(1 + Math.floor(s.combo / 5), 5);
    s.sparks += gained;
    if (s.emote !== 'cast') this.play('cast');
    this.events.emit('sparks', { gained, total: s.sparks, combo: s.combo });
  }

  step(dt: number): void {
    this.stepEmote(dt);
    this.stepWalk(dt);
    if (this.state.combo > 0) {
      this.comboLeft -= dt;
      if (this.comboLeft <= 0) {
        const combo = this.state.combo;
        this.state.combo = 0;
        this.events.emit('comboEnd', { combo });
      }
    }
  }

  private stepEmote(dt: number): void {
    const s = this.state;
    if (!s.emote) return;
    const { impact, total } = EMOTES[s.emote];
    // Emotes are for the player, so turn towards the camera (heading 0).
    const turn = angleDelta(s.heading, 0);
    s.heading += clamp(turn, -TURN_SPEED * dt, TURN_SPEED * dt);
    const before = this.emoteTime;
    this.emoteTime += dt;
    if (before < impact && this.emoteTime >= impact) {
      this.events.emit('impact', { emote: s.emote, at: { ...s.position } });
    }
    if (this.emoteTime >= total) s.emote = null;
  }

  private stepWalk(dt: number): void {
    const s = this.state;
    if (!s.target) {
      s.speed = 0;
      return;
    }
    const dx = s.target.x - s.position.x;
    const dz = s.target.z - s.position.z;
    const distance = Math.hypot(dx, dz);
    const move = WALK_SPEED * dt;
    if (distance <= Math.max(move, ARRIVE_DISTANCE)) {
      s.position = { ...s.target };
      s.target = null;
      s.speed = 0;
      this.events.emit('arrive', { ...s.position });
      return;
    }
    const turn = angleDelta(s.heading, Math.atan2(dx, dz));
    s.heading += clamp(turn, -TURN_SPEED * dt, TURN_SPEED * dt);
    s.speed = WALK_SPEED;
    const next = { x: s.position.x + (dx / distance) * move, z: s.position.z + (dz / distance) * move };
    s.position = this.slideAround(next, s.position, s.target);
  }

  private reachable(point: Vec2): Vec2 {
    const p = { x: point.x, z: point.z };
    for (const o of this.obstacles) {
      const d = Math.hypot(p.x - o.x, p.z - o.z);
      if (d >= o.radius) continue;
      // A tap in the middle of an obstacle has no direction. Send the hero to its near side.
      const nx = d > 1e-4 ? (p.x - o.x) / d : 0;
      const nz = d > 1e-4 ? (p.z - o.z) / d : 1;
      p.x = o.x + nx * o.radius;
      p.z = o.z + nz * o.radius;
    }
    const r = Math.hypot(p.x, p.z);
    return r > ARENA_RADIUS ? { x: (p.x / r) * ARENA_RADIUS, z: (p.z / r) * ARENA_RADIUS } : p;
  }

  /** Keeps the walk outside obstacles by moving along their edge, on the side nearest the target. */
  private slideAround(next: Vec2, from: Vec2, target: Vec2): Vec2 {
    for (const o of this.obstacles) {
      if (Math.hypot(next.x - o.x, next.z - o.z) >= o.radius - 1e-6) continue;
      const angle = Math.atan2(from.x - o.x, from.z - o.z);
      const goal = Math.atan2(target.x - o.x, target.z - o.z);
      const step = Math.hypot(next.x - from.x, next.z - from.z) / o.radius;
      const a = angle + clamp(angleDelta(angle, goal), -step, step);
      return { x: o.x + Math.sin(a) * o.radius, z: o.z + Math.cos(a) * o.radius };
    }
    return next;
  }
}
