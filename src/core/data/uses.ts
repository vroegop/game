import { FURNITURE, PIECE_IDS, pieceInfo, type PieceId } from './building';
import { FUEL } from './campfire';
import {
  ARROW_IDS,
  arrowCost,
  FEATHERED,
  FLINT_PICK_COST,
  NAIL_BAR_IDS,
  NEEDLE,
  RUNE_IDS,
  RUNES,
} from './crafting';
import { MINE_UPGRADE_IDS, mineUpgrade } from './deepMine';
import { BAIT_IDS, BAITS, ROD_COST } from './fishing';
import { GEODE_IDS } from './finds';
import { MEAL_IDS, mealInfo } from './food';
import { entries, GOOD_IDS, SEEDS, type GoodId, type Goods } from './goods';
import { ITEM_IDS, itemInfo, type ItemId } from './items';
import { FEED } from './livestock';
import { BOAT_IDS, boatInfo, type BoatId } from './sailing';
import { STONE_IDS } from './stones';
import { ANVIL, FLUX_IDS, FLUXES, JOB_IDS, JOBS, STATION_IDS, stationInfo } from './works';

/** Something that a material goes into. */
export type Use =
  | { type: 'good'; id: GoodId }
  | { type: 'piece'; id: PieceId }
  | { type: 'item'; id: ItemId }
  | { type: 'boat'; id: BoatId }
  | { type: 'job'; id: JobForIt };
/** What it does without becoming something else. */
export type JobForIt =
  'fuel' | 'flux' | 'bait' | 'feed' | 'shoot' | 'cast' | 'jewel' | 'mine' | 'needle' | 'better' | 'open';

function collect(): Record<GoodId, readonly Use[]> {
  const all = Object.fromEntries(GOOD_IDS.map((good) => [good, [] as Use[]])) as Record<GoodId, Use[]>;
  const add = (cost: Goods, use: Use) => {
    for (const [good] of entries(cost))
      if (!all[good].some(({ type, id }) => type === use.type && id === use.id)) all[good].push(use);
  };
  // What is made from it comes first, and the long lists of things to forge and to build after that.
  for (const id of JOB_IDS) add(JOBS[id].needs, { type: 'good', id: JOBS[id].gives });
  for (const [seed, crop] of Object.entries(SEEDS)) add({ [seed]: 1 }, { type: 'good', id: crop });
  for (const id of MEAL_IDS) add(mealInfo(id).cost, { type: 'good', id });
  for (const [good] of entries(FUEL)) add({ [good]: 1 }, { type: 'job', id: 'fuel' });
  for (const id of FLUX_IDS) add({ [FLUXES[id].good]: 1 }, { type: 'job', id: 'flux' });
  for (const [good] of entries(FEED)) add({ [good]: 1 }, { type: 'job', id: 'feed' });
  for (const id of BAIT_IDS) add({ [BAITS[id].good]: 1 }, { type: 'job', id: 'bait' });
  for (const bar of NAIL_BAR_IDS) {
    add({ [bar]: 1 }, { type: 'good', id: 'nails' });
    add(arrowCost(bar), { type: 'good', id: 'arrow' });
  }
  for (const id of RUNE_IDS) add(RUNES[id].cost, { type: 'good', id: 'rune' });
  add(FEATHERED.cost, { type: 'good', id: 'featherarrow' });
  for (const id of ARROW_IDS) add({ [id]: 1 }, { type: 'job', id: 'shoot' });
  add({ rune: 1 }, { type: 'job', id: 'cast' });
  for (const id of STONE_IDS) add({ [id]: 1 }, { type: 'job', id: 'jewel' });
  for (const id of GEODE_IDS) add({ [id]: 1 }, { type: 'job', id: 'open' });
  add(ROD_COST, { type: 'item', id: 'rod1' });
  add(FLINT_PICK_COST, { type: 'item', id: 'pick1' });
  // Furniture and styles are many, so the plain things to build stand before them.
  const plain = PIECE_IDS.filter((id) => !FURNITURE.includes(id) && !pieceInfo(id).style);
  for (const id of ITEM_IDS) add(itemInfo(id).forge?.cost ?? {}, { type: 'item', id });
  for (const id of new Set([...plain, ...PIECE_IDS])) add(pieceInfo(id).cost, { type: 'piece', id });
  for (const id of BOAT_IDS) {
    const { cost, upgrades, mend } = boatInfo(id);
    for (const price of [cost, mend, ...upgrades.map((one) => one.cost)]) add(price, { type: 'boat', id });
  }
  for (const id of MINE_UPGRADE_IDS)
    for (const cost of mineUpgrade(id).costs) add(cost, { type: 'job', id: 'mine' });
  const better: readonly { cost: Goods }[] = [
    ...ANVIL.upgrades,
    ...STATION_IDS.flatMap((id) => stationInfo(id).upgrades),
  ];
  for (const { cost } of better) add(cost, { type: 'job', id: 'better' });
  add(NEEDLE.cost, { type: 'job', id: 'needle' });
  return all;
}
const USES = collect();
/** Everything that a material is for, the simplest first. */
export const usesOf = (good: GoodId): readonly Use[] => USES[good];
