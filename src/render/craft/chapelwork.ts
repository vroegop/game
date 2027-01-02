import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  LatheGeometry,
  type Material,
  Mesh,
  MeshBasicMaterial,
  Vector2,
} from 'three';
import type { BellSign, Rect } from '../../core/dungeon/plan';
import { Rng } from '../../core/rng';
import { bake, type Part } from '../engine/geometry';
import { paint } from '../engine/paint';
import { palette } from '../palette';
import { block, shapes, smooth, type Triple } from './block';
import { roundShield, shaded, Shape, sign, target, targetSign } from './cellar';
import type { HallThing } from './halls';
import { between, sweep } from './sweep';

// What the Sunken Chapel is made of: pale stone that somebody carved, colored glass, and bells.

type Plaque = BellSign | 'tide' | 'alarm';
export type ChapelThing =
  | ('lancet' | 'songFrame' | 'pew' | 'ford' | 'raft' | 'giant' | 'roofBeam' | 'chandelier')
  | ('bell' | 'bellTide' | 'bellAlarm' | 'bellStand' | 'bellFrame')
  | `glass-${BellSign}`
  | `plaque-${Plaque}`;

/** Glass has a light of its own behind it, so the lamps of a hall change nothing about it. */
export const glass = new MeshBasicMaterial({ name: 'glass', vertexColors: true });

const WIDE = 4;
const HIGH = 4;
const { stone } = palette.halls.chapel;
const { signs, panes, lead, bronze, copper, brass, frame, wood, tide, alarm } = palette.sunkenChapel;
const { pale, deep, candle: wax } = palette.sunkenChapel;
/** Where the bell hangs in its stand, and its sign above that. */
export const BELLS = { high: 2.02, sign: 2.72, alarm: 2.5, alarmSign: 3.3 } as const;

/** A pointed arch around x = 0, from its left foot to its right one. */
function pointed(w: number, foot: number, spring: number, rise: number, steps = 5): [number, number][] {
  // Both sides are part of a circle whose middle lies on the other side.
  const c = (rise * rise - w * w) / (2 * w);
  const r = w + c;
  const end = Math.acos(c / r);
  const left: [number, number][] = [[-w, foot]];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * end;
    left.push([c - Math.cos(a) * r, spring + Math.sin(a) * r]);
  }
  return [
    ...left,
    ...left
      .slice(0, -1)
      .reverse()
      .map(([x, y]): [number, number] => [-x, y]),
  ];
}
interface Moulding {
  x?: number;
  w: number;
  foot: number;
  spring: number;
  rise: number;
  /** How wide the stone around the opening is. */
  thick: number;
  front: number;
  back: number;
  color: Color;
  steps?: number;
}
/** Stone around an opening, with its front, its inner side and its outer side. */
function moulding(shape: Shape, { x = 0, thick, front, back, color, ...way }: Moulding): void {
  const { w, foot, spring, rise, steps } = way;
  const inner = pointed(w, foot, spring, rise, steps);
  const outer = pointed(w + thick, foot, spring, rise + thick * 1.3, steps);
  const [side, far] = [color.clone().multiplyScalar(0.62), color.clone().multiplyScalar(0.8)];
  for (let i = 0; i < inner.length - 1; i++) {
    const [[ax, ay], [bx, by]] = [inner[i]!, inner[i + 1]!];
    const [[cx, cy], [dx, dy]] = [outer[i]!, outer[i + 1]!];
    const tone = color.clone().multiplyScalar(i % 2 ? 0.95 : 1.06);
    shape.quad([x + ax, ay, front], [x + bx, by, front], [x + dx, dy, front], [x + cx, cy, front], tone);
    shape.quad([x + ax, ay, back], [x + bx, by, back], [x + bx, by, front], [x + ax, ay, front], side);
    shape.quad([x + cx, cy, front], [x + dx, dy, front], [x + dx, dy, back], [x + cx, cy, back], far);
  }
}
/** What fills an arch: flat, in one color. */
function panel(shape: Shape, x: number, points: readonly [number, number][], z: number, color: Color): void {
  const middle: Triple = [x, points[0]![1], z];
  for (let i = points.length - 1; i > 0; i--) {
    const [[ax, ay], [bx, by]] = [points[i]!, points[i - 1]!];
    shape.fan([middle, [x + ax, ay, z], [x + bx, by, z]], color);
  }
}
/** Rows of cut stones. */
export function ashlar(
  shape: Shape,
  rng: Rng,
  [y0, y1]: readonly [number, number],
  z: number,
  rows: number,
  tone: string = stone,
): void {
  shape.quad(
    [-WIDE / 2, y0, z - 0.02],
    [WIDE / 2, y0, z - 0.02],
    [WIDE / 2, y1, z - 0.02],
    [-WIDE / 2, y1, z - 0.02],
    shaded(tone, 0.5),
  );
  const high = (y1 - y0) / rows;
  const gap = 0.028;
  for (let row = 0; row < rows; row++) {
    const cuts = row % 2 ? [-2, -1.05, 0.2, 1.1, 2] : [-2, -0.55, 0.6, 2];
    const [low, top] = [y0 + row * high + gap, y0 + (row + 1) * high - gap];
    for (let i = 1; i < cuts.length; i++) {
      const [x0, x1] = [cuts[i - 1]! + gap, cuts[i]! - gap];
      const color = shaded(tone, rng.range(0.82, 1.06));
      shape.quad([x0, low, z], [x1, low, z], [x1, top, z], [x0, top, z], color);
    }
  }
}
const box = (g: Group, color: string, at: Triple, size: Triple, worn?: number) =>
  block(g, shapes.box, { color, at, size, ...(worn !== undefined && { worn }) });
