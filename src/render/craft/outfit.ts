import type { CharacterId } from '../../assets/generated';
import { TIER, type Tier } from '../../core/data';
import { tint, type ModelId, type Models, type Tint } from '../engine/models';
import { palette } from '../palette';

/** What the hero wears by the tier of their armour, and its color. */
export function outfit(armor: Tier): readonly [CharacterId, Tint?] {
  if (armor < TIER.iron) return ['barbarian'];
  if (armor === TIER.gold) return ['paladin'];
  return armor === TIER.crystal ? ['knight', palette.crystalArmorTint] : ['knight'];
}
/** What they carry on the arm in the Wildlands. */
export function shield(models: Models, armor: Tier) {
  const id: ModelId = armor < TIER.iron ? 'shieldRound' : 'shieldLong';
  const made = models.make(id, 0.8);
  if (armor === TIER.gold) return tint(made, palette.goldShieldTint);
  return armor === TIER.crystal ? tint(made, palette.crystalArmorTint) : made;
}
