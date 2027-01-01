import { type PointerEvent, useEffect, useRef, useState } from 'react';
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

/** A finger that moves further than this is on its way somewhere else. One that holds a card may drift more. */
const SLOP = { tap: 9, hold: 26 };
/** In milliseconds. */
const HOLD_MS = 450;
const REPEAT = { slow: 150, fast: 55, faster: 0.86 };
/** The finger that holds something. */
let holding: number | null = null;

export const isOnItsWay = (finger: number, dx: number, dy: number) =>
  Math.hypot(dx, dy) > (holding === finger ? SLOP.hold : SLOP.tap);

/**
 * A finger that stays down does the same thing again and again, faster and faster, until `step` says that there is
 * no more to do. The tap that ends it does nothing by itself: ask `wasHeld` first in the click. A thumb that only
 * rested here before a walk gets `undo` with how often it was done.
 */
export function useHold(step?: () => boolean, undo?: (times: number) => void) {
  const latest = useRef({ step, undo });
  const held = useRef(false);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => {
    latest.current = { step, undo };
  });
  useEffect(() => () => stop.current?.(), []);
  const start = ({ pointerId: id, clientX, clientY }: PointerEvent) => {
    stop.current?.();
    held.current = false;
    if (!latest.current.step) return;
    const gone = new AbortController();
    let timer = 0;
    let pause = REPEAT.slow;
    let times = 0;
    const again = () => {
      held.current = true;
      holding = id;
      if (!latest.current.step?.()) return;
      times += 1;
      timer = window.setTimeout(again, pause);
      pause = Math.max(REPEAT.fast, pause * REPEAT.faster);
    };
    const end = () => {
      window.clearTimeout(timer);
      gone.abort();
      stop.current = null;
      if (holding === id) holding = null;
    };
    const lift = (e: globalThis.PointerEvent) => e.pointerId === id && end();
    const move = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== id || !isOnItsWay(id, e.clientX - clientX, e.clientY - clientY)) return;
      if (times) latest.current.undo?.(times);
      end();
    };
    // In the bubble phase, so a menu around it hears of the move while the finger still holds.
    window.addEventListener('pointerup', lift, { signal: gone.signal });
    window.addEventListener('pointercancel', lift, { signal: gone.signal });
    window.addEventListener('pointermove', move, { signal: gone.signal });
    timer = window.setTimeout(again, HOLD_MS);
    stop.current = end;
  };
  return { start, wasHeld: () => held.current };
}
