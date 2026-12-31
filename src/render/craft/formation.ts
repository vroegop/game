import { type BufferGeometry, Color, Euler, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { RockKind } from '../../core/data';
import { Rng } from '../../core/rng';
import { coarse, setCoarse } from '../engine/geometry';
import { palette } from '../palette';
import { cut, measure, shapeOfSolid, shatter, solidOf, type Plane, type Side, type Solid } from './solid';

/**
 * What there is to mine is one large formation of boulders. It is cut into as many pieces as it has loads, so every
 * load takes a piece of it away and shows what is inside.
 */

/** What a side of a piece is: weathered rock, a fresh break, metal, its shining tip, or what grows on top. */
type Skin = 'rock' | 'break' | 'metal' | 'rare' | 'tip' | 'cap';

interface Boulder {
  at: readonly [x: number, z: number];
  wide: readonly [x: number, z: number];
  high: number;
  sides: number;
  turn: number;
  /** Which way its top slopes, and how steep. */
  slope: readonly [turn: number, steep: number];
  pieces: number;
}
/** A crystal that grew out of the rock. It breaks into two pieces. */
interface Shard {
  at: readonly [x: number, y: number, z: number];
  lean: number;
  turn: number;
  long: number;
  wide: number;
}
interface Plan {
  boulders: readonly Boulder[];
  shards?: readonly Shard[];
  /** How many lumps of metal are in it. */
  lumps: number;
}
export interface Piece {
  readonly shape: BufferGeometry;
  /** The same without the sides that nobody sees while the formation is whole. */
  readonly shell: BufferGeometry;
  /** Its middle. */
  readonly at: Vector3;
  /** Numbers of the pieces that lie on it. */
  readonly under: readonly number[];
}

/** `large` stands alone at a site, `small` in a crater or on an islet, and `loose` breaks at once. */
export type FormationSize = 'large' | 'small' | 'loose';
/** How wide each is drawn, from its middle, in paces. */
export const REACH: Record<FormationSize, number> = { large: 2.2, small: 1.5, loose: 0.75 };
const LARGE: readonly Plan[] = [
  {
    boulders: [
      { at: [-0.3, -0.5], wide: [1.35, 1.2], high: 2.75, sides: 6, turn: 0.3, slope: [0.6, 0.3], pieces: 13 },
      {
        at: [1.05, 0.35],
        wide: [1.15, 1.05],
        high: 1.75,
        sides: 6,
        turn: 0.9,
        slope: [1.2, 0.28],
        pieces: 9,
      },
      {
        at: [-0.95, 0.85],
        wide: [1.15, 0.95],
        high: 1.2,
        sides: 5,
        turn: 0.1,
        slope: [-0.4, 0.22],
        pieces: 8,
      },
    ],
    lumps: 18,
  },
  {
    boulders: [
      {
        at: [0.45, -0.4],
        wide: [1.6, 1.15],
        high: 2.35,
        sides: 7,
        turn: 0.1,
        slope: [-0.7, 0.36],
        pieces: 15,
      },
      { at: [-1.15, 0.15], wide: [1.0, 1.2], high: 1.75, sides: 6, turn: 0.5, slope: [-1.2, 0.3], pieces: 9 },
      { at: [0.75, 1.1], wide: [1.0, 0.8], high: 0.95, sides: 5, turn: 0.7, slope: [0.8, 0.2], pieces: 6 },
    ],
    lumps: 18,
  },
];
const SMALL: Plan = {
  boulders: [
    { at: [-0.2, -0.2], wide: [1.05, 0.95], high: 1.7, sides: 6, turn: 0.4, slope: [0.6, 0.3], pieces: 6 },
    { at: [0.6, 0.45], wide: [0.8, 0.75], high: 1.0, sides: 5, turn: 0.9, slope: [1.1, 0.25], pieces: 4 },
  ],
  lumps: 10,
};
const LOOSE: Plan = {
  boulders: [
    { at: [0, 0], wide: [0.72, 0.62], high: 0.82, sides: 6, turn: 0.4, slope: [0.6, 0.3], pieces: 1 },
  ],
  lumps: 3,
};
/** Low rock that crystals broke through. */
const CRYSTALS: Plan = {
  boulders: [
    { at: [-0.35, -0.3], wide: [1.55, 1.35], high: 1.05, sides: 7, turn: 0.3, slope: [0.6, 0.16], pieces: 8 },
    { at: [1.0, 0.75], wide: [0.95, 0.85], high: 0.75, sides: 6, turn: 0.9, slope: [1.2, 0.2], pieces: 4 },
    { at: [-1.0, 0.95], wide: [0.85, 0.75], high: 0.6, sides: 5, turn: 0.1, slope: [-0.4, 0.2], pieces: 4 },
  ],
  shards: [
    { at: [-0.35, 0.3, -0.45], lean: 0.08, turn: 0.4, long: 3.2, wide: 0.55 },
    { at: [0.35, 0.3, -0.2], lean: 0.42, turn: 1.3, long: 2.5, wide: 0.46 },
    { at: [-0.95, 0.3, -0.1], lean: 0.5, turn: -1.3, long: 2.2, wide: 0.42 },
    { at: [-0.15, 0.3, 0.3], lean: 0.55, turn: 0.1, long: 1.8, wide: 0.36 },
    { at: [1.05, 0.2, 0.75], lean: 0.35, turn: 0.9, long: 1.35, wide: 0.32 },
    { at: [-1.05, 0.15, 0.95], lean: 0.35, turn: -0.5, long: 1.15, wide: 0.28 },
    { at: [-0.6, 0.3, -1.1], lean: 0.6, turn: 3.4, long: 1.6, wide: 0.34 },
  ],
  lumps: 0,
};
const SMALL_CRYSTALS: Plan = {
  boulders: [{ at: [0, 0], wide: [1.1, 0.95], high: 0.7, sides: 6, turn: 0.4, slope: [0.6, 0.2], pieces: 4 }],
  shards: [
    { at: [-0.15, 0.2, -0.15], lean: 0.1, turn: 0.4, long: 1.85, wide: 0.38 },
    { at: [0.35, 0.2, 0.1], lean: 0.55, turn: 1.1, long: 1.35, wide: 0.3 },
    { at: [-0.4, 0.2, 0.25], lean: 0.55, turn: -0.7, long: 1.15, wide: 0.27 },
  ],
  lumps: 0,
};
const LOOSE_CRYSTAL: Plan = {
  boulders: [{ at: [0, 0], wide: [0.6, 0.52], high: 0.4, sides: 5, turn: 0.4, slope: [0.6, 0.2], pieces: 1 }],
  shards: [
    { at: [-0.05, 0.1, 0], lean: 0.12, turn: 0.4, long: 1.0, wide: 0.22 },
    { at: [0.18, 0.1, 0.1], lean: 0.6, turn: 1.0, long: 0.7, wide: 0.17 },
  ],
  lumps: 0,
};
/** What fell from the sky: one burnt ball that sank into the ground, with starlight in every crack. */
const STAR: Plan = {
  boulders: [
    { at: [0, 0], wide: [1.25, 1.2], high: 1.75, sides: 8, turn: 0.4, slope: [0.6, 0.12], pieces: 10 },
  ],
  lumps: 14,
};
export const LOOKS_OF_LARGE = LARGE.length;

function planOf(kind: RockKind, size: FormationSize, look: number): Plan {
  if (kind === 'crystal') return { large: CRYSTALS, small: SMALL_CRYSTALS, loose: LOOSE_CRYSTAL }[size];
  if (kind === 'star' && size !== 'loose') return STAR;
  return { large: LARGE[look % LARGE.length]!, small: SMALL, loose: LOOSE }[size];
}

/** How metal grows in the rock: lumps with so many sides, or cubes, how worn they are and how large. */
type Growth = Readonly<{ sides: number; worn: number; size: number }>;
const GROWTH: Record<RockKind, Growth> = {
  stone: { sides: 0, worn: 0, size: 0 },
  ore: { sides: 11, worn: 0.07, size: 0.5 },
  tin: { sides: 6, worn: 0.05, size: 0.43 },
  iron: { sides: 9, worn: 0.045, size: 0.5 },
  gold: { sides: 14, worn: 0.09, size: 0.45 },
  crystal: { sides: 0, worn: 0.03, size: 0 },
  star: { sides: 8, worn: 0.03, size: 0.4 },
};

/** A block with worn shoulders, a little narrower at the top. Its first plane is the top. */
function planesOf({ at: [x, z], wide, high, sides, turn, slope }: Boulder, grow: number, seed: number) {
  const rng = new Rng(seed);
  const planes: Plane<Skin>[] = [];
  const plane = (out: Vector3, through: Vector3) => {
    out.normalize();
    planes.push({ out, d: out.dot(through) + grow, kind: 'rock' });
  };
  plane(
    new Vector3(Math.sin(slope[0]) * slope[1], 1, Math.cos(slope[0]) * slope[1]),
    new Vector3(x, high, z),
  );
  for (let i = 0; i < sides; i++) {
    const a = turn + ((i + rng.range(-0.16, 0.16)) / sides) * Math.PI * 2;
    const [dx, dz] = [Math.sin(a), Math.cos(a)];
    const reach = Math.hypot(dx * wide[0], dz * wide[1]) * rng.range(0.9, 1);
    plane(new Vector3(dx, rng.range(0.1, 0.24), dz), new Vector3(x + dx * reach, 0, z + dz * reach));
    // Some shoulders are cut off deep, others hardly.
    const drop = rng.range(0.07, 0.22);
    plane(
      new Vector3(dx, rng.range(0.9, 1.3), dz),
      new Vector3(x + dx * reach * 0.8, high * (1 - drop), z + dz * reach * 0.8),
    );
  }
  planes.push({ out: new Vector3(0, -1, 0), d: 0.5, kind: 'break' });
  return planes;
}

/** A lump of metal around a place. */
function lump(at: Vector3, size: number, { sides }: Growth, rng: Rng, kind: Skin): Solid<Skin> {
  const turn = new Euler(rng.range(-0.6, 0.6), rng.range(0, 6), rng.range(-0.6, 0.6));
  const planes: Plane<Skin>[] = [];
  const plane = (out: Vector3, far: number) => {
    out.normalize().applyEuler(turn);
    planes.push({ out, d: out.dot(at) + far * size, kind });
  };
  if (sides === 6) {
    for (const axis of [0, 1, 2])
      for (const sign of [-1, 1]) plane(new Vector3().setComponent(axis, sign), rng.range(0.7, 0.95));
    for (let i = 0; i < 3; i++)
      plane(new Vector3(rng.pick([-1, 1]), rng.pick([-1, 1]), rng.pick([-1, 1])), rng.range(1, 1.2));
  } else
    for (let i = 0; i < sides; i++) {
      const y = 1 - (2 * (i + 0.5)) / sides;
      const [a, flat] = [i * 2.4 + rng.range(-0.3, 0.3), Math.sqrt(1 - y * y)];
      plane(new Vector3(Math.cos(a) * flat, y, Math.sin(a) * flat), rng.range(0.78, 1));
    }
  return solidOf(planes);
}
/** Six sides and a point that is not quite in the middle. */
function prism(
  { at, lean, turn, long, wide }: Shard,
  rng: Rng,
): { solid: Solid<Skin>; up: Vector3; foot: Vector3 } {
  const tilt = new Euler(0, turn, -lean, 'YZX');
  const foot = new Vector3(...at);
  const planes: Plane<Skin>[] = [];
  const plane = (out: Vector3, through: Vector3, kind: Skin) => {
    out.normalize().applyEuler(tilt);
    planes.push({ out, d: out.dot(through.applyEuler(tilt).add(foot)), kind });
  };
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rng.range(-0.08, 0.08);
    const [dx, dz] = [Math.sin(a), Math.cos(a)];
    const reach = wide * rng.range(0.85, 1);
    plane(new Vector3(dx, -0.05, dz), new Vector3(dx * reach * 0.86, 0, dz * reach * 0.86), 'metal');
    plane(new Vector3(dx, rng.range(0.6, 0.8), dz), new Vector3(0, long * rng.range(0.98, 1.03), 0), 'tip');
  }
  plane(new Vector3(0, -1, 0), new Vector3(), 'break');
  return { solid: solidOf(planes), up: new Vector3(0, 1, 0).applyEuler(tilt), foot };
}

