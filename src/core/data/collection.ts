import { FURNITURE, STYLES, pieceInfo, type StyleId } from './building';
import { BEST_RANK, CAPTAIN_IDS } from './captains';
import { BAR_IDS } from './crafting';
import { CROP_IDS } from './farming';
import { BONE_IDS, CURIO_IDS, MINERAL_IDS, TREE_FINDS } from './finds';
import { FISH_IDS } from './fishing';
import { FOLK_IDS } from './folk';
import { MEAL_IDS } from './food';
import { CLIENT_IDS } from './orders';
import { ROCK_KINDS } from './gathering';
import { WOOD_IDS } from './goods';
import { FIRE_IDS } from './greatFire';
import { HELPER_IDS } from './helpers';
import { ITEM_IDS, itemInfo, isJewelSlot, SUIT_IDS } from './items';
import { LIVESTOCK_IDS, YOUNG, type LivestockId } from './livestock';
import { LANDMARK_IDS, REGION_IDS, WAYSTONE_IDS } from './regions';
import { ISLET_IDS } from './sailing';
import { STONE_IDS } from './stones';

/** The looks of the animals at home, as in `palette.coats`. The last one is rare. */
export const COAT_NAMES: Record<LivestockId, readonly [string, string, string, string]> = {
  hen: ['White hen', 'Brown hen', 'Dark hen', 'Golden hen'],
  sheep: ['Dark-faced sheep', 'White sheep', 'Brown sheep', 'Pink sheep'],
  cow: ['Spotted cow', 'Brown cow', 'Sandy cow', 'Purple cow'],
};
/** Who lives in the wild only. Each is the deed that brings it into the book. */
export const WILD_ONES = ['deer', 'stag', 'whitestag'] as const;
/** One place for the trading village, between the landmarks. */
export const COVE = 'cove';

const styles = Object.keys(STYLES) as StyleId[];
const each = (n: number) => Array.from({ length: n }, (_, i) => i);

/**
 * The collection book: everything that there is to find, catch, grow, make and meet, on fifteen pages. A page that is full
 * gives gems once, and puts something on the shelves of the collector's cabinet. Something new that the player can have
 * only has to come in the list that it belongs to, and it stands in the book by itself.
 */
export const BOOK = {
  fish: { name: 'Fish', gems: 40, ids: FISH_IDS },
  crops: { name: 'Crops', gems: 20, ids: CROP_IDS },
  meals: { name: 'Meals', gems: 30, ids: MEAL_IDS },
  /** Such as `hen-3`, and those that only live in the wild. */
  animals: {
    name: 'Animals',
    gems: 40,
    ids: [...LIVESTOCK_IDS.flatMap((who) => each(YOUNG.coats).map((coat) => `${who}-${coat}`)), ...WILD_ONES],
  },
  materials: { name: 'Wood and metal', gems: 30, ids: [...WOOD_IDS, ...ROCK_KINDS, ...BAR_IDS] },
  stones: { name: 'Precious stones', gems: 30, ids: STONE_IDS },
  gear: {
    name: 'Armour and jewels',
    gems: 50,
    ids: [...SUIT_IDS, ...ITEM_IDS.filter((id) => isJewelSlot(itemInfo(id).slot))],
  },
  /** The styles of houses are `style-` and their name. Legends on a wall are on the page with the fish. */
  home: {
    name: 'House and furniture',
    gems: 50,
    ids: [...styles.map((id) => `style-${id}`), ...FURNITURE.filter((id) => !pieceInfo(id).caught)],
  },
  /** Such as `grumm-3`. */
  trophies: {
    name: 'Trophies',
    gems: 40,
    ids: CAPTAIN_IDS.flatMap((id) => each(BEST_RANK).map((i) => `${id}-${i + 1}`)),
  },
  /** `stone-`, `region-` and `islet-` with their name, and landmarks as they are. */
  places: {
    name: 'Places',
    gems: 40,
    ids: [
      ...LANDMARK_IDS,
      COVE,
      ...REGION_IDS.map((id) => `region-${id}`),
      ...WAYSTONE_IDS.map((id) => `stone-${id}`),
      ...ISLET_IDS.map((id) => `islet-${id}`),
    ],
  },
  friends: { name: 'Friends', gems: 30, ids: [...HELPER_IDS, ...FOLK_IDS] },
  fires: { name: 'Great Fires', gems: 40, ids: FIRE_IDS },
  /** Elder trees are `elder-` and their wood, then what a tree can hide. */
  woods: {
    name: 'Secrets of the woods',
    gems: 40,
    ids: [...WOOD_IDS.map((id) => `elder-${id}`), ...TREE_FINDS, ...CURIO_IDS],
  },
  /** Old bones are `bone-` and their name. */
  deep: {
    name: 'Crystals and bones',
    gems: 50,
    ids: [...MINERAL_IDS, ...BONE_IDS.map((id) => `bone-${id}`)],
  },
  /** Everybody in Torben's book who got what they wished for, and the best that a smith can do. */
  smithy: { name: 'The smithy', gems: 40, ids: ['fine', 'masterpiece', ...CLIENT_IDS] },
} as const satisfies Record<string, { name: string; gems: number; ids: readonly string[] }>;
export type BookPageId = keyof typeof BOOK;
export const BOOK_PAGE_IDS = Object.keys(BOOK) as BookPageId[];
export const bookPage = (id: BookPageId): { name: string; gems: number; ids: readonly string[] } => BOOK[id];

/** One thing in the book: its page and its name there, such as `fish:carp`. */
export type EntryId = `${BookPageId}:${string}`;
export const entryId = (page: BookPageId, id: string): EntryId => `${page}:${id}`;
export const entriesOf = (page: BookPageId): readonly EntryId[] =>
  bookPage(page).ids.map((id) => entryId(page, id));
export const ENTRY_IDS: readonly EntryId[] = BOOK_PAGE_IDS.flatMap(entriesOf);

/** Prizes for how much of the whole book is full. From the first one on the player can build a statue, and every next one makes it better. */
export const BOOK_STAGES = [
  { part: 0.25, name: 'Statue of stone', gems: 25 },
  { part: 0.5, name: 'Statue of bronze', gems: 50 },
  { part: 0.75, name: 'Statue of silver', gems: 100 },
  { part: 1, name: 'Statue of gold', gems: 200 },
] as const;
export const stageSize = (stage: number): number => Math.ceil(BOOK_STAGES[stage]!.part * ENTRY_IDS.length);
