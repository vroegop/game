import { useEffect, useRef } from 'react';
import { pictureUrl } from '../assets/pictures';
import { overlay } from '../app/overlay';
import { pops } from '../app/pops';
import { ui } from '../app/scale';
import { motion } from './hooks';

const FLOAT_MS = 1000;
const SLEEP_MS = 2200;
/** Words that appear near each other within this time step aside. */
const CROWDED_MS = 650;
const TOP = 110;
const SIDE = 60;

/**
 * Words and pictures that start at a place in the world. Many come and go in a fight, so they are
 * plain elements instead of React state.
 */
export function Pops() {
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let recent: { x: number; y: number; at: number }[] = [];
    const offFloat = pops.on('float', ({ text, tone, ...page }) => {
      const [x, y] = [page.x / ui.scale, page.y / ui.scale];
      const now = performance.now();
      recent = recent.filter((w) => now - w.at < CROWDED_MS);
      const taken = (at: number) => recent.some((w) => Math.abs(w.x - x) < 90 && Math.abs(w.y - at) < 24);
      let top = y;
      for (let i = 0; i < 5 && taken(top); i++) top -= 26;
      recent.push({ x, y: top, at: now });
      const word = document.createElement('b');
      word.className = `float float--${tone}`;
      word.textContent = text;
      word.style.left = `${Math.max(SIDE, Math.min(window.innerWidth / ui.scale - SIDE, x))}px`;
      word.style.top = `${Math.max(TOP, top)}px`;
      layer.current?.append(word);
      window.setTimeout(() => word.remove(), tone === 'sleep' ? SLEEP_MS : FLOAT_MS);
    });
    const offFly = pops.on('fly', ({ picture, ...page }) => {
      const target = overlay.get('bag');
      if (!target || !layer.current) return;
      const box = target.getBoundingClientRect();
      const [x, y] = [page.x / ui.scale, page.y / ui.scale];
      const dx = (box.x + box.width / 2) / ui.scale - x;
      const dy = (box.y + box.height / 2) / ui.scale - y;
      const image = new Image();
      image.className = 'fly';
      image.src = pictureUrl(picture);
      image.style.left = `${x}px`;
      image.style.top = `${y}px`;
      layer.current.append(image);
      const at = (toX: number, toY: number, scale: number) =>
        `translate(calc(-50% + ${toX}px), calc(-50% + ${toY}px)) scale(${scale})`;
      const sideways = (Math.random() - 0.5) * 120;
      const flight = image.animate(
        [
          { transform: at(0, 0, 0.5) },
          { transform: at(dx / 2 + sideways, dy * 0.45, 1.15), offset: 0.45 },
          { transform: at(dx, dy, 0.5) },
        ],
        { duration: 520 + Math.random() * 180, easing: 'ease-in-out' },
      );
      flight.onfinish = () => {
        image.remove();
        motion.bump(target);
      };
    });
    return () => {
      offFloat();
      offFly();
    };
  }, []);
  return <div ref={layer} className="pops" aria-hidden />;
}
