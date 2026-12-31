import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three';

export type Point = readonly [number, number, number];
interface SheetOptions {
  /** Seen from both sides, and not only from outside. */
  twoSided?: boolean;
  /** A color for every strip between two rows. Without it `block` gives it one color. */
  colors?: readonly string[];
}
/** A sheet between rows of points, such as a sail. Light runs over it without a fold. */
export function sheet(
  rows: readonly (readonly Point[])[],
  { twoSided = false, colors }: SheetOptions = {},
): BufferGeometry {
  const points = rows.map((row) => row.map((p) => new Vector3(...p)));
  // Every triangle counts for as much as it is large.
  const normals = points.map((row) => row.map(() => new Vector3()));
  const [ab, ac] = [new Vector3(), new Vector3()];
  const add = (...corners: readonly (readonly [number, number])[]) => {
    const [a, b, c] = corners.map(([j, i]) => points[j]![i]!) as [Vector3, Vector3, Vector3];
    ab.subVectors(b, a).cross(ac.subVectors(c, a));
    for (const [j, i] of corners) normals[j]![i]!.add(ab);
  };
  const p: number[] = [];
  const n: number[] = [];
  const c: number[] = [];
  const index: number[] = [];
  for (let j = 1; j < rows.length; j++)
    for (let i = 1; i < rows[j]!.length; i++) {
      add([j - 1, i - 1], [j - 1, i], [j, i]);
      add([j - 1, i - 1], [j, i], [j, i - 1]);
    }
  for (const side of twoSided ? [1, -1] : [1])
    for (let j = 1; j < rows.length; j++) {
      const first = p.length / 3;
      const across = rows[j]!.length;
      const color = new Color(colors?.[j - 1]);
      for (const row of [j - 1, j])
        for (let i = 0; i < across; i++) {
          p.push(...points[row]![i]!.toArray());
          n.push(...ab.copy(normals[row]![i]!).normalize().multiplyScalar(side).toArray());
          c.push(...color.toArray());
        }
      for (let i = 1; i < across; i++) {
        const [a, b, d, e] = [first + i - 1, first + i, first + across + i, first + across + i - 1];
        index.push(...(side > 0 ? [a, b, d, a, d, e] : [d, b, a, e, d, a]));
      }
    }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new Float32BufferAttribute(p, 3));
  shape.setAttribute('normal', new Float32BufferAttribute(n, 3));
  if (colors) shape.setAttribute('color', new Float32BufferAttribute(c, 3));
  shape.setIndex(index);
  return shape;
}
