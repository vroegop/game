import { useEffect } from 'react';
import { useGame } from '../app/store';

const DURATION_MS = 520;

/** Full-screen iris that hides loading and changes of world. Phases come from core/screens. */
export function Wipe() {
  const phase = useGame((s) => s.screen.phase);
  const dispatch = useGame((s) => s.dispatchScreen);

  useEffect(() => {
    if (phase !== 'covering' && phase !== 'revealing') return;
    // A timer instead of animationend: the event never comes if the browser skips the animation.
    const timer = window.setTimeout(
      () => dispatch({ type: phase === 'covering' ? 'covered' : 'revealed' }),
      DURATION_MS,
    );
    return () => window.clearTimeout(timer);
  }, [phase, dispatch]);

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
