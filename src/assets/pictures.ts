import {
  FISH_IDS,
  ITEM_IDS,
  GOOD_IDS,
  PIECE_IDS,
  type FishId,
  type QuestIcon,
  type GoodId,
  type PieceId,
  type ItemId,
} from '../core/data';

/** Things without an own place in the data: tools per tier, and signs for quests and boosts. */
const EXTRA = [
  'can',
  'cow',
  'sword1',
  'gate',
  'house',
  'tree',
  'treeOak',
  'treeWillow',
  'treeAmberwood',
  'treeFrostpine',
  'treeStarwood',
  'hammer',
  'sabre',
  'shieldLong',
  'gem',
  'coin',
  'rod',
  'map',
  'lighthouse',
  'mill',
  'greatoak',
  'mine',
  'wreck',
  'dock',
  'raft',
  'sailboat',
  'brig',
  'harbor',
  'pack',
  'trophyGrumm2',
  'trophyGrumm3',
  'trophySkitter2',
  'trophySkitter3',
  'trophyWhisper2',
  'trophyWhisper3',
  'grumm',
  'skitter',
  'whisper',
  'fern',
  'bram',
  'trader',
  'greatfire',
  'waystone',
  'board',
  'village',
  'heart',
  'poppy',
  'torben',
  'wren',
  'trunk',
  'flotsam',
  'treasuremap',
  'shovel',
  'needle',
] as const;

export type PictureId =
  Exclude<ItemId, 'rod1'> | GoodId | FishId | PieceId | QuestIcon | (typeof EXTRA)[number];
/** Drawn from the game's own models by `npm run assets:pictures`. */
export const PICTURE_IDS = [
  ...new Set<PictureId>([
    ...ITEM_IDS.filter((id) => id !== 'rod1'),
    ...GOOD_IDS,
    ...FISH_IDS,
    ...PIECE_IDS,
    ...EXTRA,
  ]),
];

const files = import.meta.glob<string>('./pictures/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});
export const pictureUrl = (id: PictureId): string => files[`./pictures/${id}.webp`] ?? '';
