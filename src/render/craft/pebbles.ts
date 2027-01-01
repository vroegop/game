import { type BufferGeometry, Color, Vector3 } from 'three';
import { Rng } from '../../core/rng';
import { finer } from '../engine/finer';
import type { Part } from '../engine/geometry';
import { paint } from '../engine/paint';
import { palette } from '../palette';
import { joined, roundStone, stone } from './formation';
import { cut, shapeOfSolid, solidOf } from './solid';

/** Stones that water made round: a large one with two small ones beside it. Each `look` has other colors and shapes. */
export function pebbles(look: number): readonly Part[] {
  const rng = new Rng(40 + look);
  const colors = palette.pebbles;
  const one = (x: number, z: number, size: number, i: number) => {
    const color = new Color(colors[(look + i) % colors.length]);
    const solid = stone(new Vector3(x, size * 0.12, z), [size, size * 0.62, size * 0.8], rng, i ? 7 : 9);
    return roundStone(solid, size * 0.26, ({ y }) => color.clone().multiplyScalar(0.96 + 0.16 * y));
  };
  const turn = rng.next() * 6;
  const beside = (d: number, a: number) => [Math.cos(turn + a) * d, Math.sin(turn + a) * d] as const;
  return [
    [
      joined([one(0, 0, 0.36, 0), one(...beside(0.46, 0), 0.19, 1), one(...beside(0.4, 1.25), 0.12, 2)]),
      paint,
    ],
  ];
}

/** The same stones without any edge left, for who looks at them from close by. */
export const worn = (stones: readonly Part[]): Part[] =>
  stones.map(([source, material]) => {
    const shape = source.clone();
    const [position, normal] = [shape.getAttribute('position'), shape.getAttribute('normal')];
    // All sides that meet somewhere share their light there.
    const looks = new Map<string, Vector3>();
    const placeOf = Array.from({ length: position.count }, (_, i) => {
      const place = [0, 1, 2].map((k) => position.getComponent(i, k).toFixed(3)).join();
      if (!looks.has(place)) looks.set(place, new Vector3());
      looks.get(place)!.add(new Vector3().fromBufferAttribute(normal, i));
      return place;
    });
    for (const look of looks.values()) look.normalize();
    placeOf.forEach((place, i) => {
      const { x, y, z } = looks.get(place)!;
      normal.setXYZ(i, x, y, z);
    });
    return [finer(shape), material];
  });

/** A large round stone of a harbor, about as wide as it is high. */
export function seaStone(): readonly Part[] {
  const color = new Color(palette.pebbles[1]);
  const shape = roundStone(
    stone(new Vector3(0, 0.5, 0), [1.05, 1.15, 0.95], new Rng(6), 13),
    0.13,
    (out, { y }) => color.clone().multiplyScalar(0.72 + 0.16 * out.y + 0.24 * Math.min(1, Math.max(0, y))),
  );
  return [[shape, paint]];
}

/** How deep the water is around a stone to step on, and how high it stands. */
const [FOOT, TOP] = [-0.75, 0.03];
/** A flat stone in the river. It is dark where it is wet, and some have moss. */
export function steppingStone(size: number, color: string, isMossy: boolean, rng: Rng): BufferGeometry {
  const sides = rng.int(6, 8);
  const turn = rng.next() * 6;
  let solid = solidOf<'side'>([
    ...Array.from({ length: sides }, (_, i) => {
      const a = turn + ((i + rng.range(-0.2, 0.2)) / sides) * Math.PI * 2;
      const out = new Vector3(Math.cos(a), 0.22, Math.sin(a)).normalize();
      return { out, d: size * rng.range(0.86, 1), kind: 'side' as const };
    }),
    { out: new Vector3(0, 1, 0), d: TOP, kind: 'side' },
  ]);
  solid = cut(solid, { out: new Vector3(0, -1, 0), d: -FOOT, kind: 'side' });
  const [dry, wet] = [
    new Color(isMossy ? palette.waystone.moss : color),
    new Color(color).multiplyScalar(0.55),
  ];
  return shapeOfSolid(
    solid,
    () => 0.085,
    (_kind, { y }, out) =>
      out.y > 0.9 ? dry.clone() : wet.clone().lerp(new Color(color), Math.max(0, 1 + y * 3.2) * 0.7),
  );
}
