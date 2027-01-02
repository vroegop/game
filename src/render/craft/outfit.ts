import { Color, Group, type Object3D, SkinnedMesh } from 'three';
import type { WardrobePart } from '../../assets/generated';
import { ARMOUR_SLOTS, itemInfo, TIER, type ArmourSlot, type ItemId, type Tier } from '../../core/data';
import type { Player } from '../../core/player';
import type { Copy, Items } from '../../core/rules/items';
import { bake } from '../engine/geometry';
import { tint, type Garment, type ModelId, type Models, type Tint, type Trinket } from '../engine/models';
import { palette } from '../palette';
import { block, shapes } from './block';
import { capeOn } from './capes';
import { ornaments } from './ornaments';

/** Iron is the color of the model itself. */
const COLORS: Partial<Record<Tier, Tint>> = {
  [TIER.copper]: palette.copperArmorTint,
  [TIER.bronze]: palette.bronzeArmorTint,
  [TIER.steel]: palette.steelArmorTint,
  [TIER.froststeel]: palette.froststeelArmorTint,
  [TIER.embersteel]: palette.embersteelArmorTint,
  [TIER.starmetal]: palette.starArmorTint,
};
const SASHES: Partial<Record<Tier, string>> = {
  [TIER.froststeel]: palette.sashes.froststeel,
  [TIER.embersteel]: palette.sashes.embersteel,
};
const WINGED: readonly Tier[] = [TIER.steel, TIER.starmetal];
/** Where the brim of a hat begins, from the middle of the head. */
const HAT = 0.62;
const PART = {
  helmet: 'helmet',
  plate: 'chest',
  gloves: 'gloves',
  legs: 'legs',
  boots: 'boots',
} as const satisfies Record<ArmourSlot, string>;

/** How a piece of armour looks when it is worn, or what the hero wears without any. */
export function garment(slot: ArmourSlot, id?: ItemId): Garment {
  const { tier, make } = id ? itemInfo(id) : { tier: 0 as Tier, make: undefined };
  if (make === 'leather')
    return {
      id: `rogue_${PART[slot]}`,
      hide: palette.leather[tier as keyof typeof palette.leather],
      whole: slot === 'boots',
      tint: tier > TIER.copper ? COLORS[tier] : undefined,
    };
  if (make === 'cloth')
    return {
      id: `mage_${PART[slot]}`,
      cloth: palette.cloth[tier as keyof typeof palette.cloth],
      tint: tier > TIER.iron ? COLORS[tier] : undefined,
      whole: slot === 'boots',
      brim: slot === 'helmet' ? HAT : undefined,
    };
  // Embersteel has the strong body of the paladin under a helmet with horns instead of wings.
  const winged = WINGED.includes(tier) || (tier === TIER.embersteel && slot !== 'helmet');
  const who = tier < TIER.copper ? 'barbarian' : winged ? 'paladin' : 'knight';
  return {
    id: `${who}_${PART[slot]}` satisfies WardrobePart,
    tint: COLORS[tier],
    how: winged ? 'plate' : 'metal',
    sash: SASHES[tier],
  };
}

