import type { BufferGeometry } from 'three';
import { ExtrudeGeometry, Group, LatheGeometry, type Mesh, Shape, Vector2 } from 'three';
import { bake, build, type Part } from '../engine/geometry';
import { palette } from '../palette';
import { block, shapes, smooth } from './block';

/** What cows give, and what is made of it. */

type Point = readonly [x: number, z: number];

/** A soft outline through some points, as a flat thing that lies on the ground and is one pace high. */
function flat(points: readonly Point[], bevel: number, high: number): BufferGeometry {
  const shape = new Shape();
  const at = (i: number) => new Vector2(...points[(i + points.length) % points.length]!);
  const between = (i: number) =>
    at(i)
      .add(at(i + 1))
      .multiplyScalar(0.5);
  shape.moveTo(...between(-1).toArray());
  points.forEach((_, i) => shape.quadraticCurveTo(...at(i).toArray(), ...between(i).toArray()));
  return new ExtrudeGeometry(shape, {
    depth: Math.max(0.001, high - bevel),
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 2,
    curveSegments: 4,
  }).rotateX(-Math.PI / 2);
}
const lay = (g: Group, shape: BufferGeometry, color: string, y: number, size: Point = [1, 1]): Mesh =>
  block(g, shape, { color, at: [0, y, 0], size: [size[0], 1, size[1]], fade: 0 });

/** Half of the outline of a hide: neck, front leg, belly, hind leg, tail. */
const HALF: readonly Point[] = [
  [0.17, -1.13],
  [0.27, -0.88],
  [0.44, -0.74],
  [0.78, -0.93],
  [0.99, -0.77],
  [0.84, -0.5],
  [0.63, -0.3],
  [0.68, 0.06],
  [0.63, 0.38],
  [0.8, 0.6],
  [1.0, 0.92],
  [0.8, 1.05],
  [0.5, 0.82],
  [0.23, 0.86],
  [0.08, 0.95],
  [0.07, 1.22],
];
const OUTLINE: readonly Point[] = [...HALF, ...[...HALF].reverse().map(([x, z]) => [-x, z] as const)];
const SPOTS: readonly (readonly Point[])[] = [
  [
    [-0.62, -0.62],
    [-0.3, -0.86],
    [0.06, -0.8],
    [0.02, -0.5],
    [0.16, -0.22],
    [-0.18, -0.06],
    [-0.36, -0.28],
    [-0.66, -0.34],
  ],
  [
    [0.2, -0.34],
    [0.5, -0.36],
    [0.7, -0.08],
    [0.62, 0.26],
    [0.66, 0.5],
    [0.34, 0.52],
    [0.2, 0.24],
    [0.02, 0.06],
  ],
  [
    [-0.68, 0.16],
    [-0.38, 0.02],
    [-0.04, 0.24],
    [0.08, 0.62],
    [-0.16, 0.84],
    [-0.36, 0.62],
    [-0.62, 0.74],
    [-0.78, 0.46],
  ],
  [
    [0.5, 0.62],
    [0.82, 0.66],
    [1.0, 0.94],
    [0.76, 1.04],
    [0.54, 0.84],
  ],
  [
    [0.48, -0.72],
    [0.8, -0.94],
    [0.98, -0.72],
    [0.78, -0.48],
    [0.56, -0.5],
  ],
];
/** A hide as large as two patches of floor, with its lighter side up. */
export function cowRug(): readonly Part[] {
  const { fur, spots, inside } = palette.hide;
  const g = new Group();
  lay(g, flat(OUTLINE, 0.025, 0.04), inside, 0.03, [1.035, 1.03]);
  lay(g, flat(OUTLINE, 0.025, 0.045), fur, 0.055);
  for (const spot of SPOTS) lay(g, flat(spot, 0.012, 0.012), spots, 0.098);
  return bake(g);
}

