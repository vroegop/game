import { DUTIES, HELPER, type DutyId } from '../data';
import { distance, type Vec2 } from '../math';
import type { HomeSim } from './home';
import { HOME_RIVER, onLand, SETTLED } from './island';

/** Paces from the river, and from the sea. */
const BANK = 0.7;
const BEACH = 2.4;
/** Every so many points of the river, and this many places around every coast. */
const EVERY = 3;
const AROUND = 480;

let banks: Vec2[] | null = null;
/** Where the water leaves things. The land never changes, so this is worked out once. */
function shore(): Vec2[] {
  if (banks) return banks;
  banks = [];
  for (let i = 0; i < HOME_RIVER.points.length; i += EVERY)
    for (const side of [1, -1]) banks.push(HOME_RIVER.bank(HOME_RIVER.points[i]!, side, BANK));
  for (const land of SETTLED)
    for (let i = 0; i < AROUND; i++) {
      const angle = (i / AROUND) * Math.PI * 2;
      const d = land.coast(angle) - BEACH;
      banks.push({ x: land.x + Math.cos(angle) * d, z: land.z + Math.sin(angle) * d });
    }
  banks = banks.filter((p) => onLand(p.x, p.z, BEACH * 0.8, BANK * 0.6));
  return banks;
}

/** Places to gather something, near a bed. On this side of the river, unless there are none. */
export function placesFor(home: HomeSim, duty: DutyId, bed: Vec2): Vec2[] {
  const all =
    DUTIES[duty].from === 'trees'
      ? home.treesNear(bed)
      : shore().filter((p) => distance(p, bed) < HELPER.shoreReach);
  const here = all.filter((p) => !HOME_RIVER.between(bed, p));
  return here.length ? here : all;
}
