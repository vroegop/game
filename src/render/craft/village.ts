import {
  type BufferAttribute,
  Color,
  type Material,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Matrix4,
  OctahedronGeometry,
  type MeshLambertMaterial,
  SkinnedMesh,
  AnimationMixer,
  BufferGeometry,
  Float32BufferAttribute,
  Vector3,
} from 'three';
import { ARCH_HALF, PAVED, VILLAGE_JETTY } from '../../core/home/villageLayout';
import { Rng } from '../../core/rng';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bake, coarse, loosePieces, type Part } from '../engine/geometry';
import type { Models } from '../engine/models';
import { palette } from '../palette';
import { paint } from '../engine/paint';
import { block, faceted, shapes, smooth } from './block';
import { lantern } from './lantern';
import { rosette, sprig } from './leaves';
import { sheet, type Point } from './sheet';

const { village, wood, woodEnd, post, binding, petals } = palette;
const TURN = Math.PI * 2;
const drum = new CylinderGeometry(1, 1, 1, 14);
/** For what there is a lot of. */
const gem = new OctahedronGeometry(1, 0);
/** Four flat sides that end in a point. */
const point = faceted(new ConeGeometry(0.72, 1, 4));
const whole = { at: [0, 0, 0], size: [1, 1, 1] } as const;

const made = (fill: (g: Group) => void): readonly Part[] => {
  const g = new Group();
  fill(g);
  return bake(g);
};

/** Paving in rings around the fountain. Every stone is a little different, and the edge is uneven. */
export const paving = () =>
  made((g) => {
    const rng = new Rng(12);
    const { paving: colors, kerb } = village;
    const ring = 0.86;
    for (let r = 2.5; r < PAVED; r += ring) {
      const n = Math.round((TURN * r) / 1.35);
      const isEdge = r + ring >= PAVED;
      const shift = rng.next();
      for (let i = 0; i < n; i++) {
        const a = ((i + shift) / n) * TURN;
        const wide = (TURN * r) / n - 0.09;
        block(g, shapes.box, {
          color: isEdge ? kerb : rng.pick(colors),
          at: [Math.sin(a) * r, isEdge ? 0.035 : 0.015 + rng.next() * 0.02, Math.cos(a) * r],
          size: [wide, 0.1, ring - 0.09],
          turn: [0, a, 0],
        });
      }
    }
  });
/** Loose flat stones for the roads. */
export const slab = () =>
  made((g) => {
    const shape = new CylinderGeometry(1, 1.08, 1, 6);
    for (const [x, z, r, color] of [
      [0, 0, 0.42, 0],
      [0.72, 0.3, 0.3, 1],
      [-0.6, 0.46, 0.33, 2],
    ] as const)
      block(g, shape, {
        color: village.paving[color],
        at: [x, 0.02, z],
        size: [r, 0.07, r * 0.82],
        turn: [0, x * 3, 0],
      });
  });

/** Two basins of stone. The view adds the water that moves. */
export const fountain = () =>
  made((g) => {
    const rng = new Rng(5);
    const { basin } = village;
    const sides = 12;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TURN;
      const at = (r: number, y: number) => [Math.sin(a) * r, y, Math.cos(a) * r] as const;
      block(g, shapes.box, {
        color: rng.pick(basin),
        at: at(1.92, 0.27),
        size: [1.03, 0.54, 0.34],
        turn: [0, a, 0],
      });
      block(g, shapes.box, { color: basin[2], at: at(1.94, 0.59), size: [1.12, 0.13, 0.5], turn: [0, a, 0] });
    }
    block(g, drum, { color: palette.homeSea.shallow, at: [0, 0.4, 0], size: [1.82, 0.05, 1.82] });
    block(g, drum, { color: basin[1], at: [0, 0.55, 0], size: [0.42, 0.9, 0.42] });
    block(g, new CylinderGeometry(1, 0.5, 1, 12), {
      color: basin[0],
      at: [0, 1.16, 0],
      size: [0.98, 0.36, 0.98],
    });
    block(g, drum, { color: palette.homeSea.shallow, at: [0, 1.32, 0], size: [0.85, 0.05, 0.85] });
    block(g, drum, { color: basin[1], at: [0, 1.5, 0], size: [0.24, 0.56, 0.24] });
    block(g, new CylinderGeometry(1, 0.6, 1, 10), {
      color: basin[2],
      at: [0, 1.8, 0],
      size: [0.42, 0.14, 0.42],
    });
  });
