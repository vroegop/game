import type { CharacterId } from '../../assets/generated';
import type { Tier } from '../../core/data';
import { tint, type ModelId, type Models, type Tint } from '../engine/models';
import { palette } from '../palette';

/** What the hero wears by the tier of their armour, and its color. */
export function outfit(armor: Tier): readonly [CharacterId, Tint?] {
  if (armor < 3) return ['barbarian'];
  if (armor === 4) return ['paladin'];
  return armor === 5 ? ['knight', palette.crystalArmorTint] : ['knight'];
}
/** What they carry on the arm in the Wildlands. */
export function shield(models: Models, armor: Tier) {
  const id: ModelId = armor < 3 ? 'shieldRound' : 'shieldLong';
  const made = models.make(id, 0.8);
  if (armor === 4) return tint(made, palette.goldShieldTint);
  return armor === 5 ? tint(made, palette.crystalArmorTint) : made;
}
