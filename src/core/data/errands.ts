import type { GoodId } from './goods';
import { worthOf } from './market';
import type { DeedId } from './quests';

/** Where a helper goes for the player, which says what most of the haul is. In the order of the cards. */
export const WAYS = {
  woods: { name: 'The woods', words: 'to the woods' },
  hills: { name: 'The hills', words: 'into the hills' },
  wilds: { name: 'The wilds', words: 'through the wilds' },
} as const;
export type WayId = keyof typeof WAYS;
export const WAY_IDS = Object.keys(WAYS) as WayId[];

export const ERRAND = {
  /** Seconds that a helper is away. */
  seconds: 150,
  /**
   * What a haul is worth (`effortOf`): at first, more for every level that the player gained in any skill, and never
   * more than `most`. It is about half of what the player gathers on a day of that time.
   */
  worth: { first: 24, perLevel: 0.9, most: 340 },
  /** And this part more for every level of building. */
  perBuilding: 0.01,
  /** The part of it that is the first good on the card. */
  main: 0.62,
  /** Of the storage for one kind of goods, the most that one haul brings. */
  ofStorage: 0.75,
  /** Kinds of goods on one card. */
  kinds: 3,
  /** How likely the newest wood or ore is on a card, then the one before it, and so on. */
  newest: [1, 0.75, 0.45, 0.2, 0.1],
} as const;

/**
 * What takes the player more than its price says counts for this much in a haul. Wood and ore follow their price, which
 * comes to about three blows a point. The rest asks for a catch, a hunt, a day in the field, a wait or a voyage.
 */
const HARD_WON: Partial<Record<GoodId, number>> = {
  gold: 10,
  crystal: 13,
  star: 22,
  carrot: 6,
  potato: 7,
  onion: 8,
  cotton: 9,
  tomato: 10,
  wheat: 12,
  pumpkin: 45,
  fish: 16,
  egg: 16,
  wool: 24,
  milk: 30,
  feather: 8,
  chicken: 24,
  mutton: 28,
  hide: 30,
  beef: 30,
  venison: 45,
};
export const isHardWon = (good: GoodId): boolean => good in HARD_WON;
/** What one piece counts for in a haul, next to the one point of plain wood. */
export const effortOf = (good: GoodId): number => HARD_WON[good] ?? worthOf(good);

interface Find {
  good: GoodId;
  /** Helpers only bring what the player has had before. */
  after?: DeedId;
}
/** What helpers can bring. Of wood and ore the best comes last. */
export const FINDS = {
  wood: [
    { good: 'wood' },
    { good: 'oak', after: 'oak' },
    { good: 'willow', after: 'willow' },
    { good: 'amberwood', after: 'amberwood' },
    { good: 'blossom', after: 'blossom' },
    { good: 'frostpine', after: 'frostpine' },
    { good: 'starwood', after: 'forge:starmetal' },
  ],
  rock: [
    { good: 'stone', after: 'stone' },
    { good: 'ore', after: 'bar' },
    { good: 'tin', after: 'tin' },
    { good: 'iron', after: 'iron' },
    { good: 'gold', after: 'gold' },
    { good: 'crystal', after: 'crystal' },
    { good: 'star', after: 'forge:starmetal' },
  ],
  wild: [
    { good: 'fish', after: 'fish' },
    { good: 'carrot', after: 'grew:carrot' },
    { good: 'potato', after: 'grew:potato' },
    { good: 'onion', after: 'grew:onion' },
    { good: 'cotton', after: 'grew:cotton' },
    { good: 'tomato', after: 'grew:tomato' },
    { good: 'wheat', after: 'grew:wheat' },
    { good: 'pumpkin', after: 'grew:pumpkin' },
    { good: 'egg', after: 'egg' },
    { good: 'milk', after: 'milk' },
    { good: 'wool', after: 'wool' },
    { good: 'hide', after: 'cow' },
    { good: 'beef', after: 'cow' },
    { good: 'chicken', after: 'hunthen' },
    { good: 'feather', after: 'hunthen' },
    { good: 'mutton', after: 'huntsheep' },
    { good: 'venison', after: 'deer' },
  ],
} as const satisfies Record<string, readonly Find[]>;
export type FindKind = keyof typeof FINDS;
export const findsOf = (kind: FindKind): readonly Find[] => FINDS[kind];
