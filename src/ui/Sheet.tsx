import { type PointerEvent, type ReactNode, useEffect, useRef } from 'react';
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
  children: ReactNode;
}

/** A panel that comes up from the bottom, in reach of the thumb. */
export function Sheet({ title, leaving, onClose, aside, children }: Props) {
  const panel = useRef<HTMLElement>(null);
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
      <section ref={panel} className="sheet__panel" role="dialog" aria-modal aria-label={title} tabIndex={-1}>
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
        <div className="sheet__body">{children}</div>
      </section>
    </div>
  );
}
