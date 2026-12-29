import { HELPER } from '../data';
import type { Stock } from './stock';

/** Logs one helper brings per second. The more the player knows, the quicker they work. */
export const helperRate = (levelsGained: number) =>
  (1 + levelsGained * HELPER.perLevel) / HELPER.secondsPerLog;

/** Helpers rest without a chest, or when it is nearly full. */
export const helpersRest = (stock: Stock) =>
  !stock.chestLevel || stock.total >= stock.capacity * HELPER.stopAt;
