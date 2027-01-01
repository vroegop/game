import { SphereGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { shadeAlone, shaded, shadeOf, unshaded } from './shade';

describe('the shape that throws a shadow', () => {
  const ball = () => new SphereGeometry(1, 40, 30);

  it('can be taken away again, before a shape goes into something else', () => {
    const plain = ball();
    const back = unshaded(shaded(ball()));
    expect(Array.from(back.index!.array)).toEqual(Array.from(plain.index!.array));
    expect(back.drawRange.count).toBe(Infinity);
  });
  it('has far fewer triangles, and only corners of the shape itself', () => {
    const shade = shadeOf(ball())!;
    expect(shade.length).toBeLessThan(ball().index!.count / 2);
    expect(Math.max(...shade)).toBeLessThan(ball().getAttribute('position').count);
  });
  it('comes behind the whole shape, which is drawn as before', () => {
    const geometry = shaded(ball());
    const { count } = ball().index!;
    expect(geometry.drawRange).toEqual({ start: 0, count });
    expect(geometry.userData.shade).toEqual({ from: count, count: geometry.index!.count - count });
    expect([...geometry.index!.array].slice(0, count)).toEqual([...ball().index!.array]);
  });
  it('is as large as the shape', () => {
    const alone = shadeAlone(ball())!;
    alone.computeBoundingBox();
    const { min, max } = alone.boundingBox!;
    for (const side of [max.x, max.y, max.z, -min.x, -min.y, -min.z]) expect(side).toBeGreaterThan(0.95);
  });
  it('is left out for what is simple already', () => {
    expect(shadeOf(new SphereGeometry(1, 6, 4))).toBeNull();
  });
});
