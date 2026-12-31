import { ConeGeometry, Group, IcosahedronGeometry } from 'three';
import type { TreeKind } from '../../core/data';
import { bake, type Part } from '../engine/geometry';
import { type ModelId, type Models, regrass } from '../engine/models';
import { palette } from '../palette';
import { block, shapes } from './block';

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
  blossomRound: ['treeRound', foliage.blossomRound],
  blossomBlock: ['treeBlock', foliage.blossomBlock],
};

export function treeParts(models: Models, kind: TreeKind): readonly Part[] {
  if (made[kind]) return made[kind]();
  const [model, leaves] = LOOKS[kind as Exclude<TreeKind, Made>];
  const parts = models.parts(model);
  return leaves ? regrass(parts, leaves, 0.95) : parts;
}

const crown = new IcosahedronGeometry(1, 1);
/** Broader than it is high: a short, thick trunk that forks, and clouds of dark leaves on wide arms. */
function oak(): readonly Part[] {
  const g = new Group();
  const { trunk, leaves } = palette.oak;
  block(g, shapes.cone, { color: trunk[1], at: [0, 0.3, 0], size: [0.62, 0.6, 0.62] });
  block(g, shapes.cylinder, { color: trunk[0], at: [0, 0.75, 0], size: [0.33, 1.5, 0.33] });
  for (const [turn, tilt] of [
    [0.4, 0.75],
    [2.6, 0.8],
    [4.6, 0.7],
  ] as const) {
    const reach = Math.sin(tilt) * 0.65;
    block(g, shapes.cylinder, {
      color: trunk[1],
      at: [Math.cos(turn) * reach, 1.35 + Math.cos(tilt) * 0.65, Math.sin(turn) * reach],
      size: [0.17, 1.3, 0.17],
      turn: [Math.sin(turn) * tilt, 0, -Math.cos(turn) * tilt],
    });
  }
  for (const [x, y, z, size, shade] of [
    [1.05, 2.15, 0.4, 0.95, 0],
    [-0.95, 2.2, 0.55, 1, 1],
    [-0.1, 2.15, -1.05, 0.95, 0],
    [0.15, 2.95, 0.05, 1.2, 2],
  ] as const)
    block(g, crown, {
      color: leaves[shade],
      at: [x, y, z],
      size: [size, size * 0.78, size],
      turn: [0, x * 2 + z, 0],
    });
  return bake(g);
}

/** A round top, and around it a curtain of thin branches that hang almost to the ground. */
function willow(): readonly Part[] {
  const g = new Group();
  const { trunk, leaves } = palette.willow;
  for (const [at, tilt] of [
    [0.55, 0.1],
    [1.6, -0.12],
  ] as const)
    block(g, shapes.cylinder, {
      color: trunk[at > 1 ? 1 : 0],
      at: [0, at, 0],
      size: [at > 1 ? 0.2 : 0.27, 1.3, at > 1 ? 0.2 : 0.27],
      turn: [0, at, tilt],
    });
  block(g, crown, { color: leaves[1], at: [0, 2.75, 0], size: [1.2, 0.8, 1.2] });
  const strand = new ConeGeometry(0.5, 1, 4).rotateX(Math.PI);
  for (const [count, out, length, top] of [
    [11, 1.2, 2.2, 2.8],
    [6, 0.72, 1.7, 2.5],
  ] as const)
    for (let i = 0; i < count; i++) {
      const turn = (i / count) * Math.PI * 2 + out;
      const long = length * (0.85 + ((i * 7) % 4) * 0.1);
      block(g, strand, {
        color: leaves[i % 3]!,
        at: [Math.cos(turn) * out, top - long / 2, Math.sin(turn) * out],
        size: [0.78, long, 0.42],
        turn: [0, Math.PI / 2 - turn, 0],
      });
    }
  return bake(g);
}

/** KayKit has no palms. This one leans a little, with leaves that hang over in two steps. */
function palm(): readonly Part[] {
  const g = new Group();
  const { trunk, leaf, nut } = palette.palm;
  const pieces = 6;
  const lean = (k: number) => 0.75 * k * k;
  for (let i = 0; i < pieces; i++) {
    const k = i / pieces;
    block(g, shapes.cylinder, {
      color: trunk[i % 2]!,
      at: [lean(k + 0.5 / pieces), (k + 0.5 / pieces) * 3.9, 0],
      size: [0.27 - k * 0.1, 0.72, 0.27 - k * 0.1],
      turn: [0, i, -0.06 - k * 0.3],
    });
  }
  const [x, y] = [lean(1) + 0.05, 3.95];
  const blade = new ConeGeometry(0.5, 1, 4).rotateX(Math.PI / 2);
  for (let i = 0; i < 8; i++) {
    const turn = (i / 8) * Math.PI * 2 + (i % 2) * 0.12;
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    const color = leaf[i % 2]!;
    const drop = i % 2 ? 0.12 : 0;
    const part = (
      from: number,
      length: number,
      height: number,
      tilt: number,
      wide: number,
      back: boolean,
    ) => {
      const leafPart = block(g, blade, {
        color,
        at: [x + sin * from, y + height - drop, cos * from],
        size: [wide, 0.16, length],
      });
      leafPart.rotation.set(back ? tilt + Math.PI : tilt, turn, 0, 'YXZ');
    };
    // The inner half gets wider, and the outer half ends in a point.
    part(0.55, 1.2, 0.16, -0.25, 0.8, true);
    part(1.62, 1.35, -0.12, 0.62, 0.85, false);
  }
  for (const [dx, dz] of [
    [0.2, 0.12],
    [-0.12, 0.2],
    [0.02, -0.22],
  ] as const)
    block(g, shapes.ball, { color: nut, at: [x + dx, y - 0.16, dz], size: [0.17, 0.17, 0.17] });
  return bake(g);
}
