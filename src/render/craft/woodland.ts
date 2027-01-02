import { CylinderGeometry, Group, LatheGeometry, TorusGeometry, Vector2 } from 'three';
import { MINERAL_IDS, type MineralId } from '../../core/data';
import { bake, build, coarse, type Part } from '../engine/geometry';
import type { Models } from '../engine/models';
import { dye } from '../engine/paint';
import { palette } from '../palette';
import { block, shapes, smooth, type Triple } from './block';
import { cloud } from './elderTree';
import { halfGeode } from './geodes';
import { sprig } from './leaves';
import { mammothTusk } from './oldBones';

const { elders, syrup, honeyPot, wood, blade, curios } = palette;
const [heartDark, heartWarm, heartLight, heartWhite] = elders.heart;
const turned = (outline: readonly (readonly [number, number])[], sides = 16) =>
  smooth(
    new LatheGeometry(
      outline.map(([x, y]) => new Vector2(x, y)),
      sides,
    ),
  );

// ---------- What comes from elder trees and from others ----------

/** A piece out of the middle of an old tree: dark bark, and rings that shine to the heart. */
export function heartwood(): Group {
  const g = new Group();
  const log = new Group();
  const bark = elders.oak.bark;
  block(log, shapes.cylinder, { color: bark[1], ends: heartDark, at: [0, 0, 0], size: [0.34, 0.72, 0.34] });
  for (const side of [-1, 1])
    [
      [0.28, heartWarm],
      [0.2, heartLight],
      [0.1, heartWhite],
    ].forEach(([r, color], i) =>
      block(log, shapes.cylinder, {
        color: color as string,
        at: [0, side * (0.36 + i * 0.008), 0],
        size: [r as number, 0.02, r as number],
        worn: 0,
        fade: 0,
      }),
    );
  // A crack along it, with light in it.
  block(log, shapes.ball, { color: heartWarm, at: [0.1, 0.02, 0.31], size: [0.05, 0.27, 0.05], fade: 0 });
  block(log, shapes.ball, { color: heartLight, at: [0.1, 0.02, 0.335], size: [0.025, 0.18, 0.04], fade: 0 });
  for (const [a, y] of [
    [2.4, 0.12],
    [3.9, -0.14],
  ] as const)
    block(log, shapes.ball, {
      color: bark[2],
      at: [Math.sin(a) * 0.32, y, Math.cos(a) * 0.32],
      size: [0.09, 0.14, 0.09],
    });
  block(log, sprig, {
    color: elders.moss[1],
    at: [-0.28, 0.14, 0.18],
    size: [0.07, 0.18, 0.06],
    turn: [0.9, -0.9, 0],
  });
  log.rotation.set(Math.PI / 2, 0, 0.5, 'YXZ');
  log.rotation.y = 0.55;
  log.position.y = 0.34;
  return g.add(log);
}

const pot = turned([
  [0.01, 0],
  [0.28, 0],
  [0.4, 0.14],
  [0.43, 0.34],
  [0.36, 0.52],
  [0.3, 0.58],
]);
/** A pot of clay, so full that it runs over, with a dipper in it. */
export function honey(): Group {
  const g = new Group();
  const [clay, deep] = honeyPot.clay;
  block(g, pot, { color: clay, at: [0, 0, 0], size: [1, 1, 1], fade: 0.2 });
  block(g, shapes.cylinder, { color: deep, at: [0, 0.59, 0], size: [0.345, 0.09, 0.345] });
  block(g, shapes.cylinder, { color: honeyPot.honey, at: [0, 0.625, 0], size: [0.29, 0.05, 0.29], fade: 0 });
  for (const [a, long] of [
    [0.25, 0.22],
    [0.75, 0.12],
    [-0.5, 0.15],
  ] as const) {
    const [x, z] = [Math.sin(a), Math.cos(a)];
    block(g, shapes.ball, {
      color: honeyPot.honey,
      at: [x * 0.33, 0.62, z * 0.33],
      size: [0.085, 0.045, 0.085],
      fade: 0.1,
    });
    block(g, shapes.ball, {
      color: honeyPot.honey,
      at: [x * 0.375, 0.6 - long * 0.8, z * 0.375],
      size: [0.06, long, 0.05],
      fade: 0.25,
    });
  }
  const dipper = new Group();
  block(dipper, shapes.cylinder, { color: wood[2], at: [0, 0.42, 0], size: [0.035, 0.6, 0.035] });
  for (let i = 0; i < 4; i++)
    block(dipper, shapes.cylinder, {
      color: i % 2 ? wood[2] : honeyPot.light,
      at: [0, 0.04 + i * 0.055, 0],
      size: [0.1 - Math.abs(i - 1.5) * 0.018, 0.045, 0.1 - Math.abs(i - 1.5) * 0.018],
    });
  dipper.position.set(-0.08, 0.6, -0.04);
  dipper.rotation.z = 0.42;
  return g.add(dipper);
}

