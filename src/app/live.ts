import { useSyncExternalStore } from 'react';
import type { Game } from '../core/game';
import { useGame } from './store';

/**
 * Connects the interface to the simulation. The simulation is plain mutable data, so React does not
 * see it change. Every event marks it as changed, and at the end of the frame the interface reads it
 * again: once, however much happened.
 */
let version = 0;
let changed = false;
const listeners = new Set<() => void>();

export const live = {
  touch(): void {
    changed = true;
  },
  flush(): void {
    if (!changed) return;
    changed = false;
    version += 1;
    for (const listener of listeners) listener();
  },
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Reads from the game, and again whenever it changed. */
export function useLive<T>(read: (game: Game) => T): T {
  useSyncExternalStore(subscribe, () => version);
  return read(useGame((s) => s.game));
}
