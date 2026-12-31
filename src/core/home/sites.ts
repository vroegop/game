import { SITE, VEIN, type PropId, type RegionId, type RockKind, type SitePlan } from '../data';
import { distance, type Vec2 } from '../math';
import type { Rng } from '../rng';
import { Near, type Round } from '../rules/near';

export interface RockSpot extends Vec2 {
  kind: RockKind;
  turn: number;
  /** 1, or larger for a vein. */
  size: number;
  /** How many times it gives something before it is empty. */
  loads: number;
}
/** A place to mine: veins of one kind close together, at the foot of a hill or in a patch of bare earth. */
export interface Site extends Vec2 {
  kind: RockKind;
  /** From the middle to the furthest vein. */
  r: number;
  /** Bare earth, as circles that run into each other. */
  earth: readonly Round[];
  props: readonly Prop[];
}
/** Something that miners left. It is in the way with radius `r`. */
export interface Prop extends Round {
  id: PropId;
  kind: RockKind;
  turn: number;
}
/** The middle of one side of a hill, and where that side looks. */
type Face = Vec2 & { turn: number };
/** A hill as circles, with its middle and its sides. */
export type Hill = Vec2 & { foot: readonly Round[]; faces: readonly Face[] };

interface Ground {
  rng: Rng;
  /** Whether there is land here that nothing else needs, with `r` paces to spare. Trees may be in the way. */
  isFree: (x: number, z: number, r: number) => boolean;
  regionAt: (x: number, z: number) => RegionId;
  planOf: (region: RegionId, at: Vec2) => SitePlan | undefined;
  /** How many trees would have to go. */
  treesAround: (at: Vec2, r: number) => number;
  /** A new hill for a quarry in open land. */
  raise: (at: Vec2) => Hill;
}

const TURN = Math.PI * 2;
/** The camera looks from the south-east, so veins on that side of a hill are in view. */
const FRONT = Math.PI / 4;

/** Lays out mining sites: first against the hills that are there, then in the open land between them. */
export class Surveyor {
  readonly sites: Site[] = [];
  readonly rocks: RockSpot[] = [];
  /** The hills that came with quarries in open land. */
  readonly raised: Hill[] = [];
  private readonly ground: Ground;
  private readonly taken = new Near<Round>();
  /** How many sites of each kind every region has, to keep to the shares of its plan. */
  private readonly counts = new Map<string, number>();

  constructor(ground: Ground) {
    this.ground = ground;
  }

  /** Every hill with enough room gets a site at its foot, unless one is close by already. */
  alongHills(hills: readonly Hill[]): void {
    for (const hill of this.ground.rng.shuffle(hills)) {
      const plan = this.planAt(hill);
      if (plan) this.atHill(this.kindFor(plan, hill), hill);
    }
  }
  /** Hills that are left without a site have at least some small stones at their foot. */
  strewStones(hills: readonly Hill[]): void {
    const { rng } = this.ground;
    for (const hill of hills) {
      if (this.sites.some((site) => distance(site, hill) < site.r + 6)) continue;
      const angle = FRONT + rng.range(-1.4, 1.4);
      for (let i = rng.int(...SITE.atBareHill); i > 0; i--) {
        const size = rng.range(...SITE.small);
        const at = footOf(hill, angle + i * 0.42, size + 0.3);
        if (this.fits(at, size)) this.loose('stone', at.x, at.z, size);
      }
    }
  }
  /** Looks for open ground that is far from every site. */
  inTheOpen({
    left,
    right,
    top,
    bottom,
  }: {
    left: number;
    right: number;
    top: number;
    bottom: number;
  }): void {
    const { rng } = this.ground;
    const tries = ((right - left) * (bottom - top)) / SITE.look ** 2;
    for (let i = 0; i < tries; i++) {
      const at = { x: rng.range(left, right), z: rng.range(top, bottom) };
      if (!this.ground.isFree(at.x, at.z, SITE.room)) continue;
      const plan = this.planAt(at);
      if (!plan || this.ground.treesAround(at, SITE.room) > SITE.fells) continue;
      this.open(this.kindFor(plan, at), at);
    }
  }
  /** Stone lies around a hill, and ore in a patch of earth. */
  open(kind: RockKind, at: Vec2): boolean {
    if (kind === 'stone') {
      const hill = this.ground.raise(at);
      this.raised.push(hill);
      if (this.atHill(kind, hill)) return true;
      this.raised.pop();
      return false;
    }
    const { rng } = this.ground;
    const spots = [{ ...at, size: this.size(1) }];
    const around = rng.int(...SITE.around);
    // An opening to walk in, on the side of the camera.
    const from = FRONT + 0.75 + rng.range(-0.25, 0.25);
    for (let i = 0; i < around; i++) {
      const angle = from + (i / Math.max(1, around - 1)) * (TURN - 1.5);
      const d = rng.range(...SITE.apart);
      spots.push({ x: at.x + Math.cos(angle) * d, z: at.z + Math.sin(angle) * d, size: this.size() });
    }
    return this.found(kind, at, spots);
  }
  /** A site with every vein placed by hand. */
  byHand(kind: RockKind, spots: readonly (readonly [x: number, z: number])[]): void {
    const middle = {
      x: spots.reduce((sum, [x]) => sum + x, 0) / spots.length,
      z: spots.reduce((sum, [, z]) => sum + z, 0) / spots.length,
    };
    this.found(
      kind,
      middle,
      spots.map(([x, z]) => ({ x, z, size: this.size() })),
      0,
    );
  }
  /** A stone that breaks at once. */
  loose(kind: RockKind, x: number, z: number, size: number): void {
    this.rocks.push({ x, z, kind, size, turn: this.ground.rng.next() * TURN, loads: 1 });
    this.taken.add({ x, z, r: size });
  }