const bottle = turned([
  [0.01, 0],
  [0.25, 0],
  [0.29, 0.06],
  [0.29, 0.42],
  [0.2, 0.56],
  [0.1, 0.64],
  [0.1, 0.8],
]);
/** A round bottle with a label. */
export function syrupBottle(): Group {
  const g = new Group();
  block(g, bottle, { color: syrup.main, at: [0, 0, 0], size: [1, 1, 1], fade: 0.3 });
  block(g, shapes.box, { color: syrup.label, at: [0, 0.25, 0.262], size: [0.26, 0.24, 0.05], worn: 0.02 });
  for (const turn of [-0.75, 0, 0.75])
    block(g, sprig, {
      color: elders.amberwood.leaves[1],
      at: [0, 0.17, 0.292],
      size: [0.045, 0.15, 0.03],
      turn: [0, 0, turn],
    });
  block(g, shapes.ball, { color: syrup.glass, at: [-0.19, 0.44, 0.17], size: [0.035, 0.07, 0.03], fade: 0 });
  block(g, shapes.cylinder, { color: syrup.glass, at: [0, 0.79, 0], size: [0.125, 0.05, 0.125] });
  block(g, shapes.cylinder, { color: syrup.cork, at: [0, 0.87, 0], size: [0.095, 0.16, 0.095] });
  block(g, new TorusGeometry(0.1, 0.03, 6, 12).rotateY(Math.PI / 2), {
    color: syrup.glass,
    at: [0, 0.6, -0.17],
    size: [1, 1, 1],
  });
  return g;
}
export function mushrooms(models: Models): Group {
  const g = new Group();
  for (const [x, z, size, lean] of [
    [-0.1, 0, 1.7, 0.06],
    [0.26, 0.14, 1.05, -0.22],
    [-0.3, 0.26, 0.75, 0.25],
  ] as const) {
    const one = models.make('mushroom', size);
    one.position.set(x, 0, z);
    one.rotation.set(0, x * 7, lean);
    g.add(one);
  }
  return build(bake(g));
}

// ---------- Pieces ----------

const staves = new CylinderGeometry(1, 0.84, 1, 16);
/** A thick maple, cut off, with new leaves on it. A tap lets syrup run into a bucket. Its front is +z. */
export function syrupTree(): readonly Part[] {
  const g = new Group();
  const { bark, leaves } = elders.amberwood;
  const [deep, main, pale] = bark;
  block(
    g,
    turned([
      [0.78, 0],
      [0.56, 0.16],
      [0.48, 0.5],
      [0.46, 1.5],
      [0.5, 2.0],
      [0.44, 2.3],
    ]),
    { color: main, at: [0, 0, 0], size: [1, 1, 1], fade: 0.25 },
  );
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + 0.9;
    block(g, shapes.ball, {
      color: i % 3 ? deep : pale,
      at: [Math.sin(a) * 0.455, 0.45 + ((i * 0.37) % 1.5), Math.cos(a) * 0.455],
      size: [0.1, 0.05, 0.05],
      turn: [0, a, 0],
    });
  }
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257 + 0.6;
    block(g, shapes.ball, {
      color: main,
      at: [Math.sin(a) * 0.66, 0.06, Math.cos(a) * 0.66],
      size: [0.18, 0.16, 0.36],
      turn: [0, a, 0],
    });
  }
  // A short fork with clouds of leaves.
  for (const [x, z, lean] of [
    [-0.34, -0.1, 0.55],
    [0.36, -0.16, -0.6],
  ] as const)
    block(g, shapes.cylinder, {
      color: main,
      at: [x, 2.45, z],
      size: [0.17, 0.75, 0.17],
      turn: [0, 0, lean],
    });
  for (const [x, y, z, r, seed] of [
    [-0.78, 2.9, -0.1, 0.78, 1],
    [0.8, 2.98, -0.2, 0.74, 2.3],
    [0, 3.5, -0.15, 0.95, 5.2],
    [0.12, 2.86, 0.5, 0.6, 0.4],
    [-0.1, 3.0, -0.75, 0.7, 4.4],
  ] as const)
    block(g, cloud(seed, leaves, 2), {
      color: leaves[1],
      at: [x, y, z],
      size: [r, r * 0.8, r],
      turn: [0, seed, 0],
      fade: 0.1,
    });
  const [iron, ironDeep] = blade.iron;
  block(g, shapes.cylinder, {
    color: iron,
    at: [0, 1.32, 0.56],
    size: [0.055, 0.34, 0.055],
    turn: [1.95, 0, 0],
  });
  block(g, shapes.ball, { color: honeyPot.light, at: [0, 1.2, 0.72], size: [0.035, 0.07, 0.035], fade: 0.1 });
  // The bucket hangs on a hook.
  const bucket: Triple = [0, 0.8, 0.74];
  block(g, staves, { color: wood[1], at: bucket, size: [0.3, 0.5, 0.3], fade: 0.15 });
  for (const y of [-0.15, 0.15])
    block(g, shapes.cylinder, {
      color: ironDeep,
      at: [0, bucket[1] + y, bucket[2]],
      size: [0.295 + y * 0.09, 0.07, 0.295 + y * 0.09],
    });
  block(g, shapes.cylinder, {
    color: wood[0],
    at: [0, 1.045, 0.74],
    size: [0.27, 0.02, 0.27],
    worn: 0,
    fade: 0,
  });
  block(g, new TorusGeometry(0.29, 0.025, 6, 14, Math.PI), {
    color: iron,
    at: [0, 1.04, 0.74],
    size: [1, 0.9, 1],
  });
  return bake(g);
}
/** What stands in the bucket, from empty to full. */
export function syrupIn(part: number): readonly Part[] {
  const g = new Group();
  block(g, shapes.cylinder, {
    color: syrup.light,
    at: [0, 0.8 + part * 0.235, 0.74],
    size: [0.26, 0.05, 0.26],
    worn: 0,
    fade: 0,
  });
  return bake(g);
}

