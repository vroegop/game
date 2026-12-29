import { useEffect, useRef } from 'react';
import { floaterBus } from './floaterBus';

/** Numbers that pop out of the world. Written straight to the DOM: they are too frequent for React state. */
export function Floaters() {
  const layer = useRef<HTMLDivElement>(null);
  useEffect(
    () =>
      floaterBus.on('spawn', ({ x, y, text, big }) => {
        const el = document.createElement('span');
        el.className = big ? 'floater floater--big' : 'floater';
        el.textContent = text;
        el.style.left = `${x + (Math.random() - 0.5) * 44}px`;
        el.style.top = `${y}px`;
        el.addEventListener('animationend', () => el.remove());
        layer.current?.append(el);
      }),
    [],
  );
  return <div ref={layer} className="floaters" aria-hidden />;
}