  private atHill(kind: RockKind, hill: Hill): boolean {
    const { rng } = this.ground;
    const wanted = rng.int(...SITE.atHill);
    const adit = kind !== 'stone' && rng.chance(SITE.adits) ? this.wayIn(hill) : null;
    // Nothing may stand in front of it.
    const way = adit && { ...ahead(adit, 1.5), r: 1.3 };
    const spots: (Vec2 & { size: number })[] = [];
    // From the front of the hill to both sides.
    const start = FRONT + rng.range(-0.4, 0.4);
    for (let i = 0; i < 24 && spots.length < wanted; i++) {
      const off = Math.ceil(i / 2) * 0.16 * (i % 2 ? 1 : -1);
      const size = this.size();
      const at = footOf(hill, start + off, size);
      if (way && distance(way, at) < way.r + size) continue;
      if (!this.fits(at, size) || spots.some((s) => distance(s, at) < SITE.gap * (s.size + size))) continue;
      spots.push({ ...at, size });
    }
    if (!spots.length) return false;
    const middle = {
      x: spots.reduce((sum, { x }) => sum + x, 0) / spots.length,
      z: spots.reduce((sum, { z }) => sum + z, 0) / spots.length,
    };
    return this.found(kind, middle, spots, SITE.least, adit);
  }
  /** The side of a hill that the camera sees best, with free ground before it. */
  private wayIn({ faces }: Hill): Face | null {
    const toCamera = ({ turn }: Face) => Math.cos(turn - FRONT);
    const best = faces.reduce((a, b) => (toCamera(b) > toCamera(a) ? b : a));
    return this.fits(ahead(best, 2), 1.2) ? best : null;
  }

