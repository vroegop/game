import { Group, Mesh } from 'three';
import { Rng } from '../../core/rng';
import { bake, type Part } from '../engine/geometry';
import type { Models } from '../engine/models';
import { palette } from '../palette';
import { block, shapes } from './block';
import { blade } from './leaves';

/**
 * A thicket to hide in: bushes in a ring with room for one in the middle, so that the hero still shows between the
 * leaves. Its red berries tell it from the small bushes that grow everywhere.
 */
export function thicket(models: Models): Part[] {
  const group = new Group();
  const rng = new Rng(4);
  const around = 6;
  for (let i = 0; i < around; i++) {
    const angle = (i / around) * Math.PI * 2 + rng.range(-0.16, 0.16);
    const far = rng.range(0.74, 0.92);
    const size = rng.range(1.45, 1.95);
    for (const [shape, material] of models.parts('bush')) {
      const bush = new Mesh(shape, material);
      bush.position.set(Math.cos(angle) * far, -0.04, Math.sin(angle) * far);
      bush.rotation.y = rng.range(0, Math.PI * 2);
      bush.scale.set(size, size * rng.range(1, 1.25), size);
      group.add(bush);
    }
    for (let k = 0; k < 3; k++) {
      const turn = angle + rng.range(-0.34, 0.34);
      const out = far + rng.range(0.12, 0.42);
      block(group, shapes.ball, {
        color: rng.pick(palette.hunt.berries),
        at: [Math.cos(turn) * out, rng.range(0.42, 0.78), Math.sin(turn) * out],
        size: [0.085, 0.085, 0.085],
      });
    }
  }
  return bake(group);
}

/** Dry sticks that lie across each other, pale enough to see them in the grass. */
export function twigs(): Part[] {
  const group = new Group();
  const [light, middle, dark] = palette.hunt.twig as [string, string, string];
  for (const [color, turn, long, x, z, y] of [
    [light, 0.3, 1.15, 0, 0, 0.06],
    [middle, 1.5, 0.95, 0.1, 0.06, 0.13],
    [dark, 2.45, 0.85, -0.12, -0.08, 0.1],
    [light, 2.05, 0.5, 0.3, -0.2, 0.06],
  ] as const)
    block(group, shapes.cylinder, {
      color,
      ends: palette.woodEnd,
      at: [x, y, z],
      size: [0.05, long, 0.05],
      turn: [0, turn, Math.PI / 2],
    });
  return bake(group);
}

const leaf = blade({
  outline: [
    [0, 0.05],
    [0.3, 0.3],
    [0.65, 0.27],
    [1, 0],
  ],
  rise: 0.25,
  droop: 0.34,
  fold: 0.32,
});
/** Half the height of the leaves around the view, in paces. */
const FRAME = 0.42;
/**
 * What somebody in a thicket sees at the side of their view: branches with leaves that reach in from x = 0, for the
 * left (`side` 1) or the right (-1). It stands upright and looks along +z.
 */
export function leafFrame(side: 1 | -1): Part[] {
  const rng = new Rng(side + 8);
  const flat = new Group();
  // Flat on the ground is easier to lay out, and then it stands up.
  flat.rotation.x = Math.PI / 2;
  const rows = 17;
  for (let i = 0; i < rows; i++) {
    const up = (i / (rows - 1)) * 2 - 1;
    // Longer towards the corners, so that the middle stays free.
    const long = 0.075 + 0.085 * up * up + (up < 0 ? 0.03 * -up : 0) + rng.range(0, 0.03);
    const turn = (up > 0 ? -1 : 1) * (0.25 + 0.5 * Math.abs(up)) + rng.range(-0.5, 0.5);
    const at = [side * rng.range(-0.035, 0.012), rng.range(-0.03, 0.03), -up * FRAME] as const;
    block(flat, leaf, {
      color: rng.pick(palette.hunt.thicket),
      at,
      size: [long, long, long * 0.95],
      turn: [rng.range(-0.4, 0.4), side > 0 ? turn : Math.PI - turn, 0],
      fade: 0.2,
    });
    if (i % 5 !== 2) continue;
    const size = rng.range(0.011, 0.015);
    block(flat, shapes.ball, {
      color: rng.pick(palette.hunt.berries),
      at: [side * 0.035, 0.035, -up * FRAME + 0.03],
      size: [size, size, size],
    });
  }
  return bake(new Group().add(flat));
}
