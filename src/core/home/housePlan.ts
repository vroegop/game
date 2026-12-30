import { CELL, pieceInfo, roleOf, type PieceId } from '../data';
import { distance, type Vec2 } from '../math';
import { inRoom, snap, type Placed, type Spot } from '../rules/grid';
import type { HomeSim } from './home';

/** The plan as it is saved. */
export type PlanState = Vec2 & { turn: number };

/** The house as seen from its middle, with the doorway in front. The order is the order of building. */
const PARTS: readonly [id: 'wall' | 'door', x: number, z: number][] = [
  ['wall', -1, -2],
  ['wall', 1, -2],
  ['wall', -2, -1],
  ['wall', 2, -1],
  ['wall', -2, 1],
  ['wall', 2, 1],
  ['wall', 1, 2],
  ['door', -1, 2],
];
const SQUARES = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
] as const;
/** Half the length of a side. */
const HALF = CELL;
/** From this close to the walls the player builds on. */
const REACH = 2.2;
/** Seconds between two parts, and until the wood lands. */
const EVERY = 0.36;
const FLIGHT = 0.3;
/** How far from the middle of a camp to look for open ground. */
const SEARCH = 12;
/** The first place that the game offers leaves room to walk around the fire. */
const FROM_FIRE = 5;

/** Turns with the house, a quarter at a time. */
function turned(x: number, z: number, turn: number): [number, number] {
  for (let i = turn % 4; i > 0; i--) [x, z] = [z, -x];
  return [x, z];
}
/** Every wall and the doorway of a planned house. */
export const partsOf = (at: PlanState): Placed[] =>
  PARTS.map(([id, px, pz]) => {
    const [x, z] = turned(px, pz, at.turn);
    return { id, ...snap('edge', at.x + x, at.z + z, x % 2 ? 0 : 1) };
  });
const squaresOf = (at: Vec2): Vec2[] => SQUARES.map(([x, z]) => ({ x: at.x + x, z: at.z + z }));

/**
 * A house that the player gave a place, and that stands as soon as there is wood for it. What was built
 * are ordinary walls and a doorway, so all that has to be remembered is where the house comes.
 */
export class HousePlan {
  at: Spot | null = null;
  private readonly home: HomeSim;
  private wait = 0;
  private cache: { key: string; left: Placed[] } | null = null;

  constructor(home: HomeSim, state: PlanState | null) {
    this.home = home;
    if (state) this.at = snap('plan', state.x, state.z, state.turn);
  }
  save(): PlanState | null {
    return this.at && { x: this.at.x, z: this.at.z, turn: this.at.turn };
  }

  /** The parts that still have to be built. */
  get left(): readonly Placed[] {
    const { at } = this;
    if (!at) return [];
    const key = `${at.key},${at.turn},${this.home.pieces.version}`;
    if (this.cache?.key !== key)
      this.cache = { key, left: partsOf(at).filter((part) => !this.home.pieces.at(part.key)) };
    return this.cache.left;
  }
  get woodLeft(): number {
    return this.left.reduce((sum, { id }) => sum + pieceInfo(id).cost.wood!, 0);
  }
  /** Whether someone stands close enough to build on. */
  isNear(p: Vec2): boolean {
    const { at } = this;
    return !!at && Math.max(Math.abs(p.x - at.x), Math.abs(p.z - at.z)) < HALF + REACH;
  }

  place(at: Spot): void {
    this.at = at;
    this.wait = EVERY;
    this.home.events.emit('housePlanned', { at });
  }
  /** What was built already stays. */
  remove(): void {
    this.at = null;
  }

  /** Why a house cannot come here, or an empty string. */
  problemWith(at: Spot): string {
    const { home } = this;
    const { pieces, camps } = home;
    if (squaresOf(at).some((square) => pieces.rooms.some((room) => inRoom(room, square))))
      return 'A house stands here';
    for (const part of partsOf(at)) {
      const same = pieces.at(part.key);
      // Two houses can share a wall.
      if (same && (roleOf(same.id) === part.id || roleOf(same.id) === 'door')) continue;
      const problem = same ? 'Already built here' : camps.problemWith('wall', part, null);
      if (problem) return problem;
      const onSite = home.problemOnSite('wall', part);
      if (onSite) return onSite;
    }
    for (const { x, z } of squaresOf(at)) {
      const square = snap('floor', x, z, 0);
      const problem = pieces.at(square.key) ? '' : home.problemOnSite('floor', square);
      if (problem) return problem;
    }
    return '';
  }
  /** The nearest open ground for a house, with room to walk in. Null when everything is taken. */
  findSpot(near: Vec2): Spot | null {
    const { camps } = this.home;
    const camp = camps.nearest(near);
    const places: { at: Spot; score: number }[] = [];
    for (let x = -SEARCH; x <= SEARCH; x += CELL)
      for (let z = -SEARCH; z <= SEARCH; z += CELL) {
        if (Math.hypot(x, z) < FROM_FIRE) continue;
        for (let turn = 0; turn < 4; turn++) {
          const at = snap('plan', camp.x + x, camp.z + z, turn);
          // The camera sees the first two sides, and a doorway looks best there.
          const score = distance(at, near) + distance(at, camp) / 2 + (turn < 2 ? 0 : 3);
          places.push({ at, score });
        }
      }
    places.sort((a, b) => a.score - b.score);
    return places.find(({ at }) => !this.problemWith(at) && this.canEnter(at))?.at ?? null;
  }
  private canEnter(at: Spot): boolean {
    const [x, z] = turned(-1, HALF + CELL / 2, at.turn);
    return !this.home.problemOnSite('floor', snap('floor', at.x + x, at.z + z, 0));
  }

  /** Why something else cannot be built on the place of this house, or an empty string. */
  keepsFree(id: PieceId, at: Spot): string {
    const { kind } = pieceInfo(id);
    if (!this.at || kind === 'floor') return '';
    if (kind === 'edge') {
      const part = this.left.find(({ key }) => key === at.key);
      if (!part || roleOf(id) === part.id || (part.id === 'wall' && roleOf(id) === 'door')) return '';
      return part.id === 'door' ? 'The doorway comes here' : 'A wall comes here';
    }
    const { x, z } = this.at;
    const inside = Math.max(Math.abs(at.x - x), Math.abs(at.z - z)) < HALF + 1;
    return inside && (kind === 'seed' || id === 'campfire') ? 'Your house comes here' : '';
  }

  /** While the player stands close by, wood flies over and becomes the next part. */
  update(dt: number): void {
    const { home, left } = this;
    if (!this.at) return;
    if (!left.length) return this.remove();
    this.wait -= dt;
    if (this.wait > 0 || !home.playing || home.builder.active || !this.isNear(home.hero.position)) return;
    const next = left.find((part) => !home.problemWith(part.id, part));
    if (!next || !home.player.stock.has(pieceInfo(next.id).cost)) return;
    this.wait = EVERY;
    for (let i = 0; i < pieceInfo(next.id).cost.wood!; i++) home.toss('wood', next, 0.9, 1.8, i * 0.06);
    home.after(FLIGHT, () => {
      // The player may have moved the plan in the meantime.
      if (this.left.some(({ key }) => key === next.key)) home.build(next.id, next);
    });
  }
}
