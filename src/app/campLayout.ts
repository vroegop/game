import type { Obstacle } from '../core/camp/camp';
import type { Vec2 } from '../core/math';

/** Where things stand on the camp island. The simulation and the renderer both read this. */
const fire: Vec2 = { x: -1.15, z: 0.35 };
const tent: Vec2 = { x: 2.35, z: -2.7 };

export const campLayout = {
  fire,
  tent,
  heroStart: { x: 0.75, z: 0.55 } satisfies Vec2,
  obstacles: [
    { ...fire, radius: 1.15 },
    { ...tent, radius: 2 },
  ] satisfies Obstacle[],
};
