import {
  FOLK_IDS,
  folkInfo,
  DUNGEON_IDS,
  dungeonAt,
  HELPER_IDS,
  helperInfo,
  HILLS,
  ISLE_IDS,
  OLD_PLACES,
  RELIEF,
  VILLAGE,
  WAYSTONE_IDS,
  waystoneAt,
} from '../data';
import { clamp, distance, lerp, type Vec2 } from '../math';
import { Near, type Round } from '../rules/near';
import type { HomeSim } from './home';
import { HOME_RIVER, SETTLED, settledInland } from './island';
import { footprint, homeLayout, isleLayout, LANDMARK_SPOTS, regionAt, type Scenery } from './layout';

/** Paces between two measured points. The ground is drawn with the same corners, so feet touch it everywhere. */
export const RELIEF_CELL = 2;
const BLOCK = 24;
const BLOCK_SIZE = BLOCK * RELIEF_CELL;
/** The region decides how high hills get. It is looked up this far apart, so that borders do not show. */
const REGION_STEP = 16;

/** A part of the world. */
export interface Area {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
/** Ground without any slope. */
export interface Level extends Round {
  height: number;
}

const smoothstep = (from: number, to: number, v: number) => {
  const k = clamp((v - from) / (to - from), 0, 1);
  return k * k * (3 - 2 * k);
};
const keyOf = (i: number, j: number) => (i + 512) * 1024 + j + 512;

// ---------- The land by itself ----------

/** The same number from 0 to 1 for the same square every time. */
function chance(i: number, j: number, seed: number): number {
  let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 2 ** 32;
}
/** Soft swells and hollows that are about `size` paces wide, from 0 to 1. */
function swells(x: number, z: number, size: number): number {
  const [u, v] = [x / size, z / size];
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const [f, g] = [smoothstep(0, 1, u - i), smoothstep(0, 1, v - j)];
  return lerp(
    lerp(chance(i, j, 1), chance(i + 1, j, 1), f),
    lerp(chance(i, j + 1, 1), chance(i + 1, j + 1, 1), f),
    g,
  );
}
/** A single hill, longer in one direction. */
interface Hill extends Round {
  height: number;
  sin: number;
  cos: number;
  longer: number;
}
const hillsBySquare = new Map<number, Hill | null>();
/** The hill in a square, or null when there is none or something else needs the ground. */
function hillIn(i: number, j: number): Hill | null {
  const key = keyOf(i, j);
  const known = hillsBySquare.get(key);
  if (known !== undefined) return known;
  const { apart, none, wide, longer, steep, tries } = RELIEF;
  let found: Hill | null = null;
  for (let k = 0; k < tries && !found && chance(i, j, 2) >= none; k++) {
    const part = (n: number) => chance(i, j, 10 * k + n);
    const [x, z] = [(i + part(3)) * apart, (j + part(4)) * apart];
    // Smaller with every try, so that crowded land has hills too.
    const size = lerp(wide[1], wide[0], (k + part(5)) / tries);
    // Cut off by a cliff or the water, only an odd ridge would be left of it.
    if (roomAt(x, z) < size + RELIEF.shore || cliffFeet().around({ x, z }, size + 2).length) continue;
    const turn = part(6) * Math.PI;
    found = {
      ...{ x, z, r: size, longer: lerp(1, longer, part(7)), sin: Math.sin(turn), cos: Math.cos(turn) },
      height: Math.min(hillsAround(x, z), steep * size),
    };
  }
  hillsBySquare.set(key, found);
  return found;
}
/** Single hills. Where two meet they run into each other. */
function hills(x: number, z: number): number {
  const { apart } = RELIEF;
  const [i, j] = [Math.floor(x / apart), Math.floor(z / apart)];
  let height = 0;
  for (let p = i - 1; p <= i + 1; p++)
    for (let q = j - 1; q <= j + 1; q++) {
      const hill = hillIn(p, q);
      if (!hill) continue;
      const [dx, dz] = [hill.x - x, hill.z - z];
      const d =
        Math.hypot((dx * hill.cos + dz * hill.sin) / hill.longer, dz * hill.cos - dx * hill.sin) / hill.r;
      if (d < 1) height = Math.hypot(height, hill.height * (1 - smoothstep(0, 1, d)));
    }
  return height;
}

const highest = new Map<number, number>();
function hillsAt(i: number, j: number): number {
  const key = keyOf(i, j);
  let height = highest.get(key);
  if (height === undefined) highest.set(key, (height = HILLS[regionAt(i * REGION_STEP, j * REGION_STEP)]));
  return height;
}
/** How high hills get around a place. */
function hillsAround(x: number, z: number): number {
  const [u, v] = [x / REGION_STEP, z / REGION_STEP];
  const [i, j] = [Math.floor(u), Math.floor(v)];
  return lerp(
    lerp(hillsAt(i, j), hillsAt(i + 1, j), u - i),
    lerp(hillsAt(i, j + 1), hillsAt(i + 1, j + 1), u - i),
    v - j,
  );
}

/** The highest that land may be this many paces from the water. */
function capAt(room: number): number {
  const d = room - RELIEF.shore;
  if (d <= 0) return 0;
  const { climb } = RELIEF;
  // It starts without a kink.
  return d < 10 ? (climb / 20) * d * d : climb * (d - 5);
}
/** So far from the water it no longer matters to the hills. */
const FAR_INLAND = 45;
/** Paces to the closest beach, lake or river, but never more than `most`. */
function roomAt(x: number, z: number, most = FAR_INLAND): number {
  const inland = Math.min(most, settledInland(x, z) - SETTLED[0]!.beach);
  return inland <= 0 ? inland : HOME_RIVER.edge(x, z, inland);
}
/** The lower of two heights, with a soft bend where they meet. */
function lower(a: number, b: number): number {
  const soft = Math.min(0.8, b);
  if (soft <= 0) return Math.min(a, b);
  const k = Math.max(0, soft - Math.abs(a - b)) / soft;
  return Math.min(a, b) - (k * k * soft) / 4;
}
/** Hills as they would be without cliffs, water and buildings. */
function rolling(x: number, z: number): number {
  return hills(x, z) + RELIEF.swell * hillsAround(x, z) * swells(x, z, RELIEF.swells);
}

// ---------- Level ground ----------

/** Runs hills out into level places. In a place itself the ground has exactly its height. */
function blend(ground: number, levels: readonly Level[], at: Vec2, runsOut: number): number {
  let [sum, weights] = [ground, 1];
  for (const { x, z, r, height } of levels) {
    const away = Math.hypot(x - at.x, z - at.z) - r;
    if (away >= runsOut) continue;
    if (away <= 0) return height;
    const w = 1 - smoothstep(0, runsOut, away);
    const pull = w / (1 - w + 1e-6);
    sum += height * pull;
    weights += pull;
  }
  return sum / weights;
}
/** Places that are close to each other get one height: that of the first, or less if one of them has to lie lower. */
function joined(places: readonly Round[], gap: number, highestAt: (p: Round, i: number) => number): Level[] {
  const group = places.map((_, i) => i);
  const first = (i: number): number => (group[i] === i ? i : (group[i] = first(group[i]!)));
  const near = new Near(places.map((place, i) => ({ ...place, i })));
  places.forEach((p, i) => {
    for (const other of near.around(p, p.r + gap)) {
      const [a, b] = [first(i), first(other.i)];
      group[Math.max(a, b)] = Math.min(a, b);
    }
  });
  const heights = new Map<number, number>();
  places.forEach((p, i) => {
    const key = first(i);
    heights.set(key, Math.min(heights.get(key) ?? Infinity, highestAt(p, i)));
  });
  return places.map((p, i) => ({ x: p.x, z: p.z, r: p.r, height: heights.get(first(i))! }));
}

const isCliff = ({ id }: Scenery) => id.startsWith('hill');
let feet: Near<Round> | null = null;
/** The ground that the cliffs stand on. */
function cliffFeet(): Near<Round> {
  return (feet ??= new Near(
    [homeLayout(), ...ISLE_IDS.map((id) => isleLayout(id))]
      .flatMap(({ scenery }) => scenery)
      .filter(isCliff)
      .map((cliff) => {
        const { x, z } = cliff;
        const r = Math.max(...footprint(cliff).map((c) => distance(c, cliff) + c.r));
        return { x, z, r: r + RELIEF.cliffFoot };
      }),
  ));
}
let deposits: Near<Round> | null = null;
/** What there is to mine lies in the ground, so that is level there. */
function depositFeet(): Near<Round> {
  return (deposits ??= new Near(
    [homeLayout(), ...ISLE_IDS.map((id) => isleLayout(id))]
      .flatMap(({ rocks }) => rocks)
      .filter(({ loads }) => loads > 1)
      .map(({ x, z, size }) => ({ x, z, r: size * 1.05 + RELIEF.aroundDeposit })),
  ));
}
let cliffs: Near<Level> | null = null;
/** The land as it is where nobody built anything. */
export function naturalHeight(x: number, z: number, cap = capAt(roomAt(x, z))): number {
  if (cap <= 0) return 0;
  if (!cliffs) {
    const feet = [...cliffFeet()];
    const heightAt = (p: Round, i: number) => {
      const height = rolling(p.x, p.z);
      if (i < feet.length) return height;
      // Low enough to be level all the way to its edge.
      return Math.min(height, Math.max(0, capAt(roomAt(p.x, p.z, p.r + FAR_INLAND) - p.r) - 0.8));
    };
    cliffs = new Near(joined([...feet, ...depositFeet()], RELIEF.cliffJoins, heightAt));
  }
  const at = { x, z };
  return lower(blend(rolling(x, z), cliffs.around(at, RELIEF.cliffRunsOut), at, RELIEF.cliffRunsOut), cap);
}

/** Places that are always level. The village comes first, so what is close to it is as low as the village. */
const PLACES: readonly Round[] = [
  { x: VILLAGE.ground.x, z: VILLAGE.ground.z, r: VILLAGE.keeps },
  ...DUNGEON_IDS.map((id) => ({ ...dungeonAt(id), r: RELIEF.aroundPlace })),
  ...Object.values(LANDMARK_SPOTS).map(({ x, z }) => ({ x, z, r: 9 })),
  ...WAYSTONE_IDS.map((id) => ({ ...waystoneAt(id), r: RELIEF.aroundPlace })),
  ...HELPER_IDS.flatMap((id) => {
    const { camp } = helperInfo(id);
    return camp ? [{ ...camp, r: RELIEF.aroundPlace }] : [];
  }),
  ...FOLK_IDS.map((id) => ({ ...folkInfo(id).camp, r: RELIEF.aroundPlace })),
  ...OLD_PLACES,
];

/** Every place that has to be level now, so that whatever stands there stands straight. */
export function levelPlaces({ camps, pieces, greatFires }: Pick<HomeSim, 'camps' | 'pieces' | 'greatFires'>) {
  const { beyondCamp, inSteps, aroundPiece } = RELIEF;
  const places: Round[] = [...PLACES, ...greatFires.list.map(({ x, z }) => ({ x, z, r: 9 }))];
  const inCamp = new Set(camps.list.flatMap(({ items }) => items));
  for (const { x, z, radius } of camps.list)
    places.push({ x, z, r: Math.ceil((radius + beyondCamp) / inSteps) * inSteps });
  // In homes from before there were camps, things may stand anywhere.
  for (const piece of pieces.list)
    if (piece.id !== 'campfire' && !inCamp.has(piece))
      places.push({ x: piece.x, z: piece.z, r: aroundPiece });
  return places;
}

// ---------- What is drawn ----------

/** The height of the ground everywhere, measured once per point. Only what the player builds changes it. */
export class Relief {
  /** Goes up when the ground changes. */
  version = 0;
  private readonly blocks = new Map<number, Float32Array>();
  private levels: Level[] = [];
  private known = '';