/** Every chestplate came with a cape of its own, which makes room for one of mastery. */
export function capeOf(plate?: ItemId): Garment[] {
  if (!plate) return [];
  const chest = garment('plate', plate);
  return [{ ...chest, id: chest.id.replace('chest', 'cape') as WardrobePart, whole: false }];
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

/** Thick mitts of leather with wide cuffs, which a smith wears at the fire. */
function smithGloves(): Trinket[] {
  const [leather, cuff, seam] = palette.smithGloves;
  return ([1, -1] as const).flatMap((side) => {
    const hand = new Group();
    block(hand, shapes.box, {
      color: leather,
      at: [side * 0.9, 1.1, 0],
      size: [0.24, 0.2, 0.24],
      worn: 0.06,
    });
    block(hand, shapes.box, {
      color: leather,
      at: [side * 0.87, 1.1, 0.14],
      size: [0.13, 0.11, 0.12],
      worn: 0.04,
    });
    const arm = new Group();
    const turn = [0, 0, Math.PI / 2] as const;
    block(arm, shapes.cylinder, { color: cuff, at: [side * 0.69, 1.1, 0], size: [0.165, 0.17, 0.165], turn });
    block(arm, shapes.cylinder, { color: seam, at: [side * 0.77, 1.1, 0], size: [0.15, 0.04, 0.15], turn });
    const end = side > 0 ? 'l' : 'r';
    return [
      { bone: `hand${end}`, parts: bake(hand) },
      { bone: `lowerarm${end}`, parts: bake(arm) },
    ];
  });
}

/** What a piece of armour has on top of its garment. */
export const details = (slot: ArmourSlot, id?: ItemId): Trinket[] =>
  id ? [...studs(slot, id), ...ornaments(slot, id)] : [];
/** Rows of metal on leather, on the parts that show from behind too. */
function studs(slot: ArmourSlot, id: ItemId): Trinket[] {
  if (slot !== 'plate') return [];
  const { make, tier } = itemInfo(id);
  if (make !== 'leather' || tier <= TIER.copper) return [];
  const g = new Group();
  const color = metalColor(tier);
  for (const y of [0.66, 0.83])
    for (let i = 0; i < 12; i++) {
      const turn = ((i + (y > 0.7 ? 0.5 : 0)) / 12) * Math.PI * 2;
      block(g, shapes.ball, {
        color,
        at: [Math.sin(turn) * 0.4, y, Math.cos(turn) * 0.33],
        size: [0.035, 0.035, 0.035],
      });
    }
  return [{ bone: 'chest', parts: bake(g) }];
}

/** The hero in everything that they wear now. */
export function dressed(models: Models, { items, cape }: Player, isSmith = false) {
  const shown = (slot: ArmourSlot) =>
    slot === 'helmet' && items.hideHelmet ? undefined : items.worn[slot]?.id;
  // A smith takes off what would melt.
  const worn = ARMOUR_SLOTS.filter((slot) => !isSmith || slot !== 'gloves');
  const garments = worn.map((slot) => garment(slot, shown(slot)));
  if (isSmith) garments.push({ id: 'rogue_gloves', hide: palette.smithGloves[0], whole: true });
  const helmet = shown('helmet');
  const { tier, make } = helmet ? itemInfo(helmet) : { tier: 0 as Tier, make: null };
  if (!cape) garments.push(...capeOf(items.worn.plate?.id));
  // Skin would show through a helmet that is closed, and a hood has a face of its own.
  const isClosed = make === 'leather' || (make === 'metal' && WINGED.includes(tier));
  if (!isClosed) garments.push({ id: 'barbarian_face' });
  const { necklace: chain, ring: band } = items.worn;
  const trinkets: Trinket[] = worn.flatMap((slot) => details(slot, shown(slot)));
  if (isSmith) trinkets.push(...smithGloves());
  if (cape) trinkets.push(capeOn(cape.id, cape.isMaster));
  if (chain) trinkets.push(necklace(stoneIn(chain)));
  if (band && !isSmith) trinkets.push(ring());
  return models.dressed(garments, trinkets);
}
/** The color on the chest: the precious stone, or what the necklace has of itself. */
function stoneIn({ id, stone }: Copy): string {
  if (stone) return palette.stones[stone.id][1];
  return id === 'plainnecklace' ? palette.plainJewel[1] : palette.jewels[id as keyof typeof palette.jewels];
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
/** What they carry on the arm in a dungeon. It goes with the chestplate. */
export function shield(models: Models, { worn }: Items) {
  const info = worn.plate && itemInfo(worn.plate.id);
  const plate = info?.make === 'metal' ? info.tier : 0;
  const id: ModelId = plate < TIER.iron ? 'shieldRound' : 'shieldLong';
  const made = models.make(id, 0.8);
  const color = plate < TIER.iron ? undefined : COLORS[plate];
  return color ? tint(made, color, 'metal') : made;
}
