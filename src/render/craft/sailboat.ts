import { BufferGeometry, Float32BufferAttribute, Group } from 'three';
import { bake, type Part } from '../engine/geometry';
import { palette } from '../palette';
import { block, shapes } from './block';

/** Height of the deck in the model. */
export const SAILBOAT_DECK = 1.05;
const { wood, woodEnd, post, sail, binding } = palette;

export type Point = readonly [number, number, number];
/** A sheet between rows of points, seen from both sides or only from outside. */
export function sheet(rows: readonly (readonly Point[])[], twoSided = false): BufferGeometry {
  const p: number[] = [];
  const quad = (a: Point, b: Point, c: Point, d: Point) => p.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let j = 1; j < rows.length; j++)
    for (let i = 1; i < rows[j]!.length; i++) {
      const [a, b, c, d] = [rows[j - 1]![i - 1]!, rows[j - 1]![i]!, rows[j]![i]!, rows[j]![i - 1]!];
      quad(a, b, c, d);
      if (twoSided) quad(d, c, b, a);
    }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new Float32BufferAttribute(p, 3));
  shape.computeVertexNormals();
  shape.setAttribute('uv', new Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2));
  return shape;
}

/** Along the hull: how far from the captain, half its width, and the height of its side. */
const RIBS = [
  [-2.5, 0.95, 1.75],
  [-1.6, 1.3, 1.55],
  [-0.4, 1.5, 1.42],
  [1, 1.45, 1.42],
  [2.3, 1.12, 1.55],
  [3.4, 0.62, 1.78],
  [4.3, 0.04, 2.05],
] as const;
const MAST = { z: 1.25, top: 6.6 } as const;
const BOW = RIBS.at(-1)!;

/**
 * A small ship. Its sails are in front of the captain and stand along the ship, so the player stays in
 * view on every course. The front points to +z.
 */
