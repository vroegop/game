import { useEffect, useState } from 'react';
import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { Ring } from '../../ui/Ring';

const REFRESH_MS = 1000;

/** Runs again every second: energy drains all the time without an event, and that is enough to see it. */
export function useSeconds(): void {
  const [, refresh] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => refresh((n) => n + 1), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);
}

/** How much of the day is left before the player gets tired, and what they ate. A tap tells more. */
export function Sun() {
  const energy = useGame((s) => s.game.player.energy);
  const openSheet = useGame((s) => s.openSheet);
  useSeconds();
  const tired = useLive(() => energy.stage > 0);
  const meal = useLive(() => energy.meals.at(-1));
  const stormy = useLive((g) => g.home.surprises.isStormy);
  // Without a bed the sign keeps asking for one, but nothing gets slower.
  const face = !tired ? <Icon name="sun" /> : energy.slows ? <Icon name="moon" /> : <Picture id="bed" />;
  return (
    <Button
      look="plain"
      cue="open"
      className={`sun ${tired ? 'sun--tired' : ''}`}
      aria-label={
        stormy
          ? 'A storm comes tonight'
          : !tired
            ? 'Rest and comfort'
            : energy.slows
              ? 'You are tired'
              : 'You need a bed'
      }
      onClick={() => openSheet('rest')}
    >
      <Ring part={energy.left / energy.full}>{face}</Ring>
      {stormy && (
        <span className="sun__storm">
          <Icon name="storm" />
        </span>
      )}
      {meal && (
        <span className="sun__meal">
          <Picture id={meal} />
        </span>
      )}
    </Button>
  );
}
