import { BufferGeometry, Float32BufferAttribute } from 'three';

export type Point = readonly [number, number, number];
/** A sheet between rows of points, seen from both sides or only from outside. */
export function sheet(rows: readonly (readonly Point[])[], twoSided = false): BufferGeometry {
  const p: number[] = [];
  const quad = (a: Point, b: Point, c: Point, d: Point) => p.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let j = 1; j < rows.length; j++)
    for (let i = 1; i < rows[j]!.length; i++) {
      const [a, b, c, d] = [rows[j - 1]![i - 1]!, rows[j - 1]![i]!, rows[j]![i]!, rows[j]![i - 1]!];
      quad(a, b, c, d);
      if (twoSided) quad(d, c, b, a);
    }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new Float32BufferAttribute(p, 3));
  shape.computeVertexNormals();
  shape.setAttribute('uv', new Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2));
  return shape;
}
