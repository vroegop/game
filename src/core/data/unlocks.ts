import { PIECE_IDS, pieceInfo, STYLED, type PieceId } from './building';
import { gearInfo, GEAR_IDS, type GearId, type Tier } from './crafting';
import { FISHING, SEA_LEVEL } from './fishing';
import { CROP_IDS, CROPS, type CropId } from './farming';
import { MEAL_IDS, MEALS, type MealId } from './food';
import type { Needs, SkillId } from './skills';
import { BOOST_IDS, boostInfo, type BoostId } from './wildlands';

/** Something that a skill level opens. */
export type Unlock = Needs &
  (
    | { type: 'piece'; id: PieceId }
    | { type: 'gear'; id: GearId; tier: Tier }
    | { type: 'meal'; id: MealId }
    | { type: 'crop'; id: CropId }
    | { type: 'boost'; id: BoostId }
    | { type: 'catch'; id: 'sea' | 'more' }
  );

function collect(): Unlock[] {
  const all: Unlock[] = [
    { type: 'catch', id: 'sea', skill: 'fishing', level: SEA_LEVEL },
    { type: 'catch', id: 'more', skill: 'fishing', level: FISHING.more },
  ];
  for (const id of PIECE_IDS) {
    const { needs, role } = pieceInfo(id);
    // A new style is one unlock, and its wall stands for the rest.
    const spokenFor = role && role !== 'wall' && STYLED.some((o) => isWallWith(o, id));
    if (needs && !spokenFor) all.push({ type: 'piece', id, ...needs });
  }
  for (const id of GEAR_IDS)
    for (const [tier, { level }] of Object.entries(gearInfo(id).tiers))
      if (level) all.push({ type: 'gear', id, tier: Number(tier) as Tier, skill: 'smithing', level });
  for (const id of MEAL_IDS)
    if (MEALS[id].level > 1) all.push({ type: 'meal', id, skill: 'cooking', level: MEALS[id].level });
  for (const id of CROP_IDS)
    if (CROPS[id].level > 1) all.push({ type: 'crop', id, skill: 'farming', level: CROPS[id].level });
  for (const id of BOOST_IDS) {
    const { level } = boostInfo(id);
    if (level) all.push({ type: 'boost', id, skill: 'combat', level });
  }
  return all.sort((a, b) => a.level - b.level);
}
/** Whether a wall opens at the same moment as another part of its style. */
function isWallWith(wall: PieceId, id: PieceId): boolean {
  const [a, b] = [pieceInfo(wall), pieceInfo(id)];
  return a.role === 'wall' && a.style === b.style && a.needs?.level === b.needs?.level;
}

/**
 * Everything that skills open, the lowest level first. The levels stand with the things themselves, and
 * what is open follows from the XP. So a save never lists them, and old saves have what they earned.
 */
export const UNLOCKS: readonly Unlock[] = collect();
export const unlocksOf = (skill: SkillId) => UNLOCKS.filter((unlock) => unlock.skill === skill);
