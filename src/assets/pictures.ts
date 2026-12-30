import {
  FISH_IDS,
  GOOD_IDS,
  PIECE_IDS,
  type FishId,
  type QuestIcon,
  type GoodId,
  type PieceId,
} from '../core/data';

/** Things without an own place in the data: tools per tier, and signs for quests and boosts. */
const EXTRA = [
  'axe1',
  'axe2',
  'axe3',
  'axe4',
  'axe5',
  'axe6',
  'pick1',
  'pick2',
  'pick3',
  'pick4',
  'pick5',
  'pick6',
  'sword1',
  'sword2',
  'sword3',
  'sword4',
  'sword5',
  'sword6',
  'armor4',
  'armor5',
  'armor6',
  'gate',
  'house',
  'tree',
  'hammer',
  'sabre',
  'shieldLong',
  'gem',
  'rod',
  'map',
  'lighthouse',
  'mill',
  'oak',
  'mine',
  'wreck',
  'dock',
  'raft',
  'sailboat',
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
] as const;

export type PictureId = GoodId | FishId | PieceId | QuestIcon | (typeof EXTRA)[number];
/** Drawn from the game's own models by `npm run assets:pictures`. */
export const PICTURE_IDS = [...new Set<PictureId>([...GOOD_IDS, ...FISH_IDS, ...PIECE_IDS, ...EXTRA])];

const files = import.meta.glob<string>('./pictures/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});
export const pictureUrl = (id: PictureId): string => files[`./pictures/${id}.webp`] ?? '';