  /** Makes the ground level where something was built. Returns the parts of the world that changed. */
  follow(places: readonly Round[]): Area[] {
    const known = places.map(({ x, z, r }) => `${x},${z},${r}`).join(';');
    if (known === this.known) return [];
    this.known = known;
    // What the player builds would tilt the land under the deposits around it.
    const near = places.flatMap((place) => depositFeet().around(place, place.r + RELIEF.runsOut));
    const levels = joined([...places, ...new Set(near)], RELIEF.joins, ({ x, z, r }) =>
      Math.min(naturalHeight(x, z), Math.max(0, capAt(roomAt(x, z, r + FAR_INLAND) - r) - 0.8)),
    );
    const sign = ({ x, z, r, height }: Level) => `${x},${z},${r},${height}`;
    const [before, after] = [this.levels, levels].map((list) => new Map(list.map((l) => [sign(l), l]))) as [
      Map<string, Level>,
      Map<string, Level>,
    ];
    const changed = [...before, ...after].filter(([key]) => !before.has(key) || !after.has(key));
    this.levels = levels;
    const areas = changed.map(([, { x, z, r }]) => {
      const reach = r + RELIEF.runsOut + RELIEF_CELL;
      return { left: x - reach, right: x + reach, top: z - reach, bottom: z + reach };
    });
    if (areas.length) this.version += 1;
    for (const area of areas) this.forget(area);
    return areas;
  }

