import { type PointerEvent, type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import { controls } from '../app/controls';
import { Button } from './Button';

/** A finger that moves further than this is not a tap. */
const SLOP = 9;
/** Holding a card goes on tapping it: after this long, and then this often. */
const HOLD_MS = 420;
const AGAIN_MS = 170;

interface Props {
  label: string;
  leaving: boolean;
  /** One line above the cards. */
  top: ReactNode;
  /** The cards. They scroll sideways when they do not fit. */
  children: ReactNode;
}

/**
 * A small menu beside the thumb that never stops the player. A tap picks a card and a swipe along the cards
 * scrolls them. Every other drag that starts on it walks, as if the menu was not there.
 */
export function QuickMenu({ label, leaving, top, children }: Props) {
  const row = useRef<HTMLDivElement>(null);
  const from = useRef<{ id: number; x: number; y: number } | null>(null);
  const more = useMore(row);
  const start = (e: PointerEvent) => {
    from.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const move = (e: PointerEvent) => {
    const down = from.current;
    if (down?.id !== e.pointerId) return;
    const [dx, dy] = [Math.abs(e.clientX - down.x), Math.abs(e.clientY - down.y)];
    if (Math.hypot(dx, dy) < SLOP) return;
    from.current = null;
    const scrolls = (more.left || more.right) && row.current?.contains(e.target as Node);
    if (!scrolls || dy > dx) controls.walkWith?.(e.nativeEvent, down);
  };
  const end = () => (from.current = null);
  const sides = `${more.left ? 'quick__row--left' : ''} ${more.right ? 'quick__row--right' : ''}`;
  return (
    <section
      className={`quick ${leaving ? 'quick--leaving' : ''}`}
      aria-label={label}
      inert={leaving}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="quick__top">{top}</div>
      <div
        ref={row}
        className={`quick__row ${sides}`}
        onWheel={(e) => row.current?.scrollBy({ left: e.deltaY })}
      >
        {children}
      </div>
    </section>
  );
}

/** Whether there are more cards to the left and to the right. */
function useMore(row: RefObject<HTMLElement | null>): { left: boolean; right: boolean } {
  const [more, setMore] = useState({ left: false, right: false });
  useEffect(() => {
    const element = row.current;
    if (!element) return;
    const look = () => {
      const { scrollLeft, scrollWidth, clientWidth } = element;
      const left = scrollLeft > 2;
      const right = scrollLeft + clientWidth < scrollWidth - 2;
      setMore((was) => (was.left === left && was.right === right ? was : { left, right }));
    };
    look();
    const sizes = new ResizeObserver(look);
    sizes.observe(element);
    // A new kind of card makes the row longer, but not its box.
    const cards = new MutationObserver(look);
    cards.observe(element, { childList: true });
    element.addEventListener('scroll', look, { passive: true });
    return () => {
      sizes.disconnect();
      cards.disconnect();
      element.removeEventListener('scroll', look);
    };
  }, [row]);
  return more;
}

interface CardProps {
  label: string;
  className?: string;
  pressed?: boolean;
  /** It still answers a tap, to show what is wrong. */
  off?: boolean;
  /** Holding it repeats this. */
  repeats?: boolean;
  /** False stops the repeating. */
  onPick: () => boolean | void;
  children: ReactNode;
}
/** It makes no sound on touch down, because the finger may be on its way to walk or to scroll. */
export function QuickCard({ label, className = '', pressed, off, repeats, onPick, children }: CardProps) {
  const pick = useRef(onPick);
  const timer = useRef(0);
  const repeated = useRef(false);
  useEffect(() => {
    pick.current = onPick;
  });
  const stop = () => window.clearTimeout(timer.current);
  useEffect(() => stop, []);
  const hold = () => {
    repeated.current = false;
    if (!repeats) return;
    const again = () => {
      repeated.current = true;
      if (pick.current() !== false) timer.current = window.setTimeout(again, AGAIN_MS);
    };
    timer.current = window.setTimeout(again, HOLD_MS);
  };
  return (
    <Button
      look="plain"
      cue={null}
      className={`quick-card ${className}`}
      aria-label={label}
      aria-pressed={pressed}
      aria-disabled={off}
      onPointerDown={hold}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onPointerLeave={stop}
      onClick={() => {
        stop();
        // The holding did it already.
        if (!repeated.current) onPick();
        repeated.current = false;
      }}
    >
      {children}
    </Button>
  );
}
