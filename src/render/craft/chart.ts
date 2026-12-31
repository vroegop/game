import { Group } from 'three';
import { bake, type Part } from '../engine/geometry';
import { palette } from '../palette';
import { block, shapes } from './block';

const ISLANDS = [
  [
    [0.24, 0.3, 0.22, 0.38],
    [0.02, 0.42, 0.24, 0.26],
  ],
  [
    [-0.22, 0.22, 0.25, 0.46],
    [0.04, 0.02, 0.24, 0.24],
    [0.26, -0.62, 0.13, 0.1],
  ],
  [
    [-0.16, -0.18, 0.2, 0.26],
    [0.04, -0.3, 0.2, 0.18],
  ],
] as const;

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
    // Islands of a few round shapes. The largest one lies on the fold.
    for (const [x, y, wide, high] of ISLANDS[i]!)
      block(page, shapes.cylinder, {
        color: land,
        at: [x, y, 0.045],
        size: [wide, 0.03, high],
        turn: [Math.PI / 2, 0, 0],
      });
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
