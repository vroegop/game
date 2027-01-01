import { BufferAttribute, BufferGeometry, Color, Group, Mesh } from 'three';
import { itemInfo, type ItemId, TIER, type Tier } from '../../core/data';
import { bake, type Part } from '../engine/geometry';
import { paint } from '../engine/paint';
import { palette } from '../palette';
import { block, shapes } from './block';
import { metalColor } from './outfit';
import { between, sweep } from './sweep';

/** Where the string is tied, from the grip: up and down, and towards the archer. */
export const STRING = { tip: 0.845, back: 0.3 };
/** From the middle of the arrow to where the string holds it. */
export const NOCK = 0.55;

type Spot = [x: number, y: number, z: number];
const shade = (color: string, by: number) => new Color(color).multiplyScalar(by);
/** A color that gets lighter and darker by a number for each place. */
const shaded = (color: string, by: (along: number, around: number) => number) => {
  const base = new Color(color);
  return (along: number, around: number) => base.clone().multiplyScalar(by(along, around));
};
const wave = (at: number, times: number) => 0.5 + 0.5 * Math.cos(at * times * Math.PI * 2);

/**
 * What an archer holds in front of their own eyes, with the grip in the middle and the side of the string towards
 * the eyes. It looks along -z, as a camera does. From this close the bow of KayKit shows every corner, so this one
 * has the same colors and a shape of its own.
 */
export function bowBefore(tier: Tier): Part[] {
  const g = new Group();
  const [wood, grip] = palette.bows[Math.max(TIER.copper, tier) as keyof typeof palette.bows];
  const metal = metalColor(tier);
  const { horn, hornDeep } = palette.hunterArms;
  for (const up of [1, -1]) {
    // A limb: thick at the grip, flat and thin towards its end, where it curls away from the archer.
    const limb: Spot[] = [
      [0, 0.1, -0.012],
      [0, 0.24, -0.035],
      [0, 0.42, 0],
      [0, 0.6, 0.085],
      [0, 0.75, 0.2],
      [0, 0.845, 0.285],
      [0, 0.905, 0.3],
      [0, 0.955, 0.275],
    ];
    const path = limb.map(([x, y, z]): Spot => [x, y * up, z]);
    g.add(
      sweep({
        path,
        across: [1, 0, 0],
        wide: between(0.046, 0.062, 0.06, 0.05, 0.038, 0.026, 0.02),
        thick: between(0.046, 0.036, 0.029, 0.024, 0.02, 0.018, 0.016),
        // Long grain, a light belly and a dark back.
        color: shaded(wood, (along, around) => {
          const grain = 0.06 * Math.sin(around * 44 + along * 5) + 0.05 * Math.sin(around * 90 + along * 21);
          return 0.92 + 0.2 * Math.sin(around * Math.PI * 2) * up + grain;
        }),
        rings: 18,
        sides: 12,
      }),
    );
    // A strip of darker wood down the belly.
    const inlay = limb.slice(1, 5).map(([x, y, z]): Spot => [x, y * up, z + 0.021 - y * 0.012]);
    g.add(
      sweep({
        path: inlay,
        across: [1, 0, 0],
        wide: between(0.004, 0.017, 0.015, 0.004),
        thick: () => 0.012,
        color: shaded(wood, () => 0.62),
        rings: 14,
        sides: 8,
      }),
    );
    // The end is of horn, with a groove for the string.
    const tip = limb.slice(4).map(([x, y, z]): Spot => [x, y * up, z]);
    g.add(
      sweep({
        path: tip,
        across: [1, 0, 0],
        wide: (k) => between(0.04, 0.034, 0.03, 0.021)(k) * (Math.abs(k - 0.56) < 0.07 ? 0.8 : 1),
        thick: (k) => between(0.025, 0.024, 0.023, 0.019)(k) * (Math.abs(k - 0.56) < 0.07 ? 0.8 : 1),
        color: (k) => new Color(horn).lerp(new Color(hornDeep), k * 0.75),
        rings: 12,
        sides: 10,
      }),
    );
    // Bands hold both ends of the limb, in the metal of the bow.
    for (const [y, z, wide, thick, color] of [
      [0.172, -0.026, 0.066, 0.052, metal],
      [0.205, -0.031, 0.065, 0.045, metal],
      [0.72, 0.175, 0.047, 0.031, metal],
    ] as const)
      g.add(
        sweep({
          path: [
            [0, (y - 0.009) * up, z],
            [0, (y + 0.009) * up, z + (y > 0.5 ? 0.013 : 0)],
          ],
          across: [1, 0, 0],
          wide: () => wide,
          thick: () => thick,
          color: shaded(color, (_, around) => 1 + 0.25 * Math.sin(around * Math.PI * 2) * up),
          rings: 2,
          sides: 12,
        }),
      );
  }
  // Leather goes around the grip in turns.
  g.add(
    sweep({
      path: [
        [0, -0.165, -0.022],
        [0, 0, 0.002],
        [0, 0.165, -0.022],
      ],
      across: [1, 0, 0],
      wide: (k) => 0.053 + 0.0045 * wave(k, 11),
      thick: (k) => 0.05 + 0.0045 * wave(k, 11),
      color: shaded(grip, (k) => 0.72 + 0.34 * wave(k, 11)),
      rings: 44,
      sides: 14,
    }),
  );
  // A little shelf for the arrow.
  block(g, shapes.box, { color: horn, at: [0.03, 0.035, -0.045], size: [0.06, 0.02, 0.05] });
  return bake(g);
}

