import {
  CRATERS,
  GATE,
  HEART_TURNS,
  HOME_REGIONS,
  ISLE_IDS,
  ISLES,
  regionInfo,
  REGION_IDS,
  VEIN,
  VILLAGE_GROUND,
  WAYSTONE,
  WAYSTONE_IDS,
  waystoneAt,
  type Growth,
  type IsleId,
  type LandmarkId,
  type RegionId,
  type RegionPart,
  type RockKind,
  type TreeKind,
  WOODS,
} from '../data';
import { distance, type Vec2 } from '../math';
import { Rng } from '../rng';
import { Near, type Round } from '../rules/near';
import type { Coast } from './coast';
import { CAMP, HEARTLAND, HOME_ISLAND, HOME_RIVER, ISLE_LANDS, OLD_HOMESTEAD, OLD_ISLES } from './island';

const TURN = Math.PI * 2;

export interface TreeSpot extends Vec2 {
  kind: TreeKind;
  size: number;
  turn: number;
}
export interface RockSpot extends Vec2 {
  kind: RockKind;
  turn: number;
  /** 1, or larger for a vein. */
  size: number;
}
export type HillId = 'hillSmall' | 'hillSquare' | 'hillLong';
/** Something that always stands where it is. */
export interface Scenery extends Vec2 {
  id: HillId | LandmarkId;
  turn: number;
  size: number;
}

/** Where nobody can walk, as circles seen from the middle of the thing: right, forward, radius. */
const FOOTPRINTS: Record<Scenery['id'], readonly (readonly [x: number, z: number, r: number])[]> = {
  hillSmall: [[0, 0, 2.2]],
  hillSquare: [
    [0, 0, 4],
    [2.2, 2.2, 1.9],
    [2.2, -2.2, 1.9],
    [-2.2, 2.2, 1.9],
    [-2.2, -2.2, 1.9],
  ],
  hillLong: [
    [0, 0, 3.1],
    [3, 0, 3.1],
    [-3, 0, 3.1],
    [4.6, 1.5, 1.6],
    [4.6, -1.5, 1.6],
    [-4.6, 1.5, 1.6],
    [-4.6, -1.5, 1.6],
  ],
  lighthouse: [[0, 0, 2.3]],
  mill: [[0, 0, 2.9]],
  oak: [[0, 0, 1.5]],
  mine: [[0, 0, 4.6]],
  wreck: [
    [0, 0, 1.9],
    [0, 2.6, 1.7],
    [0, -2.6, 1.7],
  ],
};
/** What lies around a ruin until the player clears it, in the same way. */
const CLUTTER: Partial<Record<LandmarkId, readonly (readonly [x: number, z: number, r: number])[]>> = {
  lighthouse: [[0.2, 2.5, 1.5]],
  mill: [[0, 3.6, 1.2]],
};
export const clutterOf = (id: LandmarkId): Round[] => {
  const { x, z, turn } = LANDMARK_SPOTS[id];
  return circles(CLUTTER[id] ?? [], { x, z, turn, size: 1 });
};
export const footprint = (thing: Scenery): Round[] => circles(FOOTPRINTS[thing.id], thing);
function circles(
  list: readonly (readonly [x: number, z: number, r: number])[],
  { x, z, turn, size }: Omit<Scenery, 'id'>,
): Round[] {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return list.map(([u, v, r]) => ({
    x: x + (u * cos + v * sin) * size,
    z: z + (v * cos - u * sin) * size,
    r: r * size,
  }));
}