interface Part {
  solid: Solid<Skin>;
  /** The lumps of metal in it, and those that show before it breaks. */
  more: Solid<Skin>[];
  shown: Solid<Skin>[];
  at: Vector3;
}
interface Cut {
  planes: Plane<Skin>[];
  seed: number;
  cells: readonly { at: Vector3; solid: Solid<Skin> }[];
}
const white = new Color('#ffffff');
/** Boulders are cut the same way for every kind of rock, which takes a while. */
const known = new Map<Boulder, Cut>();
function cutUp(boulder: Boulder): Cut {
  let made = known.get(boulder);
  if (!made) {
    const seed = Math.round(boulder.high * 1000 + boulder.at[0] * 100);
    const rng = new Rng(seed);
    const planes = planesOf(boulder, 0, seed);
    made = { planes, seed, cells: shatter(solidOf(planes), boulder.pieces, () => rng.next(), 'break', 1.15) };
    known.set(boulder, made);
  }
  return made;
}

const middleOf = (points: readonly Vector3[]) =>
  points.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(points.length);

/**
 * What lies on the highest boulder, cut like its pieces. By the number of the piece. It is white, to get the color
 * of the land around it.
 */
export function capOf(kind: RockKind, size: FormationSize, look = 0) {
  const boulder = planOf(kind, size, look).boulders[0]!;
  const { planes, seed, cells } = cutUp(boulder);
  const rng = new Rng(seed);
  // It hangs over the edge a little, further here than there.
  const proud: Solid<Skin> = solidOf(planesOf(boulder, 0.055, seed)).map((s) => ({ ...s, kind: 'cap' }));
  const { out, d } = planes[0]!;
  const deep = Math.min(0.42, boulder.high * 0.2);
  const tone = (_skin: Skin, _p: Vector3, up: Vector3) => white.clone().multiplyScalar(up.y > 0.5 ? 1 : 0.8);
  const shapes = new Map<number, BufferGeometry>();
  cells.forEach(({ solid }, i) => {
    let top = proud;
    for (const side of solid) if (side.kind === 'break') top = cut(top, { ...side, kind: 'cap' });
    top = cut(top, { out: out.clone().negate(), d: -(d - deep * rng.range(0.6, 1.1)), kind: 'cap' });
    if (!top.length || measure(top).volume < 0.0015) return;
    const shape = shapeOfSolid(top, () => 0.055, tone);
    setCoarse(
      shape,
      shapeOfSolid(top, () => 0, tone),
    );
    shapes.set(i, shape);
  });
  return shapes;
}
/** The pieces of one boulder, with the metal that is in it. */
function broken(plan: Plan, boulder: Boulder, growth: Growth, rng: Rng): Part[] {
  const parts = cutUp(boulder).cells.map((cell): Part => ({ ...cell, more: [], shown: [] }));
  if (!growth.size) return parts;

  const isInOther = (p: Vector3) =>
    plan.boulders.some(
      ({ at: [x, z], wide, high }) =>
        x !== boulder.at[0] &&
        Math.hypot((p.x - x) / wide[0], (p.z - z) / wide[1]) < 0.85 &&
        p.y < high * 0.85,
    );
  // Metal runs through the rock in a slanted layer, and most of it is where that comes out.
  const [a, small] = [boulder.turn * 5, boulder.pieces < 5];
  const layer = new Vector3(Math.sin(a) * 0.75, 1, Math.cos(a) * 0.75).normalize();
  const through = layer.dot(new Vector3(boulder.at[0], boulder.high * 0.55, boulder.at[1]));
  const spots = parts.flatMap((part) =>
    part.solid.flatMap(({ corners, kind, out }) => {
      const at = middleOf(corners);
      if (at.y < 0.2 || out.y < -0.5 || out.y > 0.93 || isInOther(at)) return [];
      const off = Math.abs(layer.dot(at) - through) / boulder.high;
      const isOutside = kind === 'rock';
      return [{ part, at, out, isOutside, rank: off * 1.5 + (isOutside ? 0 : 0.3) + rng.range(0, 0.2) }];
    }),
  );
  const all = plan.boulders.reduce((sum, { pieces }) => sum + pieces, 0);
  const wanted = Math.round((plan.lumps * boulder.pieces) / all);
  const scale = growth.size * (small ? 0.55 : 1);
  const chosen: Vector3[] = [];
  for (const { part, at, out, isOutside } of spots.sort((p, q) => p.rank - q.rank)) {
    if (chosen.length >= wanted) break;
    if (chosen.some((other) => other.distanceTo(at) < scale * 0.85)) continue;
    // Large and small ones side by side, most of each inside the rock.
    const size = scale * [1.1, 0.62, 0.82][chosen.length % 3]!;
    const kind = chosen.length % 6 === 1 ? 'rare' : 'metal';
    chosen.push(at);
    const made = lump(at.clone().addScaledVector(out, isOutside ? -size * 0.3 : 0), size, growth, rng, kind);
    part.more.push(made);
    if (isOutside) part.shown.push(made);
  }
  return parts;
}
function brokenShard(shard: Shard, rng: Rng): Part[] {
  const { solid, up, foot } = prism(shard, rng);
  const half = up.dot(foot) + shard.long * rng.range(0.42, 0.54);
  // Slanted, as crystals break.
  const out = up
    .clone()
    .add(new Vector3(rng.range(-0.3, 0.3), 0, rng.range(-0.3, 0.3)))
    .normalize();
  const d = out.dot(foot.clone().addScaledVector(up, half - up.dot(foot)));
  const halves: Solid<Skin>[] = [
    cut(solid, { out, d, kind: 'break' }),
    cut(solid, { out: out.clone().negate(), d: -d, kind: 'break' }),
  ];
  return halves.map((part) => ({ solid: part, more: [], shown: [], at: measure(part).middle }));
}

