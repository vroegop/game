import {
  cardOf,
  entries,
  LATER_ON_PAGE,
  PAGE_IDS,
  PAGES,
  partOf,
  pieceInfo,
  QUICK_SIZE,
  QUICK_START,
  RARE_PIECES,
  roleOf,
  STYLE_IDS,
  type PageId,
  type PieceId,
  type StyleId,
} from '../data';
import type { Builder } from './builder';
import type { HomeSim } from './home';

/** Building one of these ends build mode, because there is something to do with it now. */
export const STATIONS: readonly PieceId[] = [
  'chest',
  'greatchest',
  'furnace',
  'greatfurnace',
  'spiritlamp',
  'anvil',
  'bed',
];

const MENU_ORDER: readonly PieceId[] = PAGE_IDS.flatMap((page) => [...PAGES[page].ids]);
/** Things that a player builds one after the other. */
const isRepeated = (id: PieceId) =>
  id !== 'campfire' && !STATIONS.includes(id) && pieceInfo(id).kind !== 'hung';
/** What was not there from the start, so that it is news when it opens. */
const isEarned = (id: PieceId) => {
  const { needs, plan, giftOf, wonFrom, caught } = pieceInfo(id);
  return !!(needs || plan || giftOf || wonFrom || caught) || RARE_PIECES.includes(id);
};

/** What the build menu shows. Walls, doorways and floors are one card each, and their style is a second choice. */
export class BuildMenu {
  /** The cards in reach of the thumb. They only change places when build mode opens. */
  quick: PieceId[] = [];
  /** The style that the next part of a house gets. */
  style: StyleId;
  /** What opened and was looked at. */
  private known: Set<PieceId> | null;
  private readonly home: HomeSim;
  private readonly builder: Builder;

  constructor(home: HomeSim, builder: Builder, known: readonly PieceId[] | null) {
    this.home = home;
    this.builder = builder;
    this.known = known && new Set(known);
    this.style = pieceInfo(home.pieces.list.findLast(({ id }) => roleOf(id))?.id ?? 'wall').style!;
  }
  save(): PieceId[] | null {
    return this.known && [...this.known];
  }

  private isOpen(id: PieceId): boolean {
    return this.builder.offers(id) && !this.home.lockOn(id);
  }

  /** Fills the quick places: what the quest asks for, what was built last, and then what a home starts with. */
  arrange(wanted: PieceId | null): void {
    // In an older home nothing is news on the first look.
    if (!this.known) {
      this.known = new Set();
      for (const card of MENU_ORDER) this.note(card);
    }
    const first = wanted && cardOf(wanted);
    const built = this.home.pieces.list.map(({ id }) => id).filter(isRepeated);
    const cards = [...(first ? [first] : []), ...built.reverse().map(cardOf), ...QUICK_START];
    const chosen = [...new Set(cards)].filter((id) => this.isOpen(id)).slice(0, QUICK_SIZE);
    // In the order of the menu, so that most things stay where the thumb expects them.
    const place = (id: PieceId) => (id === first ? -1 : MENU_ORDER.indexOf(id));
    this.quick = chosen.sort((a, b) => place(a) - place(b));
  }
  /** The piece in hand always has a quick place. A new one takes the last. */
  chosen(id: PieceId): void {
    const { style } = pieceInfo(id);
    if (style && this.isOpen(id)) this.style = style;
    const card = cardOf(id);
    if (this.quick.includes(card)) return;
    this.quick = [...this.quick.slice(0, QUICK_SIZE - 1), card];
  }

  /** What a card stands for now. The quest may ask for a certain style. */
  pieceOf(card: PieceId): PieceId {
    const role = roleOf(card);
    if (!role) return card;
    const wanted = this.home.guide.wantedPiece();
    if (wanted && wanted !== card && cardOf(wanted) === card) return wanted;
    const styled = partOf(role, this.style);
    return this.isOpen(styled) ? styled : card;
  }
  /** The styles of a part of a house: all that are open, and the one that opens next. */
  stylesOf(id: PieceId): PieceId[] {
    const role = roleOf(id);
    if (!role) return [];
    const all = STYLE_IDS.map((style) => partOf(role, style)).filter((part) => this.builder.offers(part));
    const [next] = all.filter((part) => !this.isOpen(part)).sort((a, b) => this.wait(a) - this.wait(b));
    const styles = all.filter((part) => part === next || part === id || this.isOpen(part));
    return styles.length > 1 ? styles : [];
  }

  /** The cards of a page: what can be built, and a few things that open later, the closest first. */
  page(page: PageId): { open: PieceId[]; later: PieceId[] } {
    const ids = PAGES[page].ids.filter((id) => this.builder.offers(id));
    return {
      open: ids.filter((id) => this.isOpen(id)),
      later: ids
        .filter((id) => !this.isOpen(id))
        .sort((a, b) => this.wait(a) - this.wait(b))
        .slice(0, LATER_ON_PAGE),
    };
  }
  /** How far away something is that is not open yet. What no skill opens goes last. */
  private wait(id: PieceId): number {
    const { needs } = pieceInfo(id);
    return id === this.home.guide.wantedPiece() ? -1 : (needs?.level ?? Infinity);
  }
  get pages(): PageId[] {
    return PAGE_IDS.filter((page) => PAGES[page].ids.some((id) => this.builder.offers(id)));
  }
  /** Whether there is more than the quick places show. */
  get hasMore(): boolean {
    return MENU_ORDER.some((id) => !this.quick.includes(id) && this.builder.offers(id));
  }

  /** How many of a piece the player can pay for. */
  enoughFor(id: PieceId): number {
    const { stock } = this.home.player;
    if (id === 'seed') return stock.seeds;
    const cost = entries(this.home.saleOf(id).cost);
    return Math.min(...cost.map(([good, n]) => Math.floor(stock.count(good) / n)));
  }

  /** A card of a house stands for all of its styles. */
  private piecesOn(card: PieceId): PieceId[] {
    const role = roleOf(card);
    return role ? STYLE_IDS.map((style) => partOf(role, style)) : [card];
  }
  /** Whether something on this card opened since the player last looked. */
  isNew(card: PieceId): boolean {
    const { known } = this;
    return !!known && this.piecesOn(card).some((id) => isEarned(id) && !known.has(id) && this.isOpen(id));
  }
  hasNews(page: PageId): boolean {
    return PAGES[page].ids.some((id) => this.isNew(id));
  }
  /** The player looked at a page. */
  seen(page: PageId): void {
    if (!this.hasNews(page)) return;
    for (const card of PAGES[page].ids) this.note(card);
    this.home.events.emit('changed', undefined);
  }
  private note(card: PieceId): void {
    for (const id of this.piecesOn(card)) if (isEarned(id) && this.isOpen(id)) this.known?.add(id);
  }
}
