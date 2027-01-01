import { describe, expect, it } from 'vitest';
import { DUNGEON_IDS, DUNGEONS, HALLS } from '../data';
import { distance } from '../math';
import { Rng } from '../rng';
import { Ground, keepOn, middleOf, planOf, SIDES, standsOn } from './plan';

describe('the rooms of a dungeon', () => {
  const plans = DUNGEON_IDS.flatMap((id) =>
    Array.from({ length: 40 }, (_, seed) => ({ id, plan: planOf(id, new Rng(seed * 7 + 1)) })),
  );
  it('lie after each other, never on top of each other, with the captain in the last one', () => {
    for (const { id, plan } of plans) {
      const { rooms, passages } = plan;
      expect([rooms.length, passages.length]).toEqual([DUNGEONS[id].rooms + 1, DUNGEONS[id].rooms]);
      expect([rooms[0]!.kind, rooms.at(-1)!.kind]).toEqual(['entry', 'throne']);
      const all = [...rooms, ...passages.map(({ hall }) => hall)];
      for (const [i, a] of all.entries())
        for (const b of all.slice(i + 1))
          expect(a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1).toBe(false);
    }
  });
  it('can be walked from the stairs to the chest, past whatever stands there', () => {
    for (const { plan } of plans) {
      const open = new Ground(plan).within(0, false, plan.rooms.length - 1);
      const walk = (from: { x: number; z: number }, to: { x: number; z: number }) => {
        for (let k = 0; k <= 1; k += 0.02)
          expect(
            standsOn(open, { x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k }, 0.38),
          ).toBe(true);
      };
      for (const [i, { out, in: into, side }] of plan.passages.entries()) {
        const { x, z } = SIDES[side];
        walk({ x: out.x - x * 2, z: out.z - z * 2 }, { x: into.x + x * 2, z: into.z + z * 2 });
        for (const { fittings } of [plan.rooms[i]!, plan.rooms[i + 1]!])
          for (const thing of fittings) {
            const door = { x: into.x + x * 1.2, z: into.z + z * 1.2 };
            expect(distance(thing, door)).toBeGreaterThan(thing.r + 0.4);
            expect(distance(thing, { x: out.x - x * 1.2, z: out.z - z * 1.2 })).toBeGreaterThan(
              thing.r + 0.4,
            );
          }
      }
    }
  });
  it('keeps whoever fights in the room, and opens one more after every fight', () => {
    const { plan } = plans[0]!;
    const ground = new Ground(plan);
    const second = middleOf(plan.rooms[2]!);
    expect(standsOn(ground.within(1, false, 1), second)).toBe(true);
    expect(standsOn(ground.within(0, false, 0), second)).toBe(false);
    const p = { ...second };
    keepOn(ground.within(1, true, 0), p, 0.4);
    expect(standsOn([plan.rooms[1]!], p, HALLS.wall + 0.39)).toBe(true);
  });
});
