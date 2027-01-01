import { CatmullRomCurve3, Group, TubeGeometry, Vector3 } from 'three';
import { bake, build, type Part } from '../engine/geometry';
import { palette } from '../palette';
import { block, shapes, smooth } from './block';

/** What hunters bring home, and what is made of it. */

type Point = readonly [x: number, y: number, z: number];

/** A horn that gets thinner towards its tip. */
function horn(points: readonly Point[], thick: number, thin: number, steps: number) {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
  const sides = 6;
  const tube = new TubeGeometry(curve, steps, 1, sides, false);
  const { position } = tube.attributes;
  const middle = new Vector3();
  const corner = new Vector3();
  for (let i = 0; i < position!.count; i++) {
    const k = Math.floor(i / (sides + 1)) / steps;
    curve.getPointAt(k, middle);
    corner.fromBufferAttribute(position!, i).sub(middle);
    corner.multiplyScalar(k === 1 ? 0.001 : thick + (thin - thick) * k).add(middle);
    position!.setXYZ(i, corner.x, corner.y, corner.z);
  }
  return smooth(tube);
}
/** The beam, and the points on it. */
const BRANCHES: readonly (readonly [readonly Point[], number, number, number])[] = [
  [
    [
      [0, 0, 0],
      [0.13, 0.17, -0.03],
      [0.33, 0.36, -0.04],
      [0.42, 0.63, 0],
      [0.36, 0.9, 0.05],
    ],
    0.056,
    0.026,
    8,
  ],
  [
    [
      [0.08, 0.1, 0],
      [0.1, 0.19, 0.1],
      [0.07, 0.35, 0.16],
    ],
    0.038,
    0.014,
    4,
  ],
  [
    [
      [0.28, 0.31, -0.02],
      [0.22, 0.47, 0.06],
      [0.2, 0.62, 0.05],
    ],
    0.036,
    0.014,
    4,
  ],
  [
    [
      [0.42, 0.58, 0],
      [0.55, 0.7, 0.03],
      [0.6, 0.87, 0.02],
    ],
    0.034,
    0.014,
    4,
  ],
];
/** One antler. `side` is 1 or -1. */
function antler(color: string, side = 1): Group {
  const g = new Group();
  for (const [points, thick, thin, steps] of BRANCHES) {
    const bent = points.map(([x, y, z]) => [x * side, y, z] as const);
    block(g, horn(bent, thick, thin, steps), { color, at: [0, 0, 0], size: [1, 1, 1], fade: 0.1 });
  }
  block(g, shapes.cylinder, { color, at: [0, 0, 0], size: [0.085, 0.06, 0.085], turn: [0, 0, -0.5 * side] });
  return g;
}

/** As it lies on the ground. */
export function looseAntler(silver = false): Group {
  const one = antler(silver ? palette.antler.silver : palette.antler.horn);
  one.rotation.set(-1.35, 0.3, 0.5, 'YXZ');
  one.position.set(-0.28, 0.1, 0.3);
  one.scale.setScalar(1.05);
  return build(bake(new Group().add(one)));
}

/** A darker, leaner cut than beef, tied with string. */
export function venison(): Group {
  const { meat, vein, fat } = palette.venison;
  const g = new Group();
  const along = [0, 0, Math.PI / 2] as const;
  block(g, shapes.ball, { color: meat, at: [0, 0.22, 0], size: [0.44, 0.215, 0.24] });
  block(g, shapes.ball, { color: fat, at: [0.02, 0.31, 0], size: [0.34, 0.14, 0.17] });
  block(g, shapes.cylinder, {
    color: fat,
    at: [-0.52, 0.25, 0],
    size: [0.05, 0.34, 0.05],
    turn: [0, 0, 1.45],
  });
  for (const z of [-0.035, 0.035])
    block(g, shapes.ball, { color: fat, at: [-0.7, 0.27, z], size: [0.06, 0.06, 0.055] });
  for (const [x, r] of [
    [-0.17, 0.222],
    [0.03, 0.238],
    [0.22, 0.212],
  ] as const)
    block(g, shapes.cylinder, {
      color: vein,
      at: [x, 0.225, 0],
      size: [r, 0.035, r * 1.06],
      turn: along,
      worn: 0,
    });
  g.rotation.y = 0.35;
  return build(bake(new Group().add(g)));
}

