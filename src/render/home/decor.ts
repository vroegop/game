import { GATE, type RegionId } from '../../core/data';
import { HOME_ISLAND, HOME_RIVER, onLand, SEAT, SETTLED } from '../../core/home/island';
import { FIRES, footprint, regionAt } from '../../core/home/layout';
import { FORD_LENGTH } from '../../core/home/river';
import { distance } from '../../core/math';
import { Rng } from '../../core/rng';
import { inRoom, snap } from '../../core/rules/grid';
import { Near, type Round } from '../../core/rules/near';
import { flower, hearth, toadstool, Flame } from '../craft/nature';
import type { Flock } from '../engine/flock';
import { frame, now, random } from '../engine/frame';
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

/** Regions where nothing green grows on the hills. */
const BARE: readonly RegionId[] = ['golden', 'frost'];

/** Grass, flowers, the fires and the boat: everything that is only there to look nice. */
export function decor(stage: Stage): View {
  const { models, root } = stage;
  const { plants } = stage.game.home;
  const rng = new Rng(77);
  const rocky = new Near<Round>(plants.scenery.flatMap(footprint));
  const isOpen = (x: number, z: number) =>
    onLand(x, z, HOME_ISLAND.beach + 0.1, 0.4) &&
    !rocky.around({ x, z }, 0.2).length &&
    FIRES.every((fire) => Math.hypot(x - fire.x, z - fire.z) > 1.6) &&
    Math.hypot(x - GATE.x, z - GATE.z) > 2;
  /** `perPatch` is how many there are in a square of 100 by 100 paces where they grow best. */
  const spots = (perPatch: number, smallest: number, largest: number, share: Share): Spot[] => {
    const list: Spot[] = [];
    for (const { box } of SETTLED) {
      const tries = (perPatch * (box.right - box.left) * (box.bottom - box.top)) / 1e4;
      for (let i = 0; i < tries; i++) {
        const [x, z] = [rng.range(box.left, box.right), rng.range(box.top, box.bottom)];
        if (rng.chance(share[regionAt(x, z)] ?? 0) && isOpen(x, z))
          list.push([x, 0, z, rng.range(0, Math.PI * 2), rng.range(smallest, largest)]);
      }
    }
    return list;
  };
  const sprigs = new Near<Sprig>();
  const scatter = (parts: readonly Part[], list: Spot[], cast = false) => {
    const flock = stage.flock(parts, { room: list.length, cast, small: true });
    for (const spot of list)
      sprigs.add({ flock, spot, slot: flock.add(...spot), x: spot[0], z: spot[2], r: 0 });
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
  const banks = (count: number, off: number, smallest: number, largest: number): Spot[] =>
    Array.from({ length: count }, () => {
      const point = rng.pick(HOME_RIVER.points);
      const { x, z } = HOME_RIVER.bank(point, rng.chance(0.5) ? 1 : -1, rng.range(0.08, off));
      return [x, 0, z, rng.range(0, Math.PI * 2), rng.range(smallest, largest)] satisfies Spot;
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
  scatter(models.parts('grass'), [
    ...spots(780, 0.55, 1.05, {
      vale: 1,
      pines: 1,
      meadows: 1,
      woods: 1,
      highlands: 1,
      blossom: 1,
      golden: 0.16,
    }),
    ...heights(2, 0.6, 1),
  ]);
  scatter(models.parts('grassTall'), [
    ...spots(410, 0.45, 0.8, {
      vale: 0.7,
      meadows: 1,
      pines: 0.5,
      woods: 0.5,
      highlands: 0.3,
      blossom: 0.6,
      golden: 0.4,
    }),
    ...banks(230, 0.5, 0.5, 0.95),
  ]);
  scatter(
    models.parts('bush'),
    [
      ...spots(66, 1, 1.7, {
        vale: 1,
        pines: 1,
        meadows: 1,
        woods: 1,
        highlands: 1,
        blossom: 1,
        golden: 0.5,
      }),
      ...heights(1, 0.9, 1.6),
    ],
    true,
  );
  scatter(
    models.parts('pebble'),
    [
      ...spots(170, 0.4, 0.9, {
        highlands: 1,
        pines: 0.3,
        vale: 0.3,
        meadows: 0.2,
        woods: 0.3,
        golden: 0.7,
        frost: 0.8,
        blossom: 0.2,
      }),
      ...banks(190, 0.35, 0.3, 0.75),
    ],
    true,
  );
  scatter(toadstool(), spots(120, 0.7, 1.3, { pines: 0.7, woods: 1, vale: 0.4, blossom: 0.4 }));
  // Flowers grow in patches.
  for (const petal of palette.petals) {
    const list: Spot[] = [];
    const patches = spots(34, 1, 1, {
      meadows: 1,
      blossom: 1,
      vale: 0.5,
      highlands: 0.12,
      pines: 0.12,
      woods: 0.1,
    });
    for (const [x, , z] of patches)
      for (let i = 0; i < 7; i++) {
        const [angle, d] = [rng.range(0, Math.PI * 2), rng.range(0, 1.6)];
        const [u, v] = [x + Math.cos(angle) * d, z + Math.sin(angle) * d];
        if (isOpen(u, v)) list.push([u, 0, v, rng.range(0, 6.28), rng.range(0.8, 1.3)]);
      }
    scatter(flower(petal), list);
  }

  const hearths = stage.flock(hearth(), { room: FIRES.length });
  const flames = FIRES.map((at) => {
    hearths.add(at.x, 0, at.z);
    const flame = new Flame();
    flame.object.position.set(at.x, 0.25, at.z);
    flame.object.scale.setScalar(1.05);
    root.add(flame.object);
    stage.halo({ x: at.x, y: 0.8, z: at.z }, palette.fire, 5.5, true);
    return { flame, at };
  });
  const seat = models.make('woodLog', 1.05);
  seat.position.set(SEAT.x, 0, SEAT.z);
  seat.rotation.y = 0.2;
  const boat = models.make('boat', 6);
  const mooring = 2.16;
  const off = HOME_ISLAND.coast(mooring) + 1.6;
  boat.position.set(HOME_ISLAND.x + Math.cos(mooring) * off, -0.6, HOME_ISLAND.z + Math.sin(mooring) * off);
  boat.rotation.y = 0.6;
  root.add(seat, boat);

  return {
    update() {
      const { time } = frame;
      const hero = stage.game.home.hero.position;
      const near = flames.find(({ at }) => distance(at, hero) < 30);
      near?.flame.update();
      mow();
      boat.position.y = -0.62 + Math.sin(time * 1.2) * 0.06;
      boat.rotation.z = Math.sin(time * 0.9) * 0.03;
      if (near && now(9)) {
        const at = { x: near.at.x + random(-0.2, 0.2), y: 0.9, z: near.at.z + random(-0.2, 0.2) };
        const velocity = [random(-0.3, 0.3), random(1, 2.2), random(-0.3, 0.3)] as const;
        stage.sparks.add(at, palette.embers, { velocity, size: 0.15, life: 1.5, wander: 0.4 });
      }
      const { x, z } = hero;
      const region = regionAt(x, z);
      // Snow and petals drift down where they belong.
      const falling =
        region === 'frost' ? palette.snowflake : region === 'blossom' ? palette.fallingPetal : null;
      if (falling && now(region === 'frost' ? 26 : 9)) {
        const at = { x: x + random(-11, 11), y: random(5, 8), z: z + random(-11, 11) };
        const velocity = [random(0.2, 0.9), random(-1.7, -1.1), random(-0.2, 0.4)] as const;
        stage.sparks.add(at, falling, { velocity, size: 0.2, life: 5, wander: 0.8 });
      }
      // Pollen by day, fireflies when it gets dark.
      if (now(5) && region !== 'frost') {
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
