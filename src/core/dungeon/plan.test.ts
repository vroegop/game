import { describe, expect, it } from 'vitest';
import { CASK, DUNGEON_IDS, DUNGEONS, HALLS } from '../data';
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
      expect(passages.length).toBeGreaterThanOrEqual(rooms.length - 1);
      const last = rooms.find(({ kind }) => kind === 'throne')!;
      expect([rooms[0]!.kind, last.step]).toEqual(['entry', DUNGEONS[id].rooms]);
      // Every step of the way has a room, and two rooms to choose from share one.
      expect(new Set(rooms.map(({ step }) => step)).size).toBe(DUNGEONS[id].rooms + 1);
      const all = [...rooms, ...passages.map(({ hall }) => hall)];
      for (const [i, a] of all.entries())
        for (const b of all.slice(i + 1))
          expect(a.x0 < b.x1 - 0.01 && b.x0 < a.x1 - 0.01 && a.z0 < b.z1 - 0.01 && b.z0 < a.z1 - 0.01).toBe(
            false,
          );
    }
  });
  it('can be walked from the stairs to the chest, past whatever stands there', () => {
    for (const { plan } of plans) {
      const ground = new Ground(plan);
      const open = ground.within(plan.rooms.keys(), plan.passages.keys());
      const walk = (from: { x: number; z: number }, to: { x: number; z: number }) => {
        for (let k = 0; k <= 1; k += 0.02)
          expect(
            standsOn(open, { x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k }, 0.38),
          ).toBe(true);
      };
      for (const { from, to, out, in: into, side } of plan.passages) {
        const { x, z } = SIDES[side];
        walk({ x: out.x - x * 2, z: out.z - z * 2 }, { x: into.x + x * 2, z: into.z + z * 2 });
        for (const { fittings } of [plan.rooms[from]!, plan.rooms[to]!])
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
    const { plan } = plans.find(({ id }) => id === 'chapel')!;
    const ground = new Ground(plan);
    const second = middleOf(plan.rooms[2]!);
    expect(standsOn(ground.within([0, 1, 2], [0, 1]), second)).toBe(true);
    expect(standsOn(ground.within([0, 1], [0]), second)).toBe(false);
    const p = { ...second };
    keepOn(ground.inRoom(1), p, 0.4);
    expect(standsOn([plan.rooms[1]!], p, HALLS.wall + 0.39)).toBe(true);
  });
  it('has room for a hero behind every cask, and casks, plates and pillars apart from each other', () => {
    for (const { plan } of plans)
      for (const { casks = [], plates = [], fittings, ...room } of plan.rooms) {
        for (const at of casks) expect(standsOn([room], at, HALLS.wall + CASK.margin)).toBe(true);
        const all = [
          ...casks.map((at) => ({ ...at, r: CASK.radius })),
          ...plates.map((at) => ({ ...at, r: CASK.plate })),
          ...fittings.filter(({ r }) => r),
        ];
        for (const [i, a] of all.entries())
          for (const b of all.slice(i + 1)) expect(distance(a, b)).toBeGreaterThan(a.r + b.r - 0.15);
      }
  });
});
