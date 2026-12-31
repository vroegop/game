import type { PictureId } from '../assets/pictures';
import {
  captainInfo,
  entries,
  wareInfo,
  GOODS,
  MEDALS,
  pieceInfo,
  TIER,
  TIERS,
  timberOf,
  trophyOf,
  type CaptainId,
  type LandmarkId,
  type WareId,
  type Loot,
  type Rank,
  type Tier,
  type TreeKind,
} from '../core/data';

export const gearName = (gear: WareId, tier: Tier) =>
  gear === 'rod' && tier < 2 ? 'Fishing rod' : `${TIERS[tier]} ${wareInfo(gear).name}`;
export const gearPicture = (gear: WareId, tier: Tier): PictureId =>
  gear === 'rod' && tier < 2
    ? 'rod'
    : (`${gear}${gear === 'armor' ? Math.max(TIER.iron, tier) : tier || 1}` as PictureId);

/** An oak is also a kind of wood, so the Great Oak has a picture with another name. */
export const landmarkPicture = (id: LandmarkId): PictureId => (id === 'oak' ? 'greatoak' : id);

/** What a tree is known by, as far as it matters to a player: which wood it gives. */
export function treePicture(kind: TreeKind): PictureId {
  switch (timberOf(kind).gives) {
    case 'oak':
      return 'treeOak';
    case 'willow':
      return 'treeWillow';
    case 'amberwood':
      return 'treeAmberwood';
    case 'frostpine':
      return 'treeFrostpine';
    case 'starwood':
      return 'treeStarwood';
    case 'blossom':
      return 'blossom';
    default:
      return 'tree';
  }
}

/** Everything in a chest or a swap, with a picture and in words. */
export function lootLines({ goods = {}, seeds = 0, gems = 0, plan, map }: Loot): LootLine[] {
  const lines: LootLine[] = entries(goods).map(([good, n]) => ({
    picture: good,
    n,
    name: GOODS[good].name,
  }));
  if (seeds) lines.push({ picture: 'seed', n: seeds, name: seeds > 1 ? 'Tree seeds' : 'Tree seed' });
  if (gems) lines.push({ picture: 'gem', n: gems, name: gems > 1 ? 'Gems' : 'Gem' });
  if (plan) lines.push({ picture: plan, n: 1, name: pieceInfo(plan).name });
  if (map) lines.push({ picture: 'treasuremap', n: 1, name: 'Treasure map' });
  return lines;
}
export interface LootLine {
  picture: PictureId;
  n: number;
  name: string;
}
/** For example "4 gems, 2 tree seeds and a plan for a lava lamp". */
export function lootWords({ plan, map, ...rest }: Loot): string {
  const parts = lootLines(rest).map(({ n, name }) => `${n} ${name.toLowerCase()}`);
  if (plan) parts.push(`a plan for a ${pieceInfo(plan).name.toLowerCase()}`);
  if (map) parts.push('a treasure map');
  const last = parts.pop() ?? '';
  return parts.length ? `${parts.join(', ')} and ${last}` : last;
}

/** The trophy of a captain, with the rim of its rank. */
export const trophyPicture = (captain: CaptainId, rank: Rank | 0): PictureId =>
  `${trophyOf(captain)}${rank > 1 ? rank : ''}` as PictureId;
export const captainName = (id: CaptainId) => `${captainInfo(id).name} ${captainInfo(id).title}`;
export const trophyName = (id: CaptainId, rank: Rank) => `${MEDALS[rank]} trophy of ${captainInfo(id).name}`;
