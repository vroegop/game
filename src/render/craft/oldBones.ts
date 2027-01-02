import { Color, Group, type Mesh } from 'three';
import { bake, type Part } from '../engine/geometry';
import { palette } from '../palette';
import { block, shapes, type Triple } from './block';
import type { Point } from './sheet';
import { between, sweep } from './sweep';

const [PALE, WORN] = palette.bones as [string, string];
const pale = new Color(PALE);
const worn = new Color(WORN);
const mixed = new Color();
const IVORY = palette.ivory;

type Width = (along: number) => number;
function bend(
  g: Group,
  path: readonly Point[],
  wide: Width,
  thick: Width = wide,
  rings = 6,
  tint?: readonly [string, string],
): Mesh {
  const [from, to] = tint ? tint.map((c) => new Color(c)) : [worn, pale];
  const mesh = sweep({
    path,
    wide,
    thick,
    across: [0, 0.1, 1],
    rings,
    sides: 6,
    color: (along) =>
      mixed.copy(from!).lerp(to!, 0.35 + 0.65 * Math.sin(Math.min(1, Math.max(0, along)) * 3.1)),
  });
  mesh.castShadow = mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}
const knob = (g: Group, at: Triple, size: Triple, color = PALE, turn: Triple = [0, 0, 0]) =>
  block(g, shapes.ball, { color, at, size, turn });
/** A long bone, thick at both ends. */
function long(g: Group, from: Point, to: Point, wide: number): void {
  const middle = [0, 1, 2].map((i) => (from[i]! + to[i]!) / 2) as unknown as Point;
  bend(g, [from, middle, to], between(wide * 1.5, wide * 0.85, wide * 0.8, wide * 0.85, wide * 1.5));
}
/** Two ribs that come down from a place on the spine and bend in again. */
function ribs(g: Group, [x, y]: readonly [number, number], out: number, down: number, back: number): void {
  for (const s of [-1, 1])
    bend(
      g,
      [
        [x, y, s * 0.08],
        [x - back * 0.3, y - down * 0.16, s * out * 0.82],
        [x - back * 0.8, y - down * 0.58, s * out],
        [x - back, y - down, s * out * 0.55],
      ],
      between(0.1, 0.1, 0.085, 0.05),
      between(0.07, 0.07, 0.06, 0.04),
    );
}
/** One bone of a spine, with a blade that points up. */
function vertebra(g: Group, x: number, y: number, size: number, blade: number, lean = 0): void {
  knob(g, [x, y, 0], [size, size * 0.95, size * 1.1]);
  bend(
    g,
    [
      [x, y + size * 0.4, 0],
      [x - blade * (0.25 + lean), y + size * 0.6 + blade, 0],
    ],
    between(size * 0.3, size * 0.22),
    between(size * 0.62, size * 0.34),
    2,
  );
}

function mammothSkull(): Group {
  const skull = new Group();
  knob(skull, [0.3, 0.28, 0], [0.56, 0.72, 0.52]);
  knob(skull, [0.52, -0.22, 0], [0.42, 0.48, 0.42]);
  knob(skull, [0.72, -0.62, 0], [0.26, 0.42, 0.34], WORN);
  knob(skull, [0.74, 0.1, 0], [0.14, 0.15, 0.13], palette.socket);
  for (const s of [-1, 1]) {
    knob(skull, [0.63, 0.02, s * 0.31], [0.15, 0.15, 0.1], palette.socket, [0, -s * 0.75, 0]);
    bend(
      skull,
      [
        [0.3, -0.05, s * 0.46],
        [0.62, -0.25, s * 0.48],
      ],
      () => 0.07,
    );
    // The jaw.
    bend(
      skull,
      [
        [0.05, -0.3, s * 0.34],
        [0.25, -0.95, s * 0.26],
        [0.72, -1.15, s * 0.1],
      ],
      between(0.09, 0.12, 0.08),
    );
    // Tusks that go down, out and up again.
    bend(
      skull,
      [
        [0.72, -0.62, s * 0.26],
        [1.15, -1.45, s * 0.52],
        [1.95, -1.95, s * 0.86],
        [2.75, -1.55, s * 0.82],
        [3.0, -0.75, s * 0.42],
      ],
      between(0.15, 0.15, 0.13, 0.09, 0.03),
      undefined,
      16,
      IVORY,
    );
  }
  return skull;
}
/** What sticks out of the ground before somebody digs: half a skull with a tusk, and ribs like the beams of a boat. */
export function buriedBones(): readonly Part[] {
  const g = new Group();
  for (const [x, z, size, high] of [
    [0, 0, 2.5, 0.2],
    [1.7, 0.5, 1.5, 0.22],
    [-1.6, -0.2, 1.4, 0.17],
  ] as const)
    block(g, shapes.ball, {
      color: palette.bareEarth,
      at: [x, -0.02, z],
      size: [size, high, size * 0.72],
      fade: 0.1,
    });
  for (let i = 0; i < 5; i++)
    for (const s of [-1, 1]) {
      const [x, high] = [-0.2 - i * 0.52, 1.75 - Math.abs(i - 1.5) * 0.28];
      bend(
        g,
        [
          [x, -0.1, s * 0.95],
          [x - 0.06, high * 0.62, s * 1.0],
          [x - 0.16, high, s * (i === 3 && s > 0 ? 0.75 : 0.34)],
        ],
        between(0.11, 0.1, 0.05),
        between(0.13, 0.12, 0.06),
      );
    }
  const skull = mammothSkull();
  skull.position.set(1.2, 0.3, 0.25);
  skull.rotation.set(0.25, -0.45, 1.05);
  g.add(skull);
  for (const [x, z, r] of [
    [2.5, -0.7, 0.2],
    [-2.6, 0.9, 0.16],
    [0.5, 1.6, 0.14],
  ] as const)
    block(g, shapes.lump, { color: palette.stone[0], at: [x, r * 0.5, z], size: [r, r * 0.8, r] });
  return bake(g);
}

