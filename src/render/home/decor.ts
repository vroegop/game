import {
  DUNGEON_IDS,
  dungeonAt,
  OLD_PLACES,
  regionInfo,
  WAYSTONE,
  WAYSTONE_IDS,
  waystoneAt,
  type RegionId,
} from '../../core/data';
import { rubbleAt } from '../../core/home/dungeons';
import { HOME_ISLAND, HOME_RIVER, OLD_HOMESTEAD, onLand, SEAT } from '../../core/home/island';
import { FIRES, footprint, regionAt } from '../../core/home/layout';
import { FORD_LENGTH } from '../../core/home/river';
import { villageGround } from '../../core/home/villageLayout';
import { distance } from '../../core/math';
import { Rng } from '../../core/rng';
import { inRoom, snap } from '../../core/rules/grid';
import { Near, type Round } from '../../core/rules/near';
import { withLeaves } from '../craft/foliage';
import { BUSHY } from '../craft/trees';
import { flower, toadstool } from '../craft/nature';
import { pebbles, worn } from '../craft/pebbles';
import type { Flock, FlockOptions } from '../engine/flock';
import { frame, now, random, shaderStorm } from '../engine/frame';
import type { Part } from '../engine/geometry';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

type Spot = [x: number, y: number, z: number, turn: number, size: number];
/** How much of something grows in a region, 0 to 1. */
type Share = Partial<Record<RegionId, number>>;
interface Sprig extends Round {
  flock: Flock;
  spot: Spot;
  slot: number;
}
interface Sort {
  flock: Flock;
  /** How many there are in a square of 100 by 100 paces where they grow best. */
  perPatch: number;
  sizes: readonly [smallest: number, largest: number];
  share: Share;
  /** Grows in patches of this many. */
  together?: number;
}

/** How much grass there is in every region. */
export const GRASS_SHARE: Share = {
  vale: 1,
  pines: 1,
  meadows: 1,
  woods: 1,
  highlands: 1,
  giants: 1,
  heath: 0.8,
  lakes: 1,
  downs: 1,
  crags: 0.3,
  blossom: 1,
  petals: 1,
  golden: 0.16,
  dunes: 0.08,
};

/** What grows is worked out for squares of this many paces, when the camera gets close. */
const CHUNK = 24;
/** Squares around the picture that are ready, and that stay. */
const AHEAD = 1;
const KEPT = 3;
const chunkKey = (i: number, j: number) => (i + 512) * 1024 + j + 512;

/** Regions where nothing green grows on the hills. */
const BARE: readonly RegionId[] = ['golden', 'frost', 'dunes', 'glacier', 'crags'];

/** What stands and lies in the world from the start, and where grass can grow beside it. */
interface OpenGround {
  rocky: Near<Round>;
  isOpen: (x: number, z: number) => boolean;
}
const known = new WeakMap<Stage, OpenGround>();
export function openGround(stage: Stage): OpenGround {
  const before = known.get(stage);
  if (before) return before;
  const { plants } = stage.game.home;
  const rocky = new Near<Round>([
    ...plants.scenery.flatMap(footprint),
    ...WAYSTONE_IDS.map((id) => ({ ...waystoneAt(id), r: WAYSTONE.radius })),
    ...villageGround(),
    // Nothing grows over old bones or between the roots of an elder tree.
    ...OLD_PLACES.map((c) => ({ ...c, r: c.r * 0.6 })),
    ...plants.sites.flatMap(({ earth }) => earth.map((c) => ({ ...c, r: c.r * 0.8 }))),
  ]);
  const isOpen = (x: number, z: number) =>
    onLand(x, z, HOME_ISLAND.beach + 0.1, 0.4) &&
    !rocky.around({ x, z }, 0.2).length &&
    FIRES.every((fire) => Math.hypot(x - fire.x, z - fire.z) > 1.6) &&
    DUNGEON_IDS.every(
      (id) => distance(dungeonAt(id), { x, z }) > 2.6 && distance(rubbleAt(id), { x, z }) > 2.2,
    );
  const open = { rocky, isOpen };
  known.set(stage, open);
  return open;
}

