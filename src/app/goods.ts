import type { PictureId } from '../assets/pictures';
import {
  boatInfo,
  BOOK,
  CROPS,
  GOODS,
  isCropSeed,
  isMeal,
  isPart,
  isStone,
  itemInfo,
  LAYERS,
  mealInfo,
  PARTS,
  PERKS,
  pieceInfo,
  SKILLS,
  type BarId,
  type CropId,
  type CropSeedId,
  type GoodId,
  type JobForIt,
  type MealId,
  type PartId,
  type RockKind,
  type StoneId,
  type Use,
  type WoodId,
} from '../core/data';
import { mealGives } from '../core/rules/energy';
import { material } from './book';
import { workText } from './feedback';
import { captainName, itemPicture } from './names';

/** What the data cannot say in words. The rest follows from trees, rocks, recipes and crops. */
type Other = Exclude<GoodId, WoodId | RockKind | BarId | StoneId | PartId | CropId | CropSeedId | MealId>;
const FROM: Record<Other, string> = {
  charcoal: 'Burn wood to it in a furnace',
  sand: 'Lies on every beach, for who knows what to do with it',
  nails: 'Made at an anvil, from any bar',
  arrow: 'Made at an anvil, from wood and a bar',
  featherarrow: 'Made at an anvil, from arrows and feathers',
  rune: 'Cut at an anvil, from stone',
  flint: 'Lies on the bank of the river',
  string: 'Lies at an old landmark',
  flour: 'Wheat, ground at the red mill',
  cloth: 'A loom makes it of cotton or wool',
  worm: 'Under trees that you fell, and in earth that you till',
  glowcap: 'Glows in the forest after dark',
  milk: 'From cows, in the wild or at home',
  egg: 'From your hens',
  feather: 'From hens, on a hunt or from your pen',
  wool: 'From your sheep, and from a hunt',
  chicken: 'From hens, on a hunt or from your pen',
  mutton: 'From sheep, on a hunt or from your pen',
  beef: 'From cows, on a hunt or from your pen',
  hide: 'From cows and deer on a hunt, or cows in your pen',
  venison: 'From deer and stags. It takes a bow',
  antler: 'From stags. It takes a bow',
  silverantler: 'A gift of the white stag',
  heartwood: 'From the heart of an elder tree. It grows back at night',
  geode: 'Falls out of large deposits. Open it at an anvil',
  farstone: 'From large deposits on the far isles. Open it at an anvil',
  starstone: 'From fallen stars. Open it at an anvil',
  honey: 'From trees with a nest of bees',
  mushroom: 'In hollow trunks, and under elder trees',
  syrup: 'Your syrup tree fills its bucket with it',
  fish: 'Every fish you catch counts for its size',
};

const OF_BOOK: readonly string[] = BOOK.materials.ids;
/** Where a material comes from, in one line. */
export function cameFrom(good: GoodId): string {
  if (OF_BOOK.includes(good)) return material(good).how;
  if (isMeal(good)) return `Cooked at a campfire. ${SKILLS.cooking.name} ${mealInfo(good).level}`;
  if (isStone(good)) {
    const layer = LAYERS.findIndex(({ stone }) => stone === good);
    return `From layer ${layer + 1} of the Deep Mine`;
  }
  if (isPart(good)) return `${captainName(PARTS[good].from)} drops it in a dungeon`;
  if (isCropSeed(good)) return 'In wild plants, and in crops that you plant again';
  if (good in CROPS) return `Grows in your field. ${SKILLS.farming.name} ${CROPS[good as CropId].level}`;
  return FROM[good as Other];
}

/** What a meal does until the player sleeps. */
export function mealDoes(meal: MealId): string {
  const { boost, perk } = mealInfo(meal);
  const { faster, more } = mealGives(boost);
  return [workText(faster, more), perk && PERKS[perk].text].filter(Boolean).join('. ');
}

const JOBS_FOR_IT: Record<JobForIt, { picture: PictureId; name: string }> = {
  fuel: { picture: 'campfire', name: 'Burns on a campfire' },
  flux: { picture: 'furnace', name: 'Goes in the furnace with ore' },
  feed: { picture: 'hen', name: 'Feed for your animals' },
  bait: { picture: 'rod', name: 'Bait for your rod' },
  shoot: { picture: 'bow2', name: 'Shoot with a bow' },
  cast: { picture: 'staff2', name: 'Cast a spell' },
  jewel: { picture: 'plainring', name: 'Set it in a ring or a necklace' },
  mine: { picture: 'minecart', name: 'Better tools for the Deep Mine' },
  needle: { picture: 'needle', name: 'A needle' },
  open: { picture: 'rosequartz', name: 'Break it open for a crystal' },
  better: { picture: 'anvil', name: 'A better anvil, furnace, mill or loom' },
};
/** Something that a material goes into, with its picture. */
export function wordsOf(use: Use): { picture: PictureId; name: string } {
  switch (use.type) {
    case 'good':
      return { picture: use.id, name: GOODS[use.id].name };
    case 'piece':
      return { picture: use.id, name: pieceInfo(use.id).name };
    case 'item':
      return { picture: itemPicture(use.id), name: itemInfo(use.id).name };
    case 'boat':
      return { picture: use.id, name: boatInfo(use.id).name };
    case 'job':
      return JOBS_FOR_IT[use.id];
  }
}
