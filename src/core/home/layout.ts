import {
  CRATERS,
  FIRST_SITES,
  FIRST_WILD,
  folkInfo,
  folkOf,
  GREAT_FIRE,
  GREAT_FIRES,
  HABITATS,
  HELPER_IDS,
  helperInfo,
  HEART_TURNS,
  HOME_REGIONS,
  OLD_PLACES,
  ISLE_IDS,
  ISLES,
  regionInfo,
  REGION_IDS,
  PLAIN_AROUND_CAMP,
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
  timberOf,
} from '../data';
import { distance, type Vec2 } from '../math';
import { Rng } from '../rng';
import { Near, type Round } from '../rules/near';
import type { Coast } from './coast';
import { CAMP, HEARTLAND, HOME_ISLAND, HOME_RIVER, ISLE_LANDS, OLD_HOMESTEAD, OLD_ISLES } from './island';
import { Surveyor, type RockSpot, type Site } from './sites';
export type { Prop, RockSpot, Site } from './sites';

const TURN = Math.PI * 2;

export interface TreeSpot extends Vec2 {
  kind: TreeKind;
  size: number;
  turn: number;
  /** It made room for a mining site. It keeps its number, because saves count trees. */
  cleared?: true;
}
/** Rocks from before there were mining sites. Only the stars are still there. */
type OldRock = Omit<RockSpot, 'loads'>;
export type HillId = 'hillSmall' | 'hillSquare' | 'hillLong';
/** Something that always stands where it is. */
export interface Scenery extends Vec2 {
  id: HillId | LandmarkId;
  turn: number;
  size: number;
  /** It came with a mining site later, so in an older home something may stand there. */
  late?: true;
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
/** Half the length of a hill to the right and forward. */
const HALVES: Record<HillId, readonly [number, number]> = {
  hillSmall: [2.1, 2.1],
  hillSquare: [4.1, 4.1],
  hillLong: [6.1, 3.1],
};
function facesOf({ id, x, z, turn, size }: Scenery) {
  const [right, forward] = HALVES[id as HillId];
  return [forward, right, forward, right].map((half, i) => {
    const out = turn + (i * Math.PI) / 2;
    return { x: x + Math.sin(out) * half * size, z: z + Math.cos(out) * half * size, turn: out };
  });
}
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
  readonly sites: readonly Site[];
}
type Grown = Pick<Layout, 'trees' | 'scenery'> & { rocks: readonly OldRock[] };
interface Garden {
  rng: Rng;
  /** Whether there is land here, with `r` paces to spare. */
  isLand: (x: number, z: number, r: number) => boolean;
  regionAt: (x: number, z: number) => RegionId;
  taken: readonly Round[];
}

