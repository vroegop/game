import { Box3, CylinderGeometry, Group, Vector3 } from 'three';
import { TIER, type GearId, type Tier } from '../../core/data';
import { bake, build } from '../engine/geometry';
import { tint, type ModelId, type Models, type Tint } from '../engine/models';
import { dye } from '../engine/paint';
import { palette } from '../palette';
import { block, faceted, shapes } from './block';
import { hoe, wateringCan } from './farm';

/** The end of the fishing rod, where the line starts. */
export const ROD_TIP = [0, 2.35, 0.98] as const;

export type ToolId =
  | GearId
  | 'bow'
  | 'hammer'
  | 'sabre'
  | 'maul'
  | 'dagger'
  | 'staff'
  /** The one that the mages of the Wildlands have. */
  | 'boneStaff'
  | 'blade'
  | 'crossbow'
  | 'boneShield'
  | 'flint'
  | 'rod'
  | 'shovel'
  | 'can';

const inGroup = (child: Group, turn: number) => {
  child.rotation.y = turn;
  return new Group().add(child);
};

/** Iron is the color of the model itself. */
const METALS: Partial<Record<Tier, Tint>> = {
  [TIER.copper]: palette.copperTint,
  [TIER.bronze]: palette.bronzeToolTint,
  [TIER.steel]: palette.steelToolTint,
  [TIER.froststeel]: palette.froststeelToolTint,
  [TIER.embersteel]: palette.embersteelToolTint,
  [TIER.starmetal]: palette.starToolTint,
};

/** The last tiers have a sword of their own. */
const SWORDS: Partial<Record<Tier, readonly [ModelId, number]>> = {
  [TIER.froststeel]: ['iceSword', 0.95],
  [TIER.embersteel]: ['flameSword', 0.8],
  [TIER.starmetal]: ['longsword', 0.66],
};
function sword(models: Models, tier: Tier): Group {
  const [id, size] = SWORDS[tier] ?? ['broadsword', 1.05];
  const one = models.make(id, size);
  const color = METALS[tier];
  return inGroup(color && id !== 'iceSword' ? tint(one, color, 'metal') : one, Math.PI);
}

/** The last three have the long bow, and every one the colors of its wood. It is for the left hand. */
function bow(models: Models, tier: Tier): Group {
  const isLong = tier >= TIER.froststeel;
  const [wood, grip] = palette.bows[Math.max(TIER.copper, tier) as keyof typeof palette.bows];
  const { bowString } = palette;
  const parts = dye(models.parts(isLong ? 'longbow' : 'bow'), ({ r, g, b }) => {
    if (Math.min(r, g, b) > 0.45) return bowString;
    return r > b * 1.4 ? wood : grip;
  });
  // KayKit made the long one along another axis.
  const made = build(parts);
  if (isLong) made.scale.setScalar(0.85);
  return inGroup(made, Math.PI * (isLong ? 1.5 : 1));
}

/** A stone on a stick, later in roots, and at last a sun. */
function staff(models: Models, tier: Tier): Group {
  const [id, size]: [ModelId, number] =
    tier >= TIER.starmetal
      ? ['sunStaff', 0.86]
      : tier >= TIER.froststeel
        ? ['vineStaff', 0.86]
        : ['orbStaff', 1];
  const [wood, grip, stone] = palette.staffs[Math.max(TIER.copper, tier) as keyof typeof palette.staffs];
  const parts = dye(models.parts(id), ({ r, g, b }) => {
    const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)];
    // Metal and stone keep their grey.
    if (least > most * 0.62) return id === 'orbStaff' ? null : grip;
    if (id === 'sunStaff') return r > 0.5 && g > r * 0.35 ? stone : wood;
    if (g > r * 1.15) return id === 'orbStaff' && b > g * 0.8 ? grip : stone;
    return wood;
  });
  const made = build(parts);
  made.scale.setScalar(size);
  return inGroup(made, Math.PI);
}

/** Between the fingers that draw the string. */
export function arrowInHand(models: Models): Group {
  return inGroup(models.make('arrow', 0.95), 0);
}

/** The first tool: a flint in the bare hand. */
function sharpFlint(models: Models): Group {
  const flint = tint(models.make('rockSharp'), palette.flintTint);
  const size = new Box3().setFromObject(flint).getSize(new Vector3());
  flint.scale.set(0.3 / size.x, 0.55 / size.y, 0.18 / size.z);
  flint.position.y = 0.05;
  return new Group().add(flint);
}

const pickHead = faceted(new CylinderGeometry(0.16, 1, 1, 5));
/** A stick with two sharp stones tied to it. KayKit has an axe like this, and this pick is made to match. */
function flintPick(): Group {
  const group = new Group();
  block(group, shapes.cylinder, { color: palette.stick, at: [0, 0.22, 0], size: [0.055, 1.15, 0.055] });
  const [light, dark] = palette.flintPick;
  for (const side of [1, -1])
    block(group, pickHead, {
      color: side > 0 ? light : dark,
      at: [side * 0.25, 0.6 - Math.abs(side) * 0.03, 0],
      size: [0.1, side > 0 ? 0.52 : 0.42, 0.075],
      turn: [0, 0, side * (-Math.PI / 2 - 0.22)],
    });
  for (const [y, lean] of [
    [0.6, 0.6],
    [0.6, -0.6],
    [0.46, 0],
  ] as const)
    block(group, shapes.cylinder, {
      color: palette.binding,
      at: [0, y, 0],
      size: [0.085, 0.06, 0.115],
      turn: [0, 0, lean],
    });
  return build(bake(group));
}

/**
 * Something for in the right hand. In every KayKit swing the +x side of the item is the side that
 * hits, so the cutting edge has to point there. KayKit's own axes have it at -x and need half a turn.
 */
export function tool(models: Models, id: ToolId, tier: Tier = 1): Group {
  switch (id) {
    case 'flint':
      return sharpFlint(models);
    case 'bow':
      return bow(models, tier);
    case 'rod':
      return METALS[tier] ? tint(models.make('rod'), METALS[tier]) : models.make('rod');
    case 'shovel':
      return models.make('shovel', 1.1);
    case 'hoe':
      return hoe(tier);
    case 'can':
      return wateringCan();
    case 'hammer':
      return models.make('hammer');
    case 'maul':
      return models.make('maul', 1.55);
    case 'dagger':
      return inGroup(models.make('dagger', 1.15), Math.PI);
    case 'staff':
      return staff(models, tier);
    case 'boneStaff':
      return models.make('staff');
    case 'crossbow':
      // In the pose that aims, the side of the hand points forward.
      return inGroup(models.make('crossbow'), Math.PI / 2);
    case 'boneShield':
      return models.make('boneShield', 1.05);
    case 'blade':
      return inGroup(models.make('blade'), Math.PI);
    case 'sabre':
      return inGroup(models.make('sabre', 0.9), Math.PI);
    case 'sword':
      return tier > 1 ? sword(models, tier) : tool(models, 'axe', tier);
    case 'axe':
    case 'pick': {
      if (tier < 2) return id === 'pick' ? flintPick() : inGroup(models.make('stoneAxe', 1.1), Math.PI);
      const metal = models.make(id === 'axe' ? 'axe' : 'pickaxe', 1.1);
      const color = METALS[tier];
      return inGroup(color ? tint(metal, color, 'metal') : metal, Math.PI);
    }
  }
}
