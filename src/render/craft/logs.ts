import { Group } from 'three';
import { bake, build, type Part } from '../engine/geometry';
import type { Models } from '../engine/models';
import { dye } from '../engine/paint';
import { palette } from '../palette';
import { block, shapes } from './block';
import { blade, rosette } from './leaves';

export type BetterWood = keyof typeof palette.logs;

const curve = { rise: 0.55, droop: 0.6 };
/** With round lobes, as of an oak. */
const broadLeaf = blade({
  outline: [
    [0, 0.05],
    [0.16, 0.2],
    [0.27, 0.15],
    [0.42, 0.3],
    [0.54, 0.22],
    [0.68, 0.31],
    [0.8, 0.24],
    [0.93, 0.15],
    [1, 0.04],
  ],
  ...curve,
  fold: 0.45,
});
/** The line through the middle of a leaf. */
const vein = blade({
  outline: [
    [0, 0.035],
    [0.5, 0.025],
    [0.9, 0],
  ],
  ...curve,
});
/** One of five, which make a star together. */
const ray = blade({
  outline: [
    [0, 0.36],
    [0.42, 0.3],
    [1, 0],
  ],
  // The other way around: a ridge in the middle, so every ray has a bright and a dark side.
  fold: -0.5,
});
const longLeaf = blade({
  outline: [
    [0, 0.03],
    [0.35, 0.16],
    [1, 0],
  ],
  rise: 0.5,
  droop: 1.1,
  fold: 0.3,
});

/** The log of KayKit in other colors, along z. One is 1 long and lies on the ground. */
function trunk(
  g: Group,
  parts: readonly Part[],
  [x, y, z]: readonly number[],
  thick: number,
  long = 1,
): Group {
  const one = build(parts);
  one.scale.set(0.66 * thick, 0.66 * thick, 0.66 * long);
  one.position.set(x!, y!, z);
  g.add(one);
  return one;
}

function leafOn(g: Group, color: string, veins: string, turn: number, size: number, y: number): void {
  const how = { size: [size, size, size], turn: [0, turn, 0] } as const;
  block(g, broadLeaf, { color, at: [0, y, 0], ...how });
  block(g, vein, { color: veins, at: [0, y + 0.004, 0], ...how });
}

/** What makes each wood look like itself, also at the size of a price. Sizes are in paces. */
const LOOKS: Record<BetterWood, (g: Group, parts: readonly Part[]) => void> = {
  /** Short and thick, with an oak leaf and acorns. */
  oak(g, parts) {
    const { leaf, bark } = palette.logs.oak;
    trunk(g, parts, [0, 0.15, 0], 1.45, 0.86);
    for (const [turn, size] of [
      [-0.5, 0.5],
      [2.3, 0.46],
    ] as const)
      leafOn(g, leaf, bark, turn, size, 0.35);
    for (const x of [-0.06, 0.07]) {
      block(g, shapes.ball, { color: palette.acorn.nut, at: [x, 0.4, 0.1], size: [0.07, 0.09, 0.07] });
      block(g, shapes.ball, { color: palette.acorn.cap, at: [x, 0.47, 0.1], size: [0.08, 0.05, 0.08] });
    }
  },
  /** Three thin poles, with long leaves that hang over them. */
  willow(g, parts) {
    const { leaf } = palette.logs.willow;
    trunk(g, parts, [-0.13, 0.08, 0], 0.72);
    trunk(g, parts, [0.13, 0.08, 0.05], 0.72);
    trunk(g, parts, [0, 0.25, -0.02], 0.72);
    for (const [i, z] of [-0.1, 0.02, 0.14].entries())
      for (const turn of [0, Math.PI])
        block(g, longLeaf, {
          color: leaf,
          at: [0, 0.37, z],
          size: [0.4, 0.42, 0.42],
          turn: [0, turn + (i - 1) * 0.35, 0],
        });
  },
  /** Under a large leaf in the color of fire. */
  amberwood(g, parts) {
    const { leaf, end } = palette.logs.amberwood;
    trunk(g, parts, [0, 0.12, 0], 1.1);
    for (const [turn, size, color, veins] of [
      [-0.8, 0.5, leaf, end],
      [0.5, 0.42, end, leaf],
      [-2.1, 0.42, end, leaf],
      [2.4, 0.38, leaf, end],
    ] as const)
      leafOn(g, color, veins, turn, size, 0.29);
  },
  /** With flowers in bloom. */
  blossom(g, parts) {
    const { leaf, end } = palette.logs.blossom;
    trunk(g, parts, [0, 0.12, 0], 1);
    for (const [x, y, z, size, color] of [
      [0.02, 0.28, 0.12, 0.17, leaf],
      [-0.1, 0.25, -0.1, 0.15, end],
      [0.13, 0.22, -0.06, 0.14, leaf],
    ] as const) {
      const turn = [0.3, x * 9, -x * 3] as const;
      block(g, rosette, { color, at: [x, y, z], size: [size, size, size], turn });
      block(g, shapes.ball, { color: palette.pollen, at: [x, y + 0.03, z], size: [0.035, 0.035, 0.035] });
    }
  },
  /** Under snow. */
  frostpine(g, parts) {
    const { leaf } = palette.logs.frostpine;
    trunk(g, parts, [0, 0.12, 0], 1, 1.1);
    for (const [x, z, wide, long] of [
      [0, 0.14, 0.16, 0.17],
      [0.02, -0.1, 0.15, 0.24],
    ] as const)
      block(g, shapes.ball, { color: leaf, at: [x, 0.23, z], size: [wide, 0.08, long], fade: 0.05 });
  },
  /** With a star that glows in its bark. */
  starwood(g, parts) {
    const { leaf, end } = palette.logs.starwood;
    trunk(g, parts, [0, 0.12, 0], 1.05);
    for (let i = 0; i < 5; i++)
      block(g, ray, {
        color: end,
        at: [0, 0.36, 0],
        size: [0.27, 0.27, 0.27],
        turn: [0, (i / 5) * Math.PI * 2 + 0.3, 0],
        fade: 0,
      });
    block(g, shapes.cylinder, { color: leaf, at: [0, 0.29, 0], size: [0.05, 0.12, 0.05] });
  },
};

export function betterLog(models: Models, kind: BetterWood): Group {
  const { bark, end, leaf } = palette.logs[kind];
  const g = new Group();
  LOOKS[kind](
    g,
    dye(models.parts('log'), ({ r, g }) => (g > r ? leaf : r > 0.55 ? end : bark)),
  );
  return build(bake(g));
}
