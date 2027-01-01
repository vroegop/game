import type { DungeonId } from './dungeons';
import type { LandmarkId } from './regions';

/** What only a helper can rebuild, once the player brought the material, and the rubble that they help to clear. */
export type SiteId = LandmarkId | DungeonId;

const MINUTE = 60;
/**
 * Seconds that a helper builds, for the first time, the second time and so on, wherever that is. The first one is
 * short enough to stay and watch, and the last ones are for a night. Everything after the list takes as long as the last.
 */
export const BUILD_TIMES: readonly number[] = [1, 2, 4, 7, 12, 20, 30, 45, 60, 90, 120].map(
  (m) => m * MINUTE,
);
export const buildTime = (before: number): number => BUILD_TIMES[Math.min(before, BUILD_TIMES.length - 1)]!;

/** How a helper who builds gets there and works. */
export const BUILDER = {
  /** Blows in one place, before they go on in another. */
  blows: 4,
  /** From the edge of what they build to where they stand. */
  off: 0.85,
  /** Further than this they do not walk all the way. They leave the view, and come into view over there. */
  walks: 20,
  /** The player sees them from this close. */
  seen: 18,
  /** They come into view from this far. */
  arrives: 14,
  /** Seconds that they walk while the player keeps up with them. */
  most: 9,
};
