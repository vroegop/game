import { Group } from 'three';
import { bake, build, type Part } from '../engine/geometry';
import type { Models } from '../engine/models';
import { dye } from '../engine/paint';
import { palette } from '../palette';
import { block, shapes, type Triple } from './block';
import { flat } from './cow';

/** What hens and sheep give on a hunt, and what is made of it. */

const { feather: plumes, chicken, mutton, pillows: covers, fleece } = palette.game;

type Point = readonly [x: number, z: number];
/** From the quill to the tip, wider on one side. */
const VANE: readonly Point[] = [
  [0, 0.3],
  [0.07, 0.2],
  [0.13, 0.02],
  [0.13, -0.2],
  [0.07, -0.42],
  [-0.01, -0.52],
  [-0.07, -0.36],
  [-0.1, -0.14],
  [-0.09, 0.06],
  [-0.05, 0.2],
];
/** One feather that lies along z, with its tip at the back. */
function plume(color: string, edge: string): Group {
  const g = new Group();
  block(g, flat(VANE, 0.012, 0.022), { color: edge, at: [0, 0, 0], size: [1, 1, 1], fade: 0 });
  block(g, flat(VANE, 0.012, 0.022), { color, at: [0.004, 0.01, -0.05], size: [0.72, 1, 0.78], fade: 0 });
  block(g, shapes.cylinder, {
    color: plumes.quill,
    at: [0, 0.03, -0.04],
    size: [0.011, 0.74, 0.011],
    turn: [Math.PI / 2, 0, 0],
    worn: 0,
    fade: 0,
  });
  return g;
}
/** Three feathers, as they fell. */
export function feathers(): Group {
  const g = new Group();
  for (const [x, y, z, turn, lean, color, tip] of [
    [-0.16, 0.05, 0.04, 0.75, 0.05, plumes.brown, plumes.dark],
    [0.18, 0.08, 0.06, -0.6, -0.1, plumes.sand, plumes.brown],
    [0.02, 0.17, -0.02, 0.1, 0.14, plumes.white, plumes.sand],
  ] as const) {
    const one = plume(color, tip);
    one.position.set(x, y, z);
    one.rotation.set(lean, turn, lean, 'YXZ');
    one.scale.set(1.25, 1.25, 0.95);
    g.add(one);
  }
  return build(bake(g));
}

/** A leg of KayKit in the colors of some meat. */
const leg = (models: Models, meat: string): Group =>
  build(dye(models.parts('ham'), ({ r, g }) => (g > r * 0.42 ? mutton.bone : meat)));
const put = (g: Group, one: Group, at: Triple, turn: Triple, size: number): void => {
  one.position.set(...at);
  one.rotation.set(...turn, 'YXZ');
  one.scale.multiplyScalar(size);
  g.add(one);
};
export function muttonLeg(models: Models, meat: string = mutton.meat): Group {
  const g = new Group();
  put(g, leg(models, meat), [-0.1, 0, 0], [0, 0.45, 0], 1.25);
  return build(bake(g));
}
/** A whole bird: its body, two legs in the air and two wings. */
export function bird(models: Models, skin: string, dark: string): Group {
  const g = new Group();
  block(g, shapes.ball, { color: skin, at: [0, 0.22, 0], size: [0.34, 0.215, 0.27], fade: 0.25 });
  block(g, shapes.ball, { color: skin, at: [-0.12, 0.27, 0], size: [0.24, 0.17, 0.215], fade: 0.25 });
  for (const side of [-1, 1]) {
    put(g, leg(models, dark), [0.16, 0.13, side * 0.19], [0.1 * side, side * 0.3, 0.5], 0.56);
    block(g, shapes.ball, {
      color: dark,
      at: [-0.1, 0.23, side * 0.255],
      size: [0.15, 0.085, 0.055],
      turn: [0, side * 0.2, -0.35],
      fade: 0.25,
    });
  }
  return g;
}
export const rawChicken = (models: Models): Group => build(bake(bird(models, chicken.skin, chicken.dark)));

/** As the other arrows, with long white feathers. */
export function featheredArrows(models: Models): Group {
  const g = new Group();
  const shaft = dye(models.parts('arrow'), ({ r, b }) => (b > r * 1.25 ? plumes.white : null));
  for (const [x, y, turn] of [
    [-0.13, 0.1, 0.34],
    [0.13, 0.12, -0.3],
    [0, 0.27, 0.03],
  ] as const) {
    const one = new Group();
    const arrow = build(shaft);
    arrow.scale.setScalar(0.9);
    one.add(arrow);
    for (const around of [0.5, 2.6, 4.7]) {
      const side = new Group();
      block(side, shapes.ball, {
        color: plumes.white,
        at: [0.075, 0, FLETCH],
        size: [0.08, 0.016, 0.17],
        fade: 0,
      });
      block(side, shapes.ball, {
        color: plumes.red,
        at: [0.073, 0, FLETCH - 0.085],
        size: [0.074, 0.024, 0.085],
        fade: 0,
      });
      side.rotation.z = around;
      one.add(side);
    }
    one.position.set(x, y, 0);
    one.rotation.y = turn;
    g.add(one);
  }
  return build(bake(g));
}
/** Where the feathers of an arrow sit. */
const FLETCH = -0.42;

/** A whole fleece on the floor: thick locks that lie against each other, in rings around the middle. */
export function sheepskin(): readonly Part[] {
  const g = new Group();
  const { light, wool, under } = fleece;
  block(g, shapes.cylinder, { color: under, at: [0, 0.03, 0], size: [0.72, 0.05, 0.94], fade: 0 });
  for (const [n, out, high] of [
    [22, 0.86, 0.08],
    [14, 0.6, 0.1],
    [8, 0.33, 0.115],
    [3, 0.1, 0.12],
  ] as const)
    for (let i = 0; i < n; i++) {
      const angle = (i / n) * Math.PI * 2 + out * 4;
      const wave = Math.sin(i * 2.7 + out * 9);
      // The legs of the sheep make it longer at four corners.
      const r = out * (1 + (out > 0.8 ? 0.1 * Math.abs(Math.sin(angle * 2)) : 0) + wave * 0.025);
      block(g, shapes.ball, {
        color: i % 3 && out > 0.5 ? wool : light,
        at: [Math.sin(angle) * r * 0.84, high * 0.62, Math.cos(angle) * r * 1.1],
        size: [0.17 + wave * 0.015, high, 0.21],
        turn: [0, angle, 0],
        fade: 0.45,
      });
    }
  return bake(g);
}

/** Pillows full of feathers, in a heap. */
export function pillows(models: Models): readonly Part[] {
  const g = new Group();
  const pillow = (color: string) => build(dye(models.parts('pillow'), () => color));
  put(g, pillow(covers[0]), [-0.2, 0.03, 0.05], [0, 0.35, 0], 1.25);
  put(g, pillow(covers[1]), [0.26, 0.03, -0.12], [0, -0.7, 0], 1.25);
  put(g, pillow(covers[2]), [0.02, 0.27, -0.05], [0.06, 1.15, 0.08], 1.15);
  put(g, pillow(covers[3]), [-0.22, 0.34, -0.3], [-1.05, 0.5, 0], 1.05);
  // One seam burst a little.
  const loose = plume(plumes.white, plumes.sand);
  loose.scale.setScalar(0.55);
  loose.rotation.y = 0.9;
  loose.position.set(0.35, 0.04, 0.5);
  g.add(loose);
  return bake(g);
}
