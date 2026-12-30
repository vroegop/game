import type { DeedId } from './quests';

/** Helpers pick up what lies around. They never fell a tree or break a rock: only the player changes the world. */
export const HELPER_NAMES = ['Fern', 'Bram'] as const;
export const HELPER = {
  /** Extra speed for every level the player has gained, in any skill. */
  perLevel: 0.03,
  /** They stop when there is this much of what they bring, so the player always has room left. */
  stopAt: 0.8,
  speed: 2.5,
  /** While the game is closed they take turns to rest, so they bring in this much of the usual. */
  awayPace: 0.5,
  /** They gather beneath trees this close to their own bed. */
  reach: 14,
  /** Nobody carries anything further than this from their bed. */
  toChest: 32,
  /** And on banks and beaches this close. */
  shoreReach: 30,
};

export type DutyId = 'wood' | 'stone' | 'ore' | 'iron';
interface DutyInfo {
  /** What the player reads while they do it. */
  doing: string;
  /** Seconds one helper needs for one piece. */
  seconds: number;
  /** Beneath trees, or on river banks and beaches. */
  from: 'trees' | 'shore';
  /** Helpers only know what the player has done before. */
  opens?: DeedId;
  opensText?: string;
}
/** What helpers can gather. The names are those of the goods. */
export const DUTIES: Record<DutyId, DutyInfo> = {
  wood: { doing: 'Gathers branches beneath the trees', seconds: 36, from: 'trees' },
  stone: {
    doing: 'Looks for loose stones by the water',
    seconds: 45,
    from: 'shore',
    opens: 'stone',
    opensText: 'your first stone',
  },
  ore: {
    doing: 'Looks for copper nuggets by the water',
    seconds: 75,
    from: 'shore',
    opens: 'bar',
    opensText: 'your first copper bar',
  },
  iron: {
    doing: 'Looks for iron nuggets by the water',
    seconds: 120,
    from: 'shore',
    opens: 'iron',
    opensText: 'your first iron ore',
  },
};
/** In the order a new helper starts with. */
export const DUTY_IDS = Object.keys(DUTIES) as DutyId[];