/** Where its water comes out, and how wide each basin is. */
export const FOUNTAIN = { top: 1.9, upper: [0.9, 1.34], lower: [1.7, 0.44], statue: 1.86 } as const;

export const LAMP_HEIGHT = 2.78;
/** The light of a street lamp hangs from an iron arm, towards the camera. */
export const lampPost = () =>
  made((g) => {
    const { iron, glass } = village;
    block(g, new CylinderGeometry(0.7, 1, 1, 8), { color: iron, at: [0, 0.16, 0], size: [0.2, 0.32, 0.2] });
    block(g, shapes.cylinder, { color: iron, at: [0, 1.35, 0], size: [0.065, 2.2, 0.065] });
    block(g, shapes.cylinder, { color: iron, at: [0, 2.44, 0], size: [0.17, 0.07, 0.17] });
    block(g, new CylinderGeometry(1, 0.72, 1, 6), {
      color: glass,
      fade: 0,
      at: [0, LAMP_HEIGHT, 0],
      size: [0.22, 0.52, 0.22],
    });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TURN + 0.5;
      block(g, shapes.box, {
        color: iron,
        at: [Math.sin(a) * 0.19, LAMP_HEIGHT, Math.cos(a) * 0.19],
        size: [0.04, 0.54, 0.04],
      });
    }
    block(g, shapes.cone, { color: iron, at: [0, 3.18, 0], size: [0.33, 0.3, 0.33] });
    block(g, shapes.ball, { color: palette.gold, at: [0, 3.36, 0], size: [0.07, 0.07, 0.07] });
    // A basket with flowers.
    block(g, shapes.box, { color: iron, at: [0.24, 2.1, 0], size: [0.46, 0.04, 0.04] });
    block(g, new CylinderGeometry(1, 0.55, 1, 7), {
      color: wood[1],
      at: [0.42, 1.8, 0],
      size: [0.2, 0.2, 0.2],
    });
    block(g, bush, { color: palette.leaves[0], at: [0.42, 1.93, 0], size: [0.22, 0.15, 0.22], fade: 0.25 });
    for (const [x, z] of [
      [0.33, 0.08],
      [0.5, 0.13],
      [0.46, -0.1],
    ] as const)
      bloom(g, petals[1], [x, 2.04, z], 0.1);
  });

export const bench = () =>
  made((g) => {
    for (const z of [-0.14, 0.1])
      block(g, shapes.box, {
        color: wood[z > 0 ? 2 : 0],
        ends: wood[2],
        at: [0, 0.47, z],
        size: [1.7, 0.08, 0.21],
      });
    block(g, shapes.box, {
      color: wood[0],
      at: [0, 0.82, -0.3],
      size: [1.7, 0.2, 0.07],
      turn: [-0.16, 0, 0],
    });
    for (const x of [-0.68, 0.68]) {
      block(g, shapes.box, { color: village.iron, at: [x, 0.22, 0], size: [0.09, 0.44, 0.44] });
      block(g, shapes.box, {
        color: village.iron,
        at: [x, 0.66, -0.27],
        size: [0.08, 0.5, 0.07],
        turn: [-0.16, 0, 0],
      });
    }
  });