/** All pieces of a formation of one kind. Together they are the whole of it. */
export function formation(kind: RockKind, size: FormationSize, look = 0): readonly Piece[] {
  const plan = planOf(kind, size, look);
  const growth = GROWTH[kind];
  const rng = new Rng(100 + look);
  const veins = palette.veins[kind];
  const isGlassy = kind === 'crystal';
  const colors: Record<Exclude<Skin, 'cap'>, Color> = {
    rock: new Color(veins.rock),
    break: 'inside' in veins ? new Color(veins.inside) : new Color(veins.rock).lerp(white, 0.14),
    metal: new Color(veins.metal),
    rare: new Color('rare' in veins ? veins.rare : veins.metal),
    tip: new Color('tip' in veins ? veins.tip : veins.metal),
  };
  const deep = new Color(palette.veinShade);
  const parts = [
    ...plan.boulders.flatMap((boulder) => broken(plan, boulder, growth, rng)),
    ...(plan.shards ?? []).flatMap((shard) => brokenShard(shard, rng)),
  ];
  const isLoose = size === 'loose';
  const worn = (a: Skin, b: Skin) => {
    if (a === 'metal' || a === 'rare' || a === 'tip') return growth.worn * (isLoose ? 0.6 : 1);
    return a === 'break' || b === 'break' ? 0.028 : isLoose ? 0.06 : 0.1;
  };
  const onIt = (i: number) => {
    const { at } = parts[i]!;
    return parts.flatMap((other, j) =>
      other.at.y > at.y + 0.18 && Math.hypot(other.at.x - at.x, other.at.z - at.z) < 0.62 ? [j] : [],
    );
  };
  const made = parts.map(({ solid, more, shown, at }, i): Piece => {
    const shade = 1 + rng.range(-0.05, 0.05);
    const tone = (skin: Skin, p: Vector3, out: Vector3) => {
      if (skin === 'cap') return deep;
      const c = colors[skin].clone();
      if (isGlassy && (skin === 'metal' || skin === 'tip'))
        return c.lerp(colors.rare, Math.max(0, 0.75 - p.y / 2.2)).multiplyScalar(1 + 0.12 * out.y);
      if (skin === 'metal' || skin === 'rare') return c.multiplyScalar(1 + 0.2 * out.y);
      // Bright on top, dark and cool at the foot.
      c.multiplyScalar(shade).lerp(deep, 0.5 * Math.max(0, 1 - p.y / 1.2) ** 1.3);
      return c.multiplyScalar(1 + 0.16 * Math.max(0, out.y));
    };
    const isBroken = (side: Side<Skin>) => side.kind === 'break';
    const join = (list: readonly Solid<Skin>[], wornBy: typeof worn, isHidden?: typeof isBroken) =>
      mergeGeometries(
        list
          .filter((s) => s.length && measure(s).volume > 0.0015)
          .map((s) => shapeOfSolid(s, wornBy, tone, isHidden)),
      );
    const flat = () => 0;
    const shape = join([solid, ...more], worn);
    const shell = join([solid, ...shown], worn, isBroken);
    setCoarse(shape, join([solid, ...shown], flat, isBroken));
    return { shape, shell, at, under: onIt(i) };
  });
  return made;
}

