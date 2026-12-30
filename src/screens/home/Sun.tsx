import { useEffect, useState } from 'react';
import { useLive } from '../../app/live';
import { say } from '../../app/messages';
import { useGame } from '../../app/store';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { Ring } from '../../ui/Ring';

const REFRESH_MS = 1000;

/** How much of the day is left before the player gets tired. A tap tells it in words. */
export function Sun() {
  const { player, home } = useGame((s) => s.game);
  const { energy } = player;
  // Energy drains all the time without an event, and once a second is enough to see it.
  const [, refresh] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => refresh((n) => n + 1), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);
  const stage = useLive(() => energy.stage);
  const tired = stage > 0;

  const explain = () => {
    const minutes = Math.ceil(energy.untilTired / 60);
    const title = tired
      ? 'You are tired'
      : `Awake for ${minutes} more ${minutes === 1 ? 'minute' : 'minutes'}`;
    const tip = !home.isHoused
      ? tired
        ? 'Rest by the fire'
        : 'Then work slows down. A bed in a house helps'
      : tired
        ? 'You work slower until you sleep'
        : home.night.furnishings < home.night.mostFurnishings
          ? 'More kinds of furniture make longer days'
          : 'Your house is as cosy as can be';
    say(title, tip, { picture: 'bed' });
  };
  return (
    <Button
      look="plain"
      className={`sun ${tired ? 'sun--tired' : ''}`}
      aria-label={tired ? 'You are tired' : 'How long you stay awake'}
      onClick={explain}
    >
      <Ring part={energy.left / energy.full}>
        <Icon name={tired ? 'moon' : 'sun'} />
      </Ring>
    </Button>
  );
}
