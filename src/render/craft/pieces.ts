import {
  pieceInfo,
  SAP_TREE,
  STYLED,
  TROPHIES,
  type BookPageId,
  type CaptainId,
  type MineralId,
  type PieceId,
  type PieceRole,
  type Rank,
  type SkillId,
  type StyleId,
  type SuitId,
} from '../../core/data';
import { Group } from 'three';
import { partsOf } from '../../core/home/housePlan';
import type { Vec2 } from '../../core/math';
import type { Placed } from '../../core/rules/grid';
import { bake, build, type Part } from '../engine/geometry';
import type { ModelId, Models } from '../engine/models';
import { paint } from '../engine/paint';
import { barnPiece, isBarnPiece } from './barns';
import { antlerLamp, silverAntler, wallAntlers } from './antlers';
import { masterBanner } from './capes';
import { cabinet, exhibit, heroStatue } from './glory';
import { loom } from './loom';
import { pillows, sheepskin } from './game';
import { cowRug } from './cow';
import { farmPiece } from './farm';
import { fourLamp, goldMirror, modelShip, roundRug } from './keepsakes';
import { fishPot, wallCatch } from './food';
import { formation } from './formation';
import { smithy } from './forge';
import { armourStand, gearChest } from './gear';
import { hearth } from './nature';
import { clockworkChest, spiritLantern, twinFurnace, wallTrophy, largerFurnace } from './rare';
import { styled, type MadeStyle } from './styles';
import { crystalCase, elderClock, inCase, mushroomLamp, syrupIn, syrupTree, tuskArch } from './woodland';
import { timber, type TimberId } from './timber';

/** `back` moves something against the wall behind it, in paces. */
type Look =
  | { model: ModelId; size: number; back?: number }
  | { timber: TimberId }
  | 'hearth'
  | 'crystals'
  | 'plan'
  | 'made';
type Banner = `banner${Capitalize<SkillId>}`;
type InStyle = `${PieceRole}${Capitalize<Exclude<StyleId, 'timber'>>}`;
type Trophy = Extract<PieceId, `trophy${string}`>;
type WallTrophy = Exclude<Trophy, 'trophy'>;
type WallCatch = Extract<PieceId, `catch${string}`>;
/** A stand with something on it. */
type StandLook = `armorstand-${SuitId}`;
export const standLook = (suit: SuitId | null): LookId => (suit ? `armorstand-${suit}` : 'armorstand');
/** A trophy looks better with every rank, so it has a look for each. */
export type LookId =
  | PieceId
  | `${WallTrophy}${2 | 3}`
  | `${'furnace' | 'anvil'}${1 | 2 | 3 | 4}`
  | `statue${2 | 3 | 4}`
  | `exhibit-${BookPageId}`
  | `crystal-${MineralId}`
  | `syrup-${number}`
  | StandLook;
/** A furnace or an anvil after so many upgrades. */
export const gradeLook = (id: 'furnace' | 'anvil', level: number): LookId =>
  level ? `${id}${Math.min(level, 4) as 1 | 2 | 3 | 4}` : id;
/** The statue of the hero after so many quarters of the book. The plan shows the first one. */
export const statueLook = (stage: number): LookId =>
  stage > 1 ? `statue${Math.min(stage, 4) as 2 | 3 | 4}` : 'statue';
/** What a full page of the book puts on the cabinet. */
export const exhibitLook = (page: BookPageId): LookId => `exhibit-${page}`;
/** A crystal that the player found, in its case. */
export const crystalLook = (id: MineralId): LookId => `crystal-${id}`;
/** So many bottles of syrup in the bucket on a tree. */
export const syrupLook = (n: number): LookId => `syrup-${n}`;
export const lookOf = (id: PieceId, rank: Rank | 0): LookId =>
  isTrophy(id) && rank > 1 ? `${id}${rank as 2 | 3}` : id;