/** A formation that nobody has touched, as one shape. */
export function wholeOf(pieces: readonly Piece[]): BufferGeometry {
  const whole = mergeGeometries(pieces.map(({ shell }) => shell));
  setCoarse(whole, mergeGeometries(pieces.map(({ shape }) => coarse(shape))));
  return whole;
}

/** Low stones around the place of a formation. `isEmpty` is for what is left of one. */
export function rubble(kind: RockKind, isEmpty: boolean): BufferGeometry {
  const rng = new Rng(9);
  const n = isEmpty ? 11 : 13;
  const shapes = Array.from({ length: n }, (_, i): BufferGeometry => {
    const d = isEmpty ? 0.35 + Math.sqrt(i / n) * 1.5 : rng.range(2.25, 2.95);
    const size = isEmpty ? rng.range(0.24, 0.46) * (i % 3 ? 1 : 1.35) : rng.range(0.1, 0.24);
    const at = new Vector3(Math.cos(i * 2.4) * d, size * 0.1, Math.sin(i * 2.4) * d);
    return nugget(kind, i % 4 === 2 ? 'metal' : 'rock', size, rng, at);
  });
  return joined(shapes);
}
/** Several shapes as one, also when seen from above. */
export function joined(shapes: BufferGeometry[]): BufferGeometry {
  const whole = mergeGeometries(shapes);
  setCoarse(whole, mergeGeometries(shapes.map((shape) => coarse(shape))));
  return whole;
}
/** One loose piece of what a formation is made of, a little wider than high. */
export function nugget(kind: RockKind, of: 'rock' | 'metal', size: number, rng: Rng, at = new Vector3()) {
  const color = new Color(palette.veins[kind][of]);
  return roundStone(
    stone(at, [size, size * 0.66, size * 0.86], rng, size < 0.2 ? 7 : 10),
    size * 0.16,
    ({ y }) => color.clone().multiplyScalar(1 + 0.16 * y),
  );
}
/** The shape of a stone, with sharp edges when seen from above. The color follows from the way out. */
export function roundStone(solid: Solid<'rock'>, worn: number, color: (out: Vector3, at: Vector3) => Color) {
  const [shape, far] = [worn, 0].map((wide) =>
    shapeOfSolid(
      solid,
      () => wide,
      (_kind, at, out) => color(out, at),
    ),
  );
  setCoarse(shape!, far!);
  return shape!;
}
/** A round stone with few sides, cut off below the ground. */
export function stone(
  at: Vector3,
  size: readonly [number, number, number],
  rng: Rng,
  sides = 10,
): Solid<'rock'> {
  const planes: Plane<'rock'>[] = [];
  const turn = new Euler(0, rng.range(0, 6), 0);
  for (let i = 0; i < sides; i++) {
    const y = 1 - (1.35 * (i + 0.35)) / sides;
    const [a, flat] = [i * 2.4 + rng.range(-0.25, 0.25), Math.sqrt(1 - y * y)];
    const on = new Vector3(Math.cos(a) * flat, y, Math.sin(a) * flat).multiplyScalar(rng.range(0.85, 1));
    const out = new Vector3(on.x / size[0], on.y / size[1], on.z / size[2]).normalize().applyEuler(turn);
    const through = on
      .multiply(new Vector3(...size))
      .applyEuler(turn)
      .add(at);
    planes.push({ out, d: out.dot(through), kind: 'rock' });
  }
  planes.push({ out: new Vector3(0, -1, 0), d: size[1] * 0.4 - at.y, kind: 'rock' });
  return solidOf(planes);
}
