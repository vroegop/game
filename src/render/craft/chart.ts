import { Group } from 'three';
import { bake, type Part } from '../engine/geometry';
import { palette } from '../palette';
import { block, shapes } from './block';

/** A folded map with an island, a trail and a cross. */
export function chart(): readonly Part[] {
  const g = new Group();
  const { paper, fold, land, trail, cross } = palette.chart;
  const lean = 0.22;
  for (let i = 0; i < 3; i++) {
    const side = i % 2 ? -1 : 1;
    const page = new Group();
    page.position.set((i - 1) * 0.94, 0, 0);
    page.rotation.y = lean * side;
    block(page, shapes.box, { color: i % 2 ? fold : paper, at: [0, 0, 0], size: [0.96, 2, 0.07] });
    if (i < 2)
      block(page, shapes.box, {
        color: land,
        at: [i ? -0.1 : 0.16, i ? 0.15 : 0.2, 0.05],
        size: [0.66, 1, 0.03],
      });
    if (i === 2) block(page, shapes.box, { color: land, at: [-0.25, -0.1, 0.05], size: [0.45, 0.7, 0.03] });
    for (let k = 0; k < 2; k++)
      block(page, shapes.box, {
        color: trail,
        at: [-0.24 + k * 0.42, -0.42 + i * 0.28 + k * 0.12, 0.08],
        size: [0.24, 0.09, 0.03],
        turn: [0, 0, 0.35],
      });
    if (i === 2)
      for (const turn of [0.785, -0.785])
        block(page, shapes.box, {
          color: cross,
          at: [0.12, 0.56, 0.09],
          size: [0.56, 0.14, 0.04],
          turn: [0, 0, turn],
        });
    g.add(page);
  }
  return bake(g);
}
