import { useRef } from 'react';
import { useLive } from '../../app/live';
import { overlay } from '../../app/overlay';
import { WIND } from '../../core/data';
import { motion, useGameEvent, useLinger } from '../../ui/hooks';

const LEAVE_MS = 260;
const MIDDLE = 33;
const RIM = 28;
/** The part of the rim where no boat can sail to, with the wind from the top. */
const point = (angle: number) =>
  `${(MIDDLE + Math.sin(angle) * RIM).toFixed(1)} ${(MIDDLE - Math.cos(angle) * RIM).toFixed(1)}`;
const CLOSED = `M${point(-WIND.closest)}A${RIM} ${RIM} 0 0 1 ${point(WIND.closest)}`;

/** Where the wind comes from, and how the boat lies to it. Up is up on the screen. `WindView` turns it. */
export function WindDial() {
  const aboard = useLive((g) => g.home.boat.aboard);
  const { shown, leaving } = useLinger(aboard ? true : null, LEAVE_MS);
  const dial = useRef<SVGSVGElement>(null);
  useGameEvent('windTurns', () => motion.bump(dial.current));
  if (!shown) return null;
  return (
    <div
      className={`wind ${leaving ? 'leaving' : ''}`}
      ref={overlay.ref('wind')}
      role="img"
      aria-label="Wind direction"
    >
      <svg ref={dial} viewBox="0 0 66 66">
        <g data-part="from">
          <path className="wind__closed" d={CLOSED} />
          <g className="wind__flow">
            <path d="M27 11l6 5 6-5" />
            <path d="M27 18l6 5 6-5" />
          </g>
        </g>
        <g data-part="boat">
          <path className="wind__boat" d="M33 24c5 5 6 11 4 18h-8c-2-7-1-13 4-18z" />
        </g>
      </svg>
    </div>
  );
}