/** A round table with stools and mugs, outside the tavern. */
export const table = () =>
  made((g) => {
    block(g, drum, { color: wood[2], ends: woodEnd, at: [0, 0.74, 0], size: [0.62, 0.09, 0.62] });
    block(g, shapes.cylinder, { color: post, at: [0, 0.36, 0], size: [0.1, 0.72, 0.1] });
    for (const [x, z] of [
      [-0.95, 0.3],
      [0.85, 0.55],
    ] as const) {
      block(g, shapes.cylinder, {
        color: wood[0],
        ends: woodEnd,
        at: [x, 0.42, z],
        size: [0.26, 0.08, 0.26],
      });
      block(g, shapes.cylinder, { color: post, at: [x, 0.2, z], size: [0.08, 0.4, 0.08] });
    }
    for (const [x, z] of [
      [-0.24, 0.1],
      [0.22, 0.22],
    ] as const) {
      block(g, shapes.cylinder, { color: palette.crops.wheat[0], at: [x, 0.88, z], size: [0.09, 0.2, 0.09] });
      block(g, shapes.cylinder, { color: palette.white, at: [x, 1, z], size: [0.1, 0.06, 0.1] });
    }
    block(g, shapes.box, { color: village.glass, fade: 0, at: [0.06, 0.88, -0.24], size: [0.13, 0.2, 0.13] });
    block(g, shapes.box, { color: village.iron, at: [0.06, 1, -0.24], size: [0.18, 0.05, 0.18] });
  });

const bush = smooth(new IcosahedronGeometry(1, 0));
const heart = new ConeGeometry(1, 1, 4, 1, true);
/** One flower that leans to the camera. */
function bloom(g: Group, color: string, at: readonly [number, number, number], size: number): void {
  const [x, y, z] = at;
  const turn = [0.35, x * 7 + z * 5, 0] as const;
  block(g, rosette, { color, at, size: [size, size, size], turn, fade: 0 });
  const middle = color === petals[2] ? palette.flowerHeartOnYellow : palette.flowerHeart;
  const small = size * 0.32;
  block(g, heart, {
    color: middle,
    at: [x, y + small * 0.7, z],
    size: [small, small * 1.2, small],
    turn,
    fade: 0,
  });
}
/** Leaves with flowers on top of them. */
function blooms(g: Group, rng: Rng, spots: readonly (readonly [x: number, y: number, z: number])[]): void {
  for (const [x, y, z] of spots) {
    block(g, bush, {
      color: rng.pick(palette.leaves),
      at: [x, y, z],
      size: [0.2, 0.17, 0.2],
      turn: [0, rng.next() * 3, 0],
      fade: 0.25,
    });
    for (const side of [-1, 1])
      bloom(
        g,
        rng.pick(petals),
        [x + side * rng.range(0.04, 0.12), y + 0.14, z + 0.05 + side * rng.range(-0.02, 0.09)],
        0.115,
      );
  }
}
export const flowerBox = () =>
  made((g) => {
    block(g, shapes.box, { color: wood[1], at: [0, 0.22, 0], size: [1.4, 0.36, 0.46] });
    block(g, shapes.box, { color: wood[2], at: [0, 0.4, 0], size: [1.5, 0.07, 0.56] });
    blooms(
      g,
      new Rng(3),
      Array.from({ length: 6 }, (_, i) => [-0.56 + i * 0.225, 0.5, i % 2 ? 0.08 : -0.08] as const),
    );
  });
/** A round bed with stones around it. */
export const flowerBed = () =>
  made((g) => {
    const rng = new Rng(9);
    block(g, drum, { color: palette.soil.tilled[0], at: [0, 0.06, 0], size: [0.95, 0.12, 0.95] });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TURN;
      block(g, shapes.lump, {
        color: rng.pick(palette.stone),
        at: [Math.sin(a), 0.07, Math.cos(a)],
        size: [0.24, 0.19, 0.2],
        turn: [0, a, 0],
      });
    }
    blooms(
      g,
      rng,
      Array.from({ length: 8 }, (_, i) => {
        const r = i ? 0.6 : 0;
        return [Math.sin(i * 0.9) * r, i ? 0.26 : 0.36, Math.cos(i * 0.9) * r] as const;
      }),
    );
  });
/** Two paces of a low, white fence. */
export const fence = () =>
  made((g) => {
    const color = palette.white;
    for (const y of [0.3, 0.62])
      block(g, shapes.box, { color: woodEnd, at: [0, y, -0.04], size: [2, 0.08, 0.05] });
    for (let i = 0; i < 5; i++) {
      const x = -0.8 + i * 0.4;
      block(g, shapes.box, { color: palette.styles.oak.plaster, at: [x, 0.42, 0], size: [0.15, 0.84, 0.05] });
      block(g, point, {
        color,
        at: [x, 0.89, 0],
        size: [0.14, 0.12, 0.04],
        turn: [0, 0, 0],
      });
    }
  });
