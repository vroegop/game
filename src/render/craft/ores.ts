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

/** Three burnt logs, one across the other two. The split ends still glow a little. */
export function charcoal(): Group {
  const { bark, light, core } = palette.charcoal;
  const g = new Group();
  for (const [x, y, turn, long, color] of [
    [-0.15, 0.13, 0.15, 0.6, bark],
    [0.15, 0.13, -0.1, 0.52, light],
    [0, 0.34, 1.25, 0.56, bark],
  ] as const) {
    const one = new Group();
    block(one, shapes.cylinder, {
      color,
      at: [0, 0, 0],
      size: [0.27, long, 0.27],
      turn: [Math.PI / 2, 0, 0],
    });
    for (const side of [-1, 1])
      block(one, shapes.cylinder, {
        color: core,
        at: [0, 0, (side * long) / 2],
        size: [0.15, 0.02, 0.15],
        turn: [Math.PI / 2, 0, 0],
        worn: 0,
        fade: 0,
      });
    one.position.set(x, y, 0);
    one.rotation.y = turn;
    g.add(one);
  }
  return build(bake(g));
}

/** A heap that is paler than the beach, with a shell on it. */
export function fineSand(): Group {
  const { heap, top, side, shell, ridge } = palette.fineSand;
  const g = new Group();
  block(g, shapes.ball, { color: side, at: [0, 0.02, 0], size: [0.44, 0.16, 0.4] });
  block(g, shapes.ball, { color: heap, at: [0.02, 0.1, 0], size: [0.33, 0.2, 0.3] });
  block(g, shapes.ball, { color: top, at: [-0.02, 0.22, -0.03], size: [0.19, 0.14, 0.17] });
  for (const i of [-2, -1, 0, 1, 2])
    block(g, shapes.ball, {
      color: i % 2 ? ridge : shell,
      at: [0.15 + i * 0.042, 0.27 - Math.abs(i) * 0.02, 0.2],
      size: [0.032, 0.1 - Math.abs(i) * 0.014, 0.035],
      turn: [-0.5, 0, -i * 0.3],
    });
  return build(bake(g));
}
