import { build } from '../engine/geometry';
import type { Models } from '../engine/models';
import { dye } from '../engine/paint';
import { palette } from '../palette';
import type { Group } from 'three';

/** A KayKit lantern on a short chain. It hangs from `hook`, and is as high as 1.4 times its size. */
export function lantern(models: Models, hook: readonly [number, number, number], size: number): Group {
  // Glass in this color shines by itself in the village.
  const glass = dye(models.parts('lanternHanging'), ({ r, b }) => (r > 2 * b ? palette.village.glass : null));
  const one = build(glass);
  one.position.set(...hook);
  one.scale.setScalar(size);
  return one;
}