const rod = (g: Group, color: string, at: Triple, size: Triple, turn?: Triple) =>
  block(g, shapes.cylinder, { color, at, size, ...(turn && { turn }) });
/** Three thin shafts side by side, with a foot and a head. */
function cluster(g: Group, x: number, z: number, y0: number, y1: number, r: number, isFar = false): void {
  const middle = (y0 + y1) / 2;
  const high = y1 - y0;
  if (isFar) return void box(g, stone, [x, middle, z], [r * 2.2, high, r * 2.2], 0.05);
  rod(g, pale, [x, middle, z], [r, high, r]);
  for (const side of [-1, 1])
    rod(g, stone, [x + side * r * 1.15, middle, z - r * 0.55], [r * 0.6, high, r * 0.6]);
}
function done(g: Group, shape: Shape, material: Material = paint): Group {
  g.add(new Mesh(shape.done(), material));
  return g;
}

/** The stone that every wall has: blocks, a plinth, a ledge, and half a pillar at both sides. */
function masonry(seed: number, hasPillars = true): { g: Group; shape: Shape } {
  const g = new Group();
  const shape = new Shape();
  ashlar(shape, new Rng(seed), [0, HIGH], 0.06, 5);
  box(g, deep, [0, HIGH / 2, -0.2], [WIDE + 0.06, HIGH, 0.44], 0);
  box(g, stone, [0, 0.2, 0.16], [WIDE + 0.04, 0.4, 0.28]);
  box(g, pale, [0, HIGH - 0.14, 0.18], [WIDE + 0.04, 0.2, 0.34]);
  if (hasPillars) {
    for (const side of [-1, 1]) {
      cluster(g, side * 1.92, 0.24, 0.3, HIGH - 0.2, 0.14);
      box(g, pale, [side * 1.92, 0.32, 0.26], [0.56, 0.24, 0.5]);
      box(g, pale, [side * 1.92, HIGH - 0.34, 0.26], [0.56, 0.24, 0.5]);
    }
  }
  return { g, shape };
}
const plain = () => {
  const { g, shape } = masonry(3);
  return bake(done(g, shape));
};
/** Two small arches side by side, in which nothing stands. */
function arcade(): readonly Part[] {
  const { g, shape } = masonry(5);
  for (const x of [-0.82, 0.82]) {
    const way = { w: 0.6, foot: 0.5, spring: 1.9, rise: 1 };
    panel(shape, x, pointed(way.w, way.foot, way.spring, way.rise), 0.09, shaded(deep, 0.72));
    moulding(shape, { ...way, x, thick: 0.15, front: 0.24, back: 0.07, color: new Color(pale) });
  }
  return bake(done(g, shape));
}
function candle(g: Group, x: number, y: number, z: number, high: number): void {
  rod(g, wax, [x, y + high / 2, z], [0.07, high, 0.07]);
  block(g, shapes.ball, {
    ...{ color: palette.halls.chapel.flame[1], at: [x, y + high + 0.1, z], size: [0.055, 0.12, 0.055] },
    fade: 0,
  });
}
/** Somebody in a long robe, with folded hands. */
function saint(g: Group, y: number, z: number): void {
  const robe = smooth(
    new LatheGeometry(
      [
        [0, 0],
        [0.42, 0.02],
        [0.36, 0.5],
        [0.27, 1],
        [0.33, 1.28],
        [0.2, 1.5],
        [0, 1.56],
      ].map(([r, high]) => new Vector2(r, high)),
      9,
    ),
  );
  block(g, robe, { color: pale, at: [0, y, z], size: [1, 1, 0.8] });
  block(g, shapes.ball, { color: stone, at: [0, y + 1.7, z + 0.02], size: [0.24, 0.3, 0.25] });
  block(g, shapes.ball, { color: deep, at: [0, y + 1.66, z + 0.12], size: [0.16, 0.2, 0.17], fade: 0 });
  block(g, shapes.ball, { color: pale, at: [0, y + 1.05, z + 0.3], size: [0.24, 0.15, 0.15] });
}
/** A saint in a niche, with candles at the feet. */
function shrine(): readonly Part[] {
  const { g, shape } = masonry(7);
  const way = { w: 0.86, foot: 0.5, spring: 2.1, rise: 1.25 };
  panel(shape, 0, pointed(way.w, way.foot, way.spring, way.rise), 0.09, shaded(deep, 0.6));
  moulding(shape, { ...way, thick: 0.2, front: 0.34, back: 0.07, color: new Color(pale) });
  box(g, pale, [0, 0.5, 0.42], [1.9, 0.26, 0.72]);
  saint(g, 0.62, 0.34);
  for (const [x, high] of [
    [-0.72, 0.3],
    [-0.5, 0.18],
    [0.55, 0.24],
    [0.76, 0.14],
  ] as const)
    candle(g, x, 0.62, 0.6, high);
  return bake(done(g, shape));
}

// ---------- Glass ----------