/** A line between two posts, with washing on it. */
export const laundry = () =>
  made((g) => {
    for (const x of [-1.7, 1.7]) {
      block(g, shapes.cylinder, { color: post, at: [x, 0.95, 0], size: [0.07, 1.9, 0.07] });
      block(g, shapes.box, { color: post, at: [x, 1.8, 0], size: [0.08, 0.08, 0.6] });
    }
    block(g, shapes.box, { color: binding, at: [0, 1.74, 0], size: [3.4, 0.025, 0.025] });
    village.laundry.forEach((color, i) => {
      const x = -1.05 + i * 1.02;
      const cloth = Array.from({ length: 4 }, (_, row): Point[] =>
        [-0.38, 0, 0.38].map(
          (dx, k) => [x + dx, 1.74 - row * 0.3, Math.sin(row * 1.1 + k + i) * 0.07 * row] as const,
        ),
      );
      block(g, sheet(cloth, { twoSided: true }), { color, ...whole });
    });
  });
export const beehive = () =>
  made((g) => {
    const { hive } = village;
    for (const [x, z] of [
      [-0.2, -0.2],
      [0.2, -0.2],
      [-0.2, 0.2],
      [0.2, 0.2],
    ] as const)
      block(g, shapes.box, { color: post, at: [x, 0.15, z], size: [0.07, 0.3, 0.07] });
    block(g, shapes.box, { color: wood[0], at: [0, 0.32, 0], size: [0.66, 0.07, 0.66] });
    [0.32, 0.34, 0.3, 0.22, 0.1].forEach((r, i) =>
      block(g, drum, { color: hive[i % 2]!, at: [0, 0.43 + i * 0.15, 0], size: [r, 0.16, r] }),
    );
    block(g, shapes.box, { color: palette.dark, at: [0, 0.45, 0.32], size: [0.12, 0.08, 0.04] });
  });

/** A stall with flowers, once the village has grown. */
export const flowerStall = () =>
  made((g) => {
    const { awning } = village;
    for (const x of [-1.2, 1.2]) {
      block(g, shapes.cylinder, { color: post, at: [x, 1.25, -0.5], size: [0.06, 2.5, 0.06] });
      block(g, shapes.cylinder, { color: post, at: [x, 1.05, 0.55], size: [0.06, 2.1, 0.06] });
    }
    for (let i = 0; i < 6; i++) {
      const [left, right] = [-1.4 + (i / 6) * 2.8, -1.4 + ((i + 1) / 6) * 2.8];
      const rows: Point[][] = [
        [-0.6, 2.55],
        [0.1, 2.42],
        [0.72, 2.1],
        [0.76, 1.88],
      ].map(([z, y]) => [
        [left, y!, z!],
        [right, y!, z!],
      ]);
      block(g, sheet(rows, { twoSided: true }), { color: awning[i % 2]!, ...whole });
    }
    const rng = new Rng(21);
    // Steps with rows of pots.
    for (const [y, z] of [
      [0.75, -0.2],
      [0.42, 0.25],
      [0.12, 0.7],
    ] as const) {
      block(g, shapes.box, { color: wood[1], at: [0, y - 0.05, z], size: [2.3, 0.1, 0.42] });
      block(g, shapes.box, { color: wood[0], at: [0, y / 2, z - 0.05], size: [2.2, y, 0.2] });
      const spots = Array.from({ length: 6 }, (_, i) => -0.95 + i * 0.38);
      for (const x of spots)
        block(g, new CylinderGeometry(1, 0.7, 1, 6), {
          color: palette.styles.timber.roof[0],
          at: [x, y + 0.1, z],
          size: [0.13, 0.2, 0.13],
        });
      blooms(
        g,
        rng,
        spots.map((x) => [x, y + 0.28, z] as const),
      );
    }
  });

