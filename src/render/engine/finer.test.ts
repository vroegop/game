import { BoxGeometry, BufferAttribute, IcosahedronGeometry, Vector3 } from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { describe, expect, it } from 'vitest';
import { finer } from './finer';

/** Something round with few corners, which share their light. */
function ball() {
  const shape = new IcosahedronGeometry(1, 0);
  shape.deleteAttribute('normal');
  shape.deleteAttribute('uv');
  const round = mergeVertices(shape);
  round.computeVertexNormals();
  return round;
}
const distances = (shape: ReturnType<typeof ball>) => {
  const at = new Vector3();
  const position = shape.getAttribute('position');
  return Array.from({ length: position.count }, (_, i) => at.fromBufferAttribute(position, i).length());
};

describe('a finer shape', () => {
  it('has four times as many triangles, and is rounder', () => {
    const shape = finer(ball());
    expect(shape.index!.count).toBe(ball().index!.count * 4);
    // Halfway along a straight edge it would be 0.85 from the middle.
    expect(Math.min(...distances(shape))).toBeGreaterThan(0.94);
    expect(Math.max(...distances(shape))).toBeLessThan(1.03);
  });
  it('keeps sharp edges straight', () => {
    const shape = finer(new BoxGeometry(2, 2, 2));
    const position = shape.getAttribute('position');
    for (let i = 0; i < position.count; i++)
      expect(Math.max(...[0, 1, 2].map((k) => Math.abs(position.getComponent(i, k))))).toBeCloseTo(1);
  });
  it('leaves no gaps between triangles', () => {
    const shape = finer(ball(), 2);
    const position = shape.getAttribute('position');
    const edges = new Map<string, number>();
    const key = (i: number) => [0, 1, 2].map((k) => position.getComponent(i, k).toFixed(4)).join();
    const { array } = shape.index!;
    for (let i = 0; i < array.length; i += 3)
      for (const [a, b] of [
        [0, 1],
        [1, 2],
        [2, 0],
      ] as const) {
        const edge = [key(array[i + a]!), key(array[i + b]!)].sort().join('|');
        edges.set(edge, (edges.get(edge) ?? 0) + 1);
      }
    expect([...edges.values()].every((n) => n === 2)).toBe(true);
  });
  it('moves with the bones of both corners beside it', () => {
    const shape = ball();
    const { count } = shape.getAttribute('position');
    const numbers = (of: (i: number, k: number) => number) =>
      new BufferAttribute(
        Float32Array.from({ length: count * 4 }, (_, i) => of(Math.floor(i / 4), i % 4)),
        4,
      );
    shape.setAttribute(
      'skinIndex',
      numbers((i, k) => (k ? 0 : i)),
    );
    shape.setAttribute(
      'skinWeight',
      numbers((_, k) => (k ? 0 : 1)),
    );
    const fine = finer(shape);
    const [bones, weights] = [fine.getAttribute('skinIndex'), fine.getAttribute('skinWeight')];
    const [a, b] = fine.userData.parents as number[];
    const pairs = [0, 1, 2, 3].map((k) => [bones.getComponent(count, k), weights.getComponent(count, k)]);
    expect(pairs.filter(([, weight]) => weight! > 0).map(([bone]) => bone)).toEqual(
      expect.arrayContaining([a, b]),
    );
    for (let i = 0; i < weights.count; i++)
      expect([0, 1, 2, 3].reduce((n, k) => n + weights.getComponent(i, k), 0)).toBeCloseTo(1);
  });
});
