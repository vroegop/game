import type { CharacterId } from '../../assets/generated';
import { TIER, type Tier } from '../../core/data';
import { tint, type ModelId, type Models, type Tint } from '../engine/models';
import { palette } from '../palette';

/** What the hero wears by the tier of their armour, and its color. */
export function outfit(armor: Tier): readonly [CharacterId, Tint?] {
  if (armor < TIER.iron) return ['barbarian'];
  if (armor === TIER.steel) return ['paladin', palette.steelArmorTint];
  return armor === TIER.froststeel ? ['knight', palette.froststeelArmorTint] : ['knight'];
}
/** What they carry on the arm in the Wildlands. */
export function shield(models: Models, armor: Tier) {
  const id: ModelId = armor < TIER.iron ? 'shieldRound' : 'shieldLong';
  const made = models.make(id, 0.8);
  if (armor === TIER.steel) return tint(made, palette.steelArmorTint);
  return armor === TIER.froststeel ? tint(made, palette.froststeelArmorTint) : made;
}
