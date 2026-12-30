/** What every view needs to know about the frame that is being drawn. Written once per frame by the world. */
export const frame = {
  /** Seconds since the start, for things that move by themselves. */
  time: 0,
  /** Seconds since the last frame. Short of real time in slow motion. */
  delta: 0,
  /** How far this frame is between the last two simulation steps, 0 to 1. */
  alpha: 0,
};
/** The clock for shaders. */
export const shaderTime = { value: 0 };
/** How hard it storms, 0 to 1, for shaders: wilder trees, a rougher sea, and darker clouds. */
export const shaderStorm = { value: 0 };
export const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Randomness for the eye only. The simulation has its own seeded numbers. */
export const random = (min: number, max: number) => min + Math.random() * (max - min);
export const pickOne = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
/** True about `perSecond` times a second. */
export const now = (perSecond: number) => Math.random() < perSecond * frame.delta;

export const ease = {
  out: (k: number) => 1 - (1 - k) ** 3,
  inOut: (k: number) => k * k * (3 - 2 * k),
  /** Goes a little too far and comes back. */
  back: (k: number) => 1 + 2.9 * (k - 1) ** 3 + 1.9 * (k - 1) ** 2,
};
/** The part to move this frame to get somewhere smoothly. */
export const smooth = (speed: number) => 1 - Math.exp(-speed * frame.delta);
