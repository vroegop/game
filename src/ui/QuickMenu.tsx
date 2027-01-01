import { type PointerEvent, type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import { controls } from '../app/controls';
import { Button } from './Button';
import { isOnItsWay, useHold } from './hooks';
import { Icon } from './Icon';

interface Props {
  label: string;
  leaving: boolean;
  /** Puts the menu away. */
  onClose: () => void;
  /** A page with all about it, which a button opens. */
  more?: { label: string; onOpen: () => void };
  /** Two rows of cards, for many small ones. */
  double?: boolean;
  /** A button above the menu, for what else can be done here. */
  beside?: ReactNode;
  /** One line above the cards. */
  top: ReactNode;
  /** The cards. They scroll sideways when they do not fit. */
  children?: ReactNode;
}

/**
 * A small menu beside the thumb that never stops the player. A tap picks a card and a swipe along the cards
 * scrolls them. Every other drag that starts on it walks, as if the menu was not there.
 */
export function QuickMenu({ label, leaving, onClose, more: page, double, beside, top, children }: Props) {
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
    if (!isOnItsWay(down.id, dx, dy)) return;
    from.current = null;
    const scrolls = (more.left || more.right) && row.current?.contains(e.target as Node);
    if (!scrolls || dy > dx) controls.walkWith?.(e.nativeEvent, down);
  };
  const end = () => (from.current = null);
  // What the quest asks for may lie outside the row.
  useEffect(() => {
    const box = row.current;
    const card = box?.querySelector<HTMLElement>('.quick-card--wanted');
    if (box && card && card.offsetLeft + card.offsetWidth > box.clientWidth)
      box.scrollTo({ left: card.offsetLeft - box.clientWidth + card.offsetWidth + 14, behavior: 'smooth' });
  }, []);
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
      <div className="quick__above">
        {beside}
        {page && (
          <Button
            look="plum"
            cue="open"
            className="quick__close"
            aria-label={page.label}
            onClick={page.onOpen}
          >
            <Icon name="grid" />
          </Button>
        )}
        <Button
          look="plum"
          className="quick__close"
          aria-label={`Close ${label.toLowerCase()}`}
          onClick={onClose}
        >
          <Icon name="close" />
        </Button>
      </div>
      <div className="quick__top">{top}</div>
      <div
        ref={row}
        className={`quick__row ${sides} ${double ? 'quick__row--double' : ''}`}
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
  onPick: () => void;
  /** Does it once more while a finger stays on the card. False when there is no more to do. */
  onHold?: () => boolean;
  /** Gives back what a hold did, for a thumb that goes on to walk. */
  onWalk?: (times: number) => void;
  children: ReactNode;
}
/**
 * It makes no sound on touch down, and a hold takes a while to begin: a finger that rests here may be on its way
 * to walk or to scroll.
 */
export function QuickCard({
  label,
  className = '',
  pressed,
  off,
  onPick,
  onHold,
  onWalk,
  children,
}: CardProps) {
  const hold = useHold(off ? undefined : onHold, onWalk);
  return (
    <Button
      look="plain"
      cue={null}
      className={`quick-card ${className}`}
      aria-label={label}
      aria-pressed={pressed}
      aria-disabled={off}
      onPointerDown={hold.start}
      onClick={() => !hold.wasHeld() && onPick()}
    >
      {children}
    </Button>
  );
}
