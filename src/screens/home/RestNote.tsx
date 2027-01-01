import { useState } from 'react';
import { duration, inWords } from '../../app/feedback';
import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { ENERGY } from '../../core/data';
import type { Works } from '../../core/home/works';
import { useLinger } from '../../ui/hooks';
import { Picture } from '../../ui/Picture';

const LEAVE_MS = 300;

/** While the hero sleeps or sits by the fire: what goes on meanwhile, and how many short rests are left. */
export function RestNote() {
  const now = useLive((g) => g.home.night.now);
  const { shown, leaving } = useLinger(now, LEAVE_MS);
  return shown && <Note key={shown} isNight={shown === 'bed'} leaving={leaving} />;
}

function Note({ isNight, leaving }: { isNight: boolean; leaving: boolean }) {
  const { home, player } = useGame((s) => s.game);
  // As it was when the rest began, because a queue may be empty before it is over.
  const [{ busy, left }] = useState(() => ({
    busy: busyAt(home.works),
    left: player.energy.restsLeft - 1,
  }));
  if (isNight && !busy.length) return null;
  return (
    <div className={`rest-note ${leaving ? 'leaving' : ''}`} role="status">
      <Picture id={busy.length ? 'furnace' : 'campfire'} />
      <span>
        {busy.length > 0 && (
          <b>
            Your {inWords(busy)} {busy.length > 1 ? 'work' : 'works'} on for{' '}
            {duration(isNight ? ENERGY.nightWork : ENERGY.restWork)}
          </b>
        )}
        {!isNight && (
          <small>{left ? 'One more short rest today' : 'The last short rest until you sleep'}</small>
        )}
      </span>
    </div>
  );
}

const busyAt = (works: Works) => [
  ...new Set(works.list.filter(({ work }) => work.queue.length).map(({ id }) => id as string)),
];
