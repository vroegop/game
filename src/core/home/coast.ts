import { angleDelta } from '../math';

/** A bite out of the coast, or a cape when it is less than 0 deep. */
interface Bay {
  /** Direction from the middle of the island, as in Math.atan2(z, x). */
  angle: number;
  /** In radians. */
  width: number;
  depth: number;
}
/** Land that sticks out. Outside its width it changes nothing at all. */
interface Cape {
  angle: number;
  /** From its middle to its side, in radians. */
  width: number;
  length: number;
}
export interface IslandPlan {
  /** The middle. */
  x?: number;
  z?: number;
  radius: number;
  seed: number;
  /** From the water to the grass. */
  beach?: number;
  /** How much the coast swings, as shares of the radius, and how many times around. */
  waves?: readonly (readonly [share: number, times: number])[];
  bays?: readonly Bay[];
  capes?: readonly Cape[];
}

const TURN = Math.PI * 2;
const STEPS = 1440;
const WAVES = [
  [0.07, 3],
  [0.05, 5],
  [0.025, 9],
] as const;

/** An island as an outline. The land, the water, the map and the paths all measure from it. */
export class Island {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly seed: number;
  readonly beach: number;
  /** The part of the world that all of it lies in. */
  readonly box: { left: number; right: number; top: number; bottom: number };
  /** Distance from the middle to the water in every direction, and how slanted the coast is there. */
  private readonly line: Float32Array;
  private readonly slant: Float32Array;

  constructor({ x = 0, z = 0, radius, seed, beach = 3, waves = WAVES, bays = [], capes = [] }: IslandPlan) {
    this.x = x;
    this.z = z;
    this.radius = radius;
    this.seed = seed;
    this.beach = beach;
    this.line = new Float32Array(STEPS);
    this.slant = new Float32Array(STEPS);
    for (let i = 0; i < STEPS; i++) {
      const angle = (i / STEPS) * TURN;
      let d = radius;
      waves.forEach(([share, times], k) => (d += radius * share * Math.sin(times * angle + seed * (k + 1))));
      for (const bay of bays) d -= bay.depth * Math.exp(-((angleDelta(angle, bay.angle) / bay.width) ** 2));
      for (const { angle: middle, width, length } of capes) {
        const off = Math.abs(angleDelta(angle, middle)) / width;
        if (off < 1) d += length * Math.cos((off * Math.PI) / 2) ** 2;
      }
      this.line[i] = d;
    }
    const box = { left: x, right: x, top: z, bottom: z };
    this.line.forEach((d, i) => {
      const [px, pz] = [x + Math.cos((i / STEPS) * TURN) * d, z + Math.sin((i / STEPS) * TURN) * d];
      box.left = Math.min(box.left, px);
      box.right = Math.max(box.right, px);
      box.top = Math.min(box.top, pz);
      box.bottom = Math.max(box.bottom, pz);
    });
    this.box = box;
    for (let i = 0; i < STEPS; i++) {
      const rise = this.line[(i + 1) % STEPS]! - this.line[(i + STEPS - 1) % STEPS]!;
      this.slant[i] = 1 / Math.hypot(1, rise / ((2 * TURN) / STEPS) / this.line[i]!);
    }
  }

  /** Distance from the middle to the water in a direction. */
  coast(angle: number): number {
    return this.read(this.line, angle);
  }
  /** Paces from the water, about. Below 0 is in the sea. */
  inland(x: number, z: number): number {
    const dx = x - this.x;
    const dz = z - this.z;
    const angle = Math.atan2(dz, dx);
    return (this.read(this.line, angle) - Math.sqrt(dx * dx + dz * dz)) * this.read(this.slant, angle);
  }

  private read(values: Float32Array, angle: number): number {
    const turns = angle / TURN;
    const at = (turns - Math.floor(turns)) * STEPS;
    const i = Math.floor(at);
    const a = values[i % STEPS]!;
    return a + (values[(i + 1) % STEPS]! - a) * (at - i);
  }
}