const halfAt = (points: readonly [number, number][], y: number): number => {
  const left = points.slice(0, (points.length + 1) / 2);
  for (let i = 1; i < left.length; i++) {
    const [[ax, ay], [bx, by]] = [left[i - 1]!, left[i]!];
    if (y <= by) return -(ax + ((bx - ax) * (y - ay)) / (by - ay || 1));
  }
  return 0;
};
interface Glazing {
  x?: number;
  w: number;
  foot: number;
  spring: number;
  rise: number;
  z: number;
  across: number;
  down: number;
  colorAt: (row: number, k: number, y: number) => Color;
}
/** Panes between strips of lead, which get narrower where the window does. */
function glaze(shape: Shape, { x = 0, z, across, down, colorAt, ...way }: Glazing): void {
  const points = pointed(way.w, way.foot, way.spring, way.rise, 8);
  panel(shape, x, points, z - 0.015, new Color(lead));
  const high = way.spring + way.rise - way.foot;
  for (let row = 0; row < down; row++) {
    const [y0, y1] = [way.foot + (row / down) * high + 0.035, way.foot + ((row + 1) / down) * high - 0.035];
    const [low, top] = [halfAt(points, y0), halfAt(points, y1)];
    for (let k = 0; k < across; k++) {
      const at = (i: number, half: number, inset: number) => ((i / across) * 2 - 1) * half + inset;
      const color = colorAt(row, k, (y0 + y1) / 2);
      const [a, b] = [at(k, low, 0.035), at(k + 1, low, -0.035)];
      const [d, c] = [at(k, top, 0.03), at(k + 1, top, -0.03)];
      if (b <= a) continue;
      if (c <= d)
        shape.fan(
          [
            [x + a, y0, z],
            [x + b, y0, z],
            [x + (c + d) / 2, y1, z],
          ],
          color,
        );
      else shape.quad([x + a, y0, z], [x + b, y0, z], [x + c, y1, z], [x + d, y1, z], color);
    }
  }
}
/** The sign itself, flat, around its middle. */
function emblem(shape: Shape, kind: Plaque, [x, y, z]: Triple, r: number, color: Color): void {
  const at = (a: number, far: number): Triple => [x + Math.sin(a) * far * r, y + Math.cos(a) * far * r, z];
  const ring = (n: number, far: (i: number) => number) =>
    Array.from({ length: n }, (_, i) => at((-i / n) * Math.PI * 2, far(i)));
  switch (kind) {
    case 'sun':
      shape.fan(
        ring(14, () => 0.48),
        color,
      );
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        shape.fan([at(a, i % 2 ? 0.86 : 1), at(a - 0.27, 0.56), at(a + 0.27, 0.56)], color);
      }
      return;
    case 'moon':
      for (let i = 0; i < 12; i++) {
        // Between a large circle and a smaller one beside it.
        const arc = (k: number): [Triple, Triple] => {
          const a = Math.PI * (0.14 + (1.72 * k) / 12);
          const outer: Triple = [x - Math.sin(a) * r * 0.9 + r * 0.16, y + Math.cos(a) * r * 0.9, z];
          const inner: Triple = [x - Math.sin(a) * r * 0.56 + r * 0.42, y + Math.cos(a) * r * 0.72, z];
          return [outer, inner];
        };
        const [[a, b], [c, d]] = [arc(i), arc(i + 1)];
        shape.quad(a, c, d, b, color);
      }
      return;
    case 'star':
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        shape.fan([at(a, 1), at(a - Math.PI / 5, 0.42), [x, y, z], at(a + Math.PI / 5, 0.42)], color);
      }
      return;
    case 'drop':
      shape.fan(
        Array.from({ length: 13 }, (_, i): Triple => {
          const a = Math.PI * 0.32 + (i / 12) * Math.PI * 1.36;
          return [x - Math.sin(a) * r * 0.6, y - r * 0.28 + Math.cos(a) * r * 0.6, z];
        }).concat([[x, y + r, z]]),
        color,
      );
      return;
    case 'tide':
      for (const row of [0.34, -0.1, -0.54])
        for (let i = 0; i < 10; i++) {
          const wave = (k: number): Triple => [
            x + (k / 5 - 1) * r * 0.86,
            y + row * r + Math.sin(k * 1.25) * 0.14 * r,
            z,
          ];
          const [[ax, ay], [bx, by]] = [wave(i), wave(i + 1)];
          const t = r * 0.16;
          shape.quad([ax, ay, z], [bx, by, z], [bx, by + t, z], [ax, ay + t, z], color);
        }
      return;
    case 'alarm': {
      const side = [
        [0, 0.9],
        [-0.2, 0.82],
        [-0.42, 0.3],
        [-0.48, -0.2],
        [-0.78, -0.55],
      ] as const;
      for (const way of [1, -1] as const)
        for (let i = 1; i < side.length; i++) {
          const [[ax, ay], [bx, by]] = [side[i - 1]!, side[i]!];
          const points: Triple[] = [
            [x + ax * r * way, y + ay * r, z],
            [x + bx * r * way, y + by * r, z],
            [x, y + by * r, z],
            [x, y + ay * r, z],
          ];
          shape.fan(way > 0 ? points : points.reverse(), color);
        }
      shape.fan(
        Array.from({ length: 8 }, (_, i): Triple => {
          const a = (-i / 8) * Math.PI * 2;
          return [x + Math.sin(a) * r * 0.2, y - r * 0.78 + Math.cos(a) * r * 0.2, z];
        }),
        color,
      );
    }
  }
}
const disc = (shape: Shape, [x, y, z]: Triple, r: number, color: Color) =>
  shape.fan(
    Array.from({ length: 24 }, (_, i): Triple => {
      const a = (-i / 24) * Math.PI * 2;
      return [x + Math.sin(a) * r, y + Math.cos(a) * r, z];
    }),
    color,
  );

