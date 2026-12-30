import type { PictureId } from '../assets/pictures';
import {
  FORGE,
  MEDALS,
  TIER,
  TIERS,
  trophyOf,
  captainInfo,
  type CaptainId,
  type GearId,
  type Rank,
  type Tier,
} from '../core/data';

export const gearName = (gear: GearId, tier: Tier) => `${TIERS[tier]} ${FORGE[gear].name}`;
export const gearPicture = (gear: GearId, tier: Tier): PictureId =>
  `${gear}${gear === 'armor' ? Math.max(TIER.iron, tier) : tier || 1}` as PictureId;

/** The trophy of a captain, with the rim of its rank. */
export const trophyPicture = (captain: CaptainId, rank: Rank | 0): PictureId =>
  `${trophyOf(captain)}${rank > 1 ? rank : ''}` as PictureId;
export const captainName = (id: CaptainId) => `${captainInfo(id).name} ${captainInfo(id).title}`;
export const trophyName = (id: CaptainId, rank: Rank) => `${MEDALS[rank]} trophy of ${captainInfo(id).name}`;
