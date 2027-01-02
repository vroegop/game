import { isDungeon } from '../data';
import type { HomeSim } from './home';
import { queueTime } from '../rules/workQueue';

/** Something that the player waits for. */
export type ReadyId = 'bars' | 'flour' | 'cloth' | 'cart' | 'crops' | 'repair' | 'way' | 'haul';
export interface Ready {
  what: ReadyId;
  /** Seconds until all of it is done. */
  seconds: number;
}
const MADE_IN = { furnace: 'bars', mill: 'flour', loom: 'cloth' } as const;

/** What will be ready while the player is away, if nobody touches it. What is ready already is no news. */
export function comingUp(home: HomeSim): Ready[] {
  const last = new Map<ReadyId, number>();
  const add = (what: ReadyId, seconds: number) => {
    if (seconds > 0) last.set(what, Math.max(last.get(what) ?? 0, seconds));
  };
  for (const { id, work } of home.works.list) add(MADE_IN[id], queueTime(work));
  for (const { soil } of home.fields.beds) if (soil.crop) add('crops', soil.left / home.greatFires.ripens);
  for (const build of home.crew.list)
    if (home.crew.isGoing(build)) add(isDungeon(build.id) ? 'way' : 'repair', home.crew.timeLeft(build));
  for (const helper of home.helpers) add('haul', helper.timeLeft);
  add('cart', home.mine.untilFull);
  return [...last].map(([what, seconds]) => ({ what, seconds })).sort((a, b) => a.seconds - b.seconds);
}
