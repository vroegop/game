import { Color, Group, type Object3D, SkinnedMesh } from 'three';
import type { WardrobePart } from '../../assets/generated';
import { ARMOUR_SLOTS, TIER, type ArmourSlot, type JewelId, type Tier } from '../../core/data';
import type { Items } from '../../core/rules/items';
import { bake } from '../engine/geometry';
import { tint, type Garment, type ModelId, type Models, type Tint, type Trinket } from '../engine/models';
import { palette } from '../palette';
import { block, shapes } from './block';

/** Iron is the color of the model itself. */
const COLORS: Partial<Record<Tier, Tint>> = {
  [TIER.copper]: palette.copperArmorTint,
  [TIER.bronze]: palette.bronzeArmorTint,
  [TIER.steel]: palette.steelArmorTint,
  [TIER.froststeel]: palette.froststeelArmorTint,
  [TIER.embersteel]: palette.embersteelArmorTint,
  [TIER.starmetal]: palette.starArmorTint,
};
const WINGED: readonly Tier[] = [TIER.steel, TIER.starmetal];
const PART = {
  helmet: 'helmet',
  plate: 'chest',
  gloves: 'gloves',
  legs: 'legs',
  boots: 'boots',
} as const satisfies Record<ArmourSlot, string>;

/** A piece of armour of some metal, or what the hero wears without any. */
export function garment(slot: ArmourSlot, tier: Tier): Garment {
  const winged = WINGED.includes(tier);
  const who = tier < TIER.copper ? 'barbarian' : winged ? 'paladin' : 'knight';
  return {
    id: `${who}_${PART[slot]}` satisfies WardrobePart,
    tint: COLORS[tier],
    how: winged ? 'plate' : 'metal',
  };
}

/** The color of a metal, for parts of armour that no model has. */
export function metalColor(tier: Tier): string {
  const color = new Color(palette.armorIron);
  const by = COLORS[tier];
  return `#${(Array.isArray(by) ? color.setRGB(color.r * by[0], color.g * by[1], color.b * by[2]) : color).getHexString()}`;
}

function necklace(stone: string): Trinket {
  const g = new Group();
  const { gold, goldDeep } = palette;
  for (let i = 0; i < 9; i++) {
    const turn = (i / 8 - 0.5) * 2.1;
    block(g, shapes.ball, {
      color: i % 2 ? gold : goldDeep,
      at: [Math.sin(turn) * 0.27, 1.09 - Math.cos(turn) * 0.11, 0.2 + Math.cos(turn) * 0.12],
      size: [0.045, 0.045, 0.045],
    });
  }
  block(g, shapes.ball, { color: stone, at: [0, 0.9, 0.36], size: [0.085, 0.1, 0.06] });
  return { bone: 'chest', parts: bake(g) };
}
function ring(): Trinket {
  const g = new Group();
  block(g, shapes.cylinder, {
    color: palette.gold,
    at: [0.86, 1.095, 0],
    size: [0.14, 0.045, 0.14],
    turn: [0, 0, Math.PI / 2],
  });
  return { bone: 'handl', parts: bake(g) };
}

/** The hero in everything that they wear now. */
export function dressed(models: Models, items: Items) {
  const shown = (slot: ArmourSlot) => (slot === 'helmet' && items.hideHelmet ? 0 : items.tierOf(slot));
  const garments = ARMOUR_SLOTS.map((slot) => garment(slot, shown(slot)));
  // Skin would show through a helmet that is closed.
  if (!WINGED.includes(shown('helmet'))) garments.push({ id: 'barbarian_face' });
  const { necklace: chain, ring: band } = items.worn;
  const trinkets: Trinket[] = [];
  if (chain) trinkets.push(necklace(palette.jewels[chain.id as JewelId]));
  if (band) trinkets.push(ring());
  return models.dressed(garments, trinkets);
}
/** Every change of clothes makes a new shape, so the old one is thrown away. */
export function undress(skin: Object3D): void {
  skin.traverse((node) => {
    if (!(node instanceof SkinnedMesh)) return;
    const { geometry, skeleton } = node as SkinnedMesh;
    geometry.dispose();
    skeleton.dispose();
  });
}
/** What they carry on the arm in the Wildlands. It goes with the chestplate. */
export function shield(models: Models, plate: Tier) {
  const id: ModelId = plate < TIER.iron ? 'shieldRound' : 'shieldLong';
  const made = models.make(id, 0.8);
  const color = plate < TIER.iron ? undefined : COLORS[plate];
  return color ? tint(made, color, 'metal') : made;
}
