import { Box3, ConeGeometry, CylinderGeometry, Group, Vector3 } from 'three';
import { TIER, type GearId, type Tier } from '../../core/data';
import { bake, build } from '../engine/geometry';
import { tint, type Models, type Tint } from '../engine/models';
import { palette } from '../palette';
import { block, shapes } from './block';
import { hoe, wateringCan } from './farm';

/** The end of the fishing rod, where the line starts. */
export const ROD_TIP = [0, 2.35, 0.98] as const;

export type ToolId =
  | Exclude<GearId, 'armor'>
  | 'hammer'
  | 'sabre'
  | 'maul'
  | 'dagger'
  | 'staff'
  | 'flint'
  | 'rod'
  | 'shovel'
  | 'can';

const inGroup = (child: Group, turn: number) => {
  child.rotation.y = turn;
  return new Group().add(child);
};

const BLADES: Partial<Record<Tier, keyof typeof palette.blade>> = {
  [TIER.copper]: 'copper',
  [TIER.bronze]: 'bronze',
  [TIER.steel]: 'steel',
  [TIER.embersteel]: 'embersteel',
  [TIER.starmetal]: 'starmetal',
};
function sword(tier: Tier): Group {
  const group = new Group();
  const [light, dark] = palette.blade[BLADES[tier] ?? 'iron'];
  const flat = new CylinderGeometry(1, 1, 1, 4);
  block(group, flat, { color: light, ends: dark, at: [0, 0.82, 0], size: [0.15, 1.05, 0.045] });
  block(group, new ConeGeometry(1, 1, 4), { color: light, at: [0, 1.48, 0], size: [0.15, 0.27, 0.045] });
  block(group, shapes.box, { color: palette.hilt, at: [0, 0.27, 0], size: [0.52, 0.1, 0.14] });
  block(group, shapes.cylinder, { color: palette.grip, at: [0, 0.06, 0], size: [0.05, 0.36, 0.05] });
  block(group, shapes.ball, { color: palette.hilt, at: [0, -0.16, 0], size: [0.085, 0.085, 0.085] });
  return build(bake(group));
}

/** Iron is the color of the model itself. */
const METALS: Partial<Record<Tier, Tint>> = {
  [TIER.copper]: palette.copperTint,
  [TIER.bronze]: palette.bronzeToolTint,
  [TIER.steel]: palette.steelToolTint,
  [TIER.froststeel]: palette.froststeelToolTint,
  [TIER.embersteel]: palette.embersteelToolTint,
  [TIER.starmetal]: palette.starToolTint,
};

/** The first tool: a flint in the bare hand. */
function sharpFlint(models: Models): Group {
  const flint = tint(models.make('rockSharp'), palette.flintTint);
  const size = new Box3().setFromObject(flint).getSize(new Vector3());
  flint.scale.set(0.3 / size.x, 0.55 / size.y, 0.18 / size.z);
  flint.position.y = 0.05;
  return new Group().add(flint);
}

/** A stick with a sharp stone tied to it. */
function flintTool(models: Models, kind: 'axe' | 'pick'): Group {
  const group = new Group();
  block(group, shapes.cylinder, { color: palette.stick, at: [0, 0.22, 0], size: [0.055, 1.15, 0.055] });
  block(group, shapes.cylinder, { color: palette.binding, at: [0, 0.47, 0], size: [0.078, 0.16, 0.078] });
  const [z, width, height] = kind === 'pick' ? [0, 0.95, 0.2] : [0.17, 0.5, 0.42];
  const head = tint(models.make('rockSharp'), palette.flintTint);
  const size = new Box3().setFromObject(head).getSize(new Vector3());
  head.scale.set(width / size.x, height / size.y, 0.13 / size.z);
  head.position.set(0, 0.66 - height / 2, z);
  head.rotation.y = Math.PI / 2;
  group.add(head);
  return group;
}

/**
 * Something for in the right hand. In every KayKit swing the +x side of the item is the side that
 * hits, so the cutting edge has to point there. KayKit's own axes have it at -x and need half a turn.
 */
export function tool(models: Models, id: ToolId, tier: Tier = 1): Group {
  switch (id) {
    case 'flint':
      return sharpFlint(models);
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
      return models.make('staff');
    case 'sabre':
      return inGroup(models.make('sabre', 0.9), Math.PI);
    case 'sword':
      if (tier === TIER.froststeel) return inGroup(models.make('iceSword', 0.95), Math.PI);
      return tier > 1 ? sword(tier) : tool(models, 'axe', tier);
    case 'axe':
    case 'pick': {
      if (tier < 2) return inGroup(flintTool(models, id), Math.PI / 2);
      const metal = models.make(id === 'axe' ? 'axe' : 'pickaxe', 1.1);
      const color = METALS[tier];
      return inGroup(color ? tint(metal, color, 'metal') : metal, Math.PI);
    }
  }
}