/** The gate of the village, with its sign and two lanterns. People walk through it. */
export const arch = (models: Models) =>
  made((g) => {
    const { glass, iron } = village;
    for (const side of [-1, 1]) {
      const x = side * ARCH_HALF;
      block(g, shapes.box, { color: palette.stone[0], at: [x, 0.3, 0], size: [0.66, 0.6, 0.66] });
      block(g, shapes.box, { color: palette.stone[2], at: [x, 0.63, 0], size: [0.76, 0.12, 0.76] });
      block(g, shapes.box, { color: post, at: [x, 2.3, 0], size: [0.3, 3.4, 0.3] });
      block(g, shapes.box, {
        color: wood[1],
        at: [side * (ARCH_HALF - 0.45), 3.35, 0],
        size: [0.16, 1.2, 0.2],
        turn: [0, 0, side * 0.8],
      });
      block(g, shapes.box, {
        color: iron,
        at: [side * (ARCH_HALF + 0.42), 3.24, 0],
        size: [0.6, 0.06, 0.06],
      });
      g.add(lantern(models, [side * (ARCH_HALF + 0.62), 3.22, 0], 0.6));
    }
    block(g, shapes.box, {
      color: wood[0],
      ends: woodEnd,
      at: [0, 3.95, 0],
      size: [ARCH_HALF * 2 + 1, 0.3, 0.36],
    });
    // Flowers grow over the beam.
    const rng = new Rng(8);
    for (let i = 0; i < 13; i++) {
      const x = -ARCH_HALF - 0.3 + (i / 12) * (ARCH_HALF * 2 + 0.6);
      if (Math.abs(x) < 1.35) continue;
      const at = [x, 4.12 + rng.next() * 0.08, 0.1] as const;
      block(g, bush, { color: rng.pick(palette.leaves), at, size: [0.36, 0.24, 0.34], fade: 0.25 });
      bloom(g, rng.pick(petals), [x, 4.3, 0.24], 0.15);
    }
    // The sign leans back, so people read it from far. It shows a lantern above waves.
    const sign = new Group();
    const face = 0.1;
    block(sign, shapes.box, { color: post, at: [0, 0, 0], size: [2.7, 1.42, 0.14] });
    block(sign, shapes.box, { color: palette.homeSea.deep, at: [0, 0, 0.05], size: [2.46, 1.18, 0.1] });
    for (const [y, width, color] of [
      [-0.5, 2.46, palette.homeSea.foam],
      [-0.3, 2.46, palette.homeSea.shallow],
    ] as const)
      for (let i = 0; i < 6; i++)
        block(sign, shapes.cylinder, {
          color,
          at: [((i + 0.5) / 6 - 0.5) * width + (y < -0.4 ? 0.1 : -0.1), y - 0.02, face],
          size: [0.2, 0.05 + (y < -0.4 ? 0.02 : 0), 0.13],
          turn: [Math.PI / 2, 0, 0],
        });
    block(sign, shapes.box, { color: glass, fade: 0, at: [0, 0.16, face], size: [0.34, 0.46, 0.1] });
    block(sign, shapes.box, { color: iron, at: [0, 0.43, face], size: [0.5, 0.09, 0.14] });
    block(sign, shapes.box, { color: iron, at: [0, -0.1, face], size: [0.46, 0.09, 0.14] });
    block(sign, shapes.box, { color: iron, at: [0, 0.16, face + 0.04], size: [0.05, 0.46, 0.06] });
    for (const x of [-0.8, 0.8])
      block(sign, gem, { color: palette.gold, at: [x, 0.22, face], size: [0.17, 0.2, 0.05] });
    sign.position.set(0, 4.72, 0.12);
    sign.rotation.x = -0.45;
    g.add(sign);
  });

/** Flowers and tall grass that grew by themselves, along walls and roads. */
export const wildflowers = () =>
  made((g) => {
    const rng = new Rng(17);
    for (let i = 0; i < 5; i++) {
      const [a, r] = [i * 1.9, i ? 0.42 : 0];
      const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
      const high = rng.range(0.36, 0.5);
      block(g, sprig, {
        color: rng.pick(palette.leaves),
        at: [x, 0, z],
        size: [0.075, high, 0.075],
        turn: [rng.range(-0.25, 0.25), a, rng.range(-0.25, 0.25)],
        fade: 0.3,
      });
      bloom(g, rng.pick(petals), [x, high, z + 0.03], 0.13);
    }
  });