const TALL = { w: 1.22, foot: 0.55, spring: 5.1, rise: 2.1 } as const;
/** Stone around a window that is four times as high as the hero. */
function tallFrame(): { g: Group; shape: Shape } {
  const g = new Group();
  const shape = new Shape();
  ashlar(shape, new Rng(9), [0, HIGH * 2], 0.06, 8);
  box(g, deep, [0, HIGH, -0.2], [WIDE + 0.06, HIGH * 2, 0.44], 0);
  moulding(shape, { ...TALL, thick: 0.3, front: 0.3, back: 0.07, color: new Color(pale), steps: 6 });
  moulding(shape, {
    ...{ ...TALL, w: TALL.w + 0.3, rise: TALL.rise + 0.4 },
    ...{ thick: 0.16, front: 0.2, back: 0.07, color: new Color(stone), steps: 6 },
  });
  box(g, pale, [0, 0.46, 0.3], [3.2, 0.2, 0.5]);
  for (const side of [-1, 1]) cluster(g, side * 1.92, 0.24, 0, HIGH * 2, 0.14, true);
  return { g, shape };
}
/** A window of many colors, in which the light falls from the top. */
function lancet(): readonly Part[] {
  const { g, shape } = tallFrame();
  const panesOf = new Shape();
  const rng = new Rng(12);
  glaze(panesOf, {
    ...{ ...TALL, z: 0.1, across: 4, down: 12 },
    colorAt: (row, k) => {
      const spot = Math.abs(((row + 1) % 6) - 3) + Math.abs(k - 1.5);
      const id = spot < 1.1 ? 5 : spot < 2.1 ? 3 : spot < 3.1 ? 4 : (row + k) % 2 ? 0 : 2;
      return shaded(panes[id], rng.range(0.5, 0.72) * (0.8 + row * 0.04));
    },
  });
  done(g, panesOf, glass);
  return bake(done(g, shape));
}
/** The glass of a window that tells a part of a song. Only its sign says which one. */
function songGlass(kind: BellSign): readonly Part[] {
  const g = new Group();
  const shape = new Shape();
  const rng = new Rng(kind.length + 3);
  const [light, dark] = signs[kind];
  glaze(shape, {
    ...{ ...TALL, z: 0.1, across: 4, down: 11 },
    colorAt: (row, k) =>
      new Color(dark)
        .lerp(new Color(light), (row + k) % 3 ? 0.06 : 0.3)
        .multiplyScalar(rng.range(0.62, 0.86)),
  });
  const at = [0, 2.05, 0.13] as const;
  disc(shape, at, 1.18, new Color(light));
  disc(shape, [0, 2.05, 0.14], 1.08, shaded(dark, 0.34));
  emblem(shape, kind, [0, 2.05, 0.15], 0.92, new Color(light));
  return bake(done(g, shape, glass));
}
/** A disc that hangs above a bell, with the same sign as a window. It is the same from behind. */
function plaque(kind: Plaque): readonly Part[] {
  const g = new Group();
  const shape = new Shape();
  const [light, dark] = kind === 'tide' ? tide : kind === 'alarm' ? alarm : signs[kind];
  disc(shape, [0, 0, 0], 0.52, new Color(light));
  disc(shape, [0, 0, 0.01], 0.45, shaded(dark, 0.3));
  emblem(shape, kind, [0, 0, 0.02], 0.38, new Color(light));
  return bake(done(g, shape, glass));
}

// ---------- Walls higher up ----------

/** The next row of arches, seen from far below. */
function gallery(): readonly Part[] {
  const g = new Group();
  const shape = new Shape();
  ashlar(shape, new Rng(4), [0, HIGH], 0.06, 4);
  box(g, deep, [0, HIGH / 2, -0.2], [WIDE + 0.06, HIGH, 0.44], 0);
  for (const x of [-1.08, 0, 1.08]) {
    const way = { w: 0.36, foot: 0.7, spring: 2, rise: 0.66, steps: 3 };
    panel(shape, x, pointed(way.w, way.foot, way.spring, way.rise, 3), 0.085, shaded(deep, 0.55));
    moulding(shape, { ...way, x, thick: 0.13, front: 0.22, back: 0.07, color: new Color(pale) });
  }
  box(g, pale, [0, 0.6, 0.2], [WIDE + 0.04, 0.18, 0.4], 0);
  box(g, pale, [0, 3.5, 0.18], [WIDE + 0.04, 0.16, 0.32], 0);
  for (const side of [-1, 1]) cluster(g, side * 1.92, 0.24, 0, HIGH, 0.14, true);
  return bake(done(g, shape));
}
/** Where the vault began. Its ribs still lean over the hall, and what they carried is gone. */
function vault(): readonly Part[] {
  const g = new Group();
  const shape = new Shape();
  ashlar(shape, new Rng(6), [0, 3], 0.06, 3);
  box(g, deep, [0, 1.5, -0.2], [WIDE + 0.06, 3, 0.44], 0);
  const tone = new Color(pale);
  for (const x of [-1.92, 1.92])
    g.add(
      sweep({
        path: [
          [x, -0.2, 0.2],
          [x * 0.98, 1.4, 0.4],
          [x * 0.9, 2.8, 1.2],
          [x * 0.72, 3.7, 2.5],
        ],
        ...{ wide: between(0.24, 0.22, 0.2, 0.15), across: [1, 0, 0], rings: 5, sides: 4 },
        color: (along) => tone.clone().multiplyScalar(0.95 - along * 0.25),
      }),
    );
  return bake(done(g, shape));
}

// ---------- Doors and pillars ----------

