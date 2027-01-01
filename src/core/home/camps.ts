import { CAMPFIRE, HOUSE_PIECES, pieceInfo, worksAs, type PieceId } from '../data';
import { distance, type Vec2 } from '../math';
import { inRoom, type Spot } from '../rules/grid';
import { FIRES } from './layout';
import { PLAYER, type Piece, type Pieces } from './pieces';

/** A campfire with everything that was built around it. */
export interface Camp extends Vec2 {
  /** How far from the fire the player can build. It grows with every item. */
  radius: number;
  items: Piece[];
  /** The player's own bed here. */
  bed: Piece | null;
  chest: Piece | null;
  /** Whether that bed is in a house. Until then, only a house can be built here. */
  open: boolean;
}

/** What a campfire has one of at most. */
const ONE_FOR_EACH = ['chest', 'furnace', 'anvil', 'loom', 'henhouse', 'sheepfold', 'cowshed'] as const;

/** Closest first, so that the ground grows from the fire outwards. Things far away do not count. */
function campAround(fire: Vec2, near: Piece[], homes: readonly Piece[]): Camp {
  const items: Piece[] = [];
  let radius: number = CAMPFIRE.radius;
  for (const p of near.sort((a, b) => distance(a, fire) - distance(b, fire))) {
    if (distance(p, fire) > radius + CAMPFIRE.joins) break;
    items.push(p);
    // A field has many beds, and they would push the camp over the whole vale.
    if (p.id !== 'field') radius += CAMPFIRE.perItem;
  }
  const own = items.filter((p) => p.id === 'bed' && p.owner === PLAYER);
  const housed = own.find((bed) => homes.includes(bed));
  return {
    x: fire.x,
    z: fire.z,
    radius,
    items,
    bed: housed ?? own[0] ?? null,
    chest: items.find((p) => worksAs(p.id, 'chest')) ?? null,
    open: !!housed,
  };
}

/** All campfires, and what may be built around them. It follows from what stands there, so it is not saved. */
export class Camps {
  private readonly pieces: Pieces;
  private known: { version: number; list: Camp[] } | null = null;

  constructor(pieces: Pieces) {
    this.pieces = pieces;
  }

  /** The fires that were always there come first. */
  get list(): readonly Camp[] {
    const { version, list } = this.pieces;
    if (this.known?.version === version) return this.known.list;
    const fires: Vec2[] = [...FIRES, ...list.filter((p) => p.id === 'campfire')];
    const near = new Map<Vec2, Piece[]>(fires.map((fire) => [fire, []]));
    for (const p of list) if (p.id !== 'campfire') near.get(closest(fires, p))!.push(p);
    const { homes } = this.pieces;
    this.known = { version, list: fires.map((fire) => campAround(fire, near.get(fire)!, homes)) };
    return this.known.list;
  }
  /** The camps where the player built something. Before that, the fire where the game starts. */
  get used(): readonly Camp[] {
    const used = this.list.filter((camp, i) => camp.items.length > 0 || i >= FIRES.length);
    return used.length ? used : this.list.slice(0, 1);
  }
  /** The camp with the nearest fire, however far away. */
  nearest(p: Vec2): Camp {
    return closest(this.list, p);
  }
  /** The camp that a place belongs to, or null in the wild. */
  at(p: Vec2): Camp | null {
    const camp = this.nearest(p);
    return distance(camp, p) <= camp.radius ? camp : null;
  }
  /** The camp that something was built at. */
  of(piece: Piece): Camp | null {
    return this.list.find((camp) => camp.items.includes(piece)) ?? null;
  }

  /** Whether a camp has as many of something as it may have. */
  isFull(camp: Camp, id: PieceId): boolean {
    const kind = ONE_FOR_EACH.find((one) => one === id);
    return !!kind && camp.items.some((p) => worksAs(p.id, kind));
  }
  /** Whether this kind of thing can be built in this place at all, trees and rocks aside. */
  allows(id: PieceId, at: Vec2): boolean {
    if (pieceInfo(id).kind === 'seed' || id === 'campfire') return true;
    const camp = this.at(at);
    return !!camp && (camp.open || HOUSE_PIECES.includes(id));
  }

  /** Why the campfires do not allow a piece here, or an empty string. */
  problemWith(id: PieceId, at: Spot, moving: Piece | null): string {
    if (moving?.key === at.key || pieceInfo(id).kind === 'seed') return '';
    if (id === 'campfire') return this.problemWithFire(at, moving);
    const camp = this.at(at);
    if (!camp) return 'Too far from a campfire';
    const others = (kind: PieceId) => camp.items.filter((p) => worksAs(p.id, kind) && p !== moving);
    if (!this.allows(id, at) && !(moving && camp.items.includes(moving)))
      return 'First a house with your bed here';
    // Older homes may have more. Those can still move around their fire.
    if (!moving || !camp.items.includes(moving))
      for (const kind of ONE_FOR_EACH)
        if (worksAs(id, kind) && others(kind).length)
          return pieceInfo(id).betterThan === kind
            ? `Place it over your old ${kind}`
            : `One ${pieceInfo(kind).name.toLowerCase()} for each campfire`;
    if (id === 'spiritlamp' && others(id).length) return 'One spirit lantern lights the whole camp';
    if (id !== 'bed' || !moving) return '';
    const hasOwn = others('bed').some((bed) => bed.owner === PLAYER);
    if (moving.owner === PLAYER) return hasOwn ? 'You already have a bed here' : '';
    return hasOwn ? '' : 'The first bed at a campfire is yours';
  }
  private problemWithFire(at: Vec2, moving: Piece | null): string {
    if (moving && this.isUsed(moving)) return 'Things were built around this fire';
    for (const camp of this.list) {
      if (moving && camp.x === moving.x && camp.z === moving.z) continue;
      if (
        distance(camp, at) < camp.radius + CAMPFIRE.apart ||
        camp.items.some((p) => distance(p, at) < distance(p, camp))
      )
        return 'Too close to another campfire';
    }
    return this.pieces.rooms.some((room) => inRoom(room, at)) ? 'A campfire burns outdoors' : '';
  }
  /** Whether anything stands around a campfire of the player. */
  isUsed(fire: Vec2): boolean {
    return this.list.some((camp) => camp.x === fire.x && camp.z === fire.z && camp.items.length > 0);
  }
}

function closest<T extends Vec2>(list: readonly T[], p: Vec2): T {
  let best = list[0]!;
  for (const one of list) if (distance(one, p) < distance(best, p)) best = one;
  return best;
}