export const anvil = () =>
  made((g) => {
    const { iron } = village;
    block(g, new CylinderGeometry(0.92, 1, 1, 9), {
      color: wood[1],
      ends: woodEnd,
      at: [0, 0.27, 0],
      size: [0.36, 0.54, 0.36],
    });
    block(g, shapes.box, { color: iron, at: [0, 0.62, 0], size: [0.36, 0.18, 0.26] });
    block(g, shapes.box, { color: palette.stone[0], at: [0.02, 0.8, 0], size: [0.74, 0.2, 0.34] });
    block(g, new ConeGeometry(1, 1, 6), {
      color: palette.stone[0],
      at: [-0.54, 0.82, 0],
      size: [0.13, 0.4, 0.15],
      turn: [0, 0, Math.PI / 2],
    });
  });
export const wheelbarrow = () =>
  made((g) => {
    block(g, new CylinderGeometry(1, 0.72, 1, 4), {
      color: wood[2],
      at: [0, 0.55, 0],
      size: [0.62, 0.42, 0.78],
      turn: [0, Math.PI / 4, 0],
    });
    block(g, new CylinderGeometry(1, 0.9, 1, 4), {
      color: palette.soil.tilled[0],
      at: [0, 0.74, 0],
      size: [0.54, 0.08, 0.68],
      turn: [0, Math.PI / 4, 0],
    });
    block(g, drum, {
      color: village.iron,
      at: [0, 0.24, 0.72],
      size: [0.24, 0.1, 0.24],
      turn: [0, 0, Math.PI / 2],
    });
    for (const x of [-0.3, 0.3]) {
      block(g, shapes.box, {
        color: post,
        at: [x, 0.42, -0.2],
        size: [0.07, 0.07, 1.9],
        turn: [-0.12, 0, 0],
      });
      block(g, shapes.box, { color: post, at: [x, 0.2, -0.5], size: [0.08, 0.4, 0.08] });
    }
    blooms(g, new Rng(4), [
      [-0.16, 0.86, 0.1],
      [0.18, 0.86, -0.12],
      [0.02, 0.86, 0.3],
    ]);
  });

export const signpost = () =>
  made((g) => {
    block(g, shapes.box, { color: post, at: [0, 1.1, 0], size: [0.17, 2.2, 0.17] });
    block(g, point, {
      color: post,
      at: [0, 2.28, 0],
      size: [0.17, 0.18, 0.17],
      turn: [0, Math.PI / 4, 0],
    });
    const board = (y: number, side: number, turn: number, color: string) => {
      const arm = new Group();
      block(arm, shapes.box, { color, at: [side * 0.5, 0, 0.1], size: [1, 0.3, 0.08] });
      block(arm, point, {
        color,
        at: [side * 1.1, 0, 0.1],
        size: [0.21, 0.24, 0.057],
        turn: [0, 0, -side * (Math.PI / 2)],
      });
      for (const x of [0.3, 0.5, 0.7])
        block(arm, shapes.box, { color: post, at: [side * x, 0, 0.145], size: [0.12, 0.05, 0.02] });
      arm.position.y = y;
      arm.rotation.y = turn;
      g.add(arm);
    };
    board(1.85, 1, -0.25, wood[2]);
    board(1.45, -1, 0.3, woodEnd);
  });