function gateway(): readonly Part[] {
  const g = new Group();
  const shape = new Shape();
  const way = { w: 1.06, foot: 0, spring: 1.8, rise: 1.32 };
  const points = pointed(way.w, way.foot, way.spring, way.rise, 6);
  const tone = shaded(stone, 0.96);
  for (const [z, look] of [
    [0.34, 1],
    [-0.34, -1],
  ] as const) {
    const face = (a: Triple, b: Triple, c: Triple, d: Triple) =>
      look > 0 ? shape.quad(a, b, c, d, tone) : shape.quad(d, c, b, a, tone);
    for (const side of [-1, 1]) {
      const [x0, x1] = side < 0 ? [-2, -way.w] : [way.w, 2];
      face([x0, 0, z], [x1, 0, z], [x1, HIGH, z], [x0, HIGH, z]);
    }
    for (let i = 1; i < points.length - 2; i++) {
      const [[ax, ay], [bx, by]] = [points[i]!, points[i + 1]!];
      face([ax, ay, z], [bx, by, z], [bx, HIGH, z], [ax, HIGH, z]);
    }
  }
  moulding(shape, { ...way, thick: 0.24, front: 0.6, back: -0.6, color: new Color(pale), steps: 6 });
  moulding(shape, {
    ...{ ...way, w: way.w + 0.24, rise: way.rise + 0.3 },
    ...{ thick: 0.18, front: 0.48, back: -0.48, color: new Color(stone), steps: 6 },
  });
  for (const z of [-0.42, 0.42]) {
    box(g, pale, [0, HIGH - 0.14, z], [WIDE + 0.04, 0.22, 0.3]);
    for (const side of [-1, 1]) box(g, pale, [side * 1.86, 1.95, z], [0.3, 3.9, 0.3]);
  }
  // A stone with a light in it, right above the point.
  box(g, pale, [0, 3.34, 0.56], [0.5, 0.5, 0.24]);
  block(g, shapes.ball, {
    color: palette.halls.chapel.flame[0],
    at: [0, 3.34, 0.68],
    size: [0.15, 0.15, 0.08],
    fade: 0,
  });
  return bake(done(g, shape));
}
/** Four shafts around a fifth. */
function pier(): readonly Part[] {
  const g = new Group();
  box(g, stone, [0, 0.16, 0], [1.3, 0.32, 1.3]);
  rod(g, pale, [0, 0.42, 0], [0.56, 0.22, 0.56]);
  rod(g, stone, [0, 2, 0], [0.34, 3.2, 0.34]);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    rod(g, pale, [Math.sin(a) * 0.34, 2, Math.cos(a) * 0.34], [0.14, 3.2, 0.14]);
  }
  rod(g, pale, [0, 3.56, 0], [0.56, 0.2, 0.56]);
  box(g, stone, [0, 3.84, 0], [1.2, 0.36, 1.2]);
  return bake(g);
}
function stair(): readonly Part[] {
  const g = new Group();
  box(g, stone, [0, -0.45, 0], [4, 0.9, 0.56]);
  box(g, palette.halls.chapel.cloth[0], [0, 0.012, 0], [1.5, 0.05, 0.6], 0);
  for (const x of [-0.86, 0.86]) box(g, palette.sunkenChapel.brass[1], [x, 0.012, 0], [0.16, 0.06, 0.6], 0);
  return bake(g);
}

// ---------- Bells ----------

