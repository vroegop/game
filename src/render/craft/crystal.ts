import { CylinderGeometry, Group } from 'three';
import { bake, build } from '../engine/geometry';
import { tint, type Models } from '../engine/models';
import { palette } from '../palette';
import { block } from './block';

const shaft = new CylinderGeometry(1, 0.78, 1, 6);
const point = new CylinderGeometry(0, 1, 1, 6);

type Shard = readonly [x: number, z: number, lean: number, turn: number, length: number, width: number];
/** Six-sided crystals that grow out of one place. The tips catch the light. */
function shards(list: readonly Shard[]): Group {
  const g = new Group();
  list.forEach(([x, z, lean, turn, length, width], i) => {
    const one = new Group();
    const color = palette.crystal[i % palette.crystal.length]!;
    block(one, shaft, { color, at: [0, length * 0.36, 0], size: [width, length * 0.72, width] });
    block(one, point, {
      color: palette.crystalTip,
      at: [0, length * 0.86, 0],
      size: [width, length * 0.28, width],
    });
    one.rotation.z = -lean;
    const holder = new Group().add(one);
    holder.rotation.y = turn;
    holder.position.set(x, 0, z);
    g.add(holder);
  });
  return g;
}

/** A piece as it lies on the ground. */
export const crystal = (): Group =>
  build(
    bake(
      shards([
        [0, 0, 0.08, 0, 0.66, 0.15],
        [0.1, 0.06, 0.6, -0.4, 0.46, 0.115],
        [-0.1, 0.05, 0.65, 2.7, 0.42, 0.11],
        [0.02, -0.1, 0.6, 1.4, 0.36, 0.1],
      ]),
    ),
  );

/** A rock that crystals broke open, the tallest in the middle. */
export function crystalRock(models: Models): Group {
  const body = tint(models.make('rockRound', 0.72), palette.crystalRockTint);
  body.position.y = 0.4;
  const grown = shards([
    [0, 0, 0.06, 0, 2.7, 0.42],
    [0.35, 0.2, 0.5, -0.5, 2.15, 0.33],
    [-0.35, 0.25, 0.55, 3.6, 2, 0.31],
    [0.05, -0.35, 0.6, 1.5, 1.85, 0.3],
    [0.1, 0.5, 0.85, -1.4, 1.6, 0.26],
    [-0.45, -0.2, 0.95, 2.5, 1.45, 0.24],
  ]);
  return new Group().add(body, grown);
}
