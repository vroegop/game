import { CylinderGeometry, Group, IcosahedronGeometry, LatheGeometry, Vector2 } from 'three';
import type { TreeKind } from '../../core/data';
import { bake, setCoarse, type Part } from '../engine/geometry';
import { type ModelId, type Models, regrass } from '../engine/models';
import { palette } from '../palette';
import { block, smooth } from './block';
import type { Leafing } from './foliage';
import { blade } from './leaves';
import { sheet, type Point } from './sheet';

const { foliage } = palette;
/** KayKit has no trees like these. */
type Made = 'palm' | 'oak' | 'willow';
const made: Partial<Record<TreeKind, () => readonly Part[]>> = { palm, oak, willow };
/** A KayKit tree, sometimes with leaves of another color. */
const LOOKS: Record<Exclude<TreeKind, Made>, readonly [ModelId, leaves?: string]> = {
  pine: ['treePine'],
  pineTall: ['treePineTall'],
  round: ['treeRound'],
  block: ['treeBlock'],
  cone: ['treeCone'],
  autumnRound: ['treeRoundAutumn'],
  autumnBlock: ['treeBlockAutumn'],
  snowPine: ['treePine', foliage.snow],
  snowCone: ['treeCone', foliage.snow],
  starPine: ['treePineTall', foliage.star],
  blossomRound: ['treeRound', foliage.blossomRound],
  blossomBlock: ['treeBlock', foliage.blossomBlock],
};

export function treeParts(models: Models, kind: TreeKind): readonly Part[] {
  if (made[kind]) return made[kind]();
  const [model, leaves] = LOOKS[kind as Exclude<TreeKind, Made>];
  const parts = models.parts(model);
  return leaves ? regrass(parts, leaves, 0.95) : parts;
}

/** How each tree looks from right beside it. */
const BROAD: Leafing = { many: 23, long: [0.18, 0.31], half: 0.3, hangs: 0.3 };
const NEEDLES: Leafing = { many: 27, long: [0.23, 0.38], half: 0.13, hangs: 0.42 };
/** And a bush. */
export const BUSHY: Leafing = { many: 34, long: [0.14, 0.23], half: 0.32, hangs: 0.05 };
export const LEAVES_OF: Record<TreeKind, Leafing> = {
  pine: NEEDLES,
  pineTall: NEEDLES,
  cone: NEEDLES,
  snowPine: NEEDLES,
  snowCone: NEEDLES,
  starPine: NEEDLES,
  round: BROAD,
  block: BROAD,
  autumnRound: BROAD,
  autumnBlock: BROAD,
  blossomRound: BROAD,
  blossomBlock: BROAD,
  oak: BROAD,
  willow: { many: 16, long: [0.26, 0.46], half: 0.15, hangs: 1.1 },
  palm: { many: 0, long: [0.1, 0.1], half: 0.1, hangs: 0 },
};

const crown = new IcosahedronGeometry(1, 1);
/** A trunk that gets wider at its foot, as KayKit's trees have. `line` is its half width at heights from 0 to 1. */
const trunkOf = (line: readonly (readonly [number, number])[], sides: number) =>
  new LatheGeometry(
    line.map(([half, y]) => new Vector2(half, y)),
    sides,
  );
const flared = trunkOf(
  [
    [1.75, 0],
    [1.15, 0.16],
    [0.92, 0.5],
    [0.95, 1],
  ],
  7,
);
/** A branch that gets thinner. */
const branch = new CylinderGeometry(0.6, 1, 1, 5, 1, true).translate(0, 0.5, 0);

/** Broader than it is high: a short, thick trunk that forks, and clouds of dark leaves on wide arms. */
function oak(): readonly Part[] {
  const g = new Group();
  const { trunk, leaves } = palette.oak;
  block(g, flared, { color: trunk[0], at: [0, 0, 0], size: [0.38, 1.5, 0.38] });
  for (const [turn, tilt] of [
    [0.4, 0.8],
    [2.6, 0.85],
    [4.6, 0.75],
  ] as const)
    block(g, branch, {
      color: trunk[1],
      at: [0, 1.2, 0],
      size: [0.23, 1.35, 0.23],
      turn: [Math.sin(turn) * tilt, 0, -Math.cos(turn) * tilt],
    });
  // Lighter towards the top, where the sun reaches them.
  for (const [x, y, z, size, shade] of [
    [1.05, 2.12, 0.4, 0.98, 0],
    [-0.95, 2.18, 0.6, 1.02, 0],
    [-0.1, 2.12, -1.05, 0.98, 0],
    [0.1, 2.85, 0.05, 1.22, 2],
    [0.62, 2.6, 0.85, 0.62, 1],
  ] as const)
    block(g, crown, {
      color: leaves[shade],
      at: [x, y, z],
      size: [size, size * 0.76, size],
      turn: [0, x * 2 + z, 0],
      fade: 0.24,
    });
  return bake(g);
}