/** The planks run towards +z from the beach, and slope up at first. */
export const jetty = (models: Models) =>
  made((g) => {
    const { length, half, height } = VILLAGE_JETTY;
    const plank = 0.5;
    for (let i = 0; i * plank < length; i++) {
      const along = (i + 0.5) * plank;
      block(g, shapes.box, {
        color: wood[(i * 7) % 3]!,
        at: [((i * 5) % 3) * 0.03 - 0.03, height * Math.min(1, along / 2.5) - 0.06, along],
        size: [half * 2 + 0.14, 0.11, plank - 0.05],
      });
    }
    for (let along = 2; along <= length; along += 2.7)
      for (const side of [-1, 1]) {
        const tall = along > length - 2 || along < 3;
        const top = tall ? 1.3 : 0.75;
        block(g, shapes.cylinder, {
          color: post,
          ends: woodEnd,
          at: [side * (half + 0.12), top / 2 - 0.75, along],
          size: [0.15, top + 1.5, 0.15],
        });
        block(g, shapes.cylinder, {
          color: binding,
          at: [side * (half + 0.12), top - 0.25, along],
          size: [0.17, 0.12, 0.17],
          worn: 0,
        });
      }
    // A lantern at the end.
    const [x, z] = [half - 0.05, length - 0.3];
    block(g, shapes.cylinder, { color: post, at: [x, 1.55, z], size: [0.07, 2.5, 0.07] });
    block(g, shapes.box, { color: post, at: [x - 0.18, 2.74, z], size: [0.56, 0.08, 0.08] });
    g.add(lantern(models, [x - 0.36, 2.72, z], 0.5));
  });

// ---------- Between the lamps ----------

/** From lamp to lamp: a line that hangs through, with flags or with small lights. */
export function garland(from: Vector3, to: Vector3, lights: boolean): Group {
  const g = new Group();
  const length = from.distanceTo(to);
  const n = Math.max(6, Math.round(length / 0.62));
  const sag = length * 0.07;
  const at = (k: number) => {
    const p = from.clone().lerp(to, k);
    p.y -= sag * 4 * k * (1 - k);
    return p;
  };
  const heading = Math.atan2(to.x - from.x, to.z - from.z);
  for (let i = 0; i < n; i++) {
    const [a, b] = [at(i / n), at((i + 1) / n)];
    const middle = a.clone().add(b).multiplyScalar(0.5);
    const tilt = Math.atan2(b.y - a.y, length / n);
    const line = block(g, shapes.box, {
      color: lights ? village.iron : binding,
      at: middle.toArray(),
      size: [0.025, 0.025, length / n + 0.03],
    });
    line.rotation.set(-tilt, heading, 0, 'YXZ');
    if (!i) continue;
    if (lights)
      block(g, shapes.ball, {
        color: village.glass,
        fade: 0,
        at: [a.x, a.y - 0.09, a.z],
        size: [0.1, 0.12, 0.1],
      });
    else {
      const flag = block(g, point, {
        color: village.bunting[i % village.bunting.length]!,
        at: [a.x, a.y - 0.19, a.z],
        size: [0.24, 0.36, 0.03],
      });
      flag.rotation.set(Math.PI, heading + Math.PI / 2, 0, 'YXZ');
    }
  }
  return g;
}

// ---------- Alive ----------

export function hen(kind: number): Group {
  const g = new Group();
  const color = village.hen[kind % village.hen.length]!;
  const [light] = village.hen;
  block(g, shapes.ball, { color, at: [0, 0.3, 0], size: [0.2, 0.19, 0.27], turn: [0.15, 0, 0] });
  block(g, shapes.cone, { color, at: [0, 0.45, -0.27], size: [0.11, 0.26, 0.11], turn: [-0.7, 0, 0] });
  block(g, shapes.ball, { color: kind % 3 ? light : color, at: [0, 0.54, 0.2], size: [0.11, 0.13, 0.11] });
  block(g, shapes.cone, {
    color: village.beak,
    at: [0, 0.53, 0.33],
    size: [0.04, 0.1, 0.04],
    turn: [Math.PI / 2, 0, 0],
  });
  block(g, shapes.box, { color: village.comb, at: [0, 0.68, 0.19], size: [0.035, 0.1, 0.13] });
  for (const x of [-0.07, 0.07])
    block(g, shapes.box, { color: village.beak, at: [x, 0.07, 0.02], size: [0.03, 0.16, 0.03] });
  return g;
}

