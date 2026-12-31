import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { fieldShape, patchBeside, type Patch } from './field';

const patch = (x: number, z: number, earth: Patch['earth'] = 'tilled'): Patch => ({ x, z, earth, rise: 1 });
/** Corners that the triangles use. */
const corners = (shape: BufferGeometry) => {
  const at = shape.getAttribute('position');
  return [...new Set(shape.index!.array)].map((i) => [at.getX(i), at.getY(i), at.getZ(i)] as const);
};
/** The lowest point close to a place. */
const lowest = (shape: BufferGeometry, x: number, z: number, near = 0.25) =>
  Math.min(
    ...corners(shape)
      .filter((p) => Math.hypot(p[0] - x, p[2] - z) < near)
      .map((p) => p[1]),
  );

describe('fieldShape', () => {
  it('slopes into the grass on every side of a lonely patch', () => {
    const shape = fieldShape([patch(1, 1)]);
    for (const [x, z] of [
      [0.1, 1],
      [1.9, 1],
      [1, 0.1],
      [1, 1.9],
    ] as const)
      expect(lowest(shape, x, z, 0.4)).toBeLessThan(0);
  });

  it('has no edge between patches that lie side by side', () => {
    expect(lowest(fieldShape([patch(1, 1), patch(3, 1)]), 2, 1)).toBeGreaterThan(0.04);
    expect(lowest(fieldShape([patch(1, 1), patch(1, 3)]), 1, 2)).toBeGreaterThan(0.04);
    const square = fieldShape([patch(1, 1), patch(3, 1), patch(1, 3), patch(3, 3)]);
    expect(lowest(square, 2, 2)).toBeGreaterThan(0.04);
  });

  it('fits a planned patch to the field without a gap, before it is built', () => {
    const [here, planned] = [patch(1, 1), patch(3, 1, 'dry')];
    const seam = (shape: BufferGeometry) =>
      corners(shape)
        .filter(([x, , z]) => Math.abs(x - 2) < 0.01 && Math.abs(z - 1) < 0.8)
        .map((p) => p.map((v) => v.toFixed(3)).join())
        .sort();
    const field = fieldShape([here], { beside: planned });
    expect(seam(field).length).toBeGreaterThan(5);
    expect(seam(patchBeside(planned, [here]))).toEqual(seam(field));
    // The field itself does not draw what is only planned.
    expect(Math.max(...corners(field).map(([x]) => x))).toBeLessThan(2.3);
  });

  it('is flat before it is tilled, and dark once it is wet', () => {
    const top = (earth: Patch['earth']) =>
      Math.max(...corners(fieldShape([patch(1, 1, earth)])).map((p) => p[1]));
    expect(top('tilled')).toBeGreaterThan(top('dry') + 0.05);
    const light = (earth: Patch['earth']) => {
      const array = [...fieldShape([patch(1, 1, earth)]).getAttribute('color').array];
      return array.reduce((sum, c) => sum + c, 0) / array.length;
    };
    expect(light('wet')).toBeLessThan(light('tilled') * 0.8);
    expect(light('tilled')).toBeLessThan(light('dry') * 0.8);
  });
});