/** A tall clock out of heartwood, with a window for its pendulum. */
export function elderClock(): readonly Part[] {
  const g = new Group();
  const [bark, body, rim] = elders.oak.bark;
  const gold = blade.gold;
  const box = (color: string, at: Triple, size: Triple, worn?: number) =>
    block(g, shapes.box, { color, at, size, worn });
  box(bark, [0, 0.14, -0.42], [0.98, 0.28, 0.6]);
  box(body, [0, 0.98, -0.44], [0.76, 1.5, 0.48]);
  box(bark, [0, 1.74, -0.42], [0.96, 0.12, 0.58]);
  box(body, [0, 2.12, -0.44], [0.88, 0.74, 0.52]);
  // The window, warm as the heart of the tree.
  block(g, shapes.box, { color: heartDark, at: [0, 0.98, -0.2], size: [0.5, 1.16, 0.04], worn: 0, fade: 0 });
  for (const [r, color] of [
    [0.19, heartWarm],
    [0.11, heartLight],
  ] as const)
    block(g, shapes.ball, { color, at: [0, 1.05, -0.2], size: [r, 0.5 * (r / 0.19), 0.03], fade: 0 });
  for (const s of [-1, 1]) {
    box(rim, [s * 0.28, 0.98, -0.18], [0.08, 1.24, 0.08]);
    block(g, shapes.cylinder, { color: rim, at: [s * 0.4, 2.12, -0.17], size: [0.06, 0.72, 0.06] });
  }
  box(rim, [0, 1.58, -0.18], [0.64, 0.08, 0.08]);
  box(rim, [0, 0.38, -0.18], [0.64, 0.08, 0.08]);
  block(g, shapes.cylinder, {
    color: gold[1],
    at: [0.05, 1.12, -0.14],
    size: [0.025, 0.72, 0.025],
    turn: [0, 0, 0.12],
  });
  block(g, shapes.cylinder, {
    color: gold[0],
    at: [0.1, 0.72, -0.13],
    size: [0.13, 0.05, 0.13],
    turn: [Math.PI / 2, 0, 0],
  });
  // The face.
  block(g, shapes.cylinder, {
    color: gold[0],
    at: [0, 2.13, -0.18],
    size: [0.35, 0.08, 0.35],
    turn: [Math.PI / 2, 0, 0],
  });
  block(g, shapes.cylinder, {
    color: curios.face,
    at: [0, 2.13, -0.135],
    size: [0.3, 0.03, 0.3],
    turn: [Math.PI / 2, 0, 0],
    fade: 0,
    worn: 0,
  });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const r = i % 3 ? 0.022 : 0.036;
    block(g, shapes.ball, {
      color: bark,
      at: [Math.sin(a) * 0.25, 2.13 + Math.cos(a) * 0.25, -0.115],
      size: [r, r, 0.015],
      fade: 0,
    });
  }
  for (const [a, long] of [
    [-0.85, 0.15],
    [0.55, 0.21],
  ] as const)
    block(g, shapes.box, {
      color: bark,
      at: [(Math.sin(a) * long) / 2, 2.13 + (Math.cos(a) * long) / 2, -0.11],
      size: [0.035, long, 0.02],
      turn: [0, 0, -a],
      worn: 0,
    });
  // Two branches meet over it, with a few leaves that still grow.
  for (const s of [-1, 1]) {
    block(g, shapes.cylinder, {
      color: bark,
      at: [s * 0.27, 2.62, -0.42],
      size: [0.1, 0.66, 0.24],
      turn: [0, 0, s * 1.05],
    });
    block(g, shapes.ball, { color: gold[0], at: [s * 0.44, 2.58, -0.3], size: [0.075, 0.075, 0.075] });
    for (const [x, y, turn] of [
      [0.13, 2.84, -0.7],
      [0.3, 2.74, -1.2],
    ] as const)
      block(g, sprig, {
        color: elders.oak.leaves[x > 0.2 ? 2 : 3],
        at: [s * x, y, -0.32],
        size: [0.08, 0.2, 0.06],
        turn: [0.3, 0, turn * s],
      });
  }
  return bake(g);
}

