import { Group, TorusGeometry } from 'three';
import { FIRE_IDS } from '../../core/data';
import { bake, type Part } from '../engine/geometry';
import type { Models } from '../engine/models';
import { dye } from '../engine/paint';
import { palette } from '../palette';
import { block, faceted, shapes } from './block';
import { pole } from './ruins';

const { wood, blade, greatFire: fires } = palette;

/** A small ship on a table of its own, from the shipwright. */
export function modelShip(models: Models): readonly Part[] {
  const g = new Group();
  const box = (color: string, at: [number, number, number], size: [number, number, number]) =>
    block(g, shapes.box, { color, at, size });
  for (const x of [-0.52, 0.52])
    for (const z of [-0.26, 0.26]) box(wood[2], [x, 0.38, z], [0.14, 0.76, 0.14]);
  box(wood[0], [0, 0.8, 0], [1.4, 0.14, 0.82]);
  box(fires.golden.cloths[2], [0, 0.885, 0], [1.05, 0.03, 0.56]);
  // The cradle that it lies in.
  for (const x of [-0.24, 0.24]) box(blade.gold[1], [x, 0.96, 0], [0.09, 0.16, 0.42]);
  const ship = models.make('ship', 1.15);
  ship.rotation.y = Math.PI / 2;
  ship.position.set(0, 0.98, 0);
  g.add(ship);
  return bake(g);
}

/** The mirror of a goldsmith: a golden frame around clear glass. */
export const goldMirror = (models: Models): readonly Part[] =>
  dye(models.parts('goldMirror'), ({ r, b }) => (r > b * 1.35 ? blade.gold[0] : palette.glassBlue));
/** What the weaver makes of blossom-colored wool. */
export const roundRug = (models: Models): readonly Part[] =>
  dye(models.parts('roundRug'), ({ g, r }) => (g > r * 0.62 ? fires.lantern[0] : fires.petals[2]));

/** Four small flames in one lamp, each in the color of a Great Fire. */
export function fourLamp(): readonly Part[] {
  const g = new Group();
  const gold = blade.gold;
  block(g, shapes.cylinder, { color: fires.home.stone[1], at: [0, 0.12, 0], size: [0.46, 0.24, 0.46] });
  block(g, shapes.cylinder, { color: gold[1], at: [0, 0.28, 0], size: [0.3, 0.1, 0.3] });
  pole(g, [0, 0.3, 0], [0, 1.72, 0], 0.085, wood[1]);
  for (const y of [0.75, 1.3])
    block(g, shapes.cylinder, { color: gold[0], at: [0, y, 0], size: [0.13, 0.1, 0.13] });
  block(g, new TorusGeometry(0.46, 0.055, 6, 20).rotateX(Math.PI / 2), {
    color: gold[0],
    at: [0, 1.62, 0],
    size: [1, 1, 1],
  });
  FIRE_IDS.forEach((id, i) => {
    const a = (i / 4) * Math.PI * 2;
    const [x, z] = [Math.cos(a) * 0.46, Math.sin(a) * 0.46];
    pole(g, [0, 1.62, 0], [x, 1.62, z], 0.04, gold[1]);
    block(g, shapes.cylinder, { color: gold[1], at: [x, 1.7, z], size: [0.15, 0.12, 0.15] });
    const [, middle, , light] = fires[id].flames;
    block(g, shapes.cone, { color: middle, at: [x, 1.98, z], size: [0.13, 0.46, 0.13], fade: 0 });
    block(g, shapes.ball, { color: middle, at: [x, 1.82, z], size: [0.13, 0.1, 0.13], fade: 0 });
    block(g, shapes.cone, { color: light, at: [x + 0.05, 1.9, z + 0.07], size: [0.06, 0.24, 0.06], fade: 0 });
  });
  // The ember that started it all, on top.
  block(g, faceted(shapes.ball), {
    color: fires.home.flames[1],
    at: [0, 1.95, 0],
    size: [0.16, 0.24, 0.16],
    fade: 0,
  });
  return bake(g);
}
