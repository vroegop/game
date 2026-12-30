import type { PictureId } from '../assets/pictures';
import {
  captainInfo,
  entries,
  FORGE,
  GOODS,
  MEDALS,
  pieceInfo,
  TIER,
  TIERS,
  trophyOf,
  type CaptainId,
  type GearId,
  type Loot,
  type Rank,
  type Tier,
} from '../core/data';

export const gearName = (gear: GearId, tier: Tier) => `${TIERS[tier]} ${FORGE[gear].name}`;
export const gearPicture = (gear: GearId, tier: Tier): PictureId =>
  `${gear}${gear === 'armor' ? Math.max(TIER.iron, tier) : tier || 1}` as PictureId;

/** Everything in a chest or a swap, with a picture and in words. */
export function lootLines({ goods = {}, seeds = 0, gems = 0, plan, map }: Loot): LootLine[] {
  const lines: LootLine[] = entries(goods).map(([good, n]) => ({
    picture: good,
    n,
    name: GOODS[good].name,
  }));
  if (seeds) lines.push({ picture: 'seed', n: seeds, name: seeds > 1 ? 'Seeds' : 'Seed' });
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
/** For example "4 gems, 2 seeds and a plan for a lava lamp". */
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
