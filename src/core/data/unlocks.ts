import { FINISH_IDS, FINISHES, type FinishId } from './orders';
import { PIECE_IDS, pieceInfo, STYLED, type PieceId } from './building';
import { HOLD, ORE_IDS, SMELT, type OreId, type Tier } from './crafting';
import { ROCK_KINDS, ROCKS, TIMBER, type RockKind } from './gathering';
import { WOOD_IDS, type WoodId } from './goods';
import { FIND_LEVEL_IDS, FIND_LEVELS, type FindLevelId } from './finds';
import { BAIT_IDS, BAITS, FISHING, FISHING_LEVELS, SEA_LEVEL, type BaitId } from './fishing';
import { WHITE_STAG } from './hunting';
import { CROP_IDS, CROPS, type CropId } from './farming';
import { MEAL_IDS, MEALS, type MealId } from './food';
import { ITEM_IDS, itemInfo, type ItemId } from './items';
import type { Needs, SkillId } from './skills';
import { FLUX_IDS, FLUXES, HEAT_LEVELS, type HeatId } from './works';
import { BOOST_IDS, boostInfo, SPELL_IDS, SPELLS, type BoostId, type SpellId } from './fighting';

/** Something that a skill level opens. */
export type Unlock = Needs &
  (
    | { type: 'piece'; id: PieceId }
    | { type: 'wood'; id: WoodId }
    | { type: 'rock'; id: RockKind }
    | { type: 'bar'; id: OreId }
    /** Strong enough to hold every tool of a tier. */
    | { type: 'hold'; tier: Tier }
    | { type: 'item'; id: ItemId }
    | { type: 'meal'; id: MealId }
    | { type: 'crop'; id: CropId }
    | { type: 'boost'; id: BoostId }
    | { type: 'hunt'; id: 'whitestag' }
    | { type: 'find'; id: FindLevelId }
    | { type: 'heat'; id: HeatId }
    | { type: 'finish'; id: FinishId }
    | { type: 'spell'; id: SpellId }
    | { type: 'bait'; id: BaitId }
    | { type: 'catch'; id: 'sea' | 'more' | keyof typeof FISHING_LEVELS }
  );

function collect(): Unlock[] {
  const all: Unlock[] = [
    { type: 'catch', id: 'sea', skill: 'fishing', level: SEA_LEVEL },
    { type: 'hunt', id: 'whitestag', skill: 'hunting', level: WHITE_STAG.level },
    { type: 'catch', id: 'more', skill: 'fishing', level: FISHING.more },
  ];
  for (const id of WOOD_IDS) {
    const { needs } = TIMBER[id];
    if (needs) all.push({ type: 'wood', id, ...needs });
  }
  for (const id of ROCK_KINDS) {
    const { needs } = ROCKS[id];
    if (needs) all.push({ type: 'rock', id, ...needs });
  }
  for (const id of ORE_IDS)
    if (SMELT[id].level > 1) all.push({ type: 'bar', id, skill: 'smelting', level: SMELT[id].level });
  for (const [tier, level] of HOLD.entries())
    if (level > 1) all.push({ type: 'hold', tier: tier as Tier, skill: 'carrying', level });
  for (const [id, level] of Object.entries(FISHING_LEVELS))
    all.push({ type: 'catch', id: id as keyof typeof FISHING_LEVELS, skill: 'fishing', level });
  for (const id of PIECE_IDS) {
    const { needs, role } = pieceInfo(id);
    // A new style is one unlock, and its wall stands for the rest.
    const spokenFor = role && role !== 'wall' && STYLED.some((o) => isWallWith(o, id));
    if (needs && !spokenFor) all.push({ type: 'piece', id, ...needs });
  }
  for (const id of ITEM_IDS) {
    const [craft] = itemInfo(id).forge?.needs ?? [];
    if (craft && craft.level > 1) all.push({ type: 'item', id, ...craft });
  }
  for (const id of MEAL_IDS)
    if (MEALS[id].level > 1) all.push({ type: 'meal', id, skill: 'cooking', level: MEALS[id].level });
  for (const id of FIND_LEVEL_IDS) all.push({ type: 'find', id, ...FIND_LEVELS[id] });
  for (const id of FLUX_IDS) all.push({ type: 'heat', id, skill: 'smelting', level: FLUXES[id].level });
  for (const [id, level] of Object.entries(HEAT_LEVELS))
    all.push({ type: 'heat', id: id as HeatId, skill: 'smelting', level });
  for (const id of FINISH_IDS)
    if (FINISHES[id].level > 1)
      all.push({ type: 'finish', id, skill: 'smithing', level: FINISHES[id].level });
  for (const id of SPELL_IDS)
    if (SPELLS[id].level > 1) all.push({ type: 'spell', id, skill: 'magic', level: SPELLS[id].level });
  for (const id of BAIT_IDS)
    if (BAITS[id].level > 1) all.push({ type: 'bait', id, skill: 'fishing', level: BAITS[id].level });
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
