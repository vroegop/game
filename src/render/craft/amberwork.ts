import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  LatheGeometry,
  type Material,
  Mesh,
  Vector2,
  Vector3,
  type BufferGeometry,
} from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Rect } from '../../core/dungeon/plan';
import { Rng } from '../../core/rng';
import { bake, type Part } from '../engine/geometry';
import type { Models } from '../engine/models';
import { paint } from '../engine/paint';
import { palette } from '../palette';
import { block, faceted, shapes, smooth, type Triple } from './block';
import { shaded, Shape, sign, target, targetSign } from './cellar';
import { ashlar, bookSign, glass } from './chapelwork';
import type { HallThing } from './halls';
import { between, sweep } from './sweep';

// What the Amber Vaults are made of: honeycombs, gold, shelves full of treasure, and lenses.

export type AmberThing =
  | ('postHigh' | 'vitrine' | 'drawers' | 'rail' | 'heap' | 'giantBeetle' | 'amberFrame' | 'sunHole')
  | ('campfire' | 'bedroll' | 'seat' | 'flask' | 'rafter' | 'statue');
export type LensThing =
  'lensFoot' | 'lensHead' | 'lensGlass' | 'pointer' | 'lock' | 'lockGem' | 'sunstone' | 'fossil';

const WIDE = 4;
const HIGH = 4;
const { stone, floor, cloth } = palette.halls.amber;
const {
  honey,
  gold,
  wood,
  pale,
  ink,
  beetle: shell,
  jewels,
  books,
  vases,
  blanket,
  mirror,
} = palette.amberVaults;
/** Light goes through the halls at this height. */
export const BEAM_HIGH = 1.36;

const box = (g: Group, color: string, at: Triple, size: Triple, worn?: number, turn?: Triple) =>
  block(g, shapes.box, { color, at, size, ...(worn !== undefined && { worn }), ...(turn && { turn }) });
const rod = (g: Group, color: string, at: Triple, size: Triple, turn?: Triple) =>
  block(g, shapes.cylinder, { color, at, size, ...(turn && { turn }) });
const ball = (g: Group, color: string, at: Triple, size: Triple, turn?: Triple) =>
  block(g, shapes.ball, { color, at, size, ...(turn && { turn }) });
function done(g: Group, shape: Shape, material: Material = paint): Group {
  g.add(new Mesh(shape.done(), material));
  return g;
}
const fine = smooth(new IcosahedronGeometry(1, 2));
const sixSides = faceted(new CylinderGeometry(1, 1, 1, 6));

type Flat = readonly [number, number];
/** Six corners against the clock, with one at the top. */
const hexagon = (x: number, y: number, r: number): Flat[] =>
  Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2;
    return [x - Math.sin(a) * r, y + Math.cos(a) * r];
  });
const flat = (shape: Shape, points: readonly Flat[], z: number, color: Color) =>
  shape.fan(
    points.map(([x, y]): Triple => [x, y, z]),
    color,
  );
/** A band between two outlines, with its inner side back to the wall. */
function band(
  shape: Shape,
  inner: readonly Flat[],
  outer: readonly Flat[],
  [front, back]: readonly [number, number],
  color: Color,
  isOpen = false,
): void {
  const [side, far] = [color.clone().multiplyScalar(0.6), color.clone().multiplyScalar(0.78)];
  for (let i = 0; i < inner.length - (isOpen ? 1 : 0); i++) {
    const k = (i + 1) % inner.length;
    const [[ax, ay], [bx, by]] = [inner[i]!, inner[k]!];
    const [[cx, cy], [dx, dy]] = [outer[i]!, outer[k]!];
    const tone = color.clone().multiplyScalar(i % 2 ? 0.94 : 1.06);
    shape.quad([ax, ay, front], [cx, cy, front], [dx, dy, front], [bx, by, front], tone);
    shape.quad([ax, ay, back], [ax, ay, front], [bx, by, front], [bx, by, back], side);
    shape.quad([cx, cy, front], [cx, cy, back], [dx, dy, back], [dx, dy, front], far);
  }
}
/** A cell of a honeycomb: a golden edge, and amber or the dark in it. */
function cell(
  shape: Shape,
  lit: Shape | null,
  x: number,
  y: number,
  r: number,
  color: Color,
  z = 0.07,
): void {
  band(shape, hexagon(x, y, r * 0.8), hexagon(x, y, r * 0.96), [z + 0.1, z], shaded(gold[1], 0.95));
  if (!lit) return flat(shape, hexagon(x, y, r * 0.8), z + 0.01, color);
  // Lighter in its middle, as if the sun stood behind it.
  const middle = color.clone().lerp(new Color(honey[0]), 0.45);
  const points = hexagon(x, y, r * 0.8);
  for (let i = 0; i < 6; i++) {
    const [a, b] = [points[i]!, points[(i + 1) % 6]!];
    lit.fan(
      [
        [x, y, z + 0.01],
        [a[0], a[1], z + 0.01],
        [b[0], b[1], z + 0.01],
      ],
      middle.clone().lerp(color, i % 2 ? 0.55 : 0.25),
    );
  }
}

// ---------- Walls ----------

