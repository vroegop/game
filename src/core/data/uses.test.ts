import { describe, expect, it } from 'vitest';
import { GOOD_IDS, isMeal, usesOf } from '.';

const idsOf = (good: Parameters<typeof usesOf>[0]) => usesOf(good).map(({ id }) => id);

describe('what a material is for', () => {
  it('has an answer for everything that is not a meal', () => {
    const useless = GOOD_IDS.filter((good) => !isMeal(good) && !usesOf(good).length);
    expect(useless).toEqual([]);
  });
  it('names each use once, and what is made of it first', () => {
    for (const good of GOOD_IDS) {
      const keys = usesOf(good).map(({ type, id }) => `${type}:${id}`);
      expect(new Set(keys).size).toBe(keys.length);
    }
    expect(idsOf('ore')[0]).toBe('bar');
    expect(idsOf('wheat')[0]).toBe('flour');
    expect(idsOf('carrotseed')).toEqual(['carrot']);
    expect(idsOf('wood')).toEqual(expect.arrayContaining(['fuel', 'arrow', 'pick1', 'chest', 'raft']));
  });
});