/** An arrow along -z. */
export function arrowBefore(): Part[] {
  const g = new Group();
  const { shaft, feather, mark, steel, thread } = palette.hunterArms.arrow;
  g.add(
    sweep({
      path: [
        [0, 0, NOCK],
        [0, 0, -NOCK],
      ],
      across: [1, 0, 0],
      wide: () => 0.0135,
      color: shaded(shaft, (k, a) => 1 + 0.1 * Math.sin(a * 25 + k * 9)),
      rings: 8,
    }),
    // Thread before and behind the feathers, and the nock.
    ...(
      [
        [0.5, 0.515, 0.018, thread],
        [0.19, 0.225, 0.017, thread],
        [0.525, 0.575, 0.019, mark],
        [-0.56, -0.5, 0.019, thread],
      ] as const
    ).map(([from, to, wide, color]) =>
      sweep({
        path: [
          [0, 0, from],
          [0, 0, to],
        ],
        across: [1, 0, 0],
        wide: () => wide,
        color: shaded(color, (k) => 0.85 + 0.25 * wave(k, 3)),
        rings: 6,
      }),
    ),
  );
  // Three feathers, one of them in another color, with their barbs swept back.
  for (let i = 0; i < 3; i++) {
    const vane = new Mesh(vaneShape(i ? feather : mark), paint);
    vane.rotation.z = Math.PI / 2 + (i * Math.PI * 2) / 3;
    g.add(vane);
  }
  // A leaf of steel with a ridge.
  const head = new BufferGeometry();
  const [tip, heel, wide, ridge] = [-NOCK - 0.17, -NOCK + 0.01, 0.042, 0.014];
  const points: number[] = [];
  const colors: number[] = [];
  for (const up of [1, -1])
    for (const side of [1, -1]) {
      const corners = [
        [0, 0, tip],
        [0, up * ridge, heel + 0.03],
        [side * wide, 0, heel - 0.035],
        [0, up * ridge, heel + 0.03],
        [side * 0.012, 0, heel + 0.03],
        [side * wide, 0, heel - 0.035],
      ];
      const tone = shade(steel, side * up > 0 ? 1.12 : 0.82);
      for (let i = 0; i < 6; i += 3) {
        const three = corners.slice(i, i + 3);
        for (const corner of up * side > 0 ? three : three.reverse()) {
          points.push(...corner);
          colors.push(tone.r, tone.g, tone.b);
        }
      }
    }
  head.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  head.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  head.computeVertexNormals();
  g.add(new Mesh(head, paint));
  return bake(g);
}
/** One feather, standing up along y, with small notches where its barbs have come apart. */
function vaneShape(color: string): BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const steps = 15;
  const normals: number[] = [];
  for (const face of [1, -1]) {
    const first = positions.length / 3;
    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      const z = 0.21 + 0.29 * k;
      const split = i === 5 || i === 10 ? 0.72 : 1;
      const high = 0.075 * Math.pow(Math.sin(Math.min(1, k * 0.86 + 0.02) * Math.PI), 0.55) * split;
      positions.push(face * 0.0015, 0.011, z, face * 0.0015, 0.011 + high, z + 0.045 * (0.4 + k * 0.6));
      const tone = 0.93 + (i % 2) * 0.1;
      for (const by of [0.78, 1.08]) colors.push(...shade(color, by * tone).toArray());
      normals.push(face, 0.3, 0, face, 0.6, 0);
      if (!i) continue;
      const [a, b] = [first + (i - 1) * 2, first + i * 2];
      index.push(...(face > 0 ? [a, a + 1, b, a + 1, b + 1, b] : [a, b, a + 1, a + 1, b, b + 1]));
    }
  }
  const vane = new BufferGeometry();
  vane.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  vane.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  vane.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  vane.setIndex(index);
  return vane;
}