const PROFILE = [
  [0, 0],
  [0.34, -0.02],
  [0.46, -0.14],
  [0.52, -0.42],
  [0.6, -0.78],
  [0.76, -1.1],
  [1, -1.32],
  [1.02, -1.44],
  [0.88, -1.44],
  [0.62, -1.02],
  [0.42, -0.3],
  [0, -0.2],
] as const;
/** A bell that hangs from its own top. `r` is half of how wide its mouth is. */
function bell([light, dark]: readonly [string, string], r: number, sides = 12): Group {
  const g = new Group();
  const shape = smooth(
    new LatheGeometry(
      // From its foot up, so that its skin looks outwards.
      PROFILE.map(([x, y]) => new Vector2(x * r, y * r)).reverse(),
      sides,
    ),
  );
  block(g, shape, { color: light, at: [0, -0.16 * r, 0], size: [1, 1, 1], fade: 0.2 });
  for (const [y, wide] of [
    [-0.46, 0.55],
    [-1.28, 0.99],
  ] as const)
    block(g, shapes.cylinder, {
      ...{ color: dark, at: [0, (y - 0.16) * r, 0], size: [wide * r, 0.09 * r, wide * r] },
      worn: 0,
    });
  rod(g, dark, [0, -0.07 * r, 0], [0.14 * r, 0.26 * r, 0.14 * r]);
  rod(g, dark, [0, -1.3 * r, 0], [0.07 * r, 0.7 * r, 0.07 * r]);
  block(g, shapes.ball, { color: dark, at: [0, -1.68 * r, 0], size: [0.18 * r, 0.18 * r, 0.18 * r] });
  return g;
}
/** Two posts and a beam, on a round stone. */
function bellStand(): readonly Part[] {
  const g = new Group();
  const [iron, light] = frame;
  rod(g, pale, [0, 0.06, 0], [0.98, 0.14, 0.98]);
  rod(g, stone, [0, 0.17, 0], [0.78, 0.12, 0.78]);
  for (const side of [-1, 1]) {
    box(g, wood[0], [side * 0.68, 1.15, 0], [0.15, 1.95, 0.17]);
    box(g, iron, [side * 0.68, 0.3, 0], [0.22, 0.2, 0.24]);
    block(g, shapes.ball, { color: bronze[0], at: [side * 0.68, 2.36, 0], size: [0.1, 0.13, 0.1] });
  }
  box(g, wood[1], [0, 2.14, 0], [1.78, 0.17, 0.2]);
  rod(g, light, [0, 2.3, 0], [0.04, 0.3, 0.04]);
  return bake(g);
}
/** A larger one of iron, for the bells that stop a fight. */
function bellFrame(): readonly Part[] {
  const g = new Group();
  const [iron, light] = frame;
  rod(g, pale, [0, 0.08, 0], [1.2, 0.18, 1.2]);
  rod(g, stone, [0, 0.22, 0], [0.98, 0.16, 0.98]);
  for (const side of [-1, 1]) {
    for (const z of [-1, 1])
      block(g, shapes.box, {
        color: iron,
        at: [side * 0.84, 1.45, z * 0.2],
        size: [0.13, 2.6, 0.13],
        turn: [z * -0.13, 0, 0],
      });
    box(g, light, [side * 0.84, 1.1, 0], [0.11, 0.1, 0.55]);
    box(g, brass[1], [side * 0.84, 2.7, 0], [0.24, 0.24, 0.3]);
  }
  box(g, light, [0, 2.7, 0], [1.9, 0.17, 0.2]);
  rod(g, light, [0, 2.88, 0], [0.045, 0.34, 0.045]);
  return bake(g);
}
/** The bell that fell through the roof. It lies on its side in the water, and nobody could lift it. */
function giant(): readonly Part[] {
  const g = new Group();
  const one = bell(copper, 4.3, 28);
  // Cracked from its mouth up, and light of the moon shows through.
  const shape = new Shape();
  const at = (a: number, y: number, far: number): Triple => [Math.sin(a) * far, y, Math.cos(a) * far];
  const crack = [
    [0.02, -6.85, 4.44, 0.13],
    [0.13, -5.7, 3.5, 0.1],
    [0.02, -4.7, 2.86, 0.08],
    [0.14, -3.6, 2.52, 0.05],
    [0.06, -2.7, 2.38, 0.01],
  ] as const;
  for (let i = 1; i < crack.length; i++) {
    const [[a, y, far, half], [b, top, less, thin]] = [crack[i - 1]!, crack[i]!];
    shape.quad(
      at(a - half, y, far),
      at(a + half, y, far),
      at(b + thin, top, less),
      at(b - thin, top, less),
      new Color(lead),
    );
  }
  one.add(new Mesh(shape.done(), paint));
  // Signs all around it, as on the bells of the songs.
  (['sun', 'moon', 'star', 'drop'] as const).forEach((kind, i) => {
    const holder = new Shape();
    emblem(holder, kind, [0, 0, 0], 0.62, new Color(brass[0]));
    const mesh = new Mesh(holder.done(), paint);
    const a = [-0.95, -0.42, 0.48, 1][i]!;
    mesh.position.set(Math.sin(a) * 2.62, -3.5, Math.cos(a) * 2.62);
    mesh.rotation.set(0.12, a, 0, 'YXZ');
    one.add(mesh);
  });
  // It lies with its mouth to the left and a little to who looks at it.
  one.rotation.set(0.16, 0.2, -0.5, 'YXZ');
  one.position.set(2, 6.1, 0);
  g.add(one);
  return bake(g);
}

/** A drum that lies on its side: the skin looks up and ahead. */
export function drum(): readonly Part[] {
  const g = new Group();
  const [red, skin, gold] = palette.sunkenChapel.drum;
  rod(g, red, [0, 0, 0], [0.42, 0.44, 0.42]);
  rod(g, skin, [0, 0.23, 0], [0.38, 0.05, 0.38]);
  for (const y of [-0.2, 0.2]) rod(g, gold, [0, y, 0], [0.46, 0.08, 0.46]);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    block(g, shapes.box, {
      ...{ color: skin, at: [Math.sin(a) * 0.42, 0, Math.cos(a) * 0.42], size: [0.045, 0.42, 0.045] },
      turn: [0, a, i % 2 ? 0.35 : -0.35],
      worn: 0,
    });
  }
  for (const side of [-1, 1]) box(g, wood[0], [side * 0.3, 0.42, -0.34], [0.08, 0.1, 0.62], 0);
  return bake(g);
}
/** What it is struck with. */
export function mallet(): readonly Part[] {
  const g = new Group();
  rod(g, wood[1], [0, 0.3, 0], [0.05, 0.8, 0.05]);
  block(g, shapes.ball, { color: palette.sunkenChapel.drum[1], at: [0, 0.74, 0], size: [0.17, 0.2, 0.17] });
  rod(g, palette.sunkenChapel.drum[0], [0, 0.6, 0], [0.1, 0.08, 0.1]);
  return bake(g);
}

// ---------- What stands in the halls ----------

