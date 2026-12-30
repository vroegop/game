import { HELPER } from '../data';
import type { Stock } from './stock';

/** Logs one helper brings per second. The more the player knows, the quicker they work. */
export const helperRate = (levelsGained: number) =>
  (1 + levelsGained * HELPER.perLevel) / HELPER.secondsPerLog;

/** Wood gatherers rest without a chest, or when there is plenty of wood. */
export const helpersRest = (stock: Stock) =>
  !stock.hasChest || stock.count('wood') >= stock.limit('wood') * HELPER.stopAt;
