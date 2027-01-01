import { BufferAttribute, BufferGeometry, Color, Group, Vector3 } from 'three';
import type { StoneId } from '../../core/data';
import { bake, build } from '../engine/geometry';
import { palette } from '../palette';
import { block, smooth } from './block';

type Outline = readonly (readonly [x: number, y: number])[];
/** Around the girdle, seen from the front. Each stone has a shape of its own, so color is not all that tells them apart. */
const around = (sides: number, wide: number, high: number, from = 0): Outline =>
  Array.from({ length: sides }, (_, i) => {
    const turn = ((i + from) / sides) * Math.PI * 2;
    return [Math.sin(turn) * wide, Math.cos(turn) * high] as const;
  });
const DROP: Outline = [
  [0, 1.15],
  [0.34, 0.55],
  [0.66, 0],
  [0.68, -0.38],
  [0.4, -0.75],
  [0, -0.88],
  [-0.4, -0.75],
  [-0.68, -0.38],
  [-0.66, 0],
  [-0.34, 0.55],
];
/** A rectangle without its corners. */
const step = (wide: number, high: number, off: number): Outline => [
  [wide - off, high],
  [wide, high - off],
  [wide, off - high],
  [wide - off, -high],
  [off - wide, -high],
  [-wide, off - high],
  [-wide, high - off],
  [off - wide, high],
];

interface Cut {
  outline: Outline;
  /** From the flat top to the point: how wide, and how far to the front. */
  layers: readonly (readonly [scale: number, depth: number])[];
  /** Polished round, without facets. */
  isRound?: boolean;
}
const facets = (table: number, crown: number, deep: number): Cut['layers'] => [
  [table, crown],
  [(1 + table) / 2 + 0.06, crown * 0.62],
  [1, 0.06],
  [0.96, -0.06],
  [0.5, -deep * 0.6],
  [0, -deep],
];
const DOME: Cut['layers'] = [
  [0, 0.46],
  [0.38, 0.42],
  [0.7, 0.3],
  [0.93, 0.1],
  [1, -0.06],
  [0.86, -0.22],
  [0, -0.26],
];
const CUTS: Record<StoneId, Cut> = {
  amber: { outline: around(12, 0.74, 0.92), layers: DOME, isRound: true },
  moonstone: { outline: around(14, 0.96, 0.7), layers: DOME, isRound: true },
  jade: { outline: step(0.82, 0.82, 0.24), layers: facets(0.62, 0.3, 0.5) },
  aquamarine: { outline: DROP, layers: facets(0.5, 0.34, 0.6) },
  sapphire: { outline: around(6, 0.94, 0.94), layers: facets(0.56, 0.34, 0.62) },
  amethyst: { outline: step(0.62, 1, 0.26), layers: facets(0.55, 0.32, 0.55) },
  diamond: { outline: around(10, 0.95, 0.95, 0.5), layers: facets(0.55, 0.38, 0.85) },
};

/** How bright a facet is by where it looks: light from above on the left, and a deep color below. */
const SPARKLE = 0.09;
const LIGHT = new Vector3(-0.45, 0.75, 0.5).normalize();

/** One stone with its flat top to the front (+z), about two paces high. */
function shapeOf(id: StoneId): BufferGeometry {
  const { outline, layers, isRound } = CUTS[id];
  const n = outline.length;
  const point = (layer: number, i: number): Vector3 => {
    const [scale, depth] = layers[layer]!;
    // Every other layer is turned by half a side, which makes the triangles of a brilliant.
    const between = !isRound && layer % 2 === 1;
    const [a, b] = [outline[i % n]!, outline[(i + 1) % n]!];
    const [x, y] = between ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : a;
    return new Vector3(x * scale, y * scale, depth);
  };
  const corners: Vector3[] = [];
  const top = new Vector3(0, 0, layers[0]![1]);
  if (layers[0]![0]) for (let i = 0; i < n; i++) corners.push(top, point(0, i + 1), point(0, i));
  for (let layer = 0; layer < layers.length - 1; layer++) {
    const isOdd = !isRound && layer % 2 === 1;
    for (let i = 0; i < n; i++) {
      const [a, b] = [point(layer, i), point(layer, i + 1)];
      const [c, d] = [point(layer + 1, i), point(layer + 1, i + 1)];
      if (isOdd) corners.push(a, d, c, a, b, d);
      else corners.push(a, b, c, b, d, c);
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute(
    'position',
    new BufferAttribute(new Float32Array(corners.flatMap((p) => p.toArray())), 3),
  );
  shape.computeVertexNormals();
  const made = isRound ? smooth(shape) : shape;
  const [deep, main, light] = palette.stones[id].map((c) => new Color(c)) as [Color, Color, Color];
  const normal = made.getAttribute('normal');
  const colors = new Float32Array(normal.count * 3);
  const look = new Vector3();
  const color = new Color();
  for (let i = 0; i < normal.count; i++) {
    const k = look.fromBufferAttribute(normal, i).dot(LIGHT);
    // The table shows the middle color, so that it does not look like a mirror.
    if (k > 0) color.copy(main).lerp(light, Math.min(1, k * k * 1.15));
    else color.copy(main).lerp(deep, Math.min(1, -k * 1.5));
    // No two facets beside each other are equally bright, so it sparkles like cut stone.
    if (!isRound) color.multiplyScalar(1 + SPARKLE * (((Math.floor(i / 3) * 5) % 7) / 3 - 1));
    color.toArray(colors, i * 3);
  }
  made.setAttribute('color', new BufferAttribute(colors, 3));
  return made;
}
const made = new Map<StoneId, BufferGeometry>();
const stoneShape = (id: StoneId): BufferGeometry => {
  let shape = made.get(id);
  if (!shape) made.set(id, (shape = shapeOf(id)));
  return shape;
};

/** Adds a stone to something, `size` paces from its middle to its edge. */
export function addStone(
  g: Group,
  id: StoneId,
  at: readonly [number, number, number],
  size: number,
  turn: readonly [number, number, number] = [0, 0, 0],
): void {
  block(g, stoneShape(id), { color: palette.stones[id][1], at, size: [size, size, size], turn, fade: 0 });
}
/** A loose one. It leans back, with its flat top to whoever looks. */
export function looseStone(id: StoneId): Group {
  const g = new Group();
  addStone(g, id, [0, 0.36, 0], 0.38, [-0.5, 0.45, 0.12]);
  return build(bake(g));
}
