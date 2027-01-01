import { Group } from 'three';
import { bake, build } from '../engine/geometry';
import { palette } from '../palette';
import { block, shapes, type Triple } from './block';

type Lump = readonly [color: string, at: Triple, size: Triple, turn: number];

/** Cut like crystal, because a broken stone has no soft sides. */
function lumps(list: readonly Lump[]): Group {
  const g = new Group();
  for (const [color, at, size, turn] of list)
    block(g, shapes.lump, { color, at, size, turn: [turn * 0.6, turn, turn * 0.3] });
  return build(bake(g));
}

/** A low, broad rock with pale tin in it. Iron is taller and blue, so a small picture is enough to tell them apart. */
export function tinOre(): Group {
  const { rock, light, pale } = palette.ores.tin;
  return lumps([
    [rock, [-0.13, 0.22, 0], [0.3, 0.25, 0.27], 0.4],
    [rock, [0.22, 0.17, -0.04], [0.25, 0.19, 0.24], 2.1],
    [light, [0.03, 0.31, 0.19], [0.16, 0.15, 0.13], 1.2],
    [pale, [-0.27, 0.13, 0.21], [0.13, 0.11, 0.12], 3.3],
    [light, [0.3, 0.16, 0.18], [0.12, 0.11, 0.11], 0.8],
  ]);
}

/** One dark, heavy piece with rust on it. */
export function ironOre(): Group {
  const { rock, rust, deep } = palette.ores.iron;
  return lumps([
    [rock, [0, 0.3, 0], [0.34, 0.36, 0.3], 0.5],
    [rust, [0.17, 0.36, 0.17], [0.17, 0.15, 0.14], 1.4],
    [rust, [-0.16, 0.16, 0.2], [0.17, 0.13, 0.13], 2.6],
    [deep, [-0.1, 0.52, 0.08], [0.16, 0.13, 0.15], 0.9],
  ]);
}