/** Grass, flowers and the boat: everything that is only there to look nice. */
export function decor(stage: Stage): View {
  const { models, root } = stage;
  const { plants } = stage.game.home;
  const rng = new Rng(77);
  const { rocky, isOpen } = openGround(stage);
  const sprigs = new Near<Sprig>();
  const grow = (flock: Flock, spot: Spot): Sprig => {
    const sprig = { flock, spot, slot: flock.add(...spot), x: spot[0], z: spot[2], r: 0 };
    sprigs.add(sprig);
    return sprig;
  };
  const sorts: Sort[] = [];
  const scatter = (
    parts: readonly Part[],
    sort: Omit<Sort, 'flock'>,
    always: Spot[] = [],
    cast = false,
    close: Pick<FlockOptions, 'fine' | 'beyond'> = {},
  ) => {
    const flock = stage.flock(parts, { room: 256, cast, small: true, many: cast, ...close });
    sorts.push({ flock, ...sort });
    for (const spot of always) grow(flock, spot);
  };
  /** Nothing grows through a floor or a bed. */
  let mown = -1;
  let cut = new Set<Sprig>();
  const mow = () => {
    const { pieces } = stage.game.home;
    if (pieces.version === mown) return;
    mown = pieces.version;
    const covered = new Set<Sprig>();
    for (const piece of pieces.list)
      for (const sprig of sprigs.around(piece, 3)) {
        const { x, z } = sprig;
        const under = (['floor', 'thing'] as const).some((kind) => pieces.at(snap(kind, x, z, 0).key));
        if (under || pieces.rooms.some((room) => inRoom(room, sprig))) covered.add(sprig);
      }
    for (const sprig of cut) if (!covered.has(sprig)) sprig.flock.set(sprig.slot, ...sprig.spot);
    for (const { flock, slot } of covered) flock.hide(slot);
    cut = covered;
  };
  /** Along the water, where more grows. */
  const banks = (
    count: number,
    [near, far]: readonly [number, number],
    smallest: number,
    largest: number,
  ): Spot[] =>
    Array.from({ length: count }, () => {
      const point = rng.pick(HOME_RIVER.points);
      const { x, z } = HOME_RIVER.bank(point, rng.chance(0.5) ? 1 : -1, rng.range(near, far));
      // Some lie in the water, a little deeper.
      return [
        x,
        Math.min(0, HOME_RIVER.edge(x, z) - 0.05),
        z,
        rng.range(0, Math.PI * 2),
        rng.range(smallest, largest),
      ] satisfies Spot;
    }).filter(
      ([x, , z]) =>
        HOME_ISLAND.inland(x, z) > HOME_ISLAND.beach &&
        !rocky.around({ x, z }, 0.1).length &&
        HOME_RIVER.fords.every((f) => Math.hypot(f.x - x, f.z - z) > FORD_LENGTH / 2 + f.half * 0.8),
    );
  /** On top of the hills, so they belong to the land around them. */
  const heights = (perHill: number, smallest: number, largest: number): Spot[] =>
    plants.scenery
      .filter((thing) => thing.id.startsWith('hill') && !BARE.includes(regionAt(thing.x, thing.z)))
      .flatMap((hill) =>
        footprint(hill)
          .slice(0, 3)
          .flatMap((c) =>
            Array.from({ length: perHill }, () => {
              const [angle, d] = [rng.range(0, Math.PI * 2), rng.range(0, 0.6) * c.r];
              const spot: Spot = [
                c.x + Math.cos(angle) * d,
                3.98 * hill.size,
                c.z + Math.sin(angle) * d,
                rng.range(0, 6),
                rng.range(smallest, largest),
              ];
              return spot;
            }),
          ),
      );
  scatter(
    models.parts('grass'),
    {
      perPatch: 780,
      sizes: [0.55, 1.05],
      share: GRASS_SHARE,
    },
    heights(2, 0.6, 1),
  );
  scatter(
    models.parts('grassTall'),
    {
      perPatch: 410,
      sizes: [0.45, 0.8],
      share: {
        vale: 0.7,
        meadows: 1,
        pines: 0.5,
        woods: 0.5,
        highlands: 0.3,
        giants: 0.7,
        heath: 1,
        lakes: 1,
        downs: 0.9,
        crags: 0.1,
        blossom: 0.6,
        petals: 0.6,
        golden: 0.4,
        dunes: 0.16,
      },
    },
    banks(230, [0.08, 0.5], 0.5, 0.95),
  );
  scatter(
    models.parts('bush'),
    {
      perPatch: 66,
      sizes: [1, 1.7],
      share: {
        vale: 1,
        pines: 1,
        meadows: 1,
        woods: 1,
        highlands: 1,
        giants: 1,
        heath: 1,
        lakes: 0.7,
        downs: 0.5,
        crags: 0.3,
        blossom: 1,
        petals: 1,
        golden: 0.5,
        dunes: 0.15,
      },
    },
    heights(1, 0.9, 1.6),
    true,
    withLeaves(models.parts('bush'), BUSHY),
  );
  scatter(
    pebbles(0),
    {
      perPatch: 90,
      sizes: [0.6, 1.1],
      share: {
        highlands: 1,
        pines: 0.3,
        vale: 0.3,
        meadows: 0.2,
        woods: 0.3,
        giants: 0.2,
        heath: 0.5,
        lakes: 0.3,
        downs: 0.1,
        crags: 1,
        golden: 0.7,
        dunes: 0.5,
        frost: 0.8,
        glacier: 0.8,
        blossom: 0.2,
        petals: 0.2,
      },
    },
    banks(110, [-0.22, 0.55], 0.6, 1.5),
    true,
    { fine: () => worn(pebbles(0)) },
  );
  scatter(pebbles(1), { perPatch: 0, sizes: [1, 1], share: {} }, banks(110, [-0.22, 0.45], 0.6, 1.4), true, {
    fine: () => worn(pebbles(1)),
  });
  scatter(toadstool(stage.models), {
    perPatch: 120,
    sizes: [0.7, 1.3],
    share: { pines: 0.7, woods: 1, giants: 1, vale: 0.4, blossom: 0.4, petals: 0.4 },
  });
  for (const kind of palette.petals.keys())
    scatter(flower(kind), {
      perPatch: 34,
      sizes: [0.8, 1.3],
      share: {
        meadows: 1,
        downs: 1,
        blossom: 1,
        petals: 1,
        heath: 0.8,
        lakes: 0.5,
        vale: 0.5,
        highlands: 0.12,
        pines: 0.12,
        woods: 0.1,
        giants: 0.05,
      },
      together: 7,
    });

  /** The same place always grows the same. */
  const sprout = (i: number, j: number): Sprig[] => {
    const rng = new Rng(77 + chunkKey(i, j));
    const grown: Sprig[] = [];
    for (const { flock, perPatch, sizes, share, together } of sorts) {
      const tries = (perPatch * CHUNK ** 2) / 1e4;
      // A part of one is a chance.
      for (let n = rng.next(); n < tries; n++) {
        const [x, z] = [(i + rng.next()) * CHUNK, (j + rng.next()) * CHUNK];
        if (!rng.chance(share[regionAt(x, z)] ?? 0) || !isOpen(x, z)) continue;
        for (let k = 0; k < (together ?? 1); k++) {
          const [angle, d] = together ? [rng.range(0, Math.PI * 2), rng.range(0, 1.6)] : [0, 0];
          const [u, v] = [x + Math.cos(angle) * d, z + Math.sin(angle) * d];
          if (together && !isOpen(u, v)) continue;
          grown.push(grow(flock, [u, 0, v, rng.range(0, Math.PI * 2), rng.range(...sizes)]));
        }
      }
    }
    return grown;
  };
  const chunks = new Map<number, Sprig[]>();
  const follow = () => {
    const { left, right, top, bottom } = stage.close ?? stage.ground;
    const [west, east, north, south] = [left, right, top, bottom].map((v) => Math.floor(v / CHUNK)) as [
      number,
      number,
      number,
      number,
    ];
    // One at a time outside the picture, so that no frame has much to do.
    let spare = 1;
    for (let i = west - AHEAD; i <= east + AHEAD; i++)
      for (let j = north - AHEAD; j <= south + AHEAD; j++) {
        const key = chunkKey(i, j);
        if (chunks.has(key)) continue;
        const inside = i >= west && i <= east && j >= north && j <= south;
        if (!inside && spare-- <= 0) continue;
        const grown = sprout(i, j);
        chunks.set(key, grown);
        if (grown.length) mown = -1;
      }
    for (const [key, grown] of chunks) {
      const [i, j] = [Math.floor(key / 1024) - 512, (key % 1024) - 512];
      if (i >= west - KEPT && i <= east + KEPT && j >= north - KEPT && j <= south + KEPT) continue;
      chunks.delete(key);
      for (const sprig of grown) {
        sprig.flock.remove(sprig.slot);
        sprigs.remove(sprig);
        cut.delete(sprig);
      }
    }
  };

  const seat = models.make('woodLog', 1.05);
  seat.position.set(SEAT.x, 0, SEAT.z);
  seat.rotation.y = 0.2;
  const boat = models.make('boat', 6);
  const mooring = 2.16;
  const off = OLD_HOMESTEAD.coast(mooring) + 1.6;
  boat.position.set(
    OLD_HOMESTEAD.x + Math.cos(mooring) * off,
    -0.6,
    OLD_HOMESTEAD.z + Math.sin(mooring) * off,
  );
  boat.rotation.y = 0.6;
  stage.stand(seat);
  root.add(boat);

  return {
    update() {
      const { time } = frame;
      const hero = stage.game.home.hero.position;
      follow();
      mow();
      boat.position.y = -0.62 + Math.sin(time * 1.2) * 0.06;
      boat.rotation.z = Math.sin(time * 0.9) * 0.03;
      const { x, z } = hero;
      const { isle } = regionInfo(regionAt(x, z));
      // Snow and petals drift down where they belong.
      const falling = isle === 'frost' ? palette.snowflake : isle === 'blossom' ? palette.fallingPetal : null;
      if (falling && now(isle === 'frost' ? 26 : 9)) {
        const at = { x: x + random(-11, 11), y: random(5, 8), z: z + random(-11, 11) };
        const velocity = [random(0.2, 0.9), random(-1.7, -1.1), random(-0.2, 0.4)] as const;
        stage.sparks.add(at, falling, { velocity, size: 0.2, life: 5, wander: 0.8 });
      }
      // Pollen by day, fireflies when it gets dark.
      if (now(5) && isle !== 'frost' && shaderStorm.value < 0.2) {
        const at = { x: x + random(-9, 9), y: random(0.4, 2.6), z: z + random(-9, 9) };
        const life = random(3, 6);
        if (stage.glow > 0.6) stage.sparks.add(at, palette.firefly, { size: 0.34, life, wander: 0.9 });
        else
          stage.sparks.add(at, palette.pollen, {
            velocity: [0.4, 0.1, 0.2],
            size: 0.13,
            life,
            wander: 0.6,
          });
      }
    },
  };
}
