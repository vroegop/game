import { BufferAttribute, BufferGeometry, Color, Euler, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { RockKind } from '../../core/data';
import { Rng } from '../../core/rng';
import { coarse, setCoarse } from '../engine/geometry';
import { palette } from '../palette';
import { cut, measure, shapeOfSolid, shatter, solidOf, type Plane, type Side, type Solid } from './solid';

/**
 * What there is to mine lies in the ground: slabs of bedrock with ore in the seams between them, or a pit that crystals
 * grew in. It is cut into as many pieces as it has loads, so every load takes one away and shows what is below.
 */

/** What a side of a piece is: weathered rock, a side in a crack, ore, its other color, or the tip of a crystal. */
type Skin = 'rock' | 'break' | 'metal' | 'rare' | 'tip';

export interface Piece {
  readonly shape: BufferGeometry;
  /** What shows of it while nothing was taken away. */
  readonly shell: BufferGeometry | null;
  /** Its middle. */
  readonly at: Vector3;
  /** What has a higher rank is mined first. */
  readonly rank: number;
  /** Numbers of the pieces that lie on it. */
  readonly under: readonly number[];
}

/** `large` is the deposit of a site, `small` lies in a crater or on an islet, and `loose` breaks at once. */
export type FormationSize = 'large' | 'small' | 'loose';
/** How wide each is drawn, from its middle, in paces. The hero stands on the edge of a hollow. */
export const REACH: Record<FormationSize, number> = { large: 2.5, small: 1.6, loose: 0.75 };
export const LOOKS_OF_LARGE = 2;

/** The hollow in the ground: how wide its mouth is, and how deep it goes. */
interface Hollow {
  mouth: number;
  deep: number;
}
/** No hollow is a circle: how much wider it is on one side than on another. */
export const bulge = (angle: number) =>
  1 + 0.075 * Math.sin(2 * angle + 1) + 0.05 * Math.sin(3 * angle + 2.2) + 0.03 * Math.sin(5 * angle + 0.5);
/** The ground is open to a little under the edge of earth. */
export const OPEN = 0.1;
export function hollowOf(kind: RockKind, size: 'large' | 'small'): Hollow {
  const isPit = kind === 'crystal' || kind === 'star';
  const isLarge = size === 'large';
  return { mouth: isLarge ? 2.3 : 1.45, deep: isPit ? (isLarge ? 1.3 : 0.85) : isLarge ? 1 : 0.8 };
}

/** How ore lies between the slabs: how wide its seams are, and how many lumps of it stick out. */
type Growth = Readonly<{
  seam: number;
  lumps: number;
  sides: number;
  size: number;
  look: 'veins' | 'rust' | 'band';
}>;
const GROWTH: Partial<Record<RockKind, Growth>> = {
  ore: { seam: 0.13, lumps: 7, sides: 11, size: 0.25, look: 'veins' },
  tin: { seam: 0.05, lumps: 3, sides: 6, size: 0.2, look: 'band' },
  iron: { seam: 0.04, lumps: 5, sides: 9, size: 0.22, look: 'rust' },
  gold: { seam: 0.12, lumps: 8, sides: 14, size: 0.23, look: 'veins' },
};
const up = () => new Vector3(0, 1, 0);
const down = () => new Vector3(0, -1, 0);

interface Part {
  /** The parts of it that show from the start, and those that only show when it is taken out. */
  shown: Solid<Skin>[];
  hidden: Solid<Skin>[];
  at: Vector3;
  /** By how high it lies, if not given. */
  rank?: number;
}

const allOf = (solid: Solid<Skin>, kind: Skin): Solid<Skin> => solid.map((side) => ({ ...side, kind }));
/** A round block with straight sides. */
function drum(reach: number, low: number, high: number, sides: number, rng: Rng): Solid<Skin> {
  const turn = rng.next() * 6;
  return solidOf([
    ...Array.from({ length: sides }, (_, i): Plane<Skin> => {
      const a = turn + ((i + rng.range(-0.2, 0.2)) / sides) * Math.PI * 2;
      const out = new Vector3(Math.cos(a), 0, Math.sin(a));
      return { out, d: reach * bulge(a) * rng.range(0.9, 1), kind: 'rock' };
    }),
    { out: up(), d: high, kind: 'rock' },
    { out: down(), d: -low, kind: 'break' },
  ]);
}
/** A lump of ore around a place. */
function lump(at: Vector3, size: number, sides: number, rng: Rng, kind: Skin): Solid<Skin> {
  const turn = new Euler(rng.range(-0.6, 0.6), rng.range(0, 6), rng.range(-0.6, 0.6));
  const planes: Plane<Skin>[] = [];
  const plane = (out: Vector3, far: number) => {
    out.normalize().applyEuler(turn);
    planes.push({ out, d: out.dot(at) + far * size, kind });
  };
  if (sides === 6)
    for (const axis of [0, 1, 2])
      for (const sign of [-1, 1]) plane(new Vector3().setComponent(axis, sign), rng.range(0.7, 0.95));
  else
    for (let i = 0; i < sides; i++) {
      const y = 1 - (2 * (i + 0.5)) / sides;
      const [a, flat] = [i * 2.4 + rng.range(-0.3, 0.3), Math.sqrt(1 - y * y)];
      plane(new Vector3(Math.cos(a) * flat, y, Math.sin(a) * flat), rng.range(0.78, 1));
    }
  return solidOf(planes);
}

/** Slabs of bedrock on top, and below them the blocks that the ore comes from. */
function bedrock(kind: RockKind, size: 'large' | 'small', look: number): Part[] {
  const growth = GROWTH[kind];
  const rng = new Rng(31 + look * 7 + (size === 'large' ? 0 : 50));
  const next = () => rng.next();
  const { mouth, deep } = hollowOf(kind, size);
  const isLarge = size === 'large';
  const [tops, lows] = isLarge ? [15, 15] : [6, 4];
  const thick = deep * 0.45;
  // Ore runs through the middle in a bending line.
  const a = 0.5 + look * 1.3;
  const [along, across] = [
    new Vector3(Math.cos(a), 0, Math.sin(a)),
    new Vector3(-Math.sin(a), 0, Math.cos(a)),
  ];
  const offLine = (p: Vector3) =>
    p.dot(across) - (growth?.look === 'band' ? 0 : 0.4 * Math.sin(p.dot(along) * 1.7));

  /** Slabs lie the way the ore runs, and their sides are straight. */
  const long = (way: Vector3) => way.setY(0).addScaledVector(across, way.dot(across) * 0.9);

  const block = drum(mouth - 0.13, -thick, 1, 11, rng);
  let cells: Solid<Skin>[];
  /** The first cells of a band are ore by themselves. */
  let band = 0;
  if (growth?.look === 'band') {
    band = isLarge ? 4 : 2;
    const half = isLarge ? 0.3 : 0.22;
    const side = (sign: number, d: number, k: Skin): Plane<Skin> => ({
      out: across.clone().multiplyScalar(sign),
      d,
      kind: k,
    });
    const rest = tops - band;
    const split: [Solid<Skin>, number][] = [
      [cut(cut(block, side(1, half, 'break')), side(-1, half, 'break')), band],
      [cut(block, side(-1, -half, 'break')), Math.ceil(rest / 2)],
      [cut(block, side(1, -half, 'break')), Math.floor(rest / 2)],
    ];
    cells = split.flatMap(([solid, n]) => shatter(solid, n, next, 'break', long, 2).map((c) => c.solid));
  } else cells = shatter(block, tops, next, 'break', long, 2).map((c) => c.solid);

  const seams: { part: Part; at: Vector3; far: number }[] = [];
  const parts = cells.map((cell, i): Part => {
    const isBand = i < band;
    const { middle } = measure(cell);
    const edge = Math.hypot(middle.x, middle.z) / mouth;
    const high = (isBand ? 0.16 : rng.range(0.15, 0.34)) - edge * 0.08;
    const top = new Vector3(rng.range(-0.07, 0.07), 1, rng.range(-0.07, 0.07)).normalize();
    const d = top.dot(new Vector3(middle.x, high, middle.z));
    let slab: Solid<Skin> = cut(cell, { out: top, d, kind: 'rock' });
    const part: Part = { shown: [], hidden: [], at: new Vector3(middle.x, -thick / 2, middle.z) };
    for (const { out, d: wall, kind: k, corners } of cell) {
      if (k !== 'break' || Math.abs(out.y) > 0.5) continue;
      const at = middleOf(corners).setY(high);
      const off = Math.abs(offLine(at));
      const isSeam =
        !!growth && growth.look !== 'rust' && !isBand && off < (growth.look === 'band' ? 0.45 : 0.75);
      const gap = isSeam ? growth.seam : 0.04;
      slab = cut(slab, { out, d: wall - gap, kind: 'break' });
      if (!isSeam) continue;
      // The seam fills the crack up to a little below the slab.
      const strip = cut(cell, { out: out.clone().negate(), d: -(wall - gap - 0.02), kind: 'break' });
      part.shown.push(
        allOf(
          cut(strip, { out: top, d: d - 0.04, kind: 'metal' }),
          growth.look === 'band' ? 'rare' : 'metal',
        ),
      );
      if (growth.look === 'veins') seams.push({ part, at, far: off });
    }
    if (isBand) slab = allOf(slab, 'metal');
    part.shown.push(slab);
    if (growth?.look === 'rust' && rng.chance(0.75))
      for (let n = rng.int(1, 2); n > 0; n--) {
        const spot = middle.clone().add(new Vector3(rng.range(-0.4, 0.4), 0, rng.range(-0.4, 0.4)));
        const turn = rng.next() * 6;
        let patch = cut(cell, { out: top, d: d + 0.018, kind: 'rare' });
        patch = cut(patch, { out: top.clone().negate(), d: -(d - 0.05), kind: 'rare' });
        for (const { out, d: wall, kind: k } of cell)
          if (k === 'break' && out.y > -0.5) patch = cut(patch, { out, d: wall - 0.06, kind: 'rare' });
        for (let j = 0; j < 6; j++) {
          const b = turn + ((j + rng.range(-0.3, 0.3)) / 6) * Math.PI * 2;
          const out = new Vector3(Math.cos(b), 0, Math.sin(b));
          patch = cut(patch, { out, d: out.dot(spot) + rng.range(0.16, 0.46), kind: 'rare' });
        }
        if (patch.length) part.shown.push(allOf(patch, 'rare'));
      }
    if (growth && growth.look !== 'veins')
      seams.push({ part, at: middle.clone().setY(high), far: rng.range(0, 1) + (isBand ? -1 : 0) });
    return part;
  });
  if (growth) {
    const chosen: Vector3[] = [];
    const wanted = Math.round(growth.lumps * (isLarge ? 1 : 0.5));
    for (const { part, at } of seams.sort((p, q) => p.far - q.far)) {
      if (chosen.length >= wanted) break;
      if (chosen.some((other) => other.distanceTo(at) < 0.55)) continue;
      const wide = growth.size * [1.15, 0.65, 0.85][chosen.length % 3]!;
      const isRare = kind === 'ore' && chosen.length % 3 === 1;
      chosen.push(at);
      const on = at.clone().add(new Vector3(0, wide * 0.1, 0));
      part.shown.push(lump(on, wide, growth.sides, rng, isRare ? 'rare' : 'metal'));
    }
  }

  const under = drum(mouth - 0.2, -deep, -thick - 0.04, 9, rng);
  const lower = shatter(under, lows, next, 'break', long, 3).map(({ solid }): Part => {
    const { middle } = measure(solid);
    const isOre = !!growth && Math.abs(offLine(middle)) < mouth * 0.42;
    const top = new Vector3(rng.range(-0.16, 0.16), 1, rng.range(-0.16, 0.16)).normalize();
    const d = top.dot(new Vector3(middle.x, -thick - rng.range(0.08, 0.22), middle.z));
    let part = cut(solid, { out: top, d, kind: 'rock' });
    for (const { out, d: wall, kind: k } of solid)
      if (k === 'break' && Math.abs(out.y) < 0.5) part = cut(part, { out, d: wall - 0.03, kind: 'break' });
    return {
      shown: [],
      hidden: [isOre ? allOf(part, 'metal') : part],
      at: new Vector3(middle.x, -deep * 0.8, middle.z),
    };
  });
  return [...parts, ...lower];
}

/** A crystal with six sides and a point that is not quite in the middle. It breaks into two pieces. */
function shard(foot: Vector3, lean: number, turn: number, long: number, wide: number, rng: Rng): Part[] {
  const tilt = new Euler(0, turn, -lean, 'YZX');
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
  plane(down(), new Vector3(), 'break');
  const solid = solidOf(planes);
  const axis = up().applyEuler(tilt);
  // Slanted, as crystals break.
  const out = axis
    .clone()
    .add(new Vector3(rng.range(-0.3, 0.3), 0, rng.range(-0.3, 0.3)))
    .normalize();
  const d = out.dot(foot.clone().addScaledVector(axis, long * rng.range(0.42, 0.54)));
  const halves = [
    cut(solid, { out, d, kind: 'break' }),
    cut(solid, { out: out.clone().negate(), d: -d, kind: 'break' }),
  ];
  return halves.map((half, i): Part => ({
    shown: [half],
    hidden: [],
    at: measure(half).middle,
    // Crystals and the rock around them go in turns, so that there is something to see until the end.
    rank: rng.range(-0.4, 0.4) - (i ? 0 : 0.5),
  }));
}
/** Dark rock all around a pit, with crystals that grow from its floor. */
function geode(size: 'large' | 'small'): Part[] {
  const isLarge = size === 'large';
  const rng = new Rng(isLarge ? 71 : 72);
  const { mouth, deep } = hollowOf('crystal', size);
  const n = isLarge ? 14 : 4;
  const walls = Array.from({ length: n }, (_, i): Part => {
    // The side of the camera stays low, so that one looks in.
    const a = ((i + (isLarge ? 0 : 0.5)) / n) * Math.PI * 2;
    const span = isLarge ? Math.PI / n + 0.05 : 0.5;
    const ray = (b: number) => new Vector3(Math.cos(b), 0, Math.sin(b));
    const out = ray(a);
    const [left, right] = [ray(a - span - Math.PI / 2), ray(a + span + Math.PI / 2)];
    const wide = mouth * bulge(a);
    const thick = mouth * rng.range(0.16, 0.32);
    const inward = out.clone().negate().setY(0.55).normalize();
    const high = rng.range(-0.3, 0.26);
    const solid = solidOf<Skin>([
      { out, d: wide - 0.06, kind: 'rock' },
      { out: left, d: 0, kind: 'rock' },
      { out: right, d: 0, kind: 'rock' },
      {
        out: inward,
        d: inward.dot(
          out
            .clone()
            .multiplyScalar(wide - thick)
            .setY(high - 0.1),
        ),
        kind: 'rock',
      },
      {
        out: new Vector3(rng.range(-0.12, 0.12), 1, rng.range(-0.12, 0.12)).normalize(),
        d: high,
        kind: 'rock',
      },
      { out: down(), d: deep, kind: 'break' },
    ]);
    return { shown: [solid], hidden: [], at: measure(solid).middle, rank: rng.range(-0.4, 0.4) };
  });
  const list = isLarge
    ? [
        [-0.35, -0.5, 0.06, 0.4, 2.5, 0.42],
        [0.15, -0.7, 0.35, 1.0, 1.85, 0.32],
        [-0.85, -0.3, 0.4, -2.4, 1.6, 0.29],
        [0.85, 0.15, 0.1, 0.9, 2.05, 0.37],
        [1.15, -0.25, 0.4, 0.5, 1.4, 0.26],
        [0.6, 0.55, 0.42, -1.4, 1.25, 0.25],
        [-0.55, 0.65, 0.16, -0.5, 1.65, 0.31],
        [-0.1, 0.8, 0.45, -1.1, 0.9, 0.18],
      ]
    : [
        [-0.2, -0.15, 0.08, 0.4, 1.45, 0.29],
        [0.35, 0.05, 0.35, 0.6, 1.05, 0.22],
        [-0.15, 0.4, 0.38, -1.3, 0.85, 0.18],
      ];
  const shards = list.flatMap(([x, z, lean, turn, long, wide]) =>
    shard(new Vector3(x, -deep - 0.05, z), lean!, turn!, long!, wide!, rng),
  );
  return [...walls, ...shards];
}
/** What fell from the sky: a burnt ball that sank into the ground, with starlight in every crack. */
function star(): Part[] {
  const rng = new Rng(64);
  const { deep } = hollowOf('star', 'small');
  const middle = new Vector3(0, -deep + 0.62, 0);
  const planes = Array.from({ length: 16 }, (_, i): Plane<Skin> => {
    const y = 1 - (2 * (i + 0.5)) / 16;
    const flat = Math.sqrt(1 - y * y);
    const out = new Vector3(Math.cos(i * 2.4) * flat, y, Math.sin(i * 2.4) * flat);
    return { out, d: out.dot(middle) + rng.range(0.86, 0.96), kind: 'rock' };
  });
  const ball = cut(solidOf(planes), { out: down(), d: deep + 0.1, kind: 'break' });
  return shatter(ball, 10, () => rng.next(), 'break').map(({ solid, at }, i): Part => {
    let piece = solid;
    for (const { out, d, kind } of solid)
      if (kind === 'break') piece = cut(piece, { out, d: d - 0.035, kind });
    const crust = solid.find(({ kind, out }) => kind === 'rock' && out.y > 0.1);
    const shown = [piece];
    if (crust && i % 2 === 0)
      shown.push(lump(middleOf(crust.corners), rng.range(0.14, 0.22), 8, rng, i % 4 ? 'rare' : 'metal'));
    return { shown, hidden: [], at };
  });
}
/** A low stone that is half in the ground. */
function boulder(kind: RockKind): Part[] {
  const rng = new Rng(12);
  if (kind === 'crystal') {
    const foot = stone(new Vector3(0, 0.02, 0), [0.62, 0.26, 0.52], rng, 9) as Solid<Skin>;
    const shards = [
      ...shard(new Vector3(-0.05, 0.05, 0), 0.12, 0.4, 0.75, 0.19, rng),
      ...shard(new Vector3(0.18, 0.05, 0.08), 0.6, 1, 0.55, 0.15, rng),
    ];
    return [
      { shown: [foot, ...shards.flatMap(({ shown }) => shown)], hidden: [], at: new Vector3(0, 0.2, 0) },
    ];
  }
  const rock = stone(new Vector3(0, 0.1, 0), [0.72, 0.42, 0.6], rng, 11) as Solid<Skin>;
  const growth = GROWTH[kind];
  const shown = [rock];
  if (growth)
    for (const [x, y, z, size] of [
      [0.3, 0.38, 0.12, 0.2],
      [-0.28, 0.4, 0.2, 0.15],
      [0.02, 0.44, -0.22, 0.17],
    ] as const)
      shown.push(lump(new Vector3(x, y, z), size, growth.sides, rng, 'metal'));
  return [{ shown, hidden: [], at: new Vector3(0, 0.2, 0) }];
}
const middleOf = (points: readonly Vector3[]) =>
  points.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(points.length);

/** All pieces of one kind of rock. Together they are the whole of it. */
export function formation(kind: RockKind, size: FormationSize, look = 0): readonly Piece[] {
  const parts =
    size === 'loose'
      ? boulder(kind)
      : kind === 'crystal'
        ? geode(size)
        : kind === 'star'
          ? star()
          : bedrock(kind, size, look);
  const rng = new Rng(100 + look);
  const veins = palette.veins[kind];
  const isGlassy = kind === 'crystal';
  const colors: Record<Skin, Color> = {
    rock: new Color(veins.rock),
    break: 'inside' in veins ? new Color(veins.inside) : new Color(veins.rock).multiplyScalar(0.72),
    metal: new Color(veins.metal),
    rare: new Color('rare' in veins ? veins.rare : veins.metal),
    tip: new Color('tip' in veins ? veins.tip : veins.metal),
  };
  const shade = new Color(palette.veinShade);
  const { deep } = size === 'loose' ? { deep: 0.6 } : hollowOf(kind, size);
  const worn = (a: Skin): number =>
    a === 'rare' && kind === 'iron' ? 0 : a === 'rock' || a === 'break' ? 0.055 : 0.035;
  const isBelow = ({ out }: Side<Skin>) => out.y < -0.9;
  return parts.map(({ shown, hidden, at, rank = at.y }): Piece => {
    const bright = 1 + rng.range(-0.07, 0.07);
    const tone = (skin: Skin, p: Vector3, out: Vector3) => {
      const c = colors[skin].clone();
      // It is dark and cool down in the ground.
      const dark = Math.min(1, Math.max(0, -p.y / deep));
      if (isGlassy && (skin === 'metal' || skin === 'tip'))
        return c.lerp(colors.rare, 0.75 * dark).multiplyScalar(1 + 0.12 * out.y);
      if (skin === 'metal' || skin === 'rare')
        return c.multiplyScalar(1 + 0.16 * out.y).lerp(shade, 0.35 * dark);
      return c
        .multiplyScalar(bright * (1 + 0.14 * Math.max(0, out.y)))
        .lerp(shade, (isGlassy ? 0.75 : 0.6) * dark);
    };
    const join = (list: readonly Solid<Skin>[], wornBy: typeof worn) => {
      const made = list
        .filter((s) => s.length && measure(s).volume > 0.0004)
        .map((s) => shapeOfSolid(s, wornBy, tone, isBelow));
      return made.length ? mergeGeometries(made) : null;
    };
    const flat = () => 0;
    const shape = join([...shown, ...hidden], worn)!;
    const shell = join(shown, worn);
    setCoarse(shape, join([...shown, ...hidden], flat)!);
    if (shell) setCoarse(shell, join(shown, flat)!);
    const under = parts.flatMap((other, j) =>
      other.at.y > at.y + 0.18 && Math.hypot(other.at.x - at.x, other.at.z - at.z) < 0.62 ? [j] : [],
    );
    return { shape, shell, at, rank, under };
  });
}

/** A formation that nobody has touched, as one shape. */
export function wholeOf(pieces: readonly Piece[]): BufferGeometry {
  return joined(pieces.flatMap(({ shell }) => (shell ? [shell] : [])));
}

/**
 * The edge of earth around a hollow, with its sides and its floor. An empty one was filled up, so only the edge is left. It is
 * white, to get the color of the earth around it.
 */
export function hollow({ mouth, deep }: Hollow, isEmpty: boolean): BufferGeometry {
  const make = (n: number) => {
    const rng = new Rng(5);
    const bends = Array.from({ length: n }, () => rng.range(-1, 1));
    const position: number[] = [];
    const colors: number[] = [];
    const index: number[] = [];
    /** `r` paces beyond the mouth. */
    const ring = (r: number, y: number, light: number, bend: number) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const at = mouth * bulge(a) + r + bends[i]! * bend;
        position.push(Math.cos(a) * at, y + bends[(i + 5) % n]! * bend * 0.18, Math.sin(a) * at);
        colors.push(light, light, light);
      }
      return position.length / 3 - n;
    };
    const band = (outer: number, inner: number) => {
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        index.push(outer + i, inner + i, outer + j, outer + j, inner + i, inner + j);
      }
    };
    const floor = isEmpty ? -0.07 : -deep;
    band(ring(0.5, -0.07, 0.95, 0.2), ring(0.26, 0.05, 1.02, 0.12));
    const top = position.length / 3 - n;
    const lip = ring(0.02, 0.05, 1, 0.05);
    band(top, lip);
    // The sides have corners of their own, so that the edge is sharp.
    const low = isEmpty ? ring(-0.3, floor, 0.86, 0.05) : 0;
    if (isEmpty) band(lip, low);
    else {
      const first = ring(0.02, 0.05, 0.74, 0.05);
      band(first, ring(-0.08, floor, 0.3, 0.04));
    }
    if (!isEmpty) {
      const edge = ring(-0.08, floor, 0.3, 0.04);
      position.push(0, floor, 0);
      colors.push(0.26, 0.26, 0.26);
      const middle = position.length / 3 - 1;
      for (let i = 0; i < n; i++) index.push(edge + i, middle, edge + ((i + 1) % n));
    }
    const shape = new BufferGeometry();
    shape.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    shape.setAttribute('uv', new BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
    shape.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
    shape.setIndex(index);
    shape.computeVertexNormals();
    return shape;
  };
  const shape = make(26);
  setCoarse(shape, make(13));
  return shape;
}

/** Low stones around a hollow. `isEmpty` is for what is left in one. */
export function rubble(kind: RockKind, size: 'large' | 'small', isEmpty: boolean): BufferGeometry {
  const rng = new Rng(9);
  const { mouth } = hollowOf(kind, size);
  const n = size === 'large' ? 11 : 7;
  const shapes = Array.from({ length: n }, (_, i): BufferGeometry => {
    const d = isEmpty ? Math.sqrt((i + 0.4) / n) * mouth * 0.85 : mouth + rng.range(0.35, 0.8);
    const wide = isEmpty ? rng.range(0.16, 0.34) : rng.range(0.1, 0.27);
    const at = new Vector3(Math.cos(i * 2.4) * d, wide * 0.05, Math.sin(i * 2.4) * d);
    return nugget(kind, i % 4 === 2 ? 'metal' : 'rock', wide, rng, at);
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
