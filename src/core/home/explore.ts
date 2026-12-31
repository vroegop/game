import {
  FIND_REACH,
  LANDMARK_IDS,
  QUEST_IDS,
  questInfo,
  isWholeIsle,
  WAYSTONE,
  WAYSTONE_IDS,
  waystoneAt,
  WORLD,
  type WaystoneId,
  type LandmarkId,
  type RegionId,
} from '../data';
import { distance, type Vec2 } from '../math';
import type { HomeSim } from './home';
import { LANDMARK_SPOTS, regionAt } from './layout';
import { isletAt, outerAt } from './sea';

/** The map clears up in squares of this many paces. */
const CELL = WORLD.cell;
/** Squares along each side of the map. */
export const CHART_CELLS = WORLD.size / CELL;
/** How far the player sees. */
const SIGHT = 23;
/** On the water nothing stands in the way. */
const SIGHT_AT_SEA = 44;
/** A region says its name again after this many seconds elsewhere. */
const NAME_AGAIN = 90;

export interface ExploreState {
  /** The squares of the map that were seen, row by row, four in every hexadecimal digit. */
  seen: string;
  found: LandmarkId[];
  stones: WaystoneId[];
  regions: RegionId[];
}
export const newExploration = (): ExploreState => ({ seen: '', found: [], stones: [], regions: [] });

/** What the player has seen of the world. */
export class Explorer {
  readonly seen = new Uint8Array(CHART_CELLS ** 2);
  readonly found: LandmarkId[];
  readonly stones: WaystoneId[];
  readonly regions: RegionId[];
  /** Goes up when more of the map is clear. */
  version = 0;
  region: RegionId = 'vale';
  private last = -1;
  private elsewhere = 0;
  private next: RegionId = 'vale';
  private readonly home: HomeSim;

  constructor(home: HomeSim, state: ExploreState) {
    this.home = home;
    this.found = [...state.found];
    this.stones = [...state.stones];
    this.regions = [...state.regions];
    for (let i = 0; i < this.seen.length; i++)
      this.seen[i] = (parseInt(state.seen[i >> 2] ?? '0', 16) >> (i & 3)) & 1;
    this.look(home.hero.position);
  }
  save(): ExploreState {
    let seen = '';
    for (let i = 0; i < this.seen.length; i += 4) {
      let digit = 0;
      for (let bit = 0; bit < 4; bit++) digit |= (this.seen[i + bit] ?? 0) << bit;
      seen += digit.toString(16);
    }
    return { seen, found: [...this.found], stones: [...this.stones], regions: [...this.regions] };
  }

  /** Landmarks that are still out there, the closest first. */
  get missing(): LandmarkId[] {
    const { position } = this.home.hero;
    return LANDMARK_IDS.filter((id) => !this.found.includes(id)).sort(
      (a, b) => distance(LANDMARK_SPOTS[a], position) - distance(LANDMARK_SPOTS[b], position),
    );
  }

  /** Old stones on this island that nobody woke yet, the closest first. */
  get asleep(): WaystoneId[] {
    const { position } = this.home.hero;
    const here = outerAt(position);
    const away = (id: WaystoneId) => distance(waystoneAt(id), position);
    return WAYSTONE_IDS.filter((id) => !this.stones.includes(id) && outerAt(waystoneAt(id)) === here).sort(
      (a, b) => away(a) - away(b),
    );
  }

  step(dt: number): void {
    const { position } = this.home.hero;
    const { aboard } = this.home.boat;
    this.look(position, aboard ? SIGHT_AT_SEA : SIGHT);
    if (aboard || isletAt(position)) return;
    this.find(position);
    this.findStone(position);
    this.name(regionAt(position.x, position.z), dt);
  }

  /** Whether the player has seen this place. */
  knows({ x, z }: Vec2): boolean {
    const [a, b] = [Math.floor((x - WORLD.x) / CELL), Math.floor((z - WORLD.z) / CELL)];
    return this.seen[b * CHART_CELLS + a] === 1;
  }
  private look({ x, z }: Vec2, sight = SIGHT): void {
    const [a, b] = [Math.floor((x - WORLD.x) / CELL), Math.floor((z - WORLD.z) / CELL)];
    const here = b * CHART_CELLS + a;
    if (here === this.last) return;
    this.last = here;
    const n = Math.ceil(sight / CELL);
    for (let j = Math.max(0, b - n); j <= Math.min(CHART_CELLS - 1, b + n); j++)
      for (let i = Math.max(0, a - n); i <= Math.min(CHART_CELLS - 1, a + n); i++) {
        if (Math.hypot(i - a, j - b) * CELL > sight || this.seen[j * CHART_CELLS + i]) continue;
        this.seen[j * CHART_CELLS + i] = 1;
        this.version += 1;
      }
  }
  /** Clears a round part of the map, wherever the player is. */
  reveal({ x, z }: Vec2, radius: number): void {
    this.revealWhere((u, v) => Math.hypot(u - x, v - z) <= radius);
  }
  revealWhere(isPart: (x: number, z: number) => boolean): void {
    for (let i = 0; i < this.seen.length; i++) {
      const u = WORLD.x + ((i % CHART_CELLS) + 0.5) * CELL;
      const v = WORLD.z + (Math.floor(i / CHART_CELLS) + 0.5) * CELL;
      if (this.seen[i] || !isPart(u, v)) continue;
      this.seen[i] = 1;
      this.version += 1;
    }
  }
  private find(at: Vec2): void {
    const id = LANDMARK_IDS.find((l) => distance(LANDMARK_SPOTS[l], at) < FIND_REACH);
    if (!id || this.found.includes(id)) return;
    this.found.push(id);
    const { player, events } = this.home;
    events.emit('landmarkFound', { id, found: this.found.length });
    player.reach('landmark', this.found.length);
    player.reach(`found:${id}`);
    // Whoever was looking for landmarks goes on with the one they found.
    const { quests } = player;
    const repair = QUEST_IDS.find((q) => questInfo(q).deed === `mend:${id}`);
    if (repair && quests.pinned === 'landmarks') player.pin(repair);
  }
  /** Its light shows the land around it. */
  private findStone(at: Vec2): void {
    const id = WAYSTONE_IDS.find((w) => distance(waystoneAt(w), at) < FIND_REACH);
    if (!id || this.stones.includes(id)) return;
    this.stones.push(id);
    const { player, events } = this.home;
    this.reveal(waystoneAt(id), WAYSTONE.shows);
    player.stock.addGems(WAYSTONE.gems);
    events.emit('waystoneFound', { id, found: this.stones.length });
    player.reach('waystone', this.stones.length);
  }
  /** Says where the player is after a few steps in another region. */
  private name(here: RegionId, dt: number): void {
    this.elsewhere += dt;
    if (here !== this.next) {
      this.next = here;
      this.elsewhere = Math.min(this.elsewhere, NAME_AGAIN) - 1.2;
      return;
    }
    if (here === this.region || this.elsewhere < 0) return;
    const isNew = !this.regions.includes(here);
    if (!isNew && this.elsewhere < NAME_AGAIN - 1.2) {
      this.region = here;
      return;
    }
    this.region = here;
    this.elsewhere = 0;
    if (isNew) this.regions.push(here);
    // The first step on a far island has a message of its own.
    if (isWholeIsle(here)) return;
    this.home.events.emit('regionEntered', { region: here, isNew });
  }
}