/** Large stones, a foot and a ledge of gold, and half a pillar at both sides that gets narrower to its top. */
function masonry(seed: number, high = HIGH, hasLedge = true): { g: Group; shape: Shape } {
  const g = new Group();
  const shape = new Shape();
  ashlar(shape, new Rng(seed), [0, high], 0.06, Math.round(high * 1.25), stone);
  box(g, ink, [0, high / 2, -0.2], [WIDE + 0.06, high, 0.44], 0);
  if (hasLedge) {
    box(g, pale, [0, 0.19, 0.18], [WIDE + 0.04, 0.38, 0.32]);
    box(g, gold[1], [0, 0.43, 0.14], [WIDE + 0.04, 0.09, 0.2], 0);
    box(g, pale, [0, high - 0.13, 0.2], [WIDE + 0.04, 0.22, 0.38]);
    box(g, gold[0], [0, high - 0.31, 0.16], [WIDE + 0.04, 0.08, 0.24], 0);
  }
  for (const side of [-1, 1]) {
    box(g, pale, [side * 1.93, high / 2, 0.2], [0.42, high, 0.34], 0.06);
    if (!hasLedge) continue;
    for (const y of [0.72, high - 0.62]) box(g, gold[0], [side * 1.93, y, 0.22], [0.48, 0.12, 0.38], 0.03);
  }
  return { g, shape };
}
function plain(): readonly Part[] {
  const { g, shape } = masonry(3);
  return bake(done(g, shape));
}
/** Cells of amber with light behind some of them. */
function honeycomb(): readonly Part[] {
  const { g, shape } = masonry(5);
  const lit = new Shape();
  const rng = new Rng(21);
  const r = 0.5;
  for (const [row, count] of [2, 3, 2].entries())
    for (let i = 0; i < count; i++) {
      const [x, y] = [(i - (count - 1) / 2) * r * 1.74, 1.34 + row * r * 1.5];
      const isLit = (row + i * 2) % 3 !== 1;
      const color = isLit ? shaded(honey[1], rng.range(0.62, 0.85)) : shaded(honey[3], 0.8);
      cell(shape, isLit ? lit : null, x, y, r, color);
    }
  done(g, lit, glass);
  return bake(done(g, shape));
}
function vase(g: Group, x: number, y: number, z: number, high: number, color: string, kind: number): void {
  const outline = (
    kind % 2
      ? [
          [0, 0],
          [0.2, 0],
          [0.36, 0.3],
          [0.34, 0.55],
          [0.14, 0.78],
          [0.2, 1],
        ]
      : [
          [0, 0],
          [0.24, 0],
          [0.22, 0.12],
          [0.32, 0.5],
          [0.24, 0.9],
          [0.32, 1],
        ]
  ).map(([r, h]) => new Vector2(r! * high, h! * high));
  block(g, smooth(new LatheGeometry(outline, 8)), { color, at: [x, y, z], size: [1, 1, 1] });
  rod(g, gold[0], [x, y + high * 0.52, z], [0.35 * high, 0.07 * high, 0.35 * high]);
}
function crown(g: Group, x: number, y: number, z: number, r: number): void {
  rod(g, gold[0], [x, y + r * 0.3, z], [r, r * 0.6, r]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const at: Triple = [x + Math.sin(a) * r * 0.9, y + r * 0.85, z + Math.cos(a) * r * 0.9];
    block(g, shapes.cone, { color: gold[0], at, size: [r * 0.24, r * 0.7, r * 0.24] });
  }
  ball(g, jewels[0], [x, y + r * 0.35, z + r], [r * 0.2, r * 0.2, r * 0.12]);
}
/** Bars that lie on each other. */
function bullion(g: Group, x: number, y: number, z: number): void {
  for (const [dx, row] of [
    [-0.24, 0],
    [0, 0],
    [0.24, 0],
    [-0.12, 1],
    [0.12, 1],
    [0, 2],
  ] as const)
    box(g, gold[row % 2]!, [x + dx, y + 0.07 + row * 0.13, z], [0.21, 0.12, 0.36], 0.03);
}
function gemOn(g: Group, x: number, y: number, z: number, r: number, color: string): void {
  rod(g, gold[1], [x, y + 0.05, z], [r * 0.9, 0.1, r * 0.9]);
  block(g, shapes.lump, { color, at: [x, y + 0.1 + r * 0.8, z], size: [r, r, r], fade: 0.3 });
}
/** The frame of a shelf, with its dark back and its boards. */
function cabinet(high: number, boards: readonly number[]): { g: Group; shape: Shape } {
  const { g, shape } = masonry(7, high);
  box(g, ink, [0, high / 2 + 0.05, 0.09], [3.3, high - 1, 0.06], 0);
  for (const side of [-1, 1]) box(g, wood[1], [side * 1.62, high / 2 + 0.05, 0.3], [0.17, high - 0.95, 0.52]);
  for (const y of boards) {
    box(g, wood[1], [0, y, 0.32], [3.2, 0.11, 0.56]);
    box(g, gold[1], [0, y, 0.61], [3.2, 0.06, 0.03], 0);
  }
  box(g, wood[0], [0, high - 0.5, 0.34], [3.5, 0.2, 0.64]);
  return { g, shape };
}
/** Things that somebody collected for a long time. */
function treasury(): readonly Part[] {
  const [low, mid, top] = [0.56, 1.56, 2.5] as const;
  const { g, shape } = cabinet(HIGH, [low, mid, top]);
  vase(g, -1.1, low + 0.05, 0.34, 0.76, vases[0], 0);
  bullion(g, -0.1, low + 0.05, 0.36);
  vase(g, 0.62, low + 0.05, 0.36, 0.6, vases[2], 1);
  vase(g, 1.16, low + 0.05, 0.32, 0.8, vases[1], 0);
  crown(g, -1.06, mid + 0.06, 0.36, 0.25);
  gemOn(g, -0.42, mid + 0.05, 0.36, 0.2, jewels[1]);
  smallBeetle(g, [0.28, mid + 0.18, 0.36], 0.3);
  vase(g, 1.08, mid + 0.05, 0.34, 0.72, vases[3], 1);
  bullion(g, -1, top + 0.05, 0.36);
  vase(g, -0.2, top + 0.05, 0.34, 0.66, vases[1], 1);
  gemOn(g, 0.42, top + 0.05, 0.36, 0.17, jewels[3]);
  gemOn(g, 1.1, top + 0.05, 0.36, 0.22, jewels[2]);
  return bake(done(g, shape));
}
function bookcase(): readonly Part[] {
  const levels = [0.56, 1.42, 2.28] as const;
  const { g, shape } = cabinet(HIGH, levels);
  const rng = new Rng(14);
  levels.forEach((y, row) => {
    let x = -1.48;
    while (x < 1.4) {
      // Between them lies something else now and then.
      if (rng.chance(0.1) && x < 1) {
        gemOn(g, x + 0.24, y + 0.05, 0.36, 0.15, jewels[row]!);
        x += 0.5;
        continue;
      }
      const wide = rng.range(0.1, 0.19);
      const high = rng.range(0.48, 0.68);
      const lean = rng.chance(0.12) ? 0.16 : 0;
      const color = books[rng.int(0, books.length - 1)]!;
      box(g, color, [x + wide / 2, y + 0.05 + high / 2, 0.34], [wide * 0.92, high, 0.4], 0.02, [0, 0, lean]);
      if (rng.chance(0.4))
        box(g, gold[0], [x + wide / 2, y + high * 0.75, 0.545], [wide * 0.7, 0.05, 0.02], 0);
      x += wide + lean * 0.5;
    }
  });
  return bake(done(g, shape));
}
/** A tall mirror of polished gold, which shows the light of the hall. */
function looking(): readonly Part[] {
  const { g, shape } = masonry(9);
  const lit = new Shape();
  const at = (k: number): Flat[] => [
    [-0.78 * k, 1.9 - 1.3 * k],
    [0.78 * k, 1.9 - 1.3 * k],
    [1.16 * k, 1.9 + 0.45 * k],
    [0.5 * k, 1.9 + 1.42 * k],
    [-0.5 * k, 1.9 + 1.42 * k],
    [-1.16 * k, 1.9 + 0.45 * k],
  ];
  const points = at(0.86);
  // Six fields, as if it had been cut, from the light at the top to the dark at the foot.
  const tones = [2, 1, 0, 0, 1, 2].map((n) => new Color(mirror[n]).multiplyScalar(0.72));
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length]!;
    lit.fan(
      [
        [0.1, 2.05, 0.15],
        [a[0], a[1], 0.15],
        [b[0], b[1], 0.15],
      ],
      tones[i]!,
    );
  });
  // A glint across it.
  for (const [x, wide] of [
    [-0.42, 0.2],
    [-0.08, 0.08],
  ] as const)
    lit.quad(
      [x - 0.42, 1.1, 0.16],
      [x - 0.42 + wide, 1.1, 0.16],
      [x + 0.42 + wide, 2.75, 0.16],
      [x + 0.42, 2.75, 0.16],
      new Color(mirror[0]).multiplyScalar(0.95),
    );
  band(shape, at(0.86), at(1), [0.3, 0.08], new Color(gold[0]));
  band(shape, at(1), at(1.1), [0.2, 0.08], new Color(gold[1]));
  for (const [x, y] of at(1.04)) ball(g, honey[1], [x, y, 0.28], [0.12, 0.12, 0.09]);
  smallBeetle(g, [0, 3.44, 0.3], 0.3, true);
  done(g, lit, glass);
  return bake(done(g, shape));
}
/** A case of glass on a foot, with one large stone in it. */
function vitrine(): readonly Part[] {
  const { g, shape } = masonry(11);
  const points = (k: number): Flat[] => [
    [-0.85 * k, 2 - 1.1 * k],
    [0.85 * k, 2 - 1.1 * k],
    [0.85 * k, 2 + 0.6 * k],
    [0, 2 + 1.35 * k],
    [-0.85 * k, 2 + 0.6 * k],
  ];
  flat(shape, points(1), 0.08, new Color(ink));
  band(shape, points(1), points(1.18), [0.32, 0.07], new Color(pale));
  band(shape, points(0.94), points(1.02), [0.36, 0.07], new Color(gold[0]));
  box(g, pale, [0, 0.9, 0.4], [1.9, 0.2, 0.7]);
  statueOn(g, 1, 0.42, 1);
  return bake(done(g, shape));
}

// ---------- Walls higher up ----------

