import { type RefObject, useEffect } from 'react';
import { controls } from '../app/controls';
import { ui } from '../app/scale';
import { GestureRecognizer } from '../core/input/gestures';
import { Pinch } from '../core/input/pinch';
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

/** A wheel or trackpad that moves less than this did not mean to zoom. */
const WHEEL_SLOP = 4;

/** For a world that can be seen from further away. */
export interface Zoom {
  isOut: () => boolean;
  /** Called while the fingers move, and for every turn of the wheel. */
  set: (out: boolean) => void;
}

/**
 * Turns touches in a zone, or keys, into `controls.stick`, and moves the picture of the stick. Two
 * fingers or the wheel zoom, in a world that has that.
 */
export function useStick(
  zone: RefObject<HTMLElement | null>,
  picture: RefObject<HTMLElement | null>,
  enabled: boolean,
  zoom?: Zoom,
  onTap?: (x: number, y: number) => void,
  onTouch?: () => boolean,
  looks?: () => boolean,
): void {
  useEffect(() => {
    const element = zone.current;
    if (!enabled || !element) return;
    /** Works in pixels of the interface, like its picture. */
    const stick = new Stick();
    const pinch = new Pinch();
    const off = new AbortController();
    const { signal } = off;
    let finger: number | null = null;
    /** Tells a tap from a thumb that walks. */
    const taps = new GestureRecognizer((g) => g.type === 'tap' && onTap?.(g.x, g.y));
    const sample = (e: PointerEvent) => ({
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      time: e.timeStamp / 1000,
    });

    /** Where the finger was while it turned the view. Null while it walks. */
    let turned: { x: number; y: number } | null = null;
    const show = () => {
      stick.read(controls.stick);
      const base = picture.current;
      if (!base) return;
      base.classList.toggle('stick--on', finger !== null && controls.stick.amount > 0);
      base.style.transform = `translate(${stick.base.x}px, ${stick.base.y}px)`;
      base.style.setProperty('--x', `${stick.knob.x}px`);
      base.style.setProperty('--y', `${stick.knob.y}px`);
    };
    const letGo = () => {
      finger = null;
      stick.up();
      show();
    };
    const take = (e: PointerEvent, from: { x: number; y: number }) => {
      turned = looks?.() ? { ...from } : null;
      element.setPointerCapture(e.pointerId);
      finger = e.pointerId;
      stick.down(from.x / ui.scale, from.y / ui.scale);
    };
    const walkWith = (e: PointerEvent, from: { x: number; y: number }) => {
      if (finger !== null) return;
      take(e, from);
      stick.move(e.clientX / ui.scale, e.clientY / ui.scale);
      show();
    };
    controls.walkWith = walkWith;
    const release = (e: PointerEvent) => {
      pinch.up(e.pointerId);
      controls.zoom = pinch.zoom;
      if (e.pointerId === finger) letGo();
    };
    element.addEventListener(
      'pointerdown',
      (e) => {
        // A second thumb that grabs something does not zoom.
        if (onTouch?.() && finger !== null) return;
        if (zoom) pinch.down(e.pointerId, e.clientX, e.clientY, zoom.isOut());
        if (finger !== null) return element.setPointerCapture(e.pointerId);
        take(e, { x: e.clientX, y: e.clientY });
        taps.down(sample(e));
        show();
      },
      { signal },
    );
    element.addEventListener(
      'pointermove',
      (e) => {
        pinch.move(e.pointerId, e.clientX, e.clientY);
        controls.zoom = pinch.zoom;
        if (pinch.zoom !== null) {
          zoom?.set(pinch.isOut);
          if (finger !== null) {
            taps.cancel(finger);
            letGo();
          }
        }
        if (e.pointerId !== finger) return;
        if (looks?.()) {
          // No stick shows that does nothing: the finger helps the other one.
          const { x, y } = turned ?? { x: e.clientX, y: e.clientY };
          controls.look.x += e.clientX - x;
          controls.look.y += e.clientY - y;
          turned = { x: e.clientX, y: e.clientY };
          stick.up();
          return show();
        }
        if (turned) {
          turned = null;
          stick.down(e.clientX / ui.scale, e.clientY / ui.scale);
        }
        stick.move(e.clientX / ui.scale, e.clientY / ui.scale);
        taps.move(sample(e));
        show();
      },
      { signal },
    );
    element.addEventListener(
      'pointerup',
      (e) => {
        release(e);
        taps.tick(e.timeStamp / 1000);
        taps.up(sample(e));
      },
      { signal },
    );
    element.addEventListener(
      'pointercancel',
      (e) => {
        release(e);
        taps.cancel(e.pointerId);
      },
      { signal },
    );
    element.addEventListener(
      'wheel',
      (e) => {
        // The pinch of a trackpad arrives as a wheel too, and would zoom the page.
        e.preventDefault();
        if (Math.abs(e.deltaY) > WHEEL_SLOP) zoom?.set(e.deltaY > 0);
      },
      { signal, passive: false },
    );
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
      controls.zoom = null;
      if (controls.walkWith === walkWith) controls.walkWith = null;
      finger = null;
      show();
    };
  }, [zone, picture, enabled, zoom, onTap, onTouch, looks]);
}