type Stand = Vec2 & { turn: number; fire: Vec2 };
export const LANDMARK_SPOTS: Record<LandmarkId, Stand> = {
  lighthouse: { x: -58, z: 12, turn: 0, fire: { x: -52.5, z: 13 } },
  mill: { x: 40, z: 42, turn: 0.5, fire: { x: 44, z: 46.5 } },
  oak: { x: 196, z: 6, turn: 0, fire: { x: 198.5, z: 10 } },
  mine: { x: 150, z: -186, turn: 0.7, fire: { x: 155, z: -179.5 } },
  wreck: { x: 150, z: 136.5, turn: 0.5, fire: { x: 142.5, z: 133 } },
};
/** Where they stood before the island grew. The trees around these places still leave room for them. */
const FORMER_SPOTS: Record<LandmarkId, Stand> = {
  ...LANDMARK_SPOTS,
  oak: { x: 96, z: 2, turn: 0, fire: { x: 98.5, z: 6 } },
  mine: { x: 82, z: -98, turn: 0.7, fire: { x: 87, z: -91.5 } },
  wreck: { x: 124.5, z: -66, turn: 0.5, fire: { x: 117.5, z: -62 } },
};
const LANDMARK_LIST = Object.keys(LANDMARK_SPOTS) as LandmarkId[];
const landmarks = (spots: Record<LandmarkId, Stand>): Scenery[] =>
  LANDMARK_LIST.map((id) => ({ id, x: spots[id].x, z: spots[id].z, turn: spots[id].turn, size: 1 }));

export const isleFire = (id: IsleId): Vec2 => ({ x: ISLES[id].fire[0], z: ISLES[id].fire[1] });
/** Where the player can cook and rest: at the camp, at every landmark, and on every far island. */
export const FIRES: readonly Vec2[] = [
  CAMP,
  ...Object.values(LANDMARK_SPOTS).map((spot) => spot.fire),
  ...ISLE_IDS.map(isleFire),
];

type Parts = readonly (readonly [RegionId, readonly RegionPart[]])[];
const HEART_PARTS: Parts = HOME_REGIONS.map((id) => [id, regionInfo(id).heart?.parts ?? []]);
/** Before the world grew. */
const OLD_HOME_PARTS: Parts = HOME_REGIONS.map((id) => {
  const { heart, wide } = regionInfo(id);
  return [id, [...(heart?.parts ?? []), ...(wide?.parts ?? [])]];
});
const partsOf = (ids: readonly RegionId[]): Parts =>
  ids.map((id) => {
    const { heart, wide, far } = regionInfo(id);
    return [id, [...(heart?.parts ?? []), ...(wide?.parts ?? []), ...(far?.parts ?? [])]];
  });
const HOME_PARTS = partsOf(HOME_REGIONS);
export const regionsOfIsle = (isle: IsleId) => REGION_IDS.filter((id) => regionInfo(id).isle === isle);
const ISLE_PARTS = Object.fromEntries(ISLE_IDS.map((id) => [id, partsOf(regionsOfIsle(id))])) as Record<
  IsleId,
  Parts
>;
/** The part that pulls hardest. The borders wind a little. */
function strongest(regions: Parts, x: number, z: number): RegionId {
  const u = x + 5 * Math.sin(z * 0.11) + 2 * Math.sin(z * 0.31);
  const v = z + 5 * Math.sin(x * 0.12 + 2) + 2 * Math.sin(x * 0.27);
  let best: RegionId = 'vale';
  let least = Infinity;
  for (const [id, parts] of regions)
    for (const [px, pz, size] of parts) {
      const d = Math.hypot(u - px, v - pz) / size;
      if (d >= least) continue;
      least = d;
      best = id;
    }
  return best;
}
/** The far island at a place, with the water around it. */
export const isleAt = (x: number, z: number): IsleId | null =>
  ISLE_IDS.find((id) => ISLE_LANDS[id].atMost(x, z) > -12 && ISLE_LANDS[id].inland(x, z) > -12) ?? null;
/** Which region a place belongs to. */
export const regionAt = (x: number, z: number): RegionId => {
  const isle = isleAt(x, z);
  return strongest(isle ? ISLE_PARTS[isle] : HOME_PARTS, x, z);
};
const oldRegionAt = (x: number, z: number) => strongest(OLD_HOME_PARTS, x, z);

export interface Layout {
  readonly trees: readonly TreeSpot[];
  readonly rocks: readonly RockSpot[];
  readonly scenery: readonly Scenery[];
}
interface Garden {
  rng: Rng;
  /** Whether there is land here, with `r` paces to spare. */
  isLand: (x: number, z: number, r: number) => boolean;
  regionAt: (x: number, z: number) => RegionId;
  taken: readonly Round[];
}