/** Drawers up to the ceiling, with a ladder that nobody moved for a hundred years. */
function drawers(): readonly Part[] {
  const { g, shape } = masonry(13, HIGH, false);
  box(g, wood[0], [0, 2, 0.16], [3.44, 3.7, 0.3], 0);
  for (let row = 0; row < 4; row++)
    for (let i = 0; i < 4; i++) {
      const [x, y] = [(i - 1.5) * 0.83, 0.55 + row * 0.92];
      box(g, wood[1], [x, y, 0.34], [0.74, 0.8, 0.1], 0.04);
      ball(g, gold[0], [x, y, 0.42], [0.08, 0.08, 0.06]);
    }
  box(g, gold[1], [0, 3.86, 0.3], [WIDE, 0.12, 0.44], 0);
  return bake(done(g, shape));
}
/** Openings with six sides, and a hall behind them where light still burns. */
function gallery(): readonly Part[] {
  const { g, shape } = masonry(15, HIGH, false);
  const lit = new Shape();
  const [glow, dark] = [shaded(honey[2], 0.75), shaded(honey[3], 0.6)];
  for (const x of [-0.95, 0.95]) {
    const at = (k: number): Flat[] => [
      [x - 0.6 * k, 1.9 - 1.2 * k],
      [x + 0.6 * k, 1.9 - 1.2 * k],
      [x + 0.6 * k, 1.9 + 0.5 * k],
      [x + 0.26 * k, 1.9 + 1.1 * k],
      [x - 0.26 * k, 1.9 + 1.1 * k],
      [x - 0.6 * k, 1.9 + 0.5 * k],
    ];
    const [low, top] = [at(1), at(1)];
    lit.fan(
      [...low.slice(0, 2), top[2]!, top[5]!].map(([a, b]): Triple => [a, b, 0.08]),
      dark,
    );
    lit.fan(
      [top[5]!, top[2]!, top[3]!, top[4]!].map(([a, b]): Triple => [a, b, 0.08]),
      glow,
    );
    band(shape, at(1), at(1.16), [0.3, 0.06], new Color(pale));
    box(g, gold[1], [x, 0.66, 0.3], [1.5, 0.1, 0.4], 0);
  }
  box(g, gold[1], [0, 3.86, 0.24], [WIDE, 0.12, 0.34], 0);
  done(g, lit, glass);
  return bake(done(g, shape));
}
/** Where the walls end. Beams of a dome lean over the hall, with honey cells between them. */
function dome(): readonly Part[] {
  const g = new Group();
  const shape = new Shape();
  const lit = new Shape();
  ashlar(shape, new Rng(6), [0, 2.6], 0.06, 3, stone);
  box(g, ink, [0, 1.3, -0.2], [WIDE + 0.06, 2.6, 0.44], 0);
  cell(shape, lit, 0, 1.4, 0.95, shaded(honey[1], 0.55));
  for (const x of [-1.3, 1.3]) cell(shape, null, x, 0.75, 0.5, shaded(honey[3], 0.7));
  for (const x of [-1.95, 1.95])
    g.add(
      sweep({
        path: [
          [x, -0.2, 0.25],
          [x * 0.98, 1.6, 0.5],
          [x * 0.9, 3.2, 1.5],
          [x * 0.74, 4.2, 3],
        ],
        ...{ wide: between(0.26, 0.24, 0.2, 0.14), across: [1, 0, 0], rings: 5, sides: 4 },
        color: (along) => new Color(pale).multiplyScalar(0.9 - along * 0.3),
      }),
    );
  box(g, gold[1], [0, 2.66, 0.2], [WIDE, 0.14, 0.36], 0);
  done(g, lit, glass);
  return bake(done(g, shape));
}
/** Rough stone above the fire, where the vaults were never finished. */
function rafter(): readonly Part[] {
  const g = new Group();
  box(g, wood[1], [0, 2.1, 1.3], [0.34, 0.34, 3.2]);
  box(g, wood[0], [0, 1.2, 0.5], [0.3, 1.8, 0.3], undefined, [0.55, 0, 0]);
  return bake(g);
}

// ---------- Doors, pillars, stairs ----------

const DOOR: readonly Flat[] = [
  [1.08, 0],
  [1.08, 1.9],
  [0.62, 2.9],
  [-0.62, 2.9],
  [-1.08, 1.9],
  [-1.08, 0],
];
const around = (by: number): Flat[] =>
  DOOR.map(([x, y]) => [x * (1 + by / 1.08), y && y + by * (y > 2 ? 1 : 0.4)]);
function gateway(): readonly Part[] {
  const g = new Group();
  const shape = new Shape();
  const tone = shaded(stone, 0.94);
  for (const [z, look] of [
    [0.34, 1],
    [-0.34, -1],
  ] as const) {
    const face = (...points: Flat[]) => {
      const list = points.map(([x, y]): Triple => [x, y, z]);
      shape.fan(look > 0 ? list : list.reverse(), tone);
    };
    for (const side of [1, -1]) {
      const way = (points: Flat[]) => (side > 0 ? points : points.map(([x, y]): Flat => [-x, y]).reverse());
      face(
        ...way([
          [1.08, 0],
          [2, 0],
          [2, 1.9],
          [1.08, 1.9],
        ]),
      );
      face(
        ...way([
          [1.08, 1.9],
          [2, 1.9],
          [2, HIGH],
          [0.62, 2.9],
        ]),
      );
      face(
        ...way([
          [0, 2.9],
          [0.62, 2.9],
          [2, HIGH],
          [0, HIGH],
        ]),
      );
    }
  }
  band(shape, DOOR, around(0.24), [0.62, -0.62], new Color(pale), true);
  band(shape, around(0.24), around(0.36), [0.52, -0.52], new Color(gold[0]), true);
  band(
    shape,
    [...DOOR].reverse().map(([x, y]): Flat => [x, y]),
    [...around(0.24)].reverse(),
    [-0.62, 0.62],
    shaded(pale, 0.8),
    true,
  );
  for (const z of [-0.42, 0.42]) {
    box(g, pale, [0, HIGH - 0.13, z], [WIDE + 0.04, 0.22, 0.34]);
    box(g, gold[0], [0, HIGH - 0.31, z], [WIDE + 0.04, 0.08, 0.26], 0);
    for (const side of [-1, 1]) box(g, pale, [side * 1.87, 1.95, z], [0.3, 3.9, 0.34]);
  }
  smallBeetle(g, [0, 3.3, 0.6], 0.38, true);
  return bake(done(g, shape));
}
/** Six sides, a belt of amber, and gold where it carries something. */
function pillar(goesOn = false): readonly Part[] {
  const g = new Group();
  const six = (color: string, y: number, r: number, high: number) =>
    block(g, sixSides, { color, at: [0, y, 0], size: [r, high, r] });
  if (goesOn) {
    // The part above another one, up into the dark.
    six(pale, 2, 0.47, 4);
    for (const y of [1.2, 2.8]) six(gold[1], y, 0.53, 0.12);
    return bake(g);
  }
  six(stone, 0.16, 0.82, 0.32);
  six(gold[1], 0.38, 0.66, 0.12);
  six(pale, 2, 0.5, 3.3);
  for (const y of [1.05, 2.9]) six(gold[0], y, 0.56, 0.12);
  six(honey[1], 1.98, 0.535, 0.5);
  for (const y of [1.7, 2.26]) six(gold[0], y, 0.57, 0.1);
  six(gold[1], 3.6, 0.66, 0.14);
  six(stone, 3.84, 0.84, 0.34);
  return bake(g);
}
function stair(): readonly Part[] {
  const g = new Group();
  box(g, floor, [0, -0.45, 0], [4, 0.9, 0.56]);
  box(g, gold[1], [0, 0.005, 0.25], [3.6, 0.05, 0.1], 0);
  return bake(g);
}
/** Posts of gold along a pit, two paces long. */
function rail(): readonly Part[] {
  const g = new Group();
  box(g, pale, [0, 0.07, 0], [2, 0.14, 0.26]);
  box(g, gold[0], [0, 0.72, 0], [2, 0.1, 0.13], 0.03);
  for (const x of [-0.75, -0.25, 0.25, 0.75]) rod(g, gold[1], [x, 0.42, 0], [0.045, 0.56, 0.045]);
  ball(g, honey[1], [1, 0.8, 0], [0.13, 0.15, 0.13]);
  rod(g, gold[1], [1, 0.4, 0], [0.09, 0.7, 0.09]);
  return bake(g);
}
/** Six panes of honey that hang from an arm. */
function lamp(): readonly Part[] {
  const g = new Group();
  const lit = new Group();
  box(g, gold[1], [0, 1, -0.95], [0.12, 0.12, 2.1]);
  rod(g, gold[1], [0, 0.72, 0.08], [0.035, 0.5, 0.035]);
  block(g, shapes.cone, { color: gold[0], at: [0, 0.5, 0.08], size: [0.42, 0.24, 0.42] });
  block(lit, sixSides, { color: honey[0], at: [0, 0.12, 0.08], size: [0.26, 0.5, 0.26], fade: 0 });
  rod(g, gold[0], [0, -0.16, 0.08], [0.31, 0.09, 0.31]);
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6) * Math.PI * 2;
    rod(g, gold[1], [Math.sin(a) * 0.28, 0.12, 0.08 + Math.cos(a) * 0.28], [0.03, 0.52, 0.03]);
  }
  ball(g, gold[0], [0, -0.28, 0.08], [0.09, 0.12, 0.09]);
  return [...bake(g), ...shining(lit)];
}
/** What has light in it. */
const shining = (g: Group): readonly Part[] => bake(g, () => glass);

