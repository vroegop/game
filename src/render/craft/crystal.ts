import { CylinderGeometry, Group } from 'three';
import { bake, build } from '../engine/geometry';
import { palette } from '../palette';
import { block, faceted } from './block';

const shaft = faceted(new CylinderGeometry(1, 0.78, 1, 6));
const point = faceted(new CylinderGeometry(0, 1, 1, 6));

type Shard = readonly [x: number, z: number, lean: number, turn: number, length: number, width: number];
/** Six-sided crystals that grow out of one place. The tips catch the light. */
function shards(
  list: readonly Shard[],
  colors: readonly string[] = palette.crystal,
  tip: string = palette.crystalTip,
): Group {
  const g = new Group();
  list.forEach(([x, z, lean, turn, length, width], i) => {
    const one = new Group();
    const color = colors[i % colors.length]!;
    block(one, shaft, { color, at: [0, length * 0.36, 0], size: [width, length * 0.72, width] });
    block(one, point, {
      color: tip,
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

/** A piece of a star: a short, broad shard with splinters around it. */
export const star = (): Group =>
  build(
    bake(
      shards(
        [
          [0, 0, 0.35, 0.4, 0.52, 0.2],
          [0.12, 0.08, 0.95, -0.6, 0.4, 0.13],
          [-0.12, 0.02, 0.95, 2.4, 0.4, 0.13],
          [0, -0.12, 0.95, 1.2, 0.34, 0.11],
        ],
        palette.star,
        palette.starTip,
      ),
    ),
  );
/** A star that hit the ground, with rays to all sides. The first ones break last. */
export function starRays(n: number): Group {
  const rays: Shard[] = [[0, 0, 0.12, 0, 1.75, 0.4]];
  for (let i = 0; i < 6; i++) {
    const [long, short] = [i * 1.05, i % 2];
    rays.push([0, 0, 0.75 + short * 0.45, long, 1.5 - short * 0.2, 0.26]);
  }
  return shards(rays.slice(0, n), palette.star, palette.starTip);
}
/** Crystals that broke through a rock, the tallest in the middle. */
export function crystalShards(n: number): Group {
  const grown: Shard[] = [
    [0, 0, 0.06, 0, 2.15, 0.35],
    [0.3, 0.16, 0.5, -0.5, 1.7, 0.27],
    [-0.3, 0.2, 0.55, 3.6, 1.6, 0.26],
    [0.04, -0.3, 0.6, 1.5, 1.5, 0.25],
    [0.08, 0.4, 0.85, -1.4, 1.3, 0.22],
    [-0.38, -0.16, 0.95, 2.5, 1.2, 0.2],
  ];
  return shards(grown.slice(0, n));
}