/** Three caps on a piece of trunk, and light falls out of them. */
export function mushroomLamp(models: Models): readonly Part[] {
  const g = new Group();
  const bark = elders.oak.bark;
  block(g, shapes.cylinder, { color: bark[1], ends: wood[2], at: [0, 0.14, 0], size: [0.42, 0.28, 0.42] });
  block(g, shapes.cylinder, {
    color: heartWarm,
    at: [0, 0.285, 0],
    size: [0.27, 0.02, 0.27],
    worn: 0,
    fade: 0,
  });
  const { stem, cap, spots } = palette.mushroomLamp;
  const parts = dye(models.parts('mushroom'), ({ r, g: green, b }) =>
    green < r / 2 ? cap : b > 0.5 ? spots : stem,
  );
  for (const [x, z, size, lean] of [
    [-0.1, -0.08, 2.5, 0.06],
    [0.25, 0.1, 1.6, -0.24],
    [-0.26, 0.24, 1.15, 0.3],
  ] as const) {
    const one = build(parts);
    one.position.set(x, 0.27, z);
    one.rotation.set(0, x * 7, lean);
    one.scale.setScalar(size);
    g.add(one);
  }
  for (const [x, z, turn] of [
    [-0.36, 0.24, 0.6],
    [0.38, 0.2, -0.7],
    [0.36, -0.22, -0.5],
  ] as const)
    block(g, sprig, {
      color: elders.moss[1],
      at: [x, 0.1, z],
      size: [0.08, 0.24, 0.07],
      turn: [0.3, 0, turn],
    });
  return bake(g);
}

// ---------- The case for crystals ----------

const ROWS = [0.62, 1.18, 1.74];
const ACROSS = 4;
const placeOf = (i: number): Triple => [
  ((i % ACROSS) - (ACROSS - 1) / 2) * 0.39,
  ROWS[2 - Math.floor(i / ACROSS)]!,
  -0.34,
];
/** Three shelves of heartwood against a dark cloth, with a place for every kind. */
export function crystalCase(): readonly Part[] {
  const g = new Group();
  const [bark, body, rim] = elders.oak.bark;
  const box = (color: string, at: Triple, size: Triple, worn?: number, fade?: number) =>
    block(g, shapes.box, { color, at, size, worn, fade });
  box(body, [0, 0.27, -0.42], [1.8, 0.54, 0.6]);
  for (const s of [-1, 1]) {
    box(rim, [s * 0.44, 0.27, -0.11], [0.72, 0.36, 0.05]);
    block(g, shapes.ball, { color: blade.gold[0], at: [s * 0.16, 0.27, -0.07], size: [0.05, 0.05, 0.05] });
    box(bark, [s * 0.88, 1.36, -0.45], [0.11, 1.72, 0.52]);
  }
  box(palette.caseCloth[0], [0, 1.36, -0.68], [1.72, 1.66, 0.05], 0, 0.1);
  box(bark, [0, 0.55, -0.41], [1.88, 0.1, 0.64]);
  for (const y of ROWS.slice(1)) box(rim, [0, y - 0.05, -0.45], [1.68, 0.06, 0.44]);
  box(bark, [0, 2.24, -0.43], [1.94, 0.13, 0.64]);
  block(g, shapes.cylinder, {
    color: body,
    at: [0, 2.3, -0.43],
    size: [0.5, 0.56, 0.3],
    turn: [Math.PI / 2, 0, 0],
  });
  block(g, shapes.ball, { color: heartWarm, at: [0, 2.4, -0.14], size: [0.17, 0.12, 0.03], fade: 0 });
  block(g, shapes.ball, { color: heartWhite, at: [0, 2.4, -0.12], size: [0.08, 0.06, 0.03], fade: 0 });
  // Small cushions, so that an empty place asks for something.
  for (let i = 0; i < MINERAL_IDS.length; i++) {
    const [x, y, z] = placeOf(i);
    block(g, shapes.cylinder, {
      color: palette.caseCloth[1],
      at: [x, y + 0.005, z],
      size: [0.15, 0.035, 0.13],
    });
  }
  return bake(g);
}
const CASE_CELLS = 9;
/** One crystal at its own place in the case. */
export function inCase(id: MineralId): readonly Part[] {
  const holder = new Group();
  const half = halfGeode(id);
  half.rotation.set(0.85, 0.15, 0);
  half.scale.setScalar(0.31);
  const [x, y, z] = placeOf(MINERAL_IDS.indexOf(id));
  half.position.set(x, y + 0.17, z);
  holder.add(half);
  return bake(holder).map(([shape, paint]) => [coarse(shape, CASE_CELLS), paint]);
}