// ---------- Beetles ----------

/** One that sits, or that climbs up a wall. */
function smallBeetle(g: Group, [x, y, z]: Triple, r: number, isUpright = false): void {
  const one = new Group();
  ball(one, shell[1], [0, 0.35 * r, 0.1 * r], [0.72 * r, 0.5 * r, 0.9 * r]);
  ball(one, shell[0], [0, 0.35 * r, -0.72 * r], [0.52 * r, 0.38 * r, 0.4 * r]);
  ball(one, gold[0], [0, 0.4 * r, 0.1 * r], [0.06 * r, 0.52 * r, 0.9 * r]);
  for (const side of [-1, 1])
    for (const k of [-0.5, 0.05, 0.6])
      box(one, gold[1], [side * 0.84 * r, 0.16 * r, k * r], [0.6 * r, 0.1 * r, 0.12 * r], 0, [
        0,
        side * k,
        0,
      ]);
  one.position.set(x, y, z);
  // Its head looks up then.
  if (isUpright) one.rotation.x = Math.PI / 2;
  g.add(one);
}
function statueOn(g: Group, y: number, z: number, size: number): void {
  const one = new Group();
  rod(one, gold[1], [0, 0.08, 0], [0.4, 0.16, 0.4]);
  block(one, shapes.cylinder, { color: pale, at: [0, 0.24, 0], size: [0.3, 0.2, 0.3] });
  const holder = new Group();
  smallBeetle(holder, [0, 0, 0], 0.5, true);
  holder.position.set(0, 0.78, 0);
  one.add(holder);
  // It carries the sun.
  ball(one, honey[1], [0, 1.42, 0.16], [0.24, 0.24, 0.24]);
  one.position.set(0, y, z);
  one.scale.setScalar(size);
  g.add(one);
}
function statue(): readonly Part[] {
  const g = new Group();
  block(g, sixSides, { color: stone, at: [0, 0.16, 0], size: [0.62, 0.32, 0.62] });
  block(g, sixSides, { color: pale, at: [0, 0.6, 0], size: [0.48, 0.6, 0.48] });
  rod(g, gold[0], [0, 0.94, 0], [0.56, 0.1, 0.56]);
  statueOn(g, 0.95, 0, 1);
  return bake(g);
}
/**
 * The beetle that the vaults were built around. It is as high as a house and climbs up, with the sun between its
 * forelegs. Its back looks into the hall.
 */
function giant(): readonly Part[] {
  const g = new Group();
  const [light, bright, dark] = shell;
  const big = (color: string, at: Triple, size: Triple, turn?: Triple) =>
    block(g, fine, { color, at, size, fade: 0.3, ...(turn && { turn }) });
  big(dark, [0, 5.1, -0.5], [3.3, 4.1, 1.3]);
  for (const side of [-1, 1]) {
    // Two wings of shell, which open a little at their foot.
    big(light, [side * 1.36, 4.75, 0.1], [1.72, 3.7, 1.3], [0, side * 0.12, side * 0.1]);
    for (const [k, r] of [
      [0.55, 0.12],
      [1.3, 0.12],
      [2.05, 0.1],
    ] as const)
      g.add(
        sweep({
          path: [
            [side * (0.35 + k * 0.72), 7.5 - k * 0.3, 1.12 - k * 0.15],
            [side * (0.3 + k * 1.02), 5.2, 1.52 - k * 0.24],
            [side * (0.2 + k * 0.86), 2.4 + k * 0.5, 0.96 - k * 0.15],
          ],
          ...{ wide: () => r, across: [1, 0, 0], rings: 8, sides: 5 },
          color: () => new Color(bright),
        }),
      );
  }
  box(g, gold[0], [0, 4.7, 1.22], [0.24, 6.3, 0.34], 0.08);
  // Shoulders and head.
  big(light, [0, 8.9, 0], [2.75, 1.25, 1.25]);
  big(bright, [0, 9.15, 0.75], [1.75, 0.66, 0.6]);
  for (const side of [-1, 1]) big(gold[0], [side * 1.35, 8.75, 0.95], [0.34, 0.34, 0.24]);
  box(g, gold[0], [0, 8.06, 0.85], [3.7, 0.24, 0.5], 0.08);
  big(dark, [0, 10.45, 0.1], [1.4, 0.95, 0.9]);
  for (let i = -2; i <= 2; i++)
    block(g, shapes.cone, {
      ...{ color: gold[1], at: [i * 0.44, 11.3 - Math.abs(i) * 0.14, 0.2], size: [0.24, 0.8, 0.24] },
      turn: [0, 0, -i * 0.22],
    });
  for (const side of [-1, 1]) {
    big(jewels[0], [side * 1.1, 10.5, 0.6], [0.27, 0.27, 0.24]);
    for (const path of [
      // The forelegs hold the sun.
      [
        [2, 9.1, 0.4],
        [3.9, 10.3, 0.9],
        [3.5, 12.1, 0.9],
        [1.9, 13.2, 0.8],
      ],
      [
        [2.8, 6.6, 0.2],
        [4.6, 7.4, 0.8],
        [5.2, 5.9, 0.7],
        [5.35, 4.9, 0.5],
      ],
      [
        [2.8, 4.2, 0.2],
        [4.5, 3.9, 0.8],
        [4.9, 2.2, 0.7],
        [4.5, 0.8, 0.5],
      ],
    ] as const)
      g.add(
        sweep({
          path: path.map(([x, y, z]) => [x * side, y, z] as const),
          ...{ wide: between(0.46, 0.4, 0.3, 0.14), across: [0, 0, 1], rings: 11, sides: 7 },
          color: (along) => new Color(dark).lerp(new Color(light), 0.2 + along * 0.5),
        }),
      );
  }
  const sun = new Group();
  block(sun, fine, { color: honey[0], at: [0, 13.5, 0.7], size: [1.35, 1.35, 0.9], fade: 0 });
  return [...bake(g), ...shining(sun)];
}
/** Broken stone and crystals around the opening where somebody dug until they found it. */
function amberFrame(): readonly Part[] {
  const g = new Group();
  const rng = new Rng(17);
  // Light behind it, brightest where the beetle holds the sun.
  const lit = new Shape();
  const rows = 8;
  for (let i = 0; i < 8; i++)
    for (let row = 0; row < rows; row++) {
      const spot = (k: number, n: number): Triple => [-6.6 + (k / 8) * 13.2, (n / rows) * 16, -3.4];
      const [x, y] = [-6.6 + ((i + 0.5) / 8) * 13.2, ((row + 0.5) / rows) * 16];
      const glow = Math.max(0, 1 - Math.hypot(x / 7.5, (y - 9) / 9.5));
      const color = new Color(honey[3]).lerp(new Color(honey[1]), Math.min(1, glow * 1.25));
      lit.quad(spot(i, row), spot(i + 1, row), spot(i + 1, row + 1), spot(i, row + 1), color);
    }
  done(g, lit, glass);
  const edge: Flat[] = [
    ...Array.from({ length: 7 }, (_, i): Flat => [-6.1, i * 2.2]),
    ...Array.from({ length: 6 }, (_, i): Flat => [-4.9 + i * 1.95, 15.1 + Math.sin((i / 5) * Math.PI) * 0.9]),
    ...Array.from({ length: 7 }, (_, i): Flat => [6.1, i * 2.2]),
  ];
  for (const [x, y] of edge) {
    const r = rng.range(0.75, 1.15);
    block(g, shapes.lump, {
      ...{ color: rng.chance(0.3) ? honey[2] : stone, at: [x, y, rng.range(0, 0.4)], size: [r, r * 1.25, r] },
      turn: [rng.range(0, 3), rng.range(0, 3), rng.range(0, 3)],
    });
    if (rng.chance(0.55))
      block(g, shapes.lump, {
        ...{ color: honey[1], at: [x * 0.93, y + 0.9, 0.7], size: [0.34, 0.6, 0.34], fade: 0.3 },
        turn: [rng.range(-0.4, 0.4), 0, (x > 0 ? 1 : -1) * 0.6],
      });
  }
  return bake(g);
}

