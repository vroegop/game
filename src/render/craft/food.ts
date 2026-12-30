import { ConeGeometry, Group, IcosahedronGeometry } from 'three';
import { bake, build } from '../engine/geometry';
import { palette } from '../palette';
import { block, shapes } from './block';

const round = new IcosahedronGeometry(1, 1);
const point = new ConeGeometry(1, 1, 4);

/** KayKit has fish in a barrel, but no loose one. This one lies on its side, as long as a log is wide. */
export function fish(cooked = false): Group {
  const { back, belly, fin, eye } = cooked ? palette.grilled : palette.fish;
  const g = new Group();
  block(g, round, { color: back, at: [0, 0.13, 0], size: [0.4, 0.12, 0.19] });
  block(g, round, { color: belly, at: [0.03, 0.115, 0.06], size: [0.33, 0.105, 0.16] });
  block(g, point, {
    color: fin,
    at: [-0.47, 0.13, 0],
    size: [0.2, 0.26, 0.05],
    turn: [Math.PI / 2, 0, -Math.PI / 2],
  });
  block(g, point, {
    color: fin,
    at: [-0.02, 0.13, -0.21],
    size: [0.13, 0.16, 0.04],
    turn: [-Math.PI / 2, 0, 0.5],
  });
  block(g, shapes.ball, { color: palette.white, at: [0.25, 0.21, -0.03], size: [0.055, 0.045, 0.055] });
  block(g, shapes.ball, { color: eye, at: [0.262, 0.245, -0.028], size: [0.03, 0.025, 0.03] });
  if (cooked)
    for (const x of [-0.16, -0.02, 0.12])
      block(g, shapes.box, {
        color: palette.grilled.stripe,
        at: [x, 0.235, 0],
        size: [0.035, 0.03, 0.2],
        turn: [0, 0.4, 0],
      });
  return build(bake(g));
}

/** Grilled fish on a wooden board. */
export function grilledFish(): Group {
  const g = new Group();
  block(g, shapes.cylinder, {
    color: palette.wood[2],
    ends: palette.woodEnd,
    at: [0, 0.04, 0],
    size: [0.52, 0.08, 0.36],
  });
  const board = build(bake(g));
  const meal = fish(true);
  meal.position.y = 0.05;
  return new Group().add(board, meal);
}
