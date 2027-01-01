import { ALARM, SHOT, SIGHT, STEALTH } from '../data';
import { angleDelta, clamp, headingTo, lerp, type Vec2 } from '../math';

/** How the thumb makes a hunter walk. */
export interface Step {
  how: 'still' | 'sneak' | 'run';
  /** Paces a second. */
  speed: number;
  /** How far it can be heard, before anything that makes it louder or quieter. */
  noise: number;
}
export function stepOf(amount: number): Step {
  const { sneaks, sneakSpeed, runSpeed, noise } = STEALTH;
  if (amount <= 0) return { how: 'still', speed: 0, noise: noise.still };
  const sneaking = amount <= sneaks;
  const part = sneaking ? amount / sneaks : clamp((amount - sneaks) / (1 - sneaks), 0, 1);
  return sneaking
    ? { how: 'sneak', speed: lerp(...sneakSpeed, part), noise: lerp(...noise.sneak, part) }
    : { how: 'run', speed: lerp(...runSpeed, part), noise: lerp(...noise.run, part) };
}

/** Radians a second that a thumb turns the hunter, which is this far to the side of the stick. */
export function turnOf(across: number): number {
  const { turns, straight } = STEALTH;
  const part = clamp((Math.abs(across) - straight) / (1 - straight), 0, 1);
  return Math.sign(across) * turns * part ** 1.5;
}

/** What a level of hunting leaves of the noise. */
export const quietAt = (level: number) =>
  1 - Math.min(STEALTH.mostQuiet, Math.max(0, level - 1) * STEALTH.perLevel);

/** What the wind makes of a sound on its way. `wind` is where it blows to, and `way` where the sound goes. */
export function windOn(wind: number, way: number): number {
  const along = Math.cos(angleDelta(wind, way));
  return along > 0 ? lerp(1, STEALTH.windFor, along) : lerp(1, STEALTH.windAgainst, -along);
}

/** How well a deer sees, as far as it is about the deer and its surroundings. */
export interface Eyes {
  position: Vec2;
  yaw: number;
  head: 'down' | 'up' | 'looks';
}
/** How far it sees in a direction, `off` from straight ahead. It sees little of what is behind it. */
export function sightTo(off: number): number {
  const turned = Math.abs(angleDelta(0, off)) / (Math.PI / 2);
  const soft = (k: number) => k * k * (3 - 2 * k);
  return turned < 1
    ? lerp(SIGHT.front, SIGHT.side, soft(turned))
    : lerp(SIGHT.side, SIGHT.back, soft(turned - 1));
}
export const headFactor = (head: Eyes['head']) =>
  head === 'down' ? SIGHT.grazing : head === 'looks' ? SIGHT.looking : 1;

/** How much of a hunter there is to see. */
export interface Shown {
  how: Step['how'];
  /** In a bush. */
  hidden: boolean;
  night: boolean;
}
export const shownBy = ({ how, hidden, night }: Shown) =>
  (how === 'still' ? SIGHT.still : how === 'sneak' ? SIGHT.sneaking : 1) *
  (hidden && how !== 'run' ? SIGHT.hidden : 1) *
  (night ? SIGHT.night : 1);

/** How far a deer sees somebody who stands at a place. */
export const seesUntil = ({ position, yaw, head }: Eyes, at: Vec2, shown: number) =>
  sightTo(angleDelta(yaw, headingTo(position, at))) * headFactor(head) * shown;

/** How fast a deer gets sure, every second. `part` is how far the sound or the sight reaches, in distances to it. */
export function alarmBy([least, most]: readonly [number, number], part: number): number {
  return part < 1 ? 0 : lerp(least, most, clamp(1 - 1 / part, 0, 1));
}
/** What an animal makes of everything in one step. `sure` is how fast it believes that somebody is there. */
export function alarmAfter(alarm: number, heard: number, seen: number, dt: number, sure = 1): number {
  const more = (alarmBy(ALARM.heard, heard) + alarmBy(ALARM.seen, seen)) * sure;
  return clamp(alarm + (more || -ALARM.calms) * dt, 0, 1);
}

// ---------- The shot ----------

/** The golden part of the way of the ring. */
export function goldFor(aim: {
  level: number;
  tier: number;
  away: number;
  walks: boolean;
  /** How far this arrow goes, and how easy an animal of this size is to hit. */
  reach?: number;
  size?: number;
}): number {
  const { gold, perLevel, perTier, far, walking, widest } = SHOT;
  const { reach = SHOT.reach, size = 1 } = aim;
  const skill = gold + (aim.level - 1) * perLevel;
  const bow = 1 + Math.max(0, aim.tier - 2) * perTier;
  const distance = lerp(1, far, clamp(aim.away / reach, 0, 1));
  return Math.min(widest, skill * bow * distance * size * (aim.walks ? walking : 1));
}
/** How wide the ring is, from 1 to 0 and back, so many seconds after the string was pulled. Null while it is pulled. */
export function ringAt(seconds: number): number | null {
  const t = seconds - SHOT.draw;
  return t < 0 ? null : (1 + Math.cos((t / SHOT.swing) * Math.PI * 2)) / 2;
}
/** Whether an arrow that leaves now hits. */
export function hitsAt(seconds: number, gold: number): boolean {
  const ring = ringAt(seconds);
  return ring !== null && ring <= gold;
}