/** How large the largest rocks were before there were mining sites. */
const OLD_VEIN = 1.65;
/** Lays out land from a seed: the same calls give the same trees and rocks, every time. */
class Gardener implements Grown {
  readonly trees: TreeSpot[] = [];
  readonly rocks: OldRock[] = [];
  readonly scenery: Scenery[] = [];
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
  tree(x: number, z: number, kind: TreeKind, size: number): void {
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
    for (let tries = 0, planted = 0; tries < most * 9 && planted < most; tries++) {
      const angle = rng.next() * TURN;
      const d = Math.sqrt(rng.next()) * radius;
      const x = gx + Math.cos(angle) * d;
      const z = gz + Math.sin(angle) * d;
      if (!this.free(x, z, 0.95)) continue;
      this.tree(x, z, rng.chance(0.65) ? main : rng.pick(kinds), rng.range(0.82, 1.14));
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
        if (at) this.rock(at.x, at.z, kind, OLD_VEIN);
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
  const land: Grown = {
    trees: [...old.trees, ...far.trees],
    rocks: old.rocks,
    scenery: [...old.scenery, ...far.scenery],
  };
  const layout = withSites(land, { seed: 47, coast: HOME_ISLAND, isHome: true });
  return { ...layout, trees: byPlace(layout) };
}
export function layIsle(id: IsleId): Layout {
  const old = oldIsle(id);
  const far = newLand(old, {
    seed: 1300 + ISLE_IDS.indexOf(id) * 71,
    regions: regionsOfIsle(id),
    land: ISLE_LANDS[id],
    before: OLD_ISLES[id],
  });
  const land: Grown = {
    trees: [...old.trees, ...far.trees],
    rocks: old.rocks,
    scenery: [...old.scenery, ...far.scenery],
  };
  return withSites(land, { seed: 53 + ISLE_IDS.indexOf(id), coast: ISLE_LANDS[id] });
}

// ---------- Mining sites ----------

/** Places that stay open: fires, camps, ruins, old stones, the village and the first wild crops. */
/** A portal stood here once. Saves count trees by number, so its place stays as open as it was. */
const OLD_GATE = { x: 7, z: -7 };
const KEPT_OPEN: readonly Round[] = [
  { ...CAMP, r: 9 },
  { x: -3, z: -1, r: 5 },
  { x: OLD_GATE.x, z: OLD_GATE.z, r: 4.5 },
  ...FIRES.slice(1).map((fire) => ({ ...fire, r: 7 })),
  ...landmarks(LANDMARK_SPOTS)
    .flatMap(footprint)
    .map((round) => ({ ...round, r: round.r + 3 })),
  ...WAYSTONE_IDS.map((id) => ({ ...waystoneAt(id), r: WAYSTONE.clear + 1 })),
  { x: VILLAGE_GROUND.x, z: VILLAGE_GROUND.z, r: VILLAGE_GROUND.radius },
  // Those of the far islands came later, to places that were open already.
  ...GREAT_FIRES.home.spots.map((spot) => ({ ...spot, r: GREAT_FIRE.clear + 1 })),
  ...HELPER_IDS.flatMap((id) => helperInfo(id).camp ?? []).map((camp) => ({ ...camp, r: 6 })),
  ...folkOf('home').map((id) => ({ ...folkInfo(id).camp, r: 6 })),
  ...Object.values(FIRST_WILD.at).map(([x, z]) => ({ x, z, r: 3 })),
  ...HOME_RIVER.fords.map(({ x, z }) => ({ x, z, r: 4.5 })),
];

/** Puts mining sites on land with trees and hills. Trees in their way are cleared, and the old rocks are gone. */
function withSites(
  { trees, rocks, scenery }: Grown,
  { seed, coast, isHome }: { seed: number; coast: Coast; isHome?: boolean },
): Layout {
  const rng = new Rng(seed);
  const standing = new Near(trees.map(({ x, z }, index) => ({ x, z, r: 0, index })));
  const kept = new Near<Round>(KEPT_OPEN);
  const stars: RockSpot[] = rocks
    .filter(({ kind }) => kind === 'star')
    .map((s) => ({ ...s, loads: VEIN.small.loads }));
  for (const star of stars) kept.add({ ...star, r: CRATERS.room });
  const hills = new Near<Round>(scenery.flatMap(footprint));
  const asHill = (thing: Scenery) => ({
    x: thing.x,
    z: thing.z,
    foot: footprint(thing),
    faces: facesOf(thing),
    thing,
  });
  const surveyor = new Surveyor({
    rng,
    isFree: (x, z, r) =>
      coast.inland(x, z) >= coast.beach + 0.5 + r * 0.5 &&
      (!isHome || HOME_RIVER.edge(x, z, r + 2) >= r + 1) &&
      !kept.around({ x, z }, r).length &&
      !hills.around({ x, z }, r * 0.7).length,
    regionAt,
    planOf: (region, at) => {
      const { sites } = regionInfo(region);
      if (!isHome || HEARTLAND.inland(at.x, at.z) < 0) return sites;
      const inHeart = Object.entries(sites.holds).map(([kind, share]) => [
        HEART_TURNS[kind as RockKind] ?? kind,
        share,
      ]);
      return { ...sites, holds: Object.fromEntries(inHeart) as typeof sites.holds };
    },
    treesAround: (at, r) => standing.around(at, r).length,
    raise: (at) =>
      asHill({ id: 'hillSmall', ...at, turn: rng.next() * TURN, size: rng.range(0.95, 1.2), late: true }),
  });
  if (isHome) {
    const { quarry, loose, ore, tin } = FIRST_SITES;
    surveyor.byHand('ore', ore);
    surveyor.byHand('tin', tin);
    for (const [x, z] of loose) surveyor.loose('stone', x, z, 0.9);
    for (let tries = 0; tries < 400; tries++) {
      const [angle, d] = [rng.next() * TURN, rng.range(...quarry)];
      const at = { x: CAMP.x + Math.cos(angle) * d, z: CAMP.z + Math.sin(angle) * d };
      if (HOME_RIVER.between(CAMP, at) || standing.around(at, 5).length > 9) continue;
      if (surveyor.sites.some((site) => distance(site, at) < 13) || HOME_RIVER.edge(at.x, at.z) < 6) continue;
      if (kept.around(at, 3).length || coast.inland(at.x, at.z) < 10) continue;
      if (surveyor.open('stone', at)) break;
    }
  }
  const bare = scenery.filter(({ id }) => id.startsWith('hill')).map(asHill);
  surveyor.alongHills(bare);
  surveyor.inTheOpen(coast.box);
  surveyor.strewStones(bare);

  const { sites, raised } = surveyor;
  const late = raised.map((hill) => (hill as ReturnType<typeof asHill>).thing);
  const gone = new Set<number>();
  const clear = (at: Vec2, r: number) => standing.around(at, r).forEach(({ index }) => gone.add(index));
  for (const rock of surveyor.rocks) clear(rock, rock.size * 1.05 + 1);
  for (const { earth, props } of sites) {
    for (const round of earth) clear(round, round.r);
    for (const prop of props) clear(prop, prop.r + 0.6);
  }
  for (const round of late.flatMap(footprint)) clear(round, round.r + 0.7);
  for (const place of OLD_PLACES) clear(place, place.r);
  return {
    trees: trees.map((tree, i) => (gone.has(i) ? { ...tree, cleared: true } : tree)),
    // Stars come first, so they keep their numbers when more sites are laid out.
    rocks: [...stars, ...surveyor.rocks],
    scenery: [...scenery, ...late],
    sites,
  };
}

// ---------- Trees by place ----------

const PLAIN: readonly TreeKind[] = ['round', 'block'];
/**
 * Willows by the river, oaks behind the beach. Only the kind of a tree changes, never its place or number, so saves
 * stay right.
 */
function byPlace({ trees, scenery }: Pick<Layout, 'trees' | 'scenery'>): TreeSpot[] {
  const rng = new Rng(61);
  const hills = new Near<Round>(scenery.filter(({ id }) => id.startsWith('hill')).flatMap(footprint));
  const placeOf = ({ x, z, kind }: TreeSpot): keyof typeof HABITATS | null => {
    const { river, lake, beach, hill } = HABITATS;
    if (HOME_RIVER.edge(x, z, river.within) < river.within) return 'river';
    if (HOME_ISLAND.lakes.some((water) => -water.inland(x, z) < lake.within)) return 'lake';
    if (HOME_ISLAND.inland(x, z) < beach.within) return 'beach';
    // Woods with a color of their own go on up to the hills.
    if (timberOf(kind).gives !== 'wood') return null;
    if (hills.around({ x, z }, hill.within).length) return 'hill';
    return PLAIN.includes(kind) ? 'meadow' : null;
  };
  return trees.map((tree) => {
    let chance = rng.next();
    if (tree.kind === 'starPine' || distance(tree, CAMP) < PLAIN_AROUND_CAMP) return tree;
    const place = placeOf(tree);
    if (!place) return tree;
    for (const [kind, share] of Object.entries(HABITATS[place].kinds) as [TreeKind, number][])
      if ((chance -= share) < 0) return { ...tree, kind };
    return tree;
  });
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
function newLand(old: Grown, { seed, regions, land, before }: Expansion): Gardener {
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
function oldHomestead(): Grown {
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
    trees: [...heart.trees, ...wide.trees],
    rocks: [...heart.rocks, ...wide.rocks],
    scenery: [...standing, ...heart.scenery, ...wide.scenery],
  };
}

/** A far island as it was before the world grew. */
function oldIsle(id: IsleId): Grown {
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
  return isle;
}
/** The old island. Nothing here may move, because saves count its trees one by one. */
function heartLayout(): Grown {
  const rng = new Rng(11);
  const heart = new Gardener({
    rng,
    isLand: (x, z, r) => HEARTLAND.inland(x, z) >= HEARTLAND.beach + 0.3 && HOME_RIVER.edge(x, z, r + 1) >= r,
    regionAt: (x, z) => strongest(HEART_PARTS, x, z),
    taken: [
      { x: OLD_GATE.x, z: OLD_GATE.z, r: 3 },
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
  const { trees, rocks, scenery } = heart;
  return { trees, rocks, scenery: scenery.slice(LANDMARK_LIST.length) };
}
