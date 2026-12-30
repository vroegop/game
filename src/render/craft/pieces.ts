import type { PieceId } from '../../core/data';
import type { Part } from '../engine/geometry';
import type { ModelId, Models } from '../engine/models';
import { hearth } from './nature';
import { timber, type TimberId } from './timber';

const LOOKS: Record<PieceId, { model: ModelId; size: number } | { timber: TimberId } | 'hearth'> = {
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
};

const stones = hearth();
/** How something the player can build looks. */
export function pieceLook(models: Models, id: PieceId): { parts: readonly Part[]; size: number } {
  const look = LOOKS[id];
  if (look === 'hearth') return { parts: stones, size: 1 };
  if ('timber' in look) return { parts: timber(look.timber), size: 1 };
  return { parts: models.parts(look.model), size: look.size };
}