// ---------- Lenses ----------

function lensFoot(): readonly Part[] {
  const g = new Group();
  block(g, sixSides, { color: stone, at: [0, 0.1, 0], size: [0.74, 0.2, 0.74] });
  block(g, sixSides, { color: pale, at: [0, 0.3, 0], size: [0.6, 0.22, 0.6] });
  rod(g, gold[1], [0, 0.44, 0], [0.55, 0.08, 0.55]);
  rod(g, pale, [0, 0.49, 0], [0.47, 0.05, 0.47]);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const at: Triple = [Math.sin(a) * 0.5, 0.5, Math.cos(a) * 0.5];
    box(g, ink, at, [0.03, 0.03, i % 3 ? 0.06 : 0.11], 0, [0, a, 0]);
  }
  return bake(g);
}
/** Around the middle of its glass. Light leaves it to +z. */
function lensHead(): readonly Part[] {
  const g = new Group();
  const ring = 0.56;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    box(g, gold[i % 2]!, [Math.sin(a) * ring, Math.cos(a) * ring, 0], [0.31, 0.13, 0.24], 0.03, [0, 0, -a]);
  }
  // A fork that holds it, and the knob that a blow hits.
  for (const side of [-1, 1]) {
    box(g, gold[1], [side * 0.7, -0.24, 0], [0.11, 0.68, 0.16], 0.03);
    ball(g, gold[0], [side * 0.72, 0.1, 0], [0.13, 0.13, 0.13]);
  }
  box(g, gold[1], [0, -0.6, 0], [1.5, 0.12, 0.2], 0.03);
  rod(g, gold[1], [0, -0.72, 0], [0.1, 0.26, 0.1]);
  return bake(g);
}
function lensGlass(): readonly Part[] {
  const g = new Group();
  const shape = new Shape();
  for (const way of [1, -1])
    for (let i = 0; i < 12; i++) {
      const at = (k: number, r: number, z: number): Triple => {
        const a = (k / 12) * Math.PI * 2 * -way;
        return [Math.sin(a) * r, Math.cos(a) * r, z * way];
      };
      const tone = new Color(honey[1]).lerp(new Color(honey[0]), i % 3 ? 0.25 : 0.7);
      shape.quad(at(i, 0.52, 0.04), at(i + 1, 0.52, 0.04), at(i + 1, 0.26, 0.17), at(i, 0.26, 0.17), tone);
      shape.fan([[0, 0, 0.2 * way], at(i, 0.26, 0.17), at(i + 1, 0.26, 0.17)], new Color(honey[0]));
    }
  return bake(done(g, shape, glass));
}
/** An arrow on the dial: where the light goes. */
function pointer(): readonly Part[] {
  const g = new Group();
  const shape = new Shape();
  const tone = new Color(gold[0]);
  const y = 0.54;
  shape.quad([-0.07, y, 0.3], [-0.07, y, 0.74], [0.07, y, 0.74], [0.07, y, 0.3], tone);
  shape.fan(
    [
      [-0.24, y, 0.72],
      [0, y, 1.1],
      [0.24, y, 0.72],
    ],
    tone,
  );
  return bake(done(g, shape, glass));
}
/** Claws of gold that hold a crystal at the height of the light. */
function lock(): readonly Part[] {
  const g = new Group();
  block(g, sixSides, { color: stone, at: [0, 0.12, 0], size: [0.66, 0.24, 0.66] });
  block(g, sixSides, { color: pale, at: [0, 0.4, 0], size: [0.42, 0.36, 0.42] });
  rod(g, gold[0], [0, 0.62, 0], [0.5, 0.1, 0.5]);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    const at = (r: number, y: number) => [Math.sin(a) * r, y, Math.cos(a) * r] as const;
    g.add(
      sweep({
        path: [at(0.34, 0.62), at(0.5, 0.95), at(0.42, 1.3)],
        ...{ wide: between(0.08, 0.07, 0.03), across: [0, 1, 0], rings: 4, sides: 5 },
        color: () => new Color(gold[1]),
      }),
    );
  }
  return bake(g);
}
const spindle = (r: number, high: number) =>
  faceted(
    new LatheGeometry(
      [new Vector2(0, -high), new Vector2(r, -high * 0.25), new Vector2(r, high * 0.3), new Vector2(0, high)],
      6,
    ),
  );
function lockGem(): readonly Part[] {
  const g = new Group();
  const shape = spindle(0.34, 0.7);
  // Each side has its own light, because the lamps of a hall change nothing about glass.
  const shapeOf = new Shape();
  const at = shape.getAttribute('position');
  for (let i = 0; i < at.count; i += 3) {
    const points = [0, 1, 2].map((k): Triple => [at.getX(i + k), at.getY(i + k), at.getZ(i + k)]);
    const face = Math.floor(i / 6);
    shapeOf.fan(points, new Color().setScalar(0.62 + ((face * 5) % 7) * 0.065));
  }
  return bake(done(g, shapeOf, glass));
}
/** What hangs in the light of the shaft, and sends it into the halls. */
function sunstone(): readonly Part[] {
  const g = new Group();
  const lit = new Group();
  const shape = new Shape();
  const at = spindle(0.95, 1.5).getAttribute('position');
  for (let i = 0; i < at.count; i += 3) {
    const points = [0, 1, 2].map((k): Triple => [at.getX(i + k), at.getY(i + k), at.getZ(i + k)]);
    const face = Math.floor(i / 6);
    shape.fan(points, new Color(honey[face % 2 ? 0 : 1]).multiplyScalar(0.8 + ((face * 5) % 7) * 0.06));
  }
  lit.add(new Mesh(shape.done(), glass));
  const ring = 1.25;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    box(g, gold[i % 2]!, [Math.sin(a) * ring, 0.1, Math.cos(a) * ring], [0.68, 0.16, 0.16], 0.03, [0, a, 0]);
  }
  // Chains up into the light.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const [x, z] = [Math.sin(a) * ring, Math.cos(a) * ring];
    for (let k = 0; k < 14; k++)
      box(g, gold[1], [x, 0.5 + k * 0.72, z], [k % 2 ? 0.05 : 0.14, 0.62, k % 2 ? 0.14 : 0.05], 0);
  }
  return [...bake(g), ...bake(lit)];
}
/** A hole in the wall with the sun behind it. */
function sunHole(): readonly Part[] {
  const g = new Group();
  const shape = new Shape();
  const round = (r: number): Flat[] =>
    Array.from({ length: 12 }, (_, i) => {
      const a = (-i / 12) * Math.PI * 2;
      return [Math.sin(a) * r, BEAM_HIGH + Math.cos(a) * r];
    });
  flat(shape, round(0.5), 0.12, new Color(palette.amberVaults.beam[1]));
  const ring = new Shape();
  band(ring, round(0.48), round(0.68), [0.34, -0.3], new Color(gold[0]));
  band(ring, round(0.68), round(0.86), [0.22, -0.3], new Color(pale));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const tip = i % 2 ? 1.02 : 1.24;
    block(g, shapes.cone, {
      ...{ color: gold[i % 2]!, at: [Math.sin(a) * tip, BEAM_HIGH + Math.cos(a) * tip, 0.05] },
      ...{ size: [0.13, i % 2 ? 0.34 : 0.62, 0.1], turn: [0, 0, -a] },
    });
  }
  done(g, shape, glass);
  return bake(done(g, ring));
}

// ---------- Amber ----------

const at = new Vector3();
/**
 * A lump of amber as large as a wall: round at its edges, with dents from whoever tried a hammer. It fills `wide` by
 * `deep` paces, and its foot is at 0.
 */