export function sailboat(
  { cloth: linen, stripe }: { cloth: string; stripe: string } = sail,
  hull: string = sail.cloth,
): readonly Part[] {
  const g = new Group();
  const whole = { at: [0, 0, 0], size: [1, 1, 1] } as const;
  // Planks from the keel to the rail: how wide they are there, and how high.
  const planks = [
    [0.35, -0.3, binding],
    [0.8, 0.45, wood[1]],
    [0.96, 0.8, hull],
    [1.02, 1, wood[2]],
  ] as const;
  for (const side of [1, -1])
    for (let k = 1; k < planks.length; k++) {
      const line = ([share, up]: (typeof planks)[number]): Point[] =>
        RIBS.map(([z, half, top]) => [side * half * share, up * top, z - (1 - up) * (z > 3 ? 0.5 : 0)]);
      const [low, high] = [line(planks[k - 1]!), line(planks[k]!)];
      block(g, sheet(side > 0 ? [high, low] : [low, high], true), { color: planks[k]![2], ...whole });
    }
  const stern = (half: number, up: number): Point[] => [
    [half * RIBS[0][1], up * RIBS[0][2], RIBS[0][0]],
    [-half * RIBS[0][1], up * RIBS[0][2], RIBS[0][0]],
  ];
  block(g, sheet([stern(0.35, -0.3), stern(1.02, 1)], true), { color: wood[1], ...whole });
  // Rail and deck.
  for (const side of [1, -1])
    for (let i = 1; i < RIBS.length; i++) {
      const [a, b] = [RIBS[i - 1]!, RIBS[i]!];
      const [dx, dy, dz] = [side * (b[1] - a[1]), b[2] - a[2], b[0] - a[0]];
      const rail = block(g, shapes.box, {
        color: post,
        at: [(side * (a[1] + b[1])) / 2, (a[2] + b[2]) / 2, (a[0] + b[0]) / 2],
        size: [0.2, 0.14, Math.hypot(dx, dy, dz) + 0.08],
      });
      rail.rotation.set(-Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0, 'YXZ');
    }
  block(g, shapes.box, { color: post, at: [0, RIBS[0][2], RIBS[0][0]], size: [2, 0.16, 0.2] });
  for (let i = -4; i <= 4; i++) {
    const x = i * 0.3;
    // Every plank of the deck is as long as the hull is wide there.
    const fits = (z: number) => {
      const next = Math.max(
        1,
        RIBS.findIndex((rib) => rib[0] >= z),
      );
      const [a, b] = [RIBS[next - 1]!, RIBS[next]!];
      return a[1] + ((b[1] - a[1]) * (z - a[0])) / (b[0] - a[0]) > Math.abs(x) + 0.12;
    };
    let [from, to] = [-2.4, 3.8];
    while (!fits(from)) from += 0.1;
    while (!fits(to)) to -= 0.1;
    block(g, shapes.box, {
      color: wood[(i + 4) % 3]!,
      at: [x, SAILBOAT_DECK - 0.06, (from + to) / 2],
      size: [0.29, 0.12, to - from],
    });
  }

  // Mast, the beam in front, and two sails.
  const pole = (from: Point, to: Point, r: number, color: string) => {
    const [dy, dz] = [to[1] - from[1], to[2] - from[2]];
    block(g, shapes.cylinder, {
      color,
      ends: woodEnd,
      at: [0, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
      size: [r, Math.hypot(dy, dz), r],
      turn: [Math.atan2(dz, dy), 0, 0],
    });
  };
  pole([0, 0.9, MAST.z], [0, MAST.top, MAST.z], 0.12, post);
  pole([0, BOW[2] - 0.35, BOW[0] - 0.6], [0, BOW[2] + 0.35, BOW[0] + 1.1], 0.09, post);
  const front: Point = [0, BOW[2] + 0.3, BOW[0] + 0.95];
  /** A sail with three corners that hangs on a line from high to low. The wind blows it out to the side. */
  const cloth = (high: Point, low: Point, back: Point, stripes: number) => {
    const at = (down: number, along: number): Point => {
      const mix = (i: 0 | 1 | 2) =>
        high[i] + down * ((low[i] - high[i]) * (1 - along) + (back[i] - high[i]) * along);
      const swell = Math.sin(along * Math.PI) * Math.sin(Math.min(1, down * 1.1) * Math.PI) * 0.55;
      return [mix(0) - swell, mix(1), mix(2)];
    };
    const rows = Array.from({ length: stripes + 1 }, (_, j) =>
      Array.from({ length: 6 }, (__, i) => at(0.02 + (j / stripes) * 0.98, i / 5)),
    );
    for (let j = 1; j < rows.length; j++)
      block(g, sheet([rows[j - 1]!, rows[j]!], true), { color: j % 3 ? linen : stripe, ...whole });
  };
  cloth([0, MAST.top - 0.3, MAST.z + 0.25], front, [0, 2.1, MAST.z + 0.35], 7);
  cloth([0, MAST.top - 0.5, MAST.z - 0.15], [0, 3.6, MAST.z - 0.15], [0, 3.8, MAST.z - 2.2], 4);
  block(g, shapes.box, {
    color: stripe,
    at: [0, MAST.top + 0.1, MAST.z - 0.4],
    size: [0.03, 0.26, 0.75],
  });
  // Supplies in front of the mast, and the rudder.
  block(g, shapes.box, { color: wood[0], at: [0.35, 1.28, 2], size: [0.6, 0.46, 0.55], turn: [0, 0.3, 0] });
  block(g, shapes.box, { color: post, at: [0.35, 1.53, 2], size: [0.66, 0.08, 0.6], turn: [0, 0.3, 0] });
  block(g, shapes.cylinder, { color: sail.rope, at: [-0.5, 1.14, 1.9], size: [0.28, 0.18, 0.28] });
  block(g, shapes.box, { color: post, at: [0, 0.5, RIBS[0][0] - 0.2], size: [0.12, 1.7, 0.45] });
  return bake(g);
}
