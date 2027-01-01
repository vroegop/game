import { BufferAttribute, BufferGeometry, Color, Group, Mesh } from 'three';
import { TIER, type Tier } from '../../core/data';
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
  const { horn, hornDeep } = palette.hunterBow;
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

/** Where an arrow breaks that hit no deer. */
const BREAKS = -0.08;
/** An arrow along -z, or one half of a broken one. */
export function arrowBefore(half?: 'head' | 'tail'): Part[] {
  const g = new Group();
  const { shaft, feather, mark, steel, thread } = palette.hunterBow.arrow;
  g.add(
    sweep({
      path: [
        [0, 0, half === 'head' ? BREAKS : NOCK],
        [0, 0, half === 'tail' ? BREAKS : -NOCK],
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
    )
      .filter(([from]) => !half || from < BREAKS === (half === 'head'))
      .map(([from, to, wide, color]) =>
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
  for (let i = 0; half !== 'head' && i < 3; i++) {
    const vane = new Mesh(vaneShape(i ? feather : mark), paint);
    vane.rotation.z = Math.PI / 2 + (i * Math.PI * 2) / 3;
    g.add(vane);
  }
  if (half === 'tail') return bake(g);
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