/** Lays out land from a seed: the same calls give the same trees and rocks, every time. */
class Gardener implements Layout {
  readonly trees: TreeSpot[] = [];
  readonly rocks: RockSpot[] = [];
  /** In which grove every tree stands, or -1. */
  readonly groves: number[] = [];
  readonly scenery: Scenery[] = [];
  private groveCount = 0;
  private readonly garden: Garden;
  private readonly rng: Rng;
  private readonly taken: Near<Round>;

  constructor(garden: Garden) {
    this.garden = garden;
    this.rng = garden.rng;
    this.taken = new Near(garden.taken);
  }

  free(x: number, z: number, r: number): boolean {
    return this.garden.isLand(x, z, r) && !this.taken.around({ x, z }, r).length;
  }
  tree(x: number, z: number, kind: TreeKind, size: number, grove = -1): void {
    this.groves.push(grove);
    this.trees.push({ x, z, kind, size, turn: this.rng.next() * TURN });
    this.taken.add({ x, z, r: 0.8 });
  }
  rock(x: number, z: number, kind: RockKind, size = 1): void {
    this.rocks.push({ x, z, kind, size, turn: this.rng.next() * TURN });
    this.taken.add({ x, z, r: 1.3 * size });
  }
  stand(thing: Scenery): void {
    this.scenery.push(thing);
    for (const round of footprint(thing)) this.taken.add(round);
  }

  grove(gx: number, gz: number, radius: number, kinds: readonly TreeKind[], most: number): void {
    const { rng } = this;
    const main = rng.pick(kinds);
    const number = this.groveCount++;
    for (let tries = 0, planted = 0; tries < most * 9 && planted < most; tries++) {
      const angle = rng.next() * TURN;
      const d = Math.sqrt(rng.next()) * radius;
      const x = gx + Math.cos(angle) * d;
      const z = gz + Math.sin(angle) * d;
      if (!this.free(x, z, 0.95)) continue;
      this.tree(x, z, rng.chance(0.65) ? main : rng.pick(kinds), rng.range(0.82, 1.14), number);
      planted += 1;
    }
  }

  /** A place in a region, away from the first camp. */
  private somewhere(
    region: RegionId,
    parts: readonly RegionPart[],
    accept: (x: number, z: number) => boolean,
  ): Vec2 | null {
    const { rng } = this;
    for (let tries = 0; tries < 260; tries++) {
      const [px, pz, size] = rng.pick(parts);
      const x = px + rng.range(-1.4, 1.4) * size;
      const z = pz + rng.range(-1.4, 1.4) * size;
      if (Math.hypot(x, z) > 21 && this.garden.regionAt(x, z) === region && accept(x, z)) return { x, z };
    }
    return null;
  }

