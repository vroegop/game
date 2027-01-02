import { CylinderGeometry, Group, IcosahedronGeometry } from 'three';
import { FORGE_SPOTS } from '../../core/data';
import { bake, type Part } from '../engine/geometry';
import type { Models } from '../engine/models';
import { Rng } from '../../core/rng';
import { palette } from '../palette';
import { block, repaint, shapes, type Triple } from './block';

/** How high the top of the anvil is, and the coals beside it. */
export const ANVIL_TOP = 0.93;
export const COALS_TOP = 0.62;
/** The bed of coals: how wide and how long. */
const COALS = { wide: 0.5, long: 0.72 } as const;
const ANVIL_SIZE = 0.86;
const FLOOR = 0.1;

const lump = new IcosahedronGeometry(1, 0);
const disc = new CylinderGeometry(1, 1, 1, 16);
const { metal: RIGHT, fire: LEFT } = FORGE_SPOTS;

/**
 * An anvil with its own coal fire, on one floor of stone. Every upgrade adds a part of the metal that it took:
 * copper on the hearth, a tub of water, bellows with a rack for tools, and steel all around.
 */
export function smithy(models: Models, level = 0): readonly Part[] {
  const g = new Group();
  const { wood, post, blade } = palette;
  const [iron, darkIron] = blade.iron;
  // ---------- The floor ----------
  paving(g);
  // ---------- The hearth: rough stones around the coals ----------
  hearth(g);
  const glow = embers();
  glow.position.set(LEFT, COALS_TOP, 0);
  g.add(glow);
  // ---------- The anvil on its block ----------
  block(g, shapes.cylinder, {
    color: post,
    ends: wood[1],
    at: [RIGHT, FLOOR + 0.07, 0],
    size: [0.36, 0.16, 0.36],
  });
  // The best one is made of steel itself.
  const plain = models.make('anvil', ANVIL_SIZE);
  const anvil = level > 3 ? repaint(plain, blade.steel[1]) : plain;
  // Its horn points to the front, and the flat part lies in the middle.
  anvil.rotation.y = Math.PI / 2;
  anvil.position.set(RIGHT, ANVIL_TOP - 0.8 * ANVIL_SIZE, -0.08);
  g.add(anvil);

  if (level > 0) {
    const [light, dark] = blade.copper;
    const { wide, long } = COALS;
    for (const side of [-1, 1]) {
      block(g, shapes.box, {
        color: light,
        at: [LEFT + side * (wide / 2 + 0.07), 0.66, 0],
        size: [0.09, 0.08, long + 0.24],
      });
      block(g, shapes.box, {
        color: dark,
        at: [LEFT, 0.655, side * (long / 2 + 0.07)],
        size: [wide + 0.1, 0.07, 0.09],
      });
    }
  }
  if (level > 1) tub(g);
  if (level > 2) {
    bellows(g);
    tools(g, models);
    // A hoop of iron around the block.
    block(g, disc, { color: iron, ends: darkIron, at: [RIGHT, 0.2, 0], size: [0.385, 0.06, 0.385] });
  }
  if (level > 3) {
    const [light, dark] = blade.steel;
    const { wide, long } = COALS;
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        block(g, shapes.box, {
          color: light,
          at: [LEFT + x * (wide / 2 + 0.07), 0.665, z * (long / 2 + 0.07)],
          size: [0.17, 0.11, 0.17],
        });
        block(g, shapes.box, {
          color: dark,
          at: [LEFT + x * (wide / 2 + 0.13), 0.38, z * (long / 2 + 0.13)],
          size: [0.13, 0.56, 0.13],
        });
      }
  }
  return bake(g);
}

/** Two rows of stones, each a bit different, with the coals in the middle. */
function hearth(g: Group): void {
  const { stone, coals } = palette;
  const rng = new Rng(41);
  const { wide, long } = COALS;
  // What is between the stones.
  block(g, shapes.box, { color: coals.dark, at: [LEFT, 0.33, 0], size: [wide + 0.16, 0.5, long + 0.16] });
  const rows: readonly [y: number, high: number, grow: number][] = [
    [0.24, 0.28, 0.03],
    [0.51, 0.26, 0],
  ];
  rows.forEach(([y, high, grow], row) => {
    const side = (at: Triple, size: Triple) =>
      block(g, shapes.box, {
        color: rng.pick(stone),
        at,
        size: [size[0], size[1] * rng.range(0.94, 1.06), size[2]],
        turn: [0, rng.range(-0.05, 0.05), 0],
        worn: 0.045,
      });
    for (const k of [-1, 1]) {
      // Long sides have three stones above two, as a mason lays them.
      const n = row ? 3 : 2;
      const each = (long + 0.3) / n;
      for (let i = 0; i < n; i++)
        side([LEFT + k * (wide / 2 + 0.08 + grow), y, (i - (n - 1) / 2) * each], [0.2, high, each * 0.96]);
      side([LEFT, y, k * (long / 2 + 0.09 + grow)], [wide + 0.02, high, 0.2]);
    }
  });
  // The dark coals. `ForgeView` makes those that glow light up.
  for (let i = 0; i < 16; i++) {
    const [x, z] = [((i % 4) - 1.5) / 4, (Math.floor(i / 4) - 1.5) / 4];
    const size = rng.range(0.075, 0.1);
    block(g, lump, {
      color: i % 3 ? coals.dark : coals.ash,
      at: [
        LEFT + x * wide + rng.range(-0.03, 0.03),
        COALS_TOP - 0.05 + rng.range(-0.02, 0.02),
        z * long + rng.range(-0.03, 0.03),
      ],
      size: [size, size * 0.75, size],
      turn: [rng.next() * 3, rng.next() * 3, 0],
    });
  }
}
/** The coals that glow, between the dark ones. They lie around the middle of the fire, from 0 up. */
export function embers(): Group {
  const g = new Group();
  const rng = new Rng(17);
  const { wide, long } = COALS;
  block(g, shapes.box, {
    color: palette.embers[1],
    at: [0, -0.05, 0],
    size: [wide * 0.98, 0.04, long * 0.98],
    worn: 0,
    fade: 0,
  });
  for (let i = 0; i < 15; i++) {
    const [x, z] = [(i % 3) - 1, Math.floor(i / 3) - 2];
    const size = rng.range(0.055, 0.085);
    block(g, lump, {
      color: rng.pick(palette.embers),
      at: [
        x * wide * 0.3 + rng.range(-0.05, 0.05),
        rng.range(-0.02, 0.02),
        z * long * 0.2 + rng.range(-0.04, 0.04),
      ],
      size: [size, size * 0.8, size],
      turn: [rng.next() * 3, rng.next() * 3, 0],
      fade: 0,
    });
  }
  return g;
}