/** What is worn on a hand or an arm: its color, and whether it is hard. */
export interface Worn {
  color: string;
  isMetal: boolean;
}
export function wornOn(id: ItemId | undefined): Worn | null {
  if (!id) return null;
  const { make, tier } = itemInfo(id);
  if (make === 'leather')
    return { color: palette.leather[tier as keyof typeof palette.leather], isMetal: false };
  if (make === 'cloth') return { color: palette.cloth[tier as keyof typeof palette.cloth], isMetal: false };
  return { color: metalColor(tier), isMetal: true };
}

/**
 * A hand with its arm, which goes off towards the elbow along +z. `side` is 1 for the right hand. Fingers close around
 * something upright at the origin when it holds a bow, and hook around a string when it pulls.
 */
export function armBefore(side: 1 | -1, glove: Worn | null, sleeve: Worn | null, pulls: boolean): Part[] {
  const g = new Group();
  const { skin, blush, nail } = palette.hunterArms;
  const hand = glove?.color ?? skin;
  const warm = new Color(glove ? glove.color : blush);
  /** Skin is a little red at the joints, and a glove is worn there. */
  const flesh = (joints: readonly number[]) => (along: number, around: number) => {
    const near = Math.max(0, ...joints.map((at) => 1 - Math.abs(along - at) / 0.11));
    const lit = 1 + 0.07 * Math.sin(around * Math.PI * 2);
    return new Color(hand)
      .lerp(warm, glove ? 0 : near * 0.5)
      .multiplyScalar(lit * (glove ? 1 - near * 0.16 : 1));
  };
  /** Places are for the right hand, and the left one is its mirror. */
  const mirrored = (spots: readonly Spot[]) => spots.map(([x, y, z]): Spot => [x * side, y, z]);
  const finger = (spots: readonly Spot[], wide: number) =>
    g.add(
      sweep({
        path: mirrored(spots),
        across: [0, 1, 0],
        // Thicker at the joints.
        wide: (k) => wide * (between(1.06, 0.98, 1.04, 0.92, 0.96, 0.84)(k) + (glove ? 0.1 : 0)),
        color: flesh([0.02, 0.38, 0.7]),
        rings: 11,
        sides: 8,
      }),
    );
  const fingers = [
    [0.07, 0.024, 1],
    [0.022, 0.0255, 1.07],
    [-0.027, 0.0245, 1.02],
    [-0.073, 0.0205, 0.88],
  ] as const;
  for (const [i, [y, wide, long]] of fingers.entries()) {
    if (!pulls)
      // Around the grip: along its outer side, across the front and back on the inner side.
      finger(
        [
          [0.088, y * 0.94, 0.052],
          [0.094, y, -0.012 * long],
          [0.05, y * 1.02, -0.082 * long],
          [-0.018, y, -0.088 * long],
          [-0.066, y * 0.98, -0.052],
          [-0.068, y * 0.97, -0.012],
        ],
        wide,
      );
    else if (i < 3)
      // Three fingers hook the string with their first joint.
      finger(
        [
          [0.118, y * 0.95, 0.062],
          [0.1, y, 0.004],
          [0.045, y * 1.02, -0.034 * long],
          [-0.006, y, -0.032 * long],
          [-0.032, y, -0.002],
          [-0.018, y, 0.026],
        ],
        wide,
      );
    // The small one is folded into the hand.
    else
      finger(
        [
          [0.116, y * 0.95, 0.07],
          [0.098, y, 0.022],
          [0.052, y, 0.014],
          [0.034, y, 0.048],
          [0.056, y, 0.066],
        ],
        wide,
      );
  }
  const out = pulls ? 0.03 : 0;
  const thumb: Spot[] = pulls
    ? [
        [0.085, 0.07, 0.12],
        [0.052, 0.098, 0.078],
        [0.016, 0.094, 0.05],
        [-0.016, 0.072, 0.032],
      ]
    : [
        [0.03, 0.05, 0.118],
        [-0.028, 0.082, 0.082],
        [-0.064, 0.092, 0.026],
        [-0.07, 0.09, -0.038],
      ];
  g.add(
    sweep({
      path: mirrored(thumb),
      across: [0, 1, 0],
      wide: (k) => between(0.036, 0.031, 0.027, 0.028, 0.022)(k) * (glove ? 1.1 : 1),
      color: flesh([0.45]),
      rings: 9,
      sides: 10,
    }),
  );
  if (!glove) {
    const [x, y, z] = thumb.at(-1)!;
    const nailBed = block(g, shapes.ball, {
      color: nail,
      at: [(x - (pulls ? 0 : 0.016)) * side, y + (pulls ? 0.018 : 0.008), z + 0.004],
      size: [0.011, 0.014, 0.019],
      fade: 0,
    });
    nailBed.rotation.y = pulls ? 0.6 * side : 0;
  }
  // The back of the hand, from the knuckles to the wrist.
  g.add(
    sweep({
      path: mirrored([
        [0.078 + out, -0.002, 0.045],
        [0.072 + out, 0, 0.095],
        [0.062 + out, 0, 0.15],
        [0.06 + out, 0, 0.215],
      ]),
      across: [0, 1, 0],
      wide: (k) => between(0.088, 0.098, 0.088, 0.064, 0.056)(k) * (glove ? 1.08 : 1),
      thick: (k) => between(0.03, 0.043, 0.049, 0.045, 0.046)(k) * (glove ? 1.1 : 1),
      // Hollows between the bones that run to the fingers.
      color: (k, a) => flesh([0])(k, a).multiplyScalar(1 - 0.06 * (1 - k) * wave(a, 9)),
      rings: 8,
      sides: 16,
    }),
  );
  forearm(g, side, out, glove, sleeve);
  return bake(g);
}

