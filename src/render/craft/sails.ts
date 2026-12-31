import { Group, Matrix4, Vector3 } from 'three';
import { angleDelta, clamp } from '../../core/math';
import { smooth } from '../engine/frame';
import { bake, build, type Part } from '../engine/geometry';
import { block, shapes } from './block';
import { sheet, type Point } from './sheet';

interface Cloth {
  cloth: string;
  stripe: string;
}
/** A sail that turns by itself. Its model stands in a space where it turns around the y axis. */
export interface Sail {
  parts: readonly Part[];
  /** From that space to the boat. */
  place: Matrix4;
  /** Radians that it turns to each side at most. */
  most: number;
  /** A square sail hangs from its yard. The others go from their mast or line to the back. */
  square: boolean;
}

/**
 * A sail with three corners. It turns around the line from `low` to `high`, and its third corner is loose.
 * The wind fills it to +x.
 */
export function loose(
  { cloth, stripe }: Cloth,
  {
    low,
    high,
    corner,
    rows,
    most,
    swell = 0.5,
  }: {
    low: Point;
    high: Point;
    corner: Point;
    rows: number;
    most: number;
    swell?: number;
  },
): Sail {
  const from = new Vector3(...low);
  const up = new Vector3(...high).sub(from).normalize();
  // The loose corner lies towards -z of its space.
  const side = new Vector3().crossVectors(up, new Vector3(0, 0, 1)).normalize();
  const ahead = new Vector3().crossVectors(side, up).normalize();
  const place = new Matrix4().makeBasis(side, up, ahead).setPosition(from);
  const back = place.clone().invert();
  const at = (p: Point) => new Vector3(...p).applyMatrix4(back);
  const [top, foot, end] = [at(high), at(low), at(corner)];
  const g = new Group();
  const point = (down: number, along: number): Point => {
    const line = foot.clone().lerp(end, along);
    const p = top.clone().lerp(line, down);
    p.x += Math.sin(along * Math.PI) * Math.sin(Math.min(1, down * 1.1) * Math.PI) * swell;
    return [p.x, p.y, p.z];
  };
  const grid = Array.from({ length: rows + 1 }, (_, j) =>
    Array.from({ length: 6 }, (__, i) => point(0.02 + (j / rows) * 0.98, i / 5)),
  );
  for (let j = 1; j < grid.length; j++)
    block(g, sheet([grid[j - 1]!, grid[j]!], true), {
      color: j % 3 ? cloth : stripe,
      at: [0, 0, 0],
      size: [1, 1, 1],
    });
  return { parts: bake(g), place, most, square: false };
}

/** A square sail under its yard, which turns around the mast at `at`. The wind fills it to +z. */
export function square(
  { cloth, stripe }: Cloth,
  { at, wide, drop, wood, most }: { at: Point; wide: number; drop: number; wood: string; most: number },
): Sail {
  const g = new Group();
  const rows = [0, 0.18, 0.43, 0.7, 1];
  const point = (down: number, k: number): Point => [
    (k - 0.5) * (wide - down * wide * 0.1),
    -down * drop,
    0.12 + Math.sin(k * Math.PI) * Math.sin(down * Math.PI * 0.94 + 0.1) * 0.55,
  ];
  const grid = rows.map((down) => Array.from({ length: 7 }, (_, i) => point(down, i / 6)));
  for (let j = 1; j < grid.length; j++)
    block(g, sheet([grid[j - 1]!, grid[j]!], true), {
      color: j === 3 ? stripe : cloth,
      at: [0, 0, 0],
      size: [1, 1, 1],
    });
  for (const [y, half] of [
    [0, wide / 2 + 0.05],
    [-drop, wide * 0.45],
  ] as const)
    block(g, shapes.cylinder, {
      color: wood,
      at: [0, y, 0.1],
      size: [0.06, half * 2, 0.06],
      turn: [0, 0, Math.PI / 2],
    });
  return { parts: bake(g), place: new Matrix4().makeTranslation(...at), most, square: true };
}

/** Sails taken in still show a little cloth. */
const TAKEN_IN = 0.16;

/** The sails of one boat. They turn with the wind, fill to the side it blows to, and are set and taken in. */
export class Rig {
  readonly object = new Group();
  private readonly sails: readonly { sail: Sail; model: Group }[];
  /** Radians that they are turned, how much of them is set, and to which side they fill. */
  private turn = 0;
  private set = 1;
  private side = 1;

  constructor(sails: readonly Sail[], scale = 1) {
    this.object.scale.setScalar(scale);
    this.sails = sails.map((sail) => {
      const frame = new Group();
      sail.place.decompose(frame.position, frame.quaternion, frame.scale);
      const model = build(sail.parts);
      frame.add(model);
      this.object.add(frame);
      return { sail, model };
    });
  }

  /** `wind` is where it blows to, seen from the bow: 0 is from straight behind. `set` goes from 0 to 1. */
  update(wind: number, set: number, k = smooth(2.2)): void {
    const blows = angleDelta(0, wind);
    // Halfway between the course and the wind a sail pulls best.
    // Straight from behind both sides are as good, so it stays where it is.
    const to = Math.abs(blows) < 0.15 ? Math.sign(this.side) || 1 : Math.sign(blows);
    this.turn += (blows / 2 - this.turn) * k;
    this.set += (set - this.set) * smooth(3);
    this.side += (to - this.side) * k;
    const part = TAKEN_IN + (1 - TAKEN_IN) * this.set;
    // A sail that swings to the other side is flat for a moment.
    const full = this.side * Math.max(0.25, this.set);
    for (const { sail, model } of this.sails) {
      if (sail.square) {
        model.rotation.y = clamp(this.turn, -sail.most, sail.most);
        // Close to the wind it hardly fills.
        model.scale.set(1, part, 1 - Math.min(0.6, Math.abs(blows) * 0.2));
        continue;
      }
      // Far out with the wind from behind, close to the middle of the boat against it.
      const out = ((Math.PI - Math.abs(blows)) / 2) * this.side;
      const swing = clamp(out, -sail.most, sail.most);
      model.rotation.y += (-swing - model.rotation.y) * Math.min(1, k * 2);
      model.scale.set(Math.abs(full) < 0.06 ? 0.06 : full, 1, part);
    }
  }
}
