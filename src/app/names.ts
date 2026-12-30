import type { PictureId } from '../assets/pictures';
import { FORGE, TIER, TIERS, type GearId, type Tier } from '../core/data';

export const gearName = (gear: GearId, tier: Tier) => `${TIERS[tier]} ${FORGE[gear].name}`;
export const gearPicture = (gear: GearId, tier: Tier): PictureId =>
  `${gear}${gear === 'armor' ? Math.max(TIER.iron, tier) : tier || 1}` as PictureId;
