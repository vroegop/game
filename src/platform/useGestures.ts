import { type RefObject, useEffect, useRef } from 'react';
import { GestureRecognizer, type Gesture } from '../core/input/gestures';

/** Feeds pointer events of an element to the gesture recognizer. Works for touch, pen and mouse. */
export function useGestures(
  target: RefObject<HTMLElement | null>,
  enabled: boolean,
  onGesture: (g: Gesture) => void,
): void {
  const handler = useRef(onGesture);
  useEffect(() => {
    handler.current = onGesture;
  });

  useEffect(() => {
    const element = target.current;
    if (!enabled || !element) return;
    const recognizer = new GestureRecognizer((g) => handler.current(g));
    const sample = (e: PointerEvent) => ({
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      time: e.timeStamp / 1000,
    });
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      // Keep receiving the finger when it slides over the UI.
      element.setPointerCapture(e.pointerId);
      recognizer.down(sample(e));
    };
    const move = (e: PointerEvent) => recognizer.move(sample(e));
    const up = (e: PointerEvent) => recognizer.up(sample(e));
    const cancel = (e: PointerEvent) => recognizer.cancel(e.pointerId);
    const timer = window.setInterval(() => recognizer.tick(performance.now() / 1000), 50);
    element.addEventListener('pointerdown', down);
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerup', up);
    element.addEventListener('pointercancel', cancel);
    return () => {
      window.clearInterval(timer);
      element.removeEventListener('pointerdown', down);
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerup', up);
      element.removeEventListener('pointercancel', cancel);
    };
  }, [target, enabled]);
}
