import { createContext, type PointerEvent, type ReactNode, use, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ui } from '../app/scale';
import { audio } from '../platform/audio';
import { Button } from './Button';
import { Icon } from './Icon';

/** Dragging the top of a sheet down this far closes it. */
const CLOSE_DISTANCE = 70;

interface Props {
  title: string;
  leaving: boolean;
  onClose: () => void;
  /** Between the title and the button to close. */
  aside?: ReactNode;
  /** As high as the page allows, so that it does not jump between tabs. */
  tall?: boolean;
  children: ReactNode;
}

/** Where `SheetFoot` puts what belongs there. */
const FootPlace = createContext<HTMLElement | null>(null);

/**
 * What a page of a sheet says about the thing that was tapped. It stays at the bottom, close to the thumb, while
 * the list above it scrolls.
 */
export function SheetFoot({ label, children }: { label: string; children: ReactNode }) {
  const place = use(FootPlace);
  // It comes up over the list, so what was tapped moves out of its way.
  useEffect(() => {
    const tapped = place?.parentElement?.querySelector('.sheet__body [aria-pressed="true"]');
    void tapped?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [place, label]);
  return (
    place &&
    createPortal(
      <section className="foot" aria-label={label}>
        {children}
      </section>,
      place,
    )
  );
}

/** A panel that comes up from the bottom, in reach of the thumb. */
export function Sheet({ title, leaving, onClose, aside, tall = false, children }: Props) {
  const panel = useRef<HTMLElement>(null);
  const [foot, setFoot] = useState<HTMLElement | null>(null);
  const drag = useRef({ from: null as number | null, distance: 0 });
  useEffect(() => {
    audio.play('open');
    panel.current?.focus({ preventScroll: true });
  }, []);

  const start = (e: PointerEvent<HTMLElement>) => {
    if ((e.target as Element).closest('button')) return;
    drag.current = { from: e.clientY, distance: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    const { from } = drag.current;
    if (from === null || !panel.current) return;
    drag.current.distance = Math.max(0, (e.clientY - from) / ui.scale);
    panel.current.style.translate = `0 ${drag.current.distance}px`;
  };
  const end = () => {
    if (drag.current.from === null || !panel.current) return;
    drag.current.from = null;
    if (drag.current.distance > CLOSE_DISTANCE) return onClose();
    panel.current.style.translate = '';
  };

  return (
    <div className={`sheet ${leaving ? 'sheet--leaving' : ''}`} inert={leaving}>
      <div className="sheet__shade" onClick={onClose} />
      <section
        ref={panel}
        className={`sheet__panel ${tall ? 'sheet__panel--tall' : ''}`}
        role="dialog"
        aria-modal
        aria-label={title}
        tabIndex={-1}
      >
        <header
          className="sheet__header"
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
        >
          <h2>{title}</h2>
          {aside}
          <Button look="sand" cue="back" className="btn--close" aria-label="Close" onClick={onClose}>
            <Icon name="close" />
          </Button>
        </header>
        <div className="sheet__body">
          <FootPlace value={foot}>{children}</FootPlace>
        </div>
        <div ref={setFoot} />
      </section>
    </div>
  );
}
