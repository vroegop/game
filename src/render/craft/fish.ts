import { BufferAttribute, BufferGeometry, Color, Group, MathUtils } from 'three';
import type { FishId } from '../../core/data';
import { bake, build } from '../engine/geometry';
import { palette } from '../palette';
import { block, shapes, smooth } from './block';

interface FishColors {
  back: string;
  belly: string;
  fin: string;
  /** Of stripes and spots. Without it they have the color of the fins. */
  mark?: string;
}
type Tail = 'fork' | 'moon' | 'fan' | 'ribbon';
type Marks = 'stripes' | 'spots' | 'line' | 'none';
interface FishShape {
  /** Next to a trout. */
  length?: number;
  height?: number;
  tail?: Tail;
  /** Back fin: how high, and which part of the back it covers. */
  fin?: readonly [high: number, long: number];
  marks?: Marks;
  /** What only a few kinds have. */
  has?: 'bill' | 'whiskers' | 'lamp' | 'crown';
}
/** What KayKit has no models for: one kind of fish each. */
const SHAPES: Record<FishId, FishShape> = {
  perch: { length: 0.85, height: 1.1, marks: 'stripes', fin: [1.15, 0.8] },
  bream: { length: 0.85, height: 1.5 },
  trout: { marks: 'spots', tail: 'fan' },
  pike: { length: 1.4, height: 0.8, marks: 'spots', fin: [0.8, 0.35] },
  goldenCarp: { height: 1.35, tail: 'fan', fin: [1.2, 0.9] },
  herring: { length: 0.9, height: 0.7, fin: [0.8, 0.5] },
  mackerel: { length: 1.05, height: 0.8, tail: 'moon', marks: 'stripes', fin: [0.7, 0.5] },
  seaBass: { length: 1.1, height: 1.15, fin: [1.25, 0.8] },
  tuna: { length: 1.35, height: 1.35, tail: 'moon', fin: [1.2, 0.35] },
  moonfish: { length: 0.9, height: 1.9, tail: 'moon', marks: 'spots', fin: [1.2, 0.5] },
  carp: { height: 1.45, tail: 'fan', fin: [1, 0.9] },
  eel: { length: 1.5, height: 0.5, tail: 'ribbon', fin: [0.8, 1.2] },
  catfish: { length: 1.3, height: 1.15, tail: 'fan', has: 'whiskers', fin: [0.9, 0.4] },
  salmon: { length: 1.25, height: 1.05, marks: 'line' },
  sunbream: { length: 0.85, height: 1.6, marks: 'line', fin: [1.1, 0.9] },
  icecod: { length: 1.15, height: 1.05, marks: 'spots', tail: 'fan' },
  petalfish: { length: 0.75, height: 1.6, tail: 'fan', fin: [1.8, 0.9] },
  lanternfish: { length: 0.75, height: 1.15, has: 'lamp', marks: 'spots' },
  marlin: { length: 1.6, height: 0.95, tail: 'moon', has: 'bill', fin: [1.9, 0.75] },
  halibut: { length: 1.1, height: 2, tail: 'fan', marks: 'spots', fin: [0.6, 1.2] },
  oarfish: { length: 1.9, height: 0.6, tail: 'ribbon', fin: [1.4, 1.2], has: 'crown' },
  mossback: { length: 1.45, height: 1.6, tail: 'fan', marks: 'spots', fin: [1.3, 0.9] },
  sunscale: { length: 1.4, height: 1.75, tail: 'moon', marks: 'line', fin: [1.6, 0.9] },
  frostfang: { length: 1.7, height: 1.25, marks: 'stripes', fin: [1.7, 0.8] },
  petalqueen: { length: 1.2, height: 2.1, tail: 'fan', fin: [1.7, 1], has: 'crown' },
  deepking: { length: 1.8, height: 1.7, tail: 'moon', marks: 'stripes', fin: [1.5, 0.9], has: 'lamp' },
};
/** How long and how high a kind is, for whoever has to make room for it. */
export const sizeOf = (id: FishId): readonly [length: number, height: number] => {
  const { length = 1, height = 1 } = SHAPES[id];
  return [length, height];
};

