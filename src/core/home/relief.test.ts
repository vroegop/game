import { describe, expect, it } from 'vitest';
import { CAMPFIRE, RELIEF, VILLAGE } from '../data';
import type { Vec2 } from '../math';
import { Rng } from '../rng';
import type { Round } from '../rules/near';
import { HOME_ISLAND, HOME_RIVER, settledInland } from './island';
import { footprint, homeLayout } from './layout';
import { naturalHeight, Relief } from './relief';

const TURN = Math.PI * 2;
/** Places all over the island, the same every time. */
function* places(count: number): Generator<Vec2> {
  const rng = new Rng(5);
  const { left, right, top, bottom } = HOME_ISLAND.box;
  for (let n = 0; n < count;) {
    const at = { x: Math.round(rng.range(left, right)), z: Math.round(rng.range(top, bottom)) };
    if (HOME_ISLAND.inland(at.x, at.z) < 6) continue;
    n += 1;
    yield at;
  }
}
/** Points in and on the edge of a circle. */
const inside = ({ x, z, r }: Round): Vec2[] =>
  [0, 0.5, 1].flatMap((k) =>
    Array.from({ length: 16 }, (_, i) => ({
      x: x + Math.cos((i / 16) * TURN) * r * k,
      z: z + Math.sin((i / 16) * TURN) * r * k,
    })),
  );
const spread = (relief: Relief, round: Round) => {
  const heights = inside(round).map(({ x, z }) => relief.height(x, z));
  return Math.max(...heights) - Math.min(...heights);
};
const steepness = (relief: Relief, { x, z }: Vec2) => Math.hypot(...relief.slope(x, z));
/** A camera that looks down this steeply sees everything behind a hill. */
const HIDES = 1;

describe('the hills', () => {
  it('rise in many places, with calm land in between', () => {
    const heights = [...places(1500)].map(({ x, z }) => naturalHeight(x, z));
    const high = heights.filter((h) => h > 2).length / heights.length;
    expect(high).toBeGreaterThan(0.1);
    expect(high).toBeLessThan(0.4);
    expect(Math.max(...heights)).toBeLessThan(9);
  });
  it('are never so steep that they hide who stands behind them', () => {
    const relief = new Relief();
    for (const at of places(6000)) expect(steepness(relief, at)).toBeLessThan(HIDES);
  });
  it('leave the beaches, the banks of the river and the sea as they are', () => {
    for (const { x, z } of HOME_RIVER.points)
      for (const side of [-1, 1])
        for (const off of [0, 2, 3.5]) {
          const bank = HOME_RIVER.bank({ x, z, half: 2, heading: 0, along: 0 }, side, off);
          if (HOME_RIVER.edge(bank.x, bank.z) < RELIEF.shore) expect(naturalHeight(bank.x, bank.z)).toBe(0);
        }
    const rng = new Rng(8);
    for (let i = 0; i < 4000; i++) {
      const [x, z] = [rng.range(-400, 1000), rng.range(-800, 400)];
      if (settledInland(x, z) < HOME_ISLAND.beach + RELIEF.shore) expect(naturalHeight(x, z)).toBe(0);
    }
  });
  it('are level under every cliff', () => {
    const relief = new Relief();
    for (const cliff of homeLayout().scenery) {
      if (!cliff.id.startsWith('hill')) continue;
      for (const foot of footprint(cliff))
        // Close to the water the beach comes first.
        if (HOME_ISLAND.inland(cliff.x, cliff.z) > 30 && HOME_RIVER.edge(cliff.x, cliff.z) > 30)
          expect(spread(relief, { ...foot, r: foot.r * 0.7 })).toBeLessThan(0.01);
    }
  });
});

describe('level ground', () => {
  const margin = RELIEF.beyondCamp - 1;
  const campAt = (at: Vec2, radius: number = CAMPFIRE.radius): Round => ({
    x: at.x,
    z: at.z,
    r: radius + RELIEF.beyondCamp,
  });

  it('lies under a camp wherever its fire burns, also on a hill or beside the water', () => {
    for (const at of places(150)) {
      const relief = new Relief();
      relief.follow([campAt(at)]);
      expect(spread(relief, { ...at, r: CAMPFIRE.radius + margin - 1 })).toBeLessThan(0.06);
    }
  });
  it('has a way up on every side that hides nobody', () => {
    for (const at of places(60)) {
      const relief = new Relief();
      relief.follow([campAt(at)]);
      for (const r of [18, 21, 24, 27, 30])
        for (const p of inside({ ...at, r }).slice(-16)) expect(steepness(relief, p)).toBeLessThan(HIDES);
    }
  });
  it('is one level for camps side by side, also when the first is by the water', () => {
    const away = CAMPFIRE.radius * 2 + 4;
    for (const at of places(80)) {
      const other = { x: at.x + away, z: at.z };
      if (HOME_ISLAND.inland(other.x, other.z) < 6) continue;
      const relief = new Relief();
      relief.follow([campAt(at), campAt(other)]);
      expect(relief.height(at.x, at.z)).toBeCloseTo(relief.height(other.x, other.z), 2);
    }
  });
  it('is as low as the village close to it', () => {
    const relief = new Relief();
    const { x, z } = VILLAGE.ground;
    relief.follow([{ x, z, r: VILLAGE.keeps }]);
    expect(spread(relief, { x, z, r: VILLAGE.keeps - 3 })).toBeLessThan(0.02);
  });
  it('lies under every deposit, also beside a camp', () => {
    const relief = new Relief();
    const [ore] = homeLayout().sites.filter(({ kind }) => kind === 'ore');
    relief.follow([campAt({ x: ore!.x + 22, z: ore!.z })]);
    for (const { x, z, size, loads } of homeLayout().rocks) {
      if (loads === 1) continue;
      const heights = [0, 1, 2, 3, 4, 5].map((i) =>
        relief.height(x + Math.cos(i) * size * 1.25, z + Math.sin(i) * size * 1.25),
      );
      expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(0.06);
    }
  });

  it('changes only the land around what is new', () => {
    const [first, second] = [
      { x: 139, z: -19 },
      { x: 420, z: -300 },
    ];
    const relief = new Relief();
    relief.follow([campAt(first)]);
    const spots = [...places(400)];
    const before = spots.map(({ x, z }) => relief.height(x, z));
    expect(relief.follow([campAt(first)])).toEqual([]);
    const areas = relief.follow([campAt(first), campAt(second)]);
    // The camp itself, and the deposits close to it.
    expect(areas.length).toBeGreaterThan(0);
    for (const { left, right, top, bottom } of areas) {
      expect(Math.abs((left + right) / 2 - second.x)).toBeLessThan(60);
      expect(Math.abs((top + bottom) / 2 - second.z)).toBeLessThan(60);
    }
    spots.forEach(({ x, z }, i) => {
      const isNew = areas.some((a) => x >= a.left && x <= a.right && z >= a.top && z <= a.bottom);
      if (!isNew) expect(relief.height(x, z)).toBe(before[i]);
    });
    // And it comes back when the camp goes.
    relief.follow([campAt(first)]);
    spots.forEach(({ x, z }, i) => expect(relief.height(x, z)).toBe(before[i]));
  });
});

describe('what stands on a slope', () => {
  it('sinks as deep as the lowest side of it', () => {
    const relief = new Relief();
    for (const at of places(200)) {
      const sinks = relief.footing(at.x, at.z, 1.5);
      expect(sinks).toBeLessThanOrEqual(0);
      expect(sinks).toBeGreaterThan(-1.5 * HIDES);
    }
  });
});