/** A hide that is rolled up, with a string around it. */
export function rolledHide(): Group {
  const { fur, spots, inside } = palette.hide;
  const g = new Group();
  const all = new Group();
  const along = [0, 0, Math.PI / 2] as const;
  block(all, shapes.cylinder, {
    color: fur,
    ends: inside,
    at: [0, 0.23, 0],
    size: [0.23, 0.86, 0.23],
    turn: along,
  });
  for (const x of [-0.435, 0.435]) {
    block(all, shapes.cylinder, { color: fur, at: [x, 0.23, 0], size: [0.135, 0.03, 0.135], turn: along });
    block(all, shapes.cylinder, {
      color: inside,
      at: [x * 1.03, 0.23, 0],
      size: [0.075, 0.03, 0.075],
      turn: along,
    });
  }
  // The end that is still loose.
  block(all, shapes.box, { color: inside, at: [0, 0.03, 0.24], size: [0.84, 0.045, 0.34], worn: 0.02 });
  block(all, shapes.box, { color: fur, at: [0, 0.06, 0.23], size: [0.84, 0.04, 0.32], worn: 0.02 });
  for (const [x, turn, wide, long] of [
    [-0.3, 0.7, 0.15, 0.13],
    [-0.19, -0.5, 0.1, 0.1],
    [0.06, 0.95, 0.12, 0.15],
    [0.3, 0.1, 0.13, 0.14],
    [0.02, -0.35, 0.09, 0.09],
  ] as const) {
    const [up, out] = [Math.cos(turn), Math.sin(turn)];
    block(all, shapes.ball, {
      color: spots,
      at: [x, 0.23 + up * 0.215, out * 0.215],
      size: [wide, 0.028, long],
      turn: [turn, 0, 0],
      fade: 0,
    });
  }
  const [light] = palette.string;
  for (const x of [-0.17, 0.19])
    block(all, shapes.cylinder, { color: light, at: [x, 0.23, 0], size: [0.245, 0.04, 0.245], turn: along });
  all.rotation.y = 0.3;
  g.add(all);
  return build(bake(new Group().add(g)));
}

/** A round bottle of milk with a cork. */
export function milk(): Group {
  const { bottle, glass, cork } = palette.milk;
  const g = new Group();
  const turned = (points: readonly Point[]) =>
    smooth(
      new LatheGeometry(
        points.map(([r, y]) => new Vector2(r, y)),
        14,
      ),
    );
  const body = turned([
    [0, 0],
    [0.2, 0],
    [0.255, 0.05],
    [0.265, 0.3],
    [0.23, 0.42],
    [0.13, 0.53],
    [0.115, 0.6],
  ]);
  block(g, body, { color: bottle, at: [0, 0, 0], size: [1, 1, 1], fade: 0.06 });
  const neck = turned([
    [0.115, 0.6],
    [0.115, 0.68],
    [0.155, 0.7],
    [0.155, 0.76],
    [0.1, 0.78],
    [0, 0.78],
  ]);
  block(g, neck, { color: glass, at: [0, 0, 0], size: [1, 1, 1], fade: 0 });
  block(g, shapes.cylinder, { color: cork, at: [0, 0.82, 0], size: [0.095, 0.12, 0.095] });
  return build(bake(g));
}

const CUT: readonly Point[] = [
  [-0.34, -0.12],
  [-0.2, -0.27],
  [0.06, -0.24],
  [0.27, -0.24],
  [0.38, -0.04],
  [0.3, 0.17],
  [0.1, 0.2],
  [-0.08, 0.26],
  [-0.3, 0.19],
  [-0.4, 0.04],
];
/** A thick cut of meat. */
export function slab(g: Group, color: string, high: number, size: number): Mesh {
  return block(g, flat(CUT, 0.045, high), { color, at: [0, 0, 0], size: [size, 1, size] });
}
export function beef(): Group {
  const { meat, vein, fat } = palette.beef;
  const g = new Group();
  slab(g, fat, 0.17, 1.12).position.y = 0.045;
  slab(g, meat, 0.17, 0.95).position.set(0.01, 0.075, 0.005);
  for (const [x, z, long, turn] of [
    [0.16, -0.06, 0.13, 0.7],
    [-0.02, 0.1, 0.1, -0.4],
    [0.22, 0.07, 0.07, -0.9],
  ] as const)
    block(g, shapes.ball, {
      color: vein,
      at: [x, 0.247, z],
      size: [long, 0.014, 0.022],
      turn: [0, turn, 0],
      fade: 0,
    });
  // The bone, cut through.
  block(g, shapes.cylinder, { color: fat, at: [-0.2, 0.235, -0.04], size: [0.085, 0.06, 0.085] });
  block(g, shapes.cylinder, { color: vein, at: [-0.2, 0.262, -0.04], size: [0.042, 0.02, 0.042], worn: 0 });
  return build(bake(g));
}
