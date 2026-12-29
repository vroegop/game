export interface Vec2 {
  x: number;
  z: number;
}

export const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);
/** Heading from a to b: 0 looks along +z. */
export const headingTo = (a: Vec2, b: Vec2) => Math.atan2(b.x - a.x, b.z - a.z);

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Frame-rate independent smoothing. Higher lambda is faster. */
export const damp = (from: number, to: number, lambda: number, dt: number) =>
  lerp(from, to, 1 - Math.exp(-lambda * dt));

/** Shortest signed angle from a to b, in (-PI, PI]. */
export function angleDelta(a: number, b: number): number {
  const turn = Math.PI * 2;
  const d = (((b - a) % turn) + turn) % turn;
  return d > Math.PI ? d - turn : d;
}

export const lerpAngle = (a: number, b: number, t: number) => a + angleDelta(a, b) * t;
