import { type RefObject, useEffect } from 'react';
import { controls } from '../app/controls';
import { Stick, type StickKey } from '../core/input/stick';

const KEYS: Record<string, StickKey> = {
  a: 'left',
  arrowleft: 'left',
  d: 'right',
  arrowright: 'right',
  w: 'up',
  arrowup: 'up',
  s: 'down',
  arrowdown: 'down',
};

/** Turns touches in a zone, or keys, into `controls.stick`, and moves the picture of the stick. */
export function useStick(
  zone: RefObject<HTMLElement | null>,
  picture: RefObject<HTMLElement | null>,
  enabled: boolean,
): void {
  useEffect(() => {
    const element = zone.current;
    if (!enabled || !element) return;
    const stick = new Stick();
    const off = new AbortController();
    const { signal } = off;
    let finger: number | null = null;

    const show = () => {
      stick.read(controls.stick);
      const base = picture.current;
      if (!base) return;
      base.classList.toggle('stick--on', finger !== null && controls.stick.amount > 0);
      base.style.transform = `translate(${stick.base.x}px, ${stick.base.y}px)`;
      base.style.setProperty('--x', `${stick.knob.x}px`);
      base.style.setProperty('--y', `${stick.knob.y}px`);
    };
    const release = (e: PointerEvent) => {
      if (e.pointerId !== finger) return;
      finger = null;
      stick.up();
      show();
    };
    element.addEventListener(
      'pointerdown',
      (e) => {
        if (finger !== null) return;
        finger = e.pointerId;
        element.setPointerCapture(e.pointerId);
        stick.down(e.clientX, e.clientY);
        show();
      },
      { signal },
    );
    element.addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerId !== finger) return;
        stick.move(e.clientX, e.clientY);
        show();
      },
      { signal },
    );
    element.addEventListener('pointerup', release, { signal });
    element.addEventListener('pointercancel', release, { signal });
    window.addEventListener(
      'keydown',
      (e) => {
        const key = KEYS[e.key.toLowerCase()];
        if (key) stick.keys.add(key);
        if (key) show();
      },
      { signal },
    );
    window.addEventListener(
      'keyup',
      (e) => {
        const key = KEYS[e.key.toLowerCase()];
        if (key) stick.keys.delete(key);
        if (key) show();
      },
      { signal },
    );
    // A window that loses focus never hears that a key came up.
    window.addEventListener(
      'blur',
      () => {
        stick.keys.clear();
        show();
      },
      { signal },
    );
    return () => {
      off.abort();
      stick.up();
      stick.keys.clear();
      finger = null;
      show();
    };
  }, [zone, picture, enabled]);
}