  private found(
    kind: RockKind,
    { x, z }: Vec2,
    spots: readonly (Vec2 & { size: number })[],
    least: number = SITE.least,
    adit: Face | null = null,
  ): boolean {
    const { rng, regionAt } = this.ground;
    const veins = least ? spots.filter((at) => this.fits(at, at.size)) : spots;
    if (veins.length < least) return false;
    const r = Math.max(...veins.map((vein) => Math.hypot(vein.x - x, vein.z - z) + vein.size));
    for (const { size, ...at } of veins) {
      this.rocks.push({ ...at, kind, size, turn: rng.next() * TURN, loads: VEIN.loads });
      this.taken.add({ ...at, r: size });
    }
    const earth = [
      { x, z, r: r * 0.75 },
      ...veins.map((vein) => ({ x: vein.x, z: vein.z, r: vein.size + rng.range(0.9, 1.6) })),
    ];
    const props: Prop[] = [];
    if (adit) {
      const way = ahead(adit, 1.5);
      props.push({ ...adit, id: 'adit', kind, r: 0 });
      earth.push({ ...way, r: 1.9 });
      this.taken.add({ ...way, r: 1.3 });
    }
    this.sites.push({ x, z, kind, r, earth, props });
    const key = `${regionAt(x, z)}:${kind}`;
    this.counts.set(key, (this.counts.get(key) ?? 0) + 1);
    // Small ones that broke off, along the edge.
    for (let tries = 0, left = rng.int(...SITE.loose); tries < 20 && left; tries++) {
      const angle = rng.next() * TURN;
      const d = r + rng.range(0, 1.2);
      const at = { x: x + Math.cos(angle) * d, z: z + Math.sin(angle) * d };
      if (!this.fits(at, 1)) continue;
      this.loose(kind, at.x, at.z, rng.range(...SITE.small));
      left -= 1;
    }
    for (const { x, z } of veins) props.push({ x, z, id: 'gravel', kind, turn: rng.next() * TURN, r: 0 });
    const left = rng.shuffle<PropId>(['barrow', 'keg', 'heap']).slice(0, rng.int(...SITE.props));
    for (const id of ['lamp', ...left] as const) {
      const size = SITE.propSize[id];
      // On the side that no vein hides, as close to the middle as there is room.
      for (let tries = 0; tries < 24; tries++) {
        const angle = FRONT + rng.range(0.8, 2.2) * (rng.chance(0.5) ? 1 : -1);
        const d = r * (0.85 + tries * 0.02);
        const at = { x: x + Math.cos(angle) * d, z: z + Math.sin(angle) * d };
        if (!this.fits(at, size + 0.45)) continue;
        const turn = id === 'lamp' ? FRONT + rng.range(-0.6, 0.6) : rng.next() * TURN;
        props.push({ ...at, id, kind, turn, r: size });
        this.taken.add({ ...at, r: size + 0.45 });
        break;
      }
    }
    return true;
  }
  private fits({ x, z }: Vec2, size: number): boolean {
    const isInHill = this.raised.some(({ foot }) =>
      foot.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + size * 0.7),
    );
    return (
      !isInHill &&
      this.ground.isFree(x, z, size * 1.05) &&
      !this.taken.around({ x, z }, size * SITE.gap).length
    );
  }
  /** The first vein of a dig is the largest. */
  private size(k = this.ground.rng.next() * 0.7): number {
    return VEIN.size[0] + (VEIN.size[1] - VEIN.size[0]) * k;
  }

  /** The plan of a place, when no other site is too close. */
  private planAt(at: Vec2): SitePlan | null {
    const plan = this.ground.planOf(this.ground.regionAt(at.x, at.z), at);
    return plan && this.sites.every((site) => distance(site, at) > plan.apart) ? plan : null;
  }
  /** What this region has too little of. With as much of both, the one that is further away. */
  private kindFor({ holds }: SitePlan, at: Vec2): RockKind {
    const region = this.ground.regionAt(at.x, at.z);
    let best: RockKind = 'stone';
    let least = Infinity;
    for (const [kind, share] of Object.entries(holds) as [RockKind, number][]) {
      const same = this.sites.filter((site) => site.kind === kind).map((site) => distance(site, at));
      const near = Math.min(SITE.spread, ...same) / SITE.spread;
      const score = ((this.counts.get(`${region}:${kind}`) ?? 0) + 1 - near) / share;
      if (score >= least) continue;
      least = score;
      best = kind;
    }
    return best;
  }
}

/** So many paces out of a face. `turn` 0 looks towards +z. */
const ahead = ({ x, z, turn }: Face, d: number): Vec2 => ({
  x: x + Math.sin(turn) * d,
  z: z + Math.cos(turn) * d,
});
/** Where a vein stands against a hill, in a direction from its middle. */
function footOf({ x, z, foot }: Hill, angle: number, size: number): Vec2 {
  const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
  let d = 0;
  const isInside = () => foot.some((c) => Math.hypot(x + dx * d - c.x, z + dz * d - c.z) < c.r + size * 0.8);
  while (isInside()) d += 0.2;
  return { x: x + dx * d, z: z + dz * d };
}