/** A low stone floor with a worn edge, for what stands in the village. */
export function plinth(long: number, deep: number): readonly Part[] {
  const g = new Group();
  const [n, m] = [Math.round(long / 1.1), Math.round(deep / 1.1)];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++)
      block(g, shapes.box, {
        color: palette.stone[(i * 2 + j) % 3]!,
        at: [(i - (n - 1) / 2) * (long / n), 0.08, (j - (m - 1) / 2) * (deep / m)],
        size: [long / n - 0.05, 0.2, deep / m - 0.05],
        worn: 0.05,
      });
  return bake(g);
}

/** A mammoth, looking to +x. */
export function mammoth(): readonly Part[] {
  const g = new Group();
  const spine = (k: number): [number, number] => [1.15 - k * 3.5, 3.55 - 1.5 * (k - 0.12) ** 2];
  for (let i = 0; i <= 10; i++) {
    const [x, y] = spine(i / 10);
    vertebra(g, x, y, 0.19, i < 5 ? 0.55 - i * 0.07 : 0.2);
  }
  for (let i = 0; i < 7; i++) {
    const [x, y] = spine(0.1 + i * 0.1);
    ribs(g, [x, y], 0.86 - Math.abs(i - 2.5) * 0.06, 1.72 - i * 0.13, 0.35);
  }
  // A short tail.
  [0, 1, 2, 3].forEach((i) =>
    knob(g, [-2.55 - i * 0.16, 2.12 - i * 0.27, 0], [0.11 - i * 0.015, 0.15, 0.1 - i * 0.012]),
  );
  for (const s of [-1, 1]) {
    // Shoulder blade and front leg.
    bend(
      g,
      [
        [0.55, 3.4, s * 0.5],
        [0.95, 2.2, s * 0.72],
      ],
      between(0.07, 0.1),
      between(0.42, 0.18),
      4,
    );
    long(g, [0.98, 2.2, s * 0.72], [0.72, 1.2, s * 0.72], 0.16);
    long(g, [0.72, 1.16, s * 0.72], [0.82, 0.22, s * 0.72], 0.14);
    // Hips and back leg.
    bend(
      g,
      [
        [-1.95, 2.95, s * 0.2],
        [-2.0, 2.45, s * 0.62],
      ],
      between(0.12, 0.14),
      between(0.42, 0.24),
      4,
    );
    long(g, [-2.0, 2.4, s * 0.62], [-1.72, 1.25, s * 0.66], 0.17);
    long(g, [-1.72, 1.2, s * 0.66], [-1.95, 0.22, s * 0.66], 0.14);
    for (const x of [0.86, -1.9]) {
      knob(g, [x, 0.14, s * (x > 0 ? 0.72 : 0.66)], [0.26, 0.15, 0.25], WORN);
      for (const dz of [-0.13, 0, 0.13])
        knob(g, [x + 0.22, 0.08, s * (x > 0 ? 0.72 : 0.66) + dz], [0.1, 0.09, 0.065]);
    }
  }
  // The neck, and a high skull with a dome.
  knob(g, [1.32, 3.5, 0], [0.2, 0.2, 0.22]);
  knob(g, [1.55, 3.44, 0], [0.2, 0.2, 0.22]);
  const skull = mammothSkull();
  skull.position.set(1.7, 3.45, 0);
  skull.rotation.z = -0.06;
  g.add(skull);
  return bake(g);
}