export function amberLump(wide: number, deep: number, high: number, seed: number): BufferGeometry {
  const rng = new Rng(seed);
  const dents = Array.from({ length: 14 }, () => ({
    at: new Vector3(rng.range(-1, 1), rng.range(-0.6, 1), rng.range(-1, 1)).normalize(),
    by: rng.range(-0.16, 0.13),
  }));
  const box = new BoxGeometry(
    2,
    2,
    2,
    Math.max(5, Math.round(wide * 1.5)),
    6,
    Math.max(5, Math.round(deep * 1.5)),
  );
  for (const name of ['normal', 'uv']) box.deleteAttribute(name);
  const shape = mergeVertices(box, 1e-4);
  const spots = shape.getAttribute('position');
  for (let i = 0; i < spots.count; i++) {
    at.fromBufferAttribute(spots, i);
    const long = (Math.abs(at.x) ** 5 + Math.abs(at.y) ** 5 + Math.abs(at.z) ** 5) ** 0.2;
    at.divideScalar(long);
    const way = at.clone().normalize();
    let by = 1;
    for (const dent of dents) by += dent.by * Math.max(0, way.dot(dent.at) * 4 - 3);
    spots.setXYZ(
      i,
      (at.x * by * wide) / 2,
      Math.max(0, ((at.y * by + 1) * high) / 2 - 0.1),
      (at.z * by * deep) / 2,
    );
  }
  shape.computeVertexNormals();
  return shape;
}
/** What was caught in it, a long time ago. */
function fossil(): readonly Part[] {
  const g = new Group();
  const [bone, old] = palette.hallBones;
  ball(g, bone, [-0.5, 1.5, 0.1], [0.27, 0.27, 0.28]);
  box(g, bone, [-0.5, 1.28, 0.2], [0.24, 0.12, 0.2]);
  for (const x of [-0.6, -0.4]) ball(g, ink, [x, 1.5, 0.34], [0.065, 0.08, 0.05]);
  for (let i = 0; i < 3; i++) box(g, old, [-0.5, 1.05 - i * 0.16, 0.06], [0.5 - i * 0.06, 0.07, 0.3], 0.02);
  rod(g, bone, [-0.5, 0.85, 0], [0.05, 0.7, 0.05]);
  rod(g, bone, [-0.05, 1.3, 0.16], [0.045, 0.72, 0.045], [0, 0, -1.1]);
  box(g, palette.hallBars[1], [0.36, 1.5, 0.2], [0.13, 1, 0.05], 0.02, [0, 0, -0.4]);
  box(g, gold[0], [0.17, 1.02, 0.2], [0.42, 0.1, 0.1], 0.02, [0, 0, -0.4]);
  smallBeetle(g, [0.85, 0.7, 0.3], 0.32, true);
  for (const [x, y] of [
    [0.3, 0.5],
    [-0.95, 0.6],
    [0.95, 1.9],
  ] as const)
    rod(g, gold[0], [x, y, 0.3], [0.13, 0.05, 0.13], [1.2, 0, 0.4]);
  return bake(g);
}

// ---------- Treasure and the fire ----------

/** As much gold as a cart could carry, with what somebody threw on top of it. */
function heap(): readonly Part[] {
  const g = new Group();
  const rng = new Rng(23);
  const mound = smooth(
    new LatheGeometry(
      [
        [1.75, 0],
        [1.3, 0.34],
        [0.85, 0.78],
        [0.4, 1.12],
        [0, 1.22],
      ].map(([r, y]) => new Vector2(r, y)),
      11,
    ),
  );
  block(g, mound, { color: gold[1], at: [0, 0, 0], size: [1, 1, 1], fade: 0.25 });
  for (let i = 0; i < 34; i++) {
    const a = rng.range(0, Math.PI * 2);
    const k = rng.range(0.12, 1);
    const y = 1.24 * (1 - k) ** 0.9 + 0.03;
    block(g, shapes.cylinder, {
      ...{ color: gold[i % 3 ? 0 : 1], at: [Math.sin(a) * k * 1.72, y, Math.cos(a) * k * 1.72] },
      ...{ size: [0.15, 0.05, 0.15], turn: [rng.range(-0.7, 0.7), 0, rng.range(-0.7, 0.7)], worn: 0 },
    });
  }
  crown(g, 0.35, 0.98, 0.3, 0.24);
  vase(g, -0.75, 0.5, 0.4, 0.66, vases[0], 1);
  const sword = new Group();
  box(sword, palette.hallBars[1], [0, 0.5, 0], [0.14, 1.2, 0.05], 0.02);
  box(sword, gold[0], [0, 1.12, 0], [0.5, 0.11, 0.12], 0.03);
  rod(sword, wood[1], [0, 1.32, 0], [0.05, 0.32, 0.05]);
  ball(sword, jewels[0], [0, 1.52, 0], [0.09, 0.09, 0.09]);
  sword.position.set(-0.1, 0.75, -0.2);
  sword.rotation.set(0.15, 0.4, 0.3);
  g.add(sword);
  for (const [x, y, z, n] of [
    [0.9, 0.52, 0.5, 0],
    [0.1, 0.72, 0.85, 1],
    [-0.35, 0.36, 1.2, 2],
    [1.15, 0.3, -0.4, 3],
  ] as const)
    block(g, shapes.lump, { color: jewels[n], at: [x, y, z], size: [0.15, 0.15, 0.15], fade: 0.3 });
  return bake(g);
}
function campfire(models: Models): readonly Part[] {
  const g = new Group();
  g.add(models.make('campfireRing', 1.15), models.make('campfireLogs', 1.15));
  return bake(g);
}
/** Somebody slept here, and took nothing along. */
function bedroll(): readonly Part[] {
  const g = new Group();
  const [red, sand, blue] = blanket;
  box(g, sand, [0, 0.07, 0], [0.95, 0.12, 2.1], 0.05);
  box(g, red, [0, 0.14, 0.3], [1.02, 0.12, 1.5], 0.06);
  for (const z of [-0.3, 0.9]) box(g, blue, [0, 0.16, z], [1.03, 0.1, 0.14], 0);
  rod(g, sand, [0, 0.2, -0.82], [0.17, 0.8, 0.17], [0, 0, Math.PI / 2]);
  return bake(g);
}
function seat(models: Models): readonly Part[] {
  const g = new Group();
  const log = models.make('log', 1.5);
  g.add(log);
  return bake(g);
}
/** A pot on three legs beside the fire. */
function flask(): readonly Part[] {
  const g = new Group();
  const [dark, light] = palette.hallBars;
  ball(g, dark, [0, 0.34, 0], [0.34, 0.3, 0.34]);
  rod(g, light, [0, 0.56, 0], [0.3, 0.07, 0.3]);
  rod(g, palette.barrelWood[0], [0, 0.57, 0], [0.24, 0.07, 0.24]);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    rod(g, dark, [Math.sin(a) * 0.24, 0.1, Math.cos(a) * 0.24], [0.04, 0.24, 0.04]);
  }
  rod(g, wood[1], [0.16, 0.78, 0], [0.03, 0.6, 0.03], [0, 0, -0.4]);
  return bake(g);
}

// ---------- What skeletons wear here ----------

