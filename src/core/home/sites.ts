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
/** A place to mine: one large vein at the foot of a hill or in a patch of bare earth. Its middle is there. */
export interface Site extends Vec2 {
  kind: RockKind;
  /** How far everything that belongs to it reaches. */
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
/** The camera looks from the south-east, so what is on that side of a hill is in view. */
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
    return this.found(kind, at, this.size());
  }
  /** A site at a place that was chosen by hand. */
  byHand(kind: RockKind, [x, z]: readonly [x: number, z: number]): void {
    this.found(kind, { x, z }, this.size(), null, false);
  }
  /** A stone that breaks at once. */
  loose(kind: RockKind, x: number, z: number, size: number): void {
    this.rocks.push({ x, z, kind, size, turn: this.ground.rng.next() * TURN, loads: 1 });
    this.taken.add({ x, z, r: size });
  }

  private atHill(kind: RockKind, hill: Hill): boolean {
    const { rng } = this.ground;
    const adit = kind !== 'stone' && rng.chance(SITE.adits) ? this.wayIn(hill) : null;
    // Nothing may stand in front of it.
    const way = adit && { ...ahead(adit, 1.5), r: 1.3 };
    const size = this.size();
    // From the front of the hill to both sides.
    const start = FRONT + rng.range(-0.4, 0.4);
    for (let i = 0; i < 24; i++) {
      const at = footOf(hill, start + Math.ceil(i / 2) * 0.16 * (i % 2 ? 1 : -1), size);
      if (way && distance(way, at) < way.r + size) continue;
      if (this.found(kind, at, size, adit)) return true;
    }
    return false;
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
    size: number,
    adit: Face | null = null,
    isChecked = true,
  ): boolean {
    const { rng, regionAt } = this.ground;
    if (isChecked && !this.fits({ x, z }, size)) return false;
    const foot = size * 1.05;
    const r = foot + SITE.strewn[1];
    this.rocks.push({ x, z, kind, size, turn: rng.next() * TURN, loads: VEIN.large.loads });
    this.taken.add({ x, z, r: size });
    const earth: Round[] = [{ x, z, r: foot + 0.7 }];
    // Most of it was dug on the side where one can stand.
    for (const side of [-0.9, 0.1, 1]) {
      const angle = FRONT + side + rng.range(-0.2, 0.2);
      const d = foot * rng.range(0.5, 0.8);
      earth.push({
        x: x + Math.cos(angle) * d,
        z: z + Math.sin(angle) * d,
        r: foot * rng.range(0.65, 0.95) + 0.5,
      });
    }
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
      const d = foot + rng.range(...SITE.strewn);
      const at = { x: x + Math.cos(angle) * d, z: z + Math.sin(angle) * d };
      const small = rng.range(...SITE.small);
      if (!this.fits(at, small)) continue;
      this.loose(kind, at.x, at.z, small);
      left -= 1;
    }
    const left = rng.shuffle<PropId>(['barrow', 'keg', 'heap']).slice(0, rng.int(...SITE.props));
    for (const id of ['lamp', ...left] as const) {
      const room = SITE.propSize[id];
      // On the side that the vein does not hide, as close to it as there is room.
      for (let tries = 0; tries < 24; tries++) {
        const angle = FRONT + rng.range(0.8, 2.2) * (rng.chance(0.5) ? 1 : -1);
        const d = foot + room + 0.35 + tries * 0.06;
        const at = { x: x + Math.cos(angle) * d, z: z + Math.sin(angle) * d };
        if (!this.fits(at, room + 0.3)) continue;
        const turn = id === 'lamp' ? FRONT + rng.range(-0.6, 0.6) : rng.next() * TURN;
        props.push({ ...at, id, kind, turn, r: room });
        this.taken.add({ ...at, r: room + 0.45 });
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
  private size(): number {
    return this.ground.rng.range(...VEIN.large.size);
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
  const isInside = () => foot.some((c) => Math.hypot(x + dx * d - c.x, z + dz * d - c.z) < c.r + size * 0.75);
  while (isInside()) d += 0.2;
  return { x: x + dx * d, z: z + dz * d };
}