/** Two antlers on a wooden shield, for a wall. */
export function wallAntlers(): readonly Part[] {
  const g = new Group();
  const { horn: color, shield } = palette.antler;
  const facing = [Math.PI / 2, 0, 0] as const;
  for (const [tint, size, z] of [
    [shield[1], 0.36, 0],
    [shield[0], 0.3, 0.035],
  ] as const) {
    block(g, shapes.cylinder, { color: tint, at: [0, 1.3, z], size: [size, 0.1, size], turn: facing });
    block(g, shapes.box, {
      color: tint,
      at: [0, 1.03, z],
      size: [size * 1.05, size * 1.05, 0.1],
      turn: [0, 0, Math.PI / 4],
      worn: 0.03,
    });
  }
  block(g, shapes.ball, { color, at: [0, 1.33, 0.11], size: [0.14, 0.1, 0.07] });
  for (const side of [1, -1]) {
    const one = antler(color, side);
    one.position.set(side * 0.08, 1.37, 0.12);
    one.rotation.x = 0.2;
    one.scale.setScalar(1.08);
    g.add(one);
  }
  return bake(g);
}

/** Antlers that stand on a foot, with candles on their points. */
export function antlerLamp(): readonly Part[] {
  const g = new Group();
  const { horn: color, shield } = palette.antler;
  block(g, shapes.cylinder, { color: shield[1], at: [0, 0.06, 0], size: [0.34, 0.12, 0.34] });
  block(g, shapes.cylinder, { color: shield[0], at: [0, 0.16, 0], size: [0.24, 0.1, 0.24] });
  for (let i = 0; i < 3; i++) {
    const around = new Group();
    const one = antler(color);
    one.scale.set(0.95, 1.45, 0.95);
    one.position.set(0.02, 0.16, 0);
    around.add(one);
    // Where the beam ends.
    const at = [0.36, 1.49] as const;
    block(around, shapes.cylinder, { color: palette.gold, at: [at[0], at[1], 0.05], size: [0.1, 0.03, 0.1] });
    block(around, shapes.cylinder, {
      color: palette.antler.candle,
      at: [at[0], at[1] + 0.1, 0.05],
      size: [0.05, 0.18, 0.05],
    });
    block(around, shapes.ball, {
      color: palette.antler.flame,
      at: [at[0], at[1] + 0.255, 0.05],
      size: [0.035, 0.075, 0.035],
      fade: 0,
    });
    around.rotation.y = (i / 3) * Math.PI * 2;
    g.add(around);
  }
  return bake(g);
}

/** The antler of the white stag in a ring of stones and small flowers. */
export function silverAntler(): readonly Part[] {
  const g = new Group();
  const { silver, moss, stone } = palette.antler;
  block(g, shapes.cylinder, { color: stone[0], at: [0, 0.13, 0], size: [0.46, 0.26, 0.46] });
  block(g, shapes.cylinder, { color: stone[1], at: [0, 0.31, 0], size: [0.37, 0.14, 0.37] });
  block(g, shapes.ball, { color: moss, at: [0, 0.38, 0], size: [0.31, 0.09, 0.31] });
  const one = antler(silver);
  one.scale.setScalar(1.35);
  one.position.set(-0.16, 0.42, 0);
  one.rotation.set(0, 0.25, 0);
  g.add(one);
  for (const [x, z, color] of [
    [0.2, 0.16, palette.petals[0]],
    [0.05, 0.25, palette.petals[3]],
    [-0.2, 0.17, palette.petals[0]],
    [0.24, -0.06, palette.petals[3]],
  ] as const) {
    block(g, shapes.ball, { color, at: [x, 0.47, z], size: [0.055, 0.04, 0.055], fade: 0 });
    block(g, shapes.ball, {
      color: palette.flowerHeart,
      at: [x, 0.505, z],
      size: [0.022, 0.02, 0.022],
      fade: 0,
    });
  }
  return bake(g);
}