/** It stands high above the square, so it needs less detail than the player. */
const STATUE_CELLS = 26;
/** The player in gold, cheering. A body on a skeleton cannot stand in a batch, so its pose is made solid. */
export function statue(models: Models): readonly Part[] {
  const figure = models.character('barbarian');
  const mixer = new AnimationMixer(figure);
  mixer.clipAction(models.clip('cheer')).play();
  mixer.setTime(0.55);
  figure.updateMatrixWorld(true);
  const g = new Group();
  const colors = village.statue.map((c) => new Color(c));
  figure.traverse((node) => {
    if (!(node instanceof SkinnedMesh)) return;
    const { index, attributes } = node.geometry as BufferGeometry;
    const { count } = attributes.position!;
    const [position, corner] = [new Float32Array(count * 3), new Vector3()];
    const toWorld = new Matrix4().copy(node.matrixWorld);
    for (let i = 0; i < count; i++) {
      node.getVertexPosition(i, corner);
      corner.applyMatrix4(toWorld).toArray(position, i * 3);
    }
    const shape = new BufferGeometry();
    shape.setAttribute('position', new Float32BufferAttribute(position, 3));
    shape.setIndex(index);
    shape.computeVertexNormals();
    const tints = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colors[position[i * 3 + 1]! < 0.6 ? 1 : 0]!.toArray(tints, i * 3);
    shape.setAttribute('color', new Float32BufferAttribute(tints, 3));
    const solid = block(g, shapes.box, { color: palette.gold, ...whole });
    solid.geometry = coarse(shape, STATUE_CELLS);
  });
  const { basin } = village;
  g.children.forEach((part) => {
    part.scale.setScalar(0.62);
    part.position.y = FOUNTAIN.statue + 0.18;
  });
  block(g, new CylinderGeometry(0.85, 1, 1, 8), {
    color: basin[1],
    at: [0, FOUNTAIN.statue + 0.08, 0],
    size: [0.44, 0.22, 0.44],
  });
  return bake(g);
}

// ---------- Light in the windows ----------

/** Glass in the picture of the hexagon kit: this place in it is not used by any model of the village. */
const GLASS = { u: 0.06, v: 0.62 } as const;
export interface Glow {
  value: Color;
}
/** Paint that shines where it is glass. */
export function glowingPaint(light: Glow): MeshLambertMaterial {
  const material = paint.clone();
  const glass = { value: new Color(village.glass) };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uLight: light, uGlass: glass });
    shader.fragmentShader =
      'uniform vec3 uLight, uGlass;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        'totalEmissiveRadiance += uLight * step(distance(vColor.rgb, uGlass), .02);',
      );
  };
  material.customProgramCacheKey = () => 'villagePaint';
  return material;
}
/** The material of the houses, with glass that lights up in the evening. */
export function glowingHouses(source: MeshLambertMaterial, light: Glow): MeshLambertMaterial {
  const material = source.clone();
  const [day] = [{ value: new Color(palette.window.day) }];
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uLight: light, uDay: day });
    shader.fragmentShader =
      'uniform vec3 uLight, uDay;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          float glass = step(distance(vMapUv, vec2(${GLASS.u}, ${GLASS.v})), .02);
          diffuseColor.rgb = mix(diffuseColor.rgb, uDay, glass);`,
        )
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += uLight * glass;');
  };
  material.customProgramCacheKey = () => 'villageHouses';
  return material;
}
/** Panes are the light grey part of a window, inside its wooden frame. They become glass. */
export function glaze(parts: readonly Part[]): readonly Part[] {
  const cell = (uv: BufferAttribute, i: number) =>
    Math.floor(uv.getX(i) * 8) + Math.floor(uv.getY(i) * 4) * 8;
  const [FRAME, PANE] = [6, 14];
  const byMaterial = new Map<Material, BufferGeometry[]>();
  for (const { part } of loosePieces(parts)) {
    const [geometry, material] = part;
    const uv = geometry.getAttribute('uv') as BufferAttribute;
    const cells = Array.from({ length: uv.count }, (_, i) => cell(uv, i));
    if (cells.includes(FRAME)) cells.forEach((at, i) => at === PANE && uv.setXY(i, GLASS.u, GLASS.v));
    byMaterial.set(material, [...(byMaterial.get(material) ?? []), geometry]);
  }
  return [...byMaterial].map(([material, list]) => [mergeGeometries(list), material] as const);
}
