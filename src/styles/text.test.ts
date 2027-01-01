import { expect, it } from 'vitest';

const files = import.meta.glob<string>('./*.css', { query: '?raw', import: 'default', eager: true });

it('lets every small text grow with the setting for larger text', () => {
  const small = Object.entries(files).flatMap(([name, css]) =>
    [...css.matchAll(/font(?:-size)?:(?:\s+\d{3})?\s+(\d+)px[^;]*/g)]
      .filter(([, px]) => Number(px) <= 17)
      // Only for whoever builds the game.
      .filter(([rule]) => !rule.includes('monospace'))
      .map(([rule]) => `${name}: ${rule}`),
  );
  expect(Object.keys(files).length).toBeGreaterThan(5);
  expect(small).toEqual([]);
});