/** From the tail to the nose: how far, and how high and thick the body is there. */
const BODY = [
  [0, 0.24, 0.2],
  [0.13, 0.4, 0.42],
  [0.32, 0.8, 0.82],
  [0.52, 1, 1],
  [0.7, 0.98, 1],
  [0.86, 0.74, 0.8],
  [0.95, 0.46, 0.52],
  [1, 0.16, 0.18],
] as const;
const [TAIL, LONG, HIGH, THICK] = [-0.38, 0.8, 0.185, 0.125];
const SIDES = 10;
/** Half the height and half the thickness at a place along the body. */
function bodyAt(k: number): readonly [number, number] {
  const next = Math.max(
    1,
    BODY.findIndex(([at]) => at >= k),
  );
  const [a, b] = [BODY[next - 1]!, BODY[next]!];
  const t = (k - a[0]) / (b[0] - a[0]);
  return [MathUtils.lerp(a[1], b[1], t) * HIGH, MathUtils.lerp(a[2], b[2], t) * THICK];
}

/** A round body with its back to -z, dark above and light below, as it lies on its side. */
function body(length: number, height: number, { back, belly }: FishColors): BufferGeometry {
  const points: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const [dark, light, color] = [new Color(back), new Color(belly), new Color()];
  const corner = (x: number, y: number, z: number, up: number) => {
    points.push(x, y, z);
    color.lerpColors(light, dark, MathUtils.smoothstep(up, -0.5, 0.25));
    // The back is darkest along its middle.
    color.multiplyScalar(1 - 0.18 * MathUtils.smoothstep(up, 0.4, 1)).toArray(colors, colors.length);
  };
  for (const [k, high, thick] of BODY)
    for (let i = 0; i < SIDES; i++) {
      const a = (i / SIDES) * Math.PI * 2;
      const up = Math.cos(a);
      corner((TAIL + k * LONG) * length, Math.sin(a) * thick * THICK, -up * high * HIGH * height, up);
    }
  const ends = [0, BODY.length - 1] as const;
  for (const row of ends) corner((TAIL + BODY[row]![0] * LONG + (row ? 0.012 : 0)) * length, 0, 0, 0);
  const [first, last] = [BODY.length * SIDES, BODY.length * SIDES + 1];
  for (let i = 0; i < SIDES; i++) {
    const next = (i + 1) % SIDES;
    for (let row = 1; row < BODY.length; row++) {
      const [a, b, c, d] = [
        (row - 1) * SIDES + i,
        (row - 1) * SIDES + next,
        row * SIDES + i,
        row * SIDES + next,
      ];
      index.push(a, b, c, b, d, c);
    }
    const nose = (BODY.length - 1) * SIDES;
    index.push(first, next, i, last, nose + i, nose + next);
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  shape.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shape;
}

type Spot = readonly [x: number, z: number];
/** A fin: thick in the middle and thin at the edge. The first spot is the middle, the others are its outline. */
function finOf([middle, ...edge]: readonly Spot[], thick = 0.03): BufferGeometry {
  const [x, z] = middle!;
  const points = [x, thick, z, x, -thick, z, ...edge.flatMap(([a, b]) => [a, 0, b])];
  const index: number[] = [];
  edge.forEach((_, i) => {
    const [a, b] = [2 + i, 2 + ((i + 1) % edge.length)];
    index.push(0, a, b, 1, b, a);
  });
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  shape.setIndex(index);
  return smooth(shape);
}
/** From where the body ends to -x. */
const TAILS: Record<Tail, readonly Spot[]> = {
  fork: [
    [-0.06, 0],
    [0.05, 0.03],
    [-0.08, 0.13],
    [-0.2, 0.18],
    [-0.13, 0.06],
    [-0.1, 0],
    [-0.13, -0.06],
    [-0.2, -0.18],
    [-0.08, -0.13],
    [0.05, -0.03],
  ],
  moon: [
    [-0.03, 0],
    [0.05, 0.025],
    [-0.05, 0.12],
    [-0.17, 0.25],
    [-0.1, 0.1],
    [-0.07, 0],
    [-0.1, -0.1],
    [-0.17, -0.25],
    [-0.05, -0.12],
    [0.05, -0.025],
  ],
  fan: [
    [-0.08, 0],
    [0.05, 0.035],
    [-0.08, 0.13],
    [-0.19, 0.16],
    [-0.22, 0.07],
    [-0.2, 0],
    [-0.22, -0.07],
    [-0.19, -0.16],
    [-0.08, -0.13],
    [0.05, -0.035],
  ],
  ribbon: [
    [-0.08, 0],
    [0.06, 0.05],
    [-0.1, 0.06],
    [-0.26, 0],
    [-0.1, -0.06],
    [0.06, -0.05],
  ],
};
const whole = [1, 1, 1] as const;
/** KayKit has fish in a barrel, but no loose one. This one lies on its side, as long as a log is wide. */
export function fish({
  colors = palette.fish,
  length = 1,
  height = 1,
  tail = 'fork',
  fin = [1, 0.6],
  marks = 'none',
  has,
}: FishShape & { colors?: FishColors } = {}): Group {
  const g = new Group();
  const { eye } = palette.fish;
  const mark = colors.mark ?? colors.fin;
  const at = (k: number) => (TAIL + k * LONG) * length;
  const y = THICK + 0.005;
  /** A thin fin, in place. */
  const put = (spots: readonly Spot[], thick?: number, color = colors.fin) =>
    block(g, finOf(spots, thick), { color, at: [0, y, 0], size: whole, fade: 0 });
  /**
   * Something flat that follows the body, on both sides. Its spots are the middle and then the outline: a place
   * along the body, how high (-1 is the belly and 1 the back), and how far it stands off.
   */
  const onSides = (spots: readonly (readonly [k: number, up: number, off?: number])[], color: string) => {
    for (const side of [-1, 1]) {
      const points = spots.flatMap(([k, up, off = 0]) => {
        const [half, deep] = bodyAt(k);
        return [at(k), side * (deep * Math.sqrt(1 - up * up) + 0.004 + off), -up * (half * height + 0.003)];
      });
      const last = spots.length - 1;
      const index = Array.from({ length: last }, (_, n) => {
        const [a, b] = [n + 1, ((n + 1) % last) + 1];
        return side > 0 ? [0, a, b] : [0, b, a];
      });
      const shape = new BufferGeometry();
      shape.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
      shape.setIndex(index.flat());
      block(g, smooth(shape), { color, at: [0, y, 0], size: whole, fade: 0 });
    }
  };
  /** An outline of six corners, `long` and `high` in paces. */
  const patch = (k: number, up: number, long: number, high: number) => {
    const [along, tall] = [long / LONG / length, high / (bodyAt(k)[0] * height)];
    onSides(
      [
        [k, up] as const,
        ...[0, 1, 2, 3, 4, 5].map((n) => {
          const a = (n / 6) * Math.PI * 2;
          return [k + Math.cos(a) * along, Math.max(-0.98, Math.min(0.98, up + Math.sin(a) * tall))] as const;
        }),
      ],
      mark,
    );
  };
  block(g, body(length, height, colors), { color: colors.back, at: [0, y, 0], size: whole, fade: 0.05 });

  const wide = 0.55 + height * 0.45;
  put(TAILS[tail].map(([x, z]) => [at(0) + x * (0.8 + length * 0.2), z * wide]));
  // The fin on its back leans to the tail, with a wavy edge. Two small ones are under it.
  const [high, long] = fin;
  const top = (k: number) => -bodyAt(k)[0] * height * 0.82;
  const [from, to] = [Math.min(0.86, 0.56 + long * 0.28), Math.max(0.1, 0.56 - long * 0.36)];
  const middle = (from + to) / 2;
  const rise = 0.1 * high * (0.6 + height * 0.4);
  put([
    [at(middle), top(middle) - rise * 0.3],
    [at(from), top(from)],
    [at(middle + (from - middle) * 0.35), top(middle) - rise * 1.25],
    [at(middle), top(middle) - rise],
    [at(middle - (from - middle) * 0.6), top(middle) - rise * 1.05],
    [at(to) - 0.05, top(to) - rise * 0.75],
    [at(to), top(to)],
    [at(middle), top(middle) * 0.7],
  ]);
  for (const [k, size] of [
    [0.24, 0.8],
    [0.6, 1],
  ] as const) {
    const foot = bodyAt(k)[0] * height * 0.85;
    put([
      [at(k) - 0.03, foot + 0.02 * size],
      [at(k) + 0.06 * size, foot - 0.01],
      [at(k) - 0.05 * size, foot + 0.09 * size],
      [at(k) - 0.1 * size, foot + 0.075 * size],
      [at(k) - 0.06 * size, foot - 0.02],
    ]);
  }
  // A fin behind the gills, an eye and a mouth on both sides.
  const out = 0.05;
  onSides(
    [
      [0.52, -0.3, out * 0.7],
      [0.64, -0.18, 0.005],
      [0.52, -0.02, out],
      [0.41, -0.1, out * 1.4],
      [0.43, -0.4, out * 1.2],
      [0.63, -0.42, 0.005],
    ],
    colors.fin,
  );
  const [, deep] = bodyAt(0.86);
  const size = 0.042 * (0.75 + Math.min(height, 1.6) * 0.25);
  for (const side of [-1, 1]) {
    const where = [at(0.86), y + side * deep * 0.82, -0.025 * height] as const;
    block(g, shapes.ball, { color: palette.white, at: where, size: [size, size * 0.8, size], fade: 0 });
    block(g, shapes.ball, {
      color: eye,
      at: [where[0] + size * 0.2, where[1] + side * size * 0.45, where[2]],
      size: [size * 0.62, size * 0.5, size * 0.62],
      fade: 0,
    });
  }

  if (marks === 'stripes')
    for (const k of [0.2, 0.34, 0.48, 0.62])
      onSides(
        [
          [k, 0.55, 0.012],
          [k - 0.025, 0.95, 0.006],
          [k - 0.03, 0.55, 0.012],
          [k - 0.01, -0.1, 0.004],
          [k + 0.025, 0.55, 0.012],
          [k + 0.025, 0.95, 0.006],
        ],
        mark,
      );
  if (marks === 'spots')
    for (const [k, up, size] of [
      [0.2, 0.35, 0.8],
      [0.31, 0.72, 0.9],
      [0.38, 0.2, 1],
      [0.48, 0.62, 1.2],
      [0.56, 0.18, 0.9],
      [0.66, 0.66, 1],
    ] as const)
      patch(k, up, 0.022 * size * Math.sqrt(height), 0.022 * size * Math.sqrt(height));
  if (marks === 'line')
    for (const k of [0.17, 0.33, 0.49, 0.65]) patch(k, 0.12, 0.055 * length, 0.012 * height);

  if (has === 'bill')
    block(g, smooth(shapes.cone), {
      color: colors.back,
      at: [at(1) + 0.13, y, -0.01],
      size: [0.026, 0.34, 0.026],
      turn: [0, 0, -Math.PI / 2],
    });
  if (has === 'whiskers')
    for (const [side, turn] of [
      [-1, 0.5],
      [1, 0.5],
      [1, 1.1],
    ] as const)
      block(g, shapes.cylinder, {
        color: colors.fin,
        at: [at(0.98) - 0.03, y + side * 0.05, 0.07 + turn * 0.035],
        size: [0.011, 0.2, 0.011],
        turn: [Math.PI / 2 - 0.2 * side, 0, turn],
      });
  if (has === 'lamp') {
    const front = [at(1) + 0.03, y, -0.2 * height] as const;
    put(
      [
        [at(0.85), -0.17 * height],
        [at(0.72), top(0.72)],
        [at(0.85), -0.215 * height],
        [front[0], front[2]],
        [at(0.85), -0.18 * height],
      ],
      0.012,
    );
    block(g, shapes.ball, { color: palette.glowcap.spots, at: front, size: [0.05, 0.05, 0.05], fade: 0 });
  }
  if (has === 'crown')
    for (const k of [0, 1, 2])
      put(
        [
          [at(0.86) - k * 0.05, -0.17 * height],
          [at(0.9) - k * 0.05, -0.1 * height],
          [at(0.84) - k * 0.07, -0.17 * height - 0.15 + k * 0.03],
          [at(0.82) - k * 0.05, -0.12 * height],
        ],
        0.015,
      );
  return build(bake(g));
}
/** One kind of fish, in its own colors and shape. */
export const fishOf = (id: FishId): Group =>
  new Group().add(fish({ ...SHAPES[id], colors: palette.fishes[id] }));

/** From the grill, with its marks. */
export function cookedFish(shape: Pick<FishShape, 'length' | 'height'> = {}): Group {
  return fish({ ...shape, colors: { ...palette.grilled, mark: palette.grilled.stripe }, marks: 'stripes' });
}