/** The arm below the hand, with whatever is worn on it. */
function forearm(g: Group, side: 1 | -1, out: number, glove: Worn | null, sleeve: Worn | null): void {
  const { skin, leather, strap, stitch } = palette.hunterArms;
  const x = (0.06 + out) * side;
  const around = (
    from: number,
    to: number,
    wide: (along: number) => number,
    color: (along: number, around: number) => Color,
    rings = 10,
  ) =>
    g.add(
      sweep({
        path: [
          [x, 0, from],
          [x * 1.05, -0.004, (from + to) / 2],
          [x * 1.1, -0.012, to],
        ],
        across: [0, 1, 0],
        wide,
        thick: (k) => wide(k) * 0.9,
        color,
        rings,
        sides: 18,
      }),
    );
  const rim = (at: number, wide: number, color: string, long = 0.012) =>
    around(
      at - long,
      at + long,
      () => wide,
      shaded(color, (_, a) => 1 + 0.12 * Math.sin(a * 6.28)),
      2,
    );

  if (glove) {
    // The cuff of the glove gets wider, and ends in a rolled edge.
    around(
      0.19,
      0.37,
      between(0.066, 0.078, 0.098),
      shaded(glove.color, (k) => 0.84 + 0.2 * k),
    );
    rim(0.375, 0.103, glove.color);
    rim(0.215, 0.072, glove.isMetal ? glove.color : strap, 0.014);
  }
  if (sleeve?.isMetal) {
    // Plates that lie over each other, each with a bright edge.
    [0.3, 0.46, 0.62].forEach((from, i) => {
      const wide = 0.088 + i * 0.012;
      around(
        from,
        from + 0.19,
        between(wide + 0.006, wide),
        shaded(sleeve.color, (k) => 1.05 - 0.35 * k),
      );
      rim(from, wide + 0.01, sleeve.color, 0.009);
    });
    return;
  }
  // A strong arm gets wider towards the elbow.
  around(
    0.2,
    0.95,
    between(0.055, 0.063, 0.082, 0.094),
    shaded(sleeve ? sleeve.color : skin, (k) => 1.02 - 0.12 * k),
  );
  if (sleeve) {
    // Cloth lies in folds, deeper where it ends.
    around(
      0.3,
      0.95,
      (k) => between(0.094, 0.098, 0.108, 0.118)(k) + 0.006 * (1 - k * 0.6) * Math.sin(k * 42),
      shaded(sleeve.color, (k, a) => 0.9 + 0.12 * Math.sin(k * 42 + 0.9 + Math.sin(a * 12.6) * 0.5)),
      28,
    );
    rim(0.3, 0.101, stitch, 0.01);
    return;
  }
  if (glove) return;
  // A bracer, as archers wear: leather with a seam, held by straps.
  around(
    0.235,
    0.56,
    between(0.07, 0.078, 0.092, 0.1),
    shaded(leather, (k, a) => 0.92 + 0.1 * Math.sin(a * 6.28) + 0.05 * Math.sin(k * 23 + a * 19)),
    18,
  );
  rim(0.238, 0.077, stitch, 0.01);
  rim(0.558, 0.107, stitch, 0.01);
  for (const at of [0.31, 0.4, 0.49]) {
    rim(at, 0.0665 + at * 0.073, strap, 0.016);
    // A small buckle on top of each.
    block(g, shapes.box, {
      color: palette.hunterArms.buckle,
      at: [x * 1.04 - side * 0.02, 0.0665 + at * 0.073, at],
      size: [0.03, 0.012, 0.042],
    });
  }
}

/** One half of the string: as thin as it is, and one pace long along +y from its foot. */
export function stringPart(): Part[] {
  const g = new Group();
  block(g, shapes.cylinder, {
    color: palette.bowString,
    at: [0, 0.5, 0],
    size: [0.0032, 1, 0.0032],
    worn: 0,
    fade: 0,
  });
  return bake(g);
}
