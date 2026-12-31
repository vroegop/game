import { useEffect, useRef, useState } from 'react';
import type { GameEvents } from '../core/gameEvents';
import { useGame } from '../app/store';

/** Keeps something on the screen for as long as it takes to leave. */
export function useLinger<T>(value: T | null, ms: number): { shown: T | null; leaving: boolean } {
  const [kept, setKept] = useState(value);
  if (value !== null && value !== kept) setKept(value);
  useEffect(() => {
    if (value !== null) return;
    const timer = window.setTimeout(() => setKept(null), ms);
    return () => window.clearTimeout(timer);
  }, [value, ms]);
  return { shown: value ?? kept, leaving: value === null };
}

/** Reads something that time changes, every second. */
export function useSeconds<T>(read: () => T): T {
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return read();
}

/** Runs something when the simulation reports an event. For small movements in the interface. */
export function useGameEvent<K extends keyof GameEvents>(
  type: K,
  handler: (payload: GameEvents[K]) => void,
): void {
  const events = useGame((s) => s.game.events);
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  useEffect(() => events.on(type, (payload) => latest.current(payload)), [events, type]);
}

const BOUNCE = 'cubic-bezier(.34, 1.56, .64, 1)';
export const motion = {
  bump: (element?: Element | null) =>
    element?.animate([{ scale: 1.22 }, { scale: 1 }], { duration: 260, easing: BOUNCE }),
  shake: (element?: Element | null) =>
    element?.animate(
      [0, -8, 7, -5, 3, 0].map((x) => ({ translate: `${x}px 0` })),
      320,
    ),
};

/** Draws again every second, for a time that counts down while nothing else happens. */
export function useClock(): void {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);
}
