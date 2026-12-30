import type { PieceId } from '../../core/data';
import { Group } from 'three';
import { partsOf } from '../../core/home/housePlan';
import type { Vec2 } from '../../core/math';
import type { Placed } from '../../core/rules/grid';
import { bake, build, type Part } from '../engine/geometry';
import type { ModelId, Models } from '../engine/models';
import { hearth } from './nature';
import { timber, type TimberId } from './timber';

/** `back` moves something against the wall behind it, in paces. */
const LOOKS: Record<
  PieceId,
  { model: ModelId; size: number; back?: number } | { timber: TimberId } | 'hearth' | 'plan'
> = {
  house: 'plan',
  chest: { model: 'chest', size: 0.78 },
  furnace: { model: 'woodstove', size: 1 },
  anvil: { model: 'anvil', size: 1 },
  wall: { timber: 'wall' },
  door: { timber: 'door' },
  bed: { model: 'bed', size: 0.66 },
  campfire: 'hearth',
  floor: { model: 'floor', size: 1 },
  seed: { timber: 'seed' },
  fence: { timber: 'fence' },
  light: { model: 'lantern', size: 0.8 },
  table: { model: 'table', size: 0.8 },
  barrel: { model: 'barrel', size: 0.7 },
  banner: { model: 'banner', size: 0.8 },
  stool: { model: 'stool', size: 1.15 },
  rug: { model: 'rug', size: 0.64 },
  plant: { model: 'plant', size: 1.1 },
  bookcase: { model: 'bookcase', size: 0.78, back: 0.62 },
  armchair: { model: 'armchair', size: 0.92 },
  cabinet: { model: 'cabinet', size: 0.85, back: 0.4 },
  keg: { model: 'keg', size: 0.72 },
  dinner: { model: 'dinner', size: 0.8 },
};

/** All or some of the walls of a planned house, as one mesh around its middle. */
export function planned(parts: readonly Placed[], middle: Vec2): readonly Part[] {
  const group = new Group();
  for (const { id, x, z, turn } of parts) {
    const wall = build(timber(id === 'door' ? 'door' : 'wall'));
    wall.position.set(x - middle.x, 0, z - middle.z);
    wall.rotation.y = (turn * Math.PI) / 2;
    group.add(wall);
  }
  return bake(group);
}
let wholePlan: readonly Part[] | null = null;

const stones = hearth();
/** How something the player can build looks. */
export function pieceLook(models: Models, id: PieceId): { parts: readonly Part[]; size: number } {
  const look = LOOKS[id];
  if (look === 'hearth') return { parts: stones, size: 1 };
  if (look === 'plan') {
    const at = { x: 0, z: 0, turn: 0 };
    wholePlan ??= planned(partsOf(at), at);
    return { parts: wholePlan, size: 1 };
  }
  if ('timber' in look) return { parts: timber(look.timber), size: 1 };
  const { model, size, back } = look;
  return { parts: back ? pushedBack(models.parts(model), back / size) : models.parts(model), size };
}

const pushed = new Map<readonly Part[], readonly Part[]>();
function pushedBack(parts: readonly Part[], distance: number): readonly Part[] {
  let moved = pushed.get(parts);
  if (!moved) {
    moved = parts.map(([geometry, material]) => [geometry.clone().translate(0, 0, -distance), material]);
    pushed.set(parts, moved);
  }
  return moved;
}
