import {
  BEST_DEEDS,
  CALM_UNTIL,
  CHAPTERS,
  QUEST_IDS,
  QUEST_PATH,
  questInfo,
  type DeedId,
  type QuestIcon,
  type QuestId,
} from '../data';

/** How many next steps the list names. */
const SUGGESTED = 3;

export interface QuestState {
  counts: Partial<Record<DeedId, number>>;
  done: QuestId[];
  pinned: QuestId;
  /** The player knows the game, and chooses from everything instead of one chapter at a time. */
  free?: boolean;
}
export const newQuests = (): QuestState => ({ counts: {}, done: [], pinned: 'flint' });

export interface Quest {
  id: QuestId;
  icon: QuestIcon;
  text: string;
  hint: string;
  /** How far the player is, and how far they have to get. */
  count: number;
  of: number;
  gems: number;
  gives: string;
}

/**
 * What there is to do. After the first day several quests are open at the same time, and one of
 * them is pinned: that one shows on the screen. Deeds always count, so nothing has to be done twice.
 */
export class Quests {
  pinned: QuestId;
  free: boolean;
  private readonly counts: Partial<Record<DeedId, number>>;
  private readonly finished: Set<QuestId>;
  /** Quests where a helper is at work, and the player has nothing to do. */
  private readonly waiting = new Set<QuestId>();

  constructor(from: QuestState = newQuests()) {
    this.counts = { ...from.counts };
    this.finished = new Set(from.done);
    this.pinned = from.pinned;
    this.free = from.free ?? false;
    if (!this.isOpen(this.pinned)) this.pinNext();
  }
  save(): QuestState {
    return { counts: { ...this.counts }, done: [...this.finished], pinned: this.pinned, free: this.free };
  }

  /** Highest wave beaten. */
  get best(): number {
    return this.counts.wave ?? 0;
  }
  get current(): Quest {
    return this.quest(this.pinned);
  }
  /** On the first day there is one thing to do at a time. */
  get firstDay(): boolean {
    return !this.isDone('sleep');
  }
  /** Until the first copper tool the game always shows the way. */
  get learning(): boolean {
    return !this.isDone('forge');
  }
  /** The chapter that the player is in, counted from 0. Null when all quests are open to choose from. */
  get chapter(): number | null {
    if (this.free) return null;
    const now = CHAPTERS.findIndex(({ quests }) => !quests.every((id) => this.isDone(id)));
    return now < 0 ? null : now;
  }
  /** Whether the player got as far as this chapter. */
  inChapter(n: number): boolean {
    return (this.chapter ?? Infinity) >= n;
  }
  /** News that can wait does so until the first neighbour lives here. */
  get calm(): boolean {
    return this.learning || !this.inChapter(CALM_UNTIL);
  }
  /** During a chapter: what the player may follow instead, two quests at most. */
  get offered(): QuestId[] {
    if (this.chapter === null) return [];
    const { quests, aside } = CHAPTERS[this.chapter]!;
    const choices = [quests, ...aside].map((ids) =>
      ids.find((id) => this.isOpen(id) && id !== this.pinned && !this.waiting.has(id)),
    );
    return [...new Set(choices.filter((id) => id !== undefined))].slice(0, 2);
  }
  /** Good next steps when everything is open: what comes first on the path, without the quest that is followed. */
  get suggested(): QuestId[] {
    const isNext = (id: QuestId) => this.isOpen(id) && id !== this.pinned && !this.waiting.has(id);
    return QUEST_PATH.filter(isNext).slice(0, SUGGESTED);
  }
  /** Whether a helper is at work for it. */
  isWaiting(id: QuestId): boolean {
    return this.waiting.has(id) && this.isOpen(id);
  }
  quest(id: QuestId): Quest {
    const { icon, text, hint, deed, of = 1, gems = 0, gives = '' } = questInfo(id);
    const goal = id === 'beyond' ? this.best + 1 : of;
    return {
      id,
      icon,
      text: id === 'beyond' ? `Beat wave ${goal}` : text,
      hint,
      count: Math.min(this.counts[deed] ?? 0, goal),
      of: goal,
      gems,
      gives,
    };
  }

  /** Whether the player ever did something. */
  did(deed: DeedId): boolean {
    return !!this.counts[deed];
  }
  /** How often the player did something. */
  times(deed: DeedId): number {
    return this.counts[deed] ?? 0;
  }
  isDone(id: QuestId): boolean {
    return this.finished.has(id);
  }
  isOpen(id: QuestId): boolean {
    const { after, needs } = questInfo(id);
    return !this.isDone(id) && (!after || this.isDone(after)) && (!needs || !!this.counts[needs]);
  }
  /** Whether the player got as far as this quest. */
  reached(id: QuestId): boolean {
    return this.isDone(id) || this.isOpen(id);
  }
  /** What is done, in the order in which it was. */
  get done(): readonly QuestId[] {
    return [...this.finished];
  }
  get open(): QuestId[] {
    return QUEST_IDS.filter((id) => this.isOpen(id));
  }
  /** Open quests with nothing left to do. */
  get ready(): QuestId[] {
    return this.open.filter((id) => {
      const { count, of } = this.quest(id);
      return count >= of;
    });
  }

  /** The player did something. For waves, helpers and furniture `n` is how many there are now. */
  hit(deed: DeedId, n = 1): void {
    const before = this.counts[deed] ?? 0;
    this.counts[deed] = BEST_DEEDS.includes(deed) ? Math.max(before, n) : before + n;
  }
  pin(id: QuestId): void {
    if (this.isOpen(id)) this.pinned = id;
  }
  /** Someone else works on it for a while, so another quest takes its place. */
  wait(id: QuestId): void {
    this.waiting.add(id);
    if (id === this.pinned) this.pinNext();
  }
  goOn(id: QuestId): void {
    this.waiting.delete(id);
  }
  /** Closes a quest. When it was the pinned one, the next one takes its place. */
  finish(id: QuestId): void {
    this.finished.add(id);
    if (id === this.pinned) this.pinNext();
  }
  /** Progression first, and then whatever else is open. */
  private pinNext(): void {
    const isNext = (id: QuestId) => this.isOpen(id) && !this.waiting.has(id);
    this.pinned = QUEST_PATH.find(isNext) ?? this.open.find(isNext) ?? this.open[0] ?? 'beyond';
  }
}