  /** Rocky hills, with room to walk between them. */
  hills(region: RegionId, { parts, hills }: Growth & { parts: readonly RegionPart[] }): void {
    const { rng } = this;
    for (let i = 0; i < hills; i++) {
      const id = rng.pick<HillId>(['hillSmall', 'hillSquare', 'hillLong', 'hillSquare']);
      const turn = rng.int(0, 3) * (Math.PI / 2) + rng.range(-0.25, 0.25);
      const size = rng.range(0.85, 1.15);
      const at = this.somewhere(region, parts, (x, z) =>
        footprint({ id, x, z, turn, size }).every((c) => this.free(c.x, c.z, c.r + 1.5)),
      );
      if (at) this.stand({ id, ...at, turn, size });
    }
  }
  /** Where stars fell: a few close together, and a ring of starwood with ways in between. */
  craters(region: RegionId, parts: readonly RegionPart[]): void {
    const { rng } = this;
    for (let i = 0; i < CRATERS.count; i++) {
      const at = this.somewhere(region, parts, (x, z) => this.free(x, z, CRATERS.room));
      if (!at) continue;
      const turn = rng.next() * TURN;
      for (let s = 0; s < CRATERS.stars; s++) {
        const angle = turn + (s / CRATERS.stars) * TURN;
        this.rock(at.x + Math.cos(angle) * 1.7, at.z + Math.sin(angle) * 1.7, 'star');
      }
      for (let t = 0; t < CRATERS.trees; t++) {
        const angle = turn + ((t + 0.5) / CRATERS.trees) * TURN;
        const d = CRATERS.room - rng.range(0.3, 1);
        this.tree(at.x + Math.cos(angle) * d, at.z + Math.sin(angle) * d, 'starPine', rng.range(0.85, 1.1));
      }
    }
  }
  /** Trees and rocks take turns, so that both get good places. */
  grow(region: RegionId, growth: Growth & { parts: readonly RegionPart[] }): void {
    const { rng } = this;
    const { parts, groves, perGrove, stone, ore, iron, veins } = growth;
    for (const [kind, count] of Object.entries(veins) as [RockKind, number][])
      for (let i = 0; i < count; i++) {
        const at = this.somewhere(region, parts, (x, z) => this.free(x, z, 3.2));
        if (at) this.rock(at.x, at.z, kind, VEIN.size);
      }
    const left: [RockKind, number][] = [
      ['stone', stone],
      ['ore', ore],
      ['iron', iron],
    ];
    for (const [kind, count] of left)
      for (let placed = 0; placed < count;) {
        const at = this.somewhere(region, parts, (x, z) => this.free(x, z, 1.7));
        if (!at) break;
        // Rocks stand in twos and threes.
        for (let i = rng.int(1, 3); i > 0 && placed < count; i--) {
          const x = at.x + rng.range(-3, 3);
          const z = at.z + rng.range(-3, 3);
          if (!this.free(x, z, 1.5)) continue;
          this.rock(x, z, kind);
          placed += 1;
        }
      }
    const { trees } = regionInfo(region);
    for (let i = 0; i < groves; i++) {
      const at = this.somewhere(region, parts, (x, z) => this.free(x, z, 1));
      if (at) this.grove(at.x, at.z, rng.range(5, 9), trees, Math.round(perGrove * rng.range(0.7, 1.3)));
    }
  }
}

/**
 * Some trees are oaks and willows. Only their kind changes, never their place or number, so saves stay right.
 * The vale around the start has plain wood only.
 */
function betterWood(
  { trees, groves }: Pick<Layout, 'trees'> & Pick<Gardener, 'groves'>,
  where: (x: number, z: number) => RegionId,
  land: Coast,
): TreeSpot[] {
  const wild = WOODS.groves.length;
  return trees.map((tree, i) => {
    const { x, z } = tree;
    const region = where(x, z);
    if (region === 'vale' || tree.kind === 'starPine') return tree;
    const water = Math.min(HOME_RIVER.edge(x, z, WOODS.byWater), land.inland(x, z));
    const inGrove = region === 'meadows' && groves[i]! >= 0 ? WOODS.groves[groves[i]! % wild] : null;
    const kind = water < WOODS.byWater ? 'willow' : inGrove;
    return kind ? { ...tree, kind } : tree;
  });
}

/** The land is the same every time, so it is laid out once. Nobody may change what they get. */
const known = new Map<IsleId | 'home', Layout>();
function once(id: IsleId | 'home', lay: () => Layout): Layout {
  let layout = known.get(id);
  if (!layout) known.set(id, (layout = lay()));
  return layout;
}
/** Everything on Homestead Isle. It is the same every time, so a save only lists what changed. */
export const homeLayout = () => once('home', layHome);
/** Everything on a far island. */
export const isleLayout = (id: IsleId) => once(id, () => layIsle(id));

