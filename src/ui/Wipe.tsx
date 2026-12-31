import { useEffect } from 'react';
import { useGame } from '../app/store';

const DURATION_MS = 520;

/** Full-screen iris that hides loading, changes of world and quick moves. Phases come from core/screens and the store. */
export function Wipe() {
  const change = useGame((s) => s.screen.phase);
  const move = useGame((s) => s.move);
  const phase = move ? move.phase : change;
  const dispatch = useGame((s) => s.dispatchScreen);
  const moveOn = useGame((s) => s.moveOn);

  useEffect(() => {
    if (phase !== 'covering' && phase !== 'revealing') return;
    // A timer instead of animationend: the event never comes if the browser skips the animation.
    const timer = window.setTimeout(() => {
      if (move) moveOn();
      else dispatch({ type: phase === 'covering' ? 'covered' : 'revealed' });
    }, DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [phase, move, moveOn, dispatch]);

  if (phase === 'idle') return null;
  return (
    <div className={`wipe wipe--${phase}`} role="status" aria-label="Loading">
      {phase === 'loading' && (
        <div className="wipe__loader">
          <i />
          <i />
          <i />
        </div>
      )}
    </div>
  );
}