/** A door of amber that somebody made a shield of. Its front is +z, and it is held at its middle. */
export function doorShield(): readonly Part[] {
  const g = new Group();
  const shape = new Shape();
  const at = (k: number): Flat[] => [
    [-0.42 * k, -0.95 * k],
    [0.42 * k, -0.95 * k],
    [0.66 * k, -0.4 * k],
    [0.66 * k, 0.55 * k],
    [0.34 * k, 0.98 * k],
    [-0.34 * k, 0.98 * k],
    [-0.66 * k, 0.55 * k],
    [-0.66 * k, -0.4 * k],
  ];
  const points = at(0.88);
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length]!;
    const tone = new Color(honey[1]).lerp(new Color(honey[i % 2 ? 0 : 2]), 0.25 + (i % 3) * 0.1);
    shape.fan(
      [
        [0, 0.05, 0.2],
        [...a, 0.08],
        [...b, 0.08],
      ] as Triple[],
      tone,
    );
    shape.fan(
      [
        [0, 0, -0.06],
        [...b, -0.06],
        [...a, -0.06],
      ] as Triple[],
      new Color(wood[1]),
    );
  });
  band(shape, at(0.86), at(1), [0.15, -0.08], new Color(gold[0]));
  smallBeetle(g, [0, 0.02, 0.24], 0.27, true);
  return bake(done(g, shape));
}
/** Amber that grew over a shoulder, a chest or a head. */
export function amberCoat(kind: 'chest' | 'shoulder' | 'head'): readonly Part[] {
  const g = new Group();
  const lump = (n: number, at: Triple, size: Triple, turn: Triple) =>
    block(g, shapes.lump, { color: honey[n]!, at, size, turn, fade: 0.35 });
  if (kind === 'chest') {
    lump(1, [0, 0, 0.12], [0.62, 0.5, 0.3], [0.1, 0.2, 0]);
    lump(0, [-0.34, 0.2, 0.2], [0.3, 0.36, 0.22], [0, 0.5, 0.4]);
    lump(2, [0.36, -0.12, 0.18], [0.32, 0.34, 0.24], [0.3, 0, 0.9]);
    lump(1, [0.06, -0.36, 0.16], [0.34, 0.26, 0.24], [0, 0.9, 0]);
  } else if (kind === 'shoulder') {
    lump(1, [0, 0, 0], [0.42, 0.34, 0.42], [0.3, 0, 0.2]);
    for (const [x, z, lean] of [
      [0, 0, 0],
      [0.2, 0.1, -0.5],
      [-0.18, -0.08, 0.5],
    ] as const)
      block(g, shapes.cone, {
        ...{ color: honey[x ? 1 : 0], at: [x, 0.42 - Math.abs(x), z], size: [0.14, 0.62, 0.14] },
        ...{ turn: [0, 0, lean], fade: 0.3 },
      });
  } else {
    lump(1, [0, 0, 0], [0.44, 0.26, 0.44], [0, 0.4, 0]);
    lump(0, [0.16, 0.14, 0.1], [0.2, 0.24, 0.2], [0.4, 0, 0.4]);
    lump(2, [-0.2, 0.08, -0.06], [0.24, 0.2, 0.24], [0, 0.4, 0.7]);
  }
  return bake(g);
}
/** A large shield on a board: behind this door somebody hides behind one. */
const guardSign = () =>
  sign((g) => {
    const one = new Group();
    for (const [geometry, material] of doorShield()) one.add(new Mesh(geometry, material));
    one.scale.setScalar(0.74);
    one.position.z = 0.1;
    g.add(one);
  });
function shieldOnWall(): readonly Part[] {
  const g = new Group();
  for (const [geometry, material] of doorShield()) g.add(new Mesh(geometry, material));
  return bake(g);
}

/** What moves, or shines when light falls on it. */
export const lensParts = (): ReadonlyMap<LensThing, readonly Part[]> =>
  new Map<LensThing, readonly Part[]>([
    ['lensFoot', lensFoot()],
    ['lensHead', lensHead()],
    ['lensGlass', lensGlass()],
    ['pointer', pointer()],
    ['lock', lock()],
    ['lockGem', lockGem()],
    ['sunstone', sunstone()],
    ['fossil', fossil()],
  ]);

/** Everything that only the vaults have, and their own walls instead of those of KayKit. */
export function amberParts(models: Models): ReadonlyMap<HallThing, readonly Part[]> {
  return new Map<HallThing, readonly Part[]>([
    ['wall', plain()],
    ['window', honeycomb()],
    ['arch', treasury()],
    ['niche', looking()],
    ['vitrine', vitrine()],
    ['shelf', bookcase()],
    ['drawers', drawers()],
    ['door', gateway()],
    ['post', pillar()],
    ['postHigh', pillar(true)],
    ['step', stair()],
    ['aloft', gallery()],
    ['lofty', dome()],
    ['rafter', rafter()],
    ['lantern', lamp()],
    ['rail', rail()],
    ['heap', heap()],
    ['statue', statue()],
    ['giantBeetle', giant()],
    ['amberFrame', amberFrame()],
    ['sunHole', sunHole()],
    ['campfire', campfire(models)],
    ['bedroll', bedroll()],
    ['seat', seat(models)],
    ['flask', flask()],
    ['shield', shieldOnWall()],
    ['signGuard', guardSign()],
    ['signBook', bookSign()],
    ['signRange', targetSign(cloth[0])],
    ['target', target(cloth[0])],
  ]);
}

// ---------- The floor ----------

/** What is left of a flat shape on one side of a line: inside an outline that goes around as all floors do. */
function cut(points: readonly Flat[], a: Flat, b: Flat): Flat[] {
  const side = ([x, z]: Flat) => (b[1] - a[1]) * (x - a[0]) - (b[0] - a[0]) * (z - a[1]);
  const out: Flat[] = [];
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]!;
    const [sp, sq] = [side(p), side(q)];
    if (sp >= 0) out.push(p);
    if (sp >= 0 !== sq >= 0) {
      const k = sp / (sp - sq);
      out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]);
    }
  });
  return out;
}
const within = (points: readonly Flat[], outline: readonly Flat[]): Flat[] =>
  outline.reduce<Flat[]>(
    (left, a, i) => (left.length < 3 ? [] : cut(left, a, outline[(i + 1) % outline.length]!)),
    [...points],
  );
