import { DUTIES, DUTY_IDS, HELPER, type DutyId } from '../data';
import type { Stock } from './stock';

/** Pieces that one helper gathers per second. The more the player knows, the quicker they work. */
export const helperRate = (duty: DutyId, levelsGained: number) =>
  (1 + levelsGained * HELPER.perLevel) / DUTIES[duty].seconds;

/** How many more pieces helpers bring in. None without a chest, or when there is plenty. */
export const helpersWant = (stock: Stock, duty: DutyId) =>
  stock.hasChest ? Math.max(0, Math.ceil(stock.limit(duty) * HELPER.stopAt) - stock.count(duty)) : 0;

/** Puts one duty before all others, which keep their order. Duties the list does not know go last. */
export function dutiesWith(first: DutyId | null, duties: readonly DutyId[]): DutyId[] {
  return [...new Set([...(first ? [first] : []), ...duties, ...DUTY_IDS])];
}
