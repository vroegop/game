import { ConeGeometry, Group } from 'three';
import type { TreeKind } from '../../core/data';
import { bake, type Part } from '../engine/geometry';
import { type ModelId, type Models, regrass } from '../engine/models';
import { palette } from '../palette';
import { block, shapes } from './block';

const { foliage } = palette;
/** A KayKit tree, sometimes with leaves of another color. */
const LOOKS: Record<Exclude<TreeKind, 'palm'>, readonly [ModelId, leaves?: string]> = {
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
  if (kind === 'palm') return palm();
  const [model, leaves] = LOOKS[kind];
  const parts = models.parts(model);
  return leaves ? regrass(parts, leaves, 0.95) : parts;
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
