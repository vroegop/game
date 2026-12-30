import { DUTIES, DUTY_IDS, HELPER, type DutyId } from '../data';
import type { LandId, Stock } from './stock';

/** Pieces that one helper gathers per second. The more the player knows, the quicker they work. */
export const helperRate = (duty: DutyId, levelsGained: number) =>
  (1 + levelsGained * HELPER.perLevel) / DUTIES[duty].seconds;

/** How many more pieces helpers bring in on their island. None without a chest, or when there is plenty. */
export const helpersWant = (stock: Stock, duty: DutyId, land: LandId = 'home') =>
  stock.hasChestOn(land)
    ? Math.max(0, Math.ceil(stock.limit(duty, land) * HELPER.stopAt) - stock.stored(duty, land))
    : 0;

/** Puts one duty before all others, which keep their order. Duties the list does not know go last. */
export function dutiesWith(first: DutyId | null, duties: readonly DutyId[]): DutyId[] {
  return [...new Set([...(first ? [first] : []), ...duties, ...DUTY_IDS])];
}
