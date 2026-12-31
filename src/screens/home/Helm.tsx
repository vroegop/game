import { useRef } from 'react';
import { useLive } from '../../app/live';
import { overlay } from '../../app/overlay';
import { useGame } from '../../app/store';
import { Button } from '../../ui/Button';
import { motion, useGameEvent, useLinger } from '../../ui/hooks';

const LEAVE_MS = 260;
const SAILS = { [-1]: 'Rowing backwards', 0: 'No sail', 1: 'Half sail', 2: 'Full sail' } as const;
const SPOKES = [0, 45, 90, 135];

/**
 * The wheel shows where the rudder is, and the sail beside it how much is set. The thumb does both from anywhere
 * on the screen. A tap on the wheel puts the rudder in the middle, and one on the sail sets more, or takes it in.
 */
export function Helm() {
  const { boat } = useGame((s) => s.game.home);
  // With a line in the water nobody is at the helm.
  const isSteered = useLive(({ home }) => home.boat.aboard && !home.fishing.phase);
  const sail = useLive(() => boat.sail);
  const { shown, leaving } = useLinger(isSteered ? true : null, LEAVE_MS);
  const canvas = useRef<HTMLButtonElement>(null);
  useGameEvent('sailSet', () => motion.bump(canvas.current));
  if (!shown) return null;
  return (
    <div className={`helm ${leaving ? 'leaving' : ''}`}>
      <Button
        ref={canvas}
        look="plain"
        cue={null}
        className={`helm__sail helm__sail--${sail}`}
        aria-label={SAILS[sail]}
        onClick={() => boat.trim(sail === 1 ? 2 : sail === 2 ? 0 : 1)}
      >
        <svg viewBox="0 0 40 60">
          <path className="helm__mast" d="M20 5v46M9 9h22" />
          <path className="helm__cloth" d="M10 10h20q5 17 1 33H9q-4-16 1-33z" />
          <path className="helm__hull" d="M6 49h28q-3 8-8 8H14q-5 0-8-8z" />
        </svg>
      </Button>
      <Button
        look="plain"
        className="helm__wheel"
        aria-label="Rudder straight"
        onClick={() => boat.straighten()}
      >
        <svg viewBox="0 0 80 80">
          <path className="helm__rim" d="M8.300 25.800A34.500 34.500 0 0 1 71.700 25.800" />
          <path className="helm__middle" d="M40 2.500v6" />
        </svg>
        <span className="helm__turn" ref={overlay.ref('helm-wheel')}>
          <svg viewBox="0 0 80 80">
            {SPOKES.map((turn) => (
              <path key={turn} className="helm__spoke" d="M40 16v48" transform={`rotate(${turn} 40 40)`} />
            ))}
            <circle className="helm__ring" cx="40" cy="40" r="16" />
            <circle className="helm__hub" cx="40" cy="40" r="5" />
            <circle className="helm__top" cx="40" cy="16" r="4" />
          </svg>
        </span>
        <span className="helm__turn" ref={overlay.ref('helm-mark')}>
          <svg viewBox="0 0 80 80">
            <circle className="helm__mark" cx="40" cy="5.500" r="5" />
          </svg>
        </span>
      </Button>
    </div>
  );
}
