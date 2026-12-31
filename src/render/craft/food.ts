import { Group } from 'three';
import type { FishId } from '../../core/data';
import { bake, build, type Part } from '../engine/geometry';
import type { Models } from '../engine/models';
import { dye } from '../engine/paint';
import { palette } from '../palette';
import { block, shapes } from './block';
import { cookedFish, fish, fishOf, sizeOf } from './fish';
import { blade, sprig } from './leaves';

/** A legend on a board, for on a wall. */
export function wallCatch(id: FishId): readonly Part[] {
  const g = new Group();
  const [light] = palette.medals[2];
  block(g, shapes.box, { color: light, at: [0, 1.42, 0], size: [1.62, 0.92, 0.1] });
  block(g, shapes.box, { color: palette.trophyWood, at: [0, 1.42, 0.03], size: [1.5, 0.8, 0.1] });
  const caught = fishOf(id);
  // It lies on its side, so it only has to be turned towards the room.
  caught.rotation.x = Math.PI / 2;
  const [length, height] = sizeOf(id);
  caught.scale.multiplyScalar(Math.min(1.3 / length, 1.5 / height) * 0.95);
  caught.position.set(0.04, 1.42, 0.06);
  g.add(caught);
  return bake(new Group().add(g));
}
/** A cage of slats that fish swim into. */
export function fishPot(): readonly Part[] {
  const g = new Group();
  const [, , dark] = palette.wood;
  for (const x of [-0.5, 0, 0.5])
    for (let i = 0; i < 7; i++) {
      const a = (i / 6) * Math.PI;
      block(g, shapes.box, {
        color: dark,
        at: [x, 0.12 + Math.sin(a) * 0.52, Math.cos(a) * 0.46],
        size: [0.08, 0.09, 0.28],
        turn: [Math.PI / 2 - a, 0, 0],
      });
    }
  for (let i = 0; i < 7; i++) {
    const a = (i / 6) * Math.PI;
    block(g, shapes.box, {
      color: i % 2 ? palette.potNet : palette.wood[0],
      at: [0, 0.12 + Math.sin(a) * 0.5, Math.cos(a) * 0.44],
      size: [1.08, 0.05, 0.05],
    });
  }
  block(g, shapes.box, { color: dark, at: [0, 0.06, 0], size: [1.12, 0.1, 0.96] });
  const inside = fish();
  inside.position.y = 0.12;
  inside.scale.setScalar(0.8);
  g.add(inside);
  return bake(g);
}
/** Two mushrooms that shine in the dark. */
export function glowcap(models: Models): Group {
  const { stem, cap, spots } = palette.glowcap;
  // Red is the cap, and what is almost white the spots on it.
  const parts = dye(models.parts('mushroom'), ({ r, g, b }) => (g < r / 2 ? cap : b > 0.5 ? spots : stem));
  const all = new Group();
  for (const [x, z, size, lean] of [
    [-0.09, 0, 1.6, 0.05],
    [0.24, 0.12, 1, -0.2],
  ] as const) {
    const one = build(parts);
    one.position.set(x, 0.02, z);
    one.rotation.set(0, x * 9, lean);
    one.scale.setScalar(size);
    all.add(one);
  }
  return build(bake(new Group().add(all)));
}

/** Grilled fish on a wooden board. */
export function grilledFish(models: Models): Group {
  const g = new Group();
  const board = models.make('cuttingBoard', 0.78);
  const meal = cookedFish();
  meal.position.set(0.05, 0.09, 0);
  herbs(g, -0.36, 0.25, 0.12);
  return build(bake(new Group().add(g, board, meal)));
}

const plate = (models: Models): Group => {
  const one = models.make('plate');
  one.scale.set(1.36, 1.1, 1.16);
  return new Group().add(one);
};
/** Something green beside the fish. */
const herbs = (g: Group, x: number, z: number, y = 0.08) =>
  [0.4, 1.3, 2.2].forEach((turn, i) =>
    block(g, sprig, {
      color: palette.sproutLeaves[i % 2]!,
      at: [x, y, z],
      size: [0.06, 0.2, 0.05],
      turn: [Math.PI / 2 - 0.35, 0, turn - 2.2],
    }),
  );
/** Two fish side by side on a plate. */
export function fishPlatter(models: Models): Group {
  const g = plate(models);
  herbs(g, 0.3, 0.34, 0.1);
  for (const [z, turn, size] of [
    [-0.14, 0.15, 0.84],
    [0.14, -0.1, 0.78],
  ] as const) {
    const one = cookedFish();
    one.position.set(0.02, 0.07, z);
    one.rotation.y = turn;
    one.scale.setScalar(size);
    g.add(one);
  }
  return build(bake(new Group().add(g)));
}
const petal = blade({
  outline: [
    [0, 0.15],
    [0.5, 0.42],
    [0.85, 0.36],
    [1, 0.1],
  ],
  rise: 0.7,
  droop: 0.35,
  fold: 0.2,
});
/** A large fish between petals. */
export function blossomRoast(models: Models): Group {
  const g = plate(models);
  for (let i = 0; i < 13; i++) {
    const angle = (i / 13) * Math.PI * 2;
    block(g, petal, {
      color: palette.styles.blossom.petals[i % 3]!,
      at: [Math.cos(angle) * 0.42, 0.1, Math.sin(angle) * 0.34],
      size: [0.22, 0.24, 0.22],
      turn: [0, -angle, 0],
    });
  }
  const large = cookedFish({ height: 1.25 });
  large.position.set(0.05, 0.08, 0);
  large.scale.set(0.95, 1.2, 0.95);
  return build(bake(new Group().add(g, large)));
}