export function layHome(): Layout {
  const old = oldHomestead();
  const far = newLand(old, {
    seed: 31,
    regions: HOME_REGIONS,
    land: HOME_ISLAND,
    before: OLD_HOMESTEAD,
  });
  return {
    trees: [...old.trees, ...betterWood(far, regionAt, HOME_ISLAND)],
    rocks: [...old.rocks, ...far.rocks],
    scenery: [...old.scenery, ...far.scenery],
  };
}
export function layIsle(id: IsleId): Layout {
  const old = oldIsle(id);
  const far = newLand(old, {
    seed: 1300 + ISLE_IDS.indexOf(id) * 71,
    regions: regionsOfIsle(id),
    land: ISLE_LANDS[id],
    before: OLD_ISLES[id],
  });
  const rocks = far.rocks.map((rock) => {
    const { turns } = regionInfo(regionAt(rock.x, rock.z));
    return { ...rock, kind: turns?.[rock.kind] ?? rock.kind };
  });
  return {
    trees: [...old.trees, ...far.trees],
    rocks: [...old.rocks, ...rocks],
    scenery: [...old.scenery, ...far.scenery],
  };
}

interface Expansion {
  seed: number;
  regions: readonly RegionId[];
  land: Coast;
  /** The land from before, which stays as it is. */
  before: Coast;
}
/**
 * What the world grew by. The old beaches get trees too. The player could not build there, so nothing of theirs
 * is in the way.
 */
function newLand(old: Layout, { seed, regions, land, before }: Expansion): Gardener {
  const isLand = (x: number, z: number, r: number) =>
    (before.atMost(x, z) < OLD_BEACH - r || before.inland(x, z) < OLD_BEACH - r) &&
    distance({ x, z }, VILLAGE_GROUND) > VILLAGE_GROUND.radius + r &&
    land.inland(x, z) >= land.beach + 0.3;
  const far = new Gardener({
    rng: new Rng(seed),
    isLand,
    regionAt,
    taken: [
      ...FIRES.map((fire) => ({ ...fire, r: 3.4 })),
      ...WAYSTONE_IDS.map((id) => ({ ...waystoneAt(id), r: WAYSTONE.clear })),
      ...old.scenery.flatMap(footprint),
      ...old.trees.map(({ x, z }) => ({ x, z, r: 0.8 })),
      ...old.rocks.map(({ x, z, size }) => ({ x, z, r: 1.3 * size })),
    ],
  });
  for (const step of ['hills', 'grow'] as const)
    for (const id of regions) {
      const growth = regionInfo(id).far;
      if (growth) far[step](id, growth);
    }
  return far;
}
/** Paces of the old beaches where new things may stand. Buildings start further inland. */
const OLD_BEACH = 3;

/** Homestead Isle as it was before the world grew. */
function oldHomestead(): Layout {
  const heart = heartLayout();
  const standing = landmarks(LANDMARK_SPOTS);
  const wide = new Gardener({
    rng: new Rng(23),
    // Open ground in the heartland stays open: the player may have cleared it.
    isLand: (x, z, r) =>
      OLD_HOMESTEAD.inland(x, z) >= OLD_HOMESTEAD.beach + 0.3 &&
      HOME_RIVER.edge(x, z, r + 1) >= r &&
      HEARTLAND.inland(x, z) < HEARTLAND.beach + 0.3,
    regionAt: oldRegionAt,
    taken: [
      ...FIRES.map((fire) => ({ ...fire, r: 2.4 })),
      ...[...standing, ...heart.scenery].flatMap(footprint),
      ...heart.trees.map(({ x, z }) => ({ x, z, r: 0.8 })),
      ...heart.rocks.map(({ x, z, size }) => ({ x, z, r: 1.3 * size })),
    ],
  });
  for (const step of ['hills', 'grow'] as const)
    for (const id of HOME_REGIONS) {
      const growth = regionInfo(id).wide;
      if (growth) wide[step](id, growth);
    }
  // After everything else, so that nothing gets another number.
  wide.craters('highlands', regionInfo('highlands').wide!.parts);
  return {
    trees: [
      ...betterWood(heart, oldRegionAt, OLD_HOMESTEAD),
      ...betterWood(wide, oldRegionAt, OLD_HOMESTEAD),
    ],
    rocks: [...heart.rocks, ...wide.rocks],
    scenery: [...standing, ...heart.scenery, ...wide.scenery],
  };
}

