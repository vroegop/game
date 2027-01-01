import {
  ISLES,
  LANDMARKS,
  QUICK_MOVE,
  VILLAGE,
  quickMovePrice,
  regionInfo,
  WAYSTONES,
  waystoneAt,
  type BoatId,
  type LandmarkId,
  type OuterId,
  type RegionId,
  type WaystoneId,
} from '../data';
import { distance, type Vec2 } from '../math';
import type { HomeSim } from './home';
import { CAMP } from './island';
import { isleFire, LANDMARK_SPOTS, regionAt } from './layout';
import { isletAt, isOnDock, outerAt } from './sea';
import { VILLAGE_GATE } from './villageLayout';

export interface QuickMovesState {
  /** Moves that still make the next one more expensive. */
  moves: number;
  /** Seconds until that is one less. */
  left: number;
}
export const newQuickMoves = (): QuickMovesState => ({ moves: 0, left: 0 });

/** Somewhere to move to. */
export type Destination = Vec2 & { key: string; name: string } & (
    | { type: 'home' | 'shore' }
    | { type: 'landmark'; id: LandmarkId }
    | { type: 'waystone'; id: WaystoneId }
    | { type: 'village' }
    | { type: 'boat'; id: BoatId }
  );

/** How far from the middle of a place the hero arrives, and looks for room around that. */
const BESIDE = 1.7;
const ROOM = 6;
/** Whoever is this close is there already. */
const THERE = 7;

/** One is simply home. Of more, each says where it is, and has a number when two share a region. */
function nameOfHome(regions: readonly RegionId[], i: number): string {
  if (regions.length < 2) return 'Home';
  const region = regions[i]!;
  const name = `Home, ${regionInfo(region).name.replace(/^The /, '')}`;
  const same = regions.filter((other) => other === region).length > 1;
  return same ? `${name} ${regions.slice(0, i + 1).filter((other) => other === region).length}` : name;
}

/**
 * Quick moves to home and to every place that the player found, on the island where they are. The sea is for
 * boats: nothing here crosses it, so a full hold stays the way to bring goods home.
 */
export class QuickMoves {
  private moves: number;
  private left: number;
  private readonly home: HomeSim;

  constructor(home: HomeSim, { moves, left }: QuickMovesState) {
    this.home = home;
    this.moves = moves;
    this.left = left;
  }
  save(): QuickMovesState {
    return { moves: this.moves, left: this.left };
  }

  /** Gems for the next one. */
  get price(): number {
    return quickMovePrice(this.moves);
  }
  /** Seconds until it gets cheaper, or null when it costs the least. */
  get cheaperIn(): number | null {
    return this.moves ? this.left : null;
  }
  /** Also for the time that the game was closed. */
  pass(seconds: number): void {
    if (!this.moves) return;
    this.left -= seconds;
    while (this.moves && this.left <= 0) {
      this.moves -= 1;
      this.left += QUICK_MOVE.cools;
      this.home.events.emit('changed', undefined);
    }
    if (!this.moves) this.left = 0;
  }

  /** Everywhere the player can go on this island, home first. */
  get list(): Destination[] {
    const { hero, pieces, camps, explorer, plants, boat, village } = this.home;
    const here: OuterId | null = outerAt(hero.position);
    if (boat.aboard || isletAt(hero.position)) return [];
    const list: Destination[] = [];
    const beds = pieces.ownBeds.filter((bed) => outerAt(bed) === here);
    const regions = beds.map((bed) => regionAt(bed.x, bed.z));
    for (const [i, bed] of beds.entries()) {
      // Beside the fire, because a house can be too full to arrive in.
      const { x, z } = camps.of(bed) ?? bed;
      list.push({ type: 'home', key: `home:${bed.key}`, name: nameOfHome(regions, i), x, z });
    }
    if (!here && !beds.length)
      list.push({ type: 'home', key: 'home', name: 'Your camp', x: CAMP.x, z: CAMP.z });
    if (!here && village.known)
      list.push({ type: 'village', key: 'village', name: VILLAGE.name, ...VILLAGE_GATE });
    if (!here)
      for (const id of explorer.found)
        list.push({
          type: 'landmark',
          id,
          key: id,
          name: LANDMARKS[id].name,
          ...at(LANDMARK_SPOTS[id].fire),
        });
    else if (here in ISLES && plants.outer[here].known) {
      const fire = isleFire(here as keyof typeof ISLES);
      list.push({ type: 'shore', key: 'shore', name: 'The fire at the shore', ...fire });
    }
    for (const id of explorer.stones)
      if (outerAt(waystoneAt(id)) === here)
        list.push({ type: 'waystone', id, key: id, name: WAYSTONES[id].name, ...waystoneAt(id) });
    const { id } = boat;
    if (id && boat.shore === (here ?? 'home'))
      list.push({
        type: 'boat',
        id,
        key: 'boat',
        name: `Your ${boat.info.name.toLowerCase()}`,
        ...at(boat.body.position),
      });
    return list;
  }
  isThere(to: Vec2): boolean {
    return distance(to, this.home.hero.position) < THERE;
  }
  /** Why nobody can move from here, or an empty string. */
  get problem(): string {
    const { boat, hero } = this.home;
    if (boat.aboard || boat.hopping) return 'Go ashore first. Quick moves are for land';
    if (this.home.catching.carried) return 'Put the hen down first';
    if (this.home.catching.busy) return 'Let go of the cow first';
    return isletAt(hero.position) ? 'Quick moves work on large islands only' : '';
  }

  /** Pays, and brings the hero there with everything they carry. Returns whether it did. */
  go(key: string): boolean {
    const { home } = this;
    const to = this.list.find((one) => one.key === key);
    if (!to || this.problem || this.isThere(to) || home.night.now || home.isPlanning) return false;
    const spot = this.arrivalAt(to);
    const { price } = this;
    if (!spot || !home.player.stock.payGems(price)) return false;
    if (!this.moves) this.left = QUICK_MOVE.cools;
    this.moves += 1;
    const from = { ...home.hero.position };
    home.arriveAt(spot, to);
    home.events.emit('movedQuickly', { from, to: spot, price });
    return true;
  }
  private arrivalAt(to: Destination): Vec2 | null {
    const { home } = this;
    if (to.type === 'boat') return home.boat.beside;
    const spot = home.ground.freeSpot({ x: to.x + BESIDE, z: to.z + BESIDE }, ROOM);
    return spot && !isOnDock(spot) ? spot : null;
  }
}
const at = ({ x, z }: Vec2): Vec2 => ({ x, z });