/** A bench. They all look the same way. */
function pew(): readonly Part[] {
  const g = new Group();
  const [dark, light] = wood;
  box(g, light, [0, 0.52, 0.06], [2.7, 0.12, 0.56]);
  box(g, dark, [0, 0.95, 0.38], [2.7, 0.62, 0.1]);
  box(g, light, [0, 1.3, 0.38], [2.84, 0.12, 0.18]);
  for (const side of [-1, 1]) {
    box(g, dark, [side * 1.36, 0.55, 0.14], [0.14, 1.1, 0.72]);
    block(g, shapes.ball, { color: light, at: [side * 1.36, 1.2, 0.2], size: [0.12, 0.14, 0.14] });
  }
  return bake(g);
}
/** Stones in the water, which somebody can walk over when they lie dry. Its top is at 0. */
function ford(): readonly Part[] {
  const g = new Group();
  const rng = new Rng(8);
  for (const x of [-0.92, 0.92])
    for (const z of [-0.62, 0.62]) {
      const size = rng.range(0.78, 0.9);
      block(g, shapes.cylinder, {
        ...{ color: rng.chance(0.5) ? pale : stone, ends: pale },
        at: [x + rng.range(-0.08, 0.08), -0.55, z + rng.range(-0.06, 0.06)],
        size: [size, 1.1, size * 0.72],
        turn: [0, rng.range(-0.4, 0.4), 0],
        worn: 0.1,
      });
    }
  return bake(g);
}
/** Planks that go up and down with the water. */
function raft(): readonly Part[] {
  const g = new Group();
  const rng = new Rng(5);
  for (let i = 0; i < 6; i++)
    box(
      g,
      wood[i % 2]!,
      [-1.5 + i * 0.6, -0.1, rng.range(-0.1, 0.1)],
      [0.55, 0.18, 1.02 * 2 + rng.range(-0.1, 0.1)],
    );
  for (const z of [-0.66, 0.66]) box(g, wood[0], [0, 0.03, z], [3.6, 0.1, 0.2]);
  for (const x of [-1.72, 1.72]) rod(g, copper[1], [x, -0.24, 0], [0.24, 1.9, 0.24], [Math.PI / 2, 0, 0]);
  return bake(g);
}
/** What held the roof. */
function roofBeam(): readonly Part[] {
  const g = new Group();
  box(g, wood[0], [0, 0, 0], [0.5, 0.5, 6.4]);
  for (const z of [-2, 0.4]) box(g, frame[0], [0, 0, z], [0.58, 0.58, 0.26]);
  block(g, shapes.lump, { color: wood[1], at: [0, 0, 3.2], size: [0.28, 0.28, 0.5] });
  return bake(g);
}
/** A ring of candles on an arm. */
function chandelier(): readonly Part[] {
  const g = new Group();
  const [iron, light] = frame;
  box(g, iron, [0, 0.95, -0.9], [0.14, 0.14, 2.2]);
  rod(g, light, [0, 0.5, 0.1], [0.04, 0.9, 0.04]);
  const ring = 0.55;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    block(g, shapes.box, {
      color: brass[1],
      at: [Math.sin(a) * ring, 0, 0.1 + Math.cos(a) * ring],
      size: [0.46, 0.12, 0.1],
      turn: [0, a, 0],
      worn: 0,
    });
    if (i % 2 === 0) candle(g, Math.sin(a) * ring, 0.06, 0.1 + Math.cos(a) * ring, 0.22);
  }
  return bake(g);
}
/** An open book on a board, for a place where mages live. */
export function bookSign(): readonly Part[] {
  return sign((g) => {
    for (const side of [-1, 1]) {
      box(g, palette.hollowRoots.book, [side * 0.36, 0, 0.1], [0.72, 1, 0.08], 0);
      box(g, palette.hollowRoots.page, [side * 0.33, 0, 0.16], [0.6, 0.86, 0.08], 0);
    }
  });
}

/** Everything that only the chapel has, and its own walls instead of those of KayKit. */
export function chapelParts(): ReadonlyMap<HallThing, readonly Part[]> {
  const { cloth } = palette.halls.chapel;
  const tall = tallFrame();
  return new Map<HallThing, readonly Part[]>([
    ['wall', plain()],
    ['window', arcade()],
    ['arch', arcade()],
    ['niche', shrine()],
    ['door', gateway()],
    ['post', pier()],
    ['step', stair()],
    ['aloft', gallery()],
    ['lofty', vault()],
    ['lancet', lancet()],
    ['songFrame', bake(done(tall.g, tall.shape))],
    ['lantern', chandelier()],
    ['pew', pew()],
    ['ford', ford()],
    ['raft', raft()],
    ['giant', giant()],
    ['roofBeam', roofBeam()],
    ['bell', bake(bell(bronze, 0.44))],
    ['bellTide', bake(bell(copper, 0.44))],
    ['bellAlarm', bake(bell(brass, 0.62))],
    ['bellStand', bellStand()],
    ['bellFrame', bellFrame()],
    ...(Object.keys(signs) as BellSign[]).flatMap((kind): [HallThing, readonly Part[]][] => [
      [`glass-${kind}`, songGlass(kind)],
      [`plaque-${kind}`, plaque(kind)],
    ]),
    ['plaque-tide', plaque('tide')],
    ['plaque-alarm', plaque('alarm')],
    ['shield', bake(shieldOf(cloth))],
    ['signGuard', sign((g) => roundShield(g, 0.72, 0.16, cloth))],
    ['signRange', targetSign(palette.halls.cellar.cloth[0])],
    ['target', target(palette.halls.cellar.cloth[0])],
    ['signBook', bookSign()],
  ]);
}
function shieldOf(cloth: readonly [string, string]): Group {
  const g = new Group();
  roundShield(g, 0.8, 0, cloth);
  return g;
}

// ---------- The floor ----------

/** Where the windows of a song are, in walls from the middle one. They are read from the left to the right. */
export const songCells = (length: number): readonly number[] =>
  ({ 2: [-1, 1], 3: [-1, 0, 1], 4: [-2, -1, 1, 2] })[length] ?? [];

