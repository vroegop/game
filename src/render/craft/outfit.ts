import type { CharacterId } from '../../assets/generated';
import { TIER, type Tier } from '../../core/data';
import { tint, type ModelId, type Models, type Tint } from '../engine/models';
import { palette } from '../palette';

/** Iron is the color of the model itself. */
const COLORS: Partial<Record<Tier, Tint>> = {
  [TIER.steel]: palette.steelArmorTint,
  [TIER.froststeel]: palette.froststeelArmorTint,
  [TIER.embersteel]: palette.embersteelArmorTint,
  [TIER.starmetal]: palette.starArmorTint,
};
const WINGED: readonly Tier[] = [TIER.steel, TIER.starmetal];

/** What the hero wears by the tier of their armour, and its color. */
export function outfit(armor: Tier): readonly [CharacterId, Tint?] {
  if (armor < TIER.iron) return ['barbarian'];
  return [WINGED.includes(armor) ? 'paladin' : 'knight', COLORS[armor]];
}
/** What they carry on the arm in the Wildlands. */
export function shield(models: Models, armor: Tier) {
  const id: ModelId = armor < TIER.iron ? 'shieldRound' : 'shieldLong';
  const made = models.make(id, 0.8);
  const color = COLORS[armor];
  return color ? tint(made, color, 'metal') : made;
}
