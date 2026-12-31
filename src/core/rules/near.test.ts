import { expect, it } from 'vitest';
import { distance } from '../math';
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

it('finds the closest one, as looking at all of them does', () => {
  const rng = new Rng(4);
  const place = () => ({ x: rng.range(-90, 90), z: rng.range(-90, 90) });
  const items = Array.from({ length: 160 }, (_, i) => ({ ...place(), r: 1, isRare: i % 40 === 0 }));
  const near = new Near(items);
  for (let i = 0; i < 200; i++) {
    const at = place();
    const reach = 40;
    const [first] = items.filter((p) => p.isRare).sort((a, b) => distance(a, at) - distance(b, at));
    const found = near.closest(at, (p) => p.isRare, reach);
    expect(found).toBe(distance(first!, at) <= reach ? first : null);
  }
});