/** A far island as it was before the world grew. */
function oldIsle(id: IsleId): Layout {
  const land = OLD_ISLES[id];
  const isle = new Gardener({
    rng: new Rng(900 + ISLE_IDS.indexOf(id) * 71),
    isLand: (x, z) => land.inland(x, z) >= land.beach + 0.3,
    regionAt: () => id,
    taken: [{ ...isleFire(id), r: 3.4 }],
  });
  const growth = regionInfo(id).wide;
  if (growth) {
    isle.hills(id, growth);
    isle.grow(id, growth);
  }
  const rocks = turned(isle.rocks, regionInfo(id).turns);
  return { trees: isle.trees, rocks, scenery: isle.scenery };
}
/** Some rocks hold something else than they were laid out with. They stay in the same places. */
const turned = (rocks: readonly RockSpot[], turns: Partial<Record<RockKind, RockKind>> = {}): RockSpot[] =>
  rocks.map((rock) => ({ ...rock, kind: turns[rock.kind] ?? rock.kind }));

/** The old island. Nothing here may move, because saves count its trees and rocks one by one. */
function heartLayout(): Layout & Pick<Gardener, 'groves'> {
  const rng = new Rng(11);
  const heart = new Gardener({
    rng,
    isLand: (x, z, r) => HEARTLAND.inland(x, z) >= HEARTLAND.beach + 0.3 && HOME_RIVER.edge(x, z, r + 1) >= r,
    regionAt: (x, z) => strongest(HEART_PARTS, x, z),
    taken: [
      { x: GATE.x, z: GATE.z, r: 3 },
      { ...CAMP, r: 2.8 },
      // Open ground for the first house.
      { x: -3, z: -1, r: 3.6 },
      ...LANDMARK_LIST.map((id) => ({ ...FORMER_SPOTS[id].fire, r: 2.4 })),
    ],
  });
  const tree = heart.tree.bind(heart);
  const grove = heart.grove.bind(heart);

  // The first things a player meets are placed by hand.
  tree(3.6, -2.2, 'pine', 0.95);
  tree(5.6, 0.6, 'pine', 1);
  tree(1, -6.4, 'pine', 1.05);
  tree(-9.6, 3.2, 'round', 0.9);
  tree(-5, -5.2, 'pine', 0.9);
  const byHand: [kind: RockKind, spots: [x: number, z: number][]][] = [
    [
      'stone',
      [
        [-7.4, -4.6],
        [-9.8, -1.4],
        [-4.4, -8.4],
        [12, 4],
      ],
    ],
    [
      'ore',
      [
        [-11.8, -5.4],
        [-9.4, -8.6],
        [-14, -2],
        [-13.4, -8.8],
        [-19, 6],
      ],
    ],
    [
      'iron',
      [
        [-3.4, -19.4],
        [0.6, -21.4],
        [-7, -20.8],
        [3.4, -18.6],
      ],
    ],
  ];
  for (const [kind, spots] of byHand) for (const [x, z] of spots) heart.rock(x, z, kind);
  // Trees stand in groves with open ground between them, which leaves room to build.
  grove(13, -13, 6, ['pine'], 10);
  grove(16, 2, 5, ['pine', 'pineTall'], 7);
  grove(10, 13, 6, ['round'], 9);
  grove(-15, 9, 4, ['round', 'block'], 6);
  grove(-18, -3, 4, ['cone', 'pine'], 6);
  grove(-1, -13, 4, ['pine'], 9);

  for (const thing of landmarks(FORMER_SPOTS)) heart.stand(thing);
  const growths = (['highlands', 'pines', 'woods', 'meadows'] as const).map(
    (id) => [id, regionInfo(id).heart!] as const,
  );
  for (const [id, growth] of growths) heart.hills(id, growth);
  for (const id of HOME_REGIONS) {
    const growth = regionInfo(id).heart;
    if (growth) heart.grow(id, growth);
  }
  // The landmarks themselves may stand elsewhere now.
  const { trees, groves, rocks, scenery } = heart;
  return { trees, groves, rocks: turned(rocks, HEART_TURNS), scenery: scenery.slice(LANDMARK_LIST.length) };
}
