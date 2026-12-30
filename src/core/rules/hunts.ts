import {
  BEST_RANK,
  CAPTAIN_IDS,
  PART_IDS,
  PARTS,
  type BoostId,
  type CaptainId,
  type PartId,
  type Rank,
} from '../data';
import type { Stock } from './stock';

export interface HuntState {
  /** The captain that comes first on a trip. */
  prey: CaptainId;
  /** How often each captain was beaten, and how strong the strongest was. */
  beaten: Partial<Record<CaptainId, { n: number; rank: Rank }>>;
}
export const newHunts = (): HuntState => ({ prey: 'grumm', beaten: {} });

/** What the player knows about the captains of the Wildlands, and what they take along to fight them. */
export class Hunts {
  prey: CaptainId;
  readonly beaten: HuntState['beaten'];
  /** Parts for the next trip. They are paid when it starts. */
  readonly packed = new Set<PartId>();

  constructor(from: HuntState = newHunts()) {
    this.prey = from.prey;
    this.beaten = structured(from.beaten);
  }
  save(): HuntState {
    return { prey: this.prey, beaten: structured(this.beaten) };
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
