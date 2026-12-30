import { expect, it } from 'vitest';
import { Rng } from '../rng';
import { Near, type Round } from './near';

it('finds the same things as looking at all of them, also after some are gone', () => {
  const rng = new Rng(3);
  const items: Round[] = Array.from({ length: 400 }, () => ({
    x: rng.range(-90, 90),
    z: rng.range(-90, 90),
    r: rng.range(0.2, 5),
  }));
  const near = new Near(items);
  for (const gone of items.splice(0, 150)) near.remove(gone);
  for (let i = 0; i < 60; i++) {
    const p = { x: rng.range(-95, 95), z: rng.range(-95, 95) };
    const reach = rng.range(0, 12);
    const all = items.filter((item) => Math.hypot(item.x - p.x, item.z - p.z) - item.r < reach);
    expect(new Set(near.around(p, reach))).toEqual(new Set(all));
  }
});
