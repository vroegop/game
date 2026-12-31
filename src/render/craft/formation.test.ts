import { Color, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ROCK_KINDS, VEIN } from '../../core/data';
import { Rng } from '../../core/rng';
import { coarse } from '../engine/geometry';
import { formation, LOOKS_OF_LARGE, REACH, stone, wholeOf } from './formation';
import { measure, shapeOfSolid, shatter } from './solid';

const trianglesOf = (shape: { index: { count: number } | null }) => shape.index!.count / 3;

describe('a formation', () => {
  const large = ROCK_KINDS.filter((kind) => kind !== 'star').flatMap((kind) =>
    Array.from({ length: LOOKS_OF_LARGE }, (_, look) => ({ kind, pieces: formation(kind, 'large', look) })),
  );

  it('has a piece for every load', () => {
    for (const { pieces } of large) expect(pieces).toHaveLength(VEIN.large.loads);
    for (const kind of ROCK_KINDS) {
      expect(formation(kind, 'small')).toHaveLength(VEIN.small.loads);
    }
  });

  it('has something to see in every piece, and stays on its place', () => {
    for (const { pieces } of large)
      for (const { shape } of pieces) {
        expect(trianglesOf(shape)).toBeGreaterThan(8);
        shape.computeBoundingBox();
        const { min, max } = shape.boundingBox!;
        expect(Math.max(-min.x, -min.z, max.x, max.z)).toBeLessThan(REACH.large * 1.35);
      }
  });

  it('costs few triangles while it is whole, and fewer from above', () => {
    for (const { pieces } of large) {
      const whole = wholeOf(pieces);
      expect(trianglesOf(whole)).toBeLessThan(4200);
      expect(trianglesOf(coarse(whole))).toBeLessThan(trianglesOf(whole) / 3);
    }
  });
});

describe('a solid', () => {
  const solid = stone(new Vector3(0, 0.5, 0), [1, 0.8, 0.9], new Rng(3));
  it('keeps its volume when it breaks', () => {
    const rng = new Rng(4);
    const pieces = shatter(solid, 9, () => rng.next(), 'rock', 1);
    expect(pieces).toHaveLength(9);
    const sum = pieces.reduce((n, piece) => n + measure(piece.solid).volume, 0);
    expect(sum).toBeCloseTo(measure(solid).volume, 3);
  });
  it('has no triangles for edges that are not worn', () => {
    const [worn, sharp] = [0.05, 0].map((wide) =>
      shapeOfSolid(
        solid,
        () => wide,
        () => new Color('#ffffff'),
      ),
    );
    const flat = solid.reduce((n, { corners }) => n + corners.length - 2, 0);
    expect(trianglesOf(sharp!)).toBeLessThanOrEqual(flat);
    expect(trianglesOf(worn!)).toBeGreaterThan(flat * 2);
  });
});