// ---------- The gate of tusks ----------

/** Two tusks that meet high above whoever walks through, with a lantern. It goes from left to right. */
export function tuskArch(): readonly Part[] {
  const g = new Group();
  const [stoneDark, stoneMid, stoneLight] = palette.stone;
  for (const s of [-1, 1]) {
    block(g, shapes.cylinder, { color: stoneMid, at: [s * 1.06, 0.16, 0], size: [0.4, 0.32, 0.4] });
    block(g, shapes.cylinder, { color: stoneDark, at: [s * 1.06, 0.42, 0], size: [0.32, 0.3, 0.32] });
    block(g, shapes.lump, { color: stoneLight, at: [s * 1.4, 0.12, 0.3], size: [0.2, 0.16, 0.18] });
    block(g, shapes.lump, { color: stoneMid, at: [s * 0.84, 0.1, 0.36], size: [0.14, 0.12, 0.14] });
    g.add(
      mammothTusk(
        [
          [s * 1.06, 0.3, 0],
          [s * 1.3, 1.35, 0],
          [s * 1.1, 2.5, 0],
          [s * 0.56, 3.1, 0.02 * s],
          [s * -0.12, 3.24, 0.09 * s],
        ],
        0.19,
      ),
    );
    for (const [y, x] of [
      [0.66, 1.13],
      [0.82, 1.17],
    ] as const)
      block(g, shapes.cylinder, {
        color: curios.leather,
        at: [s * x, y, 0],
        size: [0.215, 0.1, 0.215],
        turn: [0, 0, -s * 0.2],
      });
    for (const [y, turn] of [
      [0.5, 0.5],
      [0.55, -0.2],
    ] as const)
      block(g, shapes.box, {
        color: curios.saddle,
        at: [s * 1.06, y, 0.21],
        size: [0.1, 0.44, 0.03],
        turn: [0.1, 0, turn * s],
      });
  }
  // Cord where they cross, and the lantern below it.
  for (const x of [-0.12, 0, 0.12])
    block(g, shapes.cylinder, {
      color: curios.leather,
      at: [x, 3.2, 0],
      size: [0.17, 0.09, 0.19],
      turn: [0, 0, Math.PI / 2],
    });
  block(g, shapes.cylinder, { color: curios.leather, at: [0, 2.96, 0], size: [0.03, 0.4, 0.03] });
  const gold = blade.gold;
  block(g, shapes.cone, { color: gold[1], at: [0, 2.78, 0], size: [0.24, 0.22, 0.24] });
  block(g, shapes.cylinder, { color: gold[1], at: [0, 2.3, 0], size: [0.19, 0.07, 0.19] });
  block(g, shapes.cylinder, { color: palette.lamp, at: [0, 2.5, 0], size: [0.15, 0.36, 0.15], fade: 0 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.785;
    block(g, shapes.cylinder, {
      color: gold[0],
      at: [Math.sin(a) * 0.17, 2.5, Math.cos(a) * 0.17],
      size: [0.02, 0.38, 0.02],
    });
  }
  return bake(g);
}
