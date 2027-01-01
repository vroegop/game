import { angleDelta, clamp } from '../../core/math';

/** A foe as the camera sees it: how far from the hero, in which direction, and how much it matters. */
export interface Seen {
  heading: number;
  away: number;
  weight: number;
}

/** Half the width of the hero and a foe together, with a little air between them. */
const SHOULDERS = 1.5;
/** This far behind the hero a foe is seen over their head. */
const OVERHEAD = 4.6;
/** Half of what a phone shows beside the hero, and how much more for every pace further away. */
const PAGE = { half: 2.2, wider: 0.25 };
/** Closer to the camera than this, a foe stands below the page or right in front of the lens. */
const BEHIND = 2.4;
/** How much a foe in front of the hero costs, beside one that the hero hides. */
const HERO_MATTERS = 1.3;
/** The camera looks this far around for a better place, in steps. */
const STEPS = 15;
const STEP = 0.1;
/** What a turn of one radian costs. It keeps the camera from swinging for a small gain. */
const TURNING = 0.3;

/** How badly one foe can be seen from behind the hero, 0 to about 1. */
function trouble(yaw: number, { heading, away }: Seen): number {
  const angle = angleDelta(yaw, heading);
  const ahead = Math.cos(angle) * away;
  const aside = Math.abs(Math.sin(angle)) * away;
  const covered = ahead > 0 ? clamp(1 - aside / SHOULDERS, 0, 1) * clamp((OVERHEAD - ahead) / 1.5, 0, 1) : 0;
  const outside = clamp((aside - PAGE.half - PAGE.wider * ahead) / 1.5, 0, 1);
  const behind = clamp((-ahead - BEHIND) / 1.5, 0, 1);
  // The hero has to be seen as well, and a foe right behind them stands in the way.
  const before =
    ahead < -0.4 ? HERO_MATTERS * clamp(1 - aside / SHOULDERS, 0, 1) * clamp((5 + ahead) / 2, 0, 1) : 0;
  return covered + Math.max(outside, behind, before);
}

/** The direction to look in from which the hero hides nobody, as close to the present one as it can be. */
export function clearestYaw(yaw: number, foes: readonly Seen[]): number {
  let best = yaw;
  let least = Infinity;
  for (let i = -STEPS; i <= STEPS; i++) {
    const turn = i * STEP;
    let cost = Math.abs(turn) * TURNING;
    for (const foe of foes) cost += trouble(yaw + turn, foe) * foe.weight;
    if (cost >= least) continue;
    least = cost;
    best = yaw + turn;
  }
  return best;
}