export interface Honeycomb {
  wide: number;
  deep: number;
  /** For a round room: paces from its middle to its edge. */
  r?: number;
  /** Pits, seen from the middle of the floor, and how deep they are. */
  pits?: readonly Rect[];
  down?: number;
  /** A sun of gold in the middle, as large as this. */
  sun?: number;
  seed: number;
}
/** Tiles with six sides, in the colors of a honeycomb, with a belt of stone and gold all around. */
export function honeyFloor({
  wide,
  deep,
  r,
  pits = [],
  down = 1.7,
  sun = 0,
  seed,
}: Honeycomb): readonly Part[] {
  const shape = new Shape();
  const rng = new Rng(seed);
  const size = 1.12;
  const edge = 1.3;
  const top = (points: readonly Flat[], y: number, color: Color) => {
    if (points.length > 2)
      shape.fan(
        points.map(([x, z]): Triple => [x, y, z]),
        color,
      );
  };
  const ringOf = (far: number, count: number): Flat[] =>
    Array.from({ length: count }, (_, i) => {
      const a = ((i - 0.5) / count) * Math.PI * 2;
      return [Math.sin(a) * far, Math.cos(a) * far] as const;
    });
  const rect = ({ x0, x1, z0, z1 }: Rect): Flat[] => [
    [x0, z0],
    [x0, z1],
    [x1, z1],
    [x1, z0],
  ];
  const grown = ({ x0, x1, z0, z1 }: Rect, by: number): Rect => ({
    x0: x0 - by,
    x1: x1 + by,
    z0: z0 - by,
    z1: z1 + by,
  });
  const all: Rect = { x0: -wide / 2, x1: wide / 2, z0: -deep / 2, z1: deep / 2 };
  /** The floor without its pits, in pieces without dents. */
  const pieces: Flat[][] = [];
  if (r) pieces.push(ringOf(r - edge, 32));
  else {
    const field = grown(all, -edge);
    const rims = pits.map((pit) => grown(pit, 0.45));
    const lines = (lo: number, hi: number, more: readonly number[]) =>
      [...new Set([lo, ...more.filter((v) => v > lo && v < hi), hi])].sort((a, b) => a - b);
    const xs = lines(
      field.x0,
      field.x1,
      rims.flatMap(({ x0, x1 }) => [x0, x1]),
    );
    const zs = lines(
      field.z0,
      field.z1,
      rims.flatMap(({ z0, z1 }) => [z0, z1]),
    );
    for (let i = 1; i < xs.length; i++)
      for (let k = 1; k < zs.length; k++) {
        const one = { x0: xs[i - 1]!, x1: xs[i]!, z0: zs[k - 1]!, z1: zs[k]! };
        const [x, z] = [(one.x0 + one.x1) / 2, (one.z0 + one.z1) / 2];
        if (rims.some((rim) => x > rim.x0 && x < rim.x1 && z > rim.z0 && z < rim.z1)) continue;
        pieces.push(rect(one));
      }
  }
  const joint = shaded(floor, 0.4);
  for (const piece of pieces) top(piece, -0.045, joint);
  const [across, along] = [size * Math.sqrt(3), size * 1.5];
  const rows = Math.ceil(deep / 2 / along) + 1;
  const columns = Math.ceil(wide / 2 / across) + 1;
  for (let row = -rows; row <= rows; row++)
    for (let i = -columns; i <= columns; i++) {
      const [x, z] = [(i + (row % 2 ? 0.5 : 0)) * across, row * along];
      // Flowers of seven tiles: one in the middle and six around it.
      const q = i - Math.floor(row / 2);
      const isHeart = (((q * 2 + row * 3) % 7) + 7) % 7 === 0;
      const tone = isHeart ? shaded(pale, rng.range(0.84, 0.96)) : shaded(floor, rng.range(0.78, 1.04));
      const isGold = isHeart && rng.chance(0.3);
      for (const piece of pieces) {
        top(within(around6(x, z, size * 0.965), piece), -0.022, shaded(floor, 0.62));
        top(within(around6(x, z, size * 0.9), piece), 0, tone);
        if (isGold) {
          top(within(around6(x, z, size * 0.56), piece), 0.006, shaded(gold[1], 0.9));
          top(within(around6(x, z, size * 0.44), piece), 0.012, shaded(honey[1], 0.85));
        }
      }
    }
  const border = (x0: number, z0: number, x1: number, z1: number) => {
    const isLong = x1 - x0 > z1 - z0;
    const long = isLong ? x1 - x0 : z1 - z0;
    const count = Math.max(1, Math.round(long / 2));
    for (let i = 0; i < count; i++) {
      const [a, b] = [(i / count) * long + 0.03, ((i + 1) / count) * long - 0.03];
      const one = isLong ? { x0: x0 + a, x1: x0 + b, z0, z1 } : { x0, x1, z0: z0 + a, z1: z0 + b };
      top(rect(one), 0, shaded(stone, rng.range(0.84, 1.02)));
    }
  };
  const line = ({ x0, x1, z0, z1 }: Rect, t: number, y = 0.01) => {
    const color = shaded(gold[1], 0.95);
    for (const one of [
      { x0, x1, z0, z1: z0 + t },
      { x0, x1, z0: z1 - t, z1 },
      { x0, x1: x0 + t, z0, z1 },
      { x0: x1 - t, x1, z0, z1 },
    ])
      top(rect(one), y, color);
  };
  if (r) {
    const count = 32;
    for (let i = 0; i < count; i++) {
      const [a, b] = [(i - 0.5) / count, (i + 0.5) / count].map((k) => k * Math.PI * 2) as [number, number];
      const spot = (angle: number, far: number): Flat => [Math.sin(angle) * far, Math.cos(angle) * far];
      const segment = (near: number, far: number, y: number, color: Color) =>
        top([spot(a, near), spot(a, far), spot(b, far), spot(b, near)], y, color);
      segment(r - edge, r + 0.3, 0, shaded(stone, rng.range(0.84, 1.02)));
      segment(r - edge, r - edge + 0.16, 0.01, shaded(gold[1], 0.95));
    }
  } else {
    const { x0, x1, z0, z1 } = all;
    border(x0, z0, x1, z0 + edge);
    border(x0, z1 - edge, x1, z1);
    border(x0, z0 + edge, x0 + edge, z1 - edge);
    border(x1 - edge, z0 + edge, x1, z1 - edge);
    line(grown(all, -edge + 0.16), 0.16);
  }
  if (sun)
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const far = sun * (i % 2 ? 0.66 : 1);
      const spot = (angle: number, d: number): Flat => [Math.sin(angle) * d, Math.cos(angle) * d];
      const color = i % 2 ? shaded(honey[1], 0.72) : shaded(gold[0], 0.82);
      top(
        [spot(a - 0.1, sun * 0.42), spot(a, far), spot(a + 0.1, sun * 0.42)],
        0.016 + (i % 2) * 0.004,
        color,
      );
    }
  for (const pit of pits) pitWalls(shape, pit, down, rng, border, line, all);
  const g = new Group();
  g.add(new Mesh(shape.done(), paint));
  return bake(g);
}
const around6 = (x: number, z: number, r: number): Flat[] =>
  Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2;
    return [x + Math.sin(a) * r, z + Math.cos(a) * r] as const;
  });
/** The sides of a pit. A deep one has a gallery on every floor, with light in it. */
function pitWalls(
  shape: Shape,
  pit: Rect,
  down: number,
  rng: Rng,
  border: (x0: number, z0: number, x1: number, z1: number) => void,
  line: (rect: Rect, t: number, y?: number) => void,
  all: Rect,
): void {
  const { x0, x1, z0, z1 } = pit;
  const rim = 0.45;
  const [left, right] = [Math.max(all.x0, x0 - rim), Math.min(all.x1, x1 + rim)];
  border(left, z0 - rim, right, z0);
  border(left, z1, right, z1 + rim);
  if (left < x0) border(left, z0, x0, z1);
  if (right > x1) border(x1, z0, right, z1);
  line({ x0: x0 - 0.1, x1: x1 + 0.1, z0: z0 - 0.1, z1: z1 + 0.1 }, 0.1);
  const isDeep = down > 4;
  const levels = isDeep ? Math.round(down / 5) : 1;
  const high = down / levels;
  const corners: [Flat, Flat][] = [
    [
      [x0, z0],
      [x1, z0],
    ],
    [
      [x1, z0],
      [x1, z1],
    ],
    [
      [x1, z1],
      [x0, z1],
    ],
    [
      [x0, z1],
      [x0, z0],
    ],
  ];
  for (let level = 0; level < levels; level++) {
    const y = -level * high;
    const dim = 1 - (level / levels) * 0.5;
    for (const [a, b] of corners) {
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const count = Math.max(1, Math.round(long / 2));
      const [ux, uz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
      // Into the pit.
      const [nx, nz] = [-uz, ux];
      const spot = (d: number, h: number, out = 0): Triple => [
        a[0] + ux * d + nx * out,
        h,
        a[1] + uz * d + nz * out,
      ];
      const face = (d0: number, d1: number, low: number, up: number, out: number, color: Color) =>
        shape.quad(spot(d0, low, out), spot(d1, low, out), spot(d1, up, out), spot(d0, up, out), color);
      for (let i = 0; i < count; i++) {
        const [d0, d1] = [(i / count) * long, ((i + 1) / count) * long];
        const tone = shaded(stone, dim * rng.range(0.66, 0.84));
        face(d0, d1, y - high, y, 0, tone);
        if (!isDeep) continue;
        // An arch with somebody's lamp behind it, and a belt of gold above.
        const [m, w] = [(d0 + d1) / 2, (d1 - d0) * 0.34];
        const lit = (i * 3 + level * 2) % 4 !== 1;
        const arch = (half: number, top: number, out: number, color: Color) => {
          const foot = y - high + 0.3;
          face(m - half, m + half, foot, top - half, out, color);
          const [low, tip] = [top - half, half * 0.45];
          shape.quad(
            spot(m - half, low, out),
            spot(m + half, low, out),
            spot(m + tip, top, out),
            spot(m - tip, top, out),
            color,
          );
        };
        arch(w + 0.14, y - 1.75, 0.03, shaded(pale, dim * 0.9));
        arch(w, y - 1.9, 0.05, lit ? shaded(honey[2], 1.3) : shaded(ink, 1));
        if (lit) arch(w * 0.62, y - 2.25, 0.07, shaded(honey[1], 1.6));
        face(d0, d1, y - 1.5, y - 1.2, 0.06, shaded(gold[1], dim));
      }
      if (isDeep) {
        // A ledge that somebody could walk on.
        const far = 1;
        shape.quad(
          spot(0, y - high, 0),
          spot(0, y - high, far),
          spot(long, y - high, far),
          spot(long, y - high, 0),
          shaded(floor, dim * 0.9),
        );
        face(0, long, y - high - 0.3, y - high, far, shaded(gold[0], dim));
      }
    }
  }
  const bottom = isDeep ? shaded(honey[2], 1.2) : shaded(floor, 0.5);
  shape.quad([x0, -down, z0], [x0, -down, z1], [x1, -down, z1], [x1, -down, z0], bottom);
  if (!isDeep) return;
  // A sun of gold at the bottom, far below.
  const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const spot = (angle: number, d: number): Triple => [
      mx + Math.sin(angle) * d,
      0.05 - down,
      mz + Math.cos(angle) * d,
    ];
    shape.fan([spot(a - 0.17, 2), spot(a, i % 2 ? 4 : 5.6), spot(a + 0.17, 2)], shaded(gold[0], 1.5));
    shape.fan([[mx, 0.06 - down, mz], spot(a - 0.2, 2), spot(a + 0.2, 2)], shaded(honey[0], 1.6));
  }
}
