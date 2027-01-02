import {
  ALL_STARS,
  BOOK_PAGE_IDS,
  BOOK_STAGES,
  bookPage,
  CAPE_STARS,
  ENTRY_IDS,
  entriesOf,
  SKILL_IDS,
  STAR_GEMS,
  stageSize,
  type BookPageId,
  type EntryId,
  type SkillId,
  type StarPrize,
} from '../data';
import type { Mastery } from './mastery';

export interface BookState {
  /** What the player found, in the order in which they did. */
  found: EntryId[];
  /** Prizes that were picked up. */
  taken: PrizeId[];
  /** Pages that were full once, and the quarters of the book. New things in the game never take them away. */
  full: BookPageId[];
  stage: number;
}
export const newBook = (): BookState => ({ found: [], taken: [], full: [], stage: 0 });

/** Gems that wait until the player picks them up: for stars, for a full page and for a part of the whole book. */
export type PrizeId = `${SkillId}:${StarPrize}` | `page:${BookPageId}` | `book:${number}`;
const STAR_PRIZES = [CAPE_STARS, ALL_STARS] as const;
export const PRIZE_IDS: readonly PrizeId[] = [
  ...BOOK_PAGE_IDS.map((id) => `page:${id}` as const),
  ...BOOK_STAGES.map((_, i) => `book:${i}` as const),
  ...SKILL_IDS.flatMap((id) => STAR_PRIZES.map((stars) => `${id}:${stars}` as const)),
];
export function prizeGems(id: PrizeId): number {
  const [what, which] = id.split(':') as [string, string];
  if (what === 'page') return bookPage(which as BookPageId).gems;
  if (what === 'book') return BOOK_STAGES[Number(which)]!.gems;
  return STAR_GEMS[Number(which) as StarPrize];
}

/** The collection book of the player, and the prizes for it and for mastery. */
export class Book {
  /** What was found since the player last looked at its page. */
  readonly fresh = new Set<EntryId>();
  private readonly found: Set<EntryId>;
  private readonly taken: Set<PrizeId>;
  private readonly mastery: Mastery;
  private readonly full: Set<BookPageId>;
  private best: number;

  constructor(from: BookState, mastery: Mastery) {
    this.found = new Set(from.found);
    this.taken = new Set(from.taken);
    this.mastery = mastery;
    this.full = new Set(from.full);
    this.best = from.stage;
    this.note();
  }
  save(): BookState {
    return {
      found: [...this.found],
      taken: [...this.taken],
      full: [...this.full],
      stage: this.best,
    };
  }
  private note(): void {
    for (const page of BOOK_PAGE_IDS)
      if (entriesOf(page).every((id) => this.found.has(id))) this.full.add(page);
    const { total } = this;
    this.best = Math.max(this.best, BOOK_STAGES.filter((_, i) => total >= stageSize(i)).length);
  }

  has(id: EntryId): boolean {
    return this.found.has(id);
  }
  get total(): number {
    return ENTRY_IDS.filter((id) => this.found.has(id)).length;
  }
  countOn(page: BookPageId): number {
    return entriesOf(page).filter((id) => this.found.has(id)).length;
  }
  isFull(page: BookPageId): boolean {
    return this.full.has(page);
  }
  get fullPages(): BookPageId[] {
    return BOOK_PAGE_IDS.filter((id) => this.isFull(id));
  }
  /** The page that is closest to full, and the first thing that it misses. */
  get next(): { page: BookPageId; entry: EntryId; left: number } | null {
    const part = (page: BookPageId) => this.countOn(page) / entriesOf(page).length;
    const [page] = BOOK_PAGE_IDS.filter((id) => !this.isFull(id)).sort((a, b) => part(b) - part(a));
    if (!page) return null;
    const missing = entriesOf(page).filter((id) => !this.found.has(id));
    return { page, entry: missing[0]!, left: missing.length };
  }
  get isComplete(): boolean {
    return this.best === BOOK_STAGES.length;
  }
  /** How many parts of the whole book are full. The statue is as good as this. */
  get stage(): number {
    return this.best;
  }

  /** Writes down what is new. Returns only that. */
  add(ids: Iterable<EntryId>): EntryId[] {
    const news = [...ids].filter((id) => !this.found.has(id));
    for (const id of news) this.found.add(id);
    if (news.length) this.note();
    return news;
  }
  /** The player looked at a page. */
  looked(page: BookPageId): void {
    for (const id of entriesOf(page)) this.fresh.delete(id);
  }

  /** Whether a prize was earned, picked up or not. */
  isEarned(id: PrizeId): boolean {
    const [what, which] = id.split(':') as [string, string];
    if (what === 'page') return this.isFull(which as BookPageId);
    if (what === 'book') return this.stage > Number(which);
    return this.mastery.stars(what as SkillId) >= Number(which);
  }
  isTaken(id: PrizeId): boolean {
    return this.taken.has(id);
  }
  waits(id: PrizeId): boolean {
    return !this.taken.has(id) && this.isEarned(id);
  }
  get waiting(): PrizeId[] {
    return PRIZE_IDS.filter((id) => this.waits(id));
  }
  /** Returns the gems, or 0 when there is nothing to pick up. */
  take(id: PrizeId): number {
    if (!this.waits(id)) return 0;
    this.taken.add(id);
    return prizeGems(id);
  }
}