const isTrophy = (id: PieceId): id is WallTrophy => TROPHIES.includes(id);
const LOOKS: Record<Exclude<PieceId, InStyle | WallTrophy | WallCatch | Banner>, Look> = {
  house: 'plan',
  chest: { model: 'chest', size: 0.78 },
  furnace: { model: 'woodstove', size: 1 },
  anvil: 'made',
  dummy: { model: 'dummy', size: 1 },
  greatfurnace: 'made',
  greatchest: 'made',
  fishpot: 'made',
  spiritlamp: 'made',
  gearchest: 'made',
  loom: 'made',
  armorstand: 'made',
  cowrug: 'made',
  woolrug: 'made',
  pillows: 'made',
  wallantlers: 'made',
  antlerlamp: 'made',
  silverstag: 'made',
  field: 'made',
  well: 'made',
  scarecrow: 'made',
  henhouse: 'made',
  sheepfold: 'made',
  cowshed: 'made',
  wall: { timber: 'wall' },
  door: { timber: 'door' },
  bed: { model: 'bed', size: 0.66 },
  campfire: 'hearth',
  floor: { model: 'floor', size: 1 },
  seed: { timber: 'seed' },
  seedOak: { timber: 'seed' },
  seedWillow: { timber: 'seed' },
  seedAmberwood: { timber: 'seed' },
  seedFrostpine: { timber: 'seed' },
  seedStarwood: { timber: 'seed' },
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
  candles: { model: 'candles', size: 0.8 },
  logs: { model: 'logStack', size: 0.8 },
  fishbarrel: { model: 'fishBarrel', size: 0.9 },
  grindstone: { model: 'grindstone', size: 1 },
  crates: { model: 'crates', size: 0.6 },
  trophy: { model: 'trophy', size: 0.7 },
  sofa: { model: 'couch', size: 0.8 },
  lamp: { model: 'lamp', size: 1 },
  idol: { model: 'idol', size: 1 },
  cluster: 'crystals',
  bonsai: { model: 'bonsai', size: 1 },
  treasure: { model: 'treasure', size: 0.8 },
  plush: { model: 'plush', size: 1.15 },
  lavalamp: { model: 'lavalamp', size: 1.45 },
  beacon: { model: 'beacon', size: 0.46 },
  parasol: { model: 'parasol', size: 1.6 },
  cauldron: { model: 'kitchen', size: 0.8 },
  workbench: { model: 'workbench', size: 0.8 },
  wheelbarrow: { model: 'wheelbarrow', size: 1 },
  sandcastle: { model: 'sandcastle', size: 1.35 },
  modelship: 'made',
  goldmirror: 'made',
  roundrug: 'made',
  mushroombasket: { model: 'mushroomBasket', size: 1 },
  sled: { model: 'sled', size: 1 },
  moonbasin: { model: 'moonBasin', size: 1 },
  fourlamp: 'made',
  showcase: 'made',
  statue: 'made',
  saptree: 'made',
  elderclock: 'made',
  mushroomlamp: 'made',
  crystalcase: 'made',
  tuskarch: 'made',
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

const isStyled = (id: PieceId): id is InStyle => STYLED.includes(id);
let stones: readonly Part[] | null = null;
/** How something the player can build looks. */
export function pieceLook(models: Models, id: LookId): { parts: readonly Part[]; size: number } {
  const parts = made.get(id) ?? make(models, id);
  if (parts) {
    made.set(id, parts);
    return { parts, size: 1 };
  }
  return simpleLook(models, id as Exclude<PieceId, WallTrophy | WallCatch | Banner>);
}
const made = new Map<LookId, readonly Part[]>();
/** What is put together from several models. */
function make(models: Models, id: LookId): readonly Part[] | null {
  if (id === 'greatfurnace') return twinFurnace(models);
  const [, what, level] = /^(furnace|anvil)(\d)$/.exec(id) ?? [];
  if (id === 'anvil') return smithy(models);
  if (level) return (what === 'anvil' ? smithy : largerFurnace)(models, Number(level));
  if (id === 'greatchest') return clockworkChest(models);
  if (id === 'spiritlamp') return spiritLantern(models);
  if (id === 'field' || id === 'well' || id === 'scarecrow') return farmPiece(models, id);
  if (isBarnPiece(id)) return barnPiece(id);
  if (id === 'cowrug') return cowRug();
  if (id === 'woolrug') return sheepskin();
  if (id === 'pillows') return pillows(models);
  if (id === 'wallantlers') return wallAntlers();
  if (id === 'antlerlamp') return antlerLamp();
  if (id === 'silverstag') return silverAntler();
  if (id === 'loom') return loom();
  if (id === 'gearchest') return gearChest(models);
  if (id.startsWith('armorstand')) return armourStand(models, (id.split('-')[1] ?? 'metal4') as SuitId);
  if (id === 'fishpot') return fishPot();
  if (id === 'modelship') return modelShip(models);
  if (id === 'goldmirror') return goldMirror(models);
  if (id === 'roundrug') return roundRug(models);
  if (id === 'fourlamp') return fourLamp();
  if (id === 'showcase') return cabinet();
  if (id === 'saptree') return syrupTree();
  if (id === 'elderclock') return elderClock();
  if (id === 'mushroomlamp') return mushroomLamp(models);
  if (id === 'crystalcase') return crystalCase();
  if (id === 'tuskarch') return tuskArch();
  if (id.startsWith('syrup-')) return syrupIn(Number(id.slice(6)) / SAP_TREE.holds);
  if (id.startsWith('crystal-')) return inCase(id.slice(8) as MineralId);
  if (id.startsWith('exhibit-')) return exhibit(models, id.slice(8) as BookPageId);
  if (id.startsWith('statue')) return heroStatue(models, Number(id.slice(6) || 1));
  const { masterOf } = pieceInfo(id as PieceId) ?? {};
  if (masterOf) return masterBanner(masterOf);
  const { caught } = pieceInfo(id as PieceId) ?? {};
  if (caught) return wallCatch(caught);
  const [, captain, rank = '1'] = /^trophy([A-Z][a-z]+)([23]?)$/.exec(id) ?? [];
  return captain ? wallTrophy(models, captain.toLowerCase() as CaptainId, Number(rank || 1) as Rank) : null;
}
function simpleLook(
  models: Models,
  id: Exclude<PieceId, WallTrophy | WallCatch | Banner>,
): { parts: readonly Part[]; size: number } {
  if (isStyled(id)) {
    const { style, role } = pieceInfo(id);
    return { parts: styled(style as MadeStyle, role!), size: 1 };
  }
  const look = LOOKS[id];
  if (look === 'hearth') return { parts: (stones ??= hearth(models)), size: 1 };
  if (look === 'plan') {
    const at = { x: 0, z: 0, turn: 0 };
    wholePlan ??= planned(partsOf(at), at);
    return { parts: wholePlan, size: 1 };
  }
  if (look === 'made') throw new Error(`${id} is not made`);
  if (look === 'crystals')
    return { parts: formation('crystal', 'loose').map(({ shape }) => [shape, paint] as const), size: 1.15 };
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
