import {
  MASTER_BANNERS,
  pieceInfo,
  PIECE_IDS,
  roleOf,
  STYLES,
  type PieceId,
  type PieceRole,
  type StyleId,
} from './building';

/** How many cards fit on a phone without scrolling: two rows of four. */
export const PAGE_SIZE = 8;
/** How many things that open later a page shows, the closest first. The list of skills has them all. */
export const LATER_ON_PAGE = 4;
/** Places for what the player builds most, beside the button for everything. */
export const QUICK_SIZE = 4;

/**
 * Everything in the build menu, in the order of the cards. A part of a house stands here once, and its styles
 * are a choice after that. No page is longer than the screen, so nobody has to scroll to find something.
 */
export const PAGES = {
  house: { name: 'House', ids: ['house', 'bed', 'wall', 'door', 'floor', 'fence'] },
  camp: {
    name: 'Camp',
    ids: ['chest', 'furnace', 'anvil', 'campfire', 'greatchest', 'greatfurnace', 'spiritlamp', 'gearchest'],
  },
  garden: {
    name: 'Garden',
    ids: ['seed', 'field', 'well', 'scarecrow', 'parasol', 'sandcastle', 'fishpot', 'saptree'],
  },
  animals: { name: 'Animals', ids: ['henhouse', 'sheepfold', 'cowshed'] },
  living: {
    name: 'Living',
    ids: ['stool', 'table', 'armchair', 'sofa', 'rug', 'cowrug', 'woolrug', 'pillows'],
  },
  kitchen: { name: 'Kitchen', ids: ['barrel', 'dinner', 'keg', 'fishbarrel', 'logs', 'cauldron', 'cabinet'] },
  lights: { name: 'Lights', ids: ['light', 'candles', 'lamp', 'lavalamp', 'beacon', 'mushroomlamp'] },
  work: {
    name: 'Work',
    ids: ['crates', 'grindstone', 'workbench', 'wheelbarrow', 'loom', 'bookcase', 'armorstand', 'dummy'],
  },
  decor: {
    name: 'Decor',
    ids: ['plant', 'banner', 'trophy', 'idol', 'cluster', 'bonsai', 'treasure', 'plush'],
  },
  friends: {
    name: 'Friends',
    ids: ['modelship', 'goldmirror', 'roundrug', 'mushroombasket', 'sled', 'moonbasin', 'fourlamp'],
  },
  hunting: { name: 'Hunting', ids: ['wallantlers', 'antlerlamp', 'silverstag'] },
  trophies: {
    name: 'Trophies',
    ids: [
      'trophyGrumm',
      'trophySkitter',
      'trophyWhisper',
      'catchMossback',
      'catchSunscale',
      'catchFrostfang',
      'catchPetalqueen',
      'catchDeepking',
    ],
  },
  glory: {
    name: 'Glory',
    ids: ['showcase', 'statue', 'bannerWoodcutting', 'crystalcase', 'elderclock', 'tuskarch'],
  },
} as const satisfies Record<string, { name: string; ids: readonly PieceId[] }>;
export type PageId = keyof typeof PAGES;
export const PAGE_IDS = Object.keys(PAGES) as PageId[];

/** The tabs, each with a picture. Some have more than one page. */
export const SHELVES = {
  house: { name: 'House', picture: 'house', pages: ['house'] },
  camp: { name: 'Camp', picture: 'campfire', pages: ['camp'] },
  garden: { name: 'Garden', picture: 'field', pages: ['garden', 'animals'] },
  furniture: {
    name: 'Furniture',
    picture: 'armchair',
    pages: ['living', 'kitchen', 'lights', 'work', 'decor', 'friends'],
  },
  trophies: { name: 'Trophies', picture: 'trophyGrumm', pages: ['trophies', 'hunting', 'glory'] },
} as const satisfies Record<string, { name: string; picture: PieceId; pages: readonly PageId[] }>;
export type ShelfId = keyof typeof SHELVES;
export const SHELF_IDS = Object.keys(SHELVES) as ShelfId[];

export const STYLE_IDS = Object.keys(STYLES) as StyleId[];
/** A wall, doorway or floor in some style. */
export const partOf = (role: PieceRole, style: StyleId): PieceId =>
  PIECE_IDS.find((id) => roleOf(id) === role && pieceInfo(id).style === style)!;
/** The card that a piece belongs to: a stone wall is a wall. */
export function cardOf(id: PieceId): PieceId {
  const role = roleOf(id);
  if (role) return partOf(role, 'timber');
  if (pieceInfo(id).masterOf) return MASTER_BANNERS[0]!;
  return pieceInfo(id).kind === 'seed' ? 'seed' : id;
}
/** Everything that one card stands for: the styles of a part of a house, or the trees that a seed can become. */
export function variantsOf(card: PieceId): readonly PieceId[] {
  const role = roleOf(card);
  if (role) return STYLE_IDS.map((style) => partOf(role, style));
  if (pieceInfo(card).masterOf) return MASTER_BANNERS;
  return card === 'seed' ? SEEDS : [card];
}
const SEEDS = PIECE_IDS.filter((id) => pieceInfo(id).kind === 'seed');
export const pageOf = (id: PieceId): PageId =>
  PAGE_IDS.find((page) => (PAGES[page].ids as readonly PieceId[]).includes(cardOf(id)))!;
export const shelfOf = (page: PageId): ShelfId =>
  SHELF_IDS.find((shelf) => (SHELVES[shelf].pages as readonly PageId[]).includes(page))!;

/** What the quick places hold when the player has not built much, the first ones first. */
export const QUICK_START: readonly PieceId[] = ['house', 'wall', 'door', 'floor', 'bed', 'fence', 'light'];