  /** Paces above the level of the beaches. */
  height(x: number, z: number): number {
    const [u, v] = [x / RELIEF_CELL, z / RELIEF_CELL];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [f, g] = [u - i, v - j];
    const [b, c] = [this.point(i + 1, j), this.point(i, j + 1)];
    // Two triangles, as the ground is drawn.
    if (f + g < 1) {
      const a = this.point(i, j);
      return a + f * (b - a) + g * (c - a);
    }
    const d = this.point(i + 1, j + 1);
    return d + (1 - f) * (c - d) + (1 - g) * (b - d);
  }
  /** How much the ground rises per pace to the right and forward. */
  slope(x: number, z: number): [x: number, z: number] {
    const e = RELIEF_CELL;
    return [
      (this.height(x + e, z) - this.height(x - e, z)) / (2 * e),
      (this.height(x, z + e) - this.height(x, z - e)) / (2 * e),
    ];
  }
  /** How far something this wide has to sink into a slope, so that no side of it hangs in the air. 0 or less. */
  footing(x: number, z: number, r: number): number {
    const middle = this.height(x, z);
    let least = middle;
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      least = Math.min(least, this.height(x + Math.cos(angle) * r, z + Math.sin(angle) * r));
    }
    return least - middle;
  }

  private point(i: number, j: number): number {
    const [p, q] = [Math.floor(i / BLOCK), Math.floor(j / BLOCK)];
    const key = keyOf(p, q);
    let block = this.blocks.get(key);
    if (!block) this.blocks.set(key, (block = new Float32Array(BLOCK * BLOCK).fill(NaN)));
    const at = (j - q * BLOCK) * BLOCK + i - p * BLOCK;
    const known = block[at]!;
    if (Number.isNaN(known)) block[at] = this.measure(i * RELIEF_CELL, j * RELIEF_CELL);
    return block[at]!;
  }
  private measure(x: number, z: number): number {
    const cap = capAt(roomAt(x, z));
    if (cap <= 0) return 0;
    const natural = naturalHeight(x, z, cap);
    const ground = blend(natural, this.levels, { x, z }, RELIEF.runsOut);
    return ground === natural ? natural : lower(ground, cap);
  }
  private forget({ left, right, top, bottom }: Area): void {
    for (const [key, block] of this.blocks) {
      const [x, z] = [(Math.floor(key / 1024) - 512) * BLOCK_SIZE, ((key % 1024) - 512) * BLOCK_SIZE];
      if (x > right || x + BLOCK_SIZE < left || z > bottom || z + BLOCK_SIZE < top) continue;
      for (let j = 0; j < BLOCK; j++)
        for (let i = 0; i < BLOCK; i++) {
          const [px, pz] = [x + i * RELIEF_CELL, z + j * RELIEF_CELL];
          if (px >= left && px <= right && pz >= top && pz <= bottom) block[j * BLOCK + i] = NaN;
        }
    }
  }
}