/** Water to cool what was forged, in front of the hearth. */
function tub(g: Group): void {
  const { post, woodEnd, water } = palette;
  const { brass } = palette.parts;
  const [x, z] = [LEFT - 0.2, 0.71];
  block(g, disc, { color: post, ends: woodEnd, at: [x, 0.32, z], size: [0.22, 0.46, 0.22] });
  for (const y of [0.2, 0.45]) block(g, disc, { color: brass, at: [x, y, z], size: [0.25, 0.07, 0.25] });
  block(g, disc, { color: water[2], at: [x, 0.54, z], size: [0.18, 0.04, 0.18], worn: 0, fade: 0 });
}
/** Leather between two boards, with its iron mouth in the hearth. */
function bellows(g: Group): void {
  const { wood, coals, blade } = palette;
  const b = new Group();
  for (const [y, lean] of [
    [0.1, 0],
    [0.3, 0.3],
  ] as const)
    block(b, shapes.box, { color: wood[0], at: [0, y, -0.06], size: [0.36, 0.055, 0.5], turn: [lean, 0, 0] });
  for (const [y, size] of [
    [0.16, 0.3],
    [0.23, 0.26],
  ] as const)
    block(b, shapes.box, {
      color: coals.bellows,
      at: [0, y, -0.08],
      size: [size, 0.06, size + 0.1],
      worn: 0.028,
    });
  block(b, shapes.cylinder, {
    color: blade.iron[1],
    at: [0, 0.15, 0.26],
    size: [0.055, 0.28, 0.055],
    turn: [Math.PI / 2, 0, 0],
  });
  // The handle.
  block(b, shapes.cylinder, {
    color: wood[2],
    at: [0, 0.43, -0.36],
    size: [0.035, 0.24, 0.035],
    turn: [0, 0, Math.PI / 2],
  });
  b.position.set(LEFT - 0.1, 0.12, -0.86);
  g.add(b);
}
/** A keg with the spare hammer and tongs, in the corner before the anvil. */
function tools(g: Group, models: Models): void {
  const { wood, blade, coals } = palette;
  const [x, z] = [0.7, 0.76];
  block(g, shapes.cylinder, { color: wood[2], ends: coals.dark, at: [x, 0.25, z], size: [0.17, 0.32, 0.17] });
  block(g, disc, { color: blade.iron[1], at: [x, 0.33, z], size: [0.18, 0.05, 0.18] });
  const tongs = models.make('tongs', 0.5);
  tongs.position.set(x - 0.05, 0.56, z);
  tongs.rotation.set(Math.PI, 0.5, 0.16);
  g.add(tongs);
  block(g, shapes.box, {
    color: wood[0],
    at: [x + 0.08, 0.5, z],
    size: [0.05, 0.36, 0.05],
    turn: [0, 0, -0.2],
  });
  block(g, shapes.box, {
    color: blade.iron[0],
    at: [x + 0.115, 0.68, z],
    size: [0.22, 0.12, 0.12],
    turn: [0, 0, -0.2],
  });
}
/** Flat stones with seams between them. The earth shows at the sides, so it looks laid and not poured. */
function paving(g: Group): void {
  const { stone } = palette;
  const rng = new Rng(8);
  block(g, shapes.box, { color: palette.coals.ash, at: [0, 0.035, 0], size: [1.74, 0.06, 1.74], worn: 0 });
  const rows = [0.66, 0.56, 0.6];
  let z = -0.93;
  for (const long of rows) {
    const cut = rng.range(0.34, 0.66);
    let x = -0.93;
    for (const wide of [1.86 * cut, 1.86 * (1 - cut)]) {
      block(g, shapes.box, {
        color: rng.pick(stone),
        at: [x + wide / 2, FLOOR / 2 + rng.range(0, 0.012), z + long / 2],
        size: [wide - 0.03, FLOOR, long - 0.03],
        worn: 0.03,
      });
      x += wide;
    }
    z += long;
  }
}