/** A round top, and around it a curtain of thin branches that hang almost to the ground. */
function willow(): readonly Part[] {
  const parts = willowShape(false);
  // Folds that lose half their corners turn into spikes, so it has a coarse shape of its own.
  const far = willowShape(true);
  parts.forEach(([geometry], i) => setCoarse(geometry, far[i]![0]));
  return parts;
}
function willowShape(isFar: boolean): readonly Part[] {
  const g = new Group();
  const { trunk, leaves } = palette.willow;
  block(g, flared, { color: trunk[0], at: [0, 0, 0], size: [0.25, 1.5, 0.25], turn: [0, 0.5, 0.07] });
  block(g, branch, { color: trunk[1], at: [-0.1, 1.35, 0], size: [0.24, 1.5, 0.24], turn: [0, 0, -0.12] });
  block(g, crown, { color: leaves[2], at: [0, 2.8, 0], size: [0.95, 0.72, 0.95], fade: 0.2 });
  // Two curtains with folds and an uneven hem. The inner one is darker and fills the gaps.
  for (const [out, top, long, folds, color, light, shift] of [
    [1.12, 3.32, 2.35, 8, leaves[1], leaves[2], 0],
    [0.86, 2.75, 2.1, 6, leaves[0], leaves[1], 0.4],
  ] as const) {
    if (isFar && out < 1) continue;
    const around = isFar ? 12 : folds * 2;
    const deep = 0.94;
    const rows = (isFar ? [0, 0.3, 0.9] : out > 1 ? [0, 0.12, 0.4, 0.75, 1] : [0, 0.3, 0.72, 1]).map((down) =>
      Array.from({ length: around + 1 }, (_, i): Point => {
        const a = shift - (i / around) * Math.PI * 2;
        const isFold = i % 2 === 0;
        // Every fold is as long as chance has it, and ends in a point.
        const length =
          long * (0.82 + 0.18 * Math.sin((i % around) * 2.3)) * (isFold ? 1 : isFar ? deep : 0.74);
        const wide = out * (0.45 + 0.85 * Math.sin(Math.min(1, 0.12 + down * 2) * 1.57));
        const r = wide * (isFold ? 1.05 : isFar ? deep : 0.86);
        // Seen from outside, and the inner one from both sides.
        return [Math.cos(a) * r, top - down * length, (out > 1 ? -1 : 1) * Math.sin(a) * r];
      }),
    );
    block(
      g,
      sheet(rows, { twoSided: isFar || out < 1, colors: rows.slice(1).map((_, i) => (i ? color : light)) }),
      {
        color,
        at: [0, 0, 0],
        size: [1, 1, 1],
        fade: 0.16,
      },
    );
  }
  return bake(g);
}

const frond = blade({
  outline: [
    [0, 0.05],
    [0.25, 0.2],
    [0.55, 0.23],
    [0.82, 0.14],
    [1, 0],
  ],
  rise: 0.42,
  droop: 0.72,
  fold: 0.55,
});
/** KayKit has no palms. This one leans a little, with leaves that hang over. */
function palm(): readonly Part[] {
  const g = new Group();
  const { trunk, leaf, nut } = palette.palm;
  const pieces = 6;
  const lean = (k: number) => 0.75 * k * k;
  const piece = new CylinderGeometry(1, 0.78, 1, 7, 1, true);
  for (let i = 0; i < pieces; i++) {
    const k = i / pieces;
    const wide = (i ? 0.25 : 0.32) - k * 0.09;
    block(g, piece, {
      color: trunk[i % 2]!,
      at: [lean(k + 0.5 / pieces), (k + 0.5 / pieces) * 3.9, 0],
      size: [wide, 0.7, wide],
      turn: [0, i, -0.06 - k * 0.3],
    });
  }
  const [x, y] = [lean(1) + 0.05, 3.9];
  for (const [n, long, tilt, shift, shade] of [
    [7, 2.25, 0, 0, 1],
    [5, 1.75, 0.38, 0.4, 0],
  ] as const)
    for (let i = 0; i < n; i++)
      block(g, frond, {
        color: leaf[shade],
        at: [x, y + tilt * 0.2, 0],
        size: [long * (1 - (i % 3) * 0.07), long, long * 1.15],
        turn: [0, (i / n) * Math.PI * 2 + shift, tilt],
        fade: 0.2,
      });
  for (const [dx, dz] of [
    [0.2, 0.12],
    [-0.12, 0.2],
    [0.02, -0.22],
  ] as const)
    block(g, nutShape, { color: nut, at: [x + dx, y - 0.14, dz], size: [0.17, 0.18, 0.17] });
  return bake(g);
}
const nutShape = smooth(new IcosahedronGeometry(1, 0));
