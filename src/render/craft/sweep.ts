import type { Color } from 'three';
import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Mesh, Vector3 } from 'three';
import { paint } from '../engine/paint';

type Spot = readonly [x: number, y: number, z: number];
export interface Sweep {
  /** Places that it goes through, as smoothly as it can. */
  path: readonly Spot[];
  /** Half as wide, and half as thick, from the beginning (0) to the end (1). */
  wide: (along: number) => number;
  thick?: (along: number) => number;
  /** Which way its wide side goes. */
  across: Spot;
  /** Its color along it, and around it: 0 on the wide side, 0.25 on the thick one. */
  color: (along: number, around: number) => Color;
  rings?: number;
  sides?: number;
  /** Whether its ends are round. Flat ends stay open, for what nobody looks into. */
  round?: boolean;
}
/** Rings that make an end round. */
const ROUNDING = [1, 0.8, 0.42];

/**
 * Something round that bends, such as a finger, a sleeve or the limb of a bow. It is smooth all around, for what is
 * seen from so close that the corners of a cylinder would show.
 */
export function sweep({
  path,
  wide,
  thick = wide,
  across,
  color,
  rings = 12,
  sides = 10,
  round = true,
}: Sweep): Mesh {
  const curve = new CatmullRomCurve3(
    path.map((spot) => new Vector3(...spot)),
    false,
    'centripetal',
  );
  const long = curve.getLength();
  /** Where each ring is, how far it sticks out beyond the path, and its part of the full size. */
  const stations: (readonly [along: number, out: number, size: number])[] = [];
  const cap = (end: 0 | 1) =>
    ROUNDING.map((out) => [end, (end ? 1 : -1) * out * thick(end), Math.sqrt(1 - out * out * 0.98)] as const);
  if (round) stations.push(...cap(0));
  for (let i = 0; i <= rings; i++) stations.push([i / rings, 0, 1]);
  if (round) stations.push(...cap(1).reverse());
  const positions: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const [u, v, way] = [new Vector3(), new Vector3(), new Vector3()];
  const side = new Vector3(...across);
  stations.forEach(([along, out, size], row) => {
    const at = curve.getPointAt(along);
    way.copy(curve.getTangentAt(along));
    at.addScaledVector(way, out);
    v.crossVectors(way, side).normalize();
    u.crossVectors(v, way).normalize();
    for (let i = 0; i < sides; i++) {
      const around = i / sides;
      const a = around * Math.PI * 2;
      const [x, y] = [Math.cos(a) * wide(along) * size, Math.sin(a) * thick(along) * size];
      positions.push(at.x + u.x * x + v.x * y, at.y + u.y * x + v.y * y, at.z + u.z * x + v.z * y);
      const { r, g, b } = color(along + out / long, around);
      colors.push(r, g, b);
      if (!row) continue;
      const next = (i + 1) % sides;
      const [p, q] = [(row - 1) * sides + i, (row - 1) * sides + next];
      index.push(p, q, p + sides, q, q + sides, p + sides);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return new Mesh(geometry, paint);
}
/** From one number to the next, at evenly spaced places. */
export const between =
  (...sizes: readonly number[]) =>
  (along: number): number => {
    const at = Math.min(1, Math.max(0, along)) * (sizes.length - 1);
    const i = Math.min(sizes.length - 2, Math.floor(at));
    const k = at - i;
    const t = k * k * (3 - 2 * k);
    return sizes[i]! + (sizes[i + 1]! - sizes[i]!) * t;
  };
