import {
  BEST_RANK,
  CAPTAIN_IDS,
  DUNGEON_IDS,
  DUNGEONS,
  PART_IDS,
  PARTS,
  type BoostId,
  type CaptainId,
  type DungeonId,
  type PartId,
  type Rank,
} from '../data';
import type { Stock } from './stock';

export interface HuntState {
  /** How often each captain was beaten, and how strong the strongest was. */
  beaten: Partial<Record<CaptainId, { n: number; rank: Rank }>>;
  /** How often each dungeon was beaten. */
  won: Partial<Record<DungeonId, number>>;
  /** Dungeons where the next trip can begin at the campfire, because the player sat there and has not won since. */
  camps: DungeonId[];
}
export const newHunts = (): HuntState => ({ beaten: {}, won: {}, camps: [] });

/** What the player knows about the dungeons and their captains, and what they take along. */
export class Hunts {
  readonly beaten: HuntState['beaten'];
  readonly won: HuntState['won'];
  readonly camps: Set<DungeonId>;
  /** Parts for the next trip. They are paid when it starts. */
  readonly packed = new Set<PartId>();

  constructor(from: HuntState = newHunts()) {
    this.beaten = structured(from.beaten);
    this.won = { ...from.won };
    this.camps = new Set(from.camps);
  }
  save(): HuntState {
    return { beaten: structured(this.beaten), won: { ...this.won }, camps: [...this.camps] };
  }

  isWon(id: DungeonId): boolean {
    return !!this.won[id];
  }
  get conquered(): DungeonId[] {
    return DUNGEON_IDS.filter((id) => this.won[id]);
  }
  /** The highest difficulty that the player beat, or 0. */
  get deepest(): number {
    return Math.max(0, ...this.conquered.map((id) => DUNGEONS[id].difficulty));
  }
  /** Returns whether it was the first time. */
  conquer(id: DungeonId): boolean {
    this.won[id] = (this.won[id] ?? 0) + 1;
    this.camps.delete(id);
    return this.won[id] === 1;
  }

  /** The strongest that the player beat of this captain, or 0. Their trophy looks like it. */
  rankOf(id: CaptainId): Rank | 0 {
    return this.beaten[id]?.rank ?? 0;
  }
  /** Captains that were ever beaten. */
  get known(): CaptainId[] {
    return CAPTAIN_IDS.filter((id) => this.beaten[id]);
  }
  get golden(): number {
    return CAPTAIN_IDS.filter((id) => this.rankOf(id) === BEST_RANK).length;
  }
  /** Returns whether this is a better trophy than the player had. */
  win(id: CaptainId, rank: Rank): boolean {
    const before = this.beaten[id];
    this.beaten[id] = { n: (before?.n ?? 0) + 1, rank: before && before.rank > rank ? before.rank : rank };
    return !before || rank > before.rank;
  }

  /** Takes a part along on the next trip, or leaves it at home. */
  pack(part: PartId, stock: Stock): void {
    if (this.packed.has(part)) this.packed.delete(part);
    else if (stock.count(part)) this.packed.add(part);
  }
  /** The trip starts: spends what is packed, and returns what it gives. */
  unpack(stock: Stock): BoostId[] {
    const parts = PART_IDS.filter((part) => this.packed.has(part) && stock.use(part));
    this.packed.clear();
    return parts.map((part) => PARTS[part].charm);
  }
}
const structured = (beaten: HuntState['beaten']): HuntState['beaten'] =>
  Object.fromEntries(Object.entries(beaten).map(([id, record]) => [id, { ...record }]));
