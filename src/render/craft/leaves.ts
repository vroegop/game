import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { smooth } from './block';

interface Blade {
  /** Half its width at places from the foot (0) to the tip (1). */
  outline: readonly (readonly [along: number, half: number])[];
  /** How far the tip rises and falls, next to a length of 1. */
  rise?: number;
  droop?: number;
  /** How far the middle lies below the sides, as in a palm leaf. Without it a blade is flat across. */
  fold?: number;
}
/**
 * A thin leaf or petal from the origin to +x, with its upper side to +y. Both sides catch the light from above, as
 * thin leaves do when the sun shines through, so none of them looks black from below.
 */
export function blade({ outline, rise = 0, droop = 0, fold = 0 }: Blade): BufferGeometry {
  const across = fold ? 3 : 2;
  const points: number[] = [];
  const index: number[] = [];
  outline.forEach(([along, half], row) => {
    const y = rise * along - droop * along * along;
    for (let i = 0; i < across; i++) {
      const side = (i / (across - 1)) * 2 - 1;
      points.push(along, y - (side === 0 ? fold * half : 0), -side * half);
    }
    if (!row) return;
    for (let i = 1; i < across; i++) {
      const [a, b] = [(row - 1) * across + i - 1, (row - 1) * across + i];
      const [c, d] = [a + across, b + across];
      index.push(a, c, b, b, c, d);
    }
  });
  const upper = new BufferGeometry();
  upper.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  upper.setIndex(index);
  upper.computeVertexNormals();
  const normal = upper.getAttribute('normal');
  // A tip without any width has no side of its own to look at.
  const up = new Vector3();
  for (let i = 0; i < normal.count; i++)
    if (up.fromBufferAttribute(normal, i).lengthSq() < 0.5) normal.setXYZ(i, 0, 1, 0);
  const both = new BufferGeometry();
  const twice = (values: ArrayLike<number>) =>
    new BufferAttribute(new Float32Array([...Array.from(values), ...Array.from(values)]), 3);
  both.setAttribute('position', twice(points));
  both.setAttribute('normal', twice(normal.array));
  const count = points.length / 3;
  const under = [];
  for (let i = 0; i < index.length; i += 3)
    under.push(index[i]! + count, index[i + 2]! + count, index[i + 1]! + count);
  // Where the outline has no width, half of the triangles are nothing.
  const at = (i: number) => new Vector3().fromArray(points, (i % count) * 3);
  const all = [...index, ...under];
  const seen: number[] = [];
  for (let i = 0; i < all.length; i += 3) {
    const [a, b, c] = [all[i]!, all[i + 1]!, all[i + 2]!];
    const area = at(b)
      .sub(at(a))
      .cross(at(c).sub(at(a)))
      .lengthSq();
    if (area > 1e-12) seen.push(a, b, c);
  }
  both.setIndex(seen);
  return both;
}

/** A plump leaf that stands up from the origin, 1 high and 1 wide to each side. Six triangles, for things with many. */
export const sprig = ((): BufferGeometry => {
  const shape = new BufferGeometry();
  const widest = 0.45;
  const corners = [0, 0, 0, 1, widest, -0.3, -1, widest, -0.3, 0, widest, 0.55, 0, 1, 0];
  shape.setAttribute('position', new BufferAttribute(new Float32Array(corners), 3));
  shape.setIndex([0, 2, 1, 0, 1, 3, 0, 3, 2, 4, 1, 2, 4, 3, 1, 4, 2, 3]);
  return smooth(shape);
})();

/** A flower that looks up, 1 wide to each side, without its heart. Ten triangles. */
export const rosette = ((): BufferGeometry => {
  const petals = 5;
  const points = [0, 0, 0];
  const index: number[] = [];
  for (let i = 0; i < petals; i++) {
    const at = (turn: number, out: number, y: number) => {
      const a = ((i + turn) / petals) * Math.PI * 2;
      points.push(Math.cos(a) * out, y, Math.sin(a) * out);
    };
    at(-0.34, 0.86, 0.22);
    at(0, 1.05, 0.12);
    at(0.34, 0.86, 0.22);
    const first = i * 3 + 1;
    index.push(0, first + 1, first, 0, first + 2, first + 1);
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shape;
})();

/** A round leaf that floats, 1 wide to each side, with a cut and a rim that turns up. */
export const lilyPad = ((): BufferGeometry => {
  const sides = 11;
  const cut = 0.28;
  const points = [0, 0, 0];
  const index: number[] = [];
  for (let i = 0; i <= sides; i++) {
    const a = cut + (i / sides) * (Math.PI * 2 - cut * 2);
    points.push(Math.cos(a), 0.12, Math.sin(a));
    if (i) index.push(0, i + 1, i);
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shape;
})();