/** How deep the basins are. */
const BASIN = 1.7;
export interface Tiling {
  wide: number;
  deep: number;
  /** Basins with water, seen from the middle of the floor. */
  pools: readonly Rect[];
  /** A strip of cloth from the door on. */
  runner?: boolean;
  seed: number;
}
/** Large stones of two colors, and basins with sides that go down into the dark. */
export function tiling({ wide, deep: long, pools, runner = false, seed }: Tiling): readonly Part[] {
  const { floor, cloth } = palette.halls.chapel;
  const shape = new Shape();
  const rng = new Rng(seed);
  const joint = shaded(floor, 0.42);
  /** Lines between stones, with one at every side of a basin. */
  const cuts = (half: number, lines: readonly number[]) => {
    const fixed = [...new Set([-half, ...lines.filter((l) => Math.abs(l) < half), half])].sort(
      (a, b) => a - b,
    );
    return fixed.flatMap((from, i) => {
      const to = fixed[i + 1];
      if (to === undefined) return [from];
      const n = Math.max(1, Math.round((to - from) / 2));
      return Array.from({ length: n }, (_, k) => from + ((to - from) * k) / n);
    });
  };
  const xs = cuts(
    wide / 2,
    pools.flatMap(({ x0, x1 }) => [x0, x1]),
  );
  const zs = cuts(
    long / 2,
    pools.flatMap(({ z0, z1 }) => [z0, z1]),
  );
  const isWet = (x: number, z: number) =>
    pools.some(({ x0, x1, z0, z1 }) => x > x0 && x < x1 && z > z0 && z < z1);
  for (let i = 1; i < xs.length; i++)
    for (let k = 1; k < zs.length; k++) {
      const [x0, x1, z0, z1] = [xs[i - 1]!, xs[i]!, zs[k - 1]!, zs[k]!];
      const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
      if (isWet(x, z)) continue;
      const isRim = isWet(x0 - 0.2, z) || isWet(x1 + 0.2, z) || isWet(x, z0 - 0.2) || isWet(x, z1 + 0.2);
      const isEdge = Math.abs(x) > wide / 2 - 1.8 || Math.abs(z) > long / 2 - 1.8;
      const color = isRim
        ? shaded(pale, rng.range(1, 1.14))
        : isEdge
          ? shaded(stone, rng.range(0.78, 0.94))
          : shaded((i + k) % 2 ? floor : stone, rng.range(0.88, 1.06));
      const e = 0.05;
      const top: Triple[] = [
        [x0 + e, 0, z0 + e],
        [x0 + e, 0, z1 - e],
        [x1 - e, 0, z1 - e],
        [x1 - e, 0, z0 + e],
      ];
      const low: Triple[] = [
        [x0, -0.06, z0],
        [x0, -0.06, z1],
        [x1, -0.06, z1],
        [x1, -0.06, z0],
      ];
      shape.fan(top, color);
      for (let n = 0; n < 4; n++) {
        const m = (n + 1) % 4;
        shape.quad(top[n]!, low[n]!, low[m]!, top[m]!, joint);
      }
    }
  for (const { x0, x1, z0, z1 } of pools) {
    const rows = [-0.06, -0.5, -1, -BASIN] as const;
    const side = (a: readonly [number, number], b: readonly [number, number]) => {
      const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.6));
      const at = (k: number, y: number): Triple => [
        a[0] + ((b[0] - a[0]) * k) / n,
        y,
        a[1] + ((b[1] - a[1]) * k) / n,
      ];
      for (let k = 0; k < n; k++)
        for (let row = 1; row < rows.length; row++)
          shape.quad(
            at(k, rows[row - 1]!),
            at(k, rows[row]!),
            at(k + 1, rows[row]!),
            at(k + 1, rows[row - 1]!),
            shaded(stone, [0, 0.86, 0.66, 0.46][row]! * rng.range(0.9, 1.1)),
          );
    };
    // Each side looks into the basin.
    side([x0, z0], [x1, z0]);
    side([x1, z0], [x1, z1]);
    side([x1, z1], [x0, z1]);
    side([x0, z1], [x0, z0]);
    const y = -BASIN;
    shape.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], new Color(palette.sunkenChapel.wet[1]));
  }
  if (runner) {
    const [blue, white] = cloth;
    for (let z = -long / 2 + 0.3; z < long / 2 - 0.3; z += 1.6) {
      const end = Math.min(long / 2 - 0.3, z + 1.6);
      const strip = (from: number, to: number, color: Color, y: number) =>
        shape.quad([from, y, z], [from, y, end], [to, y, end], [to, y, z], color);
      strip(-1.15, 1.15, shaded(blue, rng.range(0.66, 0.78)), 0.012);
      for (const x of [-1, 1]) strip(x - 0.09, x + 0.09, shaded(white, 0.86), 0.018);
    }
  }
  const g = new Group();
  g.add(new Mesh(shape.done(), paint));
  return bake(g);
}

/** Flat water over some basins. `edge` is how far a corner is from stone, for foam. */
export function surface(areas: readonly Rect[], open: readonly Rect[] = []): BufferGeometry {
  const points: number[] = [];
  const edges: number[] = [];
  const index: number[] = [];
  for (const { x0, x1, z0, z1 } of areas) {
    const [across, down] = [Math.ceil(x1 - x0), Math.ceil(z1 - z0)];
    const first = points.length / 3;
    for (let i = 0; i <= across; i++)
      for (let k = 0; k <= down; k++) {
        const [x, z] = [x0 + ((x1 - x0) * i) / across, z0 + ((z1 - z0) * k) / down];
        points.push(x, 0, z);
        const isInside = open.some(
          (o) => x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1 && !(o.x0 === x0 && o.z0 === z0 && o.x1 === x1),
        );
        edges.push(isInside ? 1 : Math.min(x - x0, x1 - x, z - z0, z1 - z));
        if (!i || !k) continue;
        const here = first + i * (down + 1) + k;
        const left = here - down - 1;
        index.push(left - 1, left, here, left - 1, here, here - 1);
      }
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  shape.setAttribute('edge', new BufferAttribute(new Float32Array(edges), 1));
  shape.setIndex(index);
  return shape;
}
